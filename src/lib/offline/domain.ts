import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { AccountAccessError } from '@/lib/access-error';
import { parseFieldBoundaryGeoJson } from '@/lib/geo';
import { canReadResource, canWriteResource, type TenantContext } from '@/lib/tenancy';
import { ACTIVITY_TYPES, type OfflineMutationInput } from './contracts';


const idSchema = z.string().min(1).max(128);
const clientMutationIdSchema = z.string().regex(/^[A-Za-z0-9_-]{8,128}$/, 'clientMutationId must be 8–128 URL-safe characters');
const dateSchema = z.string().min(1).max(40).refine((value) => Number.isFinite(Date.parse(value)), 'must be a valid date');
const boundarySchema = z.union([
  z.string().max(60_000),
  z.record(z.string(), z.unknown()).refine((value) => Object.keys(value).length > 0, 'GeoJSON object cannot be empty'),
]);

export const fieldCreateSchema = z.object({
  farmId: idSchema,
  name: z.string().trim().min(1).max(120),
  boundaryGeoJson: boundarySchema,
  cropKey: z.string().trim().max(80).nullable().optional(),
  plantedOn: dateSchema.nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
}).strict();

export const fieldPatchSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  boundaryGeoJson: boundarySchema.optional(),
  cropKey: z.string().trim().max(80).nullable().optional(),
  plantedOn: dateSchema.nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
  baseVersion: z.number().int().min(1).optional(),
}).strict().refine((value) => Object.keys(value).some((key) => key !== 'baseVersion'), 'no editable fields supplied');

const activityCreatePayloadSchema = z.object({
  farmId: idSchema,
  type: z.enum(ACTIVITY_TYPES),
  occurredAt: dateSchema,
  notes: z.string().max(2000),
}).strict();

export const activityCreateSchema = activityCreatePayloadSchema.extend({ clientMutationId: clientMutationIdSchema }).strict();

export const activityPatchSchema = z.object({
  type: z.enum(ACTIVITY_TYPES).optional(),
  occurredAt: dateSchema.optional(),
  notes: z.string().max(2000).optional(),
  baseVersion: z.number().int().min(1).optional(),
}).strict().refine((value) => Object.keys(value).some((key) => key !== 'baseVersion'), 'no editable fields supplied');

const offlineBaseSchema = z.object({
  entityType: z.enum(['Field', 'FarmActivity']),
  entityId: idSchema,
  clientMutationId: clientMutationIdSchema,
  baseVersion: z.number().int().min(0),
  operation: z.enum(['create', 'update']),
  payload: z.unknown(),
}).strict();

export type FieldCreateInput = z.infer<typeof fieldCreateSchema>;
export type FieldPatchInput = z.infer<typeof fieldPatchSchema>;
export type ActivityCreateInput = z.infer<typeof activityCreateSchema>;
export type ActivityPatchInput = z.infer<typeof activityPatchSchema>;

export interface ValidatedBoundary {
  boundaryGeoJson: string;
  areaHa: number;
}

export function validateFieldBoundary(input: string | Record<string, unknown>): ValidatedBoundary | { error: string } {
  const boundaryGeoJson = typeof input === 'string' ? input : JSON.stringify(input);
  const parsed = parseFieldBoundaryGeoJson(boundaryGeoJson);
  return parsed.ok ? { boundaryGeoJson, areaHa: parsed.areaHa } : { error: parsed.reason };
}

export async function assertFarmWritable(farmId: string, context: TenantContext) {
  const farm = await db.farm.findUnique({ where: { id: farmId }, select: { id: true, ownerId: true, organizationId: true } });
  if (!farm || !canReadResource(context, farm)) throw new AccountAccessError(404, 'NOT_FOUND', 'farm not found');
  if (!canWriteResource(context, farm)) throw new AccountAccessError(403, 'READ_ONLY_DEMO', 'farm is read-only for this account');
  return farm;
}

export async function assertOfflineMutationScope(input: OfflineMutationInput, context: TenantContext): Promise<void> {
  if (input.operation === 'create') {
    await assertFarmWritable(input.payload.farmId, context);
    return;
  }
  const existing = input.entityType === 'Field'
    ? await db.field.findUnique({ where: { id: input.entityId } })
    : await db.farmActivity.findUnique({ where: { id: input.entityId } });
  if (!existing || !canReadResource(context, existing)) throw new AccountAccessError(404, 'NOT_FOUND', 'offline target not found');
  if (!canWriteResource(context, existing)) throw new AccountAccessError(403, 'READ_ONLY_DEMO', 'offline target is read-only for this account');
}

export function fieldCreateData(input: FieldCreateInput, ownerId: string, organizationId: string | null, id?: string): Prisma.FieldCreateInput {
  const boundary = validateFieldBoundary(input.boundaryGeoJson);
  if ('error' in boundary) throw new AccountAccessError(400, 'INVALID_BOUNDARY', boundary.error);
  return {
    ...(id ? { id } : {}),
    owner: { connect: { id: ownerId } },
    ...(organizationId ? { organization: { connect: { id: organizationId } } } : {}),
    farm: { connect: { id: input.farmId } },
    name: input.name,
    boundaryGeoJson: boundary.boundaryGeoJson,
    areaHa: boundary.areaHa,
    cropKey: input.cropKey ?? null,
    plantedOn: input.plantedOn ? new Date(input.plantedOn) : null,
    notes: input.notes ?? null,
  };
}

export function fieldUpdateData(input: FieldPatchInput): Prisma.FieldUpdateInput {
  const data: Prisma.FieldUpdateInput = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.cropKey !== undefined) data.cropKey = input.cropKey;
  if (input.plantedOn !== undefined) data.plantedOn = input.plantedOn ? new Date(input.plantedOn) : null;
  if (input.notes !== undefined) data.notes = input.notes;
  if (input.boundaryGeoJson !== undefined) {
    const boundary = validateFieldBoundary(input.boundaryGeoJson);
    if ('error' in boundary) throw new AccountAccessError(400, 'INVALID_BOUNDARY', boundary.error);
    data.boundaryGeoJson = boundary.boundaryGeoJson;
    data.areaHa = boundary.areaHa;
  }
  return data;
}

export function activityCreateData(input: ActivityCreateInput, ownerId: string, organizationId: string | null, id?: string): Prisma.FarmActivityCreateInput {
  return {
    ...(id ? { id } : {}),
    owner: { connect: { id: ownerId } },
    ...(organizationId ? { organization: { connect: { id: organizationId } } } : {}),
    farm: { connect: { id: input.farmId } },
    createdBy: { connect: { id: ownerId } },
    type: input.type,
    occurredAt: new Date(input.occurredAt),
    notes: input.notes,
    clientMutationId: input.clientMutationId,
  };
}

export function activityUpdateData(input: ActivityPatchInput): Prisma.FarmActivityUpdateInput {
  const data: Prisma.FarmActivityUpdateInput = {};
  if (input.type !== undefined) data.type = input.type;
  if (input.occurredAt !== undefined) data.occurredAt = new Date(input.occurredAt);
  if (input.notes !== undefined) data.notes = input.notes;
  return data;
}

export function activityMatchesInput(activity: { type: string; occurredAt: Date; notes: string }, input: ActivityCreateInput): boolean {
  return activity.type === input.type && activity.occurredAt.toISOString() === new Date(input.occurredAt).toISOString() && activity.notes === input.notes;
}

export function parseOfflineMutationInput(raw: unknown): { ok: true; value: OfflineMutationInput } | { ok: false; error: string } {
  const base = offlineBaseSchema.safeParse(raw);
  if (!base.success) return { ok: false, error: base.error.issues.map((issue) => issue.message).join('; ') };
  const mutation = base.data;
  if (mutation.operation === 'create' && mutation.baseVersion !== 0) {
    return { ok: false, error: 'create mutations must use baseVersion 0' };
  }
  const common = { entityId: mutation.entityId, clientMutationId: mutation.clientMutationId, baseVersion: mutation.baseVersion };
  if (mutation.entityType === 'Field') {
    if (mutation.operation === 'create') {
      const payload = fieldCreateSchema.safeParse(mutation.payload);
      if (!payload.success) return { ok: false, error: payload.error.issues.map((issue) => issue.message).join('; ') };
      const boundary = validateFieldBoundary(payload.data.boundaryGeoJson);
      if ('error' in boundary) return { ok: false, error: boundary.error };
      return { ok: true, value: { ...common, entityType: 'Field', operation: 'create', payload: payload.data } };
    }
    const payload = fieldPatchSchema.safeParse(mutation.payload);
    if (!payload.success) return { ok: false, error: payload.error.issues.map((issue) => issue.message).join('; ') };
    if (payload.data.boundaryGeoJson !== undefined) {
      const boundary = validateFieldBoundary(payload.data.boundaryGeoJson);
      if ('error' in boundary) return { ok: false, error: boundary.error };
    }
    return { ok: true, value: { ...common, entityType: 'Field', operation: 'update', payload: payload.data } };
  }
  if (mutation.operation === 'create') {
    const payload = activityCreatePayloadSchema.safeParse(mutation.payload);
    if (!payload.success) return { ok: false, error: payload.error.issues.map((issue) => issue.message).join('; ') };
    return { ok: true, value: { ...common, entityType: 'FarmActivity', operation: 'create', payload: payload.data } };
  }
  const payload = activityPatchSchema.safeParse(mutation.payload);
  if (!payload.success) return { ok: false, error: payload.error.issues.map((issue) => issue.message).join('; ') };
  return { ok: true, value: { ...common, entityType: 'FarmActivity', operation: 'update', payload: payload.data } };
}

export function sameOfflineMutation(
  existing: Pick<OfflineMutationInput, 'entityType' | 'entityId' | 'baseVersion' | 'operation' | 'payload'>,
  incoming: OfflineMutationInput,
): boolean {
  return existing.entityType === incoming.entityType && existing.entityId === incoming.entityId &&
    existing.baseVersion === incoming.baseVersion && existing.operation === incoming.operation &&
    stableJson(existing.payload) === stableJson(incoming.payload);
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${stableJson(item)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}
