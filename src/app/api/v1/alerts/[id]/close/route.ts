import { apiHandler, clientKey, errorResponse, jsonResponse, parseBody, rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects } from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { closeAlertSchema } from '@/lib/hazards/contracts';
import { findOwnedAlert, serializeAlert } from '@/lib/hazards/service';

type AlertCtx = { params: Promise<{ id: string }> };

export const POST = apiHandler<AlertCtx>((req, { correlationId, params }) => withIdempotency(req, `/api/v1/alerts/${req.nextUrl.pathname.split('/').at(-2)}/close`, async (req, { userId }) => {
  const { id } = await params;
  const context = await resolveTenantContext(req);
  requirePermission(context, 'hazard.review');
  const limit = await rateLimit(clientKey(req, 'alerts:close'), { capacity: 30, refillPerMinute: 15 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const parsed = await parseBody(req, closeAlertSchema);
  if (!parsed.ok) return parsed.res;
  const existing = await findOwnedAlert(id, context);
  if (!existing) return errorResponse(404, 'NOT_FOUND', 'intelligence alert not found', correlationId);
  if (existing.status === 'closed') return errorResponse(409, 'INVALID_STATE', 'alert is already closed', correlationId);
  return {
    commit: async (tx) => {
      const current = await tx.intelligenceAlert.findUnique({ where: { id } });
      if (!current || current.status === 'closed') return errorResponse(409, 'INVALID_STATE', 'alert is already closed', correlationId);
      const alert = await tx.intelligenceAlert.update({
        where: { id },
        data: { status: 'closed', version: { increment: 1 } },
        include: { deliveries: { orderBy: { createdAt: 'asc' } } },
      });
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'hazard.alert.close',
        targetId: id,
        detail: parsed.data.reason,
        organizationId: context.organizationId,
        aggregateType: 'IntelligenceAlert',
        aggregateId: id,
        eventType: 'hazard.alert.closed',
        payload: { reason: parsed.data.reason },
      });
      return jsonResponse({ alert: serializeAlert(alert) }, { correlationId });
    },
  };
}));
