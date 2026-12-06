import { db } from '@/lib/db';
import {
  apiHandler, clientKey, decodeCursor, encodeCursor, errorResponse, jsonResponse,
  paginationSchema, parseBody, rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects,
} from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext, visibleFarmScope } from '@/lib/tenancy';
import { assertFarmWritable, fieldCreateData, fieldCreateSchema } from '@/lib/offline/domain';
import { fieldBoundariesOverlap } from '@/lib/geo';

/** GET /api/v1/fields — list fields visible through their parent farm. */
export const GET = apiHandler(async (req, { correlationId }) => {
  const query = paginationSchema(100, 50).parse(Object.fromEntries(new URL(req.url).searchParams.entries()));
  const context = await resolveTenantContext(req);
  const farmId = new URL(req.url).searchParams.get('farmId');
  const rows = await db.field.findMany({
    where: {
      farm: visibleFarmScope(context),
      ...(farmId ? { farmId } : {}),
    },
    ...(query.cursor ? { cursor: { id: decodeCursor(query.cursor) }, skip: 1 } : {}),
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: query.limit + 1,
  });
  const page = rows.slice(0, query.limit);
  return jsonResponse({
    fields: page,
    count: page.length,
    nextCursor: rows.length > query.limit ? encodeCursor(page[page.length - 1].id) : null,
  }, { correlationId });
});

/** POST /api/v1/fields — create a field inside an authenticated farm. */
export const POST = apiHandler((req, { correlationId }) => withIdempotency(req, '/api/v1/fields', async (req, { userId }) => {
  const rl = await rateLimit(clientKey(req, 'fields:create'), { capacity: 20, refillPerMinute: 10 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, correlationId);
  const parsed = await parseBody(req, fieldCreateSchema);
  if (!parsed.ok) return parsed.res;
  const context = await resolveTenantContext(req);
  requirePermission(context, 'farm.write');
  const farm = await assertFarmWritable(parsed.data.farmId, context);
  const data = fieldCreateData(parsed.data, userId, context.organizationId);
  if (farm.organizationId !== context.organizationId) {
    return errorResponse(403, 'ORGANIZATION_MISMATCH', 'field scope must match the active workspace', correlationId);
  }
  if (typeof data.boundaryGeoJson === 'string') {
    const siblings = await db.field.findMany({ where: { farmId: parsed.data.farmId }, select: { id: true, name: true, boundaryGeoJson: true } });
    const conflict = siblings.find((sibling) => sibling.boundaryGeoJson && fieldBoundariesOverlap(data.boundaryGeoJson as string, sibling.boundaryGeoJson));
    if (conflict) return errorResponse(400, 'FIELD_BOUNDARY_OVERLAP', 'field boundary overlaps an existing field on this farm', correlationId, { conflictingFieldId: conflict.id, conflictingFieldName: conflict.name });
  }
  return {
    commit: async (tx) => {
      const field = await tx.field.create({ data });
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'field.create',
        targetId: field.id,
        detail: `${field.name} · ${field.areaHa?.toFixed(2) ?? '0'} ha`,
        organizationId: context.organizationId,
        aggregateType: 'Field',
        aggregateId: field.id,
        eventType: 'field.created',
        payload: { fieldId: field.id, farmId: field.farmId, areaHa: field.areaHa },
      });
      return jsonResponse({ field }, { status: 201, correlationId });
    },
  };
}));
