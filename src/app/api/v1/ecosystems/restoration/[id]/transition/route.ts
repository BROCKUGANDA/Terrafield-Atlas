import {
  apiHandler, clientKey, errorResponse, jsonResponse, parseBody,
  rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects,
} from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import {
  restorationReadScope, restorationTransitionAllowed, restorationTransitionSchema,
  serializeRestorationProject,
} from '@/lib/food-water/restoration';

type RestorationContext = { params: Promise<{ id: string }> };

export const POST = apiHandler<RestorationContext>((req, { correlationId, params }) => withIdempotency(req, `/api/v1/ecosystems/restoration/${req.nextUrl.pathname.split('/')[4]}/transition`, async (req, { userId }) => {
  const limit = await rateLimit(clientKey(req, 'ecosystems:transition'), { capacity: 20, refillPerMinute: 10 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const context = await resolveTenantContext(req);
  requirePermission(context, 'ecosystem.write');
  const { id } = await params;
  const parsed = await parseBody(req, restorationTransitionSchema);
  if (!parsed.ok) return parsed.res;
  const fields = parsed.data;
  return {
    commit: async (tx) => {
      const current = await tx.restorationProject.findFirst({ where: { AND: [{ id }, restorationReadScope(context)] } });
      if (!current) return errorResponse(404, 'NOT_FOUND', 'restoration project not found', correlationId);
      if (current.version !== fields.expectedVersion) return errorResponse(409, 'VERSION_CONFLICT', 'project version has changed', correlationId);
      const currentStatus = current.status as 'proposed' | 'active' | 'monitoring' | 'completed';
      if (!restorationTransitionAllowed(currentStatus, fields.status)) {
        return errorResponse(409, 'INVALID_PROJECT_TRANSITION', `${current.status} cannot transition to ${fields.status}`, correlationId);
      }
      const existingOutcome = current.outcomeJson ? JSON.parse(current.outcomeJson) as unknown : null;
      const outcome = fields.outcome ?? existingOutcome;
      if (fields.status === 'completed' && !outcome) {
        return errorResponse(400, 'OUTCOME_REQUIRED', 'completion requires a recorded outcome', correlationId);
      }
      if (fields.startedAt && current.startedAt && fields.startedAt !== current.startedAt.toISOString().slice(0, 10)) {
        return errorResponse(409, 'INVALID_PROJECT_STATE', 'startedAt cannot be changed after activation', correlationId);
      }
      const now = new Date();
      const startedAt = fields.status === 'active'
        ? new Date(`${fields.startedAt ?? now.toISOString().slice(0, 10)}T00:00:00.000Z`)
        : current.startedAt;
      const completedAt = fields.status === 'completed'
        ? new Date(`${fields.completedAt ?? now.toISOString().slice(0, 10)}T23:59:59.999Z`)
        : null;
      if (completedAt && startedAt && completedAt < startedAt) {
        return errorResponse(400, 'INVALID_PERIOD', 'completedAt must not precede startedAt', correlationId);
      }
      const updated = await tx.restorationProject.updateMany({
        where: { id, status: current.status, version: fields.expectedVersion, ...restorationReadScope(context) },
        data: {
          status: fields.status,
          startedAt,
          completedAt,
          ...(outcome ? { outcomeJson: JSON.stringify(outcome) } : {}),
          version: { increment: 1 },
        },
      });
      if (updated.count !== 1) return errorResponse(409, 'VERSION_CONFLICT', 'project was changed concurrently', correlationId);
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: `ecosystem.project.${fields.status}`,
        targetId: id,
        organizationId: context.organizationId,
        aggregateType: 'RestorationProject',
        aggregateId: id,
        eventType: `ecosystem.project.${fields.status}`,
        payload: { from: current.status, to: fields.status, outcomeRecorded: Boolean(outcome) },
      });
      const row = await tx.restorationProject.findUniqueOrThrow({ where: { id } });
      return jsonResponse({ project: serializeRestorationProject(row) }, { correlationId });
    },
  };
}));
