import {
  apiHandler, clientKey, errorResponse, jsonResponse, parseBody,
  rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects,
} from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { reviewAssessmentSchema } from '@/lib/food-water/contracts';
import { assessmentOwnerScope, serializeWaterAssessment } from '@/lib/food-water/service';

type WaterContext = { params: Promise<{ id: string }> };

export const POST = apiHandler<WaterContext>((req, { correlationId, params }) => withIdempotency(req, `/api/v1/water/${req.nextUrl.pathname.split('/')[3]}/review`, async (req, { userId }) => {
  const limit = await rateLimit(clientKey(req, 'water:review'), { capacity: 20, refillPerMinute: 10 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const context = await resolveTenantContext(req);
  requirePermission(context, 'water.write');
  const { id } = await params;
  const parsed = await parseBody(req, reviewAssessmentSchema);
  if (!parsed.ok) return parsed.res;
  return {
    commit: async (tx) => {
      const current = await tx.waterAssessment.findFirst({ where: { AND: [{ id }, assessmentOwnerScope(context)] } });
      if (!current) return errorResponse(404, 'NOT_FOUND', 'water assessment not found', correlationId);
      if (current.status !== 'draft') return errorResponse(409, 'INVALID_ASSESSMENT_STATE', 'only a draft assessment can be reviewed', correlationId);
      if (current.version !== parsed.data.expectedVersion) return errorResponse(409, 'VERSION_CONFLICT', 'assessment version has changed', correlationId);
      const updated = await tx.waterAssessment.updateMany({
        where: { id, status: 'draft', version: parsed.data.expectedVersion, ...assessmentOwnerScope(context) },
        data: { status: 'reviewed', reviewerId: userId, version: { increment: 1 } },
      });
      if (updated.count !== 1) return errorResponse(409, 'VERSION_CONFLICT', 'assessment was changed concurrently', correlationId);
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'water.assessment.review',
        targetId: id,
        organizationId: context.organizationId,
        aggregateType: 'WaterAssessment',
        aggregateId: id,
        eventType: 'water.assessment.reviewed',
        payload: { reviewerId: userId },
      });
      const row = await tx.waterAssessment.findUniqueOrThrow({ where: { id } });
      return jsonResponse({ assessment: serializeWaterAssessment(row) }, { correlationId });
    },
  };
}));
