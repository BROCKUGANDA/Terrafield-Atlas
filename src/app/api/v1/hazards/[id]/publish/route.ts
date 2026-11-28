import { apiHandler, clientKey, errorResponse, jsonResponse, parseBody, rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects } from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { publishAssessmentSchema } from '@/lib/hazards/contracts';
import { assessmentFieldsFromRow, findOwnedAssessment, serializeAssessment, validateEvidenceReferences } from '@/lib/hazards/service';

type HazardCtx = { params: Promise<{ id: string }> };

export const POST = apiHandler<HazardCtx>((req, { correlationId, params }) => withIdempotency(req, `/api/v1/hazards/${req.nextUrl.pathname.split('/').at(-2)}/publish`, async (req, { userId }) => {
  const { id } = await params;
  const context = await resolveTenantContext(req);
  requirePermission(context, 'hazard.review');
  const limit = await rateLimit(clientKey(req, 'hazards:publish'), { capacity: 30, refillPerMinute: 15 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const parsed = await parseBody(req, publishAssessmentSchema);
  if (!parsed.ok) return parsed.res;
  const existing = await findOwnedAssessment(id, context);
  if (!existing) return errorResponse(404, 'NOT_FOUND', 'hazard assessment not found', correlationId);
  if (existing.status !== 'review' || !existing.reviewerId) {
    return errorResponse(409, 'INVALID_STATE', 'only a reviewed assessment with a reviewer can be published', correlationId);
  }
  return {
    commit: async (tx) => {
      const current = await tx.hazardAssessment.findUnique({ where: { id } });
      if (!current || current.status !== 'review' || !current.reviewerId) {
        return errorResponse(409, 'INVALID_STATE', 'only a reviewed assessment with a reviewer can be published', correlationId);
      }
      const invalidEvidence = await validateEvidenceReferences(tx, context, assessmentFieldsFromRow(current));
      if (invalidEvidence) return errorResponse(400, 'INVALID_EVIDENCE', invalidEvidence, correlationId);
      const assessment = await tx.hazardAssessment.update({
        where: { id },
        data: { status: 'published', publishedAt: new Date(), version: { increment: 1 } },
      });
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'hazard.assessment.publish',
        targetId: id,
        detail: parsed.data.note,
        organizationId: context.organizationId,
        aggregateType: 'HazardAssessment',
        aggregateId: id,
        eventType: 'hazard.assessment.published',
        payload: { reviewerId: current.reviewerId, publishedByUserId: userId, severity: current.severity },
      });
      return jsonResponse({ assessment: serializeAssessment(assessment) }, { correlationId });
    },
  };
}));
