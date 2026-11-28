import {
  apiHandler, clientKey, errorResponse, jsonResponse, parseBody,
  rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects,
} from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { publishAssessmentSchema } from '@/lib/food-water/contracts';
import { assessmentOwnerScope, canPublishAssessment, foodEvidenceObservationIds, nonPublicObservationIds, serializeFoodAssessment } from '@/lib/food-water/service';

type FoodContext = { params: Promise<{ id: string }> };

export const POST = apiHandler<FoodContext>((req, { correlationId, params }) => withIdempotency(req, `/api/v1/food-security/${req.nextUrl.pathname.split('/')[4]}/publish`, async (req, { userId }) => {
  const limit = await rateLimit(clientKey(req, 'food-security:publish'), { capacity: 20, refillPerMinute: 10 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const context = await resolveTenantContext(req);
  requirePermission(context, 'food.write');
  const { id } = await params;
  const parsed = await parseBody(req, publishAssessmentSchema);
  if (!parsed.ok) return parsed.res;
  return {
    commit: async (tx) => {
      const current = await tx.foodSecurityAssessment.findFirst({ where: { AND: [{ id }, assessmentOwnerScope(context)] } });
      if (!current) return errorResponse(404, 'NOT_FOUND', 'food assessment not found', correlationId);
      if (!canPublishAssessment(current.status as 'draft' | 'reviewed' | 'published', current.reviewerId)) return errorResponse(409, 'REVIEW_REQUIRED', 'a recorded human review is required before publication', correlationId);
      const observationIds = foodEvidenceObservationIds(current.environmentalSummaryJson);
      const privateObservationIds = await nonPublicObservationIds(tx, observationIds);
      if (privateObservationIds.length > 0) return errorResponse(409, 'PRIVATE_EVIDENCE', 'published assessments may reference only public environmental observations; remove private evidence before publication', correlationId);
      if (current.version !== parsed.data.expectedVersion) return errorResponse(409, 'VERSION_CONFLICT', 'assessment version has changed', correlationId);
      const publishedAt = new Date();
      const updated = await tx.foodSecurityAssessment.updateMany({
        where: { id, status: 'reviewed', reviewerId: { not: null }, version: parsed.data.expectedVersion, ...assessmentOwnerScope(context) },
        data: { status: 'published', publishedAt, version: { increment: 1 } },
      });
      if (updated.count !== 1) return errorResponse(409, 'VERSION_CONFLICT', 'assessment was changed concurrently', correlationId);
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'food.assessment.publish',
        targetId: id,
        organizationId: context.organizationId,
        aggregateType: 'FoodSecurityAssessment',
        aggregateId: id,
        eventType: 'food.assessment.published',
        payload: { reviewerId: current.reviewerId, publishedAt: publishedAt.toISOString() },
      });
      const row = await tx.foodSecurityAssessment.findUniqueOrThrow({ where: { id } });
      return jsonResponse({ assessment: serializeFoodAssessment(row) }, { correlationId });
    },
  };
}));
