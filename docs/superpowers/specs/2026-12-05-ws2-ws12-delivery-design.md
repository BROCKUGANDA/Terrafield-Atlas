# TerraField Atlas WS2–WS12 Delivery Design

**Date:** 2026-12-05  
**Status:** Design for requester review; implementation plan and code changes not yet approved.  
**Scope:** Reconcile and complete the remaining requirements from WS2 through WS12 without duplicating already implemented domains or presenting unverified external integrations as operational.

## 1. Problem and current evidence

The 2026-11-28 gap analysis, capability inventory, and implementation ledger are useful historical evidence, but their audited commit predates the current worktree. They are not authoritative for present implementation status. A current source search found real implementations and focused tests in areas those documents label absent or incomplete:

- WS2: provider contract (`src/lib/providers/contract.ts`), registry, catalog route, ingestion and contract tests.
- WS4/WS9: validated field geometry, field/activity APIs, IndexedDB offline queue/client/server replay, and `tests/field-offline.integration.ts`.
- WS5: hazard assessment service, lifecycle routes, and `tests/hazards-lifecycle.integration.ts`.
- WS6: food-water contracts/service, market code, food-security, water and ecosystem routes, and focused tests.
- WS7: community reports, attachments, incidents, field assessments, interventions, and `tests/community-response.integration.ts`.
- WS8: deterministic intelligence plans, approvals, executions and evidence; this is not proof of a generative model gateway or Ask TerraField.
- WS10: impact definitions/observations and aggregation (`src/app/api/v1/impact/service.ts`).
- WS12: `docs/testing/TERRAFIELD_EDGE_CASE_REGISTER.md` contains 550 designed cases across 18 categories; it explicitly says it is not an execution report. Browser, integration, release and restore scripts also exist.

The audit must therefore establish a requirement-by-requirement disposition from current source and executed checks: `verified`, `implemented`, `partial`, `blocked`, `broken`, or `not implemented`. Existing route/model presence alone does not satisfy a workstream requirement.

GraphFlow was unavailable. Vexp resolved to another workspace and its only daemon slot is in use; that daemon was not stopped. The repo-local graph context could not be obtained. This design is based on current source anchors, the repository backlog and targeted search results; the implementation phase must continue the manual source-to-test audit and update stale documents before claiming coverage.

## 2. Goals and non-goals

### Goals

1. Make each existing workstream implementation accurate, secure, observable and usable end-to-end before adding parallel abstractions.
2. Preserve current working behavior and use additive, reversible database migrations.
3. Join providers, canonical data, provenance, tenant ownership, UI state and test evidence through explicit contracts.
4. Complete the user workflows in dependency order, with external dependencies represented as blocked/degraded states until genuinely accepted.
5. Turn the 550-case register into traceable automated/manual evidence without misreporting planned tests as executed tests.

### Non-goals / constraints

- No simulated live-provider success, fake scan result, placeholder model response, fabricated coverage, or data seeded as observed evidence.
- No automated yield/profit prediction, diagnosis, famine declaration, aid eligibility, or beneficiary allocation.
- No public release of sensitive locations, community reports, tenant data or private artifacts.
- No claim that a typecheck, mocked unit test, route existence, or register row proves production acceptance.
- External services (Earthdata/AppEEARS, FIRMS key, GloFAS/WaPOR/Copernicus or other licensed providers, object storage, malware scanner, messaging, model provider, off-host backup, and human review) remain explicit gates, not silently replaced by mocks.

## 3. Cross-cutting architecture and invariants

### 3.1 Evidence and data semantics

- Keep native provider value/unit and normalized value/unit side-by-side; record transform, dataset/product version, time interval, spatial reference, retrieval time, source attribution/license, quality flags, missingness, limitations, and lineage.
- A missing observation remains missing. Do not interpret a no-data response as zero, clear, current, healthy, or successful.
- GIBS-rendered imagery remains visualization only; quantitative analysis requires an accepted product with documented QA/units.
- SoilGrids modeled values remain distinct from measured/lab/farmer-entered soil tests.
- Fire detections remain observations until reviewed; provider acceptance, message delivery and human acknowledgement are distinct facts.
- AI answers cite only successful, permission-scoped tool results and distinguish measured, modeled, reported, and derived evidence.
- Offline views show origin, capture time, sync status and staleness; expired sensitive data is not made public or silently treated as current.

### 3.2 Tenant, safety and mutation rules

- Use current tenant context, restrictive app DB role, RLS policies, authorization checks before resource disclosure, and cross-tenant tests for every sensitive model/route/worker.
- Mutations use idempotency keys/client mutation IDs, optimistic version checks where records can conflict, atomic audit/outbox records, and replay-safe worker behavior.
- Sensitive-location precision, consent scope, report visibility, attachment scan state, retention, export, and public redaction are explicit persisted states.
- Safety-critical state transitions require authorized human review; store actor, time, rationale, version, evidence and reversal/closure history.

### 3.3 Migrations and deployment

- Use expand → backfill → switch → contract for persisted schema changes. No editing applied migrations.
- Add a PostGIS column/index only after the current `Farm`/`Field` geometry types, migrations, imports and read/write callers are audited. Preserve submitted GeoJSON; reject unsupported/ambiguous CRS instead of silently rewriting it.
- Any migration includes rollback/forward-recovery notes and a test against disposable PostgreSQL/PostGIS. Production release remains gated on backup, migration, readiness and rollback evidence.
- Never clean another project’s VPS data or shared caches to make tests pass. Runner temp, caches and large artifacts stay on the selected TerraField block volume.

## 4. Workstream delivery plan

Each workstream is a sequence of vertical slices. A slice is accepted only when the real caller flow, persistence, authorization, errors/degraded states, provenance, focused tests and operations are covered. External acceptance can leave a slice `blocked`; that is an honest result, not permission to fake it.

### Phase A — WS2: data/provider contract and lineage

**Audit first:** current adapter registry and catalog shape; every provider adapter's request validation, response schema, units, native/normalized values, retries/abort, attribution, license and limitations; ingestion handlers/jobs; observation uniqueness/idempotency; source-state transitions; provenance and report linkage; raster artifact retention/tenant access.

**Design outcome:** retain the existing provider contract and evolve it only where a caller/test demonstrates a missing capability. Provide canonical observation/coverage and ingestion-run lineage contracts, with stable request/run IDs and explicit outcomes (`success`, `partial`, `empty`, `stale`, `degraded`, `unavailable`, `rejected` as appropriate). Validate each adapter deterministically with fixtures; separately record live acceptance per provider and date.

**Acceptance:** malformed records rejected; zero is preserved when a real zero is supplied; missing values remain missing; retries do not duplicate observations; provenance references an actual run/input/product version; catalog metadata is sourced from registration; provider outages never become successful empty data. Live provider status is not green without live evidence.

### Phase B — WS3 consistency prerequisite and WS4 agriculture

WS3 is not a requested new feature phase here, but it is a consumer of WS2 and prerequisite for reliable spatial workflows. Audit and correct the recently reported year/layer controls: UI state counts only if it reaches validated API parameters and tests prove the server actually filters results. Keep GIBS tile rendering distinct from quantitative analysis.

**WS4 slices:** current geometry validation and `Field`/`Farm` APIs → PostGIS storage/index decision → farm/field/season/planting history → soil evidence provenance → crop-calendar knowledge and rotation constraints → diary/extension tasks → livestock observations/referrals.

**Acceptance:** polygon, multipolygon, holes, self-intersection, overlap, bounds, CRS and antimeridian behavior are tested; malformed or ambiguous inputs fail without shape mutation. Field/farm operations remain tenant-scoped and versioned. Calendar/rotation advice carries region, season, citation, review/version and uncertainty. Livestock supports observation/referral only, no diagnosis. No synthetic universal farm-health score, yield or profit claim.

### Phase C — WS5 hazards and WS6 food/water/ecosystems

**WS5 slices:** reconcile existing hazard assessment/review/publish/alert/acknowledgement/closure lifecycle; link authentic fire detections and field evidence; add drought/heat/rainfall stress only where input coverage, units, baseline, method and validated thresholds exist; flood adapter remains blocked absent verified feed/licensing. Keep assessment version/history, uncertainty, source freshness, reviewer and limitations.

**WS6 slices:** reconcile market schema and ingestion semantics (price type, commodity/unit/currency, admin area, source record ID, validation state, market/time, survey method); make nominal values incomparable across types unless a documented transformation exists. Extend the existing food-security/water/ecosystem services with evidence/coverage/period/method/limitations, analyst review and no-data states. No famine/household-level conclusions from aggregate market or environmental signals.

**Acceptance:** domain calculations are deterministic and independently reviewed; state transitions are role-checked, audited and tested; provider integrations remain blocked until actual API/license acceptance.

### Phase D — WS7 community and response

Reconcile existing report/attachment/incident/assessment/intervention flows and integration tests. Complete consent lifecycle, duplicate review, moderation rationale/history, cooperative membership and knowledge attribution/versioning, incident assignment, assessment, human approval, intervention follow-up and closure. Ensure attachment bytes—not only metadata—are backed by private storage and a real scan result before publication. Public exact coordinates require explicit informed consent; sensitive reports default private and public exports redact precision.

**Acceptance:** cross-tenant/resource authorization, consent withdrawal, pending/rejected attachment, moderation races, lifecycle/version conflicts, notification retry and audit/outbox behavior all have deterministic tests. No report-count-based verification or automated aid selection.

### Phase E — WS8 grounded intelligence and WS9 field access

**WS8:** retain deterministic planner as a separate capability. Add an opt-in model gateway only after credential, cost, timeout, cancellation, privacy and evaluation gates are available. Registry tools must call server services—not arbitrary URLs or model-generated SQL—and check tenant/capability scope before retrieval. Structured answer schema includes question, answer, evidence/citations, source type, retrieval time, coverage/missingness, uncertainty, limitations, next steps and safety boundary. Validate citations against successful tool results. Build injection, cross-tenant, unsupported-claim and unsafe-advice evaluations before enabling user-facing generation.

**WS9:** audit existing IndexedDB queue, encryption-key lifetime, service worker/cache strategy and server replay/conflict contract. Build update-safe PWA shell and explicit cache allowlist; never cache sensitive API responses by default. Queue only enumerated mutations, with stable IDs, encrypted payloads where supported, owner/org scope, version/baseVersion, attempt status and human conflict resolution. Handle browser storage denial, quota exhaustion, key loss, logout/account change, schema upgrades, duplicate replay and expired sessions. Localization framework must keep English/Swahili workflow strings; safety-critical translations require human review. Messaging channels are enabled only after real provider delivery receipts and stop/complaint handling.

**Acceptance:** offline creates/edits replay idempotently; conflicts preserve both server and local versions and require a user decision; no cross-account queue replay; stale cache is labeled; service worker update and rollback are tested. Delivery/acknowledgement remain distinct.

### Phase F — WS10 impact and WS11 security/operations

**WS10:** reconcile the existing impact definition/observation aggregate. Definitions specify unit, period, source, numerator/denominator, verification status, missingness, aggregation policy and public security class. Aggregate stored evidence only, expose coverage and input IDs, and distinguish activity/output/outcome/impact. Publication requires authorized review, period/method/privacy metadata and suppression thresholds; empty data stays empty.

**WS11:** run a cross-domain RLS/authorization matrix for all sensitive tables, routes and workers; verify the tenant role actually used in CI/compose/production. Make scanner and object-storage states fail closed. Add consent/retention/export/delete/audit paths with legal holds and de-identification rules. Extend metrics/alerts/runbooks with owner and tested action; run checksummed off-host backup and timed isolated restore; record measured latency/resource budgets and raster reproducibility environment. This security/operations gate applies from the first domain migration, not only at the end.

**Acceptance:** role/tenant matrix passes on disposable PostGIS; scanner-unavailable/rejected paths cannot publish; restore checksum and domain queries pass against isolated target; alerts map to runbooks; performance budgets are measured rather than guessed. Off-host backup and real scanner remain blocked until configured.

### Phase G — WS12 research, test register and release

Create research project/analysis registry only after auditing existing `AnalysisMethod`, `ValidationResult`, `TrendAnalysis`, `ProcessingJob`, `RasterAsset`, provenance and export flows. Reuse existing records where they correctly capture config, code/method version, provider/product versions, environment, parameters, inputs, outputs, failures and artifacts. Search/export APIs must authorize spatial/temporal filters and redact private/sensitive material.

For the 550-case register, preserve its 18 category counts and trace each case to an implementation/test/evidence state. Do not generate filler tests to reach a count. Label cases as `automated-and-passing`, `automated-failing`, `authored-not-run`, `manual-evidence-required`, or `blocked-external`, with run ID/date/commit where executed. Add deterministic register lint and category/duplicate/traceability validation.

Define E2E workflows A–G from actual product journeys (account/tenant setup; farm-field-season; evidence review/hazard; community-to-response; food/water evidence; offline reconnect/conflict; research/export/impact report). Each needs real persistence, role boundaries, accessibility states and recovery. Release drill requires CI, migration/rollback, readiness, provider state, outbox delivery state, offline sync and restore evidence. No production release claim until staging drill and evidence matrix pass.

## 5. Delivery gates and status vocabulary

- **Gate 0 — Source reconciliation:** current inventory maps every TF-0201…TF-1206 requirement to source, test, run status and external dependency; stale 2026-11-28 docs updated from evidence.
- **Gate 1 — WS2 contracts:** provider/observation/catalog/lineage contract tests pass; external live acceptance is separately labeled.
- **Gate 2 — domain foundations:** WS4, WS5, WS6, WS7 data model and tenant/security workflows pass targeted PostGIS integration tests.
- **Gate 3 — user workflows:** WS8/WS9/WS10 UX and APIs pass focused unit, integration, browser/offline and safety tests; external services stay feature-disabled until accepted.
- **Gate 4 — operations/release:** WS11 RLS/security/backup/restore/observability gates and WS12 traceability/E2E/release evidence pass.

A requirement is `verified` only after its acceptance criteria and relevant checks pass on the required environment. `Implemented` means code exists but one or more acceptance/operational gates remain. `Blocked` names the external dependency and the exact evidence needed. CI being queued or cancelled is not green.

## 6. Risks and mitigations

- **Historical audit drift:** reconcile current source and tests before declaring work complete; update dated inventory with commit and evidence.
- **Scope and regression:** vertical slices, existing-call-site migration, targeted checks after each slice; no bulk rewrite or parallel domain model.
- **Scientific overclaim:** provenance/quality/missingness and human-review gates are required; unsupported conclusions remain unavailable.
- **Sensitive data exposure:** tenant RLS, default-private consent, export redaction, no default API caching; verify with negative cross-tenant tests.
- **Unavailable services:** explicit blocked/degraded state, not a fake implementation. Obtain configuration and operator acceptance separately.
- **Database rollout:** additive migrations, disposable PostGIS tests, checksum backup and rollback/forward recovery.
- **Test-register inflation:** existing 550-case register is a design inventory, not 550 passing tests; preserve this distinction in every report.

## 7. First implementation-plan slice after design approval

After requester review of this spec, create a plan for Gate 0 and WS2 only: manual current-source inventory, relevant test discovery, provider/lineage gap table, and the smallest concrete WS2 change supported by evidence. Do not start broad feature coding until that audit identifies the actual missing behavior and the design remains accurate.
