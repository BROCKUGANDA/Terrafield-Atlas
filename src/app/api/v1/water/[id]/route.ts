import { db } from '@/lib/db';
import {
  apiHandler, clientKey, errorResponse, jsonResponse, parseBody,
  rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects,
} from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { waterAssessmentUpdateSchema } from '@/lib/food-water/contracts';
import {
  assessmentOwnerScope, assessmentReadScope, buildWaterReferences, type WaterReferences, InvalidEvidenceError, parseStoredWaterAssessment, serializeWaterAssessment,
} from '@/lib/food-water/service';

type WaterContext = { params: Promise<{ id: string }> };

export const GET = apiHandler<WaterContext>(async (req, { correlationId, params }) => {
  const limit = await rateLimit(clientKey(req, 'water:read'), { capacity: 60, refillPerMinute: 60 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const context = await resolveTenantContext(req);
  if (context.userId) requirePermission(context, 'water.read');
  const { id } = await params;
  const row = await db.waterAssessment.findFirst({ where: { AND: [{ id }, assessmentReadScope(context)] } });
  if (!row) return errorResponse(404, 'NOT_FOUND', 'water assessment not found', correlationId);
  return jsonResponse({ assessment: serializeWaterAssessment(row) }, { correlationId });
});

export const PATCH = apiHandler<WaterContext>((req, { correlationId, params }) => withIdempotency(req, `/api/v1/water/${req.nextUrl.pathname.split('/')[3]}`, async (req, { userId }) => {
  const limit = await rateLimit(clientKey(req, 'water:update'), { capacity: 20, refillPerMinute: 10 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const context = await resolveTenantContext(req);
  requirePermission(context, 'water.write');
  const { id } = await params;
  const parsed = await parseBody(req, waterAssessmentUpdateSchema);
  if (!parsed.ok) return parsed.res;
  const { expectedVersion, ...changes } = parsed.data;
  return {
    commit: async (tx) => {
      const current = await tx.waterAssessment.findFirst({ where: { AND: [{ id }, assessmentOwnerScope(context)] } });
      if (!current) return errorResponse(404, 'NOT_FOUND', 'water assessment not found', correlationId);
      if (current.status !== 'draft') return errorResponse(409, 'INVALID_ASSESSMENT_STATE', 'only draft assessments can be edited', correlationId);
      if (current.version !== expectedVersion) return errorResponse(409, 'VERSION_CONFLICT', 'assessment version has changed', correlationId);
      const stored = parseStoredWaterAssessment(current.procedureJson);
      const fields = {
        region: changes.region ?? current.region,
        periodStart: changes.periodStart ?? current.periodStart.toISOString().slice(0, 10),
        periodEnd: changes.periodEnd ?? current.periodEnd.toISOString().slice(0, 10),
        productIds: changes.productIds ?? JSON.parse(current.productIdsJson) as string[],
        environmentalObservationIds: changes.environmentalObservationIds ?? stored.environmentalObservationIds,
      };
      if (fields.periodStart > fields.periodEnd) return errorResponse(400, 'INVALID_PERIOD', 'periodEnd must not precede periodStart', correlationId);
      let references: WaterReferences;
      try {
        references = await buildWaterReferences(tx, fields, context);
      } catch (error) {
        if (error instanceof InvalidEvidenceError) return errorResponse(400, 'INVALID_EVIDENCE', error.message, correlationId);
        throw error;
      }
      const suppliedLimitations = changes.limitations ?? JSON.parse(current.limitationsJson).slice(0, -2) as string[];
      const limitations = [
        ...suppliedLimitations,
        fields.environmentalObservationIds.length === 0
          ? 'No environmental observation evidence was selected; product references alone do not establish site conditions.'
          : 'Product IDs and observation IDs are documentary references; the database does not infer a product-to-observation or region-to-observation relationship.',
        'This assessment does not determine potability, drinking-water safety, treatment adequacy or health outcomes. Publication requires recorded human review.',
      ];
      const updated = await tx.waterAssessment.updateMany({
        where: { id, status: 'draft', version: expectedVersion, ...assessmentOwnerScope(context) },
        data: {
          region: fields.region,
          periodStart: new Date(`${fields.periodStart}T00:00:00.000Z`),
          periodEnd: new Date(`${fields.periodEnd}T23:59:59.999Z`),
          productIdsJson: JSON.stringify(fields.productIds),
          procedureJson: JSON.stringify({
            procedure: changes.procedure ?? stored.procedure,
            environmentalObservationIds: fields.environmentalObservationIds,
            products: references.products,
          }),
          limitationsJson: JSON.stringify(limitations),
          version: { increment: 1 },
        },
      });
      if (updated.count !== 1) return errorResponse(409, 'VERSION_CONFLICT', 'assessment was changed concurrently', correlationId);
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'water.assessment.update',
        targetId: id,
        organizationId: context.organizationId,
        aggregateType: 'WaterAssessment',
        aggregateId: id,
        eventType: 'water.assessment.updated',
        payload: { region: fields.region, periodStart: fields.periodStart, periodEnd: fields.periodEnd, productIds: fields.productIds },
      });
      const row = await tx.waterAssessment.findUniqueOrThrow({ where: { id } });
      return jsonResponse({ assessment: serializeWaterAssessment(row) }, { correlationId });
    },
  };
}));
