import { z } from 'zod';
import { db } from '@/lib/db';
import {
  apiHandler, clientKey, decodeCursor, encodeCursor, errorResponse, jsonResponse,
  paginationSchema, parseBody, rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects,
} from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import {
  ASSESSMENT_STATUSES, HAZARD_SEVERITIES, HAZARD_TYPES,
  createAssessmentSchema,
} from '@/lib/hazards/contracts';
import {
  assessmentWriteData, hazardReadScope, serializeAssessment, validateEvidenceReferences,
} from '@/lib/hazards/service';

const querySchema = paginationSchema(100, 50).extend({
  hazardType: z.enum(HAZARD_TYPES).optional(),
  severity: z.enum(HAZARD_SEVERITIES).optional(),
  status: z.enum(ASSESSMENT_STATUSES).optional(),
});

export const GET = apiHandler(async (req, { correlationId }) => {
  const limit = await rateLimit(clientKey(req, 'hazards:list'), { capacity: 60, refillPerMinute: 60 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const query = querySchema.parse(Object.fromEntries(new URL(req.url).searchParams.entries()));
  const context = await resolveTenantContext(req);
  const cursor = query.cursor ? decodeCursor(query.cursor) : null;
  const rows = await db.hazardAssessment.findMany({
    where: {
      ...hazardReadScope(context),
      ...(query.hazardType ? { hazardType: query.hazardType } : {}),
      ...(query.severity ? { severity: query.severity } : {}),
      ...(query.status ? { status: query.status } : {}),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: query.limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const page = rows.slice(0, query.limit);
  return jsonResponse({
    assessments: page.map(serializeAssessment),
    count: page.length,
    nextCursor: rows.length > query.limit ? encodeCursor(page.at(-1)!.id) : null,
  }, { correlationId });
});

export const POST = apiHandler((req, { correlationId }) => withIdempotency(req, '/api/v1/hazards', async (req, { userId }) => {
  const limit = await rateLimit(clientKey(req, 'hazards:create'), { capacity: 20, refillPerMinute: 10 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const context = await resolveTenantContext(req);
  requirePermission(context, 'hazard.review');
  const parsed = await parseBody(req, createAssessmentSchema);
  if (!parsed.ok) return parsed.res;
  const fields = parsed.data;
  return {
    commit: async (tx) => {
      const invalidEvidence = await validateEvidenceReferences(tx, context, fields);
      if (invalidEvidence) return errorResponse(400, 'INVALID_EVIDENCE', invalidEvidence, correlationId);
      const assessment = await tx.hazardAssessment.create({
        data: {
          ...assessmentWriteData(fields),
          ownerId: userId,
          organizationId: context.organizationId,
          status: 'draft',
        },
      });
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'hazard.assessment.create',
        targetId: assessment.id,
        organizationId: context.organizationId,
        aggregateType: 'HazardAssessment',
        aggregateId: assessment.id,
        eventType: 'hazard.assessment.created',
        payload: { hazardType: fields.hazardType, severity: fields.severity, evidenceCount: fields.evidence.length },
      });
      return jsonResponse({ assessment: serializeAssessment(assessment) }, { status: 201, correlationId });
    },
  };
}));
