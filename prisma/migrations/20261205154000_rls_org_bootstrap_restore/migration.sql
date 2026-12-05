-- Restore creator-bootstrap access to Organization RLS. 20261205150000_rls_org_bootstrap
-- accidentally dropped the can_bootstrap_organization() branch added by
-- 20261129020000_runtime_security, breaking INSERT...RETURNING visibility for the
-- just-created org and the creator-bootstrap contract (createdById cleared when
-- the last owner membership is removed).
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
