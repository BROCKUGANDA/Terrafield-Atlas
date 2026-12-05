# TerraField Atlas — Technical Risk Register

Date: 2026-11-28  
Scoring: likelihood and impact are Low/Medium/High/Critical. Status is Open, Mitigating, Accepted or Closed. Evidence references are repository-relative.

| ID | Risk | Likelihood | Impact | Status | Evidence | Mitigation / release gate |
|---|---|---:|---:|---|---|---|
| R-001 | A satellite detection or modeled value is presented as a verified field condition | Medium | Critical | Open | `src/lib/adapters/gibsFires.ts`, `src/lib/adapters/soilgrids.ts` | Preserve source-type labels; review workflow before incident publication; adversarial UI/API tests |
| R-002 | Cross-tenant exposure through a new domain or owner-role worker path | Medium | Critical | Open | `src/lib/tenant-db.ts`, RLS migrations, `tests/tenant-rls.integration.ts` | Add RLS policy and cross-tenant tests with every new table; narrow worker contexts |
| R-003 | Provider outage or stale cache is mistaken for current coverage | High | High | Mitigating | `src/lib/source-health.ts`, `tests/provider-resilience.test.ts` | Nine-state health model; freshness in every response; coverage-gap versus outage tests |
| R-004 | Local `DATABASE_URL` is SQLite while production schema is PostgreSQL | High | High | Open | `.env` scheme observed as `file:`; `prisma/schema.prisma` | Disposable PostgreSQL required for integration; preflight rejects non-PostgreSQL production URLs |
| R-005 | Baseline tests cannot run reproducibly on a fresh workstation | High | Medium | Open | `docker-compose.test.yml`; Docker CLI absent on Windows host | Document WSL Docker bootstrap; add environment preflight; CI remains canonical |
| R-006 | GitNexus indexing locks its database during Next.js build on Windows | Medium | Medium | Mitigating | Baseline build failed with `os error 33`; passed after indexing | Never run index and build concurrently; CI separates analysis and build |
| R-007 | Bun 1.4.2 crashes during the combined test run | Medium | High | Open | Baseline Redis-enabled run ended in a segmentation fault | Pin/re-evaluate Bun version; run suites in isolated processes; retain crash artifact |
| R-008 | Geometry is stored as JSON rather than PostGIS and accepts only simple Polygon | High | High | Open | `Farm.boundaryGeoJson`, `src/lib/geo.ts` | Add PostGIS geometry, MultiPolygon/holes/CRS validation, spatial overlap checks and migration |
| R-009 | Area and centroid use planar/vertex-average approximations | High | Medium | Open | `src/lib/geo.ts:126-152` | Use geodesic/PostGIS calculations; preserve original geometry; test antimeridian/high-latitude cases |
| R-010 | PWA manifest exists without service worker or offline mutation queue | High | High | Open | `public/manifest.webmanifest`; no service-worker/IndexedDB implementation found | Implement versioned cache, secure local queue, conflict UI and sync tests before claiming offline |
| R-011 | Role-aware navigation filters only admin, not all permissions | Medium | High | Open | `src/components/app-shell.tsx:168` | Central permission map; hide inaccessible destinations; server remains authoritative |
| R-012 | Hazard scope is fire-only; drought/flood/heat workflows are absent | High | High | Open | API inventory has `/fires` but no `/hazards`, `/drought`, `/flood` | Common assessment contract and reviewed hazard modules before publication |
| R-013 | Community reports, incidents, interventions and field assessments have no domain model | High | Critical | Open | `prisma/schema.prisma` | Add consented, audited, tenant-scoped models and human authorization paths |
| R-014 | AI surface is deterministic planning, not the specified conversational grounded system | Medium | High | Open | `AgentRun`, `ToolExecution`, `/intelligence/plans` | Build scoped model gateway and evidence contract; do not label planner as generative assistant |
| R-015 | Uploaded files lack a verified malware-scanning workflow | Medium | Critical | Open | Raster upload routes and service | Quarantine, scanner integration, hash/type/size checks; fail closed before publication |
| R-016 | Single VPS is a single failure domain for app, database and monitoring | High | High | Accepted | `docs/LIMITATIONS.md`, `compose.yaml` | Off-host backups and restore drills; measure before multi-node design |
| R-017 | Successful backup is treated as recoverable without current drill evidence | Medium | Critical | Open | `deploy/restore-drill.sh`, implementation ledger says partial | Execute timed restore to disposable infrastructure and record checksums/query verification |
| R-018 | CSP permits inline scripts | Medium | High | Accepted | `src/middleware.ts`, `docs/LIMITATIONS.md` | Move shell to dynamic rendering/nonce; remove unsafe-inline after browser regression proof |
| R-019 | Quota guard is process-local despite two web replicas | Medium | Medium | Open | `docs/SECURITY_AUDIT_2026-11-26.md` residual risk | Database advisory lock or atomic quota reservation; concurrent integration test |
| R-020 | Long-form localization and safety-critical translations are incomplete | High | High | Open | `docs/LIMITATIONS.md`, `src/lib/i18n.ts` | Human-reviewed advisory vocabulary; explicit untranslated states; locale coverage tests |
| R-021 | In-app demo operator can be mistaken for authenticated public access | Medium | High | Open | `src/components/state/store.ts`, `src/app/page.tsx` | Keep public data read-only; verified account required for private mutations; security copy |
| R-022 | HDX market records do not yet capture price type, admin area, source record ID and validation state | High | Medium | Open | `MarketPrice` schema | Additive market schema migration and unit/price-type validation; no cross-unit aggregation |
| R-023 | Science validation relies largely on hand-computed fixtures, not independent runtime packages | Medium | High | Open | `tests/stats.test.ts` | Benchmark against authoritative reference datasets/packages and persist validation results |
| R-024 | New navigation destinations could become decorative or empty | Medium | Medium | Open | Master directive; current 16-view console | Ship destination only with working API/UI/empty/error/degraded states; route reachability test |
| R-025 | Sensitive farm/community coordinates leak via exports or public views | Medium | Critical | Open | Farm centroids/boundaries, report requirements | Precision policy, export authorization, public de-identification and access audit |
| R-026 | Trend slopes compress irregular time and significance uses raw rather than BH-adjusted p | High | Critical | Mitigating | `src/lib/stats/core.ts`, `analyze.ts`; audit | Actual time deltas, complete-year rule, adjusted-p significance and reference tests |
| R-027 | Enterprise Compose cannot authenticate under RLS because tenant URL is missing | High | Critical | Mitigating | `compose.enterprise.yml`, `readyz` | Owner URL plus restricted tenant URL; boot/auth test |
| R-028 | Raster image omits imported runtime modules | High | High | Mitigating | `mini-services/raster/Dockerfile` | Copy all runtime modules; image import/health smoke |
| R-029 | Deploy rsync can delete `.env.tenant` | Medium | Critical | Mitigating | `.github/workflows/deploy.yml` | Exclude `.env*`; verify/generate tenant env before restart |
| R-030 | Webhook and stale-job recovery races permit duplicate work/delivery | Medium | High | Mitigating | `outbox-worker.ts`, `jobs/runtime.ts` | Atomic claims, conditional lease recovery and stable idempotency keys |
| R-031 | Invitation mismatch can commit consumption outside idempotency transaction | Medium | High | Mitigating | Invitation acceptance route | Validate before claim; atomic claim/membership |
| R-032 | Session revocation does not close SSE or block stale account deletion | Medium | Critical | Mitigating | Digest stream/account delete/auth | Central sessionVersion-aware validation and step-up |
| R-033 | RLS policies and creator bypass leave tenant tables exposed | Medium | Critical | Mitigating | RLS migrations | Complete policies; remove permanent creator bypass |
| R-034 | Root Caddyfile exposes query-controlled localhost proxy | Medium | Critical | Mitigating | Root `Caddyfile`, build packaging | Remove route from every distributable config |
| R-035 | Raster dataset guard rejects advertised uploads and files are not malware-scanned | High | Critical | Mitigating | `account-access.ts`, raster routes | Bounded multipart, consistent guard, quarantine/scan state |
| R-036 | Dependency release removes subpath files and breaks production build (lodash 4.18.0 vs recharts `lodash/flatMap`) | High | High | Closed | `package.json` overrides, `bun.lock` | Override pin lodash 4.17.21; frozen-lockfile installs; CI build gate before deploy |
| R-037 | Auto-promote chain silently stops at main: GITHUB_TOKEN pushes do not trigger deploy workflows | High | High | Mitigating | `.github/workflows/promote.yml`, `.github/workflows/deploy.yml` | Promote dispatches `deploy.yml` on main after push (`actions: write`); verify first promoted deploy run end-to-end before relying on unattended promotion |

## Review cadence

Review at every workstream exit and before staging/production promotion. Critical risks require a named owner, tested mitigation and rollback path. Accepted risks must appear in product limitations and operational runbooks.
