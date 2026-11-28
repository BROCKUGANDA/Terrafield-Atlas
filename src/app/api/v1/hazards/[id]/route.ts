import {
  apiHandler, clientKey, errorResponse, jsonResponse, parseBody, rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects,
} from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { assessmentFieldsSchema, updateAssessmentSchema } from '@/lib/hazards/contracts';
import {
  assessmentFieldsFromRow, assessmentWriteData, findOwnedAssessment, findVisibleAssessment,
  serializeAssessment, validateEvidenceReferences,
} from '@/lib/hazards/service';

type HazardCtx = { params: Promise<{ id: string }> };

export const GET = apiHandler<HazardCtx>(async (req, { correlationId, params }) => {
  const { id } = await params;
  const context = await resolveTenantContext(req);
  const assessment = await findVisibleAssessment(id, context);
  if (!assessment) return errorResponse(404, 'NOT_FOUND', 'hazard assessment not found', correlationId);
  return jsonResponse({ assessment: serializeAssessment(assessment) }, { correlationId });
});

export const PATCH = apiHandler<HazardCtx>((req, { correlationId, params }) => withIdempotency(req, `/api/v1/hazards/${req.nextUrl.pathname.split('/').at(-1)}`, async (req, { userId }) => {
  const { id } = await params;
  const context = await resolveTenantContext(req);
  requirePermission(context, 'hazard.review');
  const limit = await rateLimit(clientKey(req, 'hazards:update'), { capacity: 30, refillPerMinute: 15 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const parsed = await parseBody(req, updateAssessmentSchema);
  if (!parsed.ok) return parsed.res;
  const existing = await findOwnedAssessment(id, context);
  if (!existing) return errorResponse(404, 'NOT_FOUND', 'hazard assessment not found', correlationId);
  if (existing.status !== 'draft') return errorResponse(409, 'INVALID_STATE', 'only draft assessments can be edited', correlationId);
  const merged = assessmentFieldsSchema.safeParse({ ...assessmentFieldsFromRow(existing), ...parsed.data });
  if (!merged.success) return jsonResponse({ error: { code: 'VALIDATION_ERROR', message: 'updated assessment failed validation', correlationId, details: merged.error.issues } }, { status: 400 });
  return {
    commit: async (tx) => {
      const current = await tx.hazardAssessment.findUnique({ where: { id } });
      if (!current || current.status !== 'draft') return errorResponse(409, 'INVALID_STATE', 'only draft assessments can be edited', correlationId);
      const invalidEvidence = await validateEvidenceReferences(tx, context, merged.data);
      if (invalidEvidence) return errorResponse(400, 'INVALID_EVIDENCE', invalidEvidence, correlationId);
      const assessment = await tx.hazardAssessment.update({ where: { id }, data: { ...assessmentWriteData(merged.data), version: { increment: 1 } } });
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'hazard.assessment.update',
        targetId: id,
        organizationId: context.organizationId,
        aggregateType: 'HazardAssessment',
        aggregateId: id,
        eventType: 'hazard.assessment.updated',
        payload: { fields: Object.keys(parsed.data) },
      });
      return jsonResponse({ assessment: serializeAssessment(assessment) }, { correlationId });
    },
  };
}));

export const DELETE = apiHandler<HazardCtx>((req, { correlationId, params }) => withIdempotency(req, `/api/v1/hazards/${req.nextUrl.pathname.split('/').at(-1)}`, async (req, { userId }) => {
  const { id } = await params;
  const context = await resolveTenantContext(req);
  requirePermission(context, 'hazard.review');
  const limit = await rateLimit(clientKey(req, 'hazards:delete'), { capacity: 20, refillPerMinute: 10 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const existing = await findOwnedAssessment(id, context);
  if (!existing) return errorResponse(404, 'NOT_FOUND', 'hazard assessment not found', correlationId);
  if (existing.status !== 'draft') return errorResponse(409, 'INVALID_STATE', 'reviewed and published assessments are retained', correlationId);
  return {
    commit: async (tx) => {
      const current = await tx.hazardAssessment.findUnique({ where: { id } });
      if (!current || current.status !== 'draft') return errorResponse(409, 'INVALID_STATE', 'reviewed and published assessments are retained', correlationId);
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'hazard.assessment.delete',
        targetId: id,
        organizationId: context.organizationId,
        aggregateType: 'HazardAssessment',
        aggregateId: id,
        eventType: 'hazard.assessment.deleted',
        payload: { hazardType: current.hazardType, severity: current.severity },
      });
      await tx.hazardAssessment.delete({ where: { id } });
      return jsonResponse({ deleted: true, id }, { correlationId });
    },
  };
}));
