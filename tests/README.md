# TerraField Atlas tests

## PostgreSQL tenant/RLS integration tests

`rls.integration.ts` and `tenant-rls.integration.ts` create disposable PostgreSQL databases, apply the repository's Prisma migrations, exercise the `terrafield_app` role and transaction-local tenant settings, then drop the databases. The test account in `TEST_DATABASE_URL` therefore needs permission to create/drop databases and to let the migrations create the `terrafield_app` role when it does not already exist.

From WSL, with PostgreSQL and Redis running:

```bash
export TEST_DATABASE_URL='postgresql://postgres:postgres@127.0.0.1:5432/postgres'
export REDIS_URL='redis://127.0.0.1:6379'

TERRAFIELD_TEST_WITHOUT_POSTGIS=1 TENANT_RLS_TEST=1 \
  bun test tests/rls.integration.ts tests/tenant-rls.integration.ts
```

Without `TERRAFIELD_TEST_WITHOUT_POSTGIS=1`, migration deployment is unchanged and requires a real PostGIS extension.

### Non-PostGIS test mode

`TERRAFIELD_TEST_WITHOUT_POSTGIS=1` is test-only. The helper copies the schema and migrations to a temporary directory, removes only the `CREATE EXTENSION ... postgis` statement, and runs Prisma migration deployment against the disposable database. Prisma records the migrations and checksums for the SQL actually applied in `_prisma_migrations`; repository migrations are not modified.

Before applying SQL, the helper scans every migration for geometry/geography types and PostGIS functions. Any spatial SQL fails explicitly instead of being stubbed, skipped, or represented by a fake extension. GeoJSON text columns and ordinary latitude/longitude columns remain real PostgreSQL data, but no spatial behavior is simulated.

These suites verify PostgreSQL tenancy, row-level security, membership checks, publication visibility, and tenant-proxy behavior. They do **not** verify PostGIS installation, geometry types, spatial indexes, spatial predicates, or geography accuracy. Spatial coverage requires a PostgreSQL test environment with the real PostGIS extension and the default migration path.
