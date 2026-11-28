import { z } from 'zod';
import { db } from '@/lib/db';
import {
  apiHandler, clientKey, decodeCursor, encodeCursor, errorResponse, jsonResponse,
  paginationSchema, parseBody, rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects,
} from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { ASSESSMENT_STATUSES, waterAssessmentCreateSchema } from '@/lib/food-water/contracts';
import {
  assessmentReadScope, buildWaterReferences, type WaterReferences, InvalidEvidenceError, serializeWaterAssessment,
} from '@/lib/food-water/service';

const querySchema = paginationSchema(100, 50).extend({
  region: z.string().trim().min(1).max(160).optional(),
  status: z.enum(ASSESSMENT_STATUSES).optional(),
});

export const GET = apiHandler(async (req, { correlationId }) => {
  const limit = await rateLimit(clientKey(req, 'water:list'), { capacity: 60, refillPerMinute: 60 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const query = querySchema.parse(Object.fromEntries(new URL(req.url).searchParams.entries()));
  const context = await resolveTenantContext(req);
  if (context.userId) requirePermission(context, 'water.read');
  const cursor = query.cursor ? decodeCursor(query.cursor) : null;
  const rows = await db.waterAssessment.findMany({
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
    assessments: page.map(serializeWaterAssessment),
    count: page.length,
    nextCursor: rows.length > query.limit ? encodeCursor(page.at(-1)!.id) : null,
  }, { correlationId });
});

export const POST = apiHandler((req, { correlationId }) => withIdempotency(req, '/api/v1/water', async (req, { userId }) => {
  const limit = await rateLimit(clientKey(req, 'water:create'), { capacity: 20, refillPerMinute: 10 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const context = await resolveTenantContext(req);
  requirePermission(context, 'water.write');
  const parsed = await parseBody(req, waterAssessmentCreateSchema);
  if (!parsed.ok) return parsed.res;
  const fields = parsed.data;
  return {
    commit: async (tx) => {
      let references: WaterReferences;
      try {
        references = await buildWaterReferences(tx, fields, context);
      } catch (error) {
        if (error instanceof InvalidEvidenceError) return errorResponse(400, 'INVALID_EVIDENCE', error.message, correlationId);
        throw error;
      }
      const limitations = [
        ...fields.limitations,
        fields.environmentalObservationIds.length === 0
          ? 'No environmental observation evidence was selected; product references alone do not establish site conditions.'
          : 'Product IDs and observation IDs are documentary references; the database does not infer a product-to-observation or region-to-observation relationship.',
        'This assessment does not determine potability, drinking-water safety, treatment adequacy or health outcomes. Publication requires recorded human review.',
      ];
      const assessment = await tx.waterAssessment.create({ data: {
        ownerId: userId,
        organizationId: context.organizationId,
        region: fields.region,
        periodStart: new Date(`${fields.periodStart}T00:00:00.000Z`),
        periodEnd: new Date(`${fields.periodEnd}T23:59:59.999Z`),
        productIdsJson: JSON.stringify(fields.productIds),
        status: 'draft',
        procedureJson: JSON.stringify({
          procedure: fields.procedure,
          environmentalObservationIds: fields.environmentalObservationIds,
          products: references.products,
        }),
        limitationsJson: JSON.stringify(limitations),
      } });
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'water.assessment.create',
        targetId: assessment.id,
        organizationId: context.organizationId,
        aggregateType: 'WaterAssessment',
        aggregateId: assessment.id,
        eventType: 'water.assessment.created',
        payload: { region: fields.region, periodStart: fields.periodStart, periodEnd: fields.periodEnd, productIds: fields.productIds },
      });
      return jsonResponse({ assessment: serializeWaterAssessment(assessment) }, { status: 201, correlationId });
    },
  };
}));
