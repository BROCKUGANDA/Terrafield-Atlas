-- Complete outbox aggregate authorization for every intelligence-domain model.
-- This follow-up is intentionally separate because 20261129030000 may already be
-- applied. The function is VOLATILE so its dynamic lookups observe domain rows
-- created earlier in the same serializable idempotency transaction.

CREATE OR REPLACE FUNCTION app.can_access_outbox_aggregate(p_aggregate_type text, p_aggregate_id text)
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    target_schema text := app.current_schema_name();
    parent_table text;
    parent_column text;
    allowed boolean;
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
        WHEN 'FieldAssessment', 'Intervention' THEN
            parent_table := 'Incident';
            parent_column := 'incidentId';
        WHEN 'IntelligenceAlert' THEN
            parent_table := 'HazardAssessment';
            parent_column := 'assessmentId';
        WHEN 'AlertDelivery' THEN
            parent_table := 'IntelligenceAlert';
            parent_column := 'alertId';
        WHEN 'ImpactMetricObservation' THEN
            parent_table := 'ImpactMetricDefinition';
            parent_column := 'definitionId';
        WHEN 'CooperativeMembership' THEN
            parent_table := 'Cooperative';
            parent_column := 'cooperativeId';
        WHEN 'Farm', 'FireWatchlist', 'ProcessingJob', 'Subscription', 'ApiKey',
             'AgentRun', 'Invoice', 'OnchainPaymentIntent', 'ReportRecord', 'RasterAsset' THEN
            EXECUTE format(
                'SELECT app.can_read_row("ownerId", "organizationId")
                   FROM %I."%s" WHERE id = $1', target_schema, p_aggregate_type
            ) USING p_aggregate_id INTO allowed;
        WHEN 'Field', 'FarmActivity', 'CommunityReport', 'CommunityAttachment', 'Incident',
             'HazardAssessment', 'FoodSecurityAssessment', 'WaterAssessment',
             'RestorationProject', 'ImpactMetricDefinition', 'Cooperative',
             'KnowledgeArticle', 'OfflineMutation' THEN
            EXECUTE format(
                'SELECT app.can_access_tenant_row("ownerId", "organizationId")
                   FROM %I."%s" WHERE id = $1', target_schema, p_aggregate_type
            ) USING p_aggregate_id INTO allowed;
        WHEN 'FeatureFlag', 'System' THEN
            EXECUTE format(
                'SELECT "isAdmin" FROM %I."AccountUser" WHERE id = app.current_user_id()', target_schema
            ) INTO allowed;
        WHEN 'Experiment' THEN
            allowed := true;
        ELSE
            allowed := false;
    END CASE;

    IF parent_table IS NOT NULL THEN
        EXECUTE format(
            'SELECT app.can_access_tenant_parent(%L, child.%I, child."ownerId", child."organizationId")
               FROM %I."%s" child WHERE child.id = $1',
            parent_table, parent_column, target_schema, p_aggregate_type
        ) USING p_aggregate_id INTO allowed;
    END IF;
    RETURN COALESCE(allowed, false);
END;
$$;

-- INSERT ... RETURNING also evaluates the SELECT policy. A STABLE event lookup
-- can use the pre-insert snapshot and fail to see the row being returned, even
-- though the aggregate WITH CHECK succeeds. VOLATILE makes that lookup observe
-- the current command's newly inserted row.
CREATE OR REPLACE FUNCTION app.can_access_outbox_event(p_event_id text)
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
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

-- SELECT/INSERT RETURNING can evaluate the policy before a self-referential
-- lookup by event id can observe the new row. Authorize directly from the
-- event's durable aggregate columns instead; payload and caller input are never
-- consulted. This is equivalent for existing rows and works for new inserts.
DROP POLICY IF EXISTS terrafield_tenant_access ON "OutboxEvent";
CREATE POLICY terrafield_tenant_access ON "OutboxEvent" FOR ALL TO terrafield_app
  USING (app.can_access_outbox_aggregate("aggregateType", "aggregateId"))
  WITH CHECK (app.can_access_outbox_aggregate("aggregateType", "aggregateId"));
