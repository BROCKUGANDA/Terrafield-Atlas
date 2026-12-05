import { z } from 'zod';
import { db } from '@/lib/db';
import { apiHandler, decodeCursor, encodeCursor, jsonResponse, paginationSchema, parseBody } from '@/lib/api/helpers';
import { aggregateAnnual, analyzeTrend, applyTrendFdr } from '@/lib/stats/analyze';
import { rainfallMonthlyStats, thermalMonthlyStats } from '@/lib/ingest/power';
import { POWER_VARIABLES } from '@/lib/types';
import type { ObservationPoint, VariableKey } from '@/lib/types';
import type { ApiRequestLog } from '@prisma/client';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { recordUsage, withQuotaGuard } from '@/lib/commercial';

/**
 * POST /api/v1/reports
 * Compiles the full farm assessment report from REAL stored data only:
 * environmental history + trend results + soil + rotation comparison +
 * provenance references + methodology + honest limitation list.
 * The frontend renders it printable (browser print → PDF).
 */

const bodySchema = z.object({ farmId: z.string(), persist: z.boolean().default(false) });

export const GET = apiHandler(async (req, { correlationId }) => {
  const context = await resolveTenantContext(req);
  if (!context.userId) return jsonResponse({ reports: [] }, { correlationId });
  const query = paginationSchema(100, 50).parse(Object.fromEntries(new URL(req.url).searchParams.entries()));
  const rows = await db.reportRecord.findMany({
    where: context.organizationId ? { organizationId: context.organizationId } : { ownerId: context.userId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: query.limit + 1,
    ...(query.cursor ? { cursor: { id: decodeCursor(query.cursor) }, skip: 1 } : {}),
    select: { id: true, format: true, farmId: true, createdAt: true, farm: { select: { name: true } } },
  });
  const page = rows.slice(0, query.limit).map((row) => ({
    id: row.id,
    title: row.farm ? `${row.farm.name} — evidence assessment` : 'Evidence assessment',
    format: row.format,
    farmId: row.farmId,
    createdAt: row.createdAt,
  }));
  return jsonResponse({ reports: page, nextCursor: rows.length > query.limit ? encodeCursor(page[page.length - 1].id) : null }, { correlationId });
});

export const POST = apiHandler(async (req, { correlationId }) => {
  const parsed = await parseBody(req, bodySchema);
  if (!parsed.ok) return parsed.res;
  const { farmId } = parsed.data;
  const context = await resolveTenantContext(req);

  const farm = await db.farm.findUnique({
    where: { id: farmId },
    include: { soilTests: { orderBy: [{ source: 'asc' }, { measuredAt: 'desc' }] } },
  });
  if (!farm) {
    return jsonResponse({ error: { code: 'NOT_FOUND', message: `farm ${farmId} not found`, correlationId } }, { status: 404, correlationId });
  }

  const { centroidLat: lat, centroidLon: lon } = farm;

  const rows = await db.environmentalObservation.findMany({
    where: { lat, lon, ownerId: farm.ownerId, organizationId: farm.organizationId, ...(farm.ownerId ? { farmId } : {}) },
    orderBy: { obsDate: 'asc' },
  });
  const scenarios = await db.rotationScenario.findMany({
    where: { farmId },
    orderBy: { createdAt: 'desc' },
    take: 10,
  });

  // trends on stored data
  const byVar = new Map<string, ObservationPoint[]>();
  for (const r of rows) {
    const arr = byVar.get(r.variable) ?? [];
    arr.push({ date: r.obsDate.toISOString().slice(0, 10), value: r.value });
    byVar.set(r.variable, arr);
  }
  const periodStart = rows.length ? rows[0].obsDate.toISOString().slice(0, 10) : null;
  const periodEnd = rows.length ? rows[rows.length - 1].obsDate.toISOString().slice(0, 10) : null;
  const prelim = [...byVar.keys()].map((v) => {
    const meta = POWER_VARIABLES.find((m) => m.key === v)!;
    return analyzeTrend({
      variable: v as VariableKey, label: meta.label, unit: meta.unit,
      points: byVar.get(v)!, periodStart: periodStart ?? '', periodEnd: periodEnd ?? '',
    });
  });
  const trendResults = applyTrendFdr(prelim);
  const annual = Object.fromEntries(trendResults.map((r) => [r.variable, aggregateAnnual(r.variable, byVar.get(r.variable) ?? [])]));

  const scope = farm.ownerId ? farmId : undefined;
  const [rainfall, thermal] = await Promise.all([rainfallMonthlyStats(lat, lon, scope), thermalMonthlyStats(lat, lon, scope)]);

  const soil = farm.soilTests;
  const measured = soil.find((t) => t.source === 'laboratory') ?? soil.find((t) => t.source === 'farmer') ?? null;
  const soilgrids = soil.find((t) => t.source === 'soilgrids') ?? null;

  // Request logs are usable only when the farm and caller share an explicit
  // organization scope. Personal/public provider calls are unattributed and
  // may contain coordinates, so they are never implied as farm evidence.
  const authorizedOrganizationId = farm.organizationId && farm.organizationId === context.organizationId
    ? farm.organizationId
    : null;
  const requestLogs: ApiRequestLog[] = authorizedOrganizationId
    ? await db.apiRequestLog.findMany({
        where: { organizationId: authorizedOrganizationId },
        orderBy: { retrievedAt: 'desc' },
        take: 100,
      })
    : [];
  const provenanceUnavailable = requestLogs.length > 0
    ? null
    : {
        reason: authorizedOrganizationId
          ? 'No organization-attributed provider request logs are available for this report.'
          : 'Provider request logs are not attributable to this farm and caller, so private coordinates and request details are withheld.',
      };

  const report = {
    generatedAt: new Date().toISOString(),
    testedHypotheses: trendResults.filter((result) => result.pValue !== null).length,
    farm: {
      id: farm.id,
      name: farm.name,
      location: { lat, lon },
      country: farm.country,
      region: farm.region,
      areaHa: farm.areaHa,
      cropHistory: farm.cropHistory ? JSON.parse(farm.cropHistory) : [],
      notes: farm.notes,
    },
    environmentalRecord: {
      available: rows.length > 0,
      observationCount: rows.length,
      period: { start: periodStart, end: periodEnd },
      datasetVersions: [...new Set(rows.map((r) => r.datasetVersion))],
      sources: 'NASA POWER Daily API (MERRA-2), 0.5°×0.625° grid cell, LST time standard',
      climatology: rainfall ? { rainfallMonthlyMedianMm: rainfall.p50, years: rainfall.years } : null,
      thermal: thermal ? { meanMonthlyTemperatureC: thermal.meanT, years: thermal.years } : null,
    },
    trendAnalyses: trendResults.map((r) => ({
      variable: r.variable,
      label: r.label,
      unit: r.unit,
      direction: r.direction,
      significant: r.significant,
      slopePerYear: r.slopePerYear,
      ci: [r.ciLower, r.ciUpper],
      pValue: r.pValue,
      fdrAdjustedP: r.multipleTestingAdjustedP,
      sampleCount: r.sampleCount,
      method: r.method,
      minSampleSatisfied: r.minSampleSatisfied,
      interpretation: r.explanation.interpretation,
    })),
    annualSeries: annual,
    soilInformation: {
      measured: measured
        ? {
            source: measured.source,
            measuredAt: measured.measuredAt,
            ph: measured.ph, texture: measured.texture,
            organicCarbonPct: measured.organicCarbonPct,
            nitrogenMgKg: measured.nitrogenMgKg,
            phosphorusMgKg: measured.phosphorusMgKg,
            potassiumCmolKg: measured.potassiumCmolKg,
            notes: measured.notes,
          }
        : null,
      supplementaryModeled: soilgrids
        ? { source: 'SoilGrids v2.0 (modeled, 250 m grid — not an in-field measurement)', ph: soilgrids.ph, texture: soilgrids.texture, detail: soilgrids.sourceDetail }
        : null,
      note: 'Satellite soil-moisture estimates are never substituted for measured soil characteristics; they are reported separately in the environmental record.',
    },
    rotationScenarios: scenarios.map((s) => ({
      name: s.name,
      cropKeys: JSON.parse(s.cropKeys),
      ruleVersion: s.ruleVersion,
      overallScore: s.overallScore,
      confidence: s.confidence,
      incompatible: JSON.parse(s.incompatibleJson ?? '[]'),
      fullResult: JSON.parse(s.scoresJson),
      createdAt: s.createdAt,
    })),
    provenance: requestLogs.map((log) => ({
      id: log.id,
      provider: log.provider,
      datasetId: log.datasetId,
      operation: log.operation,
      status: log.status,
      ok: log.ok,
      latencyMs: log.latencyMs,
      retrievedAt: log.retrievedAt,
      requestUrl: log.requestUrl,
      correlationId: log.correlationId,
    })),
    provenanceScope: authorizedOrganizationId ? 'organization' as const : 'unavailable' as const,
    provenanceUnavailable,
    provenanceNote: authorizedOrganizationId
      ? 'Provider requests are attributed to the farm organization, not to an individual farm. Stored observations retain their dataset versions separately.'
      : 'No authorized provider-request ledger is attached. Environmental dataset versions come from the stored observations themselves.',
    methodology: {
      trendEngine:
        'Daily observations are aggregated to complete months (precipitation summed, others averaged). Trend inference uses only full calendar years inside the requested period with all 12 usable months, each requiring at least 20 valid days. Hirsch-Slack seasonal Mann-Kendall is uncorrected for serial correlation; slopes use elapsed-time Theil-Sen with Sen-rank 95% confidence intervals. An exact within-month one-year rank-correlation diagnostic is reported as a limitation, not used as an inexact seasonal Hamed-Rao correction. At least 8 complete years and 8 observations per calendar month are required before a significance claim; Benjamini-Hochberg adjusted p-values determine significance across tested variables.',
      rotationEngine:
        'Deterministic multi-criteria scoring over: family-sequence compatibility, legume N contribution, water-demand compatibility (FAO I&D Paper 33 ranges vs POWER rainfall climatology), seasonal thermal feasibility, nutrient-balance sequence rules, crop diversity, soil pH/texture suitability, staple presence, economics (honest not-assessed). Missing inputs remove criteria from scoring and reduce confidence instead of counting as zero. Rule citations: FAO 1979; FAO 2016; Karlen et al. 1994; FAO EcoCrop ranges.',
      honestyRules: [
        'No environmental correlation is ever presented as proof of agricultural causation.',
        'Missing data is never imputed; it is counted and surfaced.',
        'No yield or profit prediction is made anywhere in the product.',
        'Modeled SoilGrids values never silently substitute measured soil tests.',
        'Stored observations retain dataset versions; provider-request evidence is attached only when tenant attribution authorizes it.',
      ],
    },
    limitations: [
      'NASA POWER values are reanalysis grid-cell estimates (0.5°×0.625°, LST day boundaries), not farm microclimate.',
      'MOD13Q1 NDVI and SMAP L4 soil moisture are served as GIBS colormap visualizations; quantitative per-pixel series with QA flags require Earthdata credentials not configured in this deployment.',
      'VIIRS fire detections miss fires that start and end between the ~twice-daily overpasses, and clouds block detection.',
      'FIRMS reachability is not inferred by this report. Current provider reachability is shown separately in Evidence & Provenance and System Health from live probes.',
      'SoilGrids is a 250 m modeled surface; treat as indicative until a laboratory test confirms.',
      'The rotation engine compares documented requirements against evidence; it does not model local pest pressure, markets, labor, or varieties.',
    ],
  };

  if (parsed.data.persist) {
    if (!context.userId) return jsonResponse({ error: { code: 'AUTH_REQUIRED', message: 'sign in to persist a report', correlationId } }, { status: 401, correlationId });
    requirePermission(context, 'report.create');
    const stored = await withQuotaGuard(context, 'reports_per_month', async () => {
      const record = await db.reportRecord.create({
        data: {
          organizationId: context.organizationId ?? farm.organizationId,
          ownerId: context.userId,
          farmId: farm.id,
          title: `${farm.name} — evidence assessment`,
          format: 'json',
          contentJson: JSON.stringify(report),
          provenanceJson: JSON.stringify({ datasetVersions: report.environmentalRecord.datasetVersions, generatedAt: report.generatedAt, correlationId, methodology: report.methodology }),
        },
      });
      await recordUsage({ context, metric: 'reports_per_month', operationId: `report:${record.id}` });
      return record;
    });
    return jsonResponse({ ...report, reportId: stored.id, persisted: true }, { correlationId });
  }
  return jsonResponse(report, { correlationId });
});
