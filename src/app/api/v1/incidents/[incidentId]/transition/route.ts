import type { Incident, Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { apiHandler, clientKey, errorResponse, jsonResponse, parseBody, rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects } from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext, type TenantContext } from '@/lib/tenancy';
import { incidentTransitionSchema, inTenant, nextIncidentStatus, versionMatches } from '../../../community/_domain';

type Ctx = { params: Promise<{ incidentId: string }> };
const EVENT_NAMES = { assign: 'assigned', monitor: 'monitored', close: 'closed' } as const;


async function validateAssignee(context: TenantContext, body: Partial<Pick<Incident, 'assignedToUserId' | 'assignedOrganizationId'>>, correlationId: string, tx: Prisma.TransactionClient) {
  if (body.assignedOrganizationId) {
    if (!context.organizationId || body.assignedOrganizationId !== context.organizationId) return errorResponse(400, 'INVALID_ASSIGNEE', 'assigned organization must be the active tenant', correlationId);
  }
  if (body.assignedToUserId) {
    if (!context.organizationId && body.assignedToUserId !== context.userId) return errorResponse(403, 'INVALID_ASSIGNEE', 'personal incidents can only be assigned to their owner', correlationId);
    if (context.organizationId) {
      const membership = await tx.membership.findUnique({ where: { organizationId_userId: { organizationId: context.organizationId, userId: body.assignedToUserId } }, select: { status: true } });
      if (!membership || membership.status !== 'active') return errorResponse(400, 'INVALID_ASSIGNEE', 'assignee must be an active member of this organization', correlationId);
    }
  }
  return null;
}

export const POST = apiHandler<Ctx>((req, { correlationId, params }) => withIdempotency(req, '/api/v1/incidents/transition', async (req, { userId }) => {
  const rl = await rateLimit(clientKey(req, 'incidents:transition'), { capacity: 40, refillPerMinute: 20 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, correlationId);
  const parsed = await parseBody(req, incidentTransitionSchema);
  if (!parsed.ok) return parsed.res;
  const context = await resolveTenantContext(req);
  requirePermission(context, 'response.write');
  const { incidentId } = await params;
  const body = parsed.data;
  const existing = await db.incident.findUnique({ where: { id: incidentId } });
  if (!inTenant(context, existing)) return errorResponse(404, 'NOT_FOUND', 'incident not found', correlationId);
  if (!nextIncidentStatus(existing.status, body.action) || !versionMatches(existing, body.expectedVersion)) return errorResponse(409, 'INVALID_STATE', 'incident cannot make this transition at its current state or version', correlationId);
  return {
    commit: async (tx) => {
      const current = await tx.incident.findUnique({ where: { id: incidentId } });
      if (!inTenant(context, current) || !nextIncidentStatus(current.status, body.action) || !versionMatches(current, body.expectedVersion)) return errorResponse(409, 'STATE_CHANGED', 'incident state or version changed; refresh and retry', correlationId);
      if (body.action === 'assign') {
        const denied = await validateAssignee(context, body, correlationId, tx);
        if (denied) return denied;
      }
      const data: Prisma.IncidentUncheckedUpdateInput = { status: nextIncidentStatus(current.status, body.action)!, version: { increment: 1 } };
      if (body.action === 'assign') { data.assignedToUserId = body.assignedToUserId ?? null; data.assignedOrganizationId = body.assignedOrganizationId ?? null; }
      if (body.action === 'monitor') data.assignedToUserId = null;
      if (body.action === 'close') { data.closedAt = new Date(); data.closureReason = body.reason; }
      const incident = await tx.incident.update({ where: { id: incidentId }, data });
      await writeMutationEffects(tx, { actor: `account:${userId}`, action: `response.incident.${body.action}`, targetId: incidentId, detail: body.action === 'close' ? `${current.status} → closed: ${body.reason}` : `${current.status} → ${incident.status}`, organizationId: context.organizationId, aggregateType: 'Incident', aggregateId: incidentId, eventType: `response.incident.${EVENT_NAMES[body.action]}`, payload: { from: current.status, to: incident.status, version: incident.version } });
      return jsonResponse({ incident }, { correlationId });
    },
  };
}));
