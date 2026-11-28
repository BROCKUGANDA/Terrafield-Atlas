import { z } from 'zod';
import { db } from '@/lib/db';
import {
  apiHandler, clientKey, decodeCursor, encodeCursor, errorResponse, jsonResponse,
  paginationSchema, parseBody, rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects,
} from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { ASSESSMENT_STATUSES, foodAssessmentCreateSchema } from '@/lib/food-water/contracts';
import {
  assessmentReadScope, buildFoodSummary, type FoodSummary, InvalidEvidenceError, serializeFoodAssessment,
} from '@/lib/food-water/service';

const querySchema = paginationSchema(100, 50).extend({
  region: z.string().trim().min(1).max(160).optional(),
  status: z.enum(ASSESSMENT_STATUSES).optional(),
});

export const GET = apiHandler(async (req, { correlationId }) => {
  const limit = await rateLimit(clientKey(req, 'food-security:list'), { capacity: 60, refillPerMinute: 60 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const query = querySchema.parse(Object.fromEntries(new URL(req.url).searchParams.entries()));
  const context = await resolveTenantContext(req);
  if (context.userId) requirePermission(context, 'food.read');
  const cursor = query.cursor ? decodeCursor(query.cursor) : null;
  const rows = await db.foodSecurityAssessment.findMany({
    where: {
      ...assessmentReadScope(context),
      ...(query.region ? { region: query.region } : {}),
      ...(query.status ? { status: query.status } : {}),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: query.limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const page = rows.slice(0, query.limit);
  return jsonResponse({
    assessments: page.map(serializeFoodAssessment),
    count: page.length,
    nextCursor: rows.length > query.limit ? encodeCursor(page.at(-1)!.id) : null,
  }, { correlationId });
});

export const POST = apiHandler((req, { correlationId }) => withIdempotency(req, '/api/v1/food-security', async (req, { userId }) => {
  const limit = await rateLimit(clientKey(req, 'food-security:create'), { capacity: 20, refillPerMinute: 10 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const context = await resolveTenantContext(req);
  requirePermission(context, 'food.write');
  const parsed = await parseBody(req, foodAssessmentCreateSchema);
  if (!parsed.ok) return parsed.res;
  const fields = parsed.data;
  return {
    commit: async (tx) => {
      let summary: FoodSummary;
      try {
        summary = await buildFoodSummary(tx, fields, context);
      } catch (error) {
        if (error instanceof InvalidEvidenceError) return errorResponse(400, 'INVALID_EVIDENCE', error.message, correlationId);
        throw error;
      }
      const assessment = await tx.foodSecurityAssessment.create({ data: {
        ownerId: userId,
        organizationId: context.organizationId,
        region: fields.region,
        periodStart: new Date(`${fields.periodStart}T00:00:00.000Z`),
        periodEnd: new Date(`${fields.periodEnd}T23:59:59.999Z`),
        status: 'draft',
        marketSummaryJson: JSON.stringify(summary.marketSummary),
        environmentalSummaryJson: JSON.stringify(summary.environmentalSummary),
        limitationsJson: JSON.stringify(summary.limitations),
      } });
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'food.assessment.create',
        targetId: assessment.id,
        organizationId: context.organizationId,
        aggregateType: 'FoodSecurityAssessment',
        aggregateId: assessment.id,
        eventType: 'food.assessment.created',
        payload: { region: fields.region, periodStart: fields.periodStart, periodEnd: fields.periodEnd, marketRows: summary.marketSummary.rowCount },
      });
      return jsonResponse({ assessment: serializeFoodAssessment(assessment) }, { status: 201, correlationId });
    },
  };
}));
