import { db } from '@/lib/db';
import {
  apiHandler, clientKey, decodeCursor, encodeCursor, errorResponse, jsonResponse,
  paginationSchema, parseBody, rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects,
} from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { issueAlertSchema } from '@/lib/hazards/contracts';
import { assessmentFieldsFromRow, findOwnedAssessment, hazardOwnerScope, serializeAlert, validateEvidenceReferences } from '@/lib/hazards/service';

export const GET = apiHandler(async (req, { correlationId }) => {
  const context = await resolveTenantContext(req);
  if (!context.userId) return errorResponse(401, 'AUTH_REQUIRED', 'a verified account is required', correlationId);
  const limit = await rateLimit(clientKey(req, 'alerts:list'), { capacity: 60, refillPerMinute: 60 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const query = paginationSchema(100, 50).parse(Object.fromEntries(new URL(req.url).searchParams.entries()));
  const cursor = query.cursor ? decodeCursor(query.cursor) : null;
  const rows = await db.intelligenceAlert.findMany({
    where: { assessment: hazardOwnerScope(context) },
    orderBy: [{ issuedAt: 'desc' }, { id: 'desc' }],
    take: query.limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: { deliveries: { orderBy: { createdAt: 'asc' } } },
  });
  const page = rows.slice(0, query.limit);
  return jsonResponse({
    alerts: page.map(serializeAlert),
    count: page.length,
    nextCursor: rows.length > query.limit ? encodeCursor(page.at(-1)!.id) : null,
  }, { correlationId });
});

export const POST = apiHandler((req, { correlationId }) => withIdempotency(req, '/api/v1/alerts', async (req, { userId }) => {
  const context = await resolveTenantContext(req);
  requirePermission(context, 'hazard.review');
  const limit = await rateLimit(clientKey(req, 'alerts:issue'), { capacity: 20, refillPerMinute: 10 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const parsed = await parseBody(req, issueAlertSchema);
  if (!parsed.ok) return parsed.res;
  const assessment = await findOwnedAssessment(parsed.data.assessmentId, context);
  if (!assessment) return errorResponse(404, 'NOT_FOUND', 'hazard assessment not found', correlationId);
  if (assessment.status !== 'published') return errorResponse(409, 'INVALID_STATE', 'only a published assessment can issue an alert', correlationId);
  const duplicate = await db.intelligenceAlert.findUnique({ where: { assessmentId: assessment.id } });
  if (duplicate) return errorResponse(409, 'ALERT_ALREADY_ISSUED', 'this assessment has already issued an alert', correlationId);
  return {
    commit: async (tx) => {
      const current = await tx.hazardAssessment.findUnique({ where: { id: assessment.id } });
      if (!current || current.status !== 'published') return errorResponse(409, 'INVALID_STATE', 'only a published assessment can issue an alert', correlationId);
      const invalidEvidence = await validateEvidenceReferences(tx, context, assessmentFieldsFromRow(current));
      if (invalidEvidence) return errorResponse(400, 'INVALID_EVIDENCE', invalidEvidence, correlationId);
      const existing = await tx.intelligenceAlert.findUnique({ where: { assessmentId: assessment.id } });
      if (existing) return errorResponse(409, 'ALERT_ALREADY_ISSUED', 'this assessment has already issued an alert', correlationId);
      const alert = await tx.intelligenceAlert.create({
        data: {
          assessmentId: assessment.id,
          ownerId: userId,
          organizationId: context.organizationId,
          status: 'issued',
          issuedByUserId: userId,
          issuedAt: new Date(),
          deliveries: {
            create: parsed.data.channels.map((channel) => ({ channel, status: 'pending', ownerId: userId, organizationId: context.organizationId })),
          },
        },
        include: { deliveries: { orderBy: { createdAt: 'asc' } } },
      });
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'hazard.alert.issue',
        targetId: alert.id,
        organizationId: context.organizationId,
        aggregateType: 'IntelligenceAlert',
        aggregateId: alert.id,
        eventType: 'hazard.alert.issued',
        payload: { assessmentId: assessment.id, channels: parsed.data.channels, deliveryStatus: 'pending' },
      });
      return jsonResponse({ alert: serializeAlert(alert) }, { status: 201, correlationId });
    },
  };
}));
