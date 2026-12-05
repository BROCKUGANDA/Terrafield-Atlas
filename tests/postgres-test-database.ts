import { randomUUID } from 'node:crypto';
import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { copyFileSync, cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';

const SCHEMA_NAME = /^[a-z][a-z0-9_]{0,50}$/;
const DATABASE_NAME = /^[a-z][a-z0-9_]{0,50}$/;

export function disposableDatabaseUrl(): string {
  const value = process.env.TEST_DATABASE_URL;
  if (!value || !/^postgres(ql)?:\/\//.test(value)) {
    throw new Error('TEST_DATABASE_URL must point to a disposable PostgreSQL database');
  }
  return value;
}

export function databaseUrlForSchema(baseUrl: string, schema: string): string {
  if (!SCHEMA_NAME.test(schema)) throw new Error(`Unsafe test schema name: ${schema}`);
  const url = new URL(baseUrl);
  url.searchParams.set('schema', schema);
  return url.toString();
}

export async function createPostgresTestDatabase(prefix: string): Promise<{
  url: string;
  schema: string;
  drop: () => Promise<void>;
}> {
  const baseUrl = disposableDatabaseUrl();
  const schema = `${prefix.toLowerCase()}_${randomUUID().replaceAll('-', '')}`.slice(0, 63);
  if (!SCHEMA_NAME.test(schema)) throw new Error(`Unsafe test schema name: ${schema}`);
  const admin = new PrismaClient({ datasourceUrl: baseUrl });
  try {
    await admin.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
  } finally {
    await admin.$disconnect();
  }
  return {
    schema,
    url: databaseUrlForSchema(baseUrl, schema),
    drop: async () => {
      const cleanup = new PrismaClient({ datasourceUrl: baseUrl });
      try {
        await cleanup.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      } finally {
        await cleanup.$disconnect();
      }
    },
  };
}

export async function createEmptyPostgresTestDatabase(prefix: string): Promise<{
  url: string;
  databaseName: string;
  drop: () => Promise<void>;
}> {
  const baseUrl = disposableDatabaseUrl();
  const databaseName = `${prefix.toLowerCase()}_${randomUUID().replaceAll('-', '')}`.slice(0, 63);
  if (!DATABASE_NAME.test(databaseName)) throw new Error(`Unsafe test database name: ${databaseName}`);
  const admin = new PrismaClient({ datasourceUrl: baseUrl });
  try {
    await admin.$executeRawUnsafe(`CREATE DATABASE "${databaseName}" TEMPLATE template0`);
  } finally {
    await admin.$disconnect();
  }
  const url = new URL(baseUrl);
  url.pathname = `/${databaseName}`;
  url.searchParams.delete('schema');
  return {
    databaseName,
    url: url.toString(),
    drop: async () => {
      const cleanup = new PrismaClient({ datasourceUrl: baseUrl });
      try {
        await cleanup.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
      } finally {
        await cleanup.$disconnect();
      }
    },
  };
}

const PROJECT_ROOT = resolve(import.meta.dir, '..');
const PRISMA_CLI = resolve(PROJECT_ROOT, 'node_modules/prisma/build/index.js');
const SCHEMA_FILE = resolve(PROJECT_ROOT, 'prisma/schema.prisma');
const MIGRATIONS_DIRECTORY = resolve(PROJECT_ROOT, 'prisma/migrations');

const POSTGIS_EXTENSION_SQL = /^[\t ]*CREATE\s+EXTENSION\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:"postgis"|postgis)(?:\s+SCHEMA\s+(?:"[^"]+"|[a-z_][a-z0-9_]*))?(?:\s+VERSION\s+(?:"[^"]+"|[a-z0-9_.]+))?\s*;[\t ]*(?:\r?\n|$)/gim;
// Detect PostGIS types in SQL type positions without rejecting ordinary text
// columns such as KnowledgeArticle."geography" TEXT.
const SPATIAL_SQL_PATTERNS = [
  /\b(?:st_[a-z0-9_]+|postgis_[a-z0-9_]+|(?:add|drop)(?:geometry|geography)column|dropgeometrytable|find_srid|populate_geometry_columns|probe_geometry_columns|update_geometry_srid|geom(?:from|to)[a-z0-9_]*|as(?:text|binary|ewkt|hexewkb|hexwkb|ewkb|geojson|gml|kml|svg|x3d)|box2d|box3d|geometry|geography)\s*\(/i,
  /\b(?:returns|type)\s+(?:[a-z_][a-z0-9_]*\.)?"?(?:geometry|geography)"?\b/i,
  /\bcast\s*\([^)]*\bas\s+(?:[a-z_][a-z0-9_]*\.)?"?(?:geometry|geography)"?\b/i,
  /\bcreate\s+domain\s+(?:"[^"]+"|[a-z_][a-z0-9_]*)\s+as\s+(?:[a-z_][a-z0-9_]*\.)?"?(?:geometry|geography)"?\b/i,
  /::\s*(?:[a-z_][a-z0-9_]*\.)?"?(?:geometry|geography)"?\b/i,
  /(?:^|[,(])\s*(?:"[^"]+"|[a-z_][a-z0-9_]*)\s+(?:[a-z_][a-z0-9_]*\.)?"?(?:geometry|geography)"?\b/im,
  /\badd\s+(?:column\s+)?(?:"[^"]+"|[a-z_][a-z0-9_]*)\s+(?:[a-z_][a-z0-9_]*\.)?"?(?:geometry|geography)"?\b/i,
  /\b(?:(?:geometry|geography)_columns|spatial_ref_sys)\b/i,
  /\bcreate\s+(?:or\s+replace\s+)?(?:function|procedure)\b[^)]*(?:\(|,)\s*(?:[a-z_][a-z0-9_]*\.)?(?:geometry|geography)\b/i,
];

function sqlWithoutCommentsAndLiterals(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/^\s*--.*$/gm, ' ')
    .replace(/'(?:''|[^'])*'/g, "''");
}

export function prepareMigrationSqlWithoutPostgis(file: string, sql: string): string {
  let removedExtensions = 0;
  const withoutExtension = sql.replace(POSTGIS_EXTENSION_SQL, () => {
    removedExtensions += 1;
    return '';
  });
  const executableSql = sqlWithoutCommentsAndLiterals(withoutExtension);
  const spatialMatch = SPATIAL_SQL_PATTERNS.map((pattern) => executableSql.match(pattern)).find((match) => match !== null);
  if (spatialMatch) {
    throw new Error(
      `TERRAFIELD_TEST_WITHOUT_POSTGIS=1 cannot apply ${file}: spatial SQL uses ${spatialMatch[0]}. ` +
      'Use a PostgreSQL test database with PostGIS for spatial migrations.',
    );
  }
  if (removedExtensions === 0 && /\bcreate\s+extension\b[^;]*\bpostgis\b/i.test(sqlWithoutCommentsAndLiterals(sql))) {
    throw new Error(`TERRAFIELD_TEST_WITHOUT_POSTGIS=1 could not safely omit the PostGIS extension in ${file}`);
  }
  return withoutExtension;
}

function deployMigrationsWithoutPostgis(databaseUrl: string): SpawnSyncReturns<string> {
  const temporaryDirectory = mkdtempSync(join(tmpdir(), 'terrafield-test-migrations-'));
  try {
    const temporaryMigrations = join(temporaryDirectory, 'migrations');
    const temporarySchema = join(temporaryDirectory, 'schema.prisma');
    cpSync(MIGRATIONS_DIRECTORY, temporaryMigrations, { recursive: true });
    copyFileSync(SCHEMA_FILE, temporarySchema);

    const migrations = readdirSync(temporaryMigrations, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    for (const migration of migrations) {
      const file = join(temporaryMigrations, migration, 'migration.sql');
      const sql = readFileSync(file, 'utf8');
      writeFileSync(file, prepareMigrationSqlWithoutPostgis(`${migration}/migration.sql`, sql));
    }

    // Prisma still owns migration ordering and `_prisma_migrations` history;
    // its checksums describe the sanitized SQL actually applied to this
    // disposable database. Production migrations on disk are never changed.
    const result = spawnSync(process.execPath, [PRISMA_CLI, 'migrate', 'deploy', '--schema', temporarySchema], {
      cwd: PROJECT_ROOT,
      env: { ...process.env, DATABASE_URL: databaseUrl },
      encoding: 'utf8',
      timeout: 300_000,
    });
    if (result.error) throw result.error;
    return result;
  } finally {
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
}

export function deployMigrations(databaseUrl: string): SpawnSyncReturns<string> {
  if (process.env.TERRAFIELD_TEST_WITHOUT_POSTGIS === '1') {
    return deployMigrationsWithoutPostgis(databaseUrl);
  }
  return spawnSync(process.execPath, [PRISMA_CLI, 'migrate', 'deploy'], {
    cwd: PROJECT_ROOT,
    env: { ...process.env, DATABASE_URL: databaseUrl },
    encoding: 'utf8',
    timeout: 300_000,
  });
}

/**
 * Derive the app-role URL used by the tenant Prisma proxy. Set
 * TENANT_RLS_TEST=1 in a suite to exercise real PostgreSQL RLS coverage.
 */
export function tenantRoleUrl(databaseUrl: string): string {
  const separator = databaseUrl.includes('?') ? '&' : '?';
  return `${databaseUrl}${separator}options=-c%20role%3Dterrafield_app`;
}

export async function enableTenantRlsTest(databaseUrl: string): Promise<void> {
  const wantsRls = process.env.TENANT_RLS_TEST === '1';
  const tenantUrlConfigured = Boolean(process.env.TENANT_DATABASE_URL?.trim());
  if (!wantsRls && !tenantUrlConfigured) return;
  // Always point the scoped client at the per-test schema (ambient CI env may
  // carry the base URL without a schema param, which would route RLS-bound
  // queries to public and hide test data).
  process.env.TENANT_DATABASE_URL = tenantRoleUrl(databaseUrl);
  // Schema-scoped test databases are not covered by the migration's
  // `public`-schema grants; give the app role access to the active schema.
  const client = new PrismaClient({ datasourceUrl: databaseUrl });
  try {
    await client.$executeRawUnsafe(`DO $$
      DECLARE s text := current_schema();
      BEGIN
        EXECUTE format('GRANT USAGE ON SCHEMA %I TO terrafield_app', s);
        EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA %I TO terrafield_app', s);
        EXECUTE format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA %I TO terrafield_app', s);
      END $$;`);
  } catch (err) {
    // Only swallow when RLS was not explicitly requested AND there is no
    // ambient tenant URL (local partial Postgres without terrafield_app role).
    // If TENANT_DATABASE_URL was already configured (CI integration steps) or
    // TENANT_RLS_TEST=1, a grant failure means isolation is broken and must
    // not silently degrade to owner-bypass mode.
    if (wantsRls || tenantUrlConfigured) throw err;
  } finally {
    await client.$disconnect();
  }
}
