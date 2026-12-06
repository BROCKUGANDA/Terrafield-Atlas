/**
 * Canonical data-source health states (directive Part 6.7) with display
 * metadata. Status is never communicated by color alone: every state has a
 * text label and a plain-language description. Legacy probe vocabulary from
 * source-health.ts (live/degraded/unreachable/checking) maps onto these
 * states without changing any existing API payload.
 */

export type SourceStatusState =
  | "AVAILABLE"
  | "DEGRADED"
  | "STALE"
  | "UNREACHABLE"
  | "AUTHENTICATION_REQUIRED"
  | "RATE_LIMITED"
  | "CREDENTIALS_NOT_CONFIGURED"
  | "COVERAGE_GAP"
  | "DISABLED";

export type SourceStatusTone = "success" | "warning" | "critical" | "info" | "neutral";

export interface SourceStatusMeta {
  state: SourceStatusState;
  label: string;
  description: string;
  tone: SourceStatusTone;
}

export const SOURCE_STATUS_META: SourceStatusMeta[] = [
  { state: "AVAILABLE", label: "Available", tone: "success", description: "Source responded and data is current within its normal cadence." },
  { state: "DEGRADED", label: "Degraded", tone: "warning", description: "Source responded with errors or partial failures; data may be incomplete." },
  { state: "STALE", label: "Stale", tone: "warning", description: "Last successful retrieval is older than the expected update cadence." },
  { state: "UNREACHABLE", label: "Unreachable", tone: "critical", description: "Source could not be reached (network or host failure)." },
  { state: "AUTHENTICATION_REQUIRED", label: "Authentication required", tone: "critical", description: "Source rejected the configured credentials or requires sign-in." },
  { state: "RATE_LIMITED", label: "Rate limited", tone: "warning", description: "Provider throttled requests; retries back off instead of hammering the source." },
  { state: "CREDENTIALS_NOT_CONFIGURED", label: "Not configured", tone: "critical", description: "No credentials are configured for this source in this deployment." },
  { state: "COVERAGE_GAP", label: "Coverage gap", tone: "info", description: "Source is reachable but has no observation for the requested place or date. This is not an outage." },
  { state: "DISABLED", label: "Disabled", tone: "neutral", description: "Source is administratively disabled in this deployment." },
];

export function sourceStatusMeta(state: SourceStatusState): SourceStatusMeta {
  const meta = SOURCE_STATUS_META.find((m) => m.state === state);
  if (!meta) throw new Error("unknown source status state: " + state);
  return meta;
}

export function isSourceStatusState(value: string): value is SourceStatusState {
  return SOURCE_STATUS_META.some((m) => m.state === value);
}

/**
 * Map the legacy probe vocabulary (source-health.ts SourceLiveState) onto
 * canonical states. "checking" (probe in flight, outcome unknown) maps to
 * DEGRADED: availability has not been established yet.
 */
export function legacySourceSignMeta(legacyState: string): { label: string; description: string } {
  // Probe-in-flight is not yet a health verdict; preserve the explicit
  // checking label instead of implying degraded availability.
  if (legacyState === "checking") {
    return { label: "CHECKING", description: "Probe in flight; availability has not been established yet." };
  }
  const meta = sourceStatusMeta(mapLegacyLiveState(legacyState));
  return { label: meta.label.toUpperCase(), description: meta.description };
}

export function mapLegacyLiveState(legacy: string): SourceStatusState {
  switch (legacy) {
    case "live":
      return "AVAILABLE";
    case "unreachable":
      return "UNREACHABLE";
    case "degraded":
    case "checking":
      return "DEGRADED";
    default:
      return "DEGRADED";
  }
}

export interface SourceProbeOutcome {
  legacyState: string;
  httpStatus?: number | null;
  credentialsConfigured?: boolean;
}

/**
 * Classify a probe outcome into a canonical state. Credential absence and
 * auth/rate-limit HTTP statuses take precedence over the legacy live state,
 * so "reachable host, rejected credentials" never reads as AVAILABLE.
 */
export function canonicalSourceState(outcome: SourceProbeOutcome): SourceStatusState {
  if (outcome.credentialsConfigured === false) return "CREDENTIALS_NOT_CONFIGURED";
  if (outcome.httpStatus === 401 || outcome.httpStatus === 403) return "AUTHENTICATION_REQUIRED";
  if (outcome.httpStatus === 429) return "RATE_LIMITED";
  return mapLegacyLiveState(outcome.legacyState);
}
