import { z } from 'zod';
import { db } from '@/lib/db';
import { apiHandler, clientKey, decodeCursor, encodeCursor, jsonResponse, paginationSchema, parseBody, rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects } from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { publicReportDto, reportCreateSchema, reportScope } from '../_domain';

export const GET = apiHandler(async (req, { correlationId }) => {
  const rl = await rateLimit(clientKey(req, 'community:reports:list'), { capacity: 60, refillPerMinute: 60 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, correlationId);
  const context = await resolveTenantContext(req);
  if (context.userId) requirePermission(context, 'community.read');
  const query = paginationSchema(100, 50).parse(Object.fromEntries(new URL(req.url).searchParams.entries()));
  const filters = z.object({ status: z.string().max(40).optional(), category: z.string().max(80).optional() }).parse(Object.fromEntries(new URL(req.url).searchParams.entries()));
  const rows = await db.communityReport.findMany({
    where: { ...reportScope(context, true), ...(filters.status ? { status: filters.status } : {}), ...(filters.category ? { category: filters.category } : {}) },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: query.limit + 1,
    ...(query.cursor ? { cursor: { id: decodeCursor(query.cursor) }, skip: 1 } : {}),
  });
  const page = rows.slice(0, query.limit);
  const reports = page.map((row) => {
    const privateAccess = context.userId !== null && (context.organizationId ? row.organizationId === context.organizationId : row.ownerId === context.userId && row.organizationId === null);
    return privateAccess ? row : publicReportDto(row);
  });
  return jsonResponse({ reports, count: reports.length, nextCursor: rows.length > query.limit ? encodeCursor(page.at(-1)!.id) : null }, { correlationId });
});

export const POST = apiHandler((req, { correlationId }) => withIdempotency(req, '/api/v1/community/reports', async (req, { userId }) => {
  const rl = await rateLimit(clientKey(req, 'community:reports:create'), { capacity: 20, refillPerMinute: 10 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, correlationId);
  const parsed = await parseBody(req, reportCreateSchema);
  if (!parsed.ok) return parsed.res;
  const body = parsed.data;
  const context = await resolveTenantContext(req);
  requirePermission(context, 'community.write');
  return {
    commit: async (tx) => {
      const report = await tx.communityReport.create({ data: {
        ownerId: userId, organizationId: context.organizationId,
        category: body.category, description: body.description, latitude: body.latitude, longitude: body.longitude,
        locationPrecision: body.locationPrecision, observedAt: body.observedAt, visibility: body.visibility,
        consentAt: new Date(), status: 'DRAFT', version: 1,
      } });
      await writeMutationEffects(tx, {
        actor: `account:${userId}`, action: 'community.report.create', targetId: report.id,
        detail: `status=DRAFT visibility=${body.visibility} precision=${body.locationPrecision}`,
        organizationId: context.organizationId, aggregateType: 'CommunityReport', aggregateId: report.id,
        eventType: 'community.report.created', payload: { reportId: report.id, status: report.status, visibility: report.visibility },
      });
      return jsonResponse({ report }, { status: 201, correlationId });
    },
  };
}));
