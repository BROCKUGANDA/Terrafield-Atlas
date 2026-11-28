import { apiHandler, clientKey, errorResponse, jsonResponse, parseBody, rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects } from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { recordDeliverySchema } from '@/lib/hazards/contracts';
import { findOwnedAlert, serializeDelivery } from '@/lib/hazards/service';

type AlertCtx = { params: Promise<{ id: string }> };

export const GET = apiHandler<AlertCtx>(async (req, { correlationId, params }) => {
  const { id } = await params;
  const context = await resolveTenantContext(req);
  if (!context.userId) return errorResponse(401, 'AUTH_REQUIRED', 'a verified account is required', correlationId);
  const alert = await findOwnedAlert(id, context);
  if (!alert) return errorResponse(404, 'NOT_FOUND', 'intelligence alert not found', correlationId);
  return jsonResponse({ deliveries: alert.deliveries.map(serializeDelivery) }, { correlationId });
});

export const POST = apiHandler<AlertCtx>((req, { correlationId, params }) => withIdempotency(req, `/api/v1/alerts/${req.nextUrl.pathname.split('/').at(-2)}/deliveries`, async (req, { userId }) => {
  const { id } = await params;
  const context = await resolveTenantContext(req);
  requirePermission(context, 'hazard.review');
  const limit = await rateLimit(clientKey(req, 'alerts:delivery-record'), { capacity: 60, refillPerMinute: 30 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const parsed = await parseBody(req, recordDeliverySchema);
  if (!parsed.ok) return parsed.res;
  const alert = await findOwnedAlert(id, context);
  if (!alert) return errorResponse(404, 'NOT_FOUND', 'intelligence alert not found', correlationId);
  if (alert.status === 'closed') return errorResponse(409, 'INVALID_STATE', 'delivery states cannot change after alert closure', correlationId);
  const event = parsed.data;
  const occurredAt = new Date(event.occurredAt);
  if (occurredAt.getTime() < alert.issuedAt.getTime() - 5 * 60_000) {
    return errorResponse(400, 'INVALID_DELIVERY_EVENT', 'provider event time precedes alert issuance', correlationId);
  }
  return {
    commit: async (tx) => {
      const currentAlert = await tx.intelligenceAlert.findUnique({ where: { id } });
      if (!currentAlert || currentAlert.status === 'closed') return errorResponse(409, 'INVALID_STATE', 'delivery states cannot change after alert closure', correlationId);
      const delivery = await tx.alertDelivery.findFirst({ where: { id: event.deliveryId, alertId: id } });
      if (!delivery) return errorResponse(404, 'NOT_FOUND', 'alert delivery not found', correlationId);
      const allowed = delivery.status === 'failed'
        ? event.status === 'accepted'
        : delivery.status === 'pending'
          ? ['accepted', 'delivered', 'failed'].includes(event.status)
          : delivery.status === 'accepted'
            ? ['accepted', 'delivered', 'failed'].includes(event.status)
            : false;
      if (!allowed) return errorResponse(409, 'INVALID_DELIVERY_TRANSITION', 'provider event does not represent a valid forward delivery transition', correlationId);
      const updated = await tx.alertDelivery.update({
        where: { id: delivery.id },
        data: {
          status: event.status,
          providerRef: event.providerRef,
          attemptedAt: delivery.attemptedAt ?? occurredAt,
          deliveredAt: event.status === 'delivered' ? occurredAt : null,
          error: event.status === 'failed' ? event.error : null,
          version: { increment: 1 },
        },
      });
      if (event.status === 'delivered' && currentAlert.status === 'issued') {
        await tx.intelligenceAlert.update({ where: { id }, data: { status: 'delivered', version: { increment: 1 } } });
      }
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'hazard.alert.delivery.record',
        targetId: delivery.id,
        detail: event.error,
        organizationId: context.organizationId,
        aggregateType: 'AlertDelivery',
        aggregateId: delivery.id,
        eventType: `hazard.alert.delivery.${event.status}`,
        payload: {
          alertId: id,
          channel: delivery.channel,
          providerRef: event.providerRef,
          providerEventId: event.providerEventId,
          occurredAt: event.occurredAt,
        },
      });
      return jsonResponse({ delivery: serializeDelivery(updated) }, { correlationId });
    },
  };
}));
