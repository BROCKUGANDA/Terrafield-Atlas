import { z } from 'zod';
import { db } from '@/lib/db';
import {
  apiHandler, clientKey, decodeCursor, encodeCursor, jsonResponse,
  paginationSchema, parseBody, rateLimit, rateLimitResponse, withIdempotency, writeMutationEffects,
} from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { RESTORATION_STATUSES, restorationCreateSchema, restorationReadScope, serializeRestorationProject } from '@/lib/food-water/restoration';

const querySchema = paginationSchema(100, 50).extend({
  region: z.string().trim().min(1).max(160).optional(),
  status: z.enum(RESTORATION_STATUSES).optional(),
});

export const GET = apiHandler(async (req, { correlationId }) => {
  const limit = await rateLimit(clientKey(req, 'ecosystems:list'), { capacity: 60, refillPerMinute: 60 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const query = querySchema.parse(Object.fromEntries(new URL(req.url).searchParams.entries()));
  const context = await resolveTenantContext(req);
  requirePermission(context, 'ecosystem.write');
  const cursor = query.cursor ? decodeCursor(query.cursor) : null;
  const rows = await db.restorationProject.findMany({
    where: {
      ...restorationReadScope(context),
      ...(query.region ? { region: query.region } : {}),
      ...(query.status ? { status: query.status } : {}),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: query.limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const page = rows.slice(0, query.limit);
  return jsonResponse({
    projects: page.map(serializeRestorationProject),
    count: page.length,
    nextCursor: rows.length > query.limit ? encodeCursor(page.at(-1)!.id) : null,
  }, { correlationId });
});

export const POST = apiHandler((req, { correlationId }) => withIdempotency(req, '/api/v1/ecosystems/restoration', async (req, { userId }) => {
  const limit = await rateLimit(clientKey(req, 'ecosystems:create'), { capacity: 20, refillPerMinute: 10 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSec, correlationId);
  const context = await resolveTenantContext(req);
  requirePermission(context, 'ecosystem.write');
  const parsed = await parseBody(req, restorationCreateSchema);
  if (!parsed.ok) return parsed.res;
  const fields = parsed.data;
  return {
    commit: async (tx) => {
      const project = await tx.restorationProject.create({ data: {
        ownerId: userId,
        organizationId: context.organizationId,
        name: fields.name,
        region: fields.region,
        description: fields.description,
        geometryGeoJson: fields.geometry ? JSON.stringify(fields.geometry) : null,
        status: 'proposed',
      } });
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'ecosystem.project.create',
        targetId: project.id,
        organizationId: context.organizationId,
        aggregateType: 'RestorationProject',
        aggregateId: project.id,
        eventType: 'ecosystem.project.created',
        payload: { name: fields.name, region: fields.region, status: 'proposed' },
      });
      return jsonResponse({ project: serializeRestorationProject(project) }, { status: 201, correlationId });
    },
  };
}));
