import { db } from '@/lib/db';
import { apiHandler, errorResponse, jsonResponse } from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { serializeOfflineMutation } from '@/lib/offline/server';

/** GET /api/v1/sync/mutations — durable queue for the authenticated scope. */
export const GET = apiHandler(async (req, { correlationId }) => {
  const context = await resolveTenantContext(req);
  if (!context.userId) return errorResponse(401, 'AUTH_REQUIRED', 'sign in to view the offline queue', correlationId);
  requirePermission(context, 'sync.write');
  const where = { userId: context.userId, organizationId: context.organizationId };
  const [mutations, aggregate] = await Promise.all([
    db.offlineMutation.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 100,
    }),
    db.offlineMutation.aggregate({ where: { ...where, status: 'synced' }, _max: { syncedAt: true } }),
  ]);
  const lastSync = aggregate._max?.syncedAt?.toISOString() ?? null;
  return jsonResponse({ mutations: mutations.map(serializeOfflineMutation), lastSync }, { correlationId });
});
