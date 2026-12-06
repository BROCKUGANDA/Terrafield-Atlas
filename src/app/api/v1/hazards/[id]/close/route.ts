import { apiHandler, clientKey, errorResponse, jsonResponse, parseBody, rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects } from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { closeAssessmentSchema } from '@/lib/hazards/contracts';
import { findOwnedAssessment, serializeAssessment } from '@/lib/hazards/service';

type HazardCtx = { params: Promise<{ id: string }> };

export const POST = apiHandler<HazardCtx>((req, { correlationId, params }) => withIdempotency(req, `/api/v1/hazards/${req.nextUrl.pathname.split('/').at(-2)}/close`, async (req, { userId }) => {
  const { id } = await params;
  const context = await resolveTenantContext(req);
  requirePermission(context, 'hazard.review');
  const limit = await rateLimit(clientKey(req, 'hazards:close'), { capacity: 30, refillPerMinute: 15 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const parsed = await parseBody(req, closeAssessmentSchema);
  if (!parsed.ok) return parsed.res;
  const existing = await findOwnedAssessment(id, context);
  if (!existing) return errorResponse(404, 'NOT_FOUND', 'hazard assessment not found', correlationId);
  if (existing.status !== 'published') {
    return errorResponse(409, 'INVALID_STATE', 'only a published assessment can be closed', correlationId);
  }
  return {
    commit: async (tx) => {
      const current = await tx.hazardAssessment.findUnique({ where: { id } });
      if (!current || current.status !== 'published') {
        return errorResponse(409, 'INVALID_STATE', 'only a published assessment can be closed', correlationId);
      }
      const assessment = await tx.hazardAssessment.update({
        where: { id },
        data: { status: 'closed', version: { increment: 1 } },
      });
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'hazard.assessment.close',
        targetId: id,
        detail: parsed.data.reason,
        organizationId: context.organizationId,
        aggregateType: 'HazardAssessment',
        aggregateId: id,
        eventType: 'hazard.assessment.closed',
        payload: { reviewerId: current.reviewerId, closedByUserId: userId, severity: current.severity, reason: parsed.data.reason },
      });
      return jsonResponse({ assessment: serializeAssessment(assessment) }, { correlationId });
    },
  };
}));
