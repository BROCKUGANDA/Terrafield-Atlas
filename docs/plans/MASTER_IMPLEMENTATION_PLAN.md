# TerraField Atlas — Master Implementation Plan
## E2E backlog + TF requirement IDs → reconciled, sequenced waves

> Persisted 2026-12-15 from the approved plan `~/.commandcode/plans/terrafield-master-implementation-plan.md`.
> This is the durable roadmap for `docs/plans/E2E_TODO.md` (W0–W12, Workflows A–G, T1–T6, D1–D2, R1–R6)
> and the requirement backlog `docs/architecture/IMPLEMENTATION_BACKLOG.md` (`TF-0001`…`TF-1206`).

Date: 2026-12-15 · Branch `main` (`ac686e3`, = `origin/main`, clean) · Repo `BROCKUGANDA/Terrafield-Atlas`
Supersedes the focused `terrafield-harden-polish-vps.md` for roadmap scope; the no-Render / gated-deploy decisions still hold.

### How to read this / sources of truth

The checkbox backlog in `docs/plans/E2E_TODO.md` is **stale: every box is still `[ ]` even though much was delivered and verified on 2026-11-28 and hardened by WS2–WS12 commits through 2026-12-15**. This plan does **not** blindly rebuild it. It folds every E2E item and every requirement ID into sequenced waves, with a Phase-0 evidence reconciliation that checks off what is genuinely done and labels the rest `PARTIAL / BLOCKED / NOT-STARTED`. Status vocabulary stays `VERIFIED / PARTIALLY VERIFIED / DEGRADED / NOT IMPLEMENTED / BLOCKED`; nothing unverified is marked complete.

Canonical inputs: `docs/plans/E2E_TODO.md`, `docs/architecture/IMPLEMENTATION_BACKLOG.md`, `docs/audit/GAP_ANALYSIS.md`, `docs/audit/EXISTING_CAPABILITIES.md`, `docs/audit/DOMAIN_DELIVERY_REPORT.md`, `docs/audit/BASELINE_REPORT.md`, `docs/testing/BASELINE_TEST_REPORT.md` (2026-12-15 addendum), `docs/testing/TERRAFIELD_EDGE_CASE_REGISTER.md`.

---

## 1. Standing constraints & gates (re-confirmed from the owner-pasted list)

The owner pasted the prior "Out of scope" list. It is preserved as hard guardrails, with **one** clause changed by the 2026-12-15 instruction: *"unbuilt Master-Directive workstreams remain in E2E_TODO.md"* is **superseded** — those workstreams are now planned here. Everything else stands:

- **No Render or any PaaS migration.** Owner direction: "no render." Production stays on the existing VPS topology (`compose.yaml` + `compose.enterprise.yml` + `compose.vps.yml`; PostGIS, Redis, migrate, web/web-secondary, worker, scheduler, outbox, optional raster; Coolify Traefik + Cloudflare; Caddy/VPS config retained). No `render.yaml`, no managed-service migration.
- **No production SSH/deploy or DNS change without explicit go-ahead.** Shipping the 79 commits `main` is ahead of the live VPS image is a separate, gated release decision (backup → migrate → recreate → readyz → auto-rollback). No VPS teardown.
- **No RLS/auth/scientific-engine big-bang rewrites.** Changes are additive, migration-backed, RLS/test-covered; preserve the owner `DATABASE_URL` vs request-scoped `TENANT_DATABASE_URL` (`options=-c role=terrafield_app`) split, `terrafield_app` policies, provenance, and the Mann-Kendall/Theil-Sen/FDR + no-imputation science contract.
- **No broad parallel UI redesign.** Extend the existing design system, tokens, shell, command palette, en/sw i18n and a11y foundations; do not build a disconnected second app or restyle for its own sake.
- **No fake providers / no mock-as-production.** Unconfigured integrations and channels stay visibly `BLOCKED`/pending with missing-data and source failures shown honestly. Modeled ≠ measured soil; thermal detection ≠ verified incident; provider acceptance ≠ recipient delivery ≠ acknowledgement; cached/offline data labeled with freshness; AI cites only successful scoped tool results.
- **Test honesty.** Do not disable assertions, weaken auth/RLS, or label synthetic mocks as live proof. A non-weakening `skipIf(!TEST_DATABASE_URL || !REDIS_URL)` clean-machine DX gate is an optional documented follow-up, but CI must keep running every integration/RLS/E2E test for real.

---

## 2. Current verified baseline (2026-12-15)

- Local Windows + Bun 1.4.2 (`~/.bun/bin`), Node 26.7.0; no Docker/PostGIS/Redis and no local service env in this shell.
- `bun install --frozen-lockfile` ✅ · `bun run lint` ✅ 0 findings · `bun run typecheck` ✅ · `bun run build` ✅ standalone.
- `bun run test` (no services): **388 pass / 52 fail / 1 error** — all failures are missing local infra (`RedisUnavailableError: REDIS_URL is not configured`, `TEST_DATABASE_URL`/`DATABASE_URL`, isolated-process child exit 1, one `solc` 5000 ms timeout). Same environmental pattern as the 2026-12-05 addendum; **not code regressions**.
- Authoritative full gate is CI `.github/workflows/ci.yml` on the self-hosted `terrafield-vps` runner: disposable `postgis/postgis:16-3.4` + `redis:7-alpine`, env `DATABASE_URL/TEST_DATABASE_URL/REDIS_URL/TEST_REDIS_URL/TENANT_DATABASE_URL`, then install → `db:generate` → `migrate deploy` (×2 idempotency) → lint → typecheck → edge-register → `bun run test` → `test:integration` → `test:restore` → `test:rls` → tenant-rls → compose config → build. Current-`main` CI green should be confirmed on the runner before any release (web/API credits were unavailable this session; no `gh`/API result assumed).
- Public edge read-only: `https://terrafieldatlas.us` healthz/readyz/`/` = 200, `www`→apex 301, Cloudflare + HSTS/CSP/frame-deny/COOP/Permissions-Policy live. Domain already on the VPS; `terrafeldatlas.us` is the dropped-`i` typo unless a separate owned domain is confirmed.
- External/credential blockers (never fake): Earthdata/AppEEARS (MOD13Q1/SMAP quantitative), direct FIRMS MAP key/egress, WaPOR/Copernicus/GloFAS/Digital Earth Africa/FEWS NET/WFP/OSM + national met/agri/stats licenses, S3-compatible object storage, `RASTER_SCANNER_URL` malware service, SMS/WhatsApp/voice/push provider accounts, model-provider key + eval budget, off-host backup target, human translators, institutional/humanitarian review.

---

## 3. Phase 0 — Reconcile, re-baseline, unblock test infra (W0; TF-0001…TF-0005; E2E W0.1–W0.6, T1/T5)

No application-behavior change. Audit-and-preserve first.

1. **Evidence reconciliation matrix.** For every E2E checkbox and every TF ID, record status + evidence pointer (test file, Prisma migration, commit, doc, CI run). Reuse `docs/audit/EXISTING_CAPABILITIES.md`, `GAP_ANALYSIS.md`, `DOMAIN_DELIVERY_REPORT.md`, `BASELINE_REPORT.md`, `docs/testing/BASELINE_TEST_REPORT.md`. Check off completed `[x]` items in `docs/plans/E2E_TODO.md` and set `IMPLEMENTATION_BACKLOG.md` status (VERIFIED/PARTIAL/BLOCKED) only against passing evidence; service-dependent items are verified on the VPS runner/staging, not inferred locally.
2. **Baseline gates with infra.** Run the full local-equivalent gate on the self-hosted VPS runner or a Docker host: `bun run test`, `test:integration`, `test:rls`, `test:restore`, `provider:smoke`, `test:a11y`, build. Locally, optionally use a disposable Redis (as 2026-12-05) to clear the Redis-cascade subset; PostGIS/RLS/integration remain CI/VPS-only (no Docker/PostGIS on this workstation). Record exit codes/logs; no false passes.
3. **Governance artifacts.** Confirm/update `docs/risks/TECHNICAL_RISK_REGISTER.md`, dependency graph + feature→service mapping, requirement-ID backlog, migration/rollback notes (`docs/architecture/TARGET_ARCHITECTURE.md`, `MIGRATION_PLAN.md`). W0 exit criteria per `GAP_ANALYSIS.md §6`.
4. **Test-infra DX (optional, non-weakening).** Add `test.skipIf`/env guards + isolated-subprocess env check so a clean machine reports *skipped (needs TEST_DATABASE_URL/REDIS_URL)* instead of hard-failing — only if it does not alter CI behavior and is validated; otherwise leave as documented prerequisite (`tests/README.md`).

**Phase 0 deliverable:** one reconciled status matrix (E2E + TF), evidence-based TODO/backlog status, refreshed baseline report + risk register, and a CI/VPS gate result for current `main`.

> Honesty note (2026-12-15): the E2E_TODO checkboxes were **not** mass-flipped during planning. The 2026-11-28 delivery report + WS2–WS12 commits are strong implementation evidence, but per-item `[x]` is applied only as current-`main` CI/infra or cited suite evidence is confirmed, so unverified work is never marked complete.

---

## 4. Master wave map — every E2E section and TF requirement

Status = provisional from 11-28 report + WS2–WS12 commits; **Phase 0 verifies**. "Open/blocker" is the remaining work; external blockers stay honest.

| E2E section | TF IDs | Wave | Provisional evidence / status | Remaining work & blockers |
|---|---|---|---|---|
| **W0** Baseline/governance (W0.1–0.6) | TF-0001…0005 | P0 | Audit/architecture/gap/backlog/edge docs exist; baseline re-run 12-15 | Reconcile+check off, risk register, CI gate on current main (Phase 0) |
| **W1** Design system & shell (W1.1–1.7) | TF-0101…0105 | 1 | 4 themes/tokens, permission-aware workspaces, command palette, en/sw, a11y fixes, browser suite reported 11-28 | Verify nav permission filtering (TF-0103), component/loading/empty/error coverage (TF-0104), motion/reduced-motion; **original visual assets** W1.7 (emblem/wordmark/icons/OG/PWA) if not complete |
| **W2** Data & intelligence foundation (W2.1–2.8) | TF-0201…0206 | 1 | Provider adapters, canonical units, dataset catalog + 9-state health, source-status badges, provenance, outbox/lineage largely delivered (WS2 commits) | Close adapter-contract/normalization/lineage gaps; **new sources TF-0205 BLOCKED** on licenses/keys (Earthdata, FIRMS, WaPOR/Copernicus/GloFAS/DEA/FEWS/WFP/OSM); **object storage TF-0206 BLOCKED** on bucket/retention |
| **W3** Global observatory (W3.1–3.6) | TF-0301…0305 | 2 | MapLibre + GIBS/MODIS/SMAP/VIIRS/FIRMS/EONET layers, date/location, saved views, YoY comparison (WS3) | Multi-layer/time/season sync polish; admin boundaries; measurement/drawing/GeoJSON+screenshot export; shareable saved views + cross-tenant tests; availability calendar. PostGIS/export auth |
| **W4** Agricultural intelligence (W4.1–4.9) | TF-0401…0408 | 2 | PostGIS fields, Polygon/MultiPolygon/overlap/CRS validation, farms/soil/activities, rotation, offline field sync delivered (WS4 + field tests) | Crop knowledge + planting calendars TF-0405 (expert review); farm-health evidence summary TF-0404 (no universal score); farm diary/extension TF-0407; **livestock TF-0408** (no diagnosis, vet review); soil upload scanner dependency |
| **W5** Early warning (W5.1–5.7) | TF-0501…0507 | 2 | Fire/VIIRS/FIRMS, watchlists+scheduler, common hazard assessment/review/publish, alert delivery states, ack, hazard lifecycle (WS5) | Drought TF-0502, flood TF-0503 (GloFAS/approved feed), heat/rain/vegetation stress TF-0504; field verification/closure TF-0507; **external channels TF-0506 BLOCKED** on SMS/WhatsApp/voice/push credentials — in-app/email/webhook only until verified |
| **W6** Food/water/ecosystems (W6.1–6.7) | TF-0601…0605 | 3 | WFP/FIT-Uganda HDX prices, market semantics/units, food assessment + water/ecosystem qualified domains, restoration registry (WS6) | Market accessibility/supply disruption; regional assessment review gates; **WaPOR/ET/water + land-cover sources BLOCKED** on licensed feeds; no famine/household/aid claims |
| **W7** Community & response (W7.1–7.8) | TF-0701…0706 | 3 | Consented reports, precision/attachments/duplicates/moderation/verification, incidents, field assessments, interventions, RLS + privacy delivered (WS7; community/response/integration tests) | Cooperatives/membership + knowledge commons TF-0703; extension directory; scanner/object-storage for attachments; sensitive-location/beneficiary safeguards TF-0706; no automated aid allocation/eligibility |
| **W8** Intelligence engine (W8.1–8.5) | TF-0801…0805 | 4 | Opt-in model gateway, evidence-grounded contract + run notifier, payload sanitization, gateway tests (WS8) | Agent/tool registry + six scoped agents TF-0802; Ask TerraField conversation UI/API TF-0804; citation/hallucination/geography safety evals + approval gates TF-0805; **model key/eval budget BLOCKED**; agents never bypass scoped services/human approval |
| **W9** Field access / PWA / i18n / messaging (W9.1–9.6) | TF-0901…0905 | 4 | Secure offline queue, AES-GCM legacy migration, idempotent replay, version conflicts, Sync Center, en/sw (WS9 + field-offline tests) | PWA service-worker/install/update/offline fallback TF-0901 verify; conflict-resolution UX TF-0903; scalable locales + human-reviewed safety translations TF-0904; **SMS/WhatsApp/voice TF-0905 BLOCKED** on provider acceptance |
| **W10** Impact observatory (W10.1–10.2) | TF-1001…1003 | 4 | DB-derived impact sums/ratios, definitions/periods/evidence/missingness, verified-only public sums (WS10) | Activity/output/outcome/impact separation + baseline/follow-up TF-1002; public impact reports TF-1003 with reviewer approval/privacy; empty states until real data |
| **W11** Security/performance/ops (W11.1–11.14) | TF-1101…1108 | 1 (sec/privacy) + 5 (SRE/perf/science/public) | New-domain RLS + tenant proxy, outbox, retention, quarantine verdicts, session version, runtime security, health/readyz, Prom/Grafana, backup/restore drill (11-28 + WS11) | **A:** RLS matrix/worker tenancy TF-1101, upload scanner TF-1102 BLOCKED, privacy/consent/export/retention TF-1103. **B:** runbooks/alerts TF-1104, off-host backup+restore TF-1105, measured perf budgets TF-1106, scientific pipeline/repro TF-1107, public Atlas TF-1108, CSP nonce (don't loosen current CSP) |
| **W12** Research & release (W12.1–12.3) | TF-1201…1206 | 5 | Dataset catalog/coverage verification, STAC, trend/raster stats, report exports, edge register + lint, E2E/integration/RLS/restore suites, VPS release 11-28 | Research projects/reproducible analyses TF-1201, authorized exports TF-1202; 550-case automation TF-1203; E2E A–G on staging TF-1204; staging+prod rollback drill TF-1205; 25-item release evidence/feature matrix TF-1206. **Prod VPS release gated on owner go; no Render** |
| **Workflows A–G** (Part 15) | TF-1204 | 5 (verify per wave) | Farmer, anomaly→assessment, community report, food assessment, response, offline sync reported passing on disposable infra 11-28; research F partial | Re-run each E2E with real persistence on current main/staging; F research reproducibility after W12; no workflow marked pass without evidence |
| **Testing T1–T6** (Part 16) | TF-1203 + test infra | P0 infra + 5 QA | Unit/integration/RLS/E2E/a11y/browser/restore exist; edge register 550 with lint; 388 local pass, env-blocked remainder | Disposable PG/Redis via CI/VPS runner; RLS matrix across all new modules; scientific reference validation; device/screen-reader manual; performance; offline/conflict; DR drill; automate deterministic edge cases, keep manual labeled |
| **Docs D1–D2** (Part 17) | — | 5 (and each wave) | Strong audit/architecture/operations/testing docs + README/CHANGELOG | Full products/data/science/ai/design/security/governance tree; env/API/schema/provider/runbook parity with code; update README deploy = VPS (not Render) |
| **Release R1–R6** (Part 18 WS12 / Part 21) | TF-1205/1206 | 5 | VPS production live 2026-11-28 with backup/rollback evidence; domain + healthz verified 12-15 | Migrate/seed, build all, staging, integration/E2E/a11y/perf/RLS/provider/delivery/sync/restore, then **gated** prod VPS release + rollback; release evidence + honest Verified/Partial/Blocked matrix; list every outstanding credential/license/partnership |

Dependency order (from `GAP_ANALYSIS.md §4` / backlog graph): W0 → W1 shell + W2 data + W11 sec/ops; W1/W2 → W3 observatory; W2 → W4 farms, W5 hazards, W6 food/water; W4 → W9 offline; W5 → W7 community/response; W7 → W9; W5/W7 → W10 impact; W2/W4/W5 → W8 intelligence; all → W12 release. P0 unblocks trustworthy core workflows; P1 completes surfaces; P2 extends after data/governance verification.

---

## 5. Wave execution detail

Each wave ships code + Prisma migration + tests + loading/empty/error/degraded states + docs, and runs the relevant gate before it is called done. No wave is "complete" on build alone.

- **Wave 1 — Foundations hardening (W1, W2, W11-A).** Permission-aware nav + component/state/a11y closure; provider contract/canonical units/catalog/health/lineage verification; new-domain RLS + worker tenancy matrix; upload quarantine/scanner boundary (scanner stays BLOCKED, uploads remain pending); privacy/consent/retention/export. Reuse existing adapters, `src/lib/redis.ts`, `src/lib/jobs/*`, `prisma/migrations/*rls*`.
- **Wave 2 — Core intelligence surfaces (W3, W4, W5).** Observatory time/spatial/export; farm/crop/calendar/diary/extension + livestock (no diagnosis); drought/flood/heat/vegetation + fire lifecycle/field verification. External feeds/channels only after license/credential + live acceptance; otherwise explicit BLOCKED/coverage-gap states.
- **Wave 3 — Food/water + community/response (W6, W7).** Market semantics/accessibility/assessments; water/ecosystem qualified analyses; reports/moderation/cooperatives/incidents/assessments/interventions/safeguards. Human approval for aid/intervention; no automated eligibility/allocation/famine/household claims.
- **Wave 4 — Field access, intelligence, impact (W9, W8, W10).** PWA/offline/sync/conflict + i18n; scoped agents/tools + Ask TerraField with evidence contract and safety evals (human approval gates); impact definitions/aggregation/public reports. Messaging/voice and model calls stay provider-gated; cached/offline labeled.
- **Wave 5 — Research, QA, docs, release (W12, T, D, R; W11-B).** Research projects/exports/reproducibility; edge-register automation; E2E A–G on staging; perf budgets, observability/runbooks, off-host backup + restore drill, public Atlas; docs parity; staging rollback drill; then the **gated** VPS production release of the 79 commits with `deploy/scripts/release-vps.sh` and the 25-item evidence/feature matrix. No Render.

---

## 6. External blockers register (honest, not faked)

Earthdata/AppEEARS · direct FIRMS key · WaPOR/Copernicus/GloFAS/Digital Earth Africa/FEWS NET/WFP/OSM + national met/agri/stats licensing · S3/object storage · malware scanner URL · SMS/WhatsApp/voice/push accounts · AI model key + evaluation dataset/budget · off-host backup · human translators · institutional/humanitarian review. Each stays `BLOCKED`/`CREDENTIALS_NOT_CONFIGURED` with source health visible until a real provider acceptance + delivery/ack path is verified.

## 7. Verification & release gates

- Local: install/lint/typecheck/build + infra-free unit subset (green 2026-12-15); full `bun run test`, `test:integration`, `test:rls`, `test:restore`, `provider:smoke`, `test:a11y`, E2E require disposable PostGIS+Redis — run on the `terrafield-vps` self-hosted runner / a Docker/staging host (canonical `ci.yml`).
- Per wave: relevant unit/integration/RLS/E2E + browser/a11y; migration up/down + idempotency; tenant cross-access tests; provider failure/timeout/rate-limit paths; empty/loading/error/degraded + mobile/keyboard/reduced-motion.
- Release: staging deploy + rollback drill, backup/restore evidence, provider smoke, E2E A–G, a11y/perf, delivery→ack separation, then explicit owner go for VPS prod; record release evidence and honest Verified/Partial/Blocked matrix. Domain `terrafieldatlas.us` already live on the VPS; DNS unchanged unless the separate `terrafeldatlas.us` owned-domain add is requested.

## 8. Immediate actions

1. **Phase 0 (safe, doc/audit + CI gate):** reconcile E2E/TF status against evidence, evidence-based TODO/backlog status, append verified matrix to `docs/testing/BASELINE_TEST_REPORT.md`, confirm current-`main` CI on the VPS runner; no app behavior change, no prod/SSH/DNS.
2. Then proceed wave-by-wave (1→5), each with its tests/docs and blocker labels; prod VPS release and any DNS remain a separate explicit go/no-go.

## Critical files

- Backlog/plan: `docs/plans/E2E_TODO.md`, `docs/plans/MASTER_IMPLEMENTATION_PLAN.md`, `docs/architecture/IMPLEMENTATION_BACKLOG.md`, `docs/audit/GAP_ANALYSIS.md`, `docs/audit/EXISTING_CAPABILITIES.md`, `docs/audit/DOMAIN_DELIVERY_REPORT.md`, `docs/testing/BASELINE_TEST_REPORT.md`, `docs/testing/TERRAFIELD_EDGE_CASE_REGISTER.md`.
- CI/ops: `.github/workflows/ci.yml`, `deploy/scripts/release-vps.sh`, `deploy/scripts/backup.sh`, `scripts/postgres-restore-drill.sh`, `compose.yaml`, `compose.enterprise.yml`, `compose.vps.yml`, `deploy/caddy/Caddyfile.host`, `docs/operations/VPS_DEPLOYMENT_2026-11-28.md`.
- Runtime/security: `src/lib/redis.ts`, `src/lib/jobs/worker.ts`, `src/lib/scheduler-worker.ts`, `src/lib/outbox-runtime.ts`, `prisma/migrations/20261126000000_rls_foundations/migration.sql`, `tests/postgres-test-database.ts`, `tests/README.md`.

## Not authorized / out of scope (unchanged)

Render or any PaaS migration; production SSH/deploy or DNS changes without explicit owner go-ahead; VPS teardown; RLS/auth/scientific-engine rewrites; broad parallel UI redesign; fake or mock-as-production providers; weakening tests or authorization.
