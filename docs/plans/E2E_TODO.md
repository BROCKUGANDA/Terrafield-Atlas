# TerraField Atlas — End-to-End Implementation To-Do List

Derived from the Master Product Directive (Parts 0–22). Workstream order is the
implementation sequence. No capability is COMPLETE until Definition of Done
(Part 20) is met. Do not mark anything verified without recorded evidence.

Legend: `[ ]` open · `[~]` in progress · `[x]` done (evidence linked)

> **2026-12-15 status / roadmap:** All workstreams, workflows, testing, docs and release
> items below are folded into sequenced waves in
> [`MASTER_IMPLEMENTATION_PLAN.md`](./MASTER_IMPLEMENTATION_PLAN.md), mapped to TF requirement
> IDs (`docs/architecture/IMPLEMENTATION_BACKLOG.md`) with evidence and blockers. Checkboxes
> are intentionally **not** mass-checked: an item becomes `[x]` only against recorded passing
> evidence (CI / the self-hosted `terrafield-vps` runner with disposable PostGIS+Redis, or a
> cited verified suite). The 2026-11-28 delivery report plus the WS2–WS12 commits show much of
> W1–W11 and several workflows already implemented; current-`main` integration/RLS/E2E/restore
> re-verification and the gated VPS release of the 79 ahead commits remain open. See
> `docs/testing/BASELINE_TEST_REPORT.md` (2026-12-15 addendum).

---

## WORKSTREAM 0 — BASELINE AND GOVERNANCE

- [ ] W0.1 Full repository reconnaissance: routes, components, feature modules, API handlers, Prisma schema, migrations, seeds, workers, scheduler, Redis/BullMQ, auth, tenant isolation, maps, NASA adapters, Fire Intelligence, Farm Workspace, Rotation Planner, Environmental Analysis, Markets, Evidence/Provenance, Reporting, Billing, OAuth, Webhooks, Monitoring, deployment config, Docker Compose, Caddy, existing tests, methodology docs, known limitations
- [ ] W0.2 Run and record baseline: `bun install --frozen-lockfile`, `bun run lint`, `bun run typecheck`, `bun test tests/`, `bun run test:integration`, `bun run build`
- [ ] W0.3 `docs/audit/EXISTING_CAPABILITIES.md` — every module with status VERIFIED / PARTIALLY VERIFIED / DEGRADED / NOT IMPLEMENTED + risks + upgrade work
- [ ] W0.4 Verify all preserve-listed capabilities intact: NASA POWER, NASA GIBS, MODIS true color, MOD13Q1 NDVI, SMAP L4, VIIRS, FIRMS, EONET, SoilGrids, Earth Intelligence ingestion, trend analysis, Seasonal Mann-Kendall, Theil-Sen, BH FDR, Farm Workspace, soil-test entry, Rotation Planner, Fire Intelligence, fire watchlists, scheduled re-evaluation, SSE, signed webhooks, SMTP digest, Evidence ledger, System Health, orgs/multitenancy, production RLS, OAuth client credentials, API keys, webhook management, reporting, WFP/FIT Uganda HDX prices, localization, onchain support, monitoring, durable jobs, backups/restore
- [ ] W0.5 `docs/audit/BASELINE_REPORT.md`, `GAP_ANALYSIS.md`, `docs/architecture/TARGET_ARCHITECTURE.md`, `MIGRATION_PLAN.md`, `docs/testing/BASELINE_TEST_REPORT.md`, `docs/risks/TECHNICAL_RISK_REGISTER.md`
- [ ] W0.6 Dependency graph + feature-to-service mapping + requirement-ID backlog (ID, description, dependencies, owner domain, location, acceptance criteria, security class, testing, operational deps)

## WORKSTREAM 1 — DESIGN SYSTEM AND APP SHELL

- [ ] W1.1 Semantic theme tokens for 4 themes: Observatory (`#071321`…), Fieldwork (`#111B17`…), Intelligence (`#171525`…), Response (`#1D1913`…); WCAG 2.2 AA contrast; status roles (success/info/warning/critical/neutral/degraded/unavailable/pending/verified/unverified); never color-alone
- [ ] W1.2 Typography system (Plex Sans/Mono-class), optimized font loading, fallbacks
- [ ] W1.3 App shell: contextual sidebar, header, breadcrumbs, command palette, page filters, inspector panels, notification center, contextual help, responsive drawer; permission-aware navigation; no empty destinations
- [ ] W1.4 Component library (~30): AtlasMap, LayerControl, TimelineController, EnvironmentalMetric, SourceStatus, ObservationCard, EvidencePanel, ProvenanceViewer, IntelligenceAssessment, RiskIndicator, ConfidenceIndicator, FarmBoundaryEditor, FieldSummary, SoilTestCard, RotationScenarioCard, CommunityReportCard, VerificationPanel, IncidentCard, AssessmentTask, InterventionTracker, ImpactMetric, DataQualityBadge, ScientificChart, QueryState, EmptyState, ErrorState, OfflineIndicator, SyncIndicator, AuditTimeline, NotificationCenter, DataTable, ExportController — with documented contracts + a11y requirements
- [ ] W1.5 Loading/empty/error/degraded states for every feature (all cases listed in directive §10.10); messages explain what happened + next step; stale/partial never disguised as success
- [ ] W1.6 Motion standards: central durations/easing, reduced-motion support
- [ ] W1.7 Original visual assets: emblem, wordmark, app icon, favicons, map markers, agri/environmental icons, hazard glyphs, domain/empty-state/loading illustrations, OG artwork, PWA icons

## WORKSTREAM 2 — DATA AND INTELLIGENCE FOUNDATION

- [ ] W2.1 Audit existing providers (POWER, GIBS, MODIS, MOD13Q1, SMAP L4, VIIRS 375m, FIRMS, EONET, SoilGrids, WFP/FIT HDX): endpoints, auth, rate limits, license, attribution, coverage, cadence, units, resolution, limitations, verification date
- [ ] W2.2 `DataProviderAdapter` contract (getCapabilities, validateRequest, fetch, normalize, getAttribution, getLimitations) with timeouts, retries, circuit breaking, rate limiting, auth rotation, response validation, pagination, cancellation, idempotency, error translation, provenance, source health — never convert upstream errors into "successful" observations
- [ ] W2.3 New-source investigation (WaPOR, Copernicus Data Space, GloFAS, Digital Earth Africa, FEWS NET, WFP, OSM, national agri/meteo/stats authorities): documented APIs only; record verification date; authorized import paths where no API exists
- [ ] W2.4 Canonical units/schemas; keep native units + metadata; record source AND normalized values on conversion; validate coords/timestamps/timezones/units/duplicates/natural keys/CRS/quality flags/ranges; no silent clamping
- [ ] W2.5 Dataset catalog (ID, provider, product, license, attribution, coverage, resolutions, cadence, access method, availability, last retrieval, limitations, docs ref)
- [ ] W2.6 Source health with 9 states (AVAILABLE…DISABLED) preserving COVERAGE_GAP vs UNREACHABLE and empty-response vs failure distinctions
- [ ] W2.7 Storage: PostGIS for entities/geometry, object storage for rasters (GeoTIFF/COG/Zarr), Redis for cache/limits/pubsub/BullMQ — no large rasters in relational rows
- [ ] W2.8 Provenance improvements, ingestion job hardening, duplicate handling and stale-data tests, licensing/attribution docs

## WORKSTREAM 3 — GLOBAL EARTH OBSERVATORY

- [ ] W3.1 Map-first environment: MapLibre GL + PostGIS; country/admin/district/farm-level navigation (permission-gated); GIBS imagery via documented tile interfaces; separate pathways for visualization vs spatial queries vs raster calc vs historical analytics vs export
- [ ] W3.2 Layer catalog: satellite, vegetation, temperature, rainfall, soil moisture, fire, water, land cover, agriculture, boundaries, infrastructure, markets, community observations, events
- [ ] W3.3 Time Explorer: date/range selection, seasonal + year-over-year comparison, layer sync, before/after, time-series graphs, missing-date indicators, availability calendar, animation with cancellable playback — never fabricate or interpolate imagery presented as observation
- [ ] W3.4 Spatial tools: selection, drawing, polygon/multipolygon, line/point measurement, area calc, geographic search, coordinate inspection, saveable/shareable authorized views, screenshot + geospatial export
- [ ] W3.5 Layer metadata: legends, acquisition/processing dates, spatial/temporal resolution, quality limits, staleness + missing-observation indicators
- [ ] W3.6 Tests: large spatial requests, browser/device compatibility

## WORKSTREAM 4 — AGRICULTURAL INTELLIGENCE

- [ ] W4.1 Farm registration: farms, fields, boundaries (draw/import GeoJSON), edit, area calc, crops, planting dates, history, field-level permissions, export — Polygon/MultiPolygon with coordinate validation, preview before accept, reject invalid rings/self-intersections/duplicates/out-of-range/empty/unreasonable area/unsupported CRS/excess vertices/overlaps; never silently rewrite boundaries
- [ ] W4.2 Farm health: NDVI/rainfall/temp/soil moisture/soil characteristics/ET/crop calendar/field reports; current + historical + seasonal baseline + coverage + confidence + explanation + missing-input notices; NO synthetic universal score; publish formula/weights/assumptions for any composite
- [ ] W4.3 Soil Intelligence: lab tests, farmer-entered, uploaded reports, SoilGrids estimates; sample location/date/depth/lab/units/nutrients/pH/OC/texture/N; measured vs farmer-entered vs imported vs modeled strictly distinguished; never substitute modeled for lab
- [ ] W4.4 Crop Intelligence: profiles, scientific + local names, regional suitability, temperature/water/soil requirements (only where validated), planting windows, maturity, rotation compatibility, pest/disease knowledge, source attribution, expert review
- [ ] W4.5 Planting Calendar: national/regional/crop-specific, windows, harvest periods, rainfall context, historical comparison, user calendar, notifications; observed vs forecast clearly separated
- [ ] W4.6 Rotation Planner upgrade: configurable alternatives, soil constraints, family compatibility, history, water/nutrients, user priorities, factor-level explanations, scenario comparison + history, exports; no profit/yield claims
- [ ] W4.7 Farm Diary: activity log (planting, harvest, irrigation, fertilizer, soil sampling, pest/disease, equipment, interventions, extension visits) with offline creation, sync, audit history
- [ ] W4.8 Livestock domain: registration, herd observations, grazing monitoring, water access, health reference info, outbreak reporting, vet referrals, pastoralist reports — no diagnoses, qualified review required
- [ ] W4.9 Extension workflows; offline farm operations; full farmer E2E tests

## WORKSTREAM 5 — EARLY WARNING NETWORK

- [ ] W5.1 Hazard modules: agricultural/meteorological/hydrological drought, flood monitoring + river-flood forecasts, wildfire (preserve VIIRS/FIRMS), fire history, extreme heat, vegetation stress, heavy rainfall anomalies, water stress, land degradation, pest threats (only where reliable)
- [ ] W5.2 Common hazard assessment model: ID, classification, geometry, affected admin regions, observation period, generation time, sources + freshness, methodology version, severity, confidence, evidence refs, limitations, reviewer state, verification actions, lifecycle; statuses INFORMATIONAL/WATCH/ADVISORY/WARNING/CRITICAL (platform workflow classes, mapped accurately to official categories)
- [ ] W5.3 Drought analysis: rainfall anomaly, SP indicators (valid inputs + baselines only), VI anomalies, soil-moisture anomalies, persistence, seasonal deviation, spatial extent — never single-image inference; observation-based anomaly ≠ official drought classification
- [ ] W5.4 Flood: river-flood monitoring, forecasts where feed exists, surface-water changes, inundation where available, historical context, admin overlays, field verification — no flash-flood overreach, no confirmed-people/buildings claims from coarse data
- [ ] W5.5 Fire upgrades: clustering, detection history, confidence filtering, day/night, event lifecycle, burn context, AOI monitoring, watchlists, acknowledgement, assignment, reporting, external notifications — thermal anomaly ≠ verified incident
- [ ] W5.6 Full workflow auditable: observation → quality validation → hazard analysis → evidence aggregation → assessment → human review → publication → delivery → acknowledgement → field verification → response tracking → closure → outcome evaluation
- [ ] W5.7 Channel adapters (in-app, email, SMS, WhatsApp, push, webhooks, voice/IVR): operational only after credential/delivery/provider-status/error-path verification; acceptance ≠ delivery ≠ acknowledgement

## WORKSTREAM 6 — FOOD SYSTEMS AND WATER

- [ ] W6.1 Market schema upgrade: commodity, market, country, admin area, date, price, currency, unit, price type, source, source record ID, validation status, retrieval timestamp — no unit mixing without documented conversion; retail ≠ wholesale ≠ producer
- [ ] W6.2 Food-security integrations (WFP, FEWS NET, FAO, national authorities) — verify API contracts/licenses first; website presence ≠ API availability
- [ ] W6.3 Food Systems Observatory: staple tracking, historical trends, monthly median/min/max, market comparison, availability records, accessibility/distance, supply disruption, environmental stress overlays, regional assessments, source comparison, exports
- [ ] W6.4 Multi-signal food-security assessment with limitations/gaps/recommended field assessment — no famine declarations, no household-level insecurity claims from price/vegetation alone, no automatic beneficiary ranking
- [ ] W6.5 Water Observatory: watersheds, water bodies, surface-water extent, rivers, availability context, soil moisture, ET, water productivity, irrigation analysis, water-source registry, historical changes, infrastructure mapping, community access reports
- [ ] W6.6 Ecosystem monitoring: land-cover change, vegetation trends, deforestation, burn scars, degradation, restoration/agroforestry monitoring, restoration registry, conservation reports
- [ ] W6.7 Every water/ecosystem analysis identifies product, resolution, interval, quality metadata, coverage, procedure, limitations — surface-water extent ≠ potable water availability

## WORKSTREAM 7 — COMMUNITY AND RESPONSE

- [ ] W7.1 Community reports: 13 categories, 12-step creation flow, location precision choice, optional photos/evidence, attribution + visibility settings, validation, duplicate detection, review-state storage
- [ ] W7.2 Report lifecycle: DRAFT→SUBMITTED→PROCESSING→NEEDS_CLARIFICATION→UNDER_REVIEW→VERIFIED/PARTIALLY_VERIFIED/REJECTED/DUPLICATE/ARCHIVED; verification never inferred from report counts
- [ ] W7.3 Evidence model: reporter/anonymous identity, location + precision, observation + submission dates, attachments + hashes, consent, visibility, moderation state, reviewer history, verification rationale; malware scanning + upload limits; untrusted-content handling; no public exact locations of vulnerable people without authorization
- [ ] W7.4 Incidents: origins (assessment, source alert, verified report, institutional report, analyst), scope, category, severity, dates, evidence, confidence, status, assignment, review + communication history, closure reason
- [ ] W7.5 Field assessments: assignment, geographic scope, team, due date, priority, checklist, evidence collection, offline collection, supervisor review, return-for-clarification, approval/rejection, completion report
- [ ] W7.6 Intervention registry: extension support, training, water projects, restoration, food-security support, resilience activities, input distribution; DRAFT→REVIEW→APPROVED→ACTIVE→MONITORING→COMPLETED/CANCELLED with documented authorization path
- [ ] W7.7 Safeguards: no algorithmic aid allocation, no automated eligibility, no unsupported affected-people estimates, no public beneficiary data, human authority, full audit history
- [ ] W7.8 Cooperatives, membership, extension directory; permission-boundary tests across all modules

## WORKSTREAM 8 — AI INTELLIGENCE ENGINE

- [ ] W8.1 Architecture: model gateway, provider adapters, agent registry, tool registry, structured I/O schemas, permission-aware tool invocation, budgets, timeouts, retries, cancellation, audit logging, output validation, prompt/model versioning, human approval gates, evaluation datasets; agents use scoped services only — no unrestricted DB access
- [ ] W8.2 Six agents: Earth Observation, Agricultural Intelligence, Climate Risk, Food Security, Community Intelligence (never independently verifies reports), Response Coordination (humans approve)
- [ ] W8.3 Evidence-grounded response contract: 10-point answers; explicitly distinguish observations / derived indicators / forecasts / modeled estimates / community reports / expert conclusions / general info; no fabricated citations or values; no implied data retrieval without successful tool call
- [ ] W8.4 Ask TerraField: conversational UI, location-specific answers only via authorized selections, follow-ups with retained context + permission checks, source links + navigation to evidence
- [ ] W8.5 Safety evaluations: hallucinated observations, fake citations, wrong units, unsupported causation, bad geography, stale/missing evidence, conflicting datasets, malicious descriptions, prompt injection from documents, cross-tenant access, unsafe agri/medical/veterinary advice, humanitarian eligibility overreach; block authority-exceeding actions

## WORKSTREAM 9 — FIELD ACCESS NETWORK

- [ ] W9.1 PWA: installability, service worker, manifest, cache versioning, offline fallback, secure offline storage, update notification, background sync, install prompts
- [ ] W9.2 Offline workspace: open synced farms, record activities/reports/photos/observations/assessments offline, queue for sync; explicit Sync Center (pending/synced/failed/conflict/last sync/retry); never claim cached data is current
- [ ] W9.3 Conflict resolution: stable IDs, idempotent mutation IDs, versions, timestamps, conflict detection, field-level reconciliation where safe, human resolution for scientific records, immutable audit
- [ ] W9.4 Low-connectivity: progressive enhancement, no large satellite downloads on low bandwidth, small-region/summary requests
- [ ] W9.5 Localization: English + Swahili preserved; framework for Luganda, Runyankole, Luo; nav/forms/validation/notifications/voice/agricultural vocabulary/units/dates/currency/help; human-reviewed safety-critical translations
- [ ] W9.6 Messaging: evaluate SMS/WhatsApp/voice/IVR/push providers (coverage, pricing, privacy, availability, reliability, API) — enabled only after verified config

## WORKSTREAM 10 — IMPACT OBSERVATORY

- [ ] W10.1 Metric definitions + measurement periods for all 19 metrics (farmers, farms, communities, cooperatives, extension workers, coverage, alerts issued/delivered/acknowledged, assessments, reports, interventions, materials accessed, offline users, accessibility, data freshness)
- [ ] W10.2 Activity vs output vs outcome vs impact distinction; baseline/follow-up measurement for outcome claims; every public number shows period, definition, source, calculation, coverage, missingness, verification state; explicit empty states until real measurements exist

## WORKSTREAM 11 — DATABASE, API, SECURITY, OPS

- [ ] W11.1 Domain model (Part 8, all 8 domains) with constraints, FKs, indexes, spatial indexes, natural keys, transactions, idempotency, temporal data, audit history, no cascade deletion of evidence, safe deletion/retention, tenant isolation via RLS + app auth
- [ ] W11.2 API: `/api/v1` domain families with auth, authorization, tenant scope, request/response validation, error envelopes, correlation IDs, idempotency, rate limiting, pagination/filtering/sorting, audit, structured logs, docs, integration tests
- [ ] W11.3 Durable jobs: ID, type, scope, time range, requester, status, progress, attempts, timestamps, cancellation, outputs, errors; Queued/Running/RetryPending/Completed/Failed/Cancelled/Expired
- [ ] W11.4 Event architecture: transactional outbox (FarmCreated, ReportSubmitted/Verified, AssessmentCompleted, AlertIssued/Acknowledged, FieldAssessmentAssigned, InterventionApproved/Completed, ResearchAnalysisCompleted); idempotent consumers, retries, DLQ inspection
- [ ] W11.5 Security controls: input validation, output encoding, CSRF, CSP, secure uploads + malware scanning, SSRF defenses, secret management, rate limiting, SQLi protection, auth throttling, dependency scanning, remediation, audit logging, webhook signatures + replay protection, encryption, backup protection
- [ ] W11.6 Privacy: consent, exact-location settings, public/private controls, anonymous submission, sensitive attachment restrictions, account export + deletion, retention policies, de-identification; location precision classes, granularity control, bulk-export prevention, sensitive-location access logging
- [ ] W11.7 Governance docs: DATA_GOVERNANCE, PRIVACY_POLICY_REQUIREMENTS, COMMUNITY_DATA_POLICY, AI_GOVERNANCE, SCIENTIFIC_VALIDATION_POLICY, DATA_RETENTION, ACCESS_CONTROL
- [ ] W11.8 Observability: dashboards (app health, latency, errors, auth failures, DB + pools, Redis, queue depth, worker heartbeats, scheduler leadership, job failures/duration, provider availability/latency, ingestion freshness, raster failures, storage, webhook/notification delivery, offline-sync failures); actionable alerts with runbooks (DB/Redis outages, worker/scheduler failures, backlog, provider outages, ingestion delays, storage, backup failures, restores, API errors, latency, security incidents)
- [ ] W11.9 Reliability: timeouts, retries, circuit breakers, idempotency, backpressure, concurrency controls, DLQ, graceful shutdown, worker leases, stale-job recovery, backups + restore drills + DR; successful backup command ≠ recoverable backup
- [ ] W11.10 Environments: local/test/integration/staging/production separation; tests never touch production; migrations + rollback plans
- [ ] W11.11 Scientific pipeline: validation → availability → acquisition → quality → CRS normalization → spatial → statistical → uncertainty → persistence → provenance → publication, each step status-recorded; reproducible execution, explicit CRS, nodata, resolution compatibility, resampling method recorded, temporal alignment, quality masks, error propagation, versioned algorithms, cancellation, resource limits, metrics
- [ ] W11.12 Reproducibility: persist config, dataset IDs + versions, retrieval refs, boundary, date range, algorithm version, quality filters, missing-data policy, environment, artifacts, timestamp
- [ ] W11.13 Performance budgets (measured, not claimed) + optimizations: route splitting, lazy loading, SSR where suitable, vector tiles, raster tile caching, query/index optimization, partitioning where justified, pagination, virtualized tables, image optimization, compression, cache invalidation, concurrency limits
- [ ] W11.14 Public Atlas: public map, public datasets, published assessments, research summaries, methodology pages, attribution, historical views, downloadable reports — protecting private farms, sensitive submissions, institutional data

## WORKSTREAM 12 — RESEARCH LAB

- [ ] W12.1 Dataset catalog with search, source metadata, spatial/temporal filtering
- [ ] W12.2 Analysis tools: time-series, trend, seasonal comparison, anomaly, correlation (causal limits stated), raster statistics, geographic summaries, scenario comparison
- [ ] W12.3 Projects, versioning, reproducible outputs, CSV/GeoJSON/raster exports, report generation; persist config + data versions (export ≠ reproducibility)

## ACCEPTANCE-CRITICAL E2E WORKFLOWS (Part 15)

- [ ] WF-A Farmer: visit → register → farm → boundary (validated) → fields → crop/season → soil test → observations retrieved → coverage shown → indicators calculated → explanation → guidance saved → activity recorded → sync + audit → export
- [ ] WF-B Anomaly→assessment: ingestion → normalize → quality → spatial alignment → indicator → historical context → preliminary assessment → evidence attached → reviewer decision → alert published → channels delivered → ack recorded → verification assigned → findings → incident updated → history retained
- [ ] WF-C Community report: create → date/location → precision → evidence → consent/visibility → validation → duplicates → review queue → reviewer decision → verified → aggregation → notifications → inspectable lifecycle
- [ ] WF-D Food assessment: prices ingested → units/identity validated → environmental indicators → market access → gaps identified → signals analyzed separately → evidence brief → limitations exposed → analyst review → authorized publication → field tasks → stored findings
- [ ] WF-E Response: verified incident → case → scope → assessment created → org accepts → field collection → supervisor review → plan → human authorization → intervention → activities → follow-up measurement → outcome review → audit-ready report
- [ ] WF-F Research: project → datasets (access validated) → boundary/period → config recorded → job → execution → outputs + versions persisted → inspect → export report → independent reproduction
- [ ] WF-G Offline: workspace open → offline → record → secure storage → continue offline → reconnect → pending detected → idempotent submit → version/permission validation → conflicts surfaced → non-conflicting synced → human conflict resolution → visible history

## TESTING (Part 16)

- [ ] T1 All 17 categories: unit, integration, API contract, database, RLS, worker, scheduler, scientific validation, raster processing, provider adapter, E2E, accessibility, performance, security, offline sync, cross-browser, disaster recovery
- [ ] T2 Scientific cross-validation vs authoritative reference packages; edge cases: missing observations, irregular sampling, seasonal gaps, resolution mismatch, distorted geometry, nodata, unit conversions, outliers, small samples, multiple comparisons, conflicting providers, insufficient baselines, duplicates
- [ ] T3 `docs/testing/TERRAFIELD_EDGE_CASE_REGISTER.md` — ≥550 cases across 18 domains (25/35/35/45/40/45/35/35/30/25/35/25/30/25/20/20/20/20) with Case ID, feature, preconditions, input, condition, expected result, security implication, recovery, automation status, test location; automate all deterministic cases
- [ ] T4 Cross-tenant RLS integration tests across ALL new modules; workers enforce tenant boundaries; browser-supplied org IDs never trusted
- [ ] T5 No false-positive tests: no disabled checks, no unlabeled production-adapter mocks, no constant-success, no skipped assertions, no ignored TS errors, no empty suites, no weakened authorization
- [ ] T6 Device/a11y matrix: desktop, tablet, low-cost Android, low memory, narrow viewports, keyboard, screen reader, reduced motion, slow network, intermittent connectivity

## DOCUMENTATION (Part 17)

- [ ] D1 Full `docs/` tree: audit, architecture (TARGET_ARCHITECTURE, DOMAIN_BOUNDARIES, DATA_FLOW, EVENT_ARCHITECTURE, SECURITY_ARCHITECTURE, MIGRATION_PLAN), products (PR, FARMER_EXPERIENCE, EARLY_WARNING, FOOD_SECURITY, COMMUNITY_NETWORK, RESPONSE_COORDINATION), data (CATALOG, SOURCES, QUALITY, GOVERNANCE), science (METHODOLOGY, STATISTICAL_VALIDATION, GEOSPATIAL_METHODS, MODEL_LIMITATIONS), ai (AGENT_REGISTRY, TOOL_PERMISSIONS, EVALUATION, SAFETY), design (DESIGN_SYSTEM, COMPONENT_LIBRARY, INTERACTION_STANDARDS, ACCESSIBILITY), security (THREAT_MODEL, PRIVACY, INCIDENT_RESPONSE, RETENTION), operations (DEPLOYMENT, BACKUPS, RESTORE, MONITORING, RUNBOOKS), testing (TEST_STRATEGY, EDGE_CASE_REGISTER, RELEASE_ACCEPTANCE)
- [ ] D2 README, installation guide, env-var reference, API docs, DB schema docs, provider setup, developer onboarding, operations handbook, user guides, role-specific onboarding — all matching actual implementation

## RELEASE AND VERIFICATION (Part 18, WS12)

- [ ] R1 Migrations executed, seeds verified, all services build
- [ ] R2 Staging deploy; integration + E2E + a11y + performance + tenant isolation + provider verification + alert delivery + offline sync + backup/restore verification
- [ ] R3 Operational dashboards reviewed; critical issues fixed
- [ ] R4 Production release with rollback capability; production health verified; documentation updated; release evidence produced
- [ ] R5 25-item final delivery package (Part 21): change summary, preservation report, architecture, feature inventory, schema/migration summary, API docs, integration registry, provider config guide, design system, scientific methodology, AI registry + evaluation results, security audit, RLS evidence, perf results, a11y results, offline-sync results, 550+ edge case register, automated test results, deployment guide, env-var reference, backup/restore evidence, runbooks, user docs, developer onboarding, production release report
- [ ] R6 Feature matrix: Capability | Implementation (repo location) | Tests | Live integration | Status (Verified/Partial/Blocked) + list of every outstanding credential, licensing approval, domain dependency, institutional partnership
