import { PowerValidationError, fetchPowerDaily, validatePowerRequest } from "@/lib/adapters/power";
import type { PowerRequestInput } from "@/lib/adapters/power";
import type { PowerFetchResult } from "@/lib/types";
import type {
  DataProviderAdapter,
  NormalizationResult,
  ProviderAttribution,
  ProviderCapabilities,
  ProviderLimitation,
  ProviderRequestContext,
  ValidationResult,
} from "./contract";

/**
 * NASA POWER Daily adapter behind the WS2 provider contract. Delegates all
 * transport, caching, single-flight and validation to adapters/power.ts; this
 * module only adds capabilities/attribution/normalization conformance.
 * Fill values have already become null by the time normalize() sees them and
 * stay null here (missing observations are records with value null).
 */

export interface PowerDailyRecord {
  date: string;
  variable: string;
  value: number | null;
  unit: string;
}

const ATTRIBUTION: ProviderAttribution = {
  provider: "NASA POWER",
  product: "POWER Daily Point (MERRA-2)",
  license: "NASA open data",
  citation: "NASA POWER, NASA LaRC",
};

const LIMITATIONS: ProviderLimitation[] = [
  { summary: "Grid-cell reanalysis, not farm microclimate", detail: "0.5 x 0.625 degree MERRA-2 grid; treat as regional estimate." },
  { summary: "Local solar time (LST), not UTC", detail: "Daily values follow the grid cell local solar time standard." },
  { summary: "Availability lag", detail: "Data lag about 3 days; this adapter enforces a conservative 5-day buffer at validation." },
  { summary: "Fill values are missing observations", detail: "Provider fill values (-999) become null and are counted missing upstream, never zero-filled." },
];

function capabilities(): ProviderCapabilities {
  return {
    providerId: "nasa-power",
    product: ATTRIBUTION.product,
    description: "Daily meteorological observations and derived climatology for a point, from NASA POWER (MERRA-2).",
    license: ATTRIBUTION.license,
    attribution: ATTRIBUTION.citation,
    spatialCoverage: "Global (point requests)",
    temporalCoverage: "1981-01-02 to about 3 days before present",
    spatialResolution: "0.5 x 0.625 degrees",
    temporalResolution: "Daily (local solar time)",
    units: "Per-variable SI units from POWER_PARAMETER metadata",
    updateCadence: "Daily, lag about 3 days (5-day client buffer)",
    accessMethod: "HTTPS API (power.larc.nasa.gov temporal daily point)",
    authentication: "none",
    limitations: LIMITATIONS,
  };
}

function normalizePowerResult(response: unknown): NormalizationResult<PowerDailyRecord> {
  const candidate = response as PowerFetchResult | null;
  if (!candidate || typeof candidate !== "object" || !Array.isArray(candidate.series)) {
    throw new TypeError("POWER normalize: response is not a PowerFetchResult (missing series array)");
  }
  const records: PowerDailyRecord[] = [];
  let missing = 0;
  for (const series of candidate.series) {
    if (!series || typeof series.variable !== "string" || !Array.isArray(series.points)) {
      throw new TypeError("POWER normalize: malformed series entry (variable/points)");
    }
    for (const point of series.points) {
      if (!point || typeof point.date !== "string" || (point.value !== null && typeof point.value !== "number")) {
        throw new TypeError("POWER normalize: malformed observation point (date/value)");
      }
      if (point.value === null) missing += 1;
      records.push({ date: point.date, variable: series.variable, value: point.value, unit: series.unit });
    }
  }
  const warnings = missing > 0 ? [missing + " missing (fill-value) observations preserved as null"] : [];
  return { records, dropped: 0, warnings };
}

export const powerAdapter: DataProviderAdapter<PowerRequestInput, PowerDailyRecord> = {
  providerId: "nasa-power",
  getCapabilities() {
    return capabilities();
  },
  validateRequest(request: PowerRequestInput): ValidationResult {
    try {
      validatePowerRequest(request);
      return { valid: true, errors: [] };
    } catch (err) {
      if (err instanceof PowerValidationError) return { valid: false, errors: [err.message] };
      throw err;
    }
  },
  async fetch(request: PowerRequestInput, context: ProviderRequestContext) {
    validatePowerRequest(request);
    const result = await fetchPowerDaily({
      ...request,
      correlationId: request.correlationId ?? context.correlationId,
      signal: request.signal ?? context.signal,
    });
    const normalized = normalizePowerResult(result);
    return {
      records: normalized.records,
      retrievedAt: result.meta.retrievedAt,
      source: ATTRIBUTION,
      metadata: {
        apiVersion: result.meta.apiVersion,
        sources: result.meta.sources,
        timeStandard: result.meta.timeStandard,
      },
    };
  },
  normalize(response: unknown) {
    return normalizePowerResult(response);
  },
  getAttribution() {
    return ATTRIBUTION;
  },
  getLimitations() {
    return LIMITATIONS;
  },
};
