export const MAX_RASTER_FILE_BYTES = 50 * 1024 * 1024;
/** Room for multipart framing and a few bounded text fields, not a larger file. */
export const MAX_RASTER_REQUEST_BYTES = MAX_RASTER_FILE_BYTES + 2 * 1024 * 1024;
const MAX_PART_HEADER_BYTES = 8 * 1024;
const MAX_FIELD_BYTES = 8 * 1024;
const MAX_PARTS = 16;

export class RasterUploadError extends Error {
  constructor(public readonly status: 400 | 413, public readonly code: 'PAYLOAD_TOO_LARGE' | 'INVALID_MULTIPART' | 'FILE_REQUIRED', message: string) {
    super(message);
    this.name = 'RasterUploadError';
  }
}

export interface RasterUpload {
  bytes: Uint8Array<ArrayBuffer>;
  filename: string;
  contentType: string;
}

function invalid(message: string): never {
  throw new RasterUploadError(400, 'INVALID_MULTIPART', message);
}

function multipartBoundary(contentType: string | null): Uint8Array {
  const match = /^multipart\/form-data\s*;\s*boundary=(?:"([^"]+)"|([^;\s]+))\s*$/i.exec(contentType ?? '');
  const boundary = match?.[1] ?? match?.[2];
  if (!boundary || boundary.length > 70 || !/^[0-9A-Za-z'()+_,./:=? -]+$/.test(boundary) || boundary.endsWith(' ')) {
    invalid('a valid multipart/form-data boundary is required');
  }
  return new TextEncoder().encode(boundary);
}

function findDelimiter(data: Uint8Array, needle: Uint8Array, from: number): { start: number; end: number; final: boolean } | null {
  const outer: number[] = [];
  for (let index = from; index <= data.length - needle.length; index++) {
    if (data[index] !== needle[0]) continue;
    let matched = true;
    for (let offset = 1; offset < needle.length; offset++) {
      if (data[index + offset] !== needle[offset]) { matched = false; break; }
    }
    if (!matched) continue;
    const suffix = index + needle.length;
    if (suffix + 2 <= data.length && data[suffix] === 0x0d && data[suffix + 1] === 0x0a) {
      return { start: index, end: suffix + 2, final: false };
    }
    if (suffix + 2 <= data.length && data[suffix] === 0x2d && data[suffix + 1] === 0x2d) {
      return { start: index, end: suffix + 2, final: true };
    }
    outer.push(index);
    if (outer.length > MAX_PARTS) invalid('multipart body contains too many boundaries');
  }
  return null;
}

function disposition(headers: string): { name: string; filename: string | null } {
  const lines = headers.split('\r\n');
  if (lines.length > MAX_PART_HEADER_BYTES / 2) invalid('multipart part headers are too large');
  const contentDisposition = lines.find((line) => /^content-disposition:/i.test(line));
  if (!contentDisposition) invalid('multipart part is missing Content-Disposition');
  if (lines.some((line) => /^content-transfer-encoding:/i.test(line))) invalid('encoded multipart parts are not supported');
  const name = /(?:^|;)\s*name="([^"]*)"/i.exec(contentDisposition)?.[1];
  if (!name) invalid('multipart part is missing a field name');
  const encodedName = /(?:^|;)\s*filename\*=UTF-8''([^;\r\n]+)/i.exec(contentDisposition)?.[1];
  const filename = encodedName !== undefined
    ? decodeURIComponent(encodedName)
    : /(?:^|;)\s*filename="([^"]*)"/i.exec(contentDisposition)?.[1] ?? null;
  if (filename !== null && Buffer.byteLength(filename, 'utf8') > 300) invalid('upload filename is too long');
  return { name, filename };
}

/**
 * Next.js exposes formData() only after buffering the whole request. Read the
 * stream ourselves so both declared and chunked bodies are capped first. The
 * reverse proxy must independently cap request bodies (52 MiB for these routes).
 */
export async function readRasterUpload(
  request: Request,
  limits: { maxFileBytes?: number; maxRequestBytes?: number } = {},
): Promise<RasterUpload> {
  const maxFileBytes = limits.maxFileBytes ?? MAX_RASTER_FILE_BYTES;
  const maxRequestBytes = limits.maxRequestBytes ?? MAX_RASTER_FILE_BYTES + 2 * 1024 * 1024;
  const declared = request.headers.get('content-length');
  if (declared !== null) {
    if (!/^\d+$/.test(declared)) invalid('Content-Length is invalid');
    if (Number(declared) > maxRequestBytes) throw new RasterUploadError(413, 'PAYLOAD_TOO_LARGE', 'multipart request exceeds the upload limit');
  }
  const boundary = multipartBoundary(request.headers.get('content-type'));
  const delimiter = new Uint8Array(boundary.length + 4);
  delimiter.set([0x0d, 0x0a, 0x2d, 0x2d]);
  delimiter.set(boundary, 4);
  const firstDelimiter = new Uint8Array(boundary.length + 2);
  firstDelimiter.set([0x2d, 0x2d]);
  firstDelimiter.set(boundary, 2);

  const reader = request.body?.getReader();
  if (!reader) throw new RasterUploadError(400, 'FILE_REQUIRED', 'a raster file is required');
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxRequestBytes) {
        await reader.cancel();
        throw new RasterUploadError(413, 'PAYLOAD_TOO_LARGE', 'multipart request exceeds the upload limit');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }

  let position = 0;
  if (body.length < firstDelimiter.length + 2 || !firstDelimiter.every((value, index) => body[index] === value)) {
    invalid('multipart body does not start with its boundary');
  }
  position = firstDelimiter.length;
  if (body[position] === 0x2d && body[position + 1] === 0x2d) invalid('a raster file is required');
  if (body[position] !== 0x0d || body[position + 1] !== 0x0a) invalid('multipart preamble is not supported');
  position += 2;

  let upload: RasterUpload | null = null;
  let parts = 0;
  for (;;) {
    if (++parts > MAX_PARTS) invalid('multipart body contains too many parts');
    let headerEnd = position;
    let headerBytes = 0;
    for (;;) {
      const lineEnd = body.indexOf(0x0d, headerEnd);
      if (lineEnd === -1 || lineEnd + 3 > body.length) invalid('multipart part headers are incomplete or too large');
      if (body[lineEnd + 1] !== 0x0a) invalid('multipart part headers are malformed');
      if (body[lineEnd + 2] === 0x0d && body[lineEnd + 3] === 0x0a) {
        headerEnd = lineEnd;
        break;
      }
      headerBytes += lineEnd + 2 - headerEnd;
      if (headerBytes > MAX_PART_HEADER_BYTES) invalid('multipart part headers are too large');
      headerEnd = lineEnd + 2;
    }
    if (headerBytes > MAX_PART_HEADER_BYTES) invalid('multipart part headers are too large');
    const headers = new TextDecoder('utf-8', { fatal: true }).decode(body.subarray(position, headerEnd));
    position = headerEnd + 4;
    const part = disposition(headers);
    const next = findDelimiter(body, delimiter, position);
    if (!next) invalid('multipart body is missing its closing boundary');
    const length = next.start - position;
    if (part.name === 'file') {
      if (part.filename === null) invalid('the file part requires a filename');
      if (upload) invalid('exactly one file part is allowed');
      if (length > maxFileBytes) throw new RasterUploadError(413, 'PAYLOAD_TOO_LARGE', 'raster file exceeds the upload limit');
      if (length === 0) invalid('the raster file is empty');
      const contentType = linesValue(headers, 'content-type') || 'application/octet-stream';
      upload = { bytes: body.slice(position, next.start), filename: part.filename.split(/[\\/]/).pop() || 'raster', contentType };
    } else if (length > MAX_FIELD_BYTES) {
      invalid('multipart field is too large');
    }
    if (next.final) break;
    position = next.end;
  }
  if (!upload) throw new RasterUploadError(400, 'FILE_REQUIRED', 'a raster file is required');
  return upload;
}

function linesValue(headers: string, name: string): string | null {
  const line = headers.split('\r\n').find((candidate) => candidate.toLowerCase().startsWith(`${name}:`));
  return line?.slice(name.length + 1).trim() ?? null;
}

export class RasterServiceResponseError extends Error {}

/** Processing responses contain metadata only; never buffer an unbounded reply. */
export async function readRasterServiceJson(response: Response, maxBytes = 2 * 1024 * 1024): Promise<unknown> {
  const declared = response.headers.get('content-length');
  if (declared !== null && /^\d+$/.test(declared) && Number(declared) > maxBytes) {
    await response.body?.cancel();
    throw new RasterServiceResponseError('raster service response is too large');
  }
  const reader = response.body?.getReader();
  if (!reader) throw new RasterServiceResponseError('raster service response is empty');
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) {
        await reader.cancel();
        throw new RasterServiceResponseError('raster service response is too large');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new RasterServiceResponseError('raster service returned invalid JSON');
  }
}
