/**
 * Environmental trend detection service ("Earth System Trend Detective" work-alike).
 *
 * Pipeline per variable (each step is reported in the output):
 *  1. temporal coverage from available observations
 *  2. daily → monthly aggregation (sum for precipitation, mean otherwise)
 *  3. missing-observation accounting (never imputed)
 *  4. complete-year policy: only full calendar years inside the requested
 *     period with all 12 usable months enter trend inference
 *  5. seasonal Mann-Kendall across calendar months (Hirsch-Slack), with
 *     elapsed-year Theil-Sen slopes and Sen-rank confidence intervals
 *  6. rank-based serial-correlation diagnostic using exact one-year pairs;
 *     no inexact seasonal Hamed-Rao correction is applied
 *  7. baseline climatology + monthly z-score anomalies
 *  8. minimum-sample rule: ≥ 8 complete years and ≥ 8 observations per
 *     calendar month before any significance claim
 *  9. Benjamini-Hochberg FDR across tested variables via applyTrendFdr
 * 10. plain-language explanation with units, method, and caveats
 *
 * HONESTY RULES:
 * - "two selected dates differ" is never reported as a trend
 * - correlation/causation: the explanation text never claims agricultural
 *   causation, only observed environmental change
 * - MERRA-2 grid-cell provenance and LST time standard always surfaced
 */

import {
  benjaminiHochberg,
  seasonalMannKendall,
  theilSenSlope,
  mannKendall,
} from '@/lib/stats/core';
import type { ObservationPoint, TrendResult, VariableKey } from '@/lib/types';

export const MIN_YEARS_FOR_TREND = 8;
export const MIN_MONTHS_PER_SEASON = 8;

type Aggregation = 'sum' | 'mean';

function aggregationFor(variable: VariableKey): Aggregation {
  return variable === 'PRECTOTCORR' ? 'sum' : 'mean';
}

/** Unit of the aggregated series the statistics actually run on. */
function monthlyUnitFor(variable: VariableKey, dailyUnit: string): string {
  return aggregationFor(variable) === 'sum' ? 'mm/month' : dailyUnit;
}

export interface MonthlyPoint {
  year: number;
  month: number; // 1-12
  value: number;
  nDays: number;
}

export function aggregateMonthly(
  variable: VariableKey,
  points: ObservationPoint[],
): { monthly: MonthlyPoint[]; missingDays: number; excludedDays: number; daysTotal: number } {
  const agg = aggregationFor(variable);
  const buckets = new Map<string, { sum: number; n: number }>();
  let missingDays = 0;
  let excludedDays = 0;
  let daysTotal = 0;
  for (const p of points) {
    daysTotal++;
    if (p.value === null || !Number.isFinite(p.value)) {
      missingDays++;
      continue;
    }
    const key = p.date.slice(0, 7); // YYYY-MM
    const b = buckets.get(key) ?? { sum: 0, n: 0 };
    b.sum += p.value;
    b.n += 1;
    buckets.set(key, b);
  }
  const monthly: MonthlyPoint[] = [];
  for (const [key, b] of buckets) {
    // Valid observations in a short month are excluded, not relabelled missing.
    if (b.n < 20) {
      excludedDays += b.n;
      continue;
    }
    const [y, m] = key.split('-').map(Number);
    monthly.push({
      year: y,
      month: m,
      value: agg === 'sum' ? b.sum : b.sum / b.n,
      nDays: b.n,
    });
  }
  monthly.sort((a, b) => (a.year - b.year) || (a.month - b.month));
  return { monthly, missingDays, excludedDays, daysTotal };
}

function directionOf(z: number, significant: boolean): TrendResult['direction'] {
  if (!significant) return 'no trend';
  return z > 0 ? 'increasing' : 'decreasing';
}

function fmt(v: number | null, digits = 3): string {
  if (v === null || !Number.isFinite(v)) return 'n/a';
  return v.toFixed(digits);
}

export interface AnalyzeTrendInput {
  variable: VariableKey;
  label: string;
  unit: string;
  points: ObservationPoint[]; // daily observations, sorted
  periodStart: string;
  periodEnd: string;
}

const SIGNIFICANCE_MARKER = '\n\nSignificance: ';

/** Finalize one already-computed result without rerunning statistical analysis. */
function finalizeTrendResult(result: TrendResult, adjustedP: number | null): TrendResult {
  if (result.pValue === null) return result;
  const significanceP = adjustedP ?? result.pValue;
  const significant = result.minSampleSatisfied && significanceP < 0.05;
  const direction = directionOf(result.zValue ?? 0, significant);
  const base = result.explanation.interpretation.split(SIGNIFICANCE_MARKER)[0];
  const fdrStatement = adjustedP === null
    ? 'No multi-variable FDR adjustment was applied; the raw two-sided p-value determines significance.'
    : `Benjamini-Hochberg FDR-adjusted p = ${fmt(adjustedP, 4)} across the tested-variable family; the adjusted p-value determines significance.`;
  const significanceStatement = significant
    ? 'The result is significant at the 0.05 level.'
    : 'The result is NOT significant at the 0.05 level.';
  return {
    ...result,
    direction,
    significant,
    multipleTestingAdjustedP: adjustedP,
    explanation: {
      ...result.explanation,
      headline: significant
        ? `Statistically significant ${direction === 'increasing' ? 'increase' : 'decrease'} detected in ${result.label.toLowerCase()}`
        : `No statistically significant trend detected in ${result.label.toLowerCase()}`,
      interpretation: `${base}${SIGNIFICANCE_MARKER}${fdrStatement} ${significanceStatement}`,
    },
  };
}

/**
 * Apply BH-FDR once to a family of already analysed results. Only non-null
 * raw p-values are tested hypotheses; insufficient results remain untouched.
 * With at least two tested variables, adjusted p drives significance.
 */
export function applyTrendFdr(results: TrendResult[]): TrendResult[] {
  const tested = results
    .map((result, index) => ({ result, index }))
    .filter(({ result }) => result.pValue !== null);
  if (tested.length < 2) return results;
  const adjusted = benjaminiHochberg(tested.map(({ result }) => result.pValue!));
  const adjustedByIndex = new Map(tested.map(({ index }, i) => [index, adjusted[i]]));
  return results.map((result, index) => {
    const adjustedP = adjustedByIndex.get(index);
    return adjustedP === undefined ? result : finalizeTrendResult(result, adjustedP);
  });
}

export function analyzeTrend(input: AnalyzeTrendInput): TrendResult {
  const { variable, points } = input;
  const monthlyUnit = monthlyUnitFor(variable, input.unit);
  const aggregated = aggregationFor(variable);
  const periodStart = input.periodStart;
  const periodEnd = input.periodEnd;
  const startDate = new Date(`${periodStart}T00:00:00Z`);
  const endDate = new Date(`${periodEnd}T00:00:00Z`);
  if (!Number.isFinite(startDate.getTime()) || startDate.toISOString().slice(0, 10) !== periodStart) {
    throw new Error('periodStart must be a real YYYY-MM-DD date');
  }
  if (!Number.isFinite(endDate.getTime()) || endDate.toISOString().slice(0, 10) !== periodEnd || endDate < startDate) {
    throw new Error('periodEnd must be a real YYYY-MM-DD date on or after periodStart');
  }
  const periodPoints = points.filter((p) => p.date >= periodStart && p.date <= periodEnd);
  const { monthly, excludedDays } = aggregateMonthly(variable, periodPoints);
  const periodDays = Math.floor((endDate.getTime() - startDate.getTime()) / 86_400_000) + 1;
  const validDates = new Set(
    periodPoints.filter((p) => p.value !== null && Number.isFinite(p.value)).map((p) => p.date),
  );
  // Every expected calendar day without a valid value is missing, including
  // absent rows and fill values. Valid days in unusable short months are not.
  const missingCount = Math.max(0, periodDays - validDates.size);
  const observationPeriodYears = Number((periodDays / 365.25).toFixed(1));
  const distinctYears = new Set(monthly.map((m) => m.year)).size;
  const monthsByYear = new Map<number, Set<number>>();
  for (const m of monthly) {
    const months = monthsByYear.get(m.year) ?? new Set<number>();
    months.add(m.month);
    monthsByYear.set(m.year, months);
  }
  const completeYears: number[] = [];
  for (let year = startDate.getUTCFullYear(); year <= endDate.getUTCFullYear(); year++) {
    const yearStart = `${year}-01-01`;
    const yearEnd = `${year}-12-31`;
    if (periodStart <= yearStart && periodEnd >= yearEnd && monthsByYear.get(year)?.size === 12) {
      completeYears.push(year);
    }
  }
  const completeYearSet = new Set(completeYears);
  const analysisMonthly = monthly.filter((m) => completeYearSet.has(m.year));
  const minSampleSatisfied =
    completeYears.length >= MIN_YEARS_FOR_TREND &&
    analysisMonthly.length >= MIN_MONTHS_PER_SEASON * 12;

  const warnings: string[] = [];
  if (missingCount > 0) {
    warnings.push(
      `${missingCount} of ${periodDays} calendar days in the requested period have no valid daily observation. Missing data is never imputed; it reduces coverage and may exclude a month or year.`,
    );
  }
  if (excludedDays > 0) {
    warnings.push(`${excludedDays} valid daily observation(s) were excluded because their calendar month had fewer than 20 valid days.`);
  }
  if (monthly.length > analysisMonthly.length) {
    warnings.push(`${monthly.length - analysisMonthly.length} usable month(s) fall outside complete calendar years and are excluded from trend inference.`);
  }

  // ---- series by calendar month (season), retaining actual observation years ----
  const bySeason: number[][] = Array.from({ length: 12 }, () => []);
  const yearsBySeason: number[][] = Array.from({ length: 12 }, () => []);
  for (const m of analysisMonthly) {
    bySeason[m.month - 1].push(m.value);
    yearsBySeason[m.month - 1].push(m.year);
  }
  const perSeasonN = bySeason.map((s) => s.length);
  const leastSeason = Math.min(...perSeasonN);

  // ---- climatology + anomalies over complete years, holding out the final year ----
  const anomalyYears = Math.max(0, completeYears.length - 1);
  const anomalyCutoff = completeYears[completeYears.length - 1] ?? null;
  const climatology = Array.from({ length: 12 }, () => ({ sum: 0, n: 0, sq: 0 }));
  for (const m of analysisMonthly) {
    if (anomalyCutoff === null || m.year >= anomalyCutoff) continue;
    const c = climatology[m.month - 1];
    c.sum += m.value;
    c.sq += m.value * m.value;
    c.n += 1;
  }
  const monthlyClimatology = climatology.map((c, i) => {
    const mean = c.n ? c.sum / c.n : 0;
    const variance = c.n > 1 ? c.sq / c.n - mean * mean : 0;
    return { month: i + 1, mean, std: Math.sqrt(Math.max(variance, 0)), n: c.n };
  });
  const anomalies: { date: string; value: number; zScore: number }[] = [];
  for (const m of analysisMonthly) {
    if (anomalyCutoff === null || m.year < anomalyCutoff) continue;
    const c = monthlyClimatology[m.month - 1];
    if (c.n < 3 || c.std === 0) continue;
    const z = (m.value - c.mean) / c.std;
    if (Math.abs(z) >= 2) anomalies.push({ date: `${m.year}-${String(m.month).padStart(2, '0')}`, value: m.value, zScore: z });
  }

  // ---- insufficient-data path (honest) ----
  if (!minSampleSatisfied || leastSeason < MIN_MONTHS_PER_SEASON) {
    return {
      variable,
      label: input.label,
      unit: monthlyUnit,
      periodStart,
      periodEnd,
      observationPeriodYears,
      sampleCount: analysisMonthly.length,
      missingCount,
      method: 'Seasonal Mann-Kendall (Hirsch-Slack) + elapsed-time Theil-Sen',
      seasonalMethod: '12 calendar-month seasons; only complete calendar years are tested',
      direction: 'no trend',
      slopePerYear: null,
      ciLower: null,
      ciUpper: null,
      zValue: null,
      pValue: null,
      significant: false,
      autocorrelationAdjusted: false,
      minSampleSatisfied: false,
      multipleTestingAdjustedP: null,
      anomalies,
      monthlyClimatology,
      explanation: {
        headline: `Insufficient record for a trend claim (${completeYears.length} complete years, ${analysisMonthly.length} months)`,
        interpretation:
          `The requested period is ${periodStart} to ${periodEnd}. A complete analysis year must be fully inside that period and contain all 12 calendar-month aggregates, each with at least 20 valid days. ` +
          `At least ${MIN_YEARS_FOR_TREND} such years with ≥ ${MIN_MONTHS_PER_SEASON} observations per calendar month are required before any significance claim. ` +
          `The record contains ${distinctYears} year(s) with usable months and ${monthly.length} usable month(s), but only ${completeYears.length} complete calendar year(s) and ${analysisMonthly.length} month(s) enter trend inference; the weakest calendar month has ${leastSeason} observations. ` +
          'No trend direction, slope, p-value, or significance is reported.',
        caveats: [...baselineCaveats(), ...warnings],
      },
      warnings: [
        ...warnings,
        `minimum sample requirement not met (need ≥ ${MIN_YEARS_FOR_TREND} complete calendar years; weakest tested calendar month has ${leastSeason} observations, need ${MIN_MONTHS_PER_SEASON})`,
      ],
    };
  }

  // ---- seasonal Mann-Kendall with actual year coordinates ----
  const smk = seasonalMannKendall(bySeason, yearsBySeason);
  const rhoText = smk.lag1RhoRanks === null ? 'n/a (no exact one-year rank pairs)' : smk.lag1RhoRanks.toFixed(3);
  const serialCorrelationLimitation =
    `Serial-correlation limitation: the rank-based lag-1 diagnostic is ρ = ${rhoText} from ${smk.lag1PairCount} exact within-month one-year pair(s). ` +
    'The seasonal test retains the independence-assumed Hirsch-Slack variance because no exact seasonal Hamed-Rao correction is implemented; positive serial correlation can make p-values and confidence intervals too liberal.';
  warnings.push(serialCorrelationLimitation);
  const method = 'Seasonal Mann-Kendall (Hirsch & Slack 1984), uncorrected for serial correlation, with elapsed-time Theil-Sen slope';
  const slopePerYear = smk.slopePerYear;
  const slopeCI = smk.slopeCi;
  const monthlyValue = aggregated === 'sum' ? 'monthly total' : 'monthly mean';
  const perDecade = slopePerYear * 10;
  const annualEquivalent =
    aggregated === 'sum'
      ? `equivalent to ≈ ${fmt(slopePerYear * 12)} mm of additional rainfall per year, per year — `
      : '';
  const result: TrendResult = {
    variable,
    label: input.label,
    unit: monthlyUnit,
    periodStart,
    periodEnd,
    observationPeriodYears,
    sampleCount: analysisMonthly.length,
    missingCount,
    method,
    seasonalMethod: '12 calendar-month seasons; elapsed-year slopes pooled for Theil-Sen',
    direction: 'no trend',
    slopePerYear,
    ciLower: slopeCI.lower,
    ciUpper: slopeCI.upper,
    zValue: smk.Z,
    pValue: smk.pValue,
    significant: false,
    autocorrelationAdjusted: false,
    minSampleSatisfied: true,
    multipleTestingAdjustedP: null,
    anomalies,
    monthlyClimatology,
    explanation: {
      headline: `Trend inference for ${input.label}`,
      interpretation:
        `The requested period is ${periodStart} to ${periodEnd}; ${distinctYears} year(s) contain usable months, of which ${completeYears.length} complete calendar year(s) and ${analysisMonthly.length} usable month(s) enter the trend test. ` +
        `The weakest calendar month has ${leastSeason} observations. ${input.label} ${monthlyValue} shows a Theil-Sen slope of ${fmt(slopePerYear)} ${monthlyUnit} per elapsed year ` +
        `(95% CI ${fmt(slopeCI.lower)} to ${fmt(slopeCI.upper)} ${monthlyUnit} per year). ` +
        `The seasonal Mann-Kendall test yields Z = ${fmt(smk.Z)} and raw two-sided p = ${fmt(smk.pValue, 4)}. ` +
        `${annualEquivalent}roughly ${fmt(perDecade)} ${monthlyUnit} per decade at face value, ` +
        `with ${anomalies.length} month(s) in the final complete year flagged as ≥ 2σ anomalies against the ${anomalyYears}-year monthly climatology. ` +
        'Seasonality is handled by testing within-month changes, and missing years remain elapsed time rather than compressed array steps. ' +
        'This describes an observed environmental association only; it is not evidence of an agricultural cause or effect.',
      caveats: [
        ...baselineCaveats(),
        serialCorrelationLimitation,
        'Theil-Sen and Mann-Kendall detect monotonic change; they can miss step changes or non-monotonic patterns.',
        `${anomalies.length} anomaly month(s) in the hold-out year do not by themselves constitute a trend.`,
      ],
    },
    warnings,
  };
  return finalizeTrendResult(result, null);
}

function baselineCaveats(): string[] {
  return [
    'Observations are NASA POWER (MERRA-2) values for the 0.5° × 0.625° grid cell containing this point, on a local-solar-time (LST) day boundary — not in-farm measurements.',
    'Satellite-era reanalysis has known regional biases (e.g. underestimating heavy convective precipitation); magnitudes should be read as indicative, not exact.',
  ];
}


/** Annual aggregation helper for charting (returns per-year value + n). */
export function aggregateAnnual(variable: VariableKey, points: ObservationPoint[]): { year: number; value: number; n: number }[] {
  const monthly = aggregateMonthly(variable, points).monthly;
  const agg = aggregationFor(variable);
  const byYear = new Map<number, { sum: number; n: number }>();
  for (const m of monthly) {
    const b = byYear.get(m.year) ?? { sum: 0, n: 0 };
    b.sum += agg === 'sum' ? m.value : m.value * m.nDays;
    b.n += agg === 'sum' ? 1 : m.nDays;
    byYear.set(m.year, b);
  }
  const out: { year: number; value: number; n: number }[] = [];
  for (const [year, b] of byYear) {
    if (b.n < 12) continue; // incomplete years excluded from annual series
    out.push({ year, value: b.sum / (agg === 'sum' ? 1 : b.n), n: b.n });
  }
  return out.sort((a, b) => a.year - b.year);
}

export { theilSenSlope, mannKendall };
