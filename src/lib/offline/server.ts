import { Prisma, type FarmActivity, type Field, type OfflineMutation } from '@prisma/client';
import { db } from '@/lib/db';
import { AccountAccessError } from '@/lib/access-error';
import { writeMutationEffects } from '@/lib/api/helpers';
import { canWriteResource, type TenantContext } from '@/lib/tenancy';
import {
  activityCreateData, activityMatchesInput, activityUpdateData,
  fieldCreateData, fieldUpdateData, parseOfflineMutationInput, assertFarmWritable,
} from './domain';
import type { OfflineMutationView, OfflineStatus } from './contracts';

export type ReplayResult =
  | { status: 'synced'; mutation: OfflineMutationView; entity: Field | FarmActivity | null; replayed: boolean }
  | { status: 'conflict'; mutation: OfflineMutationView; currentVersion: number | null }
  | { status: 'failed'; mutation: OfflineMutationView; httpStatus: number; code: string; message: string };

export function serializeOfflineMutation(row: OfflineMutation): OfflineMutationView {
  const status: OfflineStatus = row.status === 'synced' || row.status === 'conflict' || row.status === 'failed' ? row.status : 'pending';
  const parsed = parseOfflineMutationInput({
    entityType: row.entityType,
    entityId: row.entityId,
    clientMutationId: row.clientMutationId,
    baseVersion: row.baseVersion,
    operation: row.operation,
    payload: JSON.parse(row.payloadJson),
  });
  if (!parsed.ok) throw new Error('stored offline mutation failed validation');
  return {
    ...parsed.value,
    id: row.id,
    userId: row.userId,
    organizationId: row.organizationId,
    status,
    error: row.error,
    syncedAt: row.syncedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    version: row.version,
  };
}

function ownsMutation(mutation: OfflineMutation, context: TenantContext): boolean {
  return mutation.userId === context.userId && mutation.organizationId === context.organizationId;
}

async function currentVersion(mutation: OfflineMutation, context: TenantContext): Promise<number | null> {
  if (!ownsMutation(mutation, context)) return null;
  if (mutation.entityType === 'Field') return (await db.field.findUnique({ where: { id: mutation.entityId }, select: { version: true } }))?.version ?? null;
  return (await db.farmActivity.findUnique({ where: { id: mutation.entityId }, select: { version: true } }))?.version ?? null;
}

async function markFailed(mutation: OfflineMutation, httpStatus: number, code: string, message: string): Promise<ReplayResult> {
  const updated = await db.offlineMutation.update({
    where: { id: mutation.id },
    data: { status: 'failed', error: message, version: { increment: 1 } },
  });
  return { status: 'failed', mutation: serializeOfflineMutation(updated), httpStatus, code, message };
}

async function markFailedInTransaction(tx: Prisma.TransactionClient, mutation: OfflineMutation, httpStatus: number, code: string, message: string): Promise<ReplayResult> {
  const updated = await tx.offlineMutation.update({
    where: { id: mutation.id },
    data: { status: 'failed', error: message, version: { increment: 1 } },
  });
  return { status: 'failed', mutation: serializeOfflineMutation(updated), httpStatus, code, message };
}

/** Replay one durable mutation. Entity writes and queue status commit atomically. */
export async function replayOfflineMutation(clientMutationId: string, context: TenantContext): Promise<ReplayResult> {
  if (!context.userId) throw new AccountAccessError(401, 'AUTH_REQUIRED', 'sign in to sync offline changes');
  const userId = context.userId;
  const mutation = await db.offlineMutation.findUnique({ where: { clientMutationId } });
  if (!mutation || !ownsMutation(mutation, context)) throw new AccountAccessError(404, 'NOT_FOUND', 'offline mutation not found');
  if (mutation.status === 'synced') return { status: 'synced', mutation: serializeOfflineMutation(mutation), entity: null, replayed: true };
  if (mutation.status === 'conflict') {
    return { status: 'conflict', mutation: serializeOfflineMutation(mutation), currentVersion: await currentVersion(mutation, context) };
  }

  const parsed = parseOfflineMutationInput({
    entityType: mutation.entityType,
    entityId: mutation.entityId,
    clientMutationId: mutation.clientMutationId,
    baseVersion: mutation.baseVersion,
    operation: mutation.operation,
    payload: JSON.parse(mutation.payloadJson),
  });
  if (!parsed.ok) return markFailed(mutation, 400, 'INVALID_OFFLINE_PAYLOAD', parsed.error);
  const input = parsed.value;
  if (input.operation === 'create' && 'farmId' in input.payload) {
    try { await assertFarmWritable(input.payload.farmId, context); }
    catch (error) {
      if (error instanceof AccountAccessError) return markFailed(mutation, error.status, error.code, error.message);
      throw error;
    }
  } else {
    const existing = input.entityType === 'Field'
      ? await db.field.findUnique({ where: { id: input.entityId } })
      : await db.farmActivity.findUnique({ where: { id: input.entityId } });
    if (!existing) return markFailed(mutation, 404, 'NOT_FOUND', 'the offline target no longer exists');
    if (!canWriteResource(context, existing)) return markFailed(mutation, 403, 'READ_ONLY_DEMO', 'the offline target is read-only for this account');
  }

  try {
    return await db.$transaction(async (tx): Promise<ReplayResult> => {
      const live = await tx.offlineMutation.findUnique({ where: { id: mutation.id } });
      if (!live || !ownsMutation(live, context)) throw new AccountAccessError(404, 'NOT_FOUND', 'offline mutation not found');
      if (live.status === 'synced') return { status: 'synced', mutation: serializeOfflineMutation(live), entity: null, replayed: true };
      if (live.status === 'conflict') return { status: 'conflict', mutation: serializeOfflineMutation(live), currentVersion: await currentVersion(live, context) };

      if (input.entityType === 'Field') {
        if (input.operation === 'create' && 'farmId' in input.payload) {
          const farm = await tx.farm.findUnique({ where: { id: input.payload.farmId }, select: { ownerId: true, organizationId: true } });
          if (!farm || !canWriteResource(context, farm)) return markFailedInTransaction(tx, live, 404, 'NOT_FOUND', 'farm is no longer writable');
          const field = await tx.field.create({ data: fieldCreateData(input.payload, userId, context.organizationId, input.entityId) });
          const updated = await tx.offlineMutation.update({
            where: { id: live.id },
            data: { status: 'synced', error: null, syncedAt: new Date(), version: { increment: 1 } },
          });
          await writeMutationEffects(tx, {
            actor: `account:${context.userId}`,
            action: 'field.create',
            targetId: field.id,
            detail: `offline replay · ${field.areaHa?.toFixed(2) ?? '0'} ha`,
            organizationId: context.organizationId,
            aggregateType: 'Field',
            aggregateId: field.id,
            eventType: 'field.created',
            payload: { fieldId: field.id, farmId: field.farmId, clientMutationId: live.clientMutationId },
          });
          return { status: 'synced', mutation: serializeOfflineMutation(updated), entity: field, replayed: false };
        }

        const existing = await tx.field.findUnique({ where: { id: input.entityId } });
        if (!existing || !canWriteResource(context, existing)) return markFailedInTransaction(tx, live, 404, 'NOT_FOUND', 'field is no longer writable');
        if (existing.version !== input.baseVersion) {
          const updated = await tx.offlineMutation.update({
            where: { id: live.id },
            data: { status: 'conflict', error: `field is at version ${existing.version}; refetch and resolve before retrying`, version: { increment: 1 } },
          });
          return { status: 'conflict', mutation: serializeOfflineMutation(updated), currentVersion: existing.version };
        }
        const field = await tx.field.update({
          where: { id: input.entityId, version: input.baseVersion },
          data: { ...fieldUpdateData(input.payload), version: { increment: 1 } },
        });
        const updated = await tx.offlineMutation.update({
          where: { id: live.id },
          data: { status: 'synced', error: null, syncedAt: new Date(), version: { increment: 1 } },
        });
        await writeMutationEffects(tx, {
          actor: `account:${context.userId}`,
          action: 'field.update',
          targetId: field.id,
          detail: `offline replay · version ${input.baseVersion} → ${field.version}`,
          organizationId: context.organizationId,
          aggregateType: 'Field',
          aggregateId: field.id,
          eventType: 'field.updated',
          payload: { fieldId: field.id, farmId: field.farmId, baseVersion: input.baseVersion, version: field.version },
        });
        return { status: 'synced', mutation: serializeOfflineMutation(updated), entity: field, replayed: false };
      }

      if (input.operation === 'create' && 'farmId' in input.payload) {
        const farm = await tx.farm.findUnique({ where: { id: input.payload.farmId }, select: { ownerId: true, organizationId: true } });
        if (!farm || !canWriteResource(context, farm)) return markFailedInTransaction(tx, live, 404, 'NOT_FOUND', 'farm is no longer writable');
        const existing = await tx.farmActivity.findUnique({ where: { clientMutationId: input.clientMutationId } });
        if (existing) {
          if (existing.ownerId !== context.userId || existing.organizationId !== context.organizationId || !activityMatchesInput(existing, { ...input.payload, clientMutationId: input.clientMutationId })) {
            return markFailedInTransaction(tx, live, 409, 'CLIENT_MUTATION_CONFLICT', 'clientMutationId belongs to a different activity');
          }
          const updated = await tx.offlineMutation.update({
            where: { id: live.id },
            data: { entityId: existing.id, status: 'synced', error: null, syncedAt: new Date(), version: { increment: 1 } },
          });
          return { status: 'synced', mutation: serializeOfflineMutation(updated), entity: existing, replayed: true };
        }
        const activity = await tx.farmActivity.create({
          data: activityCreateData({ ...input.payload, clientMutationId: input.clientMutationId }, userId, context.organizationId, input.entityId),
        });
        const updated = await tx.offlineMutation.update({
          where: { id: live.id },
          data: { status: 'synced', error: null, syncedAt: new Date(), version: { increment: 1 } },
        });
        await writeMutationEffects(tx, {
          actor: `account:${context.userId}`,
          action: 'farm_activity.create',
          targetId: activity.id,
          detail: `offline replay · ${activity.type}`,
          organizationId: context.organizationId,
          aggregateType: 'FarmActivity',
          aggregateId: activity.id,
          eventType: 'farm_activity.created',
          payload: { activityId: activity.id, farmId: activity.farmId, clientMutationId: live.clientMutationId },
        });
        return { status: 'synced', mutation: serializeOfflineMutation(updated), entity: activity, replayed: false };
      }

      const existing = await tx.farmActivity.findUnique({ where: { id: input.entityId } });
      if (!existing || !canWriteResource(context, existing)) return markFailedInTransaction(tx, live, 404, 'NOT_FOUND', 'activity is no longer writable');
      if (existing.version !== input.baseVersion) {
        const updated = await tx.offlineMutation.update({
          where: { id: live.id },
          data: { status: 'conflict', error: `activity is at version ${existing.version}; refetch and resolve before retrying`, version: { increment: 1 } },
        });
        return { status: 'conflict', mutation: serializeOfflineMutation(updated), currentVersion: existing.version };
      }
      const activity = await tx.farmActivity.update({
        where: { id: input.entityId, version: input.baseVersion },
        data: { ...activityUpdateData(input.payload), version: { increment: 1 } },
      });
      const updated = await tx.offlineMutation.update({
        where: { id: live.id },
        data: { status: 'synced', error: null, syncedAt: new Date(), version: { increment: 1 } },
      });
      await writeMutationEffects(tx, {
        actor: `account:${context.userId}`,
        action: 'farm_activity.update',
        targetId: activity.id,
        detail: `offline replay · version ${input.baseVersion} → ${activity.version}`,
        organizationId: context.organizationId,
        aggregateType: 'FarmActivity',
        aggregateId: activity.id,
        eventType: 'farm_activity.updated',
        payload: { activityId: activity.id, farmId: activity.farmId, baseVersion: input.baseVersion, version: activity.version },
      });
      return { status: 'synced', mutation: serializeOfflineMutation(updated), entity: activity, replayed: false };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 10_000, timeout: 30_000 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return markFailed(mutation, 409, 'CONFLICT', 'the offline mutation conflicts with an existing record');
    }
    throw error;
  }
}
