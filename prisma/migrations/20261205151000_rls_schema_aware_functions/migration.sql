-- Make RLS helper functions schema-aware. The original functions hardcoded
-- public."Membership"/public."WebhookEndpoint", which breaks schema-isolated
-- disposable test databases (and any non-public deployment schema) once the
-- tenant role is actually enforced.
CREATE OR REPLACE FUNCTION app.can_access_org(p_organization_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  allowed boolean;
  target_schema text := COALESCE(NULLIF(current_setting('app.schema', true), ''), 'public');
BEGIN
  IF p_organization_id IS NULL OR app.current_user_id() IS NULL THEN
    RETURN false;
  END IF;
  EXECUTE format(
    'SELECT EXISTS (
      SELECT 1 FROM %I."Membership"
      WHERE "organizationId" = $1 AND "userId" = $2 AND status = ''active''
    )',
    target_schema
  ) USING p_organization_id, app.current_user_id() INTO allowed;
  RETURN allowed;
END;
$$;

CREATE OR REPLACE FUNCTION app.can_read_webhook_delivery(p_endpoint_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  allowed boolean;
  target_schema text := COALESCE(NULLIF(current_setting('app.schema', true), ''), 'public');
BEGIN
  EXECUTE format(
    'SELECT EXISTS (
      SELECT 1 FROM %I."WebhookEndpoint" e
      WHERE e."id" = $1 AND app.can_access_org(e."organizationId")
    )',
    target_schema
  ) USING p_endpoint_id INTO allowed;
  RETURN allowed;
END;
$$;
