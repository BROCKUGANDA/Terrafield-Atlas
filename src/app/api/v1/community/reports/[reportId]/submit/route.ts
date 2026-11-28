import { z } from 'zod';
import { db } from '@/lib/db';
import { apiHandler, clientKey, errorResponse, jsonResponse, parseBody, rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects } from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { expectedVersionSchema, inTenant, versionMatches } from '../../../_domain';

type Ctx = { params: Promise<{ reportId: string }> };
const schema = z.object({ expectedVersion: expectedVersionSchema }).strict();

export const POST = apiHandler<Ctx>((req, { correlationId, params }) => withIdempotency(req, '/api/v1/community/reports/submit', async (req, { userId }) => {
  const rl = await rateLimit(clientKey(req, 'community:reports:submit'), { capacity: 30, refillPerMinute: 10 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, correlationId);
  const parsed = await parseBody(req, schema);
  if (!parsed.ok) return parsed.res;
  const context = await resolveTenantContext(req);
  requirePermission(context, 'community.write');
  const { reportId } = await params;
  const existing = await db.communityReport.findUnique({ where: { id: reportId } });
  if (!inTenant(context, existing)) return errorResponse(404, 'NOT_FOUND', 'report not found', correlationId);
  if (!['DRAFT', 'NEEDS_CLARIFICATION'].includes(existing.status)) return errorResponse(409, 'INVALID_TRANSITION', 'only draft or clarification reports can be submitted', correlationId);
  if (!versionMatches(existing, parsed.data.expectedVersion)) return errorResponse(409, 'VERSION_CONFLICT', 'report version does not match expectedVersion', correlationId);
  const attachments = await db.communityAttachment.groupBy({ by: ['scanStatus'], where: { reportId }, _count: true });
  if (attachments.some((row) => row.scanStatus !== 'clean')) return errorResponse(409, 'ATTACHMENTS_NOT_READY', 'all attachments must complete malware scanning before submission', correlationId);
  return {
    commit: async (tx) => {
      const current = await tx.communityReport.findUnique({ where: { id: reportId } });
      if (!inTenant(context, current) || !['DRAFT', 'NEEDS_CLARIFICATION'].includes(current.status) || !versionMatches(current, parsed.data.expectedVersion)) {
        return errorResponse(409, 'STATE_CHANGED', 'report state or version changed; refresh and retry', correlationId);
      }
      const pending = await tx.communityAttachment.count({ where: { reportId, scanStatus: { not: 'clean' } } });
      if (pending) return errorResponse(409, 'ATTACHMENTS_NOT_READY', 'all attachments must be clean before submission', correlationId);
      const report = await tx.communityReport.update({ where: { id: reportId }, data: { status: 'SUBMITTED', verificationRationale: null, reviewerId: null, version: { increment: 1 } } });
      await writeMutationEffects(tx, { actor: `account:${userId}`, action: 'community.report.submit', targetId: reportId, detail: 'DRAFT/NEEDS_CLARIFICATION → SUBMITTED', organizationId: context.organizationId, aggregateType: 'CommunityReport', aggregateId: reportId, eventType: 'community.report.submitted', payload: { from: current.status, to: 'SUBMITTED', version: report.version } });
      return jsonResponse({ report }, { correlationId });
    },
  };
}));
