import { z } from 'zod';
import { apiHandler, clientKey, errorResponse, jsonResponse, parseBody, rateLimit, rateLimitResponse } from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { replayOfflineMutation } from '@/lib/offline/server';

const replaySchema = z.object({ clientMutationId: z.string().regex(/^[A-Za-z0-9_-]{8,128}$/) }).strict();

/** POST /api/v1/sync/replay — apply one queued mutation exactly once. */
export const POST = apiHandler(async (req, { correlationId }) => {
  const rl = await rateLimit(clientKey(req, 'sync:replay'), { capacity: 60, refillPerMinute: 30 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, correlationId);
  const parsed = await parseBody(req, replaySchema);
  if (!parsed.ok) return parsed.res;
  const context = await resolveTenantContext(req);
  requirePermission(context, 'sync.write');
  const result = await replayOfflineMutation(parsed.data.clientMutationId, context);
  if (result.status === 'synced') {
    return jsonResponse({ mutation: result.mutation, entity: result.entity, replayed: result.replayed, status: 'synced' }, { correlationId });
  }
  if (result.status === 'conflict') {
    return errorResponse(409, 'VERSION_CONFLICT', 'the offline update is based on an older version; refetch and resolve it before retrying', correlationId, {
      currentVersion: result.currentVersion,
      mutation: result.mutation,
    });
  }
  return errorResponse(result.httpStatus, result.code, result.message, correlationId, { mutation: result.mutation });
});
