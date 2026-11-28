import { db } from '@/lib/db';
import {
  apiHandler, clientKey, errorResponse, jsonResponse, parseBody,
  rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects,
} from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { restorationReadScope, restorationUpdateSchema, serializeRestorationProject } from '@/lib/food-water/restoration';

type RestorationContext = { params: Promise<{ id: string }> };

export const GET = apiHandler<RestorationContext>(async (req, { correlationId, params }) => {
  const limit = await rateLimit(clientKey(req, 'ecosystems:read'), { capacity: 60, refillPerMinute: 60 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const context = await resolveTenantContext(req);
  requirePermission(context, 'ecosystem.write');
  const { id } = await params;
  const row = await db.restorationProject.findFirst({ where: { AND: [{ id }, restorationReadScope(context)] } });
  if (!row) return errorResponse(404, 'NOT_FOUND', 'restoration project not found', correlationId);
  return jsonResponse({ project: serializeRestorationProject(row) }, { correlationId });
});

export const PATCH = apiHandler<RestorationContext>((req, { correlationId, params }) => withIdempotency(req, `/api/v1/ecosystems/restoration/${req.nextUrl.pathname.split('/')[4]}`, async (req, { userId }) => {
  const limit = await rateLimit(clientKey(req, 'ecosystems:update'), { capacity: 20, refillPerMinute: 10 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const context = await resolveTenantContext(req);
  requirePermission(context, 'ecosystem.write');
  const { id } = await params;
  const parsed = await parseBody(req, restorationUpdateSchema);
  if (!parsed.ok) return parsed.res;
  const { expectedVersion, ...changes } = parsed.data;
  return {
    commit: async (tx) => {
      const current = await tx.restorationProject.findFirst({ where: { AND: [{ id }, restorationReadScope(context)] } });
      if (!current) return errorResponse(404, 'NOT_FOUND', 'restoration project not found', correlationId);
      if (current.status === 'completed') return errorResponse(409, 'INVALID_PROJECT_STATE', 'completed projects are immutable', correlationId);
      if (current.version !== expectedVersion) return errorResponse(409, 'VERSION_CONFLICT', 'project version has changed', correlationId);
      const updated = await tx.restorationProject.updateMany({
        where: { id, status: { not: 'completed' }, version: expectedVersion, ...restorationReadScope(context) },
        data: {
          ...(changes.name !== undefined ? { name: changes.name } : {}),
          ...(changes.region !== undefined ? { region: changes.region } : {}),
          ...(changes.description !== undefined ? { description: changes.description } : {}),
          ...(changes.geometry !== undefined ? { geometryGeoJson: JSON.stringify(changes.geometry) } : {}),
          ...(changes.outcome !== undefined ? { outcomeJson: JSON.stringify(changes.outcome) } : {}),
          version: { increment: 1 },
        },
      });
      if (updated.count !== 1) return errorResponse(409, 'VERSION_CONFLICT', 'project was changed concurrently', correlationId);
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'ecosystem.project.update',
        targetId: id,
        organizationId: context.organizationId,
        aggregateType: 'RestorationProject',
        aggregateId: id,
        eventType: 'ecosystem.project.updated',
        payload: { status: current.status },
      });
      const row = await tx.restorationProject.findUniqueOrThrow({ where: { id } });
      return jsonResponse({ project: serializeRestorationProject(row) }, { correlationId });
    },
  };
}));
