import { afterAll, beforeAll, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { encode } from 'next-auth/jwt';
import { NextRequest } from 'next/server';
import { createPostgresTestDatabase, deployMigrations } from './postgres-test-database';

if (process.env.TERRAFIELD_COMMUNITY_RESPONSE_WORKER !== '1') {
  test('community response APIs (isolated PostgreSQL and Redis)', () => {
    const result = spawnSync(process.execPath, ['test', './tests/community-response.integration.ts'], {
      env: { ...process.env, TERRAFIELD_COMMUNITY_RESPONSE_WORKER: '1' },
      encoding: 'utf8', timeout: 180_000,
    });
    if (result.status !== 0) console.error(result.stdout, result.stderr);
    expect(result.status).toBe(0);
  }, 185_000);
} else {
  const database = await createPostgresTestDatabase('community_response');
  const __previousDatabaseUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = database.url;
  process.env.NEXTAUTH_SECRET = 'community-response-test-secret-not-production';
  process.env.NEXTAUTH_URL = 'https://community-response.example.test';
  process.env.WATCH_SCHEDULER_OFF = '1';
  process.env.DIGEST_PUSH_OFF = '1';
  process.env.DIGEST_WEBHOOK_OFF = '1';
  process.env.DIGEST_EMAIL_OFF = '1';
  process.env.REDIS_KEY_PREFIX = `community-response:${crypto.randomUUID()}:`;
  const setup = deployMigrations(database.url);
  if (setup.status !== 0) throw new Error(`${setup.stdout}\n${setup.stderr}`);

  // Load application modules only after the isolated DATABASE_URL is installed.
  const { db } = await import('@/lib/db');
  const { redisRuntime } = await import('@/lib/redis');
  const reports = await import('@/app/api/v1/community/reports/route');
  const reportDetail = await import('@/app/api/v1/community/reports/[reportId]/route');
  const withdrawConsent = await import('@/app/api/v1/community/reports/[reportId]/consent/withdraw/route');

  const reportSubmit = await import('@/app/api/v1/community/reports/[reportId]/submit/route');
  const reportReview = await import('@/app/api/v1/community/reports/[reportId]/review/route');
  const reportDuplicate = await import('@/app/api/v1/community/reports/[reportId]/duplicate/route');
  const attachments = await import('@/app/api/v1/community/reports/[reportId]/attachments/route');
  const incidents = await import('@/app/api/v1/incidents/route');
  const incidentDetail = await import('@/app/api/v1/incidents/[incidentId]/route');
  const incidentTransition = await import('@/app/api/v1/incidents/[incidentId]/transition/route');
  const assessments = await import('@/app/api/v1/field-assessments/route');
  const assessmentDetail = await import('@/app/api/v1/field-assessments/[assessmentId]/route');
  const assessmentTransition = await import('@/app/api/v1/field-assessments/[assessmentId]/transition/route');
  const interventions = await import('@/app/api/v1/interventions/route');
  const interventionDetail = await import('@/app/api/v1/interventions/[interventionId]/route');
  const interventionTransition = await import('@/app/api/v1/interventions/[interventionId]/transition/route');

  const origin = process.env.NEXTAUTH_URL!;
  const ctx = <T extends Record<string, string> = Record<string, string>>(params: T = {} as T) => ({ params: Promise.resolve(params) });
  let sequence = 0;
  const request = (path: string, method = 'GET', cookie?: string, body?: unknown, options: { key?: string; org?: string; rawBody?: string } = {}) => new NextRequest(`${origin}/api/v1/${path}`, {
    method,
    headers: {
      origin, 'content-type': 'application/json', 'x-forwarded-for': `community-response-${sequence++}`,
      ...(cookie ? { cookie } : {}), ...(options.key ? { 'idempotency-key': options.key } : {}),
      ...(options.org ? { 'x-terrafield-organization': options.org } : {}),
    },
    ...(options.rawBody !== undefined ? { body: options.rawBody } : body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const key = () => `community-${crypto.randomUUID()}`;
  const reportBody = { category: 'flood', description: 'Floodwater entered homes after heavy rainfall.', latitude: -0.281, longitude: 36.071, locationPrecision: 'exact', observedAt: new Date(Date.now() - 60_000).toISOString(), visibility: 'private' };

  let orgA: string;
  let orgB: string;
  let cookieOwner: string;
  let cookieField: string;
  let cookieAnalyst: string;
  let cookieOther: string;
  let cookieViewer: string;
  let fieldId: string;

  beforeAll(async () => {
    await redisRuntime().ping();
    const makeUser = async (name: string) => db.accountUser.create({ data: { email: `${name}@community-response.test`, emailVerified: new Date() } });
    const owner = await makeUser('owner');
    const field = await makeUser('field');
    const analyst = await makeUser('analyst');
    const other = await makeUser('other');
    const viewer = await makeUser('viewer');
    fieldId = field.id;
    const a = await db.organization.create({ data: { name: 'Response A', slug: 'response-a', createdById: owner.id } });
    const b = await db.organization.create({ data: { name: 'Response B', slug: 'response-b', createdById: other.id } });
    orgA = a.id; orgB = b.id;
    await db.membership.createMany({ data: [
      { organizationId: orgA, userId: owner.id, role: 'owner' },
      { organizationId: orgA, userId: field.id, role: 'field_officer' },
      { organizationId: orgA, userId: analyst.id, role: 'analyst' },
      { organizationId: orgA, userId: viewer.id, role: 'viewer' },
      { organizationId: orgB, userId: other.id, role: 'owner' },
    ] });
    const token = async (id: string) => `__Secure-next-auth.session-token=${await encode({ token: { sub: id }, secret: process.env.NEXTAUTH_SECRET!, maxAge: 3600 })}`;
    cookieOwner = await token(owner.id); cookieField = await token(field.id); cookieAnalyst = await token(analyst.id);
    cookieOther = await token(other.id); cookieViewer = await token(viewer.id);
  });

  afterAll(async () => {
    await db.$disconnect();
    await redisRuntime().close();
    if (__previousDatabaseUrl === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = __previousDatabaseUrl;
    await database.drop();
  });

  test('public exact locations require consent; approximate and draft locations stay private', async () => {
    const denied = await reports.POST(request('community/reports', 'POST', cookieOwner, { ...reportBody, visibility: 'public' }, { key: key(), org: orgA }), ctx());
    expect(denied.status).toBe(400);

    const exact = await reports.POST(request('community/reports', 'POST', cookieOwner, { ...reportBody, visibility: 'public', publicConsent: true }, { key: key(), org: orgA }), ctx());
    expect(exact.status).toBe(201);
    const exactId = (await exact.json()).report.id;
    expect((await reportDetail.GET(request(`community/reports/${exactId}`), ctx({ reportId: exactId }))).status).toBe(404);
    expect((await reportSubmit.POST(request(`community/reports/${exactId}/submit`, 'POST', cookieOwner, { expectedVersion: 1 }, { key: key(), org: orgA }), ctx({ reportId: exactId }))).status).toBe(200);
    const publicExact = await reportDetail.GET(request(`community/reports/${exactId}`), ctx({ reportId: exactId }));
    expect(publicExact.status).toBe(200);
    expect(await publicExact.json()).toMatchObject({ report: { latitude: -0.281, longitude: 36.071, locationRedacted: false } });
    const foreignWithdraw = await withdrawConsent.POST(request(`community/reports/${exactId}/consent/withdraw`, 'POST', cookieOther, { expectedVersion: 2 }, { key: key(), org: orgB }), ctx({ reportId: exactId }));
    expect(foreignWithdraw.status).toBe(404);
    const withdrawalKey = key();
    const withdrawal = await withdrawConsent.POST(request(`community/reports/${exactId}/consent/withdraw`, 'POST', cookieOwner, { expectedVersion: 2 }, { key: withdrawalKey, org: orgA }), ctx({ reportId: exactId }));
    expect(withdrawal.status, await withdrawal.clone().text()).toBe(200);
    expect(await withdrawal.json()).toMatchObject({ publicExposureRemoved: true, report: { visibility: 'private', version: 3, publicConsentWithdrawnAt: expect.any(String) } });
    const replay = await withdrawConsent.POST(request(`community/reports/${exactId}/consent/withdraw`, 'POST', cookieOwner, { expectedVersion: 2 }, { key: withdrawalKey, org: orgA }), ctx({ reportId: exactId }));
    expect(replay.status).toBe(200);
    expect((await replay.json()).report.version).toBe(3);
    expect((await reportDetail.GET(request(`community/reports/${exactId}`), ctx({ reportId: exactId }))).status).toBe(404);
    const ownerAfterWithdrawal = await reportDetail.GET(request(`community/reports/${exactId}`, 'GET', cookieOwner, undefined, { org: orgA }), ctx({ reportId: exactId }));
    expect(await ownerAfterWithdrawal.json()).toMatchObject({ report: { visibility: 'private', publicConsentWithdrawnAt: expect.any(String) } });

    const approximate = await reports.POST(request('community/reports', 'POST', cookieOwner, { ...reportBody, locationPrecision: 'approximate', visibility: 'public', publicConsent: true }, { key: key(), org: orgA }), ctx());
    const approximateId = (await approximate.json()).report.id;
    await reportSubmit.POST(request(`community/reports/${approximateId}/submit`, 'POST', cookieOwner, { expectedVersion: 1 }, { key: key(), org: orgA }), ctx({ reportId: approximateId }));
    const publicApproximate = await reportDetail.GET(request(`community/reports/${approximateId}`), ctx({ reportId: approximateId }));
    expect(await publicApproximate.json()).toMatchObject({ report: { latitude: null, longitude: null, locationRedacted: true } });
  });

  test('cross-tenant reads and mutations are denied and role permissions are enforced', async () => {
    const created = await reports.POST(request('community/reports', 'POST', cookieOwner, reportBody, { key: key(), org: orgA }), ctx());
    const reportId = (await created.json()).report.id;
    expect((await reports.POST(request('community/reports', 'POST', undefined, reportBody, { key: key(), org: orgA }), ctx())).status).toBe(401);
    expect((await reportSubmit.POST(request(`community/reports/${reportId}/submit`, 'POST', undefined, { expectedVersion: 1 }, { key: key(), org: orgA }), ctx({ reportId }))).status).toBe(401);
    expect((await reportDetail.GET(request(`community/reports/${reportId}`, 'GET', cookieOther, undefined, { org: orgB }), ctx({ reportId }))).status).toBe(404);
    expect((await reportSubmit.POST(request(`community/reports/${reportId}/submit`, 'POST', cookieViewer, { expectedVersion: 1 }, { key: key(), org: orgA }), ctx({ reportId }))).status).toBe(403);
    expect((await reportReview.POST(request(`community/reports/${reportId}/review`, 'POST', cookieField, { expectedVersion: 1, status: 'VERIFIED', rationale: 'Field officer cannot verify reports.' }, { key: key(), org: orgA }), ctx({ reportId }))).status).toBe(403);
    expect((await incidents.POST(request('incidents', 'POST', cookieOther, { sourceReportId: reportId, severity: 'warning' }, { key: key(), org: orgB }), ctx())).status).toBe(404);
    const list = await (await reports.GET(request('community/reports', 'GET', cookieOther, undefined, { org: orgB }), ctx())).json();
    expect(list.reports.some((row: { id: string }) => row.id === reportId)).toBe(false);
  });

  test('attachment metadata is tenant-private and pending scans block submission', async () => {
    const created = await reports.POST(request('community/reports', 'POST', cookieOwner, reportBody, { key: key(), org: orgA }), ctx());
    const reportId = (await created.json()).report.id;
    const metadata = { filename: 'field-note.txt', contentType: 'text/plain', bytes: 120, sha256: 'a'.repeat(64), storageRef: 'private/object/field-note' };
    const registered = await attachments.POST(request(`community/reports/${reportId}/attachments`, 'POST', cookieOwner, metadata, { key: key(), org: orgA }), ctx({ reportId }));
    expect(registered.status).toBe(201);
    expect((await registered.json()).attachment).toMatchObject({ ownerId: expect.any(String), organizationId: orgA, scanStatus: 'pending' });
    expect((await reportSubmit.POST(request(`community/reports/${reportId}/submit`, 'POST', cookieOwner, { expectedVersion: 1 }, { key: key(), org: orgA }), ctx({ reportId }))).status).toBe(409);
    expect((await attachments.GET(request(`community/reports/${reportId}/attachments`, 'GET', cookieOther, undefined, { org: orgB }), ctx({ reportId }))).status).toBe(404);
    await db.communityAttachment.updateMany({ where: { reportId }, data: { scanStatus: 'clean' } });
    expect((await reportSubmit.POST(request(`community/reports/${reportId}/submit`, 'POST', cookieOwner, { expectedVersion: 1 }, { key: key(), org: orgA }), ctx({ reportId }))).status).toBe(200);
  });

  test('verified report flows through incident, assessment and authorized intervention with audit/outbox', async () => {
    const created = await reports.POST(request('community/reports', 'POST', cookieOwner, reportBody, { key: key(), org: orgA }), ctx());
    const reportId = (await created.json()).report.id;
    expect((await reportSubmit.POST(request(`community/reports/${reportId}/submit`, 'POST', cookieOwner, { expectedVersion: 1 }, { key: key(), org: orgA }), ctx({ reportId }))).status).toBe(200);
    expect((await reportReview.POST(request(`community/reports/${reportId}/review`, 'POST', cookieOwner, { expectedVersion: 2, status: 'UNDER_REVIEW', rationale: 'Reviewed source details with the reporting team.' }, { key: key(), org: orgA }), ctx({ reportId }))).status).toBe(200);
    expect((await reportReview.POST(request(`community/reports/${reportId}/review`, 'POST', cookieOwner, { expectedVersion: 3, status: 'VERIFIED', rationale: 'Human reviewer confirmed the observed flood impact.' }, { key: key(), org: orgA }), ctx({ reportId }))).status).toBe(200);
    expect((await reportReview.POST(request(`community/reports/${reportId}/review`, 'POST', cookieOwner, { expectedVersion: 3, status: 'VERIFIED', rationale: 'Stale version must not apply.' }, { key: key(), org: orgA }), ctx({ reportId }))).status).toBe(409);

    const incident = await incidents.POST(request('incidents', 'POST', cookieField, { sourceReportId: reportId, severity: 'warning' }, { key: key(), org: orgA }), ctx());
    expect(incident.status).toBe(201);
    const incidentId = (await incident.json()).incident.id;
    expect((await incidentTransition.POST(request(`incidents/${incidentId}/transition`, 'POST', cookieOwner, { action: 'assign', expectedVersion: 1, assignedToUserId: fieldId }, { key: key(), org: orgA }), ctx({ incidentId }))).status).toBe(200);

    const assessment = await assessments.POST(request('field-assessments', 'POST', cookieOwner, { incidentId, title: 'Household impact assessment', checklistJson: [{ key: 'access', label: 'Safe access confirmed', checked: false }] }, { key: key(), org: orgA }), ctx());
    const assessmentId = (await assessment.json()).assessment.id;
    expect((await assessmentTransition.POST(request(`field-assessments/${assessmentId}/transition`, 'POST', cookieOwner, { action: 'assign', expectedVersion: 1, assignedToUserId: fieldId }, { key: key(), org: orgA }), ctx({ assessmentId }))).status).toBe(200);
    expect((await assessmentTransition.POST(request(`field-assessments/${assessmentId}/transition`, 'POST', cookieField, { action: 'submit', expectedVersion: 2, findingsJson: { summary: 'Standing water affected access to homes.' } }, { key: key(), org: orgA }), ctx({ assessmentId }))).status).toBe(200);
    expect((await assessmentTransition.POST(request(`field-assessments/${assessmentId}/transition`, 'POST', cookieField, { action: 'review', expectedVersion: 3, decision: 'approved', rationale: 'Field officer cannot approve assessment.' }, { key: key(), org: orgA }), ctx({ assessmentId }))).status).toBe(403);
    expect((await assessmentTransition.POST(request(`field-assessments/${assessmentId}/transition`, 'POST', cookieAnalyst, { action: 'review', expectedVersion: 3, decision: 'approved', rationale: 'Analyst reviewed field evidence and approved.' }, { key: key(), org: orgA }), ctx({ assessmentId }))).status).toBe(200);

    const intervention = await interventions.POST(request('interventions', 'POST', cookieOwner, { incidentId, title: 'Safe water delivery coordination', category: 'water' }, { key: key(), org: orgA }), ctx());
    const interventionId = (await intervention.json()).intervention.id;
    expect((await interventionTransition.POST(request(`interventions/${interventionId}/transition`, 'POST', cookieOwner, { action: 'submit', expectedVersion: 1 }, { key: key(), org: orgA }), ctx({ interventionId }))).status).toBe(200);
    expect((await interventionTransition.POST(request(`interventions/${interventionId}/transition`, 'POST', cookieField, { action: 'authorize', expectedVersion: 2, rationale: 'Field officer cannot authorize interventions.' }, { key: key(), org: orgA }), ctx({ interventionId }))).status).toBe(403);
    expect((await interventionTransition.POST(request(`interventions/${interventionId}/transition`, 'POST', cookieAnalyst, { action: 'authorize', expectedVersion: 2, rationale: 'Analyst authorized coordinated water support.' }, { key: key(), org: orgA }), ctx({ interventionId }))).status).toBe(200);
    expect((await interventionTransition.POST(request(`interventions/${interventionId}/transition`, 'POST', cookieOwner, { action: 'start', expectedVersion: 3 }, { key: key(), org: orgA }), ctx({ interventionId }))).status).toBe(200);
    expect((await interventionTransition.POST(request(`interventions/${interventionId}/transition`, 'POST', cookieOwner, { action: 'monitor', expectedVersion: 4 }, { key: key(), org: orgA }), ctx({ interventionId }))).status).toBe(200);
    expect((await interventionTransition.POST(request(`interventions/${interventionId}/transition`, 'POST', cookieOwner, { action: 'complete', expectedVersion: 5, outcomeJson: { summary: 'Water support delivered and monitored.' } }, { key: key(), org: orgA }), ctx({ interventionId }))).status).toBe(200);
    expect((await incidentTransition.POST(request(`incidents/${incidentId}/transition`, 'POST', cookieOwner, { action: 'close', expectedVersion: 2, reason: 'Field assessment and water intervention completed.' }, { key: key(), org: orgA }), ctx({ incidentId }))).status).toBe(200);

    const detail = await (await incidentDetail.GET(request(`incidents/${incidentId}`, 'GET', cookieOwner, undefined, { org: orgA }), ctx({ incidentId }))).json();
    expect(detail.incident.status).toBe('closed');
    expect(detail.incident.assessments[0].status).toBe('approved');
    expect(detail.incident.interventions[0].status).toBe('completed');
    expect((await db.auditEvent.count({ where: { organizationId: orgA, targetId: { in: [reportId, incidentId, assessmentId, interventionId] } } }))).toBeGreaterThanOrEqual(15);
    expect(await db.outboxEvent.count({ where: { payload: { contains: orgA } } })).toBeGreaterThanOrEqual(15);
    expect((await assessmentDetail.GET(request(`field-assessments/${assessmentId}`, 'GET', cookieOther, undefined, { org: orgB }), ctx({ assessmentId }))).status).toBe(404);
    expect((await interventionDetail.GET(request(`interventions/${interventionId}`, 'GET', cookieOther, undefined, { org: orgB }), ctx({ interventionId }))).status).toBe(404);
  });

  test('analysts can create direct incidents; idempotent replay returns the original row', async () => {
    const body = { title: 'Analyst flood observation', category: 'flood', severity: 'advisory', description: 'Analyst documented rapid water rise near the market.', latitude: -0.29, longitude: 36.08 };
    const created = await incidents.POST(request('incidents', 'POST', cookieAnalyst, body, { key: key(), org: orgA }), ctx());
    expect(created.status).toBe(201);
    const incident = (await created.json()).incident;
    expect(incident.sourceReportId).toBeNull();
    expect((await db.auditEvent.findFirst({ where: { targetId: incident.id } }))?.detail).toContain('response.approve');

    const reportKey = key();
    const first = await reports.POST(request('community/reports', 'POST', cookieOwner, reportBody, { key: reportKey, org: orgA }), ctx());
    const replay = await reports.POST(request('community/reports', 'POST', cookieOwner, reportBody, { key: reportKey, org: orgA }), ctx());
    expect((await first.json()).report.id).toBe((await replay.json()).report.id);
    expect(replay.headers.get('Idempotency-Replayed')).toBe('true');
    expect((await reports.POST(request('community/reports', 'POST', cookieOwner, { ...reportBody, description: 'A different observation with the same key.' }, { key: reportKey, org: orgA }), ctx())).status).toBe(409);
  });

  test('duplicate marking requires a same-tenant original and a rationale', async () => {
    const first = await (await reports.POST(request('community/reports', 'POST', cookieOwner, reportBody, { key: key(), org: orgA }), ctx())).json();
    const second = await (await reports.POST(request('community/reports', 'POST', cookieOwner, { ...reportBody, description: 'A second report describing the same flood event.' }, { key: key(), org: orgA }), ctx())).json();
    await reportSubmit.POST(request(`community/reports/${first.report.id}/submit`, 'POST', cookieOwner, { expectedVersion: 1 }, { key: key(), org: orgA }), ctx({ reportId: first.report.id }));
    await reportSubmit.POST(request(`community/reports/${second.report.id}/submit`, 'POST', cookieOwner, { expectedVersion: 1 }, { key: key(), org: orgA }), ctx({ reportId: second.report.id }));
    expect((await reportDuplicate.POST(request(`community/reports/${second.report.id}/duplicate`, 'POST', cookieOwner, { expectedVersion: 2, duplicateOfId: first.report.id, rationale: 'Same event and location reported twice.' }, { key: key(), org: orgA }), ctx({ reportId: second.report.id }))).status).toBe(200);
    expect((await reportDuplicate.POST(request(`community/reports/${second.report.id}/duplicate`, 'POST', cookieOwner, { expectedVersion: 3, duplicateOfId: second.report.id, rationale: 'A report cannot duplicate itself.' }, { key: key(), org: orgA }), ctx({ reportId: second.report.id }))).status).toBe(400);
  });
}
