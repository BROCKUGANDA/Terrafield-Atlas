import { db } from '@/lib/db';
import { apiHandler, clientKey, errorResponse, jsonResponse, parseBody, rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects } from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { inTenant, nextReportStatus, reportReviewSchema, versionMatches } from '../../../_domain';

type Ctx = { params: Promise<{ reportId: string }> };

export const POST = apiHandler<Ctx>((req, { correlationId, params }) => withIdempotency(req, '/api/v1/community/reports/review', async (req, { userId }) => {
  const rl = await rateLimit(clientKey(req, 'community:reports:review'), { capacity: 30, refillPerMinute: 10 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, correlationId);
  const parsed = await parseBody(req, reportReviewSchema);
  if (!parsed.ok) return parsed.res;
  const context = await resolveTenantContext(req);
  requirePermission(context, 'community.review');
  const { reportId } = await params;
  const existing = await db.communityReport.findUnique({ where: { id: reportId } });
  if (!inTenant(context, existing)) return errorResponse(404, 'NOT_FOUND', 'report not found', correlationId);
  if (!nextReportStatus(existing.status, parsed.data.status)) return errorResponse(409, 'INVALID_TRANSITION', `cannot review ${existing.status} as ${parsed.data.status}`, correlationId);
  if (!versionMatches(existing, parsed.data.expectedVersion)) return errorResponse(409, 'VERSION_CONFLICT', 'report version does not match expectedVersion', correlationId);
  const body = parsed.data;
  return {
    commit: async (tx) => {
      const current = await tx.communityReport.findUnique({ where: { id: reportId } });
      if (!inTenant(context, current) || !nextReportStatus(current.status, body.status) || !versionMatches(current, body.expectedVersion)) return errorResponse(409, 'STATE_CHANGED', 'report state or version changed; refresh and retry', correlationId);
      const report = await tx.communityReport.update({ where: { id: reportId }, data: { status: body.status, reviewerId: userId, verificationRationale: body.rationale, version: { increment: 1 } } });
      await writeMutationEffects(tx, { actor: `account:${userId}`, action: 'community.report.review', targetId: reportId, detail: `${current.status} → ${body.status}: ${body.rationale}`, organizationId: context.organizationId, aggregateType: 'CommunityReport', aggregateId: reportId, eventType: 'community.report.reviewed', payload: { from: current.status, to: body.status, rationale: body.rationale, version: report.version } });
      return jsonResponse({ report }, { correlationId });
    },
  };
}));
