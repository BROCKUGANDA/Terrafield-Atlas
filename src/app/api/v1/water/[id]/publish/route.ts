import {
  apiHandler, clientKey, errorResponse, jsonResponse, parseBody,
  rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects,
} from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { publishAssessmentSchema } from '@/lib/food-water/contracts';
import { assessmentOwnerScope, canPublishAssessment, nonPublicObservationIds, parseStoredWaterAssessment, serializeWaterAssessment } from '@/lib/food-water/service';

type WaterContext = { params: Promise<{ id: string }> };

export const POST = apiHandler<WaterContext>((req, { correlationId, params }) => withIdempotency(req, `/api/v1/water/${req.nextUrl.pathname.split('/')[3]}/publish`, async (req, { userId }) => {
  const limit = await rateLimit(clientKey(req, 'water:publish'), { capacity: 20, refillPerMinute: 10 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const context = await resolveTenantContext(req);
  requirePermission(context, 'water.write');
  const { id } = await params;
  const parsed = await parseBody(req, publishAssessmentSchema);
  if (!parsed.ok) return parsed.res;
  return {
    commit: async (tx) => {
      const current = await tx.waterAssessment.findFirst({ where: { AND: [{ id }, assessmentOwnerScope(context)] } });
      if (!current) return errorResponse(404, 'NOT_FOUND', 'water assessment not found', correlationId);
      if (!canPublishAssessment(current.status as 'draft' | 'reviewed' | 'published', current.reviewerId)) return errorResponse(409, 'REVIEW_REQUIRED', 'a recorded human review is required before publication', correlationId);
      const observationIds = parseStoredWaterAssessment(current.procedureJson).environmentalObservationIds;
      const privateObservationIds = await nonPublicObservationIds(tx, observationIds);
      if (privateObservationIds.length > 0) return errorResponse(409, 'PRIVATE_EVIDENCE', 'published assessments may reference only public environmental observations; remove private evidence before publication', correlationId);
      if (current.version !== parsed.data.expectedVersion) return errorResponse(409, 'VERSION_CONFLICT', 'assessment version has changed', correlationId);
      const publishedAt = new Date();
      const updated = await tx.waterAssessment.updateMany({
        where: { id, status: 'reviewed', reviewerId: { not: null }, version: parsed.data.expectedVersion, ...assessmentOwnerScope(context) },
        data: { status: 'published', publishedAt, version: { increment: 1 } },
      });
      if (updated.count !== 1) return errorResponse(409, 'VERSION_CONFLICT', 'assessment was changed concurrently', correlationId);
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'water.assessment.publish',
        targetId: id,
        organizationId: context.organizationId,
        aggregateType: 'WaterAssessment',
        aggregateId: id,
        eventType: 'water.assessment.published',
        payload: { reviewerId: current.reviewerId, publishedAt: publishedAt.toISOString() },
      });
      const row = await tx.waterAssessment.findUniqueOrThrow({ where: { id } });
      return jsonResponse({ assessment: serializeWaterAssessment(row) }, { correlationId });
    },
  };
}));
