import { z } from 'zod';
import { db } from '@/lib/db';
import {
  apiHandler, clientKey, dateRangeSchema, errorResponse, jsonResponse, rateLimit, rateLimitResponse,
} from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import {
  IMPACT_OBSERVATION_CAP, impactDefinitionReadScope, impactObservationReadScope, serializeImpactMetric,
} from '../../service';

const querySchema = dateRangeSchema.extend({
  verificationStatus: z.enum(['unverified', 'verified']).optional(),
});

type ImpactContext = { params: Promise<{ key: string }> };

export const GET = apiHandler<ImpactContext>(async (req, { correlationId, params }) => {
  const limit = await rateLimit(clientKey(req, 'impact:read'), { capacity: 60, refillPerMinute: 60 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const query = querySchema.parse(Object.fromEntries(new URL(req.url).searchParams.entries()));
  const context = await resolveTenantContext(req);
  if (context.userId) requirePermission(context, 'impact.read');
  const { key } = await params;
  const definition = await db.impactMetricDefinition.findFirst({
    where: { AND: [impactDefinitionReadScope(context), { key }] },
  });
  if (!definition) return errorResponse(404, 'NOT_FOUND', 'impact metric definition not found', correlationId);
  const start = new Date(`${query.from}T00:00:00.000Z`);
  const end = new Date(`${query.to}T23:59:59.999Z`);
  const rows = await db.impactMetricObservation.findMany({
    where: {
      AND: [
        impactObservationReadScope(context),
        { definitionId: definition.id },
        { periodStart: { lte: end }, periodEnd: { gte: start } },
        ...(query.verificationStatus ? [{ verificationStatus: query.verificationStatus }] : []),
      ],
    },
    orderBy: [{ measuredAt: 'desc' }, { id: 'desc' }],
    take: IMPACT_OBSERVATION_CAP + 1,
  });
  return jsonResponse({
    metric: serializeImpactMetric(definition, rows, { from: query.from, to: query.to }),
    emptyState: rows.length === 0 ? 'No visible observations overlap this period. The metric value is null, not zero.' : null,
  }, { correlationId });
});

export const dynamic = 'force-dynamic';
