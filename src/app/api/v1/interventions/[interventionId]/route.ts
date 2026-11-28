import { db } from '@/lib/db';
import { apiHandler, errorResponse, jsonResponse } from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { inTenant } from '../../community/_domain';

type Ctx = { params: Promise<{ interventionId: string }> };

export const GET = apiHandler<Ctx>(async (req, { correlationId, params }) => {
  const context = await resolveTenantContext(req);
  requirePermission(context, 'response.read');
  const { interventionId } = await params;
  const row = await db.intervention.findUnique({ where: { id: interventionId } });
  if (!inTenant(context, row)) return errorResponse(404, 'NOT_FOUND', 'intervention not found', correlationId);
  const intervention = { ...row, outcomeJson: row.outcomeJson ? JSON.parse(row.outcomeJson) : null };
  const history = await db.auditEvent.findMany({ where: { targetId: interventionId, organizationId: context.organizationId }, orderBy: { createdAt: 'desc' }, take: 100 });
  return jsonResponse({ intervention, history }, { correlationId, headers: { 'Cache-Control': 'no-store' } });
});
