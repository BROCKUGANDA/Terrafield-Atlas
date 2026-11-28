import { z } from 'zod';
import { db } from '@/lib/db';
import {
  apiHandler, clientKey, errorResponse, jsonResponse, parseBody,
  rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects,
} from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { assertOfflineMutationScope, parseOfflineMutationInput, sameOfflineMutation } from '@/lib/offline/domain';
import { serializeOfflineMutation } from '@/lib/offline/server';

/** POST /api/v1/sync/enqueue — validate and durably enqueue one client mutation. */
export const POST = apiHandler((req, { correlationId }) => withIdempotency(req, '/api/v1/sync/enqueue', async (req, { userId }) => {
  const rl = await rateLimit(clientKey(req, 'sync:enqueue'), { capacity: 60, refillPerMinute: 30 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, correlationId);
  const parsedBody = await parseBody(req, z.unknown());
  if (!parsedBody.ok) return parsedBody.res;
  const parsed = parseOfflineMutationInput(parsedBody.data);
  if (!parsed.ok) return errorResponse(400, 'INVALID_OFFLINE_PAYLOAD', parsed.error, correlationId);
  const context = await resolveTenantContext(req);
  requirePermission(context, 'sync.write');
  await assertOfflineMutationScope(parsed.value, context);
  const existing = await db.offlineMutation.findUnique({ where: { clientMutationId: parsed.value.clientMutationId } });
  if (existing) {
    if (existing.userId !== userId || existing.organizationId !== context.organizationId || !sameOfflineMutation(serializeOfflineMutation(existing), parsed.value)) {
      return errorResponse(409, 'CLIENT_MUTATION_CONFLICT', 'clientMutationId was already used for a different mutation', correlationId);
    }
    return jsonResponse({ mutation: serializeOfflineMutation(existing), queued: false, replayed: true }, { correlationId });
  }
  return {
    commit: async (tx) => {
      const mutation = await tx.offlineMutation.create({ data: {
        ownerId: userId,
        userId,
        organizationId: context.organizationId,
        entityType: parsed.value.entityType,
        entityId: parsed.value.entityId,
        clientMutationId: parsed.value.clientMutationId,
        baseVersion: parsed.value.baseVersion,
        operation: parsed.value.operation,
        payloadJson: JSON.stringify(parsed.value.payload),
        status: 'pending',
      } });
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'offline_mutation.enqueue',
        targetId: mutation.id,
        detail: `${mutation.entityType} ${mutation.operation} · ${mutation.clientMutationId}`,
        organizationId: context.organizationId,
        aggregateType: 'OfflineMutation',
        aggregateId: mutation.id,
        eventType: 'offline_mutation.queued',
        payload: { mutationId: mutation.id, entityType: mutation.entityType, entityId: mutation.entityId, clientMutationId: mutation.clientMutationId },
      });
      return jsonResponse({ mutation: serializeOfflineMutation(mutation), queued: true, replayed: false }, { status: 202, correlationId });
    },
  };
}));
