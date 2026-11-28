import type { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { apiHandler, clientKey, errorResponse, jsonResponse, parseBody, rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects } from '@/lib/api/helpers';
import { hasPermission, requirePermission, resolveTenantContext, type TenantContext } from '@/lib/tenancy';
import { assessmentTransitionSchema, inTenant, nextAssessmentStatus, versionMatches } from '../../../community/_domain';

type Ctx = { params: Promise<{ assessmentId: string }> };
const EVENT_NAMES = { assign: 'assigned', submit: 'submitted', review: 'reviewed' } as const;


async function validateAssignee(context: TenantContext, userId: string, correlationId: string, tx: Prisma.TransactionClient) {
  if (!context.organizationId && userId !== context.userId) return errorResponse(403, 'INVALID_ASSIGNEE', 'personal assessments can only be assigned to their owner', correlationId);
  if (context.organizationId) {
    const membership = await tx.membership.findUnique({ where: { organizationId_userId: { organizationId: context.organizationId, userId } }, select: { status: true } });
    if (!membership || membership.status !== 'active') return errorResponse(400, 'INVALID_ASSIGNEE', 'assignee must be an active member of this organization', correlationId);
  }
  return null;
}

export const POST = apiHandler<Ctx>((req, { correlationId, params }) => withIdempotency(req, '/api/v1/field-assessments/transition', async (req, { userId }) => {
  const rl = await rateLimit(clientKey(req, 'field-assessments:transition'), { capacity: 40, refillPerMinute: 20 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, correlationId);
  const parsed = await parseBody(req, assessmentTransitionSchema);
  if (!parsed.ok) return parsed.res;
  const body = parsed.data;
  const context = await resolveTenantContext(req);
  requirePermission(context, 'response.read');
  if (body.action === 'review') requirePermission(context, 'response.approve');
  else requirePermission(context, 'response.write');
  const { assessmentId } = await params;
  const existing = await db.fieldAssessment.findUnique({ where: { id: assessmentId } });
  if (!inTenant(context, existing)) return errorResponse(404, 'NOT_FOUND', 'field assessment not found', correlationId);
  const target = nextAssessmentStatus(existing.status, body.action, body.action === 'review' ? body.decision : undefined);
  if (!target || !versionMatches(existing, body.expectedVersion)) return errorResponse(409, 'INVALID_STATE', 'assessment cannot make this transition at its current state or version', correlationId);
  if (body.action === 'submit' && existing.assignedToUserId !== userId && !hasPermission(context, 'response.approve')) return errorResponse(403, 'ASSIGNEE_REQUIRED', 'only the assigned field officer or an analyst can submit findings', correlationId);
  return {
    commit: async (tx) => {
      const current = await tx.fieldAssessment.findUnique({ where: { id: assessmentId } });
      const next = current ? nextAssessmentStatus(current.status, body.action, body.action === 'review' ? body.decision : undefined) : null;
      if (!inTenant(context, current) || !next || !versionMatches(current, body.expectedVersion)) return errorResponse(409, 'STATE_CHANGED', 'assessment state or version changed; refresh and retry', correlationId);
      if (body.action === 'submit' && current.assignedToUserId !== userId && !hasPermission(context, 'response.approve')) return errorResponse(403, 'ASSIGNEE_REQUIRED', 'only the assignee or an analyst can submit findings', correlationId);
      if (body.action === 'assign') {
        const denied = await validateAssignee(context, body.assignedToUserId, correlationId, tx);
        if (denied) return denied;
      }
      const data: Prisma.FieldAssessmentUncheckedUpdateInput = { status: next, version: { increment: 1 } };
      if (body.action === 'assign') { data.assignedToUserId = body.assignedToUserId; data.dueAt = body.dueAt ?? current.dueAt; data.reviewedByUserId = null; data.reviewRationale = null; data.findingsJson = null; }
      if (body.action === 'submit') data.findingsJson = JSON.stringify(body.findingsJson);
      if (body.action === 'review') { data.reviewedByUserId = userId; data.reviewRationale = body.rationale; }
      const assessment = await tx.fieldAssessment.update({ where: { id: assessmentId }, data });
      await writeMutationEffects(tx, { actor: `account:${userId}`, action: `response.assessment.${body.action}`, targetId: assessmentId, detail: body.action === 'review' ? `${current.status} → ${next}: ${body.rationale}` : `${current.status} → ${next}`, organizationId: context.organizationId, aggregateType: 'FieldAssessment', aggregateId: assessmentId, eventType: `response.assessment.${EVENT_NAMES[body.action]}`, payload: { from: current.status, to: next, version: assessment.version } });
      return jsonResponse({ assessment }, { correlationId });
    },
  };
}));
