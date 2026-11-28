import { db } from '@/lib/db';
import { apiHandler, errorResponse, jsonResponse } from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { inTenant } from '../../community/_domain';

type Ctx = { params: Promise<{ assessmentId: string }> };

export const GET = apiHandler<Ctx>(async (req, { correlationId, params }) => {
  const context = await resolveTenantContext(req);
  requirePermission(context, 'response.read');
  const { assessmentId } = await params;
  const row = await db.fieldAssessment.findUnique({ where: { id: assessmentId } });
  if (!inTenant(context, row)) return errorResponse(404, 'NOT_FOUND', 'field assessment not found', correlationId);
  const assessment = { ...row, checklistJson: JSON.parse(row.checklistJson), findingsJson: row.findingsJson ? JSON.parse(row.findingsJson) : null };
  const history = await db.auditEvent.findMany({ where: { targetId: assessmentId, organizationId: context.organizationId }, orderBy: { createdAt: 'desc' }, take: 100 });
  return jsonResponse({ assessment, history }, { correlationId, headers: { 'Cache-Control': 'no-store' } });
});
