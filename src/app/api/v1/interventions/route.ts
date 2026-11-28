import { z } from 'zod';
import { db } from '@/lib/db';
import { apiHandler, clientKey, decodeCursor, encodeCursor, errorResponse, jsonResponse, paginationSchema, parseBody, rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects } from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { inTenant, interventionCreateSchema, tenantWhere } from '../community/_domain';

export const GET = apiHandler(async (req, { correlationId }) => {
  const context = await resolveTenantContext(req);
  requirePermission(context, 'response.read');
  const query = paginationSchema(100, 50).parse(Object.fromEntries(new URL(req.url).searchParams.entries()));
  const filters = z.object({ incidentId: z.string().max(128).optional(), status: z.string().max(40).optional() }).parse(Object.fromEntries(new URL(req.url).searchParams.entries()));
  const rows = await db.intervention.findMany({ where: { ...tenantWhere(context), ...(filters.incidentId ? { incidentId: filters.incidentId } : {}), ...(filters.status ? { status: filters.status } : {}) }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: query.limit + 1, ...(query.cursor ? { cursor: { id: decodeCursor(query.cursor) }, skip: 1 } : {}) });
  const page = rows.slice(0, query.limit);
  return jsonResponse({ interventions: page, count: page.length, nextCursor: rows.length > query.limit ? encodeCursor(page.at(-1)!.id) : null }, { correlationId });
});

export const POST = apiHandler((req, { correlationId }) => withIdempotency(req, '/api/v1/interventions', async (req, { userId }) => {
  const rl = await rateLimit(clientKey(req, 'interventions:create'), { capacity: 30, refillPerMinute: 15 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, correlationId);
  const parsed = await parseBody(req, interventionCreateSchema);
  if (!parsed.ok) return parsed.res;
  const context = await resolveTenantContext(req);
  requirePermission(context, 'response.write');
  const body = parsed.data;
  const incident = await db.incident.findUnique({ where: { id: body.incidentId } });
  if (!inTenant(context, incident)) return errorResponse(404, 'NOT_FOUND', 'incident not found', correlationId);
  if (incident.status === 'closed') return errorResponse(409, 'INCIDENT_CLOSED', 'interventions cannot be created for a closed incident', correlationId);
  return {
    commit: async (tx) => {
      const current = await tx.incident.findUnique({ where: { id: body.incidentId } });
      if (!inTenant(context, current) || current.status === 'closed') return errorResponse(409, 'STATE_CHANGED', 'incident is no longer available for response planning', correlationId);
      const intervention = await tx.intervention.create({ data: { ownerId: userId, organizationId: context.organizationId, incidentId: body.incidentId, title: body.title, category: body.category, status: 'draft', version: 1 } });
      await writeMutationEffects(tx, { actor: `account:${userId}`, action: 'response.intervention.create', targetId: intervention.id, detail: `incident=${body.incidentId} status=draft`, organizationId: context.organizationId, aggregateType: 'Intervention', aggregateId: intervention.id, eventType: 'response.intervention.created', payload: { interventionId: intervention.id, incidentId: body.incidentId } });
      return jsonResponse({ intervention }, { status: 201, correlationId });
    },
  };
}));
