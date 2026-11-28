import { apiHandler, clientKey, errorResponse, jsonResponse, parseBody, rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects } from '@/lib/api/helpers';
import { resolveTenantContext } from '@/lib/tenancy';
import { acknowledgeAlertSchema } from '@/lib/hazards/contracts';
import { findOwnedAlert, serializeAlert } from '@/lib/hazards/service';

type AlertCtx = { params: Promise<{ id: string }> };

export const POST = apiHandler<AlertCtx>((req, { correlationId, params }) => withIdempotency(req, `/api/v1/alerts/${req.nextUrl.pathname.split('/').at(-2)}/acknowledge`, async (req, { userId }) => {
  const { id } = await params;
  const context = await resolveTenantContext(req);
  if (!context.userId) return errorResponse(401, 'AUTH_REQUIRED', 'a verified actor is required', correlationId);
  const limit = await rateLimit(clientKey(req, 'alerts:acknowledge'), { capacity: 60, refillPerMinute: 30 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const parsed = await parseBody(req, acknowledgeAlertSchema);
  if (!parsed.ok) return parsed.res;
  const existing = await findOwnedAlert(id, context);
  if (!existing) return errorResponse(404, 'NOT_FOUND', 'intelligence alert not found', correlationId);
  if (!['issued', 'delivered'].includes(existing.status)) {
    return errorResponse(409, 'INVALID_STATE', 'only an issued or delivered alert can be acknowledged', correlationId);
  }
  return {
    commit: async (tx) => {
      const current = await tx.intelligenceAlert.findUnique({ where: { id }, include: { deliveries: true } });
      if (!current || !['issued', 'delivered'].includes(current.status)) {
        return errorResponse(409, 'INVALID_STATE', 'only an issued or delivered alert can be acknowledged', correlationId);
      }
      const alert = await tx.intelligenceAlert.update({
        where: { id },
        data: {
          status: 'acknowledged',
          acknowledgedByUserId: userId,
          acknowledgedAt: new Date(),
          version: { increment: 1 },
        },
        include: { deliveries: { orderBy: { createdAt: 'asc' } } },
      });
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'hazard.alert.acknowledge',
        targetId: id,
        detail: parsed.data.note,
        organizationId: context.organizationId,
        aggregateType: 'IntelligenceAlert',
        aggregateId: id,
        eventType: 'hazard.alert.acknowledged',
        payload: { acknowledgedByUserId: userId },
      });
      return jsonResponse({ alert: serializeAlert(alert) }, { correlationId });
    },
  };
}));
