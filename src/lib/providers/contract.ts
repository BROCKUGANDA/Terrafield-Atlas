/**
 * Provider adapter contract (directive Part 6.3, Workstream 2).
 *
 * Every external data source should be reachable through this shape so
 * ingestion, provenance, health and catalog code stay provider-independent.
 * Adapters must never convert an upstream error into an apparently successful
 * observation, and must preserve missing values as missing.
 */

export interface ProviderAttribution {
  provider: string;
  product: string;
  license: string;
  citation: string;
}

export interface ProviderLimitation {
  summary: string;
  detail?: string;
}

export type ProviderAuthentication = "none" | "api-key" | "oauth2" | "other";

export interface ProviderCapabilities {
  providerId: string;
  product: string;
  description: string;
  license: string;
  attribution: string;
  spatialCoverage: string;
  temporalCoverage: string;
  spatialResolution?: string;
  temporalResolution?: string;
  units?: string;
  updateCadence: string;
  accessMethod: string;
  authentication: ProviderAuthentication;
  limitations: ProviderLimitation[];
}

export interface ProviderRequestContext {
  correlationId?: string;
  signal?: AbortSignal;
  organizationId?: string | null;
  userId?: string | null;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export interface ProviderFetchResult<TRecord> {
  records: TRecord[];
  retrievedAt: string;
  source: ProviderAttribution;
  metadata?: Readonly<Record<string, string>>;
}

export interface NormalizationResult<TRecord> {
  records: TRecord[];
  dropped: number;
  warnings: string[];
}

export interface DataProviderAdapter<TRequest, TRecord> {
  providerId: string;
  getCapabilities(): Promise<ProviderCapabilities> | ProviderCapabilities;
  validateRequest(
    request: TRequest,
  ): Promise<ValidationResult> | ValidationResult;
  fetch(
    request: TRequest,
    context: ProviderRequestContext,
  ): Promise<ProviderFetchResult<TRecord>>;
  normalize(
    response: unknown,
  ): Promise<NormalizationResult<TRecord>> | NormalizationResult<TRecord>;
  getAttribution(): ProviderAttribution;
  getLimitations(): ProviderLimitation[];
}

export interface DatasetCatalogEntry {
  datasetId: string;
  provider: string;
  product: string;
  description: string;
  license: string;
  attribution: string;
  spatialCoverage: string;
  temporalCoverage: string;
  spatialResolution: string | null;
  temporalResolution: string | null;
  units: string | null;
  updateCadence: string;
  accessMethod: string;
  authentication: ProviderAuthentication;
  limitations: ProviderLimitation[];
}
