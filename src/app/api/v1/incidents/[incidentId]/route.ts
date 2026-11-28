import { db } from '@/lib/db';
import { apiHandler, errorResponse, jsonResponse } from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { inTenant } from '../../community/_domain';

type Ctx = { params: Promise<{ incidentId: string }> };

export const GET = apiHandler<Ctx>(async (req, { correlationId, params }) => {
  const context = await resolveTenantContext(req);
  requirePermission(context, 'response.read');
  const { incidentId } = await params;
  const incident = await db.incident.findUnique({ where: { id: incidentId }, include: { assessments: { orderBy: { createdAt: 'desc' } }, interventions: { orderBy: { createdAt: 'desc' } }, sourceReport: { select: { id: true, status: true, category: true } } } });
  if (!inTenant(context, incident)) return errorResponse(404, 'NOT_FOUND', 'incident not found', correlationId);
  const history = await db.auditEvent.findMany({ where: { targetId: incident.id, organizationId: context.organizationId }, orderBy: { createdAt: 'desc' }, take: 100 });
  return jsonResponse({ incident, history }, { correlationId, headers: { 'Cache-Control': 'no-store' } });
});
