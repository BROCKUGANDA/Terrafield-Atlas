from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
from typing import Any

from scanning import ScanResult

ARTIFACT_DIR = Path(os.environ.get("RASTER_ARTIFACT_DIR", "/artifacts"))
MAX_ARTIFACT_BYTES = 2 * 1024 * 1024


def persist_result(result: dict[str, Any], scan: ScanResult) -> dict[str, Any]:
    canonical = json.dumps(result, sort_keys=True, separators=(",", ":"), allow_nan=False).encode("utf-8")
    if len(canonical) > MAX_ARTIFACT_BYTES:
        raise ValueError("raster artifact metadata exceeds the size limit")
    digest = hashlib.sha256(canonical).hexdigest()
    persisted = {**result, "artifactScan": scan.metadata()}
    if scan.status != "clean":
        if scan.status == "rejected":
            raise ValueError("rejected raster artifacts cannot be published")
        # No file is written to the artifact directory until a real scanner
        # reports clean. The opaque pending reference is not retrievable.
        return {**persisted, "artifactRef": f"pending:{digest}", "artifactBytes": len(canonical)}
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    path = ARTIFACT_DIR / f"{digest}.json"
    if not path.exists():
        temporary = ARTIFACT_DIR / f"{digest}.json.tmp"
        temporary.write_bytes(canonical)
        temporary.replace(path)
    return {
        **persisted,
        "artifactRef": f"raster:{digest}",
        "artifactBytes": path.stat().st_size,
    }
