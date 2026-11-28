import { z } from 'zod';
import type { CommunityReport } from '@prisma/client';
import { db } from '@/lib/db';
import { apiHandler, clientKey, decodeCursor, encodeCursor, errorResponse, jsonResponse, paginationSchema, parseBody, rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects } from '@/lib/api/helpers';
import { hasPermission, requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { incidentCreateSchema, incidentScope, inTenant, isPubliclyVisible } from '../community/_domain';

export const GET = apiHandler(async (req, { correlationId }) => {
  const context = await resolveTenantContext(req);
  requirePermission(context, 'response.read');
  const query = paginationSchema(100, 50).parse(Object.fromEntries(new URL(req.url).searchParams.entries()));
  const filter = z.object({ status: z.string().max(40).optional() }).parse(Object.fromEntries(new URL(req.url).searchParams.entries()));
  const rows = await db.incident.findMany({ where: { ...incidentScope(context), ...(filter.status ? { status: filter.status } : {}) }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: query.limit + 1, ...(query.cursor ? { cursor: { id: decodeCursor(query.cursor) }, skip: 1 } : {}) });
  const page = rows.slice(0, query.limit);
  return jsonResponse({ incidents: page, count: page.length, nextCursor: rows.length > query.limit ? encodeCursor(page.at(-1)!.id) : null }, { correlationId });
});

export const POST = apiHandler((req, { correlationId }) => withIdempotency(req, '/api/v1/incidents', async (req, { userId }) => {
  const rl = await rateLimit(clientKey(req, 'incidents:create'), { capacity: 20, refillPerMinute: 10 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, correlationId);
  const parsed = await parseBody(req, incidentCreateSchema);
  if (!parsed.ok) return parsed.res;
  const context = await resolveTenantContext(req);
  requirePermission(context, 'response.read');
  const body = parsed.data;
  let source: CommunityReport | null = null;
  if (body.sourceReportId) {
    source = await db.communityReport.findUnique({ where: { id: body.sourceReportId } });
    const readable = source && (inTenant(context, source) || isPubliclyVisible(source));
    if (!source || !readable) return errorResponse(404, 'NOT_FOUND', 'source report not found', correlationId);
    requirePermission(context, 'response.write');
    if (!['VERIFIED', 'PARTIALLY_VERIFIED'].includes(source.status)) return errorResponse(409, 'REPORT_NOT_VERIFIED', 'incidents can only be created from verified or partially verified reports', correlationId);
    const converted = await db.incident.findFirst({ where: { sourceReportId: source.id, ...incidentScope(context) } });
    if (converted) return errorResponse(409, 'ALREADY_CONVERTED', 'this report already has an incident', correlationId);
  } else if (!hasPermission(context, 'response.approve') && !hasPermission(context, 'response.write')) {
    return errorResponse(403, 'INCIDENT_CREATE_DENIED', 'creating an incident requires response write or analyst approval authority', correlationId);
  }
  return {
    commit: async (tx) => {
      if (body.sourceReportId) {
        const current = await tx.communityReport.findUnique({ where: { id: body.sourceReportId } });
        if (!current || !(inTenant(context, current) || isPubliclyVisible(current)) || !['VERIFIED', 'PARTIALLY_VERIFIED'].includes(current.status)) return errorResponse(409, 'REPORT_NOT_VERIFIED', 'source report is no longer verified', correlationId);
        const converted = await tx.incident.findFirst({ where: { sourceReportId: current.id, ...incidentScope(context) } });
        if (converted) return errorResponse(409, 'ALREADY_CONVERTED', 'this report already has an incident', correlationId);
      }
      const incident = await tx.incident.create({ data: {
        ownerId: userId, organizationId: context.organizationId, sourceReportId: source?.id ?? body.sourceReportId ?? null,
        title: body.title ?? `${source!.category} response`, category: body.category ?? source!.category,
        severity: body.severity, description: body.description ?? source!.description,
        latitude: body.latitude ?? source!.latitude, longitude: body.longitude ?? source!.longitude,
        status: 'open', version: 1,
      } });
      await writeMutationEffects(tx, { actor: `account:${userId}`, action: 'response.incident.create', targetId: incident.id, detail: source ? `from verified report ${source.id}` : `human analyst-created incident; authority=${hasPermission(context, 'response.approve') ? 'response.approve' : 'response.write'}`, organizationId: context.organizationId, aggregateType: 'Incident', aggregateId: incident.id, eventType: 'response.incident.created', payload: { incidentId: incident.id, sourceReportId: incident.sourceReportId, severity: incident.severity } });
      return jsonResponse({ incident }, { status: 201, correlationId });
    },
  };
}));
