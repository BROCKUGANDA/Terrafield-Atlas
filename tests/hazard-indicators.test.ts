import { describe, expect, test } from 'bun:test';
import {
  DEFAULT_HOT_DAY_THRESHOLD_C,
  POWER_ANOMALY_METHOD_VERSION,
  POWER_SOURCE,
  daysInclusive,
  evaluateClimateIndicators,
  evaluateHeatStress,
  evaluateRainfallAnomaly,
  mean,
  percentOfNormal,
  sampleStd,
  shiftIsoYear,
  sliceRange,
  standardizedAnomaly,
  sumValid,
  windowCoverage,
  type DailyPoint,
  type PowerSeriesLike,
} from '@/lib/hazards/indicators';

const YEARS = [2018, 2019, 2020, 2021, 2022, 2023, 2024];
const CURRENT_FROM = '2024-06-01';
const CURRENT_TO = '2024-08-31';

function isoDates(y: number): string[] {
  const out: string[] = [];
  const d = new Date(Date.UTC(y, 0, 1));
  const end = new Date(Date.UTC(y, 11, 31));
  while (d <= end) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

function precipValue(y: number, month: number): number {
  const base = 3.0 + ((y - 2018) % 3) * 0.15;
  // Extreme dry current JJA window.
  if (y === 2024 && month >= 5 && month <= 7) return 0.4;
  return base;
}

function tmaxValue(y: number, month: number): number {
  const base = 28 + ((y - 2018) % 3) * 0.2;
  // Extreme hot current JJA window.
  if (y === 2024 && month >= 5 && month <= 7) return 38;
  return base;
}

function buildSeries(
  variable: string,
  unit: string,
  valueFn: (y: number, month: number, day: number, iso: string) => number | null,
  years: number[] = YEARS,
): PowerSeriesLike {
  const points: DailyPoint[] = [];
  for (const y of years) {
    for (const iso of isoDates(y)) {
      const d = new Date(`${iso}T00:00:00Z`);
      points.push({ date: iso, value: valueFn(y, d.getUTCMonth(), d.getUTCDate(), iso) });
    }
  }
  return { variable, unit, points };
}

function dryHotSeries(years: number[] = YEARS): PowerSeriesLike[] {
  return [
    buildSeries('PRECTOTCORR', 'mm/day', (y, m) => precipValue(y, m), years),
    buildSeries('T2M_MAX', '°C', (y, m) => tmaxValue(y, m), years),
  ];
}

function normalSeries(years: number[] = YEARS): PowerSeriesLike[] {
  // No 2024 anomaly: every year uses the same baseline pattern.
  return [
    buildSeries('PRECTOTCORR', 'mm/day', () => 3.0, years),
    buildSeries('T2M_MAX', '°C', () => 28, years),
  ];
}

type InputOverrides = Partial<{
  lat: number;
  lon: number;
  currentFrom: string;
  currentTo: string;
  minCoverage: number;
  minReferenceYears: number;
  hotDayThresholdC: number;
  referenceYears: number[];
}>;

function input(series: PowerSeriesLike[], overrides: InputOverrides = {}) {
  return { series, lat: 1.0, lon: 32.0, currentFrom: CURRENT_FROM, currentTo: CURRENT_TO, ...overrides };
}

describe('climate indicator pure helpers', () => {
  test('window math: days, slicing, coverage, sums, stats', () => {
    expect(daysInclusive('2024-06-01', '2024-08-31')).toBe(92);
    expect(shiftIsoYear('2024-06-01', 2023)).toBe('2023-06-01');
    expect(shiftIsoYear('2024-02-29', 2023)).toBeNull(); // non-leap reference year
    const pts: DailyPoint[] = [
      { date: '2024-06-01', value: 2 },
      { date: '2024-06-02', value: null },
      { date: '2024-06-03', value: 4 },
      { date: '2024-05-31', value: 99 },
    ];
    expect(sliceRange(pts, '2024-06-01', '2024-06-03')).toHaveLength(3);
    expect(sumValid(sliceRange(pts, '2024-06-01', '2024-06-03'))).toBe(6);
    const cov = windowCoverage(pts, '2024-06-01', '2024-06-03');
    expect(cov.expectedDays).toBe(3);
    expect(cov.validDays).toBe(2);
    expect(cov.coverage).toBeCloseTo(2 / 3, 2);
    expect(mean([1, 2, 3, 4])).toBe(2.5);
    expect(sampleStd([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.14, 1);
    expect(sampleStd([5, 5, 5])).toBe(0); // zero variance with n>=2 -> std 0; z layer treats ~0 as null
    expect(sampleStd([5])).toBeNull(); // fewer than 2 finite values -> no sample std
    expect(percentOfNormal(50, 200)).toBe(25);
    expect(percentOfNormal(10, 0)).toBeNull();
    expect(standardizedAnomaly(10, 5, 2.5)).toBeCloseTo(2, 5);
    expect(standardizedAnomaly(10, 5, null)).toBeNull();
  });
});

describe('rainfall dryness anomaly', () => {
  test('extreme dry current window vs six prior years yields a severe, review-gated anomaly', () => {
    const r = evaluateRainfallAnomaly(input(dryHotSeries()));
    expect(r.status).toBe('ok');
    expect(r.hazardType).toBe('drought');
    expect(r.source).toBe(POWER_SOURCE);
    expect(r.methodVersion).toBe(POWER_ANOMALY_METHOD_VERSION);
    expect(r.variables).toContain('PRECTOTCORR');
    expect(r.requiresReview).toBe(true);
    expect(r.current?.coverage).toBeGreaterThanOrEqual(0.9);
    expect(r.baseline?.validWindowCount).toBeGreaterThanOrEqual(3);
    expect(r.anomaly?.percentOfNormal).not.toBeNull();
    expect(r.anomaly!.percentOfNormal!).toBeLessThan(40);
    expect(r.anomaly?.z).not.toBeNull();
    expect(r.anomaly!.z!).toBeLessThanOrEqual(-1.8);
    expect(['warning', 'critical']).toContain(r.suggestedSeverity ?? '');
    expect(r.limitations.join(' ')).toMatch(/not an official|review/i);
    expect(r.baseline?.referenceYears).toContain(2018);
    expect(r.baseline?.referenceYears).not.toContain(2024);
  });

  test('near-normal window is informational with z around zero and ~100% of normal', () => {
    const r = evaluateRainfallAnomaly(input(normalSeries()));
    expect(r.status).toBe('ok');
    expect(r.suggestedSeverity).toBe('informational');
    expect(r.anomaly?.z ?? 0).toBeGreaterThanOrEqual(-1);
    expect(r.anomaly?.z ?? 0).toBeLessThanOrEqual(1);
    expect(r.anomaly?.percentOfNormal ?? 0).toBeGreaterThan(80);
    expect(r.anomaly?.percentOfNormal ?? 0).toBeLessThan(120);
  });

  test('short baseline is insufficient_baseline, never a single-window drought claim', () => {
    const series = dryHotSeries([2023, 2024]);
    const r = evaluateRainfallAnomaly(input(series));
    expect(r.status).toBe('insufficient_baseline');
    expect(r.suggestedSeverity).toBeNull();
    expect(r.missingReason ?? '').toMatch(/reference window/i);
    expect(r.baseline?.validWindowCount).toBeLessThan(3);
  });

  test('gappy current window is insufficient_coverage and missing values are not imputed', () => {
    const [precip, tmax] = dryHotSeries();
    const gappyPrecip: PowerSeriesLike = {
      ...precip,
      points: precip.points.map((p) =>
        p.date >= '2024-06-01' && p.date <= '2024-07-15' ? { ...p, value: null } : p,
      ),
    };
    const r = evaluateRainfallAnomaly(input([gappyPrecip, tmax]));
    expect(r.status).toBe('insufficient_coverage');
    expect(r.suggestedSeverity).toBeNull();
    expect(r.current?.coverage).toBeLessThan(0.9);
    expect(r.missingReason ?? '').toMatch(/coverage/i);
  });

  test('missing PRECTOTCORR variable is unsupported_variable, not a zero-rainfall result', () => {
    const [, tmax] = dryHotSeries();
    const r = evaluateRainfallAnomaly(input([tmax]));
    expect(r.status).toBe('unsupported_variable');
    expect(r.suggestedSeverity).toBeNull();
    expect(r.missingReason ?? '').toMatch(/PRECTOTCORR/);
  });

  test('year-wrapping window is an explicit invalid_window result', () => {
    const r = evaluateRainfallAnomaly(input(dryHotSeries(), { currentFrom: '2024-12-01', currentTo: '2024-02-28' }));
    expect(r.status).toBe('invalid_window');
    expect(r.suggestedSeverity).toBeNull();
  });
});

describe('heat-stress anomaly', () => {
  test('extreme hot window counts hot days, raises deltaC/z and a high triage band', () => {
    const r = evaluateHeatStress(input(dryHotSeries()));
    expect(r.status).toBe('ok');
    expect(r.hazardType).toBe('heat');
    expect(r.variables).toEqual(['T2M_MAX']);
    expect(r.current?.hotDays).toBeGreaterThanOrEqual(21);
    expect(r.current?.thresholdC).toBe(DEFAULT_HOT_DAY_THRESHOLD_C);
    expect(r.anomaly?.deltaC).toBeGreaterThan(5);
    expect(r.anomaly?.z).not.toBeNull();
    expect(r.anomaly!.z!).toBeGreaterThanOrEqual(1.8);
    expect(['warning', 'critical']).toContain(r.suggestedSeverity ?? '');
    expect(r.requiresReview).toBe(true);
    expect(r.limitations.join(' ')).toMatch(/not an official heatwave|generic agronomic/i);
  });

  test('mean temperature cannot substitute for daily maximum', () => {
    const [precip] = dryHotSeries();
    const meanOnly: PowerSeriesLike = { variable: 'T2M', unit: '°C', points: precip.points.map((p) => ({ date: p.date, value: 30 })) };
    const r = evaluateHeatStress(input([precip, meanOnly]));
    expect(r.status).toBe('unsupported_variable');
    expect(r.missingReason ?? '').toMatch(/T2M_MAX/);
    expect(r.suggestedSeverity).toBeNull();
  });

  test('evaluateClimateIndicators returns both, with heat unsupported but rainfall ok when Tmax absent', () => {
    const [precip] = dryHotSeries();
    const out = evaluateClimateIndicators(input([precip]));
    expect(out.rainfall.status).toBe('ok');
    expect(out.heat.status).toBe('unsupported_variable');
    expect(out.rainfall.suggestedSeverity).not.toBeNull();
    expect(out.heat.suggestedSeverity).toBeNull();
  });
});
