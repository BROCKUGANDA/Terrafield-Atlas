'use client';

import { ApiRequestError, request } from '@/lib/api-client';
import type { FarmActivityPayload, OfflineMutationInput, OfflineMutationView, OfflineQueueRecord } from './contracts';
import {
  enqueueMutation, listMutations, removeMutation, setMutationStatus,
  updateMutation, writeLastSync,
} from './queue';

interface EnqueueResponse { mutation: OfflineMutationView; queued: boolean; replayed?: boolean }
interface ReplayResponse { mutation: OfflineMutationView; entity: unknown; replayed: boolean; status: 'synced' }
interface QueueResponse { mutations: OfflineMutationView[]; lastSync: string | null }

const activeSyncs = new Map<string, Promise<number>>();

export function registerOfflineServiceWorker(): void {
  if (!('serviceWorker' in navigator) || window.isSecureContext === false) return;
  void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
}

export async function createFarmActivity(input: FarmActivityPayload & { clientMutationId: string }, scopeKey: string): Promise<{ activity: unknown; queued: boolean }> {
  const entityId = crypto.randomUUID();
  const { clientMutationId, ...payload } = input;
  if (!navigator.onLine) {
    await enqueueMutation({
      entityType: 'FarmActivity', entityId, clientMutationId,
      baseVersion: 0, operation: 'create', payload,
    }, scopeKey);
    return { activity: null, queued: true };
  }
  try {
    const response = await request<{ activity: unknown; replayed: boolean }>('/api/v1/activities', {
      method: 'POST',
      headers: { 'idempotency-key': input.clientMutationId },
      body: JSON.stringify(input),
    });
    return { activity: response.activity, queued: false };
  } catch (error) {
    if (!(error instanceof ApiRequestError) || (error.status !== 0 && error.status < 500)) throw error;
    await enqueueMutation({
      entityType: 'FarmActivity', entityId, clientMutationId,
      baseVersion: 0, operation: 'create', payload,
    }, scopeKey);
    return { activity: null, queued: true };
  }
}


function mutationInput(record: OfflineQueueRecord): OfflineMutationInput {
  // Projecting a validated discriminated queue record preserves its entity/operation/payload relationship.
  const input = {
    entityType: record.entityType,
    entityId: record.entityId,
    clientMutationId: record.clientMutationId,
    baseVersion: record.baseVersion,
    operation: record.operation,
    payload: record.payload,
  } as OfflineMutationInput;
  return input;
}

function currentVersionFromError(error: ApiRequestError): number | null {
  const details = error.details;
  if (!details || typeof details !== 'object' || !('currentVersion' in details)) return null;
  return typeof details.currentVersion === 'number' ? details.currentVersion : null;
}

async function syncOne(record: OfflineQueueRecord): Promise<boolean> {
  try {
    const enqueued = await request<EnqueueResponse>('/api/v1/sync/enqueue', {
      method: 'POST',
      headers: { 'idempotency-key': record.clientMutationId },
      body: JSON.stringify(mutationInput(record)),
    });
    await updateMutation(record.clientMutationId, { serverId: enqueued.mutation.id, entityId: enqueued.mutation.entityId });
    const replayed = await request<ReplayResponse>('/api/v1/sync/replay', {
      method: 'POST',
      headers: { 'idempotency-key': record.clientMutationId },
      body: JSON.stringify({ clientMutationId: record.clientMutationId }),
    });
    await updateMutation(record.clientMutationId, {
      serverId: replayed.mutation.id,
      entityId: replayed.mutation.entityId,
      status: 'synced',
      error: null,
      currentVersion: null,
    });
    await writeLastSync(new Date().toISOString(), record.scopeKey);
    return true;
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 409 && error.code === 'VERSION_CONFLICT') {
      await setMutationStatus(record.clientMutationId, 'conflict', error.message, currentVersionFromError(error));
      return false;
    }
    const message = error instanceof Error ? error.message : 'offline synchronization failed';
    await setMutationStatus(record.clientMutationId, 'failed', message);
    return false;
  }
}

export function syncPending(scopeKey: string): Promise<number> {
  const active = activeSyncs.get(scopeKey);
  if (active) return active;
  const running = (async () => {
    const records = await listMutations(scopeKey);
    let synced = 0;
    for (const record of records.filter((item) => item.status === 'pending' || item.status === 'failed').sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
      if (await syncOne(record)) synced++;
    }
    return synced;
  })();
  activeSyncs.set(scopeKey, running);
  void running.finally(() => activeSyncs.delete(scopeKey)).catch(() => undefined);
  return running;
}

export async function retryMutation(scopeKey: string, clientMutationId: string): Promise<void> {
  await updateMutation(clientMutationId, { status: 'pending', error: null, currentVersion: null });
  await syncPending(scopeKey);
}

export async function resolveConflict(scopeKey: string, record: OfflineQueueRecord, latestVersion: number): Promise<void> {
  if (!record.serverId) throw new Error('this conflict has not reached the server queue yet');
  await request<{ mutation: OfflineMutationView }>(`/api/v1/sync/mutations/${encodeURIComponent(record.serverId)}`, {
    method: 'PATCH',
    headers: { 'idempotency-key': record.clientMutationId },
    body: JSON.stringify({ baseVersion: latestVersion }),
  });
  const local = (await listMutations(scopeKey)).find((item) => item.clientMutationId === record.clientMutationId);
  if (local) await updateMutation(record.clientMutationId, { baseVersion: latestVersion, status: 'pending', error: null, currentVersion: null });
  else await enqueueMutation(mutationInput({ ...record, baseVersion: latestVersion }), scopeKey);
  await syncPending(scopeKey);
}

export async function discardMutation(record: OfflineQueueRecord): Promise<void> {
  if (record.serverId) {
    await request<{ discarded: { id: string } }>(`/api/v1/sync/mutations/${encodeURIComponent(record.serverId)}`, {
      method: 'DELETE',
      headers: { 'idempotency-key': record.clientMutationId },
    });
  }
  await removeMutation(record.clientMutationId);
}

export async function fetchRemoteQueue(): Promise<QueueResponse> {
  return request<QueueResponse>('/api/v1/sync/mutations');
}

