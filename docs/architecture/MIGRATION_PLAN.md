# TerraField Atlas — Migration Plan

Date: 2026-11-28  
Rule: no destructive architecture change without a documented migration, compatibility window and rollback.

## 1. Release strategy

Use additive expand → backfill → switch → contract migrations. Every schema release has a forward Prisma/SQL migration, data validation query, application compatibility test and rollback procedure. Production uses `prisma migrate deploy`; `db:push --accept-data-loss` is not a deployment path.

| Wave | Scope | Entry gate | Exit gate | Rollback |
|---|---|---|---|---|
| 0 | Baseline, index, audit, backlog | Clean branch and recorded baseline | Required audit artifacts reviewed | Delete only artifacts created by this workstream |
| 1 | Semantic themes, shell, permission-aware navigation | Existing browser matrix recorded | All existing views reachable; a11y/contrast checks pass | Revert shell/token commit; no schema change |
| 2 | Provider contract, catalog, source health, analysis versioning | Adapter contract tests | Existing adapters wrapped without response regression | Feature-flag new contract; retain old adapter path during one release |
| 3 | Observatory/time/spatial tools | GIBS and map baseline verified | Genuine layers, metadata, dates and exports work | Disable new controls; existing explorer remains |
| 4 | Farm/field/soil/diary/rotation expansion | PostGIS migration tested on copy | Geometry and farmer E2E pass | Expand migration remains; application reads legacy JSON until backfill validated |
| 5 | Common hazards and reviewed alerts | Fire baseline preserved | Assessment/review/delivery/acknowledgement workflow passes | Disable non-fire modules; keep fire routes |
| 6 | Food, water and ecosystem domains | Source/license verification | Qualified indicators and unit tests pass | Disable unverified sources; retain HDX markets |
| 7 | Community and response | Privacy/threat review | Consent, moderation, authorization and RLS tests pass | Keep modules inaccessible; no data deletion |
| 8 | Intelligence gateway and Ask TerraField | Tool permission/evaluation suite | Grounding and cross-tenant safety pass | Disable model gateway; deterministic planner remains |
| 9 | PWA/offline/sync/localization | Cache/privacy design approved | Offline conflict and reconnect E2E pass | Unregister service worker; server remains authoritative |
| 10 | Impact observatory | Metric definitions approved | Calculations trace to real records | Hide unverified metrics; retain raw records |
| 11 | Security/performance/operations | Threat model and budgets | RLS, recovery, a11y and measured budgets pass | Roll back image; restore pre-release DB snapshot if required |
| 12 | Staging/production release | All critical gates green | Health, providers, delivery, sync and restore verified | Previous immutable image plus database restore runbook |

## 2. Database migration sequence

### 2.1 PostGIS farm geometry

1. Add `geometry(Geometry,4326)` columns and spatial indexes alongside existing JSON/centroid fields.
2. Deploy dual-read code; validate imported geometry and compare computed area/centroid.
3. Backfill in bounded batches with source hash and rejection table. Never rewrite a farmer boundary silently.
4. Switch writes to PostGIS after Polygon/MultiPolygon, holes, CRS, antimeridian, overlap and vertex-limit tests pass.
5. Contract legacy columns only after all reports, exports and clients stop reading them.

Rollback: stop backfill, switch application flag to legacy reads, retain new columns and rejection records. Do not drop populated geometry columns in the same release.

### 2.2 New domain tables

Add identity/tenancy references, foreign keys, natural keys, workflow state, timestamps and RLS policies in the same migration. Add indexes for tenant + state + time and geometry GIST indexes where spatial. Evidence and audit tables use restrictive deletion. Backfills are idempotent and resumable.

Rollback: application feature flags disable routes; additive tables remain. Destructive contraction requires a later release after verified zero reads/writes.

### 2.3 Market and observation normalization

Add native/normalized value and unit fields, source record ID, quality/validation fields and price type. Dual-write, compare aggregates, then switch. No unit conversion is applied without a versioned conversion rule. Existing rows remain queryable with explicit unknown validation state.

### 2.4 Offline synchronization

Add stable mutation IDs, entity versions, sync receipts and conflict records. Server-authoritative version checks precede writes. Rollback disables replay endpoints and service worker while preserving queued client mutations for export/recovery.

## 3. API compatibility

- Keep `/api/v1/*`; add routes rather than repurposing existing methods.
- Add optional response fields before removing or renaming fields.
- Publish OpenAPI changes and contract tests with each domain.
- Long-running work returns durable job references with terminal-state validation.
- Deprecation requires caller inventory, announced window and telemetry proving zero old-contract use.

## 4. Data backfill controls

Every backfill records source range, batch ID, input count, accepted count, rejected count, checksum and operator. Rejections retain reason and original reference. Pause on error-rate threshold; resume from last committed batch. Validate counts and canonical hashes before cutover.

## 5. Deployment and rollback

1. Take checksummed database and object-storage backup.
2. Run migrations against a restored disposable copy.
3. Deploy backward-compatible application image.
4. Run smoke, authorization, provider and workflow checks.
5. Enable new module by permission/feature flag.
6. Observe errors, latency, queue age and source freshness.
7. Roll back application image on regression; use forward-fix for additive schema.
8. Restore database only when data corruption is proven and the restore drill/runbook is followed.

## 6. Required evidence per wave

Migration log, schema diff, backfill report, API contract diff, unit/integration/RLS results, browser workflow proof, accessibility result, monitoring snapshot and rollback drill reference. A passing build alone is not a migration gate.
