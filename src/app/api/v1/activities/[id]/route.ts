import { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import {
  apiHandler, clientKey, errorResponse, jsonResponse, parseBody,
  rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects,
} from '@/lib/api/helpers';
import { canReadResource, canWriteResource, requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { activityPatchSchema, activityUpdateData } from '@/lib/offline/domain';

type ActivityCtx = { params: Promise<{ id: string }> };

export const GET = apiHandler<ActivityCtx>(async (req, { correlationId, params }) => {
  const { id } = await params;
  const context = await resolveTenantContext(req);
  const activity = await db.farmActivity.findUnique({ where: { id } });
  if (!activity || !canReadResource(context, activity)) return errorResponse(404, 'NOT_FOUND', 'activity not found', correlationId);
  return jsonResponse({ activity }, { correlationId });
});

export const PATCH = apiHandler<ActivityCtx>((req, { correlationId, params }) => withIdempotency(req, `/api/v1/activities/${req.nextUrl.pathname.split('/').at(-1)}`, async (req, { userId }) => {
  const { id } = await params;
  const rl = await rateLimit(clientKey(req, 'activities:update'), { capacity: 20, refillPerMinute: 10 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, correlationId);
  const parsed = await parseBody(req, activityPatchSchema);
  if (!parsed.ok) return parsed.res;
  const context = await resolveTenantContext(req);
  requirePermission(context, 'farm.write');
  const existing = await db.farmActivity.findUnique({ where: { id } });
  if (!existing || !canWriteResource(context, existing)) return errorResponse(404, 'NOT_FOUND', 'activity not found', correlationId);
  if (parsed.data.baseVersion !== undefined && parsed.data.baseVersion !== existing.version) {
    return errorResponse(409, 'VERSION_CONFLICT', 'activity changed on the server; refetch before updating', correlationId, { currentVersion: existing.version });
  }
  const data = activityUpdateData(parsed.data);
  return {
    commit: async (tx) => {
      let activity;
      try {
        activity = await tx.farmActivity.update({
          where: { id, ...(parsed.data.baseVersion !== undefined ? { version: parsed.data.baseVersion } : {}) },
          data: { ...data, version: { increment: 1 } },
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
          return errorResponse(409, 'VERSION_CONFLICT', 'activity changed on the server; refetch before updating', correlationId);
        }
        throw error;
      }
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'farm_activity.update',
        targetId: id,
        detail: `version ${existing.version} → ${activity.version}`,
        organizationId: context.organizationId,
        aggregateType: 'FarmActivity',
        aggregateId: id,
        eventType: 'farm_activity.updated',
        payload: { activityId: id, farmId: activity.farmId, baseVersion: existing.version, version: activity.version },
      });
      return jsonResponse({ activity }, { correlationId });
    },
  };
}));

export const DELETE = apiHandler<ActivityCtx>((req, { correlationId, params }) => withIdempotency(req, `/api/v1/activities/${req.nextUrl.pathname.split('/').at(-1)}`, async (req, { userId }) => {
  const { id } = await params;
  const rl = await rateLimit(clientKey(req, 'activities:delete'), { capacity: 10, refillPerMinute: 5 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, correlationId);
  const context = await resolveTenantContext(req);
  requirePermission(context, 'farm.write');
  const existing = await db.farmActivity.findUnique({ where: { id } });
  if (!existing || !canWriteResource(context, existing)) return errorResponse(404, 'NOT_FOUND', 'activity not found', correlationId);
  return {
    commit: async (tx) => {
      await tx.farmActivity.delete({ where: { id } });
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'farm_activity.delete',
        targetId: id,
        detail: `${existing.type} · ${existing.occurredAt.toISOString()}`,
        organizationId: context.organizationId,
        aggregateType: 'Farm',
        aggregateId: existing.farmId,
        eventType: 'farm_activity.deleted',
        payload: { activityId: id, farmId: existing.farmId },
      });
      return jsonResponse({ deleted: { id } }, { correlationId });
    },
  };
}));
