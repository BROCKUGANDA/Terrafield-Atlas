import { db } from '@/lib/db';
import { apiHandler, decodeCursor, encodeCursor, jsonResponse, paginationSchema } from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';

export const GET = apiHandler(async (req, { correlationId }) => {
  const context = await resolveTenantContext(req);
  requirePermission(context, 'data.export');
  const query = paginationSchema(100, 50).parse(Object.fromEntries(new URL(req.url).searchParams.entries()));
  const rows = await db.rasterAsset.findMany({
    where: {
      ...(context.organizationId ? { organizationId: context.organizationId } : { ownerId: context.userId }),
      scanStatus: 'clean',
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: query.limit + 1,
    ...(query.cursor ? { cursor: { id: decodeCursor(query.cursor) }, skip: 1 } : {}),
  });
  const page = rows.slice(0, query.limit);
  return jsonResponse({
    assets: page.map((asset) => ({ ...asset, stats: JSON.parse(asset.statsJson), lineage: JSON.parse(asset.lineageJson) })),
    nextCursor: rows.length > query.limit ? encodeCursor(page[page.length - 1].id) : null,
  }, { correlationId });
});
