# TerraField Atlas — Baseline Test Report

Date: 2026-11-28  
Runtime: Bun 1.4.2 on Windows x64  
Purpose: record the unmodified Workstream 0 baseline; no tests were disabled or weakened.

## Results

| Gate | Exit | Summary |
|---|---:|---|
| Frozen install | 0 | 789 installs checked across 853 packages; no changes |
| Lint | 0 | 0 errors, 2 warnings |
| Typecheck | 0 | Pass |
| Unit/focused tests, original environment | 1 | 287 pass, 49 fail, 1 error; 3,499 assertions; 336 tests across 43 files |
| Unit/focused tests with disposable Redis | 3 | Progressed past Redis setup; PostgreSQL-dependent suites failed; Bun segmentation fault terminated run |
| Integration | 1 | 4 pass, 14 fail, 3 errors; 18 tests across 15 files |
| Build, concurrent with index | 1 | GitNexus `lbug` locked by analyzer (`os error 33`) |
| Build, after index completion | 0 | Production build and standalone copy passed |

## Failure classification

### Environment / infrastructure

- `TEST_REDIS_URL must point to disposable Redis`.
- `Redis runtime unavailable: REDIS_URL is not configured`.
- `TEST_DATABASE_URL must point to a disposable PostgreSQL database`.
- Prisma rejected `DATABASE_URL` with `file:` protocol because schema provider is PostgreSQL.
- Docker CLI is absent on the Windows host. WSL has PostgreSQL 18 online and `psql`, but PostGIS is not installed; its Docker daemon is unavailable and starting it requires interactive sudo. No disposable PostgreSQL/PostGIS was reached.

### Test behavior observed after Redis was supplied

- Database-backed suites correctly refused to run without `TEST_DATABASE_URL`.
- A SoilGrids no-data expectation failed while Redis initialization failed first; root outcome is inconclusive until Redis and database preconditions are satisfied.
- Bun crashed after database setup failures. No pass claim is made for the interrupted run.

### Tool contention

The first build read `.gitnexus/lbug` while GitNexus was indexing. The build passed when rerun after indexing. Index/build concurrency is prohibited for this workstation.

## Existing coverage worth preserving

- Statistical primitives and reference fixtures: `tests/stats.test.ts`.
- Deterministic explainable rotation and catalogue integrity: `tests/rotation.test.ts`.
- Provider outage, stale snapshot, 404 gap and empty-MVT distinctions: `tests/provider-resilience.test.ts`.
- RLS tenant proxy isolation: `tests/tenant-rls.integration.ts`.
- Jobs, webhooks, OAuth, billing, account isolation, fire/watchlist, market, i18n, deployment and browser regression suites.
- Python raster processing tests under `mini-services/raster`.

Coverage existence is not equivalent to a passing baseline. Synthetic fetch fixtures are not proof of live provider integration.

## Reproduction requirements

1. Use a clean branch/worktree and Bun version recorded by the lock/toolchain.
2. Provide disposable PostgreSQL/PostGIS and Redis through `TEST_DATABASE_URL` and `TEST_REDIS_URL`; never point tests at production.
3. Run `bun install --frozen-lockfile`, `bun run db:generate`, migrations against the empty test database, then lint/typecheck/test/integration/build.
4. Keep GitNexus analysis stopped during build.
5. Capture exit codes and full logs. Run isolated processes if the Bun combined-run crash recurs.

## Outstanding verification

- Full unit/focused suite with both disposable services.
- Full integration and RLS suites.
- Python raster suite in its documented runtime.
- Browser acceptance against a built local/staging stack.
- Actual provider acceptance and delivery evidence.
- Backup restore drill.

## 2026-12-05 addendum — branch-consolidation baseline rerun

Runtime: Bun 1.4.2, Windows x64. Cache-backed tests run against a disposable local Redis (Scoop `redis-server`, port 6399, prefix `terrafield:baseline:`). PostgreSQL/PostGIS suites were not run locally (no Docker/PostGIS on this host; Scoop PostgreSQL 18 has no PostGIS extension) — CI `ci.yml` disposable `postgis/postgis:16-3.4` + Redis services remain canonical and gate deploy.

| Gate | Exit | Summary |
|---|---|---|
| `bun install --frozen-lockfile` | 0 | 495 packages; after lock updates 837 installs checked, no changes |
| `bun run lint` | 0 | 0 errors, 2 warnings (`landing.tsx` unused vars) |
| `bun run typecheck` | 0 | Clean, including `bench/` after CodSpeed API adaptation |
| `bun run test` (no services) | 1 | 353 pass / 49 fail / 1 error — every failure is `REDIS_URL is not configured` |
| `bun run test` (local Redis) | 1 | 415 pass / 8 fail — remaining failures are `DATABASE_URL`/`TEST_DATABASE_URL` isolated-process integration suites (account security, onchain, SSE, private fires, POWER/trends, watchlist, system-status 503) requiring disposable PostGIS; local `.env` `DATABASE_URL` is a stale SQLite `file:` URL (R-004) |
| `bun run build` | 1 → 0 | Initially failed `Module not found: lodash/flatMap` (recharts es6 → lodash 4.18.0 dropped subpath files). Fixed by lodash 4.17.21 override; rebuild exits 0 |
| `vitest bench` (stats, rotation, fires) | 0 | 8/8 benchmark tests pass |
| `test:integration`, `test:rls`, restore drill, raster suites | — | Not run locally (no Docker/PostGIS host); CI-gated, canonical evidence is the GitHub Actions run on the promoted `main` |
