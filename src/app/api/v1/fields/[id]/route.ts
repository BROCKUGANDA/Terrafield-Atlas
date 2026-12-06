import { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import {
  apiHandler, clientKey, errorResponse, jsonResponse, parseBody,
  rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects,
} from '@/lib/api/helpers';
import { canReadResource, canWriteResource, requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { fieldPatchSchema, fieldUpdateData } from '@/lib/offline/domain';
import { fieldBoundariesOverlap } from '@/lib/geo';

type FieldCtx = { params: Promise<{ id: string }> };

export const GET = apiHandler<FieldCtx>(async (req, { correlationId, params }) => {
  const { id } = await params;
  const context = await resolveTenantContext(req);
  const field = await db.field.findUnique({ where: { id } });
  if (!field || !canReadResource(context, field)) return errorResponse(404, 'NOT_FOUND', 'field not found', correlationId);
  return jsonResponse({ field }, { correlationId });
});

export const PATCH = apiHandler<FieldCtx>((req, { correlationId, params }) => withIdempotency(req, `/api/v1/fields/${req.nextUrl.pathname.split('/').at(-1)}`, async (req, { userId }) => {
  const { id } = await params;
  const rl = await rateLimit(clientKey(req, 'fields:update'), { capacity: 20, refillPerMinute: 10 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, correlationId);
  const parsed = await parseBody(req, fieldPatchSchema);
  if (!parsed.ok) return parsed.res;
  const context = await resolveTenantContext(req);
  requirePermission(context, 'farm.write');
  const existing = await db.field.findUnique({ where: { id } });
  if (!existing || !canWriteResource(context, existing)) return errorResponse(404, 'NOT_FOUND', 'field not found', correlationId);
  if (parsed.data.baseVersion !== undefined && parsed.data.baseVersion !== existing.version) {
    return errorResponse(409, 'VERSION_CONFLICT', 'field changed on the server; refetch before updating', correlationId, { currentVersion: existing.version });
  }
  const data = fieldUpdateData(parsed.data);
  if (typeof data.boundaryGeoJson === 'string') {
    const siblings = await db.field.findMany({ where: { farmId: existing.farmId, id: { not: id } }, select: { id: true, name: true, boundaryGeoJson: true } });
    const conflict = siblings.find((sibling) => sibling.boundaryGeoJson && fieldBoundariesOverlap(data.boundaryGeoJson as string, sibling.boundaryGeoJson));
    if (conflict) return errorResponse(400, 'FIELD_BOUNDARY_OVERLAP', 'field boundary overlaps an existing field on this farm', correlationId, { conflictingFieldId: conflict.id, conflictingFieldName: conflict.name });
  }
  return {
    commit: async (tx) => {
      let field;
      try {
        field = await tx.field.update({
          where: { id, ...(parsed.data.baseVersion !== undefined ? { version: parsed.data.baseVersion } : {}) },
          data: { ...data, version: { increment: 1 } },
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
          return errorResponse(409, 'VERSION_CONFLICT', 'field changed on the server; refetch before updating', correlationId);
        }
        throw error;
      }
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'field.update',
        targetId: id,
        detail: `version ${existing.version} → ${field.version}`,
        organizationId: context.organizationId,
        aggregateType: 'Field',
        aggregateId: id,
        eventType: 'field.updated',
        payload: { fieldId: id, farmId: field.farmId, baseVersion: existing.version, version: field.version },
      });
      return jsonResponse({ field }, { correlationId });
    },
  };
}));

export const DELETE = apiHandler<FieldCtx>((req, { correlationId, params }) => withIdempotency(req, `/api/v1/fields/${req.nextUrl.pathname.split('/').at(-1)}`, async (req, { userId }) => {
  const { id } = await params;
  const rl = await rateLimit(clientKey(req, 'fields:delete'), { capacity: 10, refillPerMinute: 5 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, correlationId);
  const context = await resolveTenantContext(req);
  requirePermission(context, 'farm.write');
  const existing = await db.field.findUnique({ where: { id } });
  if (!existing || !canWriteResource(context, existing)) return errorResponse(404, 'NOT_FOUND', 'field not found', correlationId);
  return {
    commit: async (tx) => {
      await tx.field.delete({ where: { id } });
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'field.delete',
        targetId: id,
        detail: existing.name,
        organizationId: context.organizationId,
        aggregateType: 'Farm',
        aggregateId: existing.farmId,
        eventType: 'field.deleted',
        payload: { fieldId: id, farmId: existing.farmId },
      });
      return jsonResponse({ deleted: { id } }, { correlationId });
    },
  };
}));
