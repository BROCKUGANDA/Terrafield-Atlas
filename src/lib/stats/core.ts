/**
 * Mann-Kendall trend statistics with exact algorithms.
 *
 * References implemented here:
 * - Mann (1945), Kendall (1975): S statistic, tie-corrected variance.
 * - Hamed & Rao (1998), J. Hydrology 204:182-196: variance inflation for
 *   serially correlated series (detrend by Sen's slope, ACF of ranks,
 *   zero-out non-significant lags, factor 1 + [2/(n(n-1)(n-2))] Σ (n-i)(n-i-1)(n-i-2) ρ_i).
 *   Algorithm cross-checked line-by-line against the reference R
 *   implementation (CRAN modifiedmk::mmkh).
 * - Hirsch, Slack & Smith (1982) / Hirsch & Slack (1984): seasonal
 *   Mann-Kendall (per-season S, summed variance under inter-season
 *   independence). Serial correlation is diagnosed from detrended ranks
 *   paired at an actual one-year lag; no inexact seasonal Hamed-Rao
 *   variance correction is applied.
 * - Sen (1968) / Gilbert (1987): Theil-Sen slope with rank-based CI.
 */

export interface MkInput {
  /** time steps (equal spacing) */
  values: number[];
  /** confidence interval for significance of ACF lags (Hamed-Rao) */
  ci?: number;
}

export interface MkResult {
  n: number;
  S: number;
  varS: number;
  varSCorrected: number | null;
  correctionFactor: number | null;
  Z: number;
  pValue: number;
  tau: number;
  autocorrelationAdjusted: boolean;
  /** lag-1 ACF of the detrended rank series (diagnostic) */
  lag1Rho: number | null;
}

/** Standard normal CDF (Abramowitz & Stegun 7.1.26 / Hart double-precision). */
export function normalCdf(z: number): number {
  // Zelen & Severo approximation, max abs error ~7.5e-8
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804014327 * Math.exp(-0.5 * z * z);
  const p =
    d *
    t *
    (1.330274429 * Math.pow(t, 4) +
      -1.821255978 * Math.pow(t, 3) +
      1.781477937 * Math.pow(t, 2) +
      -0.356563782 * t +
      0.319381530);
  return z >= 0 ? 1 - p : p;
}

/** Standard normal inverse CDF (Acklam's algorithm, |error| < 1.15e-9). */
export function normalInv(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  // Acklam's canonical coefficients
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.383577518672690e2, -3.066479806614716e1, 2.506628277459239e0,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838e0,
    -2.549732539343734e0, 4.374664141464968e0, 2.938163982698783e0,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996e0,
    3.754408661907416e0,
  ];
  const pLow = 0.02425;
  let q: number, r: number;
  if (p < pLow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p <= 1 - pLow) {
    q = p - 0.5;
    r = q * q;
    return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  q = Math.sqrt(-2 * Math.log(1 - p));
  return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
}

export function tieCorrectedVariance(values: number[]): number {
  const n = values.length;
  let varS = (n * (n - 1) * (2 * n + 5)) / 18;
  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  for (const tie of counts.values()) {
    if (tie > 1) varS -= (tie * (tie - 1) * (2 * tie + 5)) / 18;
  }
  return Math.max(varS, 0);
}

function acfOfRanks(ranks: number[], maxLag: number): number[] {
  const n = ranks.length;
  const mean = ranks.reduce((a, b) => a + b, 0) / n;
  const centered = ranks.map((r) => r - mean);
  const denom = centered.reduce((a, b) => a + b * b, 0);
  const out: number[] = [];
  for (let k = 1; k <= maxLag; k++) {
    let num = 0;
    for (let t = 0; t < n - k; t++) num += centered[t] * centered[t + k];
    out.push(denom === 0 ? 0 : num / denom);
  }
  return out;
}

/**
 * Mann-Kendall with optional Hamed-Rao variance correction.
 * Use for non-seasonal series (e.g., annual aggregates).
 */
export function mannKendall(input: MkInput): MkResult {
  const x = input.values.filter((v) => Number.isFinite(v));
  const n = x.length;
  if (n < 3) throw new Error('Mann-Kendall requires ≥ 3 observations');
  const ci = input.ci ?? 0.95;

  let S = 0;
  for (let i = 0; i < n - 1; i++) {
    for (let j = i + 1; j < n; j++) S += Math.sign(x[j] - x[i]);
  }
  const varS = tieCorrectedVariance(x);
  const tau = S / (0.5 * n * (n - 1));

  // --- Hamed-Rao correction on significant ACF lags of detrended ranks ---
  const slope = theilSenSlope(x); // used only to detrend
  const detrended = x.map((v, i) => v - slope * (i + 1));
  const ranks = rank(detrended);
  const ro = acfOfRanks(ranks, Math.min(n - 1, 30));
  const sig = normalInv((1 + ci) / 2) / Math.sqrt(n);
  let ess = 0;
  let anySignificant = false;
  for (let i = 0; i < ro.length; i++) {
    // ro[i] is lag i+1 (R: ro[i] with i from 1)
    const lag = i + 1;
    const significant = ro[i] > sig || ro[i] < -sig;
    if (significant) {
      anySignificant = true;
      ess += (n - lag) * (n - lag - 1) * (n - lag - 2) * ro[i];
    }
  }
  const cte = 2 / (n * (n - 1) * (n - 2));
  const correctionFactor = anySignificant ? 1 + ess * cte : 1;
  const varSCorrected = varS * correctionFactor;

  const V = n >= 4 ? varSCorrected : varS; // correction undefined for n<4
  let Z: number;
  if (S === 0) Z = 0;
  else if (S > 0) Z = (S - 1) / Math.sqrt(V);
  else Z = (S + 1) / Math.sqrt(V);
  const pValue = 2 * (1 - normalCdf(Math.abs(Z)));

  return {
    n,
    S,
    varS,
    varSCorrected: n >= 4 ? varSCorrected : null,
    correctionFactor: n >= 4 ? correctionFactor : null,
    Z,
    pValue,
    tau,
    autocorrelationAdjusted: anySignificant && n >= 4,
    lag1Rho: ro[0] ?? null,
  };
}

function rank(values: number[]): number[] {
  const sorted = [...values].map((v, i) => ({ v, i }));
  sorted.sort((a, b) => a.v - b.v);
  const r = new Array<number>(values.length);
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1].v === sorted[i].v) j++;
    const avgRank = (i + 1 + j + 1) / 2;
    for (let k = i; k <= j; k++) r[sorted[k].i] = avgRank;
    i = j + 1;
  }
  return r;
}

function timeCoordinates(values: number[], years?: number[]): number[] {
  const times = years ?? values.map((_, i) => i + 1);
  if (times.length !== values.length) throw new Error('values and years must have equal length');
  for (let i = 0; i < times.length; i++) {
    if (!Number.isFinite(times[i])) throw new Error('years must be finite');
    if (i > 0 && times[i] <= times[i - 1]) throw new Error('years must be strictly increasing');
  }
  return times;
}

function pairwiseSlopes(values: number[], years?: number[]): number[] {
  const times = timeCoordinates(values, years);
  const slopes: number[] = [];
  for (let i = 0; i < values.length - 1; i++) {
    for (let j = i + 1; j < values.length; j++) {
      slopes.push((values[j] - values[i]) / (times[j] - times[i]));
    }
  }
  return slopes;
}

/** Theil-Sen slope per elapsed time unit (array index only when years are omitted). */
export function theilSenSlope(values: number[], years?: number[]): number {
  return medianSorted(pairwiseSlopes(values, years));
}

function medianSorted(arr: number[]): number {
  const n = arr.length;
  if (n === 0) return NaN;
  if (n % 2 === 1) return arr[(n - 1) / 2];
  return (arr[n / 2 - 1] + arr[n / 2]) / 2;
}

/**
 * Theil-Sen slope confidence interval via the Sen (1968)/Gilbert (1987)
 * rank method on the sorted pairwise slopes:
 *   Cα = z_{1−α/2} · sqrt(Var(S));  M1 = (N − Cα)/2;  M2 = (N + Cα)/2
 * bounds interpolate the sorted slope list at ranks M1 and M2.
 */
export function theilSenConfidence(
  values: number[],
  varS: number,
  ci = 0.95,
  years?: number[],
): { lower: number; upper: number } {
  const slopes = pairwiseSlopes(values, years).sort((a, b) => a - b);
  const N = slopes.length;
  const C = normalInv(1 - (1 - ci) / 2) * Math.sqrt(Math.max(varS, 0));
  const M1 = Math.max(0, (N - C) / 2);
  const M2 = Math.min(N - 1, (N + C) / 2);
  const at = (rankPos: number): number => {
    const idx = Math.floor(rankPos);
    const frac = rankPos - idx;
    if (idx >= N) return slopes[N - 1];
    if (idx < 0) return slopes[0];
    if (frac === 0 || idx + 1 >= N) return slopes[idx];
    return slopes[idx] + frac * (slopes[idx + 1] - slopes[idx]);
  };
  return { lower: at(M1), upper: at(M2) };
}

/**
 * Seasonal Mann-Kendall (Hirsch et al. 1982; Hirsch & Slack 1984).
 * Values and actual years are supplied for each calendar season. Pairwise
 * slopes use elapsed years, and the rank diagnostic pairs only observations
 * exactly one year apart. Inference retains the independence-assumed
 * seasonal variance: there is no exact seasonal Hamed-Rao correction here.
 */
export interface SeasonalMkResult {
  n: number;
  seasons: number;
  S: number;
  varS: number;
  Z: number;
  pValue: number;
  tau: number;
  slopePerYear: number;
  slopeCi: { lower: number; upper: number };
  perSeasonN: number[];
  /** Pair-count-weighted lag-1 ACF of detrended within-season ranks. */
  lag1RhoRanks: number | null;
  lag1PairCount: number;
}

function seasonalRankLag1(
  seriesBySeason: number[][],
  yearsBySeason: number[][],
  slopesBySeason: number[][],
): { rho: number | null; pairs: number } {
  let weightedRho = 0;
  let totalPairs = 0;
  for (let s = 0; s < seriesBySeason.length; s++) {
    const values = seriesBySeason[s];
    const years = yearsBySeason[s];
    if (values.length < 2) continue;
    const slope = medianSorted(slopesBySeason[s]);
    const residuals = values.map((v, i) => v - slope * (years[i] - years[0]));
    const ranks = rank(residuals);
    const mean = ranks.reduce((a, b) => a + b, 0) / ranks.length;
    const centered = ranks.map((r) => r - mean);
    const denominator = centered.reduce((a, b) => a + b * b, 0);
    if (denominator === 0) continue;
    const indexByYear = new Map(years.map((year, i) => [year, i]));
    let numerator = 0;
    let pairs = 0;
    for (let i = 0; i < years.length; i++) {
      const next = indexByYear.get(years[i] + 1);
      if (next === undefined) continue;
      numerator += centered[i] * centered[next];
      pairs++;
    }
    if (pairs === 0) continue;
    weightedRho += (numerator / denominator) * pairs;
    totalPairs += pairs;
  }
  return { rho: totalPairs ? weightedRho / totalPairs : null, pairs: totalPairs };
}

export function seasonalMannKendall(
  seriesBySeason: number[][],
  yearsBySeason: number[][],
  ci = 0.95,
): SeasonalMkResult {
  const seasons = seriesBySeason.length;
  if (seasons < 2) throw new Error('seasonal MK needs ≥ 2 seasons');
  if (yearsBySeason.length !== seasons) throw new Error('each season needs a matching years array');
  let S = 0;
  let varS = 0;
  let n = 0;
  const allSlopes: number[] = [];
  const slopesBySeason: number[][] = [];
  const perSeasonN: number[] = [];
  const cleanSeries: number[][] = [];
  const cleanYears: number[][] = [];
  for (let s = 0; s < seasons; s++) {
    const years = yearsBySeason[s];
    if (years.length !== seriesBySeason[s].length) throw new Error('each season needs matching values and years');
    const paired = seriesBySeason[s]
      .map((value, i) => ({ value, year: years[i] }))
      .filter(({ value, year }) => Number.isFinite(value) && Number.isFinite(year));
    const x = paired.map(({ value }) => value);
    const xYears = paired.map(({ year }) => year);
    const seasonSlopes = pairwiseSlopes(x, xYears);
    cleanSeries.push(x);
    cleanYears.push(xYears);
    slopesBySeason.push(seasonSlopes);
    perSeasonN.push(x.length);
    n += x.length;
    if (x.length < 2) continue;
    for (let i = 0; i < x.length - 1; i++) {
      for (let j = i + 1; j < x.length; j++) S += Math.sign(x[j] - x[i]);
    }
    allSlopes.push(...seasonSlopes);
    varS += tieCorrectedVariance(x);
  }
  if (n < 3) throw new Error('insufficient data for seasonal MK');
  allSlopes.sort((a, b) => a - b);
  const slopePerYear = allSlopes.length ? medianSorted(allSlopes) : 0;
  const rankDiagnostic = seasonalRankLag1(cleanSeries, cleanYears, slopesBySeason);

  // All-constant series (perfect ties): S = 0 and Var = 0 → no trend.
  if (varS <= 0) {
    return {
      n,
      seasons,
      S: 0,
      varS: 0,
      Z: 0,
      pValue: 1,
      tau: 0,
      slopePerYear,
      slopeCi: { lower: slopePerYear, upper: slopePerYear },
      perSeasonN,
      lag1RhoRanks: rankDiagnostic.rho,
      lag1PairCount: rankDiagnostic.pairs,
    };
  }

  // Sen CI on pooled within-season elapsed-year slopes with summed Var(S).
  const N = allSlopes.length;
  const C = normalInv(1 - (1 - ci) / 2) * Math.sqrt(varS);
  const at = (rankPos: number): number => {
    const idx = Math.floor(rankPos);
    const frac = rankPos - idx;
    if (idx >= N) return allSlopes[N - 1];
    if (idx < 0) return allSlopes[0];
    if (frac === 0 || idx + 1 >= N) return allSlopes[idx];
    return allSlopes[idx] + frac * (allSlopes[idx + 1] - allSlopes[idx]);
  };
  const slopeCi = { lower: at(Math.max(0, (N - C) / 2)), upper: at(Math.min(N - 1, (N + C) / 2)) };

  let Z: number;
  if (S === 0) Z = 0;
  else if (S > 0) Z = (S - 1) / Math.sqrt(varS);
  else Z = (S + 1) / Math.sqrt(varS);

  // Unequal season lengths use the exact number of within-season pairs.
  const tauDenominator = perSeasonN.reduce((sum, count) => sum + (count * (count - 1)) / 2, 0);
  return {
    n,
    seasons,
    S,
    varS,
    Z,
    pValue: 2 * (1 - normalCdf(Math.abs(Z))),
    tau: tauDenominator > 0 ? S / tauDenominator : 0,
    slopePerYear,
    slopeCi,
    perSeasonN,
    lag1RhoRanks: rankDiagnostic.rho,
    lag1PairCount: rankDiagnostic.pairs,
  };
}

/** Benjamini-Hochberg FDR-adjusted p-values (for multi-variable requests). */
export function benjaminiHochberg(pValues: number[]): number[] {
  const m = pValues.length;
  if (m === 0) return [];
  const order = pValues
    .map((p, i) => ({ p: Math.min(Math.max(p, 0), 1), i }))
    .sort((a, b) => a.p - b.p);
  const adjusted = new Array<number>(m);
  let prev = 1;
  for (let k = m - 1; k >= 0; k--) {
    const rank = k + 1;
    const adj = Math.min(prev, (order[k].p * m) / rank);
    adjusted[order[k].i] = adj;
    prev = adj;
  }
  return adjusted;
}
