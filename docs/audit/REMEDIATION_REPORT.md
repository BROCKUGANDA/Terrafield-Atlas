# TerraField Atlas — Audit Remediation Report

Date: 2026-11-28  
Scope: Workstream 0 audit plus release-blocking correctness, security, deployment and honesty fixes discovered by the audit.

## 1. Delivered audit package

- `docs/audit/EXISTING_CAPABILITIES.md` — module-by-module implementation, data, API, jobs, security, tests, status, risks and upgrade.
- `docs/audit/BASELINE_REPORT.md` — repository surface, command results, preserved strengths and material gaps.
- `docs/audit/GAP_ANALYSIS.md` — directive-to-implementation gaps and dependency ordering.
- `docs/architecture/TARGET_ARCHITECTURE.md` — additive target topology, domain boundaries, data/science/intelligence/offline contracts.
- `docs/architecture/MIGRATION_PLAN.md` — expand/backfill/switch/contract and rollback controls.
- `docs/architecture/IMPLEMENTATION_BACKLOG.md` — 74 requirement IDs with dependencies, ownership, acceptance, security, tests and operations.
- `docs/testing/BASELINE_TEST_REPORT.md` — honest baseline and environment failure evidence.
- `docs/testing/TERRAFIELD_EDGE_CASE_REGISTER.md` — 550 distinct cases across 18 categories; planned automation is labeled.
- `docs/risks/TECHNICAL_RISK_REGISTER.md` — 35 technical risks with evidence and release gates.
- GitNexus index — 536 files, 50,553 symbols, 122,316 edges, 394 clusters and 729 flows at the audited commit.

## 2. Code remediation

### Scientific correctness

- Seasonal Mann-Kendall and Theil-Sen use actual observation years rather than compressed array positions.
- Trend analysis requires at least eight complete calendar years with all 12 usable months inside the requested period.
- Missing-day accounting includes absent calendar days and provider fill values; excluded short-month valid days are reported separately.
- Removed the inexact seasonal Hamed-Rao adaptation. Results use uncorrected Hirsch-Slack inference plus a detrended-rank serial-correlation diagnostic and explicit limitation.
- Added single-pass `applyTrendFdr`; BH-adjusted p now drives significance, direction and narrative while raw p remains available.
- Trend engine bumped to `trend-engine/2026.11-r2`; methodology, system status, provenance pointer and public copy agree.

### Honesty and permissions

- Reports attach authorized organization provenance or return explicit `provenanceUnavailable`; static FIRMS status and hardcoded empty provenance were removed.
- Provenance returns real scoped job metadata and explicit request-log availability.
- Server capabilities gate mutation controls across console views. Guest access preserves public exploration without presenting guaranteed-403 write actions.
- Billing plan, invoice, settlement, void, subscription, API-key and webhook controls follow server capabilities.
- Guest deep links preserve public views while private/admin views require verified authorization.

### Runtime security

- Webhook deliveries are atomically claimed with expiry, ownership-guarded completion, crash recovery and stable `idempotency-key` headers.
- Job leases are transactionally acquired/renewed/released; stale recovery uses `FOR UPDATE SKIP LOCKED` and holder/expiry-conditional deletion.
- Invitation acceptance atomically requires normalized email equality; mismatches consume nothing.
- Session-version authentication is applied to SSE and account deletion with transactional revocation rechecks.
- OAuth-only deletion returns explicit `501 PASSWORD_STEP_UP_UNAVAILABLE`; UI provides support/reauthentication guidance without claiming deletion.
- RLS now covers subscriptions, governance children, outbox events and delivery receipts through parent relations.
- Organization creator bootstrap access is time-bounded and revoked on membership removal.
- Additive migration: `prisma/migrations/20261129020000_runtime_security`.

### Raster uploads

- Dataset/stats multipart requests bypass the JSON-body guard while retaining authentication, origin, permission, feature, entitlement and rate checks.
- Streaming multipart limits: 50 MiB/file, 52 MiB/request, chunked/declared oversize rejection, duplicate-file rejection and bounded service responses.
- Validates CRS/georeferencing, coordinates, nodata, pixel/output size, dataset format, lineage, statistics and artifact metadata.
- Tenant-scoped artifact references and clean-only, permission-checked asset listing.
- Configurable `RASTER_SCANNER_URL`: missing/failed/unknown scans remain pending; rejected uploads fail closed; only explicit clean permits publication.
- Byte download remains intentionally unavailable and is not represented as a metadata-only download.

### Deployment and CI

- Enterprise Compose keeps owner `DATABASE_URL` and adds restricted `TENANT_DATABASE_URL`.
- Raster image includes all imported runtime modules.
- Deploy rsync/tar excludes `.env*`; release paths generate and validate `.env.tenant` before restart.
- Root Caddyfile no longer contains a query-controlled localhost proxy.
- CI adds RLS/tenant-proxy tests, Python raster tests, Compose validation and raster image build/save/load/import smoke; deploy requires reusable CI.
- ESLint ignores generated `.gitnexus` tooling.

## 3. Final verification

| Check | Result |
|---|---|
| `bun run lint` | PASS: 0 errors, 3 warnings |
| `bun run typecheck` | PASS: 0 diagnostics |
| Focused Bun tests: stats, adapters, deployment, raster upload safety | PASS: 74/74, 262 assertions |
| Python raster tests: processing, dataset processing, upload safety | PASS: 18/18 |
| `prisma validate` with PostgreSQL URL | PASS |
| `bun run build` | PASS: 81 static pages generated; standalone copy completed |

Warnings are pre-existing unused bindings in `landing.tsx` and `auth.ts`. Build also reports existing Next middleware deprecation, Node deprecation and Edge-runtime instrumentation warnings.

## 4. Not verified / still blocked

- Full unit and integration suites: disposable PostgreSQL/PostGIS unavailable. WSL PostgreSQL 18 exists but PostGIS is not installed; Docker daemon requires interactive sudo.
- Database migration execution and new RLS policies against a real disposable cluster.
- Browser E2E for guest deep links/capability gates and physical-device accessibility.
- Live NASA/ISRIC/WFP/FIRMS provider acceptance.
- Real `RASTER_SCANNER_URL` acceptance; absent scanner intentionally leaves uploads pending.
- Production deploy, off-host backup and restore drill.
- Snyk scan: CLI/tool unavailable in this environment.
- Full master-directive domains beyond the audit/remediation scope remain in the requirement backlog; this report does not claim the complete transformation is finished.

## 5. Capability status after remediation

| Capability | Implementation | Tests | Live integration | Status |
|---|---|---|---|---|
| Trend statistics r2 | `src/lib/stats/*` | Focused stats/adapter tests pass | Stored observations required | PARTIALLY VERIFIED |
| Rotation engine | `src/lib/crops/rotation-engine.ts` | Existing rotation tests | None required | VERIFIED for deterministic engine |
| Provenance/report integrity | Reports/provenance routes | Focused tests pass | Database required for full proof | PARTIALLY VERIFIED |
| Capability-gated UI | Shell/views/capability API | Typecheck/build; browser E2E pending | None required | PARTIALLY VERIFIED |
| Runtime concurrency/revocation | Jobs/outbox/auth/SSE | Focused tests exist; DB suites blocked | Disposable PostgreSQL required | PARTIALLY VERIFIED |
| RLS expansion | Runtime security migration | Schema valid; DB execution blocked | Disposable PostgreSQL/PostGIS required | PARTIALLY VERIFIED |
| Raster quarantine | Upload routes/Python scanner boundary | 18 Python + focused TS tests pass | Real scanner required | DEGRADED until scanner configured |
| Deployment/CI | Compose/Caddy/workflows/scripts | 17 deployment tests within focused gate | Staging boot pending | PARTIALLY VERIFIED |
| Offline/community/response/food/water/impact domains | Backlog only | None | Provider/institutional dependencies | NOT IMPLEMENTED |
