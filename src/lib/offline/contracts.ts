export const ACTIVITY_TYPES = [
  'planting', 'harvest', 'irrigation', 'fertilizer', 'soil_sampling',
  'pest_disease', 'equipment', 'intervention', 'extension_visit', 'observation',
] as const;

export const OFFLINE_ENTITY_TYPES = ['Field', 'FarmActivity'] as const;
export type OfflineEntityType = (typeof OFFLINE_ENTITY_TYPES)[number];
export type OfflineOperation = 'create' | 'update';
export type OfflineStatus = 'pending' | 'synced' | 'conflict' | 'failed';


export type FarmActivityType = (typeof ACTIVITY_TYPES)[number];

export interface FarmActivityPayload {
  farmId: string;
  type: FarmActivityType;
  occurredAt: string;
  notes: string;
}

export interface FieldBoundaryPayload {
  farmId: string;
  name: string;
  boundaryGeoJson: string | Record<string, unknown>;
  cropKey?: string | null;
  plantedOn?: string | null;
  notes?: string | null;
}

export interface FieldUpdatePayload {
  name?: string;
  boundaryGeoJson?: string | Record<string, unknown>;
  cropKey?: string | null;
  plantedOn?: string | null;
  notes?: string | null;
}

export interface FarmActivityUpdatePayload {
  type?: FarmActivityType;
  occurredAt?: string;
  notes?: string;
}

interface OfflineMutationBase {
  entityId: string;
  clientMutationId: string;
  baseVersion: number;
}

export type OfflineMutationInput = OfflineMutationBase & (
  | { entityType: 'Field'; operation: 'create'; payload: FieldBoundaryPayload }
  | { entityType: 'Field'; operation: 'update'; payload: FieldUpdatePayload }
  | { entityType: 'FarmActivity'; operation: 'create'; payload: FarmActivityPayload }
  | { entityType: 'FarmActivity'; operation: 'update'; payload: FarmActivityUpdatePayload }
);

export type OfflineMutationView = OfflineMutationInput & {
  id: string;
  userId: string;
  organizationId: string | null;
  status: OfflineStatus;
  error: string | null;
  syncedAt: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
};

export type OfflineQueueRecord = OfflineMutationInput & {
  scopeKey: string;
  status: OfflineStatus;
  error: string | null;
  currentVersion: number | null;
  serverId: string | null;
  createdAt: string;
  updatedAt: string;
};

export interface OfflineQueueSummary {
  records: OfflineQueueRecord[];
  encryption: 'available' | 'unavailable';
  legacyPlaintext: number;
  lastSync: string | null;
}
