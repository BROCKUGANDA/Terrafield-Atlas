import asyncio
import io
import os
import unittest
from unittest.mock import patch

from scanning import scan_upload
from upload_limits import BoundedBodyMiddleware


EICAR = b"X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"

class ScanBoundaryTests(unittest.TestCase):
    def test_missing_scanner_is_pending_not_clean(self):
        with patch.dict(os.environ, {}, clear=True):
            result = scan_upload(EICAR, "sample.nc", "application/octet-stream")
        self.assertEqual(result.reason, "scanner_not_configured")

    def test_configured_scanner_rejection_is_fail_closed(self):
        response = io.BytesIO(b'{"status":"rejected"}')
        with patch.dict(os.environ, {"RASTER_SCANNER_URL": "https://scanner.example.test/scan"}), patch(
            "scanning.urllib.request.urlopen", return_value=response
        ):
            result = scan_upload(EICAR, "sample.nc", "application/octet-stream")
        self.assertEqual(result.status, "rejected")

    def test_scanner_unavailability_never_publishes_clean(self):
        with patch.dict(os.environ, {"RASTER_SCANNER_URL": "https://scanner.example.test/scan"}), patch(
            "scanning.urllib.request.urlopen", side_effect=OSError("offline")
        ):
            result = scan_upload(b"data", "sample.nc", "application/octet-stream")
        self.assertEqual(result.status, "pending")
        self.assertEqual(result.reason, "scanner_unavailable_or_invalid_response")


class BoundedBodyMiddlewareTests(unittest.TestCase):
    def test_chunked_oversize_stops_before_downstream_parser(self):
        called = False
        messages = iter([
            {"type": "http.request", "body": b"12345678", "more_body": True},
            {"type": "http.request", "body": b"9", "more_body": False},
        ])
        sent = []

        async def app(scope, receive, send):
            nonlocal called
            called = True

        async def receive():
            return next(messages)

        async def send(message):
            sent.append(message)

        middleware = BoundedBodyMiddleware(app, max_bytes=8)
        asyncio.run(middleware({"type": "http", "method": "POST", "headers": []}, receive, send))
        self.assertFalse(called)
        self.assertEqual(sent[0]["status"], 413)

    def test_declared_oversize_is_rejected_without_reading_body(self):
        read = False
        sent = []

        async def app(scope, receive, send):
            pass

        async def receive():
            nonlocal read
            read = True
            return {"type": "http.disconnect"}

        async def send(message):
            sent.append(message)

        middleware = BoundedBodyMiddleware(app, max_bytes=8)
        asyncio.run(middleware({
            "type": "http", "method": "POST", "headers": [(b"content-length", b"9")],
        }, receive, send))
        self.assertFalse(read)
        self.assertEqual(sent[0]["status"], 413)


if __name__ == "__main__":
    unittest.main()
