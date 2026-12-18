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

---

## 2026-12-15 addendum — main baseline, no-Render direction, public edge verified

Owner direction: **"no render."** Production stays on the Hetzner VPS behind Cloudflare/Coolify Traefik serving `terrafieldatlas.us`; no PaaS migration, no DNS cut, no VPS teardown. Local Windows host, Bun 1.4.2 (`~/.bun/bin`, off the non-interactive PATH), Node v26.7.0; no Docker/PostGIS/Redis services and no local `TEST_DATABASE_URL`/`REDIS_URL` in this shell. Git: `main` = `origin/main` (0/0), clean tree; VPS-deployed revision `d32169ace2` (2026-11-28) is an ancestor of `main`, which is **79 commits ahead** (WS2–WS12, fixes, release 0.7.0). The one `flagship/terrafield-transformation`-only commit `17faf79` is the same mobile source/dataset table fix as `ac686e3` on `main` (different SHA, same subject) — no real unmerged work.

| Gate | Exit | Summary |
|---|---|---|
| `bun install --frozen-lockfile` | 0 | 837 installs / 922 packages checked, no changes |
| `bun run lint` | 0 | Clean, 0 findings (the 2026-12-05 unused-var warnings are resolved) |
| `bun run typecheck` | 0 | `tsc --noEmit` clean |
| `bun run test` (no services) | 1 | **388 pass / 52 fail / 1 error**, 440 tests across 56 files, 4457 assertions. Direct-file rerun (`provider-retry`, `soilgrids`, `gibs-availability`, `market-prices`): 9 pass / 13 fail — every failure is `RedisUnavailableError: REDIS_URL is not configured` from `src/lib/redis.ts:263` via `resilientFetch`/adapters (e.g. SoilGrids `Expected "no usable", Received "Redis runtime unavailable"`). Remaining isolated-process/DB failures are missing `TEST_DATABASE_URL`/`DATABASE_URL` (subprocess `result.status` 0 vs 1) and one `solc` 5000ms compile timeout. Same environmental pattern as the 2026-12-05 addendum — **not code regressions**. |
| `bun run build` (`NODE_ENV=production`) | 0 | Standalone build + `scripts/copy-standalone.mjs` OK; routes are dynamic (`ƒ`), no runtime env required (matches the Dockerfile build stage). |
| `test:integration`, `test:rls`, restore drill, raster, live provider smoke | — | Not run locally (no Docker/PostGIS/Redis host; `docker` CLI absent). CI `ci.yml` on the self-hosted `terrafield-vps` runner with disposable `postgis/postgis:16-3.4` + `redis:7-alpine` and `DATABASE_URL`/`TEST_DATABASE_URL`/`REDIS_URL`/`TEST_REDIS_URL`/`TENANT_DATABASE_URL` is the canonical gate. |

Public edge (read-only GET/HEAD from this workstation, 2026-12-15 ~14:30 UTC):

- `https://terrafieldatlas.us/api/v1/healthz` → 200 `{"status":"ok","service":"terrafield-atlas","probe":"liveness"}`; `/api/v1/readyz` → 200; `/` → 200.
- `https://www.terrafieldatlas.us/api/v1/healthz` → 301 `Location: https://terrafieldatlas.us/api/v1/healthz` (apex canonical).
- `Server: cloudflare`, `CF-RAY …-JNB`; HSTS, live CSP (`report-uri /api/v1/csp-report`), `X-Frame-Options: DENY`, COOP/CORP, `Permissions-Policy`, `Referrer-Policy`, `X-Content-Type-Options: nosniff` all present. No DNS/origin change performed; VPS `135.181.83.101` remains the origin.

Follow-ups (documented, **not** changed in this pass):

- The full service-dependent suite needs disposable PostGIS + Redis (`TEST_DATABASE_URL`, `REDIS_URL`/`TEST_REDIS_URL`); see `tests/README.md` and the 2026-12-05 addendum. A clean-machine `bun test tests/` hard-fails service tests instead of reporting them skipped. A non-weakening `test.skipIf(!process.env.TEST_DATABASE_URL || !process.env.REDIS_URL)` gate — plus an isolated-subprocess env check so children exit 0/skip instead of throwing at import — is recommended test-harness polish, but was not applied blind: the isolated-process/RLS harness cannot be validated without the disposable infra, and CI must continue to run every one of those tests for real.
- Local `.env` `DATABASE_URL` remains the stale SQLite `file:` URL (R-004) noted previously; left untouched as user-local configuration.
- The live VPS image is 79 commits behind `main`. Shipping `main` with `deploy/scripts/release-vps.sh` (tenant env derivation → `deploy/scripts/backup.sh` pg_dump → `migrate` one-shot → recreate web/worker/scheduler/outbox → `/api/v1/readyz` gate → automatic DB+image rollback on failure) is a gated production action requiring explicit owner go-ahead and working `hetzner-hermes` SSH; it was not performed.

### 2026-12-15 Wave 1 foundations verification (targeted, local disposable Redis)

- Disposable Redis 8.2.2 on `127.0.0.1:6399` db15, prefix `terrafield:local:`, in-memory (`save ""`, no AOF), stopped after the run; no Postgres/Docker on this host.
- W1/W2/W11 targeted suite (`bun test` on 16 files: `domain-navigation`, `design-system`, `ui-regressions`, `csp`, `i18n`, `provider-retry`, `provider-resilience`, `source-health`, `soilgrids`, `adapters`, `provider-contract`, `http-coverage`, `raster-upload-safety`, `webhook-receiver`, `network-safety`, `redis-runtime`): **161 pass / 0 fail / 2913 assertions**.
- Domain/evidence suite (6 files: `intelligence-evidence-contract`, `community-response`, `field-geometry-offline`, `impact-domain`, `food-water-domain`, `hazards-contracts`): **38 pass / 0 fail / 197 assertions**.
- Static/assets: brand + PWA assets present (`public/logo.svg`, `favicon.ico`, `og-image.png`, `manifest.webmanifest`, `sw.js`, `icons/`); RLS foundation migration + owner/`terrafield_app` tenant split and the `test:rls`/`test:integration` CI gate reviewed (live Postgres execution is VPS/CI-only).
- Result: **no safe local code delta** — W1/W2/W11-A foundations are already implemented and unit/contract/security-green. Residual Wave 1 is external-blocked (malware scanner `RASTER_SCANNER_URL`, S3/object storage, new provider keys/licenses, SMS/voice channels, model budget) or live-infra-gated (PostGIS integration/RLS/restore on the `terrafield-vps` runner); none faked.
- Full `bun run test` on this Windows host still aborts in the no-Postgres isolated-process path (Bun 1.4.2 segfault, same class as 2026-12-05); the authoritative full gate remains `.github/workflows/ci.yml` on the self-hosted VPS runner with disposable `postgis/postgis:16-3.4` + `redis:7-alpine`.
