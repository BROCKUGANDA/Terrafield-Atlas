import {
  apiHandler, clientKey, errorResponse, jsonResponse, parseBody,
  rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects,
} from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { closeAssessmentSchema } from '@/lib/food-water/contracts';
import { assessmentOwnerScope, canCloseAssessment, serializeFoodAssessment } from '@/lib/food-water/service';

type FoodContext = { params: Promise<{ id: string }> };

export const POST = apiHandler<FoodContext>((req, { correlationId, params }) => withIdempotency(req, `/api/v1/food-security/${req.nextUrl.pathname.split('/')[4]}/close`, async (req, { userId }) => {
  const limit = await rateLimit(clientKey(req, 'food-security:close'), { capacity: 20, refillPerMinute: 10 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const context = await resolveTenantContext(req);
  requirePermission(context, 'food.write');
  const { id } = await params;
  const parsed = await parseBody(req, closeAssessmentSchema);
  if (!parsed.ok) return parsed.res;
  return {
    commit: async (tx) => {
      const current = await tx.foodSecurityAssessment.findFirst({ where: { AND: [{ id }, assessmentOwnerScope(context)] } });
      if (!current) return errorResponse(404, 'NOT_FOUND', 'food assessment not found', correlationId);
      if (!canCloseAssessment(current.status as 'draft' | 'reviewed' | 'published' | 'closed')) return errorResponse(409, 'INVALID_STATE', 'only a published assessment can be closed', correlationId);
      if (current.version !== parsed.data.expectedVersion) return errorResponse(409, 'VERSION_CONFLICT', 'assessment version has changed', correlationId);
      const updated = await tx.foodSecurityAssessment.updateMany({
        where: { id, status: 'published', version: parsed.data.expectedVersion, ...assessmentOwnerScope(context) },
        data: { status: 'closed', version: { increment: 1 } },
      });
      if (updated.count !== 1) return errorResponse(409, 'VERSION_CONFLICT', 'assessment was changed concurrently', correlationId);
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'food.assessment.close',
        targetId: id,
        detail: parsed.data.reason,
        organizationId: context.organizationId,
        aggregateType: 'FoodSecurityAssessment',
        aggregateId: id,
        eventType: 'food.assessment.closed',
        payload: { reviewerId: current.reviewerId, closedByUserId: userId, reason: parsed.data.reason },
      });
      const row = await tx.foodSecurityAssessment.findUniqueOrThrow({ where: { id } });
      return jsonResponse({ assessment: serializeFoodAssessment(row) }, { correlationId });
    },
  };
}));
