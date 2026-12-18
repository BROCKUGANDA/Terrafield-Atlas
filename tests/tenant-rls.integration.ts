import { afterAll, expect, test } from 'bun:test';
import { createEmptyPostgresTestDatabase, deployMigrations, enableTenantRlsTest } from './postgres-test-database';

/**
 * Verifies the production wiring: the tenant Prisma proxy (TENANT_DATABASE_URL)
 * switches request-scoped queries to the terrafield_app role, where PostgreSQL
 * RLS policies apply. `db` calls made without a tenant context (auth,
 * migrations, workers) keep the owner connection.
 */
const database = await createEmptyPostgresTestDatabase('tenant_proxy');
const __previousDatabaseUrl = process.env.DATABASE_URL;
process.env.DATABASE_URL = database.url;
const setup = deployMigrations(database.url);
if (setup.status !== 0) throw new Error(`${setup.stdout}\n${setup.stderr}`);
// This suite exists to prove tenant-proxy RLS, so opt in explicitly; relying
// on ambient TENANT_DATABASE_URL made the integration step silently degrade
// to owner-bypass when that variable was absent.
process.env.TENANT_RLS_TEST = '1';
await enableTenantRlsTest(database.url);

const { db, rawDb, withTenantContext } = await import('@/lib/db');
const suffix = crypto.randomUUID().slice(0, 8);

const owner = await rawDb.accountUser.create({ data: { email: `proxy-owner-${suffix}@example.test`, emailVerified: new Date() } });
const other = await rawDb.accountUser.create({ data: { email: `proxy-other-${suffix}@example.test`, emailVerified: new Date() } });
const organization = await rawDb.organization.create({ data: { name: 'Proxy Cooperative', slug: `proxy-${suffix}` } });
await rawDb.membership.create({ data: { organizationId: organization.id, userId: owner.id, role: 'owner' } });
const publicFarm = await rawDb.farm.create({ data: { name: `Public ${suffix}`, centroidLat: 0, centroidLon: 0 } });
const ownFarm = await rawDb.farm.create({ data: { ownerId: owner.id, name: `Own ${suffix}`, centroidLat: 1, centroidLon: 1 } });
const otherFarm = await rawDb.farm.create({ data: { ownerId: other.id, name: `Other ${suffix}`, centroidLat: 2, centroidLon: 2 } });
const orgFarm = await rawDb.farm.create({ data: { ownerId: owner.id, organizationId: organization.id, name: `Org ${suffix}`, centroidLat: 3, centroidLon: 3 } });
const ownField = await rawDb.field.create({ data: { farmId: ownFarm.id, ownerId: owner.id, name: 'Proxy own field', boundaryGeoJson: '{"type":"Polygon","coordinates":[]}' } });
const otherField = await rawDb.field.create({ data: { farmId: otherFarm.id, ownerId: other.id, name: 'Proxy other field', boundaryGeoJson: '{"type":"Polygon","coordinates":[]}' } });
const orgField = await rawDb.field.create({ data: { farmId: orgFarm.id, ownerId: owner.id, organizationId: organization.id, name: 'Proxy org field', boundaryGeoJson: '{"type":"Polygon","coordinates":[]}' } });
const ownActivity = await rawDb.farmActivity.create({ data: { farmId: ownFarm.id, ownerId: owner.id, type: 'observation', occurredAt: new Date(), notes: 'Own', clientMutationId: `proxy-activity-${suffix}`, createdById: owner.id } });
const otherActivity = await rawDb.farmActivity.create({ data: { farmId: otherFarm.id, ownerId: other.id, type: 'observation', occurredAt: new Date(), notes: 'Other', clientMutationId: `proxy-activity-other-${suffix}`, createdById: other.id } });
const ownMutation = await rawDb.offlineMutation.create({ data: { ownerId: owner.id, userId: owner.id, entityType: 'Field', entityId: ownField.id, clientMutationId: `proxy-mutation-${suffix}`, baseVersion: 1, operation: 'update', payloadJson: '{}', status: 'pending' } });
const otherMutation = await rawDb.offlineMutation.create({ data: { ownerId: other.id, userId: other.id, entityType: 'Field', entityId: otherField.id, clientMutationId: `proxy-mutation-other-${suffix}`, baseVersion: 1, operation: 'update', payloadJson: '{}', status: 'pending' } });
const periodStart = new Date('2026-01-01T00:00:00.000Z');
const periodEnd = new Date('2026-01-31T00:00:00.000Z');
const ownFood = await rawDb.foodSecurityAssessment.create({ data: { ownerId: owner.id, region: 'Own', periodStart, periodEnd, status: 'draft', marketSummaryJson: '{}', environmentalSummaryJson: '{}', limitationsJson: '{}' } });
const otherFood = await rawDb.foodSecurityAssessment.create({ data: { ownerId: other.id, region: 'Other', periodStart, periodEnd, status: 'draft', marketSummaryJson: '{}', environmentalSummaryJson: '{}', limitationsJson: '{}' } });
const ownWater = await rawDb.waterAssessment.create({ data: { ownerId: owner.id, region: 'Own', periodStart, periodEnd, productIdsJson: '[]', status: 'draft', procedureJson: '{}', limitationsJson: '{}' } });
const otherWater = await rawDb.waterAssessment.create({ data: { ownerId: other.id, region: 'Other', periodStart, periodEnd, productIdsJson: '[]', status: 'draft', procedureJson: '{}', limitationsJson: '{}' } });

const scopedContext = (userId: string | null, organizationId: string | null) => ({
  userId, organizationId, organizationName: null,
  role: organizationId ? 'owner' as const : 'personal' as const,
  permissions: organizationId ? ['farm.read', 'farm.write'] as const : ['farm.read', 'farm.write'] as const,
  isPlatformAdmin: false,
});

afterAll(async () => {
  await rawDb.$disconnect();
  await db.$disconnect().catch(() => undefined);
  if (__previousDatabaseUrl === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = __previousDatabaseUrl;
  await database.drop();
}, 30_000);

test('request-scoped reads run under RLS through the tenant proxy', async () => {
  const anonymous = await withTenantContext(scopedContext(null, null), async () => db.farm.findMany({ select: { id: true } }));
  const anonymousIds = anonymous.map((row) => row.id);
  expect(anonymousIds).toContain(publicFarm.id);
  expect(anonymousIds).not.toContain(ownFarm.id);
  expect(anonymousIds).not.toContain(otherFarm.id);
  expect(anonymousIds).not.toContain(orgFarm.id);

  const mine = await withTenantContext(scopedContext(owner.id, null), async () => db.farm.findMany({ select: { id: true } }));
  const mineIds = mine.map((row) => row.id);
  expect(mineIds).toContain(publicFarm.id);
  expect(mineIds).toContain(ownFarm.id);
  expect(mineIds).not.toContain(otherFarm.id);
  expect(mineIds).not.toContain(orgFarm.id);

  const orgRead = await withTenantContext(scopedContext(owner.id, organization.id), async () => db.farm.findMany({ select: { id: true } }));
  const orgIds = orgRead.map((row) => row.id);
  expect(orgIds).toContain(orgFarm.id);
  expect(orgIds).toContain(ownFarm.id);
  expect(orgIds).not.toContain(otherFarm.id);
}, 30_000);

test('new domain reads use the request tenant through the tenant proxy', async () => {
  const anonymous = await withTenantContext(scopedContext(null, null), async () => ({
    fields: await db.field.findMany({ select: { id: true } }),
    activities: await db.farmActivity.findMany({ select: { id: true } }),
    mutations: await db.offlineMutation.findMany({ select: { id: true } }),
    food: await db.foodSecurityAssessment.findMany({ select: { id: true } }),
    water: await db.waterAssessment.findMany({ select: { id: true } }),
  }));
  expect(anonymous.fields.map((row) => row.id)).not.toContain(ownField.id);
  expect(anonymous.activities.map((row) => row.id)).not.toContain(ownActivity.id);
  expect(anonymous.mutations.map((row) => row.id)).not.toContain(ownMutation.id);
  expect(anonymous.food.map((row) => row.id)).not.toContain(ownFood.id);
  expect(anonymous.water.map((row) => row.id)).not.toContain(ownWater.id);

  const mine = await withTenantContext(scopedContext(owner.id, null), async () => ({
    fields: await db.field.findMany({ select: { id: true } }),
    activities: await db.farmActivity.findMany({ select: { id: true } }),
    mutations: await db.offlineMutation.findMany({ select: { id: true } }),
    food: await db.foodSecurityAssessment.findMany({ select: { id: true } }),
    water: await db.waterAssessment.findMany({ select: { id: true } }),
  }));
  expect(mine.fields.map((row) => row.id)).toEqual(expect.arrayContaining([ownField.id]));
  expect(mine.fields.map((row) => row.id)).not.toContain(otherField.id);
  expect(mine.activities.map((row) => row.id)).toEqual(expect.arrayContaining([ownActivity.id]));
  expect(mine.activities.map((row) => row.id)).not.toContain(otherActivity.id);
  expect(mine.mutations.map((row) => row.id)).toEqual(expect.arrayContaining([ownMutation.id]));
  expect(mine.mutations.map((row) => row.id)).not.toContain(otherMutation.id);
  expect(mine.food.map((row) => row.id)).toEqual(expect.arrayContaining([ownFood.id]));
  expect(mine.food.map((row) => row.id)).not.toContain(otherFood.id);
  expect(mine.water.map((row) => row.id)).toEqual(expect.arrayContaining([ownWater.id]));
  expect(mine.water.map((row) => row.id)).not.toContain(otherWater.id);

  const organizationFields = await withTenantContext(scopedContext(owner.id, organization.id), async () => db.field.findMany({ select: { id: true } }));
  expect(organizationFields.map((row) => row.id)).toContain(orgField.id);
  expect(organizationFields.map((row) => row.id)).not.toContain(otherField.id);
}, 30_000);

test('cross-tenant writes affect zero rows through the tenant proxy', async () => {
  const result = await withTenantContext(scopedContext(owner.id, null), async () =>
    db.farm.updateMany({ where: { id: otherFarm.id }, data: { name: 'hijacked' } }));
  expect(result.count).toBe(0);
  const untouched = await rawDb.farm.findUniqueOrThrow({ where: { id: otherFarm.id } });
  expect(untouched.name).toBe(`Other ${suffix}`);
}, 30_000);

test('owner-path calls without context keep full access for workers and auth', async () => {
  const all = await db.farm.findMany({ select: { id: true } });
  const ids = all.map((row) => row.id);
  expect(ids).toContain(publicFarm.id);
  expect(ids).toContain(ownFarm.id);
  expect(ids).toContain(otherFarm.id);
  expect(ids).toContain(orgFarm.id);
});
