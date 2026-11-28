import io
import os
import tempfile
import unittest
import zipfile
from pathlib import Path

import numpy as np
import xarray as xr

from dataset_processing import process_dataset_bytes


def sample_dataset() -> xr.Dataset:
    values = np.arange(64, dtype="float32").reshape(8, 8)
    values[0, 0] = -9999
    dataset = xr.Dataset(
        {"temperature": (("lat", "lon"), values)},
        coords={"lat": np.linspace(0.5, -0.4, 8), "lon": np.linspace(36.0, 36.7, 8)},
        attrs={"crs": "EPSG:4326"},
    )
    dataset.temperature.attrs["_FillValue"] = np.float32(-9999)
    return dataset


def netcdf_bytes(dataset: xr.Dataset) -> bytes:
    with tempfile.TemporaryDirectory() as directory:
        path = Path(directory) / "sample.nc"
        dataset.to_netcdf(path, engine="netcdf4")
        return path.read_bytes()


def zarr_zip_bytes(dataset: xr.Dataset) -> bytes:
    buffer = io.BytesIO()
    with tempfile.TemporaryDirectory() as directory:
        store = Path(directory) / "store.zarr"
        dataset.to_zarr(store, mode="w", consolidated=False)
        with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
            for path in store.rglob("*"):
                if path.is_file():
                    archive.write(path, path.relative_to(store).as_posix())
    return buffer.getvalue()


class DatasetProcessingTests(unittest.TestCase):
    def test_netcdf_statistics_exclude_nodata(self):
        result = process_dataset_bytes(netcdf_bytes(sample_dataset()), filename="sample.nc", variable_name="temperature")
        self.assertEqual(result["metadata"]["dataset"]["inputFormat"], "netcdf")
        self.assertEqual(result["metadata"]["dataset"]["variable"], "temperature")
        self.assertEqual(result["statistics"]["totalPixels"], 64)
        self.assertEqual(result["statistics"]["validPixels"], 63)
        self.assertTrue(any(step["operation"] == "dataset_decode" for step in result["lineage"]["steps"]))

    def test_zarr_store_zip_is_processed(self):
        result = process_dataset_bytes(zarr_zip_bytes(sample_dataset()), filename="sample.zip", variable_name="temperature")
        self.assertEqual(result["metadata"]["dataset"]["inputFormat"], "zarr")
        self.assertEqual(result["statistics"]["validPixels"], 63)

    def test_unsafe_zip_path_is_rejected(self):
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, "w") as archive:
            archive.writestr("../escape.txt", "unsafe")
        with self.assertRaises(ValueError):
            process_dataset_bytes(buffer.getvalue(), filename="bad.zip")

    def test_missing_crs_and_irregular_coordinates_are_rejected(self):
        missing_crs = sample_dataset()
        missing_crs.attrs.clear()
        with self.assertRaisesRegex(ValueError, "CRS is required"):
            process_dataset_bytes(netcdf_bytes(missing_crs), filename="sample.nc")

        missing_coords = sample_dataset().drop_vars(["lat", "lon"])
        with self.assertRaisesRegex(ValueError, "coordinate arrays are required"):
            process_dataset_bytes(netcdf_bytes(missing_coords), filename="sample.nc")

        irregular = sample_dataset()
        irregular = irregular.assign_coords(lon=np.array([36.0, 36.1, 36.2, 36.3, 36.4, 36.5, 36.6, 37.0]))
        with self.assertRaisesRegex(ValueError, "coordinates are not regular"):
            process_dataset_bytes(netcdf_bytes(irregular), filename="sample.nc")

    def test_invalid_geographic_range_and_nodata_are_rejected(self):
        invalid_range = sample_dataset()
        invalid_range = invalid_range.assign_coords(lat=np.linspace(80.5, 95.4, 8))
        with self.assertRaisesRegex(ValueError, "outside valid"):
            process_dataset_bytes(netcdf_bytes(invalid_range), filename="sample.nc")

        invalid_nodata = sample_dataset()
        del invalid_nodata.temperature.attrs["_FillValue"]
        invalid_nodata.temperature.attrs["missing_value"] = "not-numeric"
        with self.assertRaisesRegex(ValueError, "nodata/_FillValue"):
            process_dataset_bytes(netcdf_bytes(invalid_nodata), filename="sample.nc")

    def test_output_pixel_limit_is_checked_before_allocation(self):
        with self.assertRaisesRegex(ValueError, "pixel processing limit"):
            process_dataset_bytes(netcdf_bytes(sample_dataset()), filename="sample.nc", target_resolution=1e-12)

    def test_windows_traversal_is_rejected(self):
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, "w") as archive:
            archive.writestr("..\\escape.txt", "unsafe")
        with self.assertRaisesRegex(ValueError, "unsafe path"):
            process_dataset_bytes(buffer.getvalue(), filename="bad.zip")


if __name__ == "__main__":
    unittest.main()
