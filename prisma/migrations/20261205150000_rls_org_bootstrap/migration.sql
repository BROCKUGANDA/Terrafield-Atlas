-- Allow authenticated users to bootstrap a new organization. The previous
-- FOR ALL policy required can_access_org(id) at INSERT time, but the org row
-- and its owner membership do not exist yet (chicken-and-egg under the
-- tenant role). SELECT/UPDATE/DELETE remain restricted to accessible orgs.
DROP POLICY IF EXISTS terrafield_tenant_access ON "Organization";
DROP POLICY IF EXISTS terrafield_org_insert ON "Organization";
DROP POLICY IF EXISTS terrafield_org_select ON "Organization";
DROP POLICY IF EXISTS terrafield_org_update ON "Organization";
DROP POLICY IF EXISTS terrafield_org_delete ON "Organization";

CREATE POLICY terrafield_org_insert ON "Organization"
  FOR INSERT TO terrafield_app
  WITH CHECK (app.current_user_id() IS NOT NULL);

CREATE POLICY terrafield_org_select ON "Organization"
  FOR SELECT TO terrafield_app
  USING (id = app.current_organization_id() OR app.can_access_org(id));

CREATE POLICY terrafield_org_update ON "Organization"
  FOR UPDATE TO terrafield_app
  USING (id = app.current_organization_id() OR app.can_access_org(id))
  WITH CHECK (id = app.current_organization_id() OR app.can_access_org(id));

CREATE POLICY terrafield_org_delete ON "Organization"
  FOR DELETE TO terrafield_app
  USING (id = app.current_organization_id() OR app.can_access_org(id));
