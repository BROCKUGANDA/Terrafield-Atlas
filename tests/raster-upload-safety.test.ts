import { describe, expect, test } from 'bun:test';
import { parseRasterResult } from '@/lib/raster-assets';
import { readRasterServiceJson, readRasterUpload, RasterServiceResponseError, RasterUploadError } from '@/lib/raster-upload';

const encoder = new TextEncoder();
function multipart(parts: Array<{ name: string; filename?: string; bytes: Uint8Array }>): Uint8Array<ArrayBuffer> {
  const chunks: Uint8Array[] = [encoder.encode('--raster-test\r\n')];
  for (const part of parts) {
    const disposition = part.filename === undefined
      ? `Content-Disposition: form-data; name="${part.name}"\r\n`
      : `Content-Disposition: form-data; name="${part.name}"; filename="${part.filename}"\r\n`;
    chunks.push(encoder.encode(`${disposition}\r\n`), part.bytes, encoder.encode('\r\n--raster-test'));
    chunks.push(encoder.encode(part === parts.at(-1) ? '--\r\n' : '\r\n'));
  }
  const length = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const body = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  return body;
}

function uploadRequest(body: Uint8Array<ArrayBuffer>, headers: Record<string, string> = {}): Request {
  return new Request('https://example.test/api/v1/raster/dataset', {
    method: 'POST',
    headers: { 'content-type': 'multipart/form-data; boundary=raster-test', ...headers },
    body,
  });
}

function validResult() {
  const metadata = {
    width: 2,
    height: 2,
    crs: 'EPSG:4326',
    transform: [36, 1, 0.1, 0, -1, 0.1],
    bounds: [36, 0.8, 36.2, 1],
    nodata: -9999,
    resolution: [0.1, 0.1],
  };
  return {
    artifactRef: `raster:${'a'.repeat(64)}`,
    artifactBytes: 500,
    artifactScan: { status: 'clean', scanner: 'test-scanner-contract', scannedAt: '2026-11-28T00:00:00.000Z' },
    metadata: {
      source: metadata,
      output: metadata,
      dataset: { inputFormat: 'netcdf', variable: 'temperature', dimensions: ['lat', 'lon'], sourceAttributes: {} },
    },
    statistics: {
      validPixels: 3,
      totalPixels: 4,
      validFraction: 0.75,
      minimum: 1,
      maximum: 3,
      mean: 2,
      standardDeviation: 1,
      percentiles: { '5': 1, '25': 1, '50': 2, '75': 3, '95': 3 },
    },
    lineage: {
      inputSha256: 'a'.repeat(64),
      inputBytes: 16,
      band: 1,
      steps: [],
      processorVersion: 'terrafield-raster/2026.11',
      processedAt: '2026-11-28T00:00:00.000Z',
    },
    limitations: [],
  };
}

describe('bounded raster multipart parsing', () => {
  test('legitimate uploads larger than the JSON guard reach the bounded parser', async () => {
    const bytes = new Uint8Array(256 * 1024);
    bytes.set([0x43, 0x44, 0x46, 0x01]);
    const upload = await readRasterUpload(uploadRequest(multipart([{ name: 'file', filename: 'sample.nc', bytes }])));
    expect(upload.bytes.byteLength).toBe(bytes.byteLength);
    expect(upload.filename).toBe('sample.nc');
  });

  test('chunked requests without Content-Length are capped and cancelled', async () => {
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(new Uint8Array(64 * 1024));
      },
      cancel() { cancelled = true; },
    });
    const request = new Request('https://example.test/upload', {
      method: 'POST',
      headers: { 'content-type': 'multipart/form-data; boundary=raster-test' },
      body: stream,
      duplex: 'half',
    } as RequestInit);
    await expect(readRasterUpload(request, { maxFileBytes: 1024, maxRequestBytes: 1024 * 1024 })).rejects.toMatchObject({
      status: 413,
      code: 'PAYLOAD_TOO_LARGE',
    });
    expect(cancelled).toBe(true);
  });

  test('declared request oversize and per-file oversize fail closed', async () => {
    await expect(readRasterUpload(uploadRequest(new Uint8Array(8), { 'content-length': '99999999' }))).rejects.toMatchObject({ status: 413 });
    const body = multipart([{ name: 'file', filename: 'sample.nc', bytes: new Uint8Array(1025) }]);
    await expect(readRasterUpload(uploadRequest(body), { maxFileBytes: 1024, maxRequestBytes: 4096 })).rejects.toMatchObject({ status: 413 });
  });

  test('duplicate file parts and unterminated multipart bodies are rejected', async () => {
    const duplicate = multipart([
      { name: 'file', filename: 'one.nc', bytes: new Uint8Array([1]) },
      { name: 'file', filename: 'two.nc', bytes: new Uint8Array([2]) },
    ]);
    await expect(readRasterUpload(uploadRequest(duplicate))).rejects.toMatchObject({ code: 'INVALID_MULTIPART' });
    const valid = multipart([{ name: 'file', filename: 'one.nc', bytes: new Uint8Array([1]) }]);
    await expect(readRasterUpload(uploadRequest(valid.subarray(0, valid.length - 7)))).rejects.toBeInstanceOf(RasterUploadError);
  });

  test('oversized processing service replies are not buffered without bound', async () => {
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) { controller.enqueue(new Uint8Array(4096)); },
    });
    await expect(readRasterServiceJson(new Response(stream), 8192)).rejects.toBeInstanceOf(RasterServiceResponseError);
  });
});

describe('raster result validation', () => {
  test('valid georeferencing, nodata, statistics and scanner provenance are accepted', () => {
    expect(parseRasterResult(validResult()).metadata.output.crs).toBe('EPSG:4326');
  });

  test('invalid georeferencing, nodata and output dimensions are rejected', () => {
    const singular = validResult();
    singular.metadata.output.transform = [0, 0, 0, 0, 0, 0];
    expect(() => parseRasterResult(singular)).toThrow();
    const original = validResult();
    const invalidNodata = {
      ...original,
      metadata: { ...original.metadata, output: { ...original.metadata.output, nodata: '-9999' } },
    };
    expect(() => parseRasterResult(invalidNodata)).toThrow();
    const oversized = validResult();
    oversized.metadata.output.width = 5001;
    oversized.metadata.output.height = 5000;
    expect(() => parseRasterResult(oversized)).toThrow();
  });

  test('unscanned artifacts never acquire a published reference', () => {
    const pending = validResult();
    pending.artifactScan = { status: 'pending', scanner: 'test-scanner-contract', scannedAt: '2026-11-28T00:00:00.000Z' };
    expect(() => parseRasterResult(pending)).toThrow();
    const { artifactScan: _scan, ...unscanned } = validResult();
    expect(() => parseRasterResult(unscanned)).toThrow();
    const { scanner: _scanner, ...unprovenancedScan } = validResult().artifactScan;
    const unprovenanced = { ...validResult(), artifactScan: unprovenancedScan };
    expect(() => parseRasterResult(unprovenanced)).toThrow();
  });
});
