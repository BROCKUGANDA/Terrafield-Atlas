import { createHash } from 'node:crypto';
import { z } from 'zod';
import { apiHandler, clientKey, errorResponse, jsonResponse, rateLimit, rateLimitResponse } from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { assertEntitlement, recordUsage } from '@/lib/commercial';
import { requireFeature } from '@/lib/feature-flags';
import { parseRasterResult, persistRasterAsset } from '@/lib/raster-assets';
import { readRasterServiceJson, readRasterUpload, RasterUploadError, type RasterUpload } from '@/lib/raster-upload';

export const runtime = 'nodejs';

const querySchema = z.object({
  variable: z.string().max(200).optional(),
  bbox: z.string().max(2_000).optional(),
  target_crs: z.string().max(200).optional(),
  target_resolution: z.coerce.number().positive().optional(),
  crs: z.string().max(200).optional(),
  persist: z.coerce.boolean().default(false),
});

export const POST = apiHandler(async (req, { correlationId }) => {
  const context = await resolveTenantContext(req);
  requirePermission(context, 'analysis.run');
  await requireFeature('raster.enabled');
  await assertEntitlement(context, 'processing_jobs_per_month');
  const rl = await rateLimit(clientKey(req, 'raster:dataset'), { capacity: 4, refillPerMinute: 2 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, correlationId);
  const serviceUrl = process.env.RASTER_SERVICE_URL?.trim();
  if (!serviceUrl) return errorResponse(503, 'RASTER_SERVICE_NOT_CONFIGURED', 'quantitative raster processing is not configured', correlationId);
  let endpoint: URL;
  try {
    endpoint = new URL('/v1/dataset/stats', serviceUrl);
    if (endpoint.protocol !== 'http:' && endpoint.protocol !== 'https:') throw new Error('invalid protocol');
  } catch {
    return errorResponse(503, 'RASTER_SERVICE_NOT_CONFIGURED', 'raster service URL is invalid', correlationId);
  }
  const query = querySchema.safeParse(Object.fromEntries(new URL(req.url).searchParams.entries()));
  if (!query.success) return errorResponse(400, 'VALIDATION_ERROR', 'invalid dataset processing parameters', correlationId);
  let upload: RasterUpload;
  try {
    upload = await readRasterUpload(req);
  } catch (error) {
    if (error instanceof RasterUploadError) return errorResponse(error.status, error.code, error.message, correlationId);
    return errorResponse(400, 'INVALID_MULTIPART', 'multipart dataset upload is required', correlationId);
  }
  const { bytes } = upload;
  const name = upload.filename.toLowerCase();
  if (!name.endsWith('.nc') && !name.endsWith('.nc4') && !name.endsWith('.zip')) {
    return errorResponse(400, 'UNSUPPORTED_DATASET', 'supported formats are .nc, .nc4, and Zarr .zip', correlationId);
  }
  const netcdfMagic = bytes[0] === 0x43 && bytes[1] === 0x44 && bytes[2] === 0x46 && bytes[3] >= 1 && bytes[3] <= 5;
  const hdf5Magic = bytes[0] === 0x89 && bytes[1] === 0x48 && bytes[2] === 0x44 && bytes[3] === 0x46;
  const zipMagic = bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  if ((name.endsWith('.zip') && !zipMagic) || (!name.endsWith('.zip') && !netcdfMagic && !hdf5Magic)) {
    return errorResponse(400, 'INVALID_DATASET', 'dataset file signature does not match its format', correlationId);
  }
  const sourceHash = createHash('sha256').update(bytes).digest('hex');

  const outbound = new FormData();
  outbound.set('file', new Blob([bytes], { type: upload.contentType }), upload.filename);
  if (query.data.variable) outbound.set('variable', query.data.variable);
  if (query.data.bbox) outbound.set('bbox', query.data.bbox);
  if (query.data.target_crs) outbound.set('target_crs', query.data.target_crs);
  if (query.data.target_resolution !== undefined) outbound.set('target_resolution', String(query.data.target_resolution));
  if (query.data.crs) outbound.set('crs', query.data.crs);
  if (query.data.persist) outbound.set('persist', 'true');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);
  try {
    const response = await fetch(endpoint, { method: 'POST', body: outbound, signal: controller.signal });
    if (!response.ok) {
      await response.body?.cancel();
      if (response.status === 413) return errorResponse(413, 'PAYLOAD_TOO_LARGE', 'dataset exceeds the upload limit', correlationId);
      if (response.status === 422) return errorResponse(422, 'UPLOAD_REJECTED', 'upload was rejected by the configured malware scanner', correlationId);
      if (response.status === 400) return errorResponse(400, 'INVALID_DATASET', 'dataset validation or processing failed', correlationId);
      return errorResponse(502, 'DATASET_PROCESSING_FAILED', 'dataset processing service rejected the request', correlationId);
    }
    let result: unknown;
    try {
      result = await readRasterServiceJson(response);
      const validated = parseRasterResult(result);
      if (validated.lineage.inputSha256 !== sourceHash || validated.lineage.inputBytes !== bytes.byteLength || validated.metadata.dataset?.inputFormat !== (name.endsWith('.zip') ? 'zarr' : 'netcdf')) throw new Error('dataset lineage mismatch');
    } catch {
      return errorResponse(502, 'DATASET_BAD_RESPONSE', 'dataset service returned an invalid payload', correlationId);
    }
    if (query.data.persist) {
      try {
        const asset = await persistRasterAsset({ context, filename: upload.filename, result });
        result = { ...(result as Record<string, unknown>), rasterAsset: asset };
      } catch {
        return errorResponse(500, 'RASTER_ASSET_PERSIST_FAILED', 'dataset result was computed but the asset record could not be stored', correlationId);
      }
    }
    await recordUsage({ context, metric: 'processing_jobs_per_month', operationId: `dataset:${correlationId}` });
    return jsonResponse(result, { correlationId });
  } catch {
    return errorResponse(504, 'DATASET_TIMEOUT', 'dataset processing service timed out or became unavailable', correlationId);
  } finally { clearTimeout(timer); }
});
