import { db } from '@/lib/db';
import { apiHandler, clientKey, errorResponse, jsonResponse, parseBody, rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects } from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { duplicateSchema, inTenant, nextReportStatus, tenantWhere, versionMatches } from '../../../_domain';

type Ctx = { params: Promise<{ reportId: string }> };

export const POST = apiHandler<Ctx>((req, { correlationId, params }) => withIdempotency(req, '/api/v1/community/reports/duplicate', async (req, { userId }) => {
  const rl = await rateLimit(clientKey(req, 'community:reports:duplicate'), { capacity: 20, refillPerMinute: 5 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, correlationId);
  const parsed = await parseBody(req, duplicateSchema);
  if (!parsed.ok) return parsed.res;
  const context = await resolveTenantContext(req);
  requirePermission(context, 'community.review');
  const { reportId } = await params;
  const body = parsed.data;
  if (body.duplicateOfId === reportId) return errorResponse(400, 'INVALID_DUPLICATE', 'a report cannot duplicate itself', correlationId);
  const existing = await db.communityReport.findUnique({ where: { id: reportId } });
  const original = await db.communityReport.findFirst({ where: { id: body.duplicateOfId, ...tenantWhere(context) } });
  if (!inTenant(context, existing)) return errorResponse(404, 'NOT_FOUND', 'report not found', correlationId);
  if (!original || original.status === 'DRAFT') return errorResponse(404, 'NOT_FOUND', 'duplicate target not found', correlationId);
  if (!nextReportStatus(existing.status, 'DUPLICATE') || !versionMatches(existing, body.expectedVersion)) return errorResponse(409, 'INVALID_STATE', 'report cannot be marked duplicate at its current state or version', correlationId);
  return {
    commit: async (tx) => {
      const current = await tx.communityReport.findUnique({ where: { id: reportId } });
      const target = await tx.communityReport.findFirst({ where: { id: body.duplicateOfId, ...tenantWhere(context) } });
      if (!inTenant(context, current) || !target || target.status === 'DRAFT' || !nextReportStatus(current.status, 'DUPLICATE') || !versionMatches(current, body.expectedVersion)) return errorResponse(409, 'STATE_CHANGED', 'report or duplicate target changed; refresh and retry', correlationId);
      const report = await tx.communityReport.update({ where: { id: reportId }, data: { status: 'DUPLICATE', duplicateOfId: target.id, reviewerId: userId, verificationRationale: body.rationale, version: { increment: 1 } } });
      await writeMutationEffects(tx, { actor: `account:${userId}`, action: 'community.report.duplicate', targetId: reportId, detail: `${current.status} → DUPLICATE of ${target.id}: ${body.rationale}`, organizationId: context.organizationId, aggregateType: 'CommunityReport', aggregateId: reportId, eventType: 'community.report.duplicated', payload: { from: current.status, to: 'DUPLICATE', duplicateOfId: target.id, version: report.version } });
      return jsonResponse({ report }, { correlationId });
    },
  };
}));
