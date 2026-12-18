import { afterAll, beforeAll, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { encode } from 'next-auth/jwt';
import { NextRequest } from 'next/server';
import { createFetchMock } from './fetch-mock';
import { createPostgresTestDatabase, deployMigrations } from './postgres-test-database';

if (process.env.RASTER_UPLOAD_WORKER !== '1') {
  test('raster upload safety (isolated PostgreSQL and Redis)', () => {
    const result = spawnSync(process.execPath, ['test', './tests/raster-upload-safety.integration.ts'], {
      env: { ...process.env, RASTER_UPLOAD_WORKER: '1' },
      encoding: 'utf8',
      timeout: 180_000,
    });
    if (result.status !== 0) console.error(result.stdout, result.stderr);
    expect(result.status).toBe(0);
  }, 185_000);
} else {
  const database = await createPostgresTestDatabase('raster_upload');
  const __previousDatabaseUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = database.url;
  process.env.NEXTAUTH_SECRET = 'raster-upload-test-secret-not-production';
  process.env.NEXTAUTH_URL = 'https://raster-upload.example.test';
  process.env.RASTER_SERVICE_URL = 'http://raster-service.example.test';
  process.env.REDIS_KEY_PREFIX = `raster:${crypto.randomUUID()}:`;
  const setup = deployMigrations(database.url);
  if (setup.status !== 0) throw new Error(`${setup.stdout}\n${setup.stderr}`);

  const { db } = await import('@/lib/db');
  const { redisRuntime } = await import('@/lib/redis');
  const dataset = await import('@/app/api/v1/raster/dataset/route');
  const stats = await import('@/app/api/v1/raster/stats/route');
  const assets = await import('@/app/api/v1/raster/assets/route');
  const origin = process.env.NEXTAUTH_URL;
  const originalFetch = globalThis.fetch;
  let cookieA: string;
  let cookieB: string;
  let userA: string;
  let userB: string;
  let serviceCalls = 0;
  let serviceMode: 'clean' | 'pending' | 'rejected' | 'invalid-georef' = 'clean';

  const metadata = {
    width: 2,
    height: 2,
    crs: 'EPSG:4326',
    transform: [36, 1, 0.1, 0, -1, 0.1],
    bounds: [36, 0.8, 36.2, 1],
    nodata: -9999,
    resolution: [0.1, 0.1],
  };
  const statistics = {
    totalPixels: 4,
    validPixels: 3,
    validFraction: 0.75,
    minimum: 1,
    maximum: 3,
    mean: 2,
    standardDeviation: 1,
    percentiles: { '5': 1, '25': 1, '50': 2, '75': 3, '95': 3 },
  };

  globalThis.fetch = createFetchMock(async (_input, init) => {
    serviceCalls++;
    if (serviceMode === 'rejected') return new Response(JSON.stringify({ detail: 'rejected' }), { status: 422 });
    if (!(init?.body instanceof FormData)) throw new Error('expected multipart service request');
    const file = init.body.get('file');
    if (!(file instanceof File)) throw new Error('expected service file');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const inputSha256 = createHash('sha256').update(bytes).digest('hex');
    const selectedMetadata = serviceMode === 'invalid-georef'
      ? { ...metadata, transform: [0, 0, 0, 0, 0, 0] }
      : metadata;
    const datasetResult = file.name.toLowerCase().endsWith('.zip') || file.name.toLowerCase().endsWith('.nc');
    return Response.json({
      artifactRef: serviceMode === 'pending' ? `pending:${'a'.repeat(64)}` : `raster:${'a'.repeat(64)}`,
      artifactBytes: 500,
      artifactScan: serviceMode === 'pending'
        ? { status: 'pending', reason: 'scanner_not_configured' }
        : { status: 'clean', scanner: 'integration-scanner-contract', scannedAt: '2026-11-28T00:00:00.000Z' },
      metadata: {
        source: selectedMetadata,
        output: selectedMetadata,
        ...(datasetResult ? { dataset: { inputFormat: 'netcdf', variable: 'temperature', dimensions: ['lat', 'lon'], sourceAttributes: {} } } : {}),
      },
      statistics,
      lineage: {
        inputSha256,
        inputBytes: bytes.byteLength,
        band: 1,
        steps: [],
        processorVersion: 'terrafield-raster/2026.11',
        processedAt: '2026-11-28T00:00:00.000Z',
      },
      limitations: [],
    });
  });

  function multipart(filename: string, bytes: Uint8Array): Uint8Array<ArrayBuffer> {
    const encoder = new TextEncoder();
    const header = encoder.encode(`--raster-test\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: application/octet-stream\r\n\r\n`);
    const footer = encoder.encode('\r\n--raster-test--\r\n');
    const body = new Uint8Array(header.length + bytes.length + footer.length);
    body.set(header);
    body.set(bytes, header.length);
    body.set(footer, header.length + bytes.length);
    return body;
  }

  function request(path: string, cookie: string | undefined, bytes: Uint8Array<ArrayBuffer>, headers: Record<string, string> = {}): NextRequest {
    return new NextRequest(`${origin}/api/v1/${path}`, {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'multipart/form-data; boundary=raster-test',
        'x-forwarded-for': `raster-${crypto.randomUUID()}`,
        ...(cookie ? { cookie } : {}),
        ...headers,
      },
      body: bytes,
    });
  }

  const largeBytes = (magic: number[]) => {
    const bytes = new Uint8Array(256 * 1024);
    bytes.set(magic);
    return bytes;
  };

  beforeAll(async () => {
    await redisRuntime().ping();
    const a = await db.accountUser.create({ data: { email: 'raster-a@example.test', emailVerified: new Date() } });
    const b = await db.accountUser.create({ data: { email: 'raster-b@example.test', emailVerified: new Date() } });
    userA = a.id;
    userB = b.id;
    const token = async (id: string) => `__Secure-next-auth.session-token=${await encode({ token: { sub: id }, secret: process.env.NEXTAUTH_SECRET!, maxAge: 3600 })}`;
    cookieA = await token(a.id);
    cookieB = await token(b.id);
  });

  afterAll(async () => {
    globalThis.fetch = originalFetch;
    await db.$disconnect();
    await redisRuntime().close();
    if (__previousDatabaseUrl === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = __previousDatabaseUrl;
    await database.drop();
  });

  test('large legitimate dataset and raster requests bypass only the JSON body guard', async () => {
    const datasetResponse = await dataset.POST(request('raster/dataset', cookieA, multipart('sample.nc', largeBytes([0x43, 0x44, 0x46, 0x01]))));
    expect(datasetResponse.status, await datasetResponse.clone().text()).toBe(200);
    const statsResponse = await stats.POST(request('raster/stats', cookieA, multipart('sample.tif', largeBytes([0x49, 0x49, 0x2a, 0x00]))));
    expect(statsResponse.status, await statsResponse.clone().text()).toBe(200);
    expect(serviceCalls).toBe(2);
  });

  test('anonymous and declared-oversize uploads fail before provider work', async () => {
    const anonymous = await stats.POST(request('raster/stats', undefined, multipart('sample.tif', largeBytes([0x49, 0x49, 0x2a, 0x00]))));
    expect(anonymous.status).toBe(401);
    const oversized = await dataset.POST(request('raster/dataset', cookieA, multipart('sample.nc', largeBytes([0x43, 0x44, 0x46, 0x01])), { 'content-length': String(60 * 1024 * 1024) }));
    expect(oversized.status).toBe(413);
    expect(serviceCalls).toBe(2);
  });

  test('unscanned dataset persistence stays pending and unavailable', async () => {
    serviceMode = 'pending';
    const response = await dataset.POST(request('raster/dataset?persist=true', cookieA, multipart('sample.nc', largeBytes([0x43, 0x44, 0x46, 0x01]))));
    expect(response.status, await response.clone().text()).toBe(200);
    const body = await response.json();
    expect(body.rasterAsset).toMatchObject({ scanStatus: 'pending', available: false });
    const row = await db.rasterAsset.findUniqueOrThrow({ where: { id: body.rasterAsset.assetId } });
    expect(row).toMatchObject({ ownerId: userA, scanStatus: 'pending', scannedAt: null });
    const listed = await assets.GET(new NextRequest(`${origin}/api/v1/raster/assets`, { headers: { cookie: cookieA } }));
    expect((await listed.json()).assets).toEqual([]);
  });

  test('clean artifacts are tenant-scoped and invalid georeferencing is never persisted', async () => {
    serviceMode = 'clean';
    const bytes = largeBytes([0x49, 0x49, 0x2a, 0x00]);
    const responseA = await stats.POST(request('raster/stats?persist=true', cookieA, multipart('sample.tif', bytes)));
    expect(responseA.status, await responseA.clone().text()).toBe(200);
    const assetA = (await responseA.json()).rasterAsset;
    expect(assetA.available).toBe(true);
    const responseB = await stats.POST(request('raster/stats?persist=true', cookieB, multipart('sample.tif', bytes)));
    expect(responseB.status, await responseB.clone().text()).toBe(200);
    const assetB = (await responseB.json()).rasterAsset;
    expect(assetB.artifactRef).not.toBe(assetA.artifactRef);
    expect((await db.rasterAsset.findUniqueOrThrow({ where: { id: assetA.assetId } })).ownerId).toBe(userA);
    expect((await db.rasterAsset.findUniqueOrThrow({ where: { id: assetB.assetId } })).ownerId).toBe(userB);
    const listA = await assets.GET(new NextRequest(`${origin}/api/v1/raster/assets`, { headers: { cookie: cookieA } }));
    const listB = await assets.GET(new NextRequest(`${origin}/api/v1/raster/assets`, { headers: { cookie: cookieB } }));
    expect((await listA.json()).assets.map((asset: { id: string }) => asset.id)).toEqual([assetA.assetId]);
    expect((await listB.json()).assets.map((asset: { id: string }) => asset.id)).toEqual([assetB.assetId]);

    serviceMode = 'invalid-georef';
    const before = await db.rasterAsset.count();
    const invalid = await stats.POST(request('raster/stats?persist=true', cookieA, multipart('sample.tif', bytes)));
    expect(invalid.status).toBe(502);
    expect(await db.rasterAsset.count()).toBe(before);
    serviceMode = 'rejected';
    const rejected = await stats.POST(request('raster/stats?persist=true', cookieA, multipart('sample.tif', bytes)));
    expect(rejected.status).toBe(422);
    expect(await db.rasterAsset.count()).toBe(before);

  });
  test('feature and rate checks still run before upload parsing', async () => {
    const callsBeforeFeature = serviceCalls;
    await db.featureFlag.upsert({
      where: { key: 'raster.enabled' },
      create: { key: 'raster.enabled', description: 'test flag', enabled: false },
      update: { enabled: false },
    });
    try {
      const disabled = await stats.POST(request('raster/stats', cookieA, multipart('sample.tif', largeBytes([0x49, 0x49, 0x2a, 0x00]))));
      expect(disabled.status).toBe(404);
      expect(serviceCalls).toBe(callsBeforeFeature);
    } finally {
      await db.featureFlag.update({ where: { key: 'raster.enabled' }, data: { enabled: true } });
    }

    const callsBeforeRate = serviceCalls;
    const statuses: number[] = [];
    for (let index = 0; index < 7; index++) {
      const response = await stats.POST(request('raster/stats', cookieA, multipart('sample.tif', new Uint8Array([0x49, 0x49, 0x2a, 0x00])), { 'x-forwarded-for': 'raster-rate-limit-test' }));
      statuses.push(response.status);
    }
    expect(statuses.slice(0, 6)).not.toContain(429);
    expect(statuses[6]).toBe(429);
    expect(serviceCalls - callsBeforeRate).toBe(6);
  });
}
