-- PostgreSQL treats NULLs as distinct in ordinary unique indexes, so the
-- existing (organizationId, ownerId, artifactRef) key does not deduplicate
-- personal artifacts whose organizationId is NULL. Enforce that natural key
-- explicitly while retaining the organization-scoped composite key.
CREATE UNIQUE INDEX "RasterAsset_personal_ownerId_artifactRef_key"
  ON "RasterAsset"("ownerId", "artifactRef")
  WHERE "organizationId" IS NULL AND "ownerId" IS NOT NULL;
