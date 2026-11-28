import type { CommunityAttachment } from '@prisma/client';
import { db } from '@/lib/db';
import { apiHandler, errorResponse, jsonResponse, parseBody, rateLimit, rateLimitResponse, clientKey, withIdempotency, writeMutationEffects } from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { attachmentCreateSchema, inTenant } from '../../../_domain';

type Ctx = { params: Promise<{ reportId: string }> };

export const GET = apiHandler<Ctx>(async (req, { correlationId, params }) => {
  const context = await resolveTenantContext(req);
  requirePermission(context, 'community.read');
  const { reportId } = await params;
  const report = await db.communityReport.findUnique({ where: { id: reportId } });
  if (!inTenant(context, report)) return errorResponse(404, 'NOT_FOUND', 'report not found', correlationId);
  const attachments = await db.communityAttachment.findMany({ where: { reportId }, orderBy: { createdAt: 'desc' }, take: 100 });
  return jsonResponse({ attachments }, { correlationId, headers: { 'Cache-Control': 'no-store' } });
});

export const POST = apiHandler<Ctx>((req, { correlationId, params }) => withIdempotency(req, '/api/v1/community/reports/attachments', async (req, { userId }) => {
  const rl = await rateLimit(clientKey(req, 'community:attachments:create'), { capacity: 30, refillPerMinute: 10 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, correlationId);
  const parsed = await parseBody(req, attachmentCreateSchema);
  if (!parsed.ok) return parsed.res;
  const context = await resolveTenantContext(req);
  requirePermission(context, 'community.write');
  const { reportId } = await params;
  const report = await db.communityReport.findUnique({ where: { id: reportId } });
  if (!inTenant(context, report)) return errorResponse(404, 'NOT_FOUND', 'report not found', correlationId);
  if (!['DRAFT', 'NEEDS_CLARIFICATION'].includes(report.status)) return errorResponse(409, 'INVALID_TRANSITION', 'attachments can only be registered on editable reports', correlationId);
  const duplicate = await db.communityAttachment.findFirst({ where: { reportId, sha256: parsed.data.sha256.toLowerCase() } });
  if (duplicate) return errorResponse(409, 'DUPLICATE_ATTACHMENT', 'this attachment is already registered', correlationId);
  const body = parsed.data;
  return {
    commit: async (tx) => {
      const current = await tx.communityReport.findUnique({ where: { id: reportId } });
      if (!inTenant(context, current) || !['DRAFT', 'NEEDS_CLARIFICATION'].includes(current.status)) return errorResponse(409, 'STATE_CHANGED', 'report is no longer editable', correlationId);
      let attachment: CommunityAttachment;
      try {
        attachment = await tx.communityAttachment.create({ data: { ownerId: userId, organizationId: context.organizationId, reportId, filename: body.filename, contentType: body.contentType, bytes: body.bytes, sha256: body.sha256.toLowerCase(), storageRef: body.storageRef, scanStatus: 'pending' } });
      } catch (error) {
        if ((error as { code?: string }).code === 'P2002') return errorResponse(409, 'DUPLICATE_ATTACHMENT', 'this attachment is already registered', correlationId);
        throw error;
      }
      await writeMutationEffects(tx, { actor: `account:${userId}`, action: 'community.attachment.register', targetId: reportId, detail: `attachment=${attachment.id} scan=pending`, organizationId: context.organizationId, aggregateType: 'CommunityReport', aggregateId: reportId, eventType: 'community.attachment.registered', payload: { attachmentId: attachment.id, reportId, scanStatus: 'pending' } });
      return jsonResponse({ attachment }, { status: 201, correlationId });
    },
  };
}));
