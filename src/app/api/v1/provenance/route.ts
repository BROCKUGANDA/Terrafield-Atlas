import { db } from '@/lib/db';
import { apiHandler, decodeCursor, encodeCursor, jsonResponse, paginationSchema } from '@/lib/api/helpers';
import { resolveTenantContext, visibleJobScope, visibleTrendScope } from '@/lib/tenancy';
import type { ApiRequestLog } from '@prisma/client';

/**
 * GET /api/v1/provenance?analysisId=&limit=&cursor=
 * Evidence ledger. Unattributed provider logs remain withheld because they can
 * contain private coordinates; tenant-attributed trends are cursor paginated.
 */
export const GET = apiHandler(async (req, { correlationId }) => {
  const query = paginationSchema(100, 20).parse(Object.fromEntries(new URL(req.url).searchParams.entries()));
  const context = await resolveTenantContext(req);
  const logs: ApiRequestLog[] = context.organizationId
    ? await db.apiRequestLog.findMany({ where: { organizationId: context.organizationId }, orderBy: { retrievedAt: 'desc' }, take: 100 })
    : [];
  const recentJobs = await db.processingJob.findMany({
    where: visibleJobScope(context),
    orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
    take: query.limit,
    select: {
      id: true, type: true, status: true, progressNote: true, correlationId: true,
      attempts: true, startedAt: true, finishedAt: true, enqueuedAt: true,
    },
  });
  const sources = await db.dataSource.findMany({ orderBy: { datasetName: 'asc' }, take: 500 });
  const recentTrends = await db.trendAnalysis.findMany({
    where: visibleTrendScope(context),
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: query.limit + 1,
    ...(query.cursor ? { cursor: { id: decodeCursor(query.cursor) }, skip: 1 } : {}),
    select: {
      id: true, variable: true, lat: true, lon: true, farmId: true,
      periodStart: true, periodEnd: true, sampleCount: true, method: true,
      direction: true, significant: true, ruleVersion: true, createdAt: true,
    },
  });
  const page = recentTrends.slice(0, query.limit);
  const nextCursor = recentTrends.length > query.limit ? encodeCursor(page[page.length - 1].id) : null;
  const okCount = logs.filter((log) => log.ok).length;
  const byProvider: Record<string, { total: number; ok: number; failed: number; lastStatus: number | null; lastRetrievedAt: string | null }> = {};
  for (const log of logs) {
    const provider = (byProvider[log.provider] ??= { total: 0, ok: 0, failed: 0, lastStatus: null, lastRetrievedAt: null });
    provider.total++;
    if (log.ok) provider.ok++; else provider.failed++;
    provider.lastStatus = log.status;
    provider.lastRetrievedAt = log.retrievedAt.toISOString();
  }

  return jsonResponse({
    summary: { requestsLogged: logs.length, ok: okCount, failed: logs.length - okCount, byProvider },
    requestLog: logs.map((log) => ({
      id: log.id, provider: log.provider, datasetId: log.datasetId, operation: log.operation,
      requestUrl: log.requestUrl, status: log.status, responseBytes: log.responseBytes,
      ok: log.ok, errorDetail: log.errorDetail, correlationId: log.correlationId, retrievedAt: log.retrievedAt,
    })),
    requestLogAvailable: context.organizationId !== null,
    requestLogUnavailable: context.organizationId
      ? null
      : { reason: 'Provider request logs are available only with explicit organization attribution; unattributed logs may contain private coordinates and are withheld.' },
    sources,
    privacyNote: 'Unattributed request logs are withheld because they can contain private coordinates. Job results expose only scoped status metadata, never parameters or provider payloads.',
    recentTrendAnalyses: page,
    recentJobs,
    recentJobsUnavailable: null,
    recentJobsScope: context.organizationId ? 'organization-and-public' : context.userId ? 'account-and-public' : 'public',
    nextCursor,
    correlationId,
    methodologyPointer: 'Trend engine r2: daily-to-monthly aggregation; only full calendar years wholly inside the requested period with all 12 usable months (≥20 valid days each) enter inference. Uncorrected Hirsch-Slack seasonal Mann-Kendall with elapsed-time Theil-Sen slopes and Sen-rank intervals; exact within-month one-year rank correlation is a reported limitation, not a seasonal Hamed-Rao correction. Significance requires ≥8 complete years and ≥8 observations per calendar month and uses Benjamini-Hochberg adjusted p-values.',
  }, { correlationId });
});
