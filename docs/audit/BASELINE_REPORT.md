# TerraField Atlas — Baseline Report

Date: 2026-11-28  
Branch: `flagship/terrafield-transformation`  
Indexed commit: `7a42b555eea88ea8518dfafbecf206d8b8927991`  
Repository: `https://github.com/BROCKUGANDA/Terrafield-Atlas.git`

## 1. Scope and method

Inspected source, configuration, schema, migrations, tests and documentation rather than accepting release claims. Indexed the repository with GitNexus including PDG/taint layers. The index contains 536 files, 50,553 symbols, 122,316 edges, 394 clusters and 729 flows. No taint findings were reported; graph absence is not proof of safety.

The two case-variant directory names resolve to the same Git worktree. Existing untracked `docs/plans/E2E_TODO.md` was treated as user work and preserved.

## 2. Implementation surface

| Surface | Observed |
|---|---:|
| Next.js page files | 14 |
| API route files under `/api/v1` | 82 |
| Test-directory files | 72 |
| PostgreSQL migrations | 14 |
| Component files | 99 |
| Library files | 86 |
| Prisma models | 45 |
| Console views | 16, switched from one `/` route |
| Provider adapters | POWER, GIBS layers/fires, FIRMS, EONET, SoilGrids, STAC, HDX market prices |
| Runtime services | Two web replicas, PostgreSQL/PostGIS, Redis, worker, scheduler, outbox, Caddy, Prometheus, Grafana; separate Python raster service |

The application is a mature existing modular monolith, not an empty scaffold. It already has durable jobs, provenance, tenant RLS, OAuth client credentials, signed webhooks, market ingestion, explainable rotation and statistical analysis.

## 3. Baseline command results

| Command | Result | Evidence |
|---|---|---|
| `bun install --frozen-lockfile` | PASS | Bun 1.4.2; 789 installs / 853 packages; no changes |
| `bun run lint` | PASS with warnings | 0 errors; 2 unused-variable warnings in `src/components/views/landing.tsx:95,481` |
| `bun run typecheck` | PASS | `tsc --noEmit`, no diagnostics |
| `bun test tests/` | FAIL / incomplete | Initial: 287 pass, 49 fail, 1 error. Redis-enabled rerun reached database-dependent failures and Bun crashed |
| `bun run test:integration` | BLOCKED | 4 pass, 14 fail, 3 errors; `TEST_DATABASE_URL` absent; workflow suite then rejected SQLite `DATABASE_URL` |
| `bun run build` | PASS after indexing | Initial attempt failed on GitNexus `lbug` file lock; rerun after index completion passed |

### 3.1 Test environment diagnosis

- Local `.env` defines only `DATABASE_URL`, with protocol `file:` (SQLite). Prisma requires PostgreSQL.
- `REDIS_URL` and `TEST_REDIS_URL` were absent.
- A disposable Redis was started on `127.0.0.1:56380`; Redis-dependent unit tests then progressed.
- The combined Redis-enabled run still failed where tests require `TEST_DATABASE_URL`; Bun 1.4.2 terminated with a segmentation fault. This is a runtime/tool failure, not a passing test result.
- Docker CLI is absent on the Windows host. WSL has PostgreSQL 18 online and `psql`, but PostGIS is not installed; its Docker daemon is unavailable and noninteractive startup requires interactive sudo. No disposable PostgreSQL/PostGIS was reached.
- No production database or provider credential was used.

Raw local logs are under ignored/generated `tool-results/baseline/`; summarized evidence is recorded in `docs/testing/BASELINE_TEST_REPORT.md`.

## 4. Preserved engineering strengths

1. Real NASA POWER ingestion with missing fill values excluded rather than imputed.
2. MapLibre/GIBS visualization for MODIS true color, MOD13Q1 NDVI, SMAP L4 and VIIRS thermal anomalies.
3. Explicit distinction between GIBS visualization and quantitative science products.
4. VIIRS archive-gap accounting; 404/no-data is not zero detections.
5. SoilGrids values remain modeled and separate from farmer/laboratory samples.
6. Seasonal Mann-Kendall, Theil-Sen, confidence intervals and Benjamini-Hochberg implementation with focused tests.
7. Deterministic factor-level rotation engine with missing-data handling and no yield/profit prediction.
8. Durable PostgreSQL job ledger, BullMQ transport, leases, retries and stale recovery.
9. Transactional audit/outbox/idempotency effects.
10. Database RLS plus application tenancy guards and cross-tenant tests.
11. Signed webhook/email delivery with durable receipts and SSRF controls.
12. Provenance request ledger, source-health probes and readiness checks.
13. WFP/FIT Uganda HDX price ingestion and monthly aggregation.
14. Existing English/Swahili chrome, PWA manifest, original brand assets and browser regression scripts.
15. Deployment, monitoring and restore-drill configuration.

These are preserved baseline capabilities; they are not all independently live-verified in this audit.

## 5. Material gaps

- No PostGIS farm geometry column; boundaries are JSON with a simple Polygon-only validator and approximate area/centroid.
- No service worker, IndexedDB offline queue, background sync or conflict-resolution center.
- Hazard implementation is fire-centric; no common drought/flood/heat assessment workflow.
- No community report, incident, field assessment, intervention, cooperative or knowledge-commons domain.
- No food-security assessment, water/ecosystem observatory, planting calendar, farm diary or livestock domain.
- Market schema lacks price type, administrative area, source record ID and validation state.
- Intelligence is deterministic planning/approval, not the specified grounded conversational assistant.
- Navigation permission filtering currently special-cases administrator only.
- Raster upload path does not establish a malware-scanning workflow.
- Single VPS, inline-script CSP, process-local quota guard and partial localization remain documented risks.

## 6. Baseline conclusion

Workstream 0 establishes a usable production foundation and a large, explicit transformation backlog. The correct path is additive domain expansion with preserved honesty contracts, not rewrite. Integration/RLS/provider/restore claims remain unverified until disposable PostgreSQL, real provider acceptance and restore evidence are available.
