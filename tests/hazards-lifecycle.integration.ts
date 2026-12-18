import { afterAll, beforeAll, expect, spyOn, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { encode } from 'next-auth/jwt';
import { NextRequest } from 'next/server';
import { createPostgresTestDatabase, deployMigrations, enableTenantRlsTest } from './postgres-test-database';
import { createAssessmentSchema, HAZARD_TYPES } from '@/lib/hazards/contracts';

if (process.env.TERRAFIELD_HAZARD_WORKER !== '1') {
  test('Hazard lifecycle integration tests (isolated PostgreSQL)', () => {
    const result = spawnSync(process.execPath, ['test', './tests/hazards-lifecycle.integration.ts'], {
      env: { ...process.env, TERRAFIELD_HAZARD_WORKER: '1' },
      encoding: 'utf8',
      timeout: 180_000,
    });
    if (result.status !== 0) console.error(result.stdout, result.stderr);
    expect(result.status).toBe(0);
  }, 185_000);
} else {
  const database = await createPostgresTestDatabase('hazard_lifecycle');
  const __previousDatabaseUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = database.url;
  process.env.NEXTAUTH_SECRET = 'hazard-lifecycle-test-secret-not-production';
  process.env.NEXTAUTH_URL = 'https://hazards.example.test';
  process.env.WATCH_SCHEDULER_OFF = '1';
  process.env.DIGEST_PUSH_OFF = '1';
  process.env.DIGEST_WEBHOOK_OFF = '1';
  process.env.DIGEST_EMAIL_OFF = '1';
  const setup = deployMigrations(database.url);
  if (setup.status !== 0) throw new Error(`${setup.stdout}\n${setup.stderr}`);
  await enableTenantRlsTest(database.url);

  // Load after DATABASE_URL is replaced so the tenant client binds to the isolated schema.
  const { db } = await import('@/lib/db');
  const { redisRuntime } = await import('@/lib/redis');
  const hazards = await import('@/app/api/v1/hazards/route');
  const hazardDetail = await import('@/app/api/v1/hazards/[id]/route');
  const review = await import('@/app/api/v1/hazards/[id]/review/route');
  const publish = await import('@/app/api/v1/hazards/[id]/publish/route');
  const alerts = await import('@/app/api/v1/alerts/route');
  const acknowledge = await import('@/app/api/v1/alerts/[id]/acknowledge/route');
  const close = await import('@/app/api/v1/alerts/[id]/close/route');
  const deliveries = await import('@/app/api/v1/alerts/[id]/deliveries/route');

  const origin = process.env.NEXTAUTH_URL!;
  const ctx = <T extends Record<string, string> = Record<string, string>>(params: T = {} as T) => ({ params: Promise.resolve(params) });
  let sequence = 0;
  const request = (path: string, method = 'GET', cookie?: string, body?: unknown, key = `hazard-${++sequence}`) => new NextRequest(`${origin}/api/v1/${path}`, {
    method,
    headers: {
      origin,
      'content-type': 'application/json',
      'x-forwarded-for': `hazard-${sequence}`,
      ...(cookie ? { cookie } : {}),
      ...(method === 'GET' ? {} : { 'idempotency-key': key }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

  let organizationId: string;
  let cookieReviewer: string;
  let cookieViewer: string;
  let cookieAcknowledger: string;
  let cookieOutsider: string;
  let reviewerId: string;
  let acknowledgerId: string;
  let detectionId: string;
  let rateLimit: { mockRestore(): void };

  const evidenceFields = {
    hazardType: 'fire' as const,
    severity: 'warning' as const,
    latitude: -0.28,
    longitude: 36.07,
    observedFrom: '2026-11-20T10:00:00.000Z',
    observedTo: '2026-11-20T11:00:00.000Z',
    methodVersion: 'field-review-v1',
    evidence: [{
      kind: 'fire_detection' as const,
      source: 'NASA FIRMS VIIRS',
      reference: '',
      observedAt: '2026-11-20T10:15:00.000Z',
    }],
    limitations: ['Single thermal anomaly; ground confirmation is still required.'],
    confidence: { level: 'moderate' as const, score: 0.62, rationale: 'Provider detection with limited spatial context.' },
  };

  beforeAll(async () => {
    rateLimit = spyOn(redisRuntime(), 'tokenBucket').mockResolvedValue({ allowed: true, remaining: 100, retryAfterSec: 0 });
    const reviewer = await db.accountUser.create({ data: { email: 'reviewer@hazards.test', emailVerified: new Date() } });
    const viewer = await db.accountUser.create({ data: { email: 'viewer@hazards.test', emailVerified: new Date() } });
    const acknowledger = await db.accountUser.create({ data: { email: 'acknowledger@hazards.test', emailVerified: new Date() } });
    const outsider = await db.accountUser.create({ data: { email: 'outsider@hazards.test', emailVerified: new Date() } });
    reviewerId = reviewer.id;
    acknowledgerId = acknowledger.id;
    const organization = await db.organization.create({ data: { name: 'Hazard test organization', slug: `hazards-${crypto.randomUUID()}` } });
    organizationId = organization.id;
    await db.membership.createMany({ data: [
      { organizationId, userId: reviewer.id, role: 'analyst', status: 'active' },
      { organizationId, userId: viewer.id, role: 'viewer', status: 'active' },
      { organizationId, userId: acknowledger.id, role: 'field_officer', status: 'active' },
    ] });
    const token = async (id: string) => `__Secure-next-auth.session-token=${await encode({ token: { sub: id }, secret: process.env.NEXTAUTH_SECRET!, maxAge: 3600 })}`;
    cookieReviewer = await token(reviewer.id);
    cookieViewer = await token(viewer.id);
    cookieAcknowledger = await token(acknowledger.id);
    cookieOutsider = await token(outsider.id);
    const detection = await db.fireObservation.create({ data: {
      regionKey: 'hazard-test', obsDate: new Date('2026-11-20T00:00:00.000Z'), latitude: -0.28, longitude: 36.07,
      confidence: 'n', satellite: 'Suomi-NPP', sensor: 'VIIRS_SNPP', dayNight: 'D', acqTime: '1015', uid: `hazard-${crypto.randomUUID()}`,
      sourceProvider: 'NASA FIRMS',
    } });
    detectionId = detection.id;
  });

  afterAll(async () => {
    rateLimit.mockRestore();
    await db.$disconnect();
    if (__previousDatabaseUrl === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = __previousDatabaseUrl;
    await database.drop();
  });

  test('all contract hazard types are accepted only with complete supplied evidence', () => {
    for (const hazardType of HAZARD_TYPES) {
      const parsed = createAssessmentSchema.safeParse({
        ...evidenceFields,
        hazardType,
        evidence: hazardType === 'fire' ? [{ ...evidenceFields.evidence[0], reference: detectionId }] : [{
          kind: 'field_observation', source: 'District field office', reference: `field-record-${hazardType}`, observedAt: evidenceFields.observedFrom,
        }],
      });
      expect(parsed.success).toBe(true);
    }
    expect(createAssessmentSchema.safeParse({ ...evidenceFields, evidence: [] }).success).toBe(false);
    expect(createAssessmentSchema.safeParse({ ...evidenceFields, limitations: [] }).success).toBe(false);
    expect(createAssessmentSchema.safeParse({ ...evidenceFields, methodVersion: '' }).success).toBe(false);
    expect(createAssessmentSchema.safeParse({ ...evidenceFields, confidence: undefined }).success).toBe(false);
  });

  test('authentic fire evidence becomes a reviewed, published assessment with pending deliveries and authenticated acknowledgement', async () => {
    const orgHeader = { 'x-terrafield-organization': organizationId };
    const orgRequest = (path: string, method: string, cookie: string, body?: unknown, key?: string) => new NextRequest(`${origin}/api/v1/${path}`, {
      method,
      headers: { origin, 'content-type': 'application/json', cookie, ...orgHeader, 'idempotency-key': key ?? `hazard-${++sequence}` },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const before = await db.hazardAssessment.count({ where: { organizationId } });
    const createdResponse = await hazards.POST(orgRequest('hazards', 'POST', cookieReviewer, { ...evidenceFields, evidence: [{ ...evidenceFields.evidence[0], reference: detectionId }] }), ctx());
    expect(createdResponse.status, await createdResponse.clone().text()).toBe(201);
    const created = (await createdResponse.json()).assessment;
    expect(created.status).toBe('draft');
    expect(created.evidence[0].reference).toBe(detectionId);
    expect(await db.hazardAssessment.count({ where: { organizationId } })).toBe(before + 1);
    expect(await db.intelligenceAlert.count({ where: { assessmentId: created.id } })).toBe(0);

    const invalidFire = await hazards.POST(orgRequest('hazards', 'POST', cookieReviewer, { ...evidenceFields, evidence: [{ ...evidenceFields.evidence[0], reference: 'fabricated-detection' }] }), ctx());
    expect(invalidFire.status).toBe(400);
    expect(await invalidFire.json()).toMatchObject({ error: { code: 'INVALID_EVIDENCE' } });

    const reviewedResponse = await review.POST(orgRequest(`hazards/${created.id}/review`, 'POST', cookieReviewer, { note: 'Source identity and detection window checked.' }), ctx({ id: created.id }));
    expect(reviewedResponse.status, await reviewedResponse.clone().text()).toBe(200);
    expect((await reviewedResponse.json()).assessment).toMatchObject({ status: 'review', reviewerId });

    const unauthorized = await publish.POST(orgRequest(`hazards/${created.id}/publish`, 'POST', cookieViewer, {}), ctx({ id: created.id }));
    expect(unauthorized.status).toBe(403);
    expect((await db.hazardAssessment.findUniqueOrThrow({ where: { id: created.id } })).status).toBe('review');

    const publishedResponse = await publish.POST(orgRequest(`hazards/${created.id}/publish`, 'POST', cookieReviewer, { note: 'Explicit reviewer publication.' }), ctx({ id: created.id }));
    expect(publishedResponse.status, await publishedResponse.clone().text()).toBe(200);
    expect((await publishedResponse.json()).assessment.publishedAt).toEqual(expect.any(String));
    expect((await hazardDetail.GET(request(`hazards/${created.id}`), ctx({ id: created.id }))).status).toBe(200);
    const publishedEdit = await hazardDetail.PATCH(orgRequest(`hazards/${created.id}`, 'PATCH', cookieReviewer, { severity: 'critical' }), ctx({ id: created.id }));
    expect(publishedEdit.status).toBe(409);


    const issuedResponse = await alerts.POST(orgRequest('alerts', 'POST', cookieReviewer, { assessmentId: created.id, channels: ['in_app', 'email', 'webhook'] }), ctx());
    expect(issuedResponse.status, await issuedResponse.clone().text()).toBe(201);
    const alert = (await issuedResponse.json()).alert;
    expect(alert.status).toBe('issued');
    expect(alert.deliveries).toHaveLength(3);
    expect(alert.deliveries.every((delivery: { status: string; attemptedAt: string | null; deliveredAt: string | null }) => delivery.status === 'pending' && delivery.attemptedAt === null && delivery.deliveredAt === null)).toBe(true);

    const duplicate = await alerts.POST(orgRequest('alerts', 'POST', cookieReviewer, { assessmentId: created.id, channels: ['in_app'] }), ctx());
    expect(duplicate.status).toBe(409);
    expect(await duplicate.json()).toMatchObject({ error: { code: 'ALERT_ALREADY_ISSUED' } });

    const inApp = alert.deliveries.find((delivery: { channel: string }) => delivery.channel === 'in_app');
    const email = alert.deliveries.find((delivery: { channel: string }) => delivery.channel === 'email');
    const fake = await deliveries.POST(orgRequest(`alerts/${alert.id}/deliveries`, 'POST', cookieReviewer, { deliveryId: inApp.id, status: 'delivered' }), ctx({ id: alert.id }));
    expect(fake.status).toBe(400);
    expect((await db.alertDelivery.findUniqueOrThrow({ where: { id: inApp.id } })).status).toBe('pending');

    const occurredAt = new Date().toISOString();
    const accepted = await deliveries.POST(orgRequest(`alerts/${alert.id}/deliveries`, 'POST', cookieReviewer, {
      deliveryId: inApp.id, status: 'accepted', providerRef: 'provider-acceptance-1', providerEventId: 'event-accepted-1', occurredAt,
    }), ctx({ id: alert.id }));
    expect(accepted.status, await accepted.clone().text()).toBe(200);
    expect(await accepted.json()).toMatchObject({ delivery: { status: 'accepted', deliveredAt: null } });

    const delivered = await deliveries.POST(orgRequest(`alerts/${alert.id}/deliveries`, 'POST', cookieReviewer, {
      deliveryId: inApp.id, status: 'delivered', providerRef: 'provider-receipt-1', providerEventId: 'event-delivered-1', occurredAt,
    }), ctx({ id: alert.id }));
    expect(delivered.status, await delivered.clone().text()).toBe(200);
    expect(await delivered.json()).toMatchObject({ delivery: { status: 'delivered', deliveredAt: occurredAt } });

    const failed = await deliveries.POST(orgRequest(`alerts/${alert.id}/deliveries`, 'POST', cookieReviewer, {
      deliveryId: email.id, status: 'failed', providerRef: 'provider-failure-1', providerEventId: 'event-failed-1', occurredAt, error: 'Provider rejected recipient',
    }), ctx({ id: alert.id }));
    expect(failed.status, await failed.clone().text()).toBe(200);
    const deliveryStates = await deliveries.GET(orgRequest(`alerts/${alert.id}/deliveries`, 'GET', cookieReviewer), ctx({ id: alert.id }));
    const stateBody = await deliveryStates.json();
    expect(stateBody.deliveries.find((item: { id: string }) => item.id === inApp.id).status).toBe('delivered');
    expect(stateBody.deliveries.find((item: { id: string }) => item.id === email.id).status).toBe('failed');
    expect(stateBody.deliveries.find((item: { channel: string }) => item.channel === 'webhook').status).toBe('pending');

    const anonymousAck = await acknowledge.POST(request(`alerts/${alert.id}/acknowledge`, 'POST', undefined, {}), ctx({ id: alert.id }));
    expect(anonymousAck.status).toBe(401);
    const forgedActor = await acknowledge.POST(orgRequest(`alerts/${alert.id}/acknowledge`, 'POST', cookieAcknowledger, { acknowledgedByUserId: reviewerId }), ctx({ id: alert.id }));
    expect(forgedActor.status).toBe(400);
    const ack = await acknowledge.POST(orgRequest(`alerts/${alert.id}/acknowledge`, 'POST', cookieAcknowledger, { note: 'Received and read.' }), ctx({ id: alert.id }));
    expect(ack.status, await ack.clone().text()).toBe(200);
    expect(await ack.json()).toMatchObject({ alert: { status: 'acknowledged', acknowledgedByUserId: acknowledgerId } });

    const outsiderAck = await acknowledge.POST(orgRequest(`alerts/${alert.id}/acknowledge`, 'POST', cookieOutsider, {}), ctx({ id: alert.id }));
    expect(outsiderAck.status).toBe(403);
    const closed = await close.POST(orgRequest(`alerts/${alert.id}/close`, 'POST', cookieReviewer, { reason: 'Response handoff complete.' }), ctx({ id: alert.id }));
    expect(closed.status, await closed.clone().text()).toBe(200);
    expect((await closed.json()).alert.status).toBe('closed');
    expect((await db.fireObservation.findUniqueOrThrow({ where: { id: detectionId } })).id).toBe(detectionId);
  });

  test('draft CRUD is tenant-scoped and published assessments cannot be edited', async () => {
    const body = {
      ...evidenceFields,
      hazardType: 'drought',
      evidence: [{ kind: 'field_observation', source: 'District field office', reference: 'drought-record-1', observedAt: evidenceFields.observedFrom }],
    };
    const created = await hazards.POST(request('hazards', 'POST', cookieReviewer, body), ctx());
    expect(created.status).toBe(201);
    const assessment = (await created.json()).assessment;
    const patched = await hazardDetail.PATCH(request(`hazards/${assessment.id}`, 'PATCH', cookieReviewer, { severity: 'advisory' }), ctx({ id: assessment.id }));
    expect(patched.status).toBe(200);
    expect((await patched.json()).assessment.severity).toBe('advisory');
    const crossTenant = await hazardDetail.DELETE(request(`hazards/${assessment.id}`, 'DELETE', cookieOutsider), ctx({ id: assessment.id }));
    expect(crossTenant.status).toBe(404);
    const deleted = await hazardDetail.DELETE(request(`hazards/${assessment.id}`, 'DELETE', cookieReviewer), ctx({ id: assessment.id }));
    expect(deleted.status).toBe(200);
    expect(await db.hazardAssessment.findUnique({ where: { id: assessment.id } })).toBeNull();
  });
}
