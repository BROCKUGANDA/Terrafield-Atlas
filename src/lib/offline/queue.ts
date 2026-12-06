import type { OfflineMutationInput, OfflineQueueRecord, OfflineQueueSummary, OfflineStatus } from './contracts';

const DATABASE_NAME = 'terrafield-offline';
const DATABASE_VERSION = 1;
const MUTATIONS_STORE = 'mutations';
const KEYS_STORE = 'keys';
const META_STORE = 'meta';
const QUEUE_KEY_ID = 'queue-payload-key';
const LAST_SYNC_KEY = 'last-sync';
const QUEUE_EVENT = 'terrafield-offline-queue-change';

type StoredPayload =
  | { encryption: 'aes-gcm'; iv: string; ciphertext: string }
  | { encryption: 'none'; payload: OfflineMutationInput['payload'] };

type StoredMutation = Omit<OfflineQueueRecord, 'payload'> & { payload: StoredPayload };

function openDatabase(): Promise<IDBDatabase> {
  const { promise, resolve, reject } = Promise.withResolvers<IDBDatabase>();
  const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
  request.onupgradeneeded = () => {
    const database = request.result;
    if (!database.objectStoreNames.contains(MUTATIONS_STORE)) database.createObjectStore(MUTATIONS_STORE, { keyPath: 'clientMutationId' });
    if (!database.objectStoreNames.contains(KEYS_STORE)) database.createObjectStore(KEYS_STORE, { keyPath: 'id' });
    if (!database.objectStoreNames.contains(META_STORE)) database.createObjectStore(META_STORE, { keyPath: 'key' });
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error ?? new Error('offline queue database could not be opened'));
  return promise;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  const { promise, resolve, reject } = Promise.withResolvers<T>();
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error ?? new Error('offline queue operation failed'));
  return promise;
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  const { promise, resolve, reject } = Promise.withResolvers<void>();
  transaction.oncomplete = () => resolve();
  transaction.onerror = () => reject(transaction.error ?? new Error('offline queue transaction failed'));
  transaction.onabort = () => reject(transaction.error ?? new Error('offline queue transaction was aborted'));
  return promise;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function getOrCreateKey(): Promise<CryptoKey | null> {
  if (!globalThis.crypto?.subtle) return null;
  const database = await openDatabase();
  try {
    const existing = await requestResult<{ id: string; key: CryptoKey } | undefined>(database.transaction(KEYS_STORE, 'readonly').objectStore(KEYS_STORE).get(QUEUE_KEY_ID));
    if (existing) return existing.key;
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    try {
      const transaction = database.transaction(KEYS_STORE, 'readwrite');
      await requestResult(transaction.objectStore(KEYS_STORE).add({ id: QUEUE_KEY_ID, key }));
      await transactionDone(transaction);
      return key;
    } catch (error) {
      if (!(error instanceof DOMException) || error.name !== 'ConstraintError') throw error;
      const raced = await requestResult<{ id: string; key: CryptoKey } | undefined>(database.transaction(KEYS_STORE, 'readonly').objectStore(KEYS_STORE).get(QUEUE_KEY_ID));
      if (!raced) throw error;
      return raced.key;
    }
  } finally {
    database.close();
  }
}

export async function encryptPayload(payload: OfflineMutationInput['payload'], key: CryptoKey | null): Promise<StoredPayload> {
  if (!key || !globalThis.crypto?.subtle) {
    throw new Error('Secure offline storage is unavailable in this browser; connect online or use a secure context.');
  }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(payload)));
  return { encryption: 'aes-gcm', iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(ciphertext)) };
}

export async function decryptPayload(stored: StoredPayload, key: CryptoKey | null): Promise<OfflineMutationInput['payload']> {
  if (stored.encryption === 'none') return stored.payload;
  if (!key || !globalThis.crypto?.subtle) throw new Error('encrypted offline queue is unavailable in this browser');
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(stored.iv) },
    key,
    fromBase64(stored.ciphertext),
  );
  return JSON.parse(new TextDecoder().decode(plaintext)) as OfflineMutationInput['payload'];
}

/** Count stored rows still in the legacy plaintext ('none') format. */
export function countLegacyPlaintextRows(rows: readonly { payload: { encryption: string } }[]): number {
  return rows.filter((row) => row.payload.encryption === 'none').length;
}

/** Re-encrypt a legacy plaintext queue payload; already-encrypted rows are unchanged. */
export async function migrateLegacyStoredPayload(stored: StoredPayload, key: CryptoKey | null) {
  if (stored.encryption !== 'none') return stored;
  return encryptPayload(stored.payload, key);
}
function announceQueueChange(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(QUEUE_EVENT));
}

export function onQueueChange(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  window.addEventListener(QUEUE_EVENT, listener);
  return () => window.removeEventListener(QUEUE_EVENT, listener);
}

export async function enqueueMutation(input: OfflineMutationInput, scopeKey: string): Promise<OfflineQueueRecord> {
  const database = await openDatabase();
  const key = await getOrCreateKey();
  try {
    const store = database.transaction(MUTATIONS_STORE, 'readwrite').objectStore(MUTATIONS_STORE);
    const existing = await requestResult<StoredMutation | undefined>(store.get(input.clientMutationId));
    if (existing) {
      if (existing.scopeKey !== scopeKey) throw new Error('clientMutationId is already queued in another workspace');
      const payload = await decryptPayload(existing.payload, key);
      if (existing.entityType !== input.entityType || JSON.stringify(payload) !== JSON.stringify(input.payload) || existing.entityId !== input.entityId || existing.baseVersion !== input.baseVersion || existing.operation !== input.operation) {
        throw new Error('clientMutationId was already used for a different offline change');
      }
      return {
        ...input,
        scopeKey,
        status: existing.status,
        error: existing.error,
        currentVersion: existing.currentVersion,
        serverId: existing.serverId,
        createdAt: existing.createdAt,
        updatedAt: existing.updatedAt,
      };
    }
    const now = new Date().toISOString();
    const stored: StoredMutation = {
      ...input,
      payload: await encryptPayload(input.payload, key),
      scopeKey,
      status: 'pending',
      error: null,
      currentVersion: null,
      serverId: null,
      createdAt: now,
      updatedAt: now,
    };
    const transaction = database.transaction(MUTATIONS_STORE, 'readwrite');
    transaction.objectStore(MUTATIONS_STORE).put(stored);
    await transactionDone(transaction);
    announceQueueChange();
    return { ...input, scopeKey, status: 'pending', error: null, currentVersion: null, serverId: null, createdAt: now, updatedAt: now };
  } finally {
    database.close();
  }
}

export async function listMutations(scopeKey: string) {
  const database = await openDatabase();
  const key = await getOrCreateKey();
  try {
    const rows = await requestResult(database.transaction(MUTATIONS_STORE, 'readonly').objectStore(MUTATIONS_STORE).getAll());
    const scopedRows = rows.filter((row) => row.scopeKey === scopeKey);
    const records = await Promise.all(scopedRows.map(async (row) => {
      const payload = await decryptPayload(row.payload, key);
      // IndexedDB rows are written only from validated OfflineMutationInput values; decryption restores that discriminated payload.
      return { ...row, payload } as OfflineQueueRecord;
    }));
    const legacyRows = scopedRows.filter((row) => row.payload.encryption === 'none');
    if (legacyRows.length > 0 && key) {
      const migrated = await Promise.all(legacyRows.map(async (row) => ({ ...row, payload: await migrateLegacyStoredPayload(row.payload, key) })));
      const transaction = database.transaction(MUTATIONS_STORE, 'readwrite');
      const store = transaction.objectStore(MUTATIONS_STORE);
      for (const row of migrated) store.put(row);
      await transactionDone(transaction);
    }
    return records.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } finally {
    database.close();
  }
}

export async function updateMutation(
  clientMutationId: string,
  patch: Partial<Pick<OfflineQueueRecord, 'status' | 'error' | 'currentVersion' | 'serverId' | 'baseVersion' | 'payload' | 'entityId'>>,
): Promise<OfflineQueueRecord> {
  const database = await openDatabase();
  const key = await getOrCreateKey();
  try {
    const store = database.transaction(MUTATIONS_STORE, 'readwrite').objectStore(MUTATIONS_STORE);
    const existing = await requestResult<StoredMutation | undefined>(store.get(clientMutationId));
    if (!existing) throw new Error('offline mutation not found on this device');
    const payload = patch.payload === undefined ? await decryptPayload(existing.payload, key) : patch.payload;
    const stored: StoredMutation = {
      ...existing,
      ...patch,
      payload: await encryptPayload(payload, key),
      updatedAt: new Date().toISOString(),
    };
    const transaction = database.transaction(MUTATIONS_STORE, 'readwrite');
    transaction.objectStore(MUTATIONS_STORE).put(stored);
    await transactionDone(transaction);
    announceQueueChange();
    // The stored metadata and replacement payload originated from the same validated queue record.
    const record = { ...stored, payload } as OfflineQueueRecord;
    return record;
  } finally {
    database.close();
  }
}

export async function removeMutation(clientMutationId: string): Promise<void> {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(MUTATIONS_STORE, 'readwrite');
    transaction.objectStore(MUTATIONS_STORE).delete(clientMutationId);
    await transactionDone(transaction);
    announceQueueChange();
  } finally {
    database.close();
  }
}

export async function readLastSync(scopeKey: string): Promise<string | null> {
  const database = await openDatabase();
  try {
    const key = `${LAST_SYNC_KEY}:${scopeKey}`;
    const row = await requestResult<{ key: string; value: string | null } | undefined>(database.transaction(META_STORE, 'readonly').objectStore(META_STORE).get(key));
    return row?.value ?? null;
  } finally {
    database.close();
  }
}

export async function writeLastSync(value: string, scopeKey: string): Promise<void> {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(META_STORE, 'readwrite');
    transaction.objectStore(META_STORE).put({ key: `${LAST_SYNC_KEY}:${scopeKey}`, value });
    await transactionDone(transaction);
  } finally {
    database.close();
  }
}

export async function readQueueSummary(scopeKey: string): Promise<OfflineQueueSummary> {
  const [records, lastSync] = await Promise.all([listMutations(scopeKey), readLastSync(scopeKey)]);
  const database = await openDatabase();
  try {
    const rows = await requestResult(database.transaction(MUTATIONS_STORE, 'readonly').objectStore(MUTATIONS_STORE).getAll());
    return {
      records,
      encryption: globalThis.crypto?.subtle ? 'available' : 'unavailable',
      // Counted after listMutations, so opportunistic AES-GCM migration is reflected.
      legacyPlaintext: countLegacyPlaintextRows(rows.filter((row) => row.scopeKey === scopeKey)),
      lastSync,
    };
  } finally {
    database.close();
  }
}

export async function setMutationStatus(clientMutationId: string, status: OfflineStatus, error: string | null, currentVersion: number | null = null): Promise<void> {
  await updateMutation(clientMutationId, { status, error, currentVersion });
}
