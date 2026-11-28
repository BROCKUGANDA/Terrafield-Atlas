import { z } from 'zod';
import { db } from '@/lib/db';
import {
  apiHandler, clientKey, errorResponse, jsonResponse, parseBody,
  rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects,
} from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { assertOfflineMutationScope, parseOfflineMutationInput } from '@/lib/offline/domain';
import { serializeOfflineMutation } from '@/lib/offline/server';

type MutationCtx = { params: Promise<{ id: string }> };
const resolveSchema = z.object({
  baseVersion: z.number().int().min(0),
  payload: z.unknown().optional(),
}).strict();

/** PATCH /api/v1/sync/mutations/{id} — resolve a conflict after a fresh refetch. */
export const PATCH = apiHandler<MutationCtx>((req, { correlationId, params }) => withIdempotency(req, `/api/v1/sync/mutations/${req.nextUrl.pathname.split('/').at(-1)}`, async (req, { userId }) => {
  const { id } = await params;
  const rl = await rateLimit(clientKey(req, 'sync:resolve'), { capacity: 20, refillPerMinute: 10 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, correlationId);
  const parsedBody = await parseBody(req, resolveSchema);
  if (!parsedBody.ok) return parsedBody.res;
  const context = await resolveTenantContext(req);
  requirePermission(context, 'sync.write');
  const existing = await db.offlineMutation.findUnique({ where: { id } });
  if (!existing || existing.userId !== userId || existing.organizationId !== context.organizationId) {
    return errorResponse(404, 'NOT_FOUND', 'offline mutation not found', correlationId);
  }
  if (existing.status === 'synced') return errorResponse(409, 'ALREADY_SYNCED', 'this mutation is already synced', correlationId);
  const parsed = parseOfflineMutationInput({
    entityType: existing.entityType,
    entityId: existing.entityId,
    clientMutationId: existing.clientMutationId,
    baseVersion: parsedBody.data.baseVersion,
    operation: existing.operation,
    payload: parsedBody.data.payload === undefined ? JSON.parse(existing.payloadJson) : parsedBody.data.payload,
  });
  if (!parsed.ok) return errorResponse(400, 'INVALID_OFFLINE_PAYLOAD', parsed.error, correlationId);
  await assertOfflineMutationScope(parsed.value, context);
  return {
    commit: async (tx) => {
      const mutation = await tx.offlineMutation.update({
        where: { id },
        data: {
          baseVersion: parsed.value.baseVersion,
          payloadJson: JSON.stringify(parsed.value.payload),
          status: 'pending',
          error: null,
          version: { increment: 1 },
        },
      });
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'offline_mutation.resolve',
        targetId: id,
        detail: `baseVersion ${existing.baseVersion} → ${parsed.value.baseVersion}`,
        organizationId: context.organizationId,
        aggregateType: 'OfflineMutation',
        aggregateId: id,
        eventType: 'offline_mutation.resolved',
        payload: { mutationId: id, clientMutationId: mutation.clientMutationId, baseVersion: parsed.value.baseVersion },
      });
      return jsonResponse({ mutation: serializeOfflineMutation(mutation) }, { correlationId });
    },
  };
}));

/** DELETE /api/v1/sync/mutations/{id} — discard an unsynced local intention. */
export const DELETE = apiHandler<MutationCtx>((req, { correlationId, params }) => withIdempotency(req, `/api/v1/sync/mutations/${req.nextUrl.pathname.split('/').at(-1)}`, async (req, { userId }) => {
  const { id } = await params;
  const rl = await rateLimit(clientKey(req, 'sync:discard'), { capacity: 20, refillPerMinute: 10 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, correlationId);
  const context = await resolveTenantContext(req);
  requirePermission(context, 'sync.write');
  const existing = await db.offlineMutation.findUnique({ where: { id } });
  if (!existing || existing.userId !== userId || existing.organizationId !== context.organizationId) {
    return errorResponse(404, 'NOT_FOUND', 'offline mutation not found', correlationId);
  }
  if (existing.status === 'synced') return errorResponse(409, 'ALREADY_SYNCED', 'synced mutations remain in the audit queue', correlationId);
  let aggregateType = 'OfflineMutation';
  let aggregateId = id;
  if (existing.operation === 'create') {
    const parsed = parseOfflineMutationInput({
      entityType: existing.entityType, entityId: existing.entityId, clientMutationId: existing.clientMutationId,
      baseVersion: existing.baseVersion, operation: existing.operation, payload: JSON.parse(existing.payloadJson),
    });
    if (parsed.ok && 'farmId' in parsed.value.payload) {
      aggregateType = 'Farm';
      aggregateId = parsed.value.payload.farmId;
    }
  } else if (existing.entityType === 'Field') {
    const field = await db.field.findUnique({ where: { id: existing.entityId }, select: { farmId: true } });
    if (field) { aggregateType = 'Farm'; aggregateId = field.farmId; }
  } else {
    const activity = await db.farmActivity.findUnique({ where: { id: existing.entityId }, select: { farmId: true } });
    if (activity) { aggregateType = 'Farm'; aggregateId = activity.farmId; }
  }
  return {
    commit: async (tx) => {
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'offline_mutation.discard',
        targetId: id,
        detail: existing.clientMutationId,
        organizationId: context.organizationId,
        aggregateType,
        aggregateId,
        eventType: 'offline_mutation.discarded',
        payload: { mutationId: id, clientMutationId: existing.clientMutationId },
      });
      await tx.offlineMutation.delete({ where: { id } });
      return jsonResponse({ discarded: { id } }, { correlationId });
    },
  };
}));
