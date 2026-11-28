export {};
const endpoint = process.env.RASTER_SCANNER_URL?.trim();
if (!endpoint) {
  console.error('RASTER_SCANNER_URL is not configured. Scanner acceptance is blocked; uploads correctly remain pending.');
  process.exit(2);
}

const boundary = `terrafield-scanner-smoke-${crypto.randomUUID()}`;
const eicar = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';
const body = new Blob([
  `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="eicar.com"\r\nContent-Type: application/octet-stream\r\n\r\n`,
  eicar,
  `\r\n--${boundary}--\r\n`,
], { type: `multipart/form-data; boundary=${boundary}` });

try {
  const response = await fetch(endpoint, { method: 'POST', body, signal: AbortSignal.timeout(30_000) });
  const json = await response.json() as { status?: unknown; scanner?: unknown };
  if (!response.ok || json.status !== 'rejected') {
    console.error(JSON.stringify({ ok: false, status: response.status, response: json }));
    process.exit(1);
  }
  console.log(JSON.stringify({ ok: true, status: response.status, result: json.status, scanner: json.scanner ?? 'configured-scanner' }));
} catch (error) {
  console.error(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }));
  process.exit(1);
}
