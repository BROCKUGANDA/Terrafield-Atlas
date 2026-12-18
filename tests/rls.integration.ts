import { afterAll, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import type { Prisma } from '@prisma/client';
import { createEmptyPostgresTestDatabase, deployMigrations, enableTenantRlsTest, prepareMigrationSqlWithoutPostgis } from './postgres-test-database';

if (process.env.RLS_TEST_WORKER !== '1') {
  test('PostgreSQL RLS tenant isolation (isolated process)', () => {
    const result = spawnSync(process.execPath, ['test', './tests/rls.integration.ts'], {
      env: { ...process.env, RLS_TEST_WORKER: '1' }, encoding: 'utf8', timeout: 120_000,
    });
    if (result.status !== 0) console.error(result.stdout, result.stderr);
    expect(result.status).toBe(0);
  }, 125_000);

  test('non-PostGIS preparation omits only the extension and rejects spatial SQL', () => {
    const harmless = [
      '-- PostGIS geometry comments are not executable SQL.',
      'CREATE EXTENSION IF NOT EXISTS "postgis";',
      'CREATE TABLE "KnowledgeArticle" ("geography" TEXT NOT NULL, "note" TEXT DEFAULT \'ST_Area(geometry)\');',
      'CREATE INDEX "KnowledgeArticle_geography_idx" ON "KnowledgeArticle"("geography");',
      'SELECT country AS geography FROM markets;',
      'SELECT lower(geography) FROM markets;',
    ];
    for (const sql of harmless) {
      const prepared = prepareMigrationSqlWithoutPostgis('harmless/migration.sql', sql);
      if (sql.startsWith('CREATE EXTENSION')) expect(prepared.trim()).toBe('');
      else expect(prepared).toBe(sql);
    }
    const spatial = [
      'ALTER TABLE "Farm" ADD COLUMN "boundary" geometry(Polygon,4326);',
      'CREATE TABLE "Spatial" ("boundary" geography(Polygon,4326));',
      'CREATE TYPE "geo_shape" AS (boundary geometry);',
      'SELECT ST_Area(boundary) FROM "Farm";',
      'SELECT postgis_version();',
      'CREATE FUNCTION sample(geography) RETURNS text LANGUAGE SQL AS $$ SELECT lower(geography) $$;',
    ];
    for (const sql of spatial) {
      expect(() => prepareMigrationSqlWithoutPostgis('spatial/migration.sql', sql)).toThrow('spatial SQL');
    }
  });
} else {
  const database = await createEmptyPostgresTestDatabase('rls_product');
  const __previousDatabaseUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = database.url;
  const setup = deployMigrations(database.url);
  if (setup.status !== 0) throw new Error(`${setup.stdout}\n${setup.stderr}`);
  process.env.TENANT_RLS_TEST = '1';
  await enableTenantRlsTest(database.url);
  const { rawDb } = await import('@/lib/db');

  const suffix = crypto.randomUUID().slice(0, 8);
  const [userA, userB, userC] = await Promise.all(
    ['a', 'b', 'c'].map((name) => rawDb.accountUser.create({ data: { email: `rls-${name}-${suffix}@example.test`, emailVerified: new Date() } })),
  );
  const organization = await rawDb.organization.create({ data: { name: 'RLS Cooperative', slug: `rls-cooperative-${suffix}` } });
  await rawDb.membership.create({ data: { organizationId: organization.id, userId: userA.id, role: 'owner' } });
  await rawDb.membership.create({ data: { organizationId: organization.id, userId: userB.id, role: 'analyst' } });
  const publicFarm = await rawDb.farm.create({ data: { name: `RLS public ${suffix}`, centroidLat: 0, centroidLon: 0 } });
  const farmA = await rawDb.farm.create({ data: { ownerId: userA.id, name: `RLS A ${suffix}`, centroidLat: 1, centroidLon: 1 } });
  const farmB = await rawDb.farm.create({ data: { ownerId: userB.id, name: `RLS B ${suffix}`, centroidLat: 2, centroidLon: 2 } });
  const orgFarm = await rawDb.farm.create({ data: { ownerId: userA.id, organizationId: organization.id, name: `RLS org ${suffix}`, centroidLat: 3, centroidLon: 3 } });
  const otherOrganization = await rawDb.organization.create({ data: { name: `RLS other ${suffix}`, slug: `rls-other-${suffix}` } });
  await rawDb.membership.create({ data: { organizationId: otherOrganization.id, userId: userC.id, role: 'owner' } });
  await rawDb.membership.create({ data: { organizationId: otherOrganization.id, userId: userB.id, role: 'analyst' } });
  const plan = await rawDb.plan.create({ data: { code: `rls-${suffix}`, name: 'RLS plan', description: 'RLS fixture', monthlyPriceMinor: 0, entitlementsJson: '{}' } });
  const orgSubscription = await rawDb.subscription.create({ data: { organizationId: organization.id, planId: plan.id } });
  const otherSubscription = await rawDb.subscription.create({ data: { organizationId: otherOrganization.id, planId: plan.id } });
  const personalSubscription = await rawDb.subscription.create({ data: { ownerId: userA.id, planId: plan.id } });
  const agentA = await rawDb.agentRun.create({ data: { ownerId: userA.id, query: 'private A', planJson: '{}' } });
  const agentB = await rawDb.agentRun.create({ data: { ownerId: userB.id, organizationId: otherOrganization.id, query: 'private B', planJson: '{}' } });
  const toolA = await rawDb.toolExecution.create({ data: { agentRunId: agentA.id, toolName: 'test', inputJson: '{}', permission: 'allowed', status: 'succeeded' } });
  const toolB = await rawDb.toolExecution.create({ data: { agentRunId: agentB.id, toolName: 'test', inputJson: '{}', permission: 'allowed', status: 'succeeded' } });
  const evidenceA = await rawDb.evidenceReference.create({ data: { agentRunId: agentA.id, sourceType: 'test', sourceId: 'a' } });
  const evidenceB = await rawDb.evidenceReference.create({ data: { agentRunId: agentB.id, sourceType: 'test', sourceId: 'b' } });
  const outboxA = await rawDb.outboxEvent.create({ data: { aggregateType: 'Farm', aggregateId: farmA.id, eventType: 'rls.test', payload: '{}' } });
  const outboxOrg = await rawDb.outboxEvent.create({ data: { aggregateType: 'Farm', aggregateId: orgFarm.id, eventType: 'rls.test', payload: '{}' } });
  const outboxB = await rawDb.outboxEvent.create({ data: { aggregateType: 'Farm', aggregateId: farmB.id, eventType: 'rls.test', payload: '{}' } });
  const outboxSpoof = await rawDb.outboxEvent.create({ data: { aggregateType: 'Farm', aggregateId: farmB.id, eventType: 'rls.test', payload: JSON.stringify({ organizationId: organization.id }) } });
  const receiptA = await rawDb.deliveryReceipt.create({ data: { channel: 'test', destinationKey: 'a', eventId: outboxA.id } });
  const receiptB = await rawDb.deliveryReceipt.create({ data: { channel: 'test', destinationKey: 'b', eventId: outboxB.id } });

  const periodStart = new Date('2026-01-01T00:00:00.000Z');
  const periodEnd = new Date('2026-01-31T00:00:00.000Z');
  const fieldA = await rawDb.field.create({ data: { farmId: farmA.id, ownerId: userA.id, name: 'Field A', boundaryGeoJson: '{"type":"Polygon","coordinates":[]}', areaHa: 2 } });
  const fieldB = await rawDb.field.create({ data: { farmId: farmB.id, ownerId: userB.id, name: 'Field B', boundaryGeoJson: '{"type":"Polygon","coordinates":[]}' } });
  const orgField = await rawDb.field.create({ data: { farmId: orgFarm.id, ownerId: userA.id, organizationId: organization.id, name: 'Organization field', boundaryGeoJson: '{"type":"Polygon","coordinates":[]}' } });
  const activityA = await rawDb.farmActivity.create({ data: { farmId: farmA.id, ownerId: userA.id, type: 'observation', occurredAt: new Date(), notes: 'A', clientMutationId: `activity-${suffix}-a`, createdById: userA.id } });
  const activityB = await rawDb.farmActivity.create({ data: { farmId: farmB.id, ownerId: userB.id, type: 'observation', occurredAt: new Date(), notes: 'B', clientMutationId: `activity-${suffix}-b`, createdById: userB.id } });
  const reportA = await rawDb.communityReport.create({ data: { ownerId: userA.id, category: 'pest', description: 'Private A', latitude: 1, longitude: 1, locationPrecision: 'approximate', observedAt: new Date(), visibility: 'private', consentAt: new Date(), status: 'SUBMITTED' } });
  const reportB = await rawDb.communityReport.create({ data: { ownerId: userB.id, category: 'pest', description: 'Private B', latitude: 2, longitude: 2, locationPrecision: 'approximate', observedAt: new Date(), visibility: 'private', consentAt: new Date(), status: 'SUBMITTED' } });
  const anonymousPrivateReport = await rawDb.communityReport.create({ data: { category: 'pest', description: 'Private without owner', latitude: 3, longitude: 3, locationPrecision: 'approximate', observedAt: new Date(), visibility: 'private', consentAt: new Date(), status: 'SUBMITTED' } });
  const publicReport = await rawDb.communityReport.create({ data: { category: 'pest', description: 'Public', latitude: 4, longitude: 4, locationPrecision: 'admin_area', observedAt: new Date(), visibility: 'public', consentAt: new Date(), status: 'VERIFIED', reviewerId: userC.id, verificationRationale: 'Reviewed fixture' } });
  const attachmentA = await rawDb.communityAttachment.create({ data: { reportId: reportA.id, ownerId: userA.id, filename: 'a.jpg', contentType: 'image/jpeg', bytes: 10, sha256: suffix.padEnd(64, 'a'), storageRef: `test/a-${suffix}`, scanStatus: 'pending' } });
  const attachmentB = await rawDb.communityAttachment.create({ data: { reportId: reportB.id, ownerId: userB.id, filename: 'b.jpg', contentType: 'image/jpeg', bytes: 10, sha256: suffix.padEnd(64, 'b'), storageRef: `test/b-${suffix}`, scanStatus: 'pending' } });
  const incidentA = await rawDb.incident.create({ data: { ownerId: userA.id, sourceReportId: reportA.id, title: 'Incident A', category: 'pest', severity: 'watch', status: 'open', latitude: 1, longitude: 1, description: 'A' } });
  const incidentB = await rawDb.incident.create({ data: { ownerId: userB.id, sourceReportId: reportB.id, title: 'Incident B', category: 'pest', severity: 'watch', status: 'open', latitude: 2, longitude: 2, description: 'B' } });
  const assessmentA = await rawDb.fieldAssessment.create({ data: { incidentId: incidentA.id, ownerId: userA.id, title: 'Assessment A', status: 'draft', checklistJson: '{}' } });
  const assessmentB = await rawDb.fieldAssessment.create({ data: { incidentId: incidentB.id, ownerId: userB.id, title: 'Assessment B', status: 'draft', checklistJson: '{}' } });
  const interventionA = await rawDb.intervention.create({ data: { incidentId: incidentA.id, ownerId: userA.id, title: 'Intervention A', category: 'pest', status: 'draft' } });
  const interventionB = await rawDb.intervention.create({ data: { incidentId: incidentB.id, ownerId: userB.id, title: 'Intervention B', category: 'pest', status: 'draft' } });
  const hazardA = await rawDb.hazardAssessment.create({ data: { ownerId: userA.id, hazardType: 'drought', severity: 'watch', status: 'draft', latitude: 1, longitude: 1, observedFrom: periodStart, observedTo: periodEnd, methodVersion: '1', evidenceJson: '{}', limitationsJson: '{}', confidenceJson: '{}' } });
  const hazardB = await rawDb.hazardAssessment.create({ data: { ownerId: userB.id, hazardType: 'drought', severity: 'watch', status: 'draft', latitude: 2, longitude: 2, observedFrom: periodStart, observedTo: periodEnd, methodVersion: '1', evidenceJson: '{}', limitationsJson: '{}', confidenceJson: '{}' } });
  const alertA = await rawDb.intelligenceAlert.create({ data: { assessmentId: hazardA.id, ownerId: userA.id, status: 'issued', issuedByUserId: userA.id, issuedAt: new Date() } });
  const alertB = await rawDb.intelligenceAlert.create({ data: { assessmentId: hazardB.id, ownerId: userB.id, status: 'issued', issuedByUserId: userB.id, issuedAt: new Date() } });
  const alertDeliveryA = await rawDb.alertDelivery.create({ data: { alertId: alertA.id, ownerId: userA.id, channel: 'email', status: 'pending' } });
  const alertDeliveryB = await rawDb.alertDelivery.create({ data: { alertId: alertB.id, ownerId: userB.id, channel: 'email', status: 'pending' } });
  const foodA = await rawDb.foodSecurityAssessment.create({ data: { ownerId: userA.id, region: 'A', periodStart, periodEnd, status: 'draft', marketSummaryJson: '{}', environmentalSummaryJson: '{}', limitationsJson: '{}' } });
  const foodB = await rawDb.foodSecurityAssessment.create({ data: { ownerId: userB.id, region: 'B', periodStart, periodEnd, status: 'draft', marketSummaryJson: '{}', environmentalSummaryJson: '{}', limitationsJson: '{}' } });
  const waterA = await rawDb.waterAssessment.create({ data: { ownerId: userA.id, region: 'A', periodStart, periodEnd, productIdsJson: '[]', status: 'draft', procedureJson: '{}', limitationsJson: '{}' } });
  const waterB = await rawDb.waterAssessment.create({ data: { ownerId: userB.id, region: 'B', periodStart, periodEnd, productIdsJson: '[]', status: 'draft', procedureJson: '{}', limitationsJson: '{}' } });
  const restorationA = await rawDb.restorationProject.create({ data: { ownerId: userA.id, name: 'Restoration A', region: 'A', description: 'A', geometryGeoJson: '{"type":"Polygon","coordinates":[]}', status: 'proposed' } });
  const restorationB = await rawDb.restorationProject.create({ data: { ownerId: userB.id, name: 'Restoration B', region: 'B', description: 'B', status: 'proposed' } });
  const metricA = await rawDb.impactMetricDefinition.create({ data: { ownerId: userA.id, key: `metric-a-${suffix}`, name: 'Metric A', definition: 'A', unit: 'kg', source: 'test', securityClass: 'restricted' } });
  const metricB = await rawDb.impactMetricDefinition.create({ data: { ownerId: userB.id, key: `metric-b-${suffix}`, name: 'Metric B', definition: 'B', unit: 'kg', source: 'test', securityClass: 'restricted' } });
  const metricObservationA = await rawDb.impactMetricObservation.create({ data: { definitionId: metricA.id, ownerId: userA.id, periodStart, periodEnd, value: 1, evidenceJson: '{}', verificationStatus: 'unverified', measuredAt: new Date() } });
  const metricObservationB = await rawDb.impactMetricObservation.create({ data: { definitionId: metricB.id, ownerId: userB.id, periodStart, periodEnd, value: 2, evidenceJson: '{}', verificationStatus: 'unverified', measuredAt: new Date() } });
  const cooperativeA = await rawDb.cooperative.create({ data: { ownerId: userA.id, name: 'Cooperative A', region: 'A', description: 'A', status: 'active' } });
  const cooperativeB = await rawDb.cooperative.create({ data: { ownerId: userB.id, name: 'Cooperative B', region: 'B', description: 'B', status: 'active' } });
  const cooperativeMembershipA = await rawDb.cooperativeMembership.create({ data: { cooperativeId: cooperativeA.id, ownerId: userA.id, userId: userA.id, role: 'owner', status: 'active' } });
  const cooperativeMembershipB = await rawDb.cooperativeMembership.create({ data: { cooperativeId: cooperativeB.id, ownerId: userB.id, userId: userB.id, role: 'owner', status: 'active' } });
  const articleA = await rawDb.knowledgeArticle.create({ data: { ownerId: userA.id, title: 'Article A', topic: 'soil', geography: 'A', language: 'en', content: 'A', evidenceJson: '[]', applicability: '{}', limitations: '[]', license: 'CC0', status: 'draft' } });
  const articleB = await rawDb.knowledgeArticle.create({ data: { ownerId: userB.id, title: 'Article B', topic: 'soil', geography: 'B', language: 'en', content: 'B', evidenceJson: '[]', applicability: '{}', limitations: '[]', license: 'CC0', status: 'draft' } });
  const mutationA = await rawDb.offlineMutation.create({ data: { ownerId: userA.id, userId: userA.id, entityType: 'Field', entityId: fieldA.id, clientMutationId: `mutation-${suffix}-a`, baseVersion: 1, operation: 'update', payloadJson: '{}', status: 'pending' } });
  const mutationB = await rawDb.offlineMutation.create({ data: { ownerId: userB.id, userId: userB.id, entityType: 'Field', entityId: fieldB.id, clientMutationId: `mutation-${suffix}-b`, baseVersion: 1, operation: 'update', payloadJson: '{}', status: 'pending' } });
  const publicFood = await rawDb.foodSecurityAssessment.create({ data: { region: 'Public', periodStart, periodEnd, status: 'published', marketSummaryJson: '{}', environmentalSummaryJson: '{}', limitationsJson: '{}', reviewerId: userC.id, publishedAt: new Date() } });
  const publicWater = await rawDb.waterAssessment.create({ data: { region: 'Public', periodStart, periodEnd, productIdsJson: '[]', status: 'published', procedureJson: '{}', limitationsJson: '{}', reviewerId: userC.id, publishedAt: new Date() } });
  const publicHazard = await rawDb.hazardAssessment.create({ data: { hazardType: 'drought', severity: 'watch', status: 'published', latitude: 0, longitude: 0, observedFrom: periodStart, observedTo: periodEnd, methodVersion: '1', evidenceJson: '{}', limitationsJson: '{}', confidenceJson: '{}', reviewerId: userC.id, publishedAt: new Date() } });
  const publicArticle = await rawDb.knowledgeArticle.create({ data: { title: 'Public article', topic: 'soil', geography: 'Public', language: 'en', content: 'Public', evidenceJson: '[]', applicability: '{}', limitations: '[]', license: 'CC0', status: 'published', reviewerId: userC.id } });

  const tenantFixtures = [
    ['Field', fieldA.id, fieldB.id],
    ['FarmActivity', activityA.id, activityB.id],
    ['CommunityReport', reportA.id, reportB.id],
    ['CommunityAttachment', attachmentA.id, attachmentB.id],
    ['Incident', incidentA.id, incidentB.id],
    ['FieldAssessment', assessmentA.id, assessmentB.id],
    ['Intervention', interventionA.id, interventionB.id],
    ['HazardAssessment', hazardA.id, hazardB.id],
    ['IntelligenceAlert', alertA.id, alertB.id],
    ['AlertDelivery', alertDeliveryA.id, alertDeliveryB.id],
    ['FoodSecurityAssessment', foodA.id, foodB.id],
    ['WaterAssessment', waterA.id, waterB.id],
    ['RestorationProject', restorationA.id, restorationB.id],
    ['ImpactMetricDefinition', metricA.id, metricB.id],
    ['ImpactMetricObservation', metricObservationA.id, metricObservationB.id],
    ['Cooperative', cooperativeA.id, cooperativeB.id],
    ['CooperativeMembership', cooperativeMembershipA.id, cooperativeMembershipB.id],
    ['KnowledgeArticle', articleA.id, articleB.id],
    ['OfflineMutation', mutationA.id, mutationB.id],
  ] as const;

  async function visibleFarmIds(userId: string | null, organizationId: string | null): Promise<string[]> {
    // A separate transaction is required because SET LOCAL ends with the
    // transaction that created the scoped client above.
    return rawDb.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL ROLE terrafield_app`;
      await tx.$executeRaw`SELECT set_config('app.user_id', ${userId ?? ''}, true)`;
      await tx.$executeRaw`SELECT set_config('app.organization_id', ${organizationId ?? ''}, true)`;
      const rows = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "Farm"`;
      return rows.map((row) => row.id);
    });
  }
  async function visibleSecurityIds(table: 'Subscription' | 'ToolExecution' | 'EvidenceReference' | 'OutboxEvent' | 'DeliveryReceipt', userId: string | null, organizationId: string | null): Promise<string[]> {
    return rawDb.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL ROLE terrafield_app`;
      await tx.$executeRaw`SELECT set_config('app.user_id', ${userId ?? ''}, true)`;
      await tx.$executeRaw`SELECT set_config('app.organization_id', ${organizationId ?? ''}, true)`;
      const queries = {
        Subscription: tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "Subscription"`,
        ToolExecution: tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "ToolExecution"`,
        EvidenceReference: tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "EvidenceReference"`,
        OutboxEvent: tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "OutboxEvent"`,
        DeliveryReceipt: tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "DeliveryReceipt"`,
      };
      return (await queries[table]).map((row) => row.id);
    });
  }

  async function visibleDomainIds(table: typeof tenantFixtures[number][0], userId: string | null, organizationId: string | null): Promise<string[]> {
    return rawDb.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL ROLE terrafield_app`;
      await tx.$executeRaw`SELECT set_config('app.user_id', ${userId ?? ''}, true)`;
      await tx.$executeRaw`SELECT set_config('app.organization_id', ${organizationId ?? ''}, true)`;
      const queries = {
        Field: tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "Field"`,
        FarmActivity: tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "FarmActivity"`,
        CommunityReport: tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "CommunityReport"`,
        CommunityAttachment: tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "CommunityAttachment"`,
        Incident: tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "Incident"`,
        FieldAssessment: tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "FieldAssessment"`,
        Intervention: tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "Intervention"`,
        HazardAssessment: tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "HazardAssessment"`,
        IntelligenceAlert: tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "IntelligenceAlert"`,
        AlertDelivery: tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "AlertDelivery"`,
        FoodSecurityAssessment: tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "FoodSecurityAssessment"`,
        WaterAssessment: tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "WaterAssessment"`,
        RestorationProject: tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "RestorationProject"`,
        ImpactMetricDefinition: tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "ImpactMetricDefinition"`,
        ImpactMetricObservation: tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "ImpactMetricObservation"`,
        Cooperative: tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "Cooperative"`,
        CooperativeMembership: tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "CooperativeMembership"`,
        KnowledgeArticle: tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "KnowledgeArticle"`,
        OfflineMutation: tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "OfflineMutation"`,
      };
      return (await queries[table]).map((row) => row.id);
    });
  }

  async function organizationVisible(userId: string, organizationId: string): Promise<boolean> {
    return rawDb.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL ROLE terrafield_app`;
      await tx.$executeRaw`SELECT set_config('app.user_id', ${userId}, true)`;
      await tx.$executeRaw`SELECT set_config('app.organization_id', ${''}, true)`;
      const rows = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "Organization" WHERE id = ${organizationId}`;
      return rows.length === 1;
    });
  }


  afterAll(async () => {
    await rawDb.$disconnect();
    if (__previousDatabaseUrl === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = __previousDatabaseUrl;
    await database.drop();
  }, 30_000);

  test('migration history is complete and PostGIS is never faked', async () => {
    const migrations = await rawDb.$queryRaw<Array<{
      migrationName: string;
      finishedAt: Date | null;
      rolledBackAt: Date | null;
      appliedStepsCount: number;
    }>>`SELECT "migration_name" AS "migrationName", "finished_at" AS "finishedAt",
              "rolled_back_at" AS "rolledBackAt", "applied_steps_count" AS "appliedStepsCount"
         FROM "_prisma_migrations"`;
    expect(migrations.length).toBeGreaterThan(0);
    expect(migrations.every((migration) => migration.finishedAt !== null)).toBe(true);
    expect(migrations.every((migration) => migration.rolledBackAt === null)).toBe(true);
    expect(migrations.every((migration) => migration.appliedStepsCount === 1)).toBe(true);

    const extensions = await rawDb.$queryRaw<Array<{ extname: string }>>`SELECT extname FROM pg_extension`;
    const hasPostgis = extensions.some((extension) => extension.extname === 'postgis');
    expect(hasPostgis).toBe(process.env.TERRAFIELD_TEST_WITHOUT_POSTGIS !== '1');
  }, 30_000);

  test('policies hide private rows from anonymous and foreign tenants', async () => {
    const anonymous = await visibleFarmIds(null, null);
    expect(anonymous).toContain(publicFarm.id);
    expect(anonymous).not.toContain(farmA.id);
    expect(anonymous).not.toContain(farmB.id);
    expect(anonymous).not.toContain(orgFarm.id);

    const a = await visibleFarmIds(userA.id, null);
    expect(a).toContain(publicFarm.id);
    expect(a).toContain(farmA.id);
    expect(a).not.toContain(farmB.id);
    expect(a).not.toContain(orgFarm.id);

    const b = await visibleFarmIds(userB.id, null);
    expect(b).toContain(farmB.id);
    expect(b).not.toContain(farmA.id);
    expect(b).not.toContain(orgFarm.id);

    const c = await visibleFarmIds(userC.id, null);
    expect(c).not.toContain(farmA.id);
    expect(c).not.toContain(farmB.id);
    expect(c).not.toContain(orgFarm.id);
  }, 30_000);

  test('active organization membership unlocks organization rows at the database layer', async () => {
    const member = await visibleFarmIds(userB.id, organization.id);
    expect(member).toContain(orgFarm.id);
    expect(member).toContain(farmB.id);
    expect(member).not.toContain(farmA.id);
  }, 30_000);

  test('subscriptions, governance children, outbox events and receipts inherit parent scope', async () => {
    expect(await visibleSecurityIds('Subscription', userA.id, null)).toEqual(expect.arrayContaining([personalSubscription.id]));
    expect(await visibleSecurityIds('Subscription', userA.id, null)).not.toContain(orgSubscription.id);
    expect(await visibleSecurityIds('Subscription', userB.id, otherOrganization.id)).toContain(otherSubscription.id);
    expect(await visibleSecurityIds('Subscription', userB.id, otherOrganization.id)).not.toContain(orgSubscription.id);

    expect(await visibleSecurityIds('ToolExecution', userA.id, null)).toContain(toolA.id);
    expect(await visibleSecurityIds('ToolExecution', userA.id, null)).not.toContain(toolB.id);
    expect(await visibleSecurityIds('EvidenceReference', userB.id, otherOrganization.id)).toContain(evidenceB.id);
    expect(await visibleSecurityIds('EvidenceReference', userB.id, otherOrganization.id)).not.toContain(evidenceA.id);

    expect(await visibleSecurityIds('OutboxEvent', userA.id, null)).toEqual(expect.arrayContaining([outboxA.id]));
    expect(await visibleSecurityIds('OutboxEvent', userA.id, null)).not.toContain(outboxOrg.id);
    expect(await visibleSecurityIds('OutboxEvent', userA.id, organization.id)).toContain(outboxOrg.id);
    expect(await visibleSecurityIds('OutboxEvent', userA.id, organization.id)).not.toContain(outboxSpoof.id);
    expect(await visibleSecurityIds('OutboxEvent', userB.id, otherOrganization.id)).toContain(outboxB.id);
    expect(await visibleSecurityIds('OutboxEvent', userB.id, otherOrganization.id)).not.toContain(outboxA.id);
    expect(await visibleSecurityIds('DeliveryReceipt', userA.id, null)).toContain(receiptA.id);
    expect(await visibleSecurityIds('DeliveryReceipt', userA.id, null)).not.toContain(receiptB.id);
  }, 30_000);

  test('new tenant tables reject foreign-parent inserts and allow owned outbox work', async () => {
    const inserted = await rawDb.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL ROLE terrafield_app`;
      await tx.$executeRaw`SELECT set_config('app.user_id', ${userA.id}, true)`;
      await tx.$executeRaw`SELECT set_config('app.organization_id', ${''}, true)`;
      return tx.outboxEvent.create({ data: { aggregateType: 'Farm', aggregateId: farmA.id, eventType: 'rls.owned', payload: '{}' } });
    });
    expect(inserted.id).toBeString();
    await rawDb.outboxEvent.delete({ where: { id: inserted.id } });

    const rejected = async (operation: () => Promise<unknown>): Promise<boolean> => {
      try { await operation(); return false; } catch { return true; }
    };
    const foreignDomainInsert = (operation: (tx: Prisma.TransactionClient) => Promise<unknown>) => rejected(() => rawDb.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL ROLE terrafield_app`;
      await tx.$executeRaw`SELECT set_config('app.user_id', ${userA.id}, true)`;
      await tx.$executeRaw`SELECT set_config('app.organization_id', ${''}, true)`;
      return operation(tx);
    }));
    const foreignSubscription = await rejected(() => rawDb.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL ROLE terrafield_app`;
      await tx.$executeRaw`SELECT set_config('app.user_id', ${userA.id}, true)`;
      await tx.$executeRaw`SELECT set_config('app.organization_id', ${''}, true)`;
      return tx.subscription.create({ data: { organizationId: otherOrganization.id, planId: plan.id } });
    }));
    const foreignTool = await rejected(() => rawDb.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL ROLE terrafield_app`;
      await tx.$executeRaw`SELECT set_config('app.user_id', ${userA.id}, true)`;
      return tx.toolExecution.create({ data: { agentRunId: agentB.id, toolName: 'test', inputJson: '{}', permission: 'allowed', status: 'succeeded' } });
    }));
    const foreignOutbox = await rejected(() => rawDb.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL ROLE terrafield_app`;
      await tx.$executeRaw`SELECT set_config('app.user_id', ${userA.id}, true)`;
      return tx.outboxEvent.create({ data: { aggregateType: 'Farm', aggregateId: farmB.id, eventType: 'rls.foreign', payload: '{}' } });
    }));
    const domainInsertsRejected = [
      await foreignDomainInsert((tx) => tx.field.create({ data: { farmId: farmB.id, ownerId: userA.id, name: 'Foreign field', boundaryGeoJson: '{"type":"Polygon","coordinates":[]}' } })),
      await foreignDomainInsert((tx) => tx.farmActivity.create({ data: { farmId: farmB.id, ownerId: userA.id, type: 'observation', occurredAt: new Date(), notes: 'Foreign', clientMutationId: `foreign-activity-${suffix}`, createdById: userA.id } })),
      await foreignDomainInsert((tx) => tx.communityAttachment.create({ data: { reportId: reportB.id, ownerId: userA.id, filename: 'foreign.jpg', contentType: 'image/jpeg', bytes: 10, sha256: suffix.padEnd(64, 'c'), storageRef: `test/foreign-${suffix}`, scanStatus: 'pending' } })),
      await foreignDomainInsert((tx) => tx.fieldAssessment.create({ data: { incidentId: incidentB.id, ownerId: userA.id, title: 'Foreign assessment', status: 'draft', checklistJson: '{}' } })),
      await foreignDomainInsert((tx) => tx.intervention.create({ data: { incidentId: incidentB.id, ownerId: userA.id, title: 'Foreign intervention', category: 'pest', status: 'draft' } })),
      await foreignDomainInsert((tx) => tx.intelligenceAlert.create({ data: { assessmentId: hazardB.id, ownerId: userA.id, status: 'issued', issuedByUserId: userA.id, issuedAt: new Date() } })),
      await foreignDomainInsert((tx) => tx.alertDelivery.create({ data: { alertId: alertB.id, ownerId: userA.id, channel: 'sms', status: 'pending' } })),
      await foreignDomainInsert((tx) => tx.impactMetricObservation.create({ data: { definitionId: metricB.id, ownerId: userA.id, periodStart, periodEnd, value: 3, evidenceJson: '{}', verificationStatus: 'unverified', measuredAt: new Date('2026-02-01T00:00:00.000Z') } })),
      await foreignDomainInsert((tx) => tx.cooperativeMembership.create({ data: { cooperativeId: cooperativeB.id, ownerId: userA.id, userId: userA.id, role: 'member', status: 'active' } })),
    ];
    expect([foreignSubscription, foreignTool, foreignOutbox]).toEqual([true, true, true]);
    expect(domainInsertsRejected).toEqual(Array(9).fill(true));
  }, 30_000);

  test('raster artifact uniqueness includes owner and organization scope', async () => {
    const artifactRef = `raster:shared-${suffix}`;
    const data = { filename: 'shared.tif', format: 'GeoTIFF', sourceHash: suffix, artifactRef, artifactBytes: 10, statsJson: '{}', lineageJson: '{}' };
    const personalA = await rawDb.rasterAsset.create({ data: { ...data, ownerId: userA.id } });
    await rawDb.rasterAsset.create({ data: { ...data, ownerId: userB.id } });
    await rawDb.rasterAsset.create({ data: { ...data, ownerId: userA.id, organizationId: organization.id } });
    expect(personalA).toMatchObject({ scanStatus: 'pending', scannedAt: null });
    const duplicate = await rawDb.rasterAsset.create({ data: { ...data, ownerId: userA.id } }).then(() => null, (error: unknown) => error);
    expect(duplicate).toMatchObject({ code: 'P2002' });
  }, 30_000);

  test('organization creator bootstrap access ends when membership is removed', async () => {
    const bootstrap = await rawDb.organization.create({ data: { name: `Bootstrap ${suffix}`, slug: `bootstrap-${suffix}`, createdById: userC.id } });
    expect(await organizationVisible(userC.id, bootstrap.id)).toBe(true);
    const membership = await rawDb.membership.create({ data: { organizationId: bootstrap.id, userId: userC.id, role: 'owner' } });
    await rawDb.membership.delete({ where: { id: membership.id } });
    expect((await rawDb.organization.findUniqueOrThrow({ where: { id: bootstrap.id } })).createdById).toBeNull();
    expect(await organizationVisible(userC.id, bootstrap.id)).toBe(false);
  }, 30_000);

  test('cross-tenant writes affect zero rows under RLS', async () => {
    const changed = await rawDb.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL ROLE terrafield_app`;
      await tx.$executeRaw`SELECT set_config('app.user_id', ${userA.id}, true)`;
      await tx.$executeRaw`SELECT set_config('app.organization_id', ${''}, true)`;
      return tx.$executeRaw`UPDATE "Farm" SET name = 'stolen' WHERE id = ${farmB.id}`;
    });
    expect(changed).toBe(0);
    const stored = await rawDb.farm.findUniqueOrThrow({ where: { id: farmB.id }, select: { name: true } });
    expect(stored.name).toBe(`RLS B ${suffix}`);
  }, 30_000);

  test('new domain tables enforce owner isolation and active organization membership', async () => {
    const failures: string[] = [];
    for (const [table, ownedId, foreignId] of tenantFixtures) {
      const owned = await visibleDomainIds(table, userA.id, null);
      const anonymous = await visibleDomainIds(table, null, null);
      if (!owned.includes(ownedId)) failures.push(`${table}: owner cannot read owned row`);
      if (owned.includes(foreignId)) failures.push(`${table}: owner can read foreign row`);
      if (anonymous.includes(ownedId) || anonymous.includes(foreignId)) failures.push(`${table}: anonymous can read private row`);
    }
    expect(failures).toEqual([]);
    expect(await visibleDomainIds('Field', userB.id, organization.id)).toContain(orgField.id);
    expect(await visibleDomainIds('Field', userC.id, organization.id)).not.toContain(orgField.id);
  }, 60_000);

  test('community and reviewed domain rows are public only through explicit publication state', async () => {
    const anonymousReports = await visibleDomainIds('CommunityReport', null, null);
    expect(anonymousReports).toContain(publicReport.id);
    expect(anonymousReports).not.toContain(anonymousPrivateReport.id);
    expect(await visibleDomainIds('KnowledgeArticle', null, null)).toContain(publicArticle.id);
    expect(await visibleDomainIds('FoodSecurityAssessment', null, null)).toContain(publicFood.id);
    expect(await visibleDomainIds('WaterAssessment', null, null)).toContain(publicWater.id);
    expect(await visibleDomainIds('HazardAssessment', null, null)).toContain(publicHazard.id);
  }, 30_000);

  test('new domain tables reject cross-tenant writes', async () => {
    const changed = await rawDb.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL ROLE terrafield_app`;
      await tx.$executeRaw`SELECT set_config('app.user_id', ${userA.id}, true)`;
      await tx.$executeRaw`SELECT set_config('app.organization_id', ${''}, true)`;
      return [
        await tx.field.updateMany({ where: { id: fieldB.id }, data: { name: 'stolen' } }),
        await tx.farmActivity.updateMany({ where: { id: activityB.id }, data: { notes: 'stolen' } }),
        await tx.offlineMutation.updateMany({ where: { id: mutationB.id }, data: { status: 'synced' } }),
        await tx.foodSecurityAssessment.updateMany({ where: { id: foodB.id }, data: { status: 'published' } }),
        await tx.waterAssessment.updateMany({ where: { id: waterB.id }, data: { status: 'published' } }),
      ];
    });
    expect(changed.map((result) => result.count)).toEqual([0, 0, 0, 0, 0]);
  }, 30_000);
}
