import {
  apiHandler, clientKey, errorResponse, jsonResponse, parseBody,
  rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects,
} from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { closeAssessmentSchema } from '@/lib/food-water/contracts';
import { assessmentOwnerScope, canCloseAssessment, serializeWaterAssessment } from '@/lib/food-water/service';

type WaterContext = { params: Promise<{ id: string }> };

export const POST = apiHandler<WaterContext>((req, { correlationId, params }) => withIdempotency(req, `/api/v1/water/${req.nextUrl.pathname.split('/')[3]}/close`, async (req, { userId }) => {
  const limit = await rateLimit(clientKey(req, 'water:close'), { capacity: 20, refillPerMinute: 10 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const context = await resolveTenantContext(req);
  requirePermission(context, 'water.write');
  const { id } = await params;
  const parsed = await parseBody(req, closeAssessmentSchema);
  if (!parsed.ok) return parsed.res;
  return {
    commit: async (tx) => {
      const current = await tx.waterAssessment.findFirst({ where: { AND: [{ id }, assessmentOwnerScope(context)] } });
      if (!current) return errorResponse(404, 'NOT_FOUND', 'water assessment not found', correlationId);
      if (!canCloseAssessment(current.status as 'draft' | 'reviewed' | 'published' | 'closed')) return errorResponse(409, 'INVALID_STATE', 'only a published assessment can be closed', correlationId);
      if (current.version !== parsed.data.expectedVersion) return errorResponse(409, 'VERSION_CONFLICT', 'assessment version has changed', correlationId);
      const updated = await tx.waterAssessment.updateMany({
        where: { id, status: 'published', version: parsed.data.expectedVersion, ...assessmentOwnerScope(context) },
        data: { status: 'closed', version: { increment: 1 } },
      });
      if (updated.count !== 1) return errorResponse(409, 'VERSION_CONFLICT', 'assessment was changed concurrently', correlationId);
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'water.assessment.close',
        targetId: id,
        detail: parsed.data.reason,
        organizationId: context.organizationId,
        aggregateType: 'WaterAssessment',
        aggregateId: id,
        eventType: 'water.assessment.closed',
        payload: { reviewerId: current.reviewerId, closedByUserId: userId, reason: parsed.data.reason },
      });
      const row = await tx.waterAssessment.findUniqueOrThrow({ where: { id } });
      return jsonResponse({ assessment: serializeWaterAssessment(row) }, { correlationId });
    },
  };
}));
