import type { DataProviderAdapter, DatasetCatalogEntry } from "./contract";
import { powerAdapter } from "./power-adapter";

/**
 * Provider registry + dataset catalog (WS2). Adapters register by providerId;
 * the catalog is derived from each adapter's declared capabilities so it can
 * never drift from the adapter implementation. Live availability probing
 * stays in source-health.ts and is merged at the route layer.
 */

const providers = new Map<string, DataProviderAdapter<unknown, unknown>>();

export function registerProvider<TRequest, TRecord>(
  adapter: DataProviderAdapter<TRequest, TRecord>,
): void {
  if (!adapter.providerId) throw new Error("providerId is required");
  if (providers.has(adapter.providerId)) {
    throw new Error("provider already registered: " + adapter.providerId);
  }
  providers.set(adapter.providerId, adapter as DataProviderAdapter<unknown, unknown>);
}

export function getProvider(providerId: string): DataProviderAdapter<unknown, unknown> | null {
  return providers.get(providerId) ?? null;
}

export function listProviderIds(): string[] {
  return [...providers.keys()].sort();
}

export function resetProvidersForTests(): void {
  providers.clear();
}

export async function listDatasetCatalog(): Promise<DatasetCatalogEntry[]> {
  const entries: DatasetCatalogEntry[] = [];
  for (const adapter of providers.values()) {
    const caps = await adapter.getCapabilities();
    entries.push({
      datasetId: caps.providerId,
      provider: adapter.getAttribution().provider,
      product: caps.product,
      description: caps.description,
      license: caps.license,
      attribution: caps.attribution,
      spatialCoverage: caps.spatialCoverage,
      temporalCoverage: caps.temporalCoverage,
      spatialResolution: caps.spatialResolution ?? null,
      temporalResolution: caps.temporalResolution ?? null,
      units: caps.units ?? null,
      updateCadence: caps.updateCadence,
      accessMethod: caps.accessMethod,
      authentication: caps.authentication,
      limitations: caps.limitations,
    });
  }
  entries.sort((a, b) => a.datasetId.localeCompare(b.datasetId));
  return entries;
}

registerProvider(powerAdapter);
