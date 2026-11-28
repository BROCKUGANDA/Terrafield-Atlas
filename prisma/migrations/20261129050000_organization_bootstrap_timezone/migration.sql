-- Prisma persists DateTime defaults as UTC values in TIMESTAMP(3) columns.
-- Compare that UTC wall-clock value explicitly instead of relying on the
-- database session timezone when granting the short-lived creator bootstrap.
CREATE OR REPLACE FUNCTION app.can_bootstrap_organization(p_organization_id text, p_creator_id text)
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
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
        'SELECT (o."createdAt" AT TIME ZONE ''UTC'') > CURRENT_TIMESTAMP - INTERVAL ''5 minutes''
           AND NOT EXISTS (
             SELECT 1 FROM %I."Membership" m
              WHERE m."organizationId" = o.id AND m."userId" = o."createdById"
           )
           FROM %I."Organization" o WHERE o.id = $1', target_schema, target_schema
    ) USING p_organization_id INTO allowed;
    RETURN COALESCE(allowed, false);
END;
$$;
