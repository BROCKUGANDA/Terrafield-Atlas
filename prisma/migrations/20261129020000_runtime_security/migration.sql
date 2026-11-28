-- Runtime security claims, raster quarantine state, and parent-based RLS.

ALTER TABLE "WebhookDelivery"
  ADD COLUMN "claimHolder" TEXT,
  ADD COLUMN "claimExpiresAt" TIMESTAMP(3);
CREATE INDEX "WebhookDelivery_status_claimExpiresAt_idx"
  ON "WebhookDelivery"("status", "claimExpiresAt");

ALTER TABLE "RasterAsset"
  ADD COLUMN "scanStatus" TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN "scannedAt" TIMESTAMP(3);
ALTER TABLE "RasterAsset"
  ADD CONSTRAINT "RasterAsset_scanStatus_check"
  CHECK ("scanStatus" IN ('pending', 'clean', 'rejected'));
DROP INDEX "RasterAsset_artifactRef_key";
CREATE UNIQUE INDEX "RasterAsset_organizationId_ownerId_artifactRef_key"
  ON "RasterAsset"("organizationId", "ownerId", "artifactRef");

-- Direct tenant scope for commercial subscriptions.
ALTER TABLE "Subscription" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS terrafield_tenant_access ON "Subscription";
CREATE POLICY terrafield_tenant_access ON "Subscription" FOR ALL TO terrafield_app
  USING (app.can_read_row("ownerId", "organizationId"))
  WITH CHECK (app.can_read_row("ownerId", "organizationId"));

-- Child governance rows inherit access from their AgentRun parent.
CREATE OR REPLACE FUNCTION app.can_access_agent_run(p_agent_run_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  allowed boolean;
  target_schema text := app.current_schema_name();
BEGIN
  IF p_agent_run_id IS NULL OR app.current_user_id() IS NULL THEN
    RETURN false;
  END IF;
  EXECUTE format(
    'SELECT app.can_read_row(ar."ownerId", ar."organizationId")
       FROM %I."AgentRun" ar WHERE ar.id = $1', target_schema
  ) USING p_agent_run_id INTO allowed;
  RETURN COALESCE(allowed, false);
END;
$$;

ALTER TABLE "ToolExecution" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS terrafield_tenant_access ON "ToolExecution";
CREATE POLICY terrafield_tenant_access ON "ToolExecution" FOR ALL TO terrafield_app
  USING (app.can_access_agent_run("agentRunId"))
  WITH CHECK (app.can_access_agent_run("agentRunId"));

ALTER TABLE "EvidenceReference" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS terrafield_tenant_access ON "EvidenceReference";
CREATE POLICY terrafield_tenant_access ON "EvidenceReference" FOR ALL TO terrafield_app
  USING (app.can_access_agent_run("agentRunId"))
  WITH CHECK (app.can_access_agent_run("agentRunId"));

-- Outbox rows have no tenant column. Resolve their durable aggregate parent,
-- never the caller-controlled payload, to derive the same owner/org scope.
CREATE OR REPLACE FUNCTION app.can_access_outbox_aggregate(p_aggregate_type text, p_aggregate_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  allowed boolean;
  target_schema text := app.current_schema_name();
BEGIN
  IF (p_aggregate_type IS NULL OR p_aggregate_id IS NULL) OR app.current_user_id() IS NULL THEN
    RETURN false;
  END IF;

  CASE p_aggregate_type
    WHEN 'Organization' THEN
      EXECUTE format(
        'SELECT id = app.current_organization_id() OR app.can_access_org(id)
           FROM %I."Organization" WHERE id = $1', target_schema
      ) USING p_aggregate_id INTO allowed;
    WHEN 'Membership' THEN
      EXECUTE format(
        'SELECT "userId" = app.current_user_id() OR app.can_access_org("organizationId")
           FROM %I."Membership" WHERE id = $1', target_schema
      ) USING p_aggregate_id INTO allowed;
    WHEN 'Workspace', 'WebhookEndpoint', 'OAuthClient' THEN
      EXECUTE format(
        'SELECT app.can_access_org("organizationId")
           FROM %I."%s" WHERE id = $1', target_schema, p_aggregate_type
      ) USING p_aggregate_id INTO allowed;
    WHEN 'SoilTest', 'RotationScenario' THEN
      EXECUTE format(
        'SELECT app.can_read_row(f."ownerId", f."organizationId")
           FROM %I."%s" child JOIN %I."Farm" f ON f.id = child."farmId"
          WHERE child.id = $1', target_schema, p_aggregate_type, target_schema
      ) USING p_aggregate_id INTO allowed;
    WHEN 'OnchainPayment' THEN
      EXECUTE format(
        'SELECT app.can_read_row(i."ownerId", i."organizationId")
           FROM %I."OnchainPayment" child
           JOIN %I."OnchainPaymentIntent" i ON i.id = child."intentId"
          WHERE child.id = $1', target_schema, target_schema
      ) USING p_aggregate_id INTO allowed;
    WHEN 'Farm', 'FireWatchlist', 'ProcessingJob', 'Subscription', 'ApiKey',
         'AgentRun', 'Invoice', 'OnchainPaymentIntent', 'ReportRecord', 'RasterAsset' THEN
      EXECUTE format(
        'SELECT app.can_read_row("ownerId", "organizationId")
           FROM %I."%s" WHERE id = $1', target_schema, p_aggregate_type
      ) USING p_aggregate_id INTO allowed;
    WHEN 'FeatureFlag', 'System' THEN
      EXECUTE format(
        'SELECT "isAdmin" FROM %I."AccountUser" WHERE id = app.current_user_id()', target_schema
      ) INTO allowed;
    WHEN 'Experiment' THEN
      -- Experiment assignments have no tenant parent table.
      allowed := true;
    ELSE
      allowed := false;
  END CASE;
  RETURN COALESCE(allowed, false);
END;
$$;

CREATE OR REPLACE FUNCTION app.can_access_outbox_event(p_event_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  aggregate_type text;
  aggregate_id text;
  target_schema text := app.current_schema_name();
BEGIN
  IF p_event_id IS NULL OR app.current_user_id() IS NULL THEN
    RETURN false;
  END IF;
  EXECUTE format(
    'SELECT "aggregateType", "aggregateId" FROM %I."OutboxEvent" WHERE id = $1', target_schema
  ) USING p_event_id INTO aggregate_type, aggregate_id;
  RETURN app.can_access_outbox_aggregate(aggregate_type, aggregate_id);
END;
$$;

ALTER TABLE "OutboxEvent" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS terrafield_tenant_access ON "OutboxEvent";
CREATE POLICY terrafield_tenant_access ON "OutboxEvent" FOR ALL TO terrafield_app
  USING (app.can_access_outbox_event(id))
  WITH CHECK (app.can_access_outbox_aggregate("aggregateType", "aggregateId"));

-- Receiver receipts inherit the event's aggregate scope. The unique
-- (channel, destination, event) key remains the durable replay boundary.
ALTER TABLE "DeliveryReceipt" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS terrafield_tenant_access ON "DeliveryReceipt";
CREATE POLICY terrafield_tenant_access ON "DeliveryReceipt" FOR ALL TO terrafield_app
  USING (app.can_access_outbox_event("eventId"))
  WITH CHECK (app.can_access_outbox_event("eventId"));

-- createdById is only a short-lived INSERT...RETURNING bootstrap bridge. It
-- never grants access after the creator's membership is suspended or removed.
CREATE OR REPLACE FUNCTION app.can_bootstrap_organization(p_organization_id text, p_creator_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  allowed boolean;
  target_schema text := app.current_schema_name();
BEGIN
  IF p_organization_id IS NULL OR p_creator_id IS NULL
     OR p_creator_id <> app.current_user_id() THEN
    RETURN false;
  END IF;
  EXECUTE format(
    'SELECT o."createdAt" > CURRENT_TIMESTAMP - INTERVAL ''5 minutes''
       AND NOT EXISTS (
         SELECT 1 FROM %I."Membership" m
          WHERE m."organizationId" = o.id AND m."userId" = o."createdById"
       )
       FROM %I."Organization" o WHERE o.id = $1', target_schema, target_schema
  ) USING p_organization_id INTO allowed;
  RETURN COALESCE(allowed, false);
END;
$$;

CREATE OR REPLACE FUNCTION app.revoke_removed_organization_creator()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  target_schema text := TG_TABLE_SCHEMA;
  affected_user text;
  affected_org text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    affected_user := OLD."userId";
    affected_org := OLD."organizationId";
  ELSE
    IF NEW."status" = 'active' THEN RETURN NEW; END IF;
    affected_user := NEW."userId";
    affected_org := NEW."organizationId";
  END IF;
  EXECUTE format(
    'UPDATE %I."Organization" o SET "createdById" = NULL
      WHERE o.id = $1 AND o."createdById" = $2
        AND NOT EXISTS (
          SELECT 1 FROM %I."Membership" m
           WHERE m."organizationId" = o.id AND m."userId" = o."createdById"
             AND m.status = ''active''
        )', target_schema, target_schema
  ) USING affected_org, affected_user;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS terrafield_revoke_removed_org_creator ON "Membership";
CREATE TRIGGER terrafield_revoke_removed_org_creator
AFTER DELETE OR UPDATE OF status ON "Membership"
FOR EACH ROW EXECUTE FUNCTION app.revoke_removed_organization_creator();

DROP POLICY IF EXISTS terrafield_org_select ON "Organization";
DROP POLICY IF EXISTS terrafield_org_insert ON "Organization";
DROP POLICY IF EXISTS terrafield_org_update ON "Organization";
DROP POLICY IF EXISTS terrafield_org_delete ON "Organization";
CREATE POLICY terrafield_org_select ON "Organization" FOR SELECT TO terrafield_app
  USING (id = app.current_organization_id() OR app.can_access_org(id)
         OR app.can_bootstrap_organization(id, "createdById"));
CREATE POLICY terrafield_org_insert ON "Organization" FOR INSERT TO terrafield_app
  WITH CHECK (app.current_user_id() IS NOT NULL);
CREATE POLICY terrafield_org_update ON "Organization" FOR UPDATE TO terrafield_app
  USING (id = app.current_organization_id() OR app.can_access_org(id)
         OR app.can_bootstrap_organization(id, "createdById"))
  WITH CHECK (id = app.current_organization_id() OR app.can_access_org(id)
              OR app.can_bootstrap_organization(id, "createdById"));
CREATE POLICY terrafield_org_delete ON "Organization" FOR DELETE TO terrafield_app
  USING (id = app.current_organization_id() OR app.can_access_org(id)
         OR app.can_bootstrap_organization(id, "createdById"));
