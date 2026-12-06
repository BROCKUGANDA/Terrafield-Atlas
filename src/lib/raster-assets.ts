import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { db } from '@/lib/db';
import type { TenantContext } from '@/lib/tenancy';
import { recordUsage } from '@/lib/commercial';

const finite = z.number().finite();
const crsSchema = z.string().trim().min(1).max(200);
const transformSchema = z.tuple([finite, finite, finite, finite, finite, finite]).refine(
  (values) => values[0] * values[4] - values[1] * values[3] !== 0,
  'georeferencing transform must be invertible',
);
const rasterMetadataSchema = z.object({
  width: z.number().int().positive().max(100_000),
  height: z.number().int().positive().max(100_000),
  crs: crsSchema,
  transform: transformSchema,
  bounds: z.tuple([finite, finite, finite, finite]),
  nodata: finite.nullable(),
  resolution: z.tuple([finite.refine((value) => value > 0), finite.refine((value) => value > 0)]),
}).refine((metadata) => metadata.width * metadata.height <= 25_000_000, 'raster exceeds the pixel limit').refine(
  (metadata) => metadata.bounds[0] < metadata.bounds[2] && metadata.bounds[1] < metadata.bounds[3],
  'raster bounds must be ordered',
);

const statisticsSchema = z.object({
  validPixels: z.number().int().nonnegative(),
  totalPixels: z.number().int().positive(),
  validFraction: finite.min(0).max(1),
  minimum: finite,
  maximum: finite,
  mean: finite,
  standardDeviation: finite.min(0),
  percentiles: z.object({ '5': finite, '25': finite, '50': finite, '75': finite, '95': finite }),
}).refine((stats) => stats.validPixels > 0 && stats.validPixels <= stats.totalPixels, 'invalid pixel counts');

const scanSchema = z.object({
  status: z.enum(['pending', 'clean', 'rejected']),
  reason: z.string().max(200).optional(),
  scanner: z.string().trim().min(1).max(200).optional(),
  scannedAt: z.string().datetime({ offset: true }).optional(),
});

export const rasterResultSchema = z.object({
  artifactRef: z.string().min(1).max(300).nullable().optional(),
  artifactBytes: z.number().int().nonnegative().max(2 * 1024 * 1024).default(0),
  artifactScan: scanSchema.optional(),
  metadata: z.object({
    source: rasterMetadataSchema,
    output: rasterMetadataSchema,
    dataset: z.object({
      inputFormat: z.enum(['netcdf', 'zarr']),
      variable: z.string().min(1).max(200),
      dimensions: z.array(z.string().min(1).max(200)).length(2),
      sourceAttributes: z.record(z.string(), z.string().max(500)),
    }).optional(),
  }),
  statistics: statisticsSchema,
  lineage: z.object({
    inputSha256: z.string().regex(/^[a-f0-9]{64}$/),
    inputBytes: z.number().int().positive().max(100 * 1024 * 1024),
    band: z.number().int().min(1).max(64),
    steps: z.array(z.record(z.string(), z.unknown())),
    processorVersion: z.string().min(1).max(100),
    processedAt: z.string().datetime({ offset: true }),
  }),
  limitations: z.array(z.string().max(2_000)),
}).superRefine((result, context) => {
  const scan = result.artifactScan;
  if (result.statistics.totalPixels !== result.metadata.output.width * result.metadata.output.height || Math.abs(result.statistics.validFraction - result.statistics.validPixels / result.statistics.totalPixels) > 1e-9) {
    context.addIssue({ code: 'custom', message: 'statistics do not match the output raster dimensions' });
  }
  if (scan?.status === 'clean') {
    if (!scan.scanner || !scan.scannedAt || !/^raster:[a-f0-9]{64}$/.test(result.artifactRef ?? '') || result.artifactBytes <= 0) {
      context.addIssue({ code: 'custom', message: 'clean artifacts require scanner provenance, a digest reference and stored bytes' });
    }
  } else if (scan?.status === 'rejected') {
    context.addIssue({ code: 'custom', message: 'rejected artifacts cannot be persisted' });
  } else if (result.artifactRef !== undefined && result.artifactRef !== null && !/^pending:[a-f0-9]{64}$/.test(result.artifactRef)) {
    context.addIssue({ code: 'custom', message: 'unscanned artifacts cannot have a published reference' });
  }
});

export type RasterProcessingResult = z.infer<typeof rasterResultSchema>;

export function parseRasterResult(result: unknown): RasterProcessingResult {
  return rasterResultSchema.parse(result);
}

export function rasterScanStatus(result: RasterProcessingResult): 'pending' | 'clean' | 'rejected' {
  return result.artifactScan?.status ?? 'pending';
}

export async function persistRasterAsset(input: {
  context: TenantContext;
  filename: string;
  result: unknown;
}): Promise<{ assetId: string; artifactRef: string; scanStatus: 'pending' | 'clean'; available: boolean }> {
  const parsed = parseRasterResult(input.result);
  const scanStatus = rasterScanStatus(parsed);
  if (scanStatus === 'rejected') throw new Error('rejected raster artifacts cannot be persisted');
  const format = parsed.metadata.dataset?.inputFormat ?? 'geotiff';
  const sourceHash = parsed.lineage.inputSha256;
  const tenantId = input.context.organizationId ?? input.context.userId;
  if (!tenantId) throw new Error('a tenant is required to persist raster assets');
  const tenantHash = createHash('sha256').update(tenantId).digest('hex').slice(0, 24);
  const artifactRef = scanStatus === 'clean'
    ? `raster:${tenantHash}:${parsed.artifactRef!.slice('raster:'.length)}`
    : `pending:${tenantHash}:${randomUUID()}`;
  const asset = await db.rasterAsset.create({
    data: {
      ownerId: input.context.userId,
      organizationId: input.context.organizationId,
      filename: input.filename.slice(0, 300),
      format,
      sourceHash,
      artifactRef,
      artifactBytes: parsed.artifactBytes,
      scanStatus,
      statsJson: JSON.stringify(parsed.statistics),
      lineageJson: JSON.stringify({ ...parsed.lineage, artifactScan: parsed.artifactScan }),
      scannedAt: scanStatus === 'clean' ? new Date(parsed.artifactScan!.scannedAt!) : null,
    },
  });
  if (scanStatus === 'clean') {
    await recordUsage({
      context: input.context,
      metric: 'storage_mb',
      quantity: Math.max(1, Math.ceil(parsed.artifactBytes / (1024 * 1024))),
      operationId: `raster-asset:${asset.id}`,
      billed: false,
    });
  }
  return { assetId: asset.id, artifactRef: asset.artifactRef, scanStatus, available: scanStatus === 'clean' };
}
