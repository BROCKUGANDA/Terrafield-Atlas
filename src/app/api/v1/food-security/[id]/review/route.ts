import {
  apiHandler, clientKey, errorResponse, jsonResponse, parseBody,
  rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects,
} from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { reviewAssessmentSchema } from '@/lib/food-water/contracts';
import { assessmentOwnerScope, serializeFoodAssessment } from '@/lib/food-water/service';

type FoodContext = { params: Promise<{ id: string }> };

export const POST = apiHandler<FoodContext>((req, { correlationId, params }) => withIdempotency(req, `/api/v1/food-security/${req.nextUrl.pathname.split('/')[4]}/review`, async (req, { userId }) => {
  const limit = await rateLimit(clientKey(req, 'food-security:review'), { capacity: 20, refillPerMinute: 10 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const context = await resolveTenantContext(req);
  requirePermission(context, 'food.write');
  const { id } = await params;
  const parsed = await parseBody(req, reviewAssessmentSchema);
  if (!parsed.ok) return parsed.res;
  return {
    commit: async (tx) => {
      const current = await tx.foodSecurityAssessment.findFirst({ where: { AND: [{ id }, assessmentOwnerScope(context)] } });
      if (!current) return errorResponse(404, 'NOT_FOUND', 'food assessment not found', correlationId);
      if (current.status !== 'draft') return errorResponse(409, 'INVALID_ASSESSMENT_STATE', 'only a draft assessment can be reviewed', correlationId);
      if (current.version !== parsed.data.expectedVersion) return errorResponse(409, 'VERSION_CONFLICT', 'assessment version has changed', correlationId);
      const updated = await tx.foodSecurityAssessment.updateMany({
        where: { id, status: 'draft', version: parsed.data.expectedVersion, ...assessmentOwnerScope(context) },
        data: { status: 'reviewed', reviewerId: userId, version: { increment: 1 } },
      });
      if (updated.count !== 1) return errorResponse(409, 'VERSION_CONFLICT', 'assessment was changed concurrently', correlationId);
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'food.assessment.review',
        targetId: id,
        organizationId: context.organizationId,
        aggregateType: 'FoodSecurityAssessment',
        aggregateId: id,
        eventType: 'food.assessment.reviewed',
        payload: { reviewerId: userId },
      });
      const row = await tx.foodSecurityAssessment.findUniqueOrThrow({ where: { id } });
      return jsonResponse({ assessment: serializeFoodAssessment(row) }, { correlationId });
    },
  };
}));
