import { db } from '@/lib/db';
import {
  apiHandler, clientKey, decodeCursor, encodeCursor, errorResponse, jsonResponse,
  paginationSchema, parseBody, rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects,
} from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext, visibleFarmScope } from '@/lib/tenancy';
import { activityCreateData, activityCreateSchema, activityMatchesInput, assertFarmWritable } from '@/lib/offline/domain';

/** GET /api/v1/activities — list farm activities visible to the caller. */
export const GET = apiHandler(async (req, { correlationId }) => {
  const query = paginationSchema(100, 50).parse(Object.fromEntries(new URL(req.url).searchParams.entries()));
  const context = await resolveTenantContext(req);
  const params = new URL(req.url).searchParams;
  const farmId = params.get('farmId');
  const type = params.get('type');
  const rows = await db.farmActivity.findMany({
    where: {
      farm: visibleFarmScope(context),
      ...(farmId ? { farmId } : {}),
      ...(type ? { type } : {}),
    },
    ...(query.cursor ? { cursor: { id: decodeCursor(query.cursor) }, skip: 1 } : {}),
    orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
    take: query.limit + 1,
  });
  const page = rows.slice(0, query.limit);
  return jsonResponse({
    activities: page,
    count: page.length,
    nextCursor: rows.length > query.limit ? encodeCursor(page[page.length - 1].id) : null,
  }, { correlationId });
});

/** POST /api/v1/activities — clientMutationId makes creation replay-safe. */
export const POST = apiHandler((req, { correlationId }) => withIdempotency(req, '/api/v1/activities', async (req, { userId }) => {
  const rl = await rateLimit(clientKey(req, 'activities:create'), { capacity: 30, refillPerMinute: 15 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, correlationId);
  const parsed = await parseBody(req, activityCreateSchema);
  if (!parsed.ok) return parsed.res;
  const context = await resolveTenantContext(req);
  requirePermission(context, 'farm.write');
  await assertFarmWritable(parsed.data.farmId, context);
  const existing = await db.farmActivity.findUnique({ where: { clientMutationId: parsed.data.clientMutationId } });
  if (existing) {
    if (existing.ownerId !== userId || existing.organizationId !== context.organizationId || !activityMatchesInput(existing, parsed.data)) {
      return errorResponse(409, 'CLIENT_MUTATION_CONFLICT', 'clientMutationId was already used for a different activity', correlationId);
    }
    return jsonResponse({ activity: existing, replayed: true }, { correlationId });
  }
  const data = activityCreateData(parsed.data, userId, context.organizationId);
  return {
    commit: async (tx) => {
      const raced = await tx.farmActivity.findUnique({ where: { clientMutationId: parsed.data.clientMutationId } });
      if (raced) {
        if (raced.ownerId !== userId || raced.organizationId !== context.organizationId || !activityMatchesInput(raced, parsed.data)) {
          return errorResponse(409, 'CLIENT_MUTATION_CONFLICT', 'clientMutationId was already used for a different activity', correlationId);
        }
        return jsonResponse({ activity: raced, replayed: true }, { correlationId });
      }
      const activity = await tx.farmActivity.create({ data });
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'farm_activity.create',
        targetId: activity.id,
        detail: `${activity.type} · ${activity.occurredAt.toISOString()}`,
        organizationId: context.organizationId,
        aggregateType: 'FarmActivity',
        aggregateId: activity.id,
        eventType: 'farm_activity.created',
        payload: { activityId: activity.id, farmId: activity.farmId, clientMutationId: activity.clientMutationId },
      });
      return jsonResponse({ activity, replayed: false }, { status: 201, correlationId });
    },
  };
}));
