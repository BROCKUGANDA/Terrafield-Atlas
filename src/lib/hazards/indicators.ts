import type { HazardSeverity, HazardType } from './contracts';

/**
 * Observation-window climate anomaly indicators over NASA POWER daily series.
 *
 * Scientific honesty contract (enforced by the result shape + limitations):
 * - POWER is MERRA-2 regional reanalysis at ~0.5° x 0.625°, NOT station/farm
 *   microclimate; null fill/out-of-range values stay missing (never imputed).
 * - A window anomaly is NOT an official meteorological, drought, heatwave,
 *   flood or food-security declaration. The INFORMATIONAL..CRITICAL bands are
 *   platform workflow triage hints only; every result requires human review
 *   and field verification before it can become a published assessment/alert.
 * - Drought is never inferred from a single image/window: a valid multi-year
 *   reference baseline and minimum window coverage are required. Flood/river
 *   forecasting (GloFAS) and quantitative vegetation stress (MOD13Q1/SMAP via
 *   Earthdata/AppEEARS) are separate, credential-gated sources and are NOT
 *   produced here.
 *
 * The analytical core is pure (no db/redis/fetch) so it is unit-testable and
 * reusable by a future service that attaches retrieval metadata/evidence and
 * persists a DRAFT hazard assessment. Method version is fixed for provenance.
 */

export const POWER_ANOMALY_METHOD_VERSION = 'power-climate-indicators-v1';
export const POWER_SOURCE = 'NASA POWER';

export const DEFAULT_MIN_COVERAGE = 0.9;
export const DEFAULT_MIN_REFERENCE_YEARS = 3;
/** Generic agronomic daily-max heat-stress threshold; NOT locally validated. */
export const DEFAULT_HOT_DAY_THRESHOLD_C = 35;
/** Daily mean precip (mm/day) below which relative %-of-normal is unstable. */
const NEAR_ZERO_DAILY_PRECIP_MM = 0.1;
const WET_Z = 0.5;
const WET_PCT = 120;

export interface DailyPoint {
  date: string; // YYYY-MM-DD
  value: number | null;
}

export interface PowerSeriesLike {
  variable: string;
  unit?: string;
  points: DailyPoint[];
}

export type IndicatorStatus =
  | 'ok'
  | 'invalid_window'
  | 'insufficient_coverage'
  | 'insufficient_baseline'
  | 'unsupported_variable';

export interface WindowCoverage {
  expectedDays: number;
  validDays: number;
  coverage: number;
}

export interface ClimateIndicatorResult {
  indicator: 'rainfall_window_anomaly' | 'heat_stress_window';
  hazardType: Extract<HazardType, 'drought' | 'heat'>;
  status: IndicatorStatus;
  source: typeof POWER_SOURCE;
  methodVersion: string;
  lat: number;
  lon: number;
  currentFrom: string;
  currentTo: string;
  variables: string[];
  current?: Record<string, number>;
  baseline?: {
    referenceYears: number[];
    validWindowCount: number;
    excludedWindowCount: number;
    mean: number;
    std: number | null;
    units: string;
  };
  anomaly?: {
    z: number | null;
    percentOfNormal: number | null;
    deltaC?: number;
  };
  /** Conservative triage hint only; null when data are insufficient. Never auto-publishes. */
  suggestedSeverity?: HazardSeverity | null;
  requiresReview: true;
  limitations: string[];
  missingReason?: string;
}

export interface IndicatorInput {
  series: PowerSeriesLike[];
  lat: number;
  lon: number;
  currentFrom: string; // YYYY-MM-DD, inclusive, non-year-wrapping window
  currentTo: string;
  minCoverage?: number;
  minReferenceYears?: number;
  hotDayThresholdC?: number;
  referenceYears?: number[];
}

const CORE_LIMITATIONS = [
  'NASA POWER MERRA-2 regional reanalysis (~0.5° grid); not a station, farm or field measurement.',
  'Observation-window anomaly only — not an official meteorological, drought, heatwave, flood or food-security declaration.',
  'Workflow triage bands are not universal warning standards; publication requires human reviewer and field verification.',
  'Missing observations are never imputed; low-coverage windows and short baselines are excluded rather than filled.',
];

function r1(n: number): number {
  return Math.round(n * 10) / 10;
}
function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function parseUtcDate(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Inclusive calendar-day count for a YYYY-MM-DD range (from <= to, non-wrapping). */
export function daysInclusive(from: string, to: string): number {
  const a = parseUtcDate(from);
  const b = parseUtcDate(to);
  if (!a || !b || b.getTime() < a.getTime()) return 0;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000) + 1;
}

/** Shift an ISO date's month/day to another year; null when invalid (e.g. Feb 29 in a non-leap year). */
export function shiftIsoYear(iso: string, year: number): string | null {
  if (!parseUtcDate(iso)) return null;
  const shifted = `${year}${iso.slice(4)}`;
  const d = parseUtcDate(shifted);
  if (!d || toIsoDate(d) !== shifted) return null;
  return shifted;
}

export function sliceRange(points: DailyPoint[], from: string, to: string): DailyPoint[] {
  return points.filter((p) => p.date >= from && p.date <= to);
}

export function windowCoverage(points: DailyPoint[], from: string, to: string): WindowCoverage {
  const expectedDays = daysInclusive(from, to);
  const inRange = sliceRange(points, from, to);
  const validDays = inRange.filter((p) => p.value !== null && Number.isFinite(p.value)).length;
  const coverage = expectedDays > 0 ? validDays / expectedDays : 0;
  return { expectedDays, validDays, coverage: r2(coverage) };
}

export function sumValid(points: DailyPoint[]): number {
  let s = 0;
  for (const p of points) if (p.value !== null && Number.isFinite(p.value)) s += p.value;
  return s;
}

export function meanValid(points: DailyPoint[]): number | null {
  const vals = points.filter((p) => p.value !== null && Number.isFinite(p.value)).map((p) => p.value as number);
  if (vals.length === 0) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

export function mean(values: number[]): number {
  if (values.length === 0) return NaN;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/** Sample standard deviation (n-1); null when fewer than 2 finite values. */
export function sampleStd(values: number[]): number | null {
  const x = values.filter(Number.isFinite);
  if (x.length < 2) return null;
  const m = mean(x);
  const variance = x.reduce((acc, v) => acc + (v - m) ** 2, 0) / (x.length - 1);
  return Math.sqrt(variance);
}

export function percentOfNormal(current: number, referenceMean: number): number | null {
  if (!(referenceMean > 0) || !Number.isFinite(current)) return null;
  return (current / referenceMean) * 100;
}

export function standardizedAnomaly(current: number, referenceMean: number, referenceStd: number | null): number | null {
  if (referenceStd === null || !Number.isFinite(referenceStd) || referenceStd <= 1e-9) return null;
  if (!Number.isFinite(current) || !Number.isFinite(referenceMean)) return null;
  return (current - referenceMean) / referenceStd;
}

export function findSeries(series: PowerSeriesLike[], variable: string): PowerSeriesLike | undefined {
  return series.find((s) => s.variable === variable);
}

function monthDay(iso: string): string {
  return iso.slice(5);
}

/** Same calendar (month/day) window in every distinct prior year present in the data. */
export function sameCalendarReferenceWindows(
  currentFrom: string,
  currentTo: string,
  allSeries: PowerSeriesLike[],
): { year: number; from: string; to: string; skipped: boolean }[] {
  const currentYear = Number(currentFrom.slice(0, 4));
  const years = new Set<number>();
  for (const s of allSeries) for (const p of s.points) {
    const y = Number(p.date.slice(0, 4));
    if (Number.isFinite(y) && y < currentYear) years.add(y);
  }
  const out: { year: number; from: string; to: string; skipped: boolean }[] = [];
  for (const year of [...years].sort((a, b) => a - b)) {
    const from = shiftIsoYear(currentFrom, year);
    const to = shiftIsoYear(currentTo, year);
    if (!from || !to) {
      out.push({ year, from: '', to: '', skipped: true }); // e.g. Feb 29 in a non-leap year
      continue;
    }
    out.push({ year, from, to, skipped: false });
  }
  return out;
}

const DRY_Z_BANDS: { maxZ: number; severity: HazardSeverity }[] = [
  { maxZ: -2.3, severity: 'critical' },
  { maxZ: -1.8, severity: 'warning' },
  { maxZ: -1.3, severity: 'advisory' },
  { maxZ: -0.8, severity: 'watch' },
];

const DRY_PCT_BANDS: { maxPct: number; severity: HazardSeverity }[] = [
  { maxPct: 30, severity: 'critical' },
  { maxPct: 45, severity: 'warning' },
  { maxPct: 60, severity: 'advisory' },
  { maxPct: 75, severity: 'watch' },
];

const HEAT_DAY_BANDS: { minDays: number; severity: HazardSeverity }[] = [
  { minDays: 21, severity: 'critical' },
  { minDays: 14, severity: 'warning' },
  { minDays: 7, severity: 'advisory' },
  { minDays: 3, severity: 'watch' },
];

const HEAT_Z_BANDS: { minZ: number; severity: HazardSeverity }[] = [
  { minZ: 2.3, severity: 'critical' },
  { minZ: 1.8, severity: 'warning' },
  { minZ: 1.3, severity: 'advisory' },
  { minZ: 0.8, severity: 'watch' },
];

const SEVERITY_RANK: Record<HazardSeverity, number> = {
  informational: 0,
  watch: 1,
  advisory: 2,
  warning: 3,
  critical: 4,
};

function maxSeverity(a: HazardSeverity | null, b: HazardSeverity | null): HazardSeverity | null {
  if (!a) return b;
  if (!b) return a;
  return SEVERITY_RANK[a] >= SEVERITY_RANK[b] ? a : b;
}

function drynessZSeverity(z: number | null): HazardSeverity | null {
  if (z === null || !Number.isFinite(z)) return null;
  for (const band of DRY_Z_BANDS) if (z <= band.maxZ) return band.severity;
  return 'informational';
}

function drynessPctSeverity(pct: number | null): HazardSeverity | null {
  if (pct === null || !Number.isFinite(pct)) return null;
  for (const band of DRY_PCT_BANDS) if (pct <= band.maxPct) return band.severity;
  return 'informational';
}

function heatDaySeverity(hotDays: number): HazardSeverity {
  for (const band of HEAT_DAY_BANDS) if (hotDays >= band.minDays) return band.severity;
  return 'informational';
}

function heatZSeverity(z: number | null): HazardSeverity | null {
  if (z === null || !Number.isFinite(z)) return null;
  for (const band of HEAT_Z_BANDS) if (z >= band.minZ) return band.severity;
  return 'informational';
}

function baseResult(
  indicator: ClimateIndicatorResult['indicator'],
  hazardType: ClimateIndicatorResult['hazardType'],
  input: IndicatorInput,
  variables: string[],
): ClimateIndicatorResult {
  return {
    indicator,
    hazardType,
    status: 'ok',
    source: POWER_SOURCE,
    methodVersion: POWER_ANOMALY_METHOD_VERSION,
    lat: input.lat,
    lon: input.lon,
    currentFrom: input.currentFrom,
    currentTo: input.currentTo,
    variables,
    requiresReview: true,
    limitations: [...CORE_LIMITATIONS],
  };
}

function invalidWindow(input: IndicatorInput, indicator: ClimateIndicatorResult['indicator'], hazardType: ClimateIndicatorResult['hazardType'], variables: string[], reason: string): ClimateIndicatorResult {
  const r = baseResult(indicator, hazardType, input, variables);
  r.status = 'invalid_window';
  r.suggestedSeverity = null;
  r.missingReason = reason;
  r.limitations = [CORE_LIMITATIONS[1], reason];
  return r;
}

function validateWindow(input: IndicatorInput): string | null {
  const { currentFrom, currentTo } = input;
  if (!parseUtcDate(currentFrom) || !parseUtcDate(currentTo)) return 'currentFrom/currentTo must be valid YYYY-MM-DD dates.';
  if (currentFrom > currentTo) return 'currentFrom must be on or before currentTo.';
  if (monthDay(currentFrom) > monthDay(currentTo)) {
    return 'Year-wrapping windows (from month/day after to month/day) are not supported in v1; use a within-year window.';
  }
  return null;
}

export function evaluateRainfallAnomaly(input: IndicatorInput): ClimateIndicatorResult {
  const variables = ['PRECTOTCORR'];
  const minCoverage = input.minCoverage ?? DEFAULT_MIN_COVERAGE;
  const minRefYears = input.minReferenceYears ?? DEFAULT_MIN_REFERENCE_YEARS;
  const windowError = validateWindow(input);
  if (windowError) return invalidWindow(input, 'rainfall_window_anomaly', 'drought', variables, windowError);

  const result = baseResult('rainfall_window_anomaly', 'drought', input, variables);
  const precip = findSeries(input.series, 'PRECTOTCORR');
  if (!precip) {
    result.status = 'unsupported_variable';
    result.suggestedSeverity = null;
    result.missingReason = 'PRECTOTCORR daily precipitation series is required for the rainfall anomaly indicator.';
    result.limitations = [CORE_LIMITATIONS[1], result.missingReason];
    return result;
  }

  const currentCov = windowCoverage(precip.points, input.currentFrom, input.currentTo);
  if (currentCov.coverage < minCoverage) {
    result.status = 'insufficient_coverage';
    result.suggestedSeverity = null;
    result.missingReason = `Current window coverage ${(currentCov.coverage * 100).toFixed(0)}% (${currentCov.validDays}/${currentCov.expectedDays} valid days) is below the required ${minCoverage * 100}%; incomplete/recent lagged windows are not analyzed.`;
    result.current = { validDays: currentCov.validDays, expectedDays: currentCov.expectedDays, coverage: currentCov.coverage };
    result.limitations = [CORE_LIMITATIONS[3], result.missingReason];
    return result;
  }

  const currentPoints = sliceRange(precip.points, input.currentFrom, input.currentTo);
  const currentSum = sumValid(currentPoints);
  const windowDays = currentCov.expectedDays;

  const refWindows = sameCalendarReferenceWindows(input.currentFrom, input.currentTo, input.series);
  const refSums: { year: number; sum: number }[] = [];
  let excluded = 0;
  for (const w of refWindows) {
    if (w.skipped) { excluded++; continue; }
    const cov = windowCoverage(precip.points, w.from, w.to);
    if (cov.coverage < minCoverage) { excluded++; continue; }
    refSums.push({ year: w.year, sum: sumValid(sliceRange(precip.points, w.from, w.to)) });
  }

  if (refSums.length < minRefYears) {
    result.status = 'insufficient_baseline';
    result.suggestedSeverity = null;
    result.missingReason = `Only ${refSums.length} complete historical reference window(s) available; the dryness anomaly requires at least ${minRefYears} same-calendar years (single-window/single-image inference is not allowed).`;
    result.current = { precipitationMm: r2(currentSum), validDays: currentCov.validDays, expectedDays: windowDays, coverage: currentCov.coverage };
    result.baseline = {
      referenceYears: refSums.map((r) => r.year),
      validWindowCount: refSums.length,
      excludedWindowCount: excluded,
      mean: r2(mean(refSums.map((r) => r.sum)) || 0),
      std: null,
      units: 'mm/window',
    };
    result.limitations = [CORE_LIMITATIONS[3], result.missingReason];
    return result;
  }

  const sums = refSums.map((r) => r.sum);
  const refMean = mean(sums);
  const refStd = sampleStd(sums);
  const refDailyMean = refMean / windowDays;
  const robustPct = refDailyMean >= NEAR_ZERO_DAILY_PRECIP_MM;
  const pct = robustPct ? percentOfNormal(currentSum, refMean) : null;
  const z = standardizedAnomaly(currentSum, refMean, refStd);

  const isWet = (z !== null && z > WET_Z) || (pct !== null && pct > WET_PCT);
  let severity: HazardSeverity | null;
  const notes: string[] = [];
  if (isWet) {
    severity = 'informational';
    notes.push('Wetter-than-normal window: dryness/drought triage is not escalated. Heavy-rainfall/flood is a separate indicator and riverine flood forecasting (GloFAS) is not provided.');
  } else {
    const zBand = drynessZSeverity(z);
    const pctBand = drynessPctSeverity(pct);
    severity = maxSeverity(zBand, pctBand);
    if (z === null && pct === null) {
      severity = null;
      notes.push('Reference variance and baseline rainfall are near zero; standardized anomaly and percent-of-normal are not robust for this window.');
    } else {
      if (z === null) notes.push('Reference year-to-year variance is ~0; standardized z is not robust, so relative percent-of-normal is used.');
      if (!robustPct) notes.push('Near-zero baseline rainfall; percent-of-normal is unstable and was suppressed.');
    }
  }

  result.status = 'ok';
  result.current = { precipitationMm: r2(currentSum), validDays: currentCov.validDays, expectedDays: windowDays, coverage: currentCov.coverage };
  result.baseline = {
    referenceYears: refSums.map((r) => r.year),
    validWindowCount: refSums.length,
    excludedWindowCount: excluded,
    mean: r2(refMean),
    std: refStd === null ? null : r2(refStd),
    units: 'mm/window',
  };
  result.anomaly = { z: z === null ? null : r2(z), percentOfNormal: pct === null ? null : r1(pct) };
  result.suggestedSeverity = severity;
  result.limitations = [...CORE_LIMITATIONS, ...notes];
  return result;
}

export function evaluateHeatStress(input: IndicatorInput): ClimateIndicatorResult {
  const variables = ['T2M_MAX'];
  const minCoverage = input.minCoverage ?? DEFAULT_MIN_COVERAGE;
  const minRefYears = input.minReferenceYears ?? DEFAULT_MIN_REFERENCE_YEARS;
  const threshold = input.hotDayThresholdC ?? DEFAULT_HOT_DAY_THRESHOLD_C;
  const windowError = validateWindow(input);
  if (windowError) return invalidWindow(input, 'heat_stress_window', 'heat', variables, windowError);

  const result = baseResult('heat_stress_window', 'heat', input, variables);
  const tmax = findSeries(input.series, 'T2M_MAX');
  if (!tmax) {
    result.status = 'unsupported_variable';
    result.suggestedSeverity = null;
    result.missingReason = 'T2M_MAX daily maximum temperature is required for heat-stress day counts; mean temperature (T2M) cannot substitute for daily maximum.';
    result.limitations = [CORE_LIMITATIONS[1], result.missingReason];
    return result;
  }

  const currentCov = windowCoverage(tmax.points, input.currentFrom, input.currentTo);
  if (currentCov.coverage < minCoverage) {
    result.status = 'insufficient_coverage';
    result.suggestedSeverity = null;
    result.missingReason = `Current window coverage ${(currentCov.coverage * 100).toFixed(0)}% (${currentCov.validDays}/${currentCov.expectedDays} valid days) is below the required ${minCoverage * 100}%.`;
    result.current = { validDays: currentCov.validDays, expectedDays: currentCov.expectedDays, coverage: currentCov.coverage };
    result.limitations = [CORE_LIMITATIONS[3], result.missingReason];
    return result;
  }

  const currentPoints = sliceRange(tmax.points, input.currentFrom, input.currentTo);
  const currentMean = meanValid(currentPoints);
  const hotDays = currentPoints.filter((p) => p.value !== null && p.value >= threshold).length;
  const windowDays = currentCov.expectedDays;

  const refWindows = sameCalendarReferenceWindows(input.currentFrom, input.currentTo, input.series);
  const refMeans: { year: number; meanTmax: number }[] = [];
  let excluded = 0;
  for (const w of refWindows) {
    if (w.skipped) { excluded++; continue; }
    const cov = windowCoverage(tmax.points, w.from, w.to);
    if (cov.coverage < minCoverage) { excluded++; continue; }
    const m = meanValid(sliceRange(tmax.points, w.from, w.to));
    if (m === null) { excluded++; continue; }
    refMeans.push({ year: w.year, meanTmax: m });
  }

  if (refMeans.length < minRefYears || currentMean === null) {
    result.status = currentMean === null ? 'insufficient_coverage' : 'insufficient_baseline';
    result.suggestedSeverity = null;
    result.missingReason = currentMean === null
      ? 'No valid current-window maximum-temperature observations.'
      : `Only ${refMeans.length} complete historical reference window(s); heat anomaly requires at least ${minRefYears} same-calendar years.`;
    result.current = { meanTmaxC: currentMean === null ? 0 : r2(currentMean), hotDays, thresholdC: threshold, validDays: currentCov.validDays, expectedDays: windowDays, coverage: currentCov.coverage };
    result.limitations = [CORE_LIMITATIONS[3], result.missingReason];
    return result;
  }

  const means = refMeans.map((r) => r.meanTmax);
  const refMean = mean(means);
  const refStd = sampleStd(means);
  const deltaC = currentMean - refMean;
  const z = standardizedAnomaly(currentMean, refMean, refStd);

  const dayBand = heatDaySeverity(hotDays);
  const zBand = heatZSeverity(z);
  const severity = maxSeverity(dayBand, zBand) ?? 'informational';

  result.status = 'ok';
  result.current = { meanTmaxC: r2(currentMean), hotDays, thresholdC: threshold, validDays: currentCov.validDays, expectedDays: windowDays, coverage: currentCov.coverage };
  result.baseline = {
    referenceYears: refMeans.map((r) => r.year),
    validWindowCount: refMeans.length,
    excludedWindowCount: excluded,
    mean: r2(refMean),
    std: refStd === null ? null : r2(refStd),
    units: '°C mean daily max/window',
  };
  result.anomaly = { z: z === null ? null : r2(z), percentOfNormal: null, deltaC: r2(deltaC) };
  result.suggestedSeverity = severity;
  result.limitations = [
    ...CORE_LIMITATIONS,
    `Hot-day threshold ${threshold}°C is a generic agronomic reference, not validated for crop, growth stage, humidity or region; actual heat stress and any medical/veterinary risk require qualified review.`,
    'Not an official heatwave warning; MERRA-2 grid is regional reanalysis, not farm microclimate.',
  ];
  return result;
}

/** Evaluate both indicators independently; one unsupported/insufficient result never blocks the other. */
export function evaluateClimateIndicators(input: IndicatorInput): {
  rainfall: ClimateIndicatorResult;
  heat: ClimateIndicatorResult;
} {
  return {
    rainfall: evaluateRainfallAnomaly(input),
    heat: evaluateHeatStress(input),
  };
}
