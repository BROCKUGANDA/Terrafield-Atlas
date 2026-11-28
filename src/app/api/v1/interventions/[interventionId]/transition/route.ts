import type { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { apiHandler, clientKey, errorResponse, jsonResponse, parseBody, rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects } from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { inTenant, interventionTransitionSchema, nextInterventionStatus, versionMatches } from '../../../community/_domain';

type Ctx = { params: Promise<{ interventionId: string }> };
const EVENT_NAMES = { submit: 'submitted', authorize: 'authorized', start: 'started', monitor: 'monitored', complete: 'completed', cancel: 'cancelled' } as const;


export const POST = apiHandler<Ctx>((req, { correlationId, params }) => withIdempotency(req, '/api/v1/interventions/transition', async (req, { userId }) => {
  const rl = await rateLimit(clientKey(req, 'interventions:transition'), { capacity: 40, refillPerMinute: 20 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, correlationId);
  const parsed = await parseBody(req, interventionTransitionSchema);
  if (!parsed.ok) return parsed.res;
  const context = await resolveTenantContext(req);
  requirePermission(context, 'response.read');
  if (parsed.data.action === 'authorize') requirePermission(context, 'response.approve');
  else requirePermission(context, 'response.write');
  const { interventionId } = await params;
  const body = parsed.data;
  const existing = await db.intervention.findUnique({ where: { id: interventionId } });
  if (!inTenant(context, existing)) return errorResponse(404, 'NOT_FOUND', 'intervention not found', correlationId);
  const target = nextInterventionStatus(existing.status, body.action);
  if (!target || !versionMatches(existing, body.expectedVersion)) return errorResponse(409, 'INVALID_STATE', 'intervention cannot make this transition at its current state or version', correlationId);
  if (['authorize', 'start'].includes(body.action)) {
    const incident = await db.incident.findUnique({ where: { id: existing.incidentId } });
    if (!inTenant(context, incident) || incident.status === 'closed') return errorResponse(409, 'INCIDENT_CLOSED', 'a closed incident cannot authorize or start an intervention', correlationId);
  }
  return {
    commit: async (tx) => {
      const current = await tx.intervention.findUnique({ where: { id: interventionId } });
      const next = current ? nextInterventionStatus(current.status, body.action) : null;
      if (!inTenant(context, current) || !next || !versionMatches(current, body.expectedVersion)) return errorResponse(409, 'STATE_CHANGED', 'intervention state or version changed; refresh and retry', correlationId);
      if (['authorize', 'start'].includes(body.action)) {
        const incident = await tx.incident.findUnique({ where: { id: current.incidentId } });
        if (!inTenant(context, incident) || incident.status === 'closed') return errorResponse(409, 'INCIDENT_CLOSED', 'incident was closed before this action', correlationId);
      }
      const data: Prisma.InterventionUncheckedUpdateInput = { status: next, version: { increment: 1 } };
      if (body.action === 'authorize') data.authorizedByUserId = userId;
      if (body.action === 'start') data.startedAt = new Date();
      if (body.action === 'complete') { data.completedAt = new Date(); data.outcomeJson = JSON.stringify(body.outcomeJson); }
      const intervention = await tx.intervention.update({ where: { id: interventionId }, data });
      const detail = body.action === 'authorize' ? `${current.status} → approved by ${userId}: ${body.rationale}` : body.action === 'cancel' ? `${current.status} → cancelled: ${body.reason}` : `${current.status} → ${next}`;
      await writeMutationEffects(tx, { actor: `account:${userId}`, action: `response.intervention.${body.action}`, targetId: interventionId, detail, organizationId: context.organizationId, aggregateType: 'Intervention', aggregateId: interventionId, eventType: `response.intervention.${EVENT_NAMES[body.action]}`, payload: { from: current.status, to: next, authorizedByUserId: intervention.authorizedByUserId, version: intervention.version } });
      return jsonResponse({ intervention }, { correlationId });
    },
  };
}));
