import { db } from '@/lib/db';
import { apiHandler, errorResponse, jsonResponse, parseBody, rateLimit, rateLimitResponse, clientKey, withIdempotency, writeMutationEffects } from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { attachmentScanSchema, inTenant, nextAttachmentScanStatus, versionMatches } from '../../../../../_domain';

type Ctx = { params: Promise<{ reportId: string; attachmentId: string }> };

/**
 * Record an external malware-scan verdict for a quarantined attachment.
 * Only pending attachments transition (to clean or rejected); a scanned
 * verdict can never be rewritten back to pending or flipped by this route.
 * Scanner provenance is preserved in the audit/outbox payload.
 */
export const POST = apiHandler<Ctx>((req, { correlationId, params }) => withIdempotency(req, '/api/v1/community/reports/attachments/scan', async (req, { userId }) => {
  const rl = await rateLimit(clientKey(req, 'community:attachments:scan'), { capacity: 60, refillPerMinute: 30 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, correlationId);
  const parsed = await parseBody(req, attachmentScanSchema);
  if (!parsed.ok) return parsed.res;
  const context = await resolveTenantContext(req);
  requirePermission(context, 'community.review');
  const { reportId, attachmentId } = await params;
  const report = await db.communityReport.findUnique({ where: { id: reportId } });
  if (!inTenant(context, report)) return errorResponse(404, 'NOT_FOUND', 'report not found', correlationId);
  const existing = await db.communityAttachment.findFirst({ where: { id: attachmentId, reportId } });
  if (!existing) return errorResponse(404, 'NOT_FOUND', 'attachment not found', correlationId);
  if (!nextAttachmentScanStatus(existing.scanStatus, parsed.data.status)) return errorResponse(409, 'INVALID_TRANSITION', `cannot record scan status ${parsed.data.status} for an attachment in ${existing.scanStatus}`, correlationId);
  if (!versionMatches(existing, parsed.data.expectedVersion)) return errorResponse(409, 'VERSION_CONFLICT', 'attachment version does not match expectedVersion', correlationId);
  const body = parsed.data;
  return {
    commit: async (tx) => {
      const current = await tx.communityAttachment.findFirst({ where: { id: attachmentId, reportId } });
      if (!current || !nextAttachmentScanStatus(current.scanStatus, body.status) || !versionMatches(current, body.expectedVersion)) {
        return errorResponse(409, 'STATE_CHANGED', 'attachment scan state or version changed; refresh and retry', correlationId);
      }
      const attachment = await tx.communityAttachment.update({
        where: { id: attachmentId },
        data: { scanStatus: body.status, version: { increment: 1 } },
      });
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'community.attachment.scan',
        targetId: reportId,
        detail: `attachment=${attachmentId} scan=${body.status} scanner=${body.scanner}`,
        organizationId: context.organizationId,
        aggregateType: 'CommunityReport',
        aggregateId: reportId,
        eventType: 'community.attachment.scanned',
        payload: { attachmentId, reportId, scanStatus: body.status, scanner: body.scanner, scannedByUserId: userId, version: attachment.version },
      });
      return jsonResponse({ attachment }, { correlationId });
    },
  };
}));
