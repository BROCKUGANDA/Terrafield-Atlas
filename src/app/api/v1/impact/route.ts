import { z } from 'zod';
import { db } from '@/lib/db';
import {
  apiHandler, clientKey, dateRangeSchema, jsonResponse, rateLimit, rateLimitResponse,
} from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import {
  IMPACT_DEFINITION_CAP, IMPACT_OBSERVATION_CAP, impactDefinitionReadScope, impactObservationReadScope, serializeImpactMetric,
} from './service';

const querySchema = dateRangeSchema.extend({
  key: z.string().trim().min(1).max(160).optional(),
  securityClass: z.enum(['public', 'internal', 'restricted']).optional(),
  verificationStatus: z.enum(['unverified', 'verified']).optional(),
});

export const GET = apiHandler(async (req, { correlationId }) => {
  const limit = await rateLimit(clientKey(req, 'impact:list'), { capacity: 60, refillPerMinute: 60 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const query = querySchema.parse(Object.fromEntries(new URL(req.url).searchParams.entries()));
  const context = await resolveTenantContext(req);
  if (context.userId) requirePermission(context, 'impact.read');
  const definitions = await db.impactMetricDefinition.findMany({
    where: {
      ...impactDefinitionReadScope(context),
      ...(query.key ? { key: query.key } : {}),
      ...(query.securityClass ? { securityClass: query.securityClass } : {}),
    },
    orderBy: [{ key: 'asc' }, { id: 'asc' }],
    take: IMPACT_DEFINITION_CAP + 1,
  });
  const page = definitions.slice(0, IMPACT_DEFINITION_CAP);
  const start = new Date(`${query.from}T00:00:00.000Z`);
  const end = new Date(`${query.to}T23:59:59.999Z`);
  const metrics = await Promise.all(page.map(async (definition) => {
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
    return serializeImpactMetric(definition, rows, { from: query.from, to: query.to });
  }));
  return jsonResponse({
    metrics,
    count: metrics.length,
    definitionsTruncated: definitions.length > IMPACT_DEFINITION_CAP,
    emptyState: metrics.length === 0
      ? 'No visible impact metric definitions match this period and filter. No values have been fabricated.'
      : null,
  }, { correlationId });
});

export const dynamic = 'force-dynamic';
