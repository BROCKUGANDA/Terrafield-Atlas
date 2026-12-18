import { afterAll, beforeAll, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { encode } from 'next-auth/jwt';
import { NextRequest } from 'next/server';
import { createPostgresTestDatabase, deployMigrations, enableTenantRlsTest } from './postgres-test-database';

if (process.env.TERRAFIELD_FIELD_OFFLINE_WORKER !== '1') {
  test('field/activity/offline integration tests (provisioned PostgreSQL and Redis)', () => {
    const result = spawnSync(process.execPath, ['test', './tests/field-offline.integration.ts'], {
      env: { ...process.env, TERRAFIELD_FIELD_OFFLINE_WORKER: '1' },
      encoding: 'utf8',
      timeout: 180_000,
    });
    if (result.status !== 0) console.error(result.stdout, result.stderr);
    expect(result.status).toBe(0);
  }, 185_000);
} else {
  const suffix = crypto.randomUUID().slice(0, 8);
  const provisionedUrl = process.env.TEST_DATABASE_URL;
  const database = provisionedUrl
    ? { url: provisionedUrl, drop: async () => undefined }
    : await createPostgresTestDatabase('field_offline');
  const __previousDatabaseUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = database.url;
  process.env.NEXTAUTH_SECRET = 'field-offline-test-secret-not-production';
  process.env.NEXTAUTH_URL = 'https://field-offline.example.test';
  process.env.WATCH_SCHEDULER_OFF = '1';
  process.env.DIGEST_PUSH_OFF = '1';
  process.env.DIGEST_WEBHOOK_OFF = '1';
  process.env.DIGEST_EMAIL_OFF = '1';
  process.env.REDIS_KEY_PREFIX ??= `field-offline:${suffix}:`;
  const setup = deployMigrations(database.url);
  if (setup.status !== 0) throw new Error(`${setup.stdout}\n${setup.stderr}`);
  await enableTenantRlsTest(database.url);
  // Dynamic imports intentionally defer Prisma/route module initialization until the isolated test database env is installed.

  const { db } = await import('@/lib/db');
  const { redisRuntime } = await import('@/lib/redis');
  const fields = await import('@/app/api/v1/fields/route');
  const fieldDetail = await import('@/app/api/v1/fields/[id]/route');
  const activities = await import('@/app/api/v1/activities/route');
  const activityDetail = await import('@/app/api/v1/activities/[id]/route');
  const enqueue = await import('@/app/api/v1/sync/enqueue/route');
  const replay = await import('@/app/api/v1/sync/replay/route');
  const queue = await import('@/app/api/v1/sync/mutations/route');
  const mutationDetail = await import('@/app/api/v1/sync/mutations/[id]/route');

  const origin = process.env.NEXTAUTH_URL!;
  const ctx = <T extends Record<string, string> = Record<string, string>>(params: T = {} as T) => ({ params: Promise.resolve(params) });
  let sequence = 0;
  const request = (
    path: string,
    method = 'GET',
    cookie?: string,
    body?: unknown,
    options: { key?: string; headers?: Record<string, string> } = {},
  ) => new NextRequest(`${origin}/api/v1/${path}`, {
    method,
    headers: {
      origin,
      'content-type': 'application/json',
      'x-forwarded-for': `field-offline-${sequence++}`,
      ...(cookie ? { cookie } : {}),
      ...(options.key ? { 'idempotency-key': options.key } : method === 'GET' ? {} : { 'idempotency-key': `test-${suffix}-${sequence}` }),
      ...options.headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

  let cookieA: string;
  let cookieB: string;
  let userA: string;
  let userB: string;
  let farmA: string;
  let farmB: string;

  beforeAll(async () => {
    await redisRuntime().ping();
    const a = await db.accountUser.create({ data: { email: `a-${suffix}@field-offline.test`, emailVerified: new Date() } });
    const b = await db.accountUser.create({ data: { email: `b-${suffix}@field-offline.test`, emailVerified: new Date() } });
    userA = a.id;
    userB = b.id;
    farmA = (await db.farm.create({ data: { ownerId: a.id, name: 'Farm A', centroidLat: 0, centroidLon: 0 } })).id;
    farmB = (await db.farm.create({ data: { ownerId: b.id, name: 'Farm B', centroidLat: 1, centroidLon: 1 } })).id;
    const token = async (id: string) => `__Secure-next-auth.session-token=${await encode({ token: { sub: id }, secret: process.env.NEXTAUTH_SECRET!, maxAge: 3600 })}`;
    cookieA = await token(a.id);
    cookieB = await token(b.id);
  });

  afterAll(async () => {
    await db.$disconnect();
    await redisRuntime().close();
    if (__previousDatabaseUrl === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = __previousDatabaseUrl;
    await database.drop();
  });

  const boundary = JSON.stringify({ type: 'MultiPolygon', coordinates: [
    [[[0, 0], [0.001, 0], [0.001, 0.001], [0, 0.001], [0, 0]]],
    [[[0.01, 0.01], [0.011, 0.01], [0.011, 0.011], [0.01, 0.011], [0.01, 0.01]]],
  ] });

  test('field CRUD validates geometry, computes area and preserves the submitted boundary', async () => {
    const malformed = await fields.POST(request('fields', 'POST', cookieA, {
      farmId: farmA, name: 'Broken field', boundaryGeoJson: JSON.stringify({ type: 'Polygon', coordinates: [] }),
    }), ctx());
    expect(malformed.status).toBe(400);

    const createdResponse = await fields.POST(request('fields', 'POST', cookieA, {
      farmId: farmA, name: 'Valid multi-field', boundaryGeoJson: boundary, cropKey: 'maize',
    }), ctx());
    expect(createdResponse.status, await createdResponse.clone().text()).toBe(201);
    const created = await createdResponse.json();
    expect(created.field.boundaryGeoJson).toBe(boundary);
    expect(created.field.areaHa).toBeGreaterThan(2);
    expect(created.field.version).toBe(1);

    const detail = await fieldDetail.GET(request(`fields/${created.field.id}`, 'GET', cookieA), ctx({ id: created.field.id }));
    expect(detail.status).toBe(200);
    const patched = await fieldDetail.PATCH(request(`fields/${created.field.id}`, 'PATCH', cookieA, {
      name: 'Renamed field', baseVersion: 1,
    }), ctx({ id: created.field.id }));
    expect(patched.status).toBe(200);
    expect((await patched.json()).field.version).toBe(2);
    const stale = await fieldDetail.PATCH(request(`fields/${created.field.id}`, 'PATCH', cookieA, {
      notes: 'stale', baseVersion: 1,
    }), ctx({ id: created.field.id }));
    expect(stale.status).toBe(409);
    const deleted = await fieldDetail.DELETE(request(`fields/${created.field.id}`, 'DELETE', cookieA), ctx({ id: created.field.id }));
    expect(deleted.status).toBe(200);
  });

  test('activity creation is idempotent by clientMutationId and supports update/delete', async () => {
    const clientMutationId = `activity-${suffix}`;
    const body = { farmId: farmA, type: 'observation', occurredAt: '2026-11-28T08:00:00.000Z', notes: 'Scouted north block', clientMutationId };
    const first = await activities.POST(request('activities', 'POST', cookieA, body, { key: `activity-key-${suffix}-a` }), ctx());
    expect(first.status).toBe(201);
    const activity = (await first.json()).activity;
    const duplicate = await activities.POST(request('activities', 'POST', cookieA, body, { key: `activity-key-${suffix}-b` }), ctx());
    expect(duplicate.status).toBe(200);
    expect((await duplicate.json()).activity.id).toBe(activity.id);
    expect(await db.farmActivity.count({ where: { clientMutationId } })).toBe(1);

    const patched = await activityDetail.PATCH(request(`activities/${activity.id}`, 'PATCH', cookieA, { notes: 'Scouted and photographed', baseVersion: 1 }), ctx({ id: activity.id }));
    expect(patched.status).toBe(200);
    expect((await patched.json()).activity.version).toBe(2);
    const deleted = await activityDetail.DELETE(request(`activities/${activity.id}`, 'DELETE', cookieA), ctx({ id: activity.id }));
    expect(deleted.status).toBe(200);
  });

  test('offline create enqueue and duplicate replay produce one activity', async () => {
    const clientMutationId = `offline-create-${suffix}`;
    const input = {
      entityType: 'FarmActivity', entityId: `local-activity-${suffix}`, clientMutationId,
      baseVersion: 0, operation: 'create',
      payload: { farmId: farmA, type: 'irrigation', occurredAt: '2026-11-28T09:00:00.000Z', notes: 'Offline irrigation record' },
    };
    const queued = await enqueue.POST(request('sync/enqueue', 'POST', cookieA, input, { key: `enqueue-${suffix}-a` }), ctx());
    expect(queued.status, await queued.clone().text()).toBe(202);
    const mutation = (await queued.json()).mutation;
    const duplicate = await enqueue.POST(request('sync/enqueue', 'POST', cookieA, input, { key: `enqueue-${suffix}-b` }), ctx());
    expect(duplicate.status).toBe(200);
    expect((await duplicate.json()).mutation.id).toBe(mutation.id);

    const firstReplay = await replay.POST(request('sync/replay', 'POST', cookieA, { clientMutationId }), ctx());
    expect(firstReplay.status, await firstReplay.clone().text()).toBe(200);
    const secondReplay = await replay.POST(request('sync/replay', 'POST', cookieA, { clientMutationId }), ctx());
    expect(secondReplay.status).toBe(200);
    expect((await secondReplay.json()).replayed).toBe(true);
    expect(await db.farmActivity.count({ where: { clientMutationId } })).toBe(1);
    const listed = await queue.GET(request('sync/mutations', 'GET', cookieA), ctx());
    expect(listed.status).toBe(200);
    expect((await listed.json()).lastSync).not.toBeNull();
  });

  test('stale offline update conflicts without overwrite and resolves after refetch', async () => {
    const createdResponse = await fields.POST(request('fields', 'POST', cookieA, {
      farmId: farmA, name: 'Conflict field', boundaryGeoJson: JSON.stringify({ type: 'Polygon', coordinates: [[[0, 0], [0.001, 0], [0.001, 0.001], [0, 0.001], [0, 0]]] }),
    }), ctx());
    const field = (await createdResponse.json()).field;
    const serverUpdate = await fieldDetail.PATCH(request(`fields/${field.id}`, 'PATCH', cookieA, { name: 'Current server name', baseVersion: 1 }), ctx({ id: field.id }));
    expect(serverUpdate.status).toBe(200);

    const clientMutationId = `offline-update-${suffix}`;
    const input = {
      entityType: 'Field', entityId: field.id, clientMutationId, baseVersion: 1, operation: 'update',
      payload: { name: 'Intentional offline name' },
    };
    const queued = await enqueue.POST(request('sync/enqueue', 'POST', cookieA, input), ctx());
    expect(queued.status).toBe(202);
    const mutation = (await queued.json()).mutation;
    const conflict = await replay.POST(request('sync/replay', 'POST', cookieA, { clientMutationId }), ctx());
    expect(conflict.status).toBe(409);
    expect((await conflict.json()).error.details.currentVersion).toBe(2);
    expect((await db.field.findUniqueOrThrow({ where: { id: field.id } })).name).toBe('Current server name');

    const resolved = await mutationDetail.PATCH(request(`sync/mutations/${mutation.id}`, 'PATCH', cookieA, { baseVersion: 2 }), ctx({ id: mutation.id }));
    expect(resolved.status).toBe(200);
    const replayed = await replay.POST(request('sync/replay', 'POST', cookieA, { clientMutationId }), ctx());
    expect(replayed.status).toBe(200);
    const updated = await db.field.findUniqueOrThrow({ where: { id: field.id } });
    expect(updated.name).toBe('Intentional offline name');
    expect(updated.version).toBe(3);
    const duplicateReplay = await replay.POST(request('sync/replay', 'POST', cookieA, { clientMutationId }), ctx());
    expect(duplicateReplay.status).toBe(200);
    expect((await db.field.findUniqueOrThrow({ where: { id: field.id } })).version).toBe(3);
  });

  test('cross-tenant enqueue, activity creation and replay are denied', async () => {
    const field = await db.field.create({ data: {
      ownerId: userA, farmId: farmA, name: 'Private A field', areaHa: 1,
      boundaryGeoJson: JSON.stringify({ type: 'Polygon', coordinates: [[[0, 0], [0.001, 0], [0.001, 0.001], [0, 0.001], [0, 0]]] }),
    } });
    const crossTenantEnqueue = await enqueue.POST(request('sync/enqueue', 'POST', cookieB, {
      entityType: 'Field', entityId: field.id, clientMutationId: `cross-enqueue-${suffix}`,
      baseVersion: 1, operation: 'update', payload: { name: 'Stolen' },
    }), ctx());
    expect(crossTenantEnqueue.status).toBe(404);

    const crossTenantActivity = await activities.POST(request('activities', 'POST', cookieB, {
      farmId: farmA, type: 'observation', occurredAt: '2026-11-28T10:00:00.000Z', notes: 'Stolen', clientMutationId: `cross-activity-${suffix}`,
    }), ctx());
    expect(crossTenantActivity.status).toBe(404);

    const ownMutation = await db.offlineMutation.create({ data: {
      ownerId: userA, userId: userA, entityType: 'Field', entityId: field.id,
      clientMutationId: `cross-replay-${suffix}`, baseVersion: 1, operation: 'update', payloadJson: JSON.stringify({ name: 'Offline A' }),
    } });
    const crossTenantReplay = await replay.POST(request('sync/replay', 'POST', cookieB, { clientMutationId: ownMutation.clientMutationId }), ctx());
    expect(crossTenantReplay.status).toBe(404);
    expect((await db.field.findUniqueOrThrow({ where: { id: field.id } })).name).toBe('Private A field');
    expect(farmB).not.toBe(farmA);
    expect(userB).not.toBe(userA);
  });
}
