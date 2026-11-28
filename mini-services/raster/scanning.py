"""Configure RASTER_SCANNER_URL as an HTTP(S) multipart scan endpoint.

The endpoint receives one ``file`` part and returns JSON with ``status`` set to
``clean``, ``rejected`` or ``pending`` and an optional ``scanner`` identifier.
Missing configuration, scanner errors and unknown responses remain pending;
only an explicit clean response permits artifact publication.
"""

from __future__ import annotations

import json
import os
import secrets
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any


@dataclass(frozen=True)
class ScanResult:
    status: str
    reason: str
    scanner: str | None = None
    scanned_at: str | None = None

    def metadata(self) -> dict[str, Any]:
        result: dict[str, Any] = {"status": self.status, "reason": self.reason}
        if self.scanner is not None:
            result["scanner"] = self.scanner
        if self.scanned_at is not None:
            result["scannedAt"] = self.scanned_at
        return result


def _pending(reason: str) -> ScanResult:
    return ScanResult("pending", reason)


def scan_upload(data: bytes, filename: str, content_type: str) -> ScanResult:
    """Scan through an explicitly configured HTTP scanner; absence is not clean."""
    configured = os.environ.get("RASTER_SCANNER_URL", "").strip()
    if not configured:
        return _pending("scanner_not_configured")
    try:
        endpoint = urllib.parse.urlsplit(configured)
        if endpoint.scheme not in {"http", "https"} or not endpoint.netloc:
            return _pending("scanner_configuration_invalid")
    except ValueError:
        return _pending("scanner_configuration_invalid")

    boundary = f"terrafield-{secrets.token_hex(16)}"
    safe_name = filename.replace("\\", "_").replace('"', "_").replace("\r", "_").replace("\n", "_")[:300]
    safe_type = content_type.replace("\r", "").replace("\n", "")[:200] or "application/octet-stream"
    body = (
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{safe_name}\"\r\n"
        f"Content-Type: {safe_type}\r\n\r\n"
    ).encode() + data + f"\r\n--{boundary}--\r\n".encode()
    request = urllib.request.Request(
        configured,
        data=body,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            payload = response.read(64 * 1024 + 1)
            if len(payload) > 64 * 1024:
                return _pending("scanner_response_too_large")
            decoded = json.loads(payload.decode("utf-8"))
        status = decoded.get("status") if isinstance(decoded, dict) else None
        if status == "clean":
            scanner = decoded.get("scanner")
            scanner_name = scanner if isinstance(scanner, str) and scanner.strip() else "configured-http-scanner"
            return ScanResult("clean", "scanner_reported_clean", scanner_name[:200], datetime.now(timezone.utc).isoformat())
        if status == "rejected":
            return ScanResult("rejected", "scanner_rejected", "configured-http-scanner", datetime.now(timezone.utc).isoformat())
        return _pending("scanner_status_pending_or_unknown")
    except (OSError, ValueError, urllib.error.URLError, json.JSONDecodeError):
        return _pending("scanner_unavailable_or_invalid_response")
