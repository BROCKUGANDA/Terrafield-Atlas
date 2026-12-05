import { db } from '@/lib/db';
import { apiHandler, errorResponse, jsonResponse } from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { isPubliclyVisible, publicReportDto } from '../../_domain';

type Ctx = { params: Promise<{ reportId: string }> };

export const GET = apiHandler<Ctx>(async (req, { correlationId, params }) => {
  const context = await resolveTenantContext(req);
  if (context.userId) requirePermission(context, 'community.read');
  const { reportId } = await params;
  const report = await db.communityReport.findUnique({
    where: { id: reportId },
    include: { attachments: { select: { id: true, filename: true, contentType: true, bytes: true, sha256: true, scanStatus: true, createdAt: true } }, duplicateOf: { select: { id: true, status: true } } },
  });
  if (!report) return errorResponse(404, 'NOT_FOUND', 'report not found', correlationId);
  const privateAccess = context.userId !== null && (context.organizationId ? report.organizationId === context.organizationId : report.ownerId === context.userId && report.organizationId === null);
  if (!privateAccess) {
    if (!isPubliclyVisible(report)) return errorResponse(404, 'NOT_FOUND', 'report not found', correlationId);
    return jsonResponse({ report: publicReportDto(report) }, { correlationId, headers: { 'Cache-Control': 'no-store' } });
  }
  const history = await db.auditEvent.findMany({ where: { targetId: report.id, organizationId: context.organizationId }, orderBy: { createdAt: 'desc' }, take: 100 });
  return jsonResponse({ report, history, canWithdrawPublicConsent: report.ownerId === context.userId }, { correlationId, headers: { 'Cache-Control': 'no-store' } });
});
