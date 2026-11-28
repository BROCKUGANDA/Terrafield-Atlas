from __future__ import annotations

import hashlib
import io
import os
import tempfile
import zipfile
from pathlib import Path
from typing import Any

import numpy as np
import rasterio
import xarray as xr
from rasterio import transform as raster_transform
from rasterio.crs import CRS

from processing import Bbox, process_raster_bytes

MAX_DATASET_BYTES = 100 * 1024 * 1024
MAX_ZARR_MEMBERS = 5_000
MAX_ZARR_UNCOMPRESSED_BYTES = 300 * 1024 * 1024
MAX_ZARR_MEMBER_BYTES = 50 * 1024 * 1024


def _resolve_crs(dataset: xr.Dataset, variable: xr.DataArray, override: str | None) -> CRS:
    if override:
        try:
            crs = CRS.from_user_input(override)
        except Exception as error:
            raise ValueError("dataset CRS override is invalid") from error
        if not crs:
            raise ValueError("dataset CRS override is invalid")
        return crs
    sources: list[dict[str, Any]] = [dict(dataset.attrs), dict(variable.attrs)]
    for attrs in sources:
        for key in ("spatial_ref", "crs_wkt", "crs"):
            value = attrs.get(key)
            if value is None:
                continue
            try:
                crs = CRS.from_user_input(str(value))
            except Exception:
                try:
                    crs = CRS.from_wkt(str(value))
                except Exception:
                    continue
            if crs:
                return crs
    raise ValueError("dataset CRS is required; pass crs explicitly (for example EPSG:4326)")


def _spatial_dims(variable: xr.DataArray) -> tuple[str, str]:
    candidates = [("y", "x"), ("lat", "lon"), ("latitude", "longitude"), ("row", "col")]
    lowered = {str(dim).lower(): str(dim) for dim in variable.dims}
    for y_name, x_name in candidates:
        if y_name in lowered and x_name in lowered:
            return lowered[y_name], lowered[x_name]
    raise ValueError("dataset must expose y/x, lat/lon, latitude/longitude, or row/col dimensions")


def _axis_resolution(values: np.ndarray, name: str) -> float:
    if values.ndim != 1 or values.size < 2 or not np.all(np.isfinite(values)):
        raise ValueError(f"dataset {name} coordinates must be finite with at least two values")
    differences = np.diff(values.astype(np.float64))
    if np.all(differences > 0):
        direction = 1
    elif np.all(differences < 0):
        direction = -1
    else:
        raise ValueError(f"dataset {name} coordinates must be strictly monotonic")
    resolution = float(abs(differences[0]))
    if resolution <= 0 or not np.allclose(differences, differences[0], rtol=1e-5, atol=max(resolution * 1e-7, 1e-12)):
        raise ValueError(f"dataset {name} coordinates are not regular")
    return resolution * direction


def _to_geotiff(array: np.ndarray, crs: CRS, transform: Any, nodata: float) -> bytes:
    with rasterio.MemoryFile() as memfile:
        with memfile.open(
            driver="GTiff",
            height=array.shape[0],
            width=array.shape[1],
            count=1,
            dtype=array.dtype,
            crs=crs,
            transform=transform,
            nodata=nodata,
        ) as dataset:
            dataset.write(array, 1)
        return memfile.read()


def _safe_zip_extract(data: bytes, destination: str) -> None:
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        members = archive.infolist()
        if len(members) > MAX_ZARR_MEMBERS:
            raise ValueError('zarr archive has too many members')
        if sum(member.file_size for member in members) > MAX_ZARR_UNCOMPRESSED_BYTES:
            raise ValueError('zarr archive expands beyond the allowed size')
        if any(member.file_size > MAX_ZARR_MEMBER_BYTES for member in members):
            raise ValueError("zarr archive member exceeds the allowed size")
        for member in members:
            name = member.filename
            path = Path(name.replace("\\", "/"))
            mode = member.external_attr >> 16
            if path.is_absolute() or ".." in path.parts or "\\" in name or (mode & 0o170000) == 0o120000:
                raise ValueError("Zarr archive contains an unsafe path or symbolic link")
            archive.extract(member, destination)


def _open_dataset(data: bytes, filename: str) -> tuple[xr.Dataset, Any, str]:
    suffix = Path(filename.lower()).suffix
    if suffix in (".nc", ".nc4", ".netcdf"):
        if len(data) > MAX_DATASET_BYTES:
            raise ValueError("dataset exceeds 100 MB upload limit")
        temporary = tempfile.NamedTemporaryFile(suffix=".nc", delete=False)
        try:
            temporary.write(data)
            temporary.close()
            dataset = xr.open_dataset(temporary.name, engine="netcdf4", mask_and_scale=False)
            return dataset, temporary.name, "netcdf"
        except Exception as error:
            temporary.close()
            Path(temporary.name).unlink(missing_ok=True)
            raise ValueError("dataset is not a readable NetCDF file") from error
    if suffix == ".zip":
        if len(data) > MAX_DATASET_BYTES:
            raise ValueError("dataset exceeds the upload limit")
        directory = tempfile.TemporaryDirectory()
        try:
            _safe_zip_extract(data, directory.name)
            if not (Path(directory.name) / ".zgroup").exists() and not (Path(directory.name) / "zarr.json").exists():
                raise ValueError("ZIP does not contain a Zarr store")
            dataset = xr.open_zarr(directory.name, consolidated=False, mask_and_scale=False)
            return dataset, directory, "zarr"
        except ValueError:
            directory.cleanup()
            raise
        except Exception as error:
            directory.cleanup()
            raise ValueError("dataset is not a readable Zarr store") from error
    raise ValueError("dataset must be a NetCDF file (.nc/.nc4) or a Zarr store ZIP (.zip)")


def process_dataset_bytes(
    data: bytes,
    *,
    filename: str,
    variable_name: str | None = None,
    band: int = 1,
    bbox: Bbox | None = None,
    target_crs: str | None = None,
    target_resolution: float | None = None,
    crs_override: str | None = None,
) -> dict[str, Any]:
    dataset, cleanup_target, input_format = _open_dataset(data, filename)
    try:
        variables = {
            name: value for name, value in dataset.data_vars.items()
            if np.issubdtype(value.dtype, np.number) and not np.issubdtype(value.dtype, np.complexfloating)
        }
        if not variables:
            raise ValueError("dataset has no numeric data variables")
        if variable_name is not None and variable_name not in variables:
            raise ValueError("selected dataset variable does not exist or is not numeric")
        variable = variables[variable_name] if variable_name else next(iter(variables.values()))
        y_dim, x_dim = _spatial_dims(variable)
        if variable.sizes[y_dim] * variable.sizes[x_dim] > 25_000_000:
            raise ValueError("dataset slice exceeds 25,000,000 pixel processing limit")
        drop = {dim: 0 for dim in variable.dims if dim not in (y_dim, x_dim)}
        if drop:
            variable = variable.isel(drop)
        if y_dim not in variable.coords or x_dim not in variable.coords:
            raise ValueError("dataset spatial coordinate arrays are required")
        y_values = np.asarray(variable.coords[y_dim].values, dtype=np.float64)
        x_values = np.asarray(variable.coords[x_dim].values, dtype=np.float64)
        x_step = _axis_resolution(x_values, x_dim)
        y_step = _axis_resolution(y_values, y_dim)
        crs = _resolve_crs(dataset, variable, crs_override)
        if crs.is_geographic:
            if np.any(np.abs(y_values) > 90) or np.any(x_values < -180) or np.any(x_values > 360):
                raise ValueError("geographic dataset coordinates are outside valid longitude/latitude ranges")

        raw_nodata_values = [variable.attrs[key] for key in ("_FillValue", "missing_value") if key in variable.attrs]
        parsed_nodata: list[float] = []
        for raw_nodata in raw_nodata_values:
            try:
                parsed = float(raw_nodata)
            except (TypeError, ValueError) as error:
                raise ValueError("dataset nodata/_FillValue must be numeric") from error
            if np.isinf(parsed):
                raise ValueError("dataset nodata/_FillValue must be finite or NaN")
            parsed_nodata.append(parsed)
        nodata_value = next((value for value in parsed_nodata if np.isfinite(value)), np.nan)
        values = np.asarray(variable.transpose(y_dim, x_dim).values)
        if values.ndim != 2 or values.size == 0:
            raise ValueError("selected dataset slice is not a non-empty 2D array")
        if np.any(np.isfinite(values) & (np.abs(values) > np.finfo(np.float32).max)):
            raise ValueError("dataset values exceed the supported float32 output range")
        if np.isfinite(nodata_value):
            nodata_value = float(np.float32(nodata_value))
            if not np.isfinite(nodata_value):
                raise ValueError("dataset nodata/_FillValue exceeds the supported float32 range")
        if x_step < 0:
            values = np.flip(values, axis=1)
            x_values = x_values[::-1]
        if y_step > 0:
            values = np.flip(values, axis=0)
            y_values = y_values[::-1]
        array = values.astype("float32")
        if np.isfinite(nodata_value):
            array[array == nodata_value] = np.nan
        array[~np.isfinite(array)] = np.nan
        if not np.any(np.isfinite(array)):
            raise ValueError("dataset slice contains no valid pixels")
        transform = raster_transform.from_origin(float(x_values[0]), float(y_values[0]), abs(x_step), abs(y_step))
        geotiff = _to_geotiff(array, crs, transform, nodata_value)
        result = process_raster_bytes(
            geotiff,
            band=1,
            bbox=bbox,
            target_crs=target_crs,
            target_resolution=target_resolution,
        )
        result["metadata"]["dataset"] = {
            "inputFormat": input_format,
            "variable": str(variable.name),
            "dimensions": list(variable.dims),
            "sourceAttributes": {key: str(value)[:500] for key, value in dict(variable.attrs).items()},
        }
        result["lineage"]["inputFormat"] = input_format
        result["lineage"]["inputSha256"] = hashlib.sha256(data).hexdigest()
        result["lineage"]["inputBytes"] = len(data)
        result["lineage"]["steps"].insert(0, {
            "operation": "dataset_decode",
            "format": input_format,
            "variable": str(variable.name),
            "transformedToGeoTIFF": True,
        })
        result["limitations"].append("Dataset georeferencing was reconstructed from coordinate arrays; verify CRS and axis order before scientific use.")
        return result
    finally:
        dataset.close()
        if isinstance(cleanup_target, tempfile.TemporaryDirectory):
            cleanup_target.cleanup()
        elif cleanup_target:
            Path(cleanup_target).unlink(missing_ok=True)
