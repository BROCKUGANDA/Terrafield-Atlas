# TerraField Atlas — Requirement Backlog

Date: 2026-11-28  
Status: planned unless linked to completed audit evidence. Security classes: Public, Authenticated, Tenant, Sensitive, Privileged, Safety-critical.

## Requirement format

Each row defines ID, requirement, dependencies, owning domain, implementation location, acceptance, security, tests and operational dependencies. Locations for new work are target locations, not claims of current implementation.

## W0 — Baseline and governance

| ID | Requirement | Depends | Owner / target location | Acceptance | Security | Tests | Ops |
|---|---|---|---|---|---|---|---|
| TF-0001 | Audit actual implementation and preserve working features | — | Platform / `docs/audit` | Inventory covers routes, schema, adapters, jobs, security, tests and deployment | Privileged | Source-to-doc trace review | None |
| TF-0002 | Record reproducible baseline gates | TF-0001 | QA / `docs/testing/BASELINE_TEST_REPORT.md` | Exit codes and environment blockers recorded; no false passes | Privileged | All baseline commands | Disposable PostgreSQL/Redis |
| TF-0003 | Index code and map dependencies | TF-0001 | Platform / GitNexus | Fresh index at audited commit | Internal | Index freshness check | Local index storage |
| TF-0004 | Establish target architecture and rollback | TF-0001 | Architecture / `docs/architecture` | Additive migration and rollback per wave | Privileged | Architecture review | Release tooling |
| TF-0005 | Establish risk register and backlog | TF-0001, TF-0004 | Platform / `docs/risks`, backlog | Every workstream has IDs and release gates | Privileged | Document consistency check | Review cadence |

## W1 — Design system and shell

| ID | Requirement | Depends | Owner / target location | Acceptance | Security | Tests | Ops |
|---|---|---|---|---|---|---|---|
| TF-0101 | Four semantic themes and status tokens | TF-0004 | Design / `src/app/globals.css` | Observatory, Fieldwork, Intelligence, Response; no color-only status | Public | Contrast/token tests | None |
| TF-0102 | Typography and motion foundations | TF-0101 | Design / layout/CSS | Optimized fonts, fallbacks, reduced motion | Public | Visual/a11y tests | Font asset strategy |
| TF-0103 | Permission-aware workspace shell | TF-0101 | Frontend / `app-shell.tsx`, route modules | Hidden inaccessible destinations; existing views reachable | Authenticated | Permission matrix/browser tests | Capabilities API |
| TF-0104 | Reusable map/chart/state/evidence components | TF-0101 | Frontend / `src/components` | Documented contracts, keyboard behavior, loading/empty/error/degraded states | Public | Component/a11y tests | None |
| TF-0105 | Command palette and responsive navigation | TF-0103 | Frontend / shell and palette | Search, keyboard, recent views, mobile drawer work | Authenticated | Browser E2E | None |

## W2 — Data and intelligence foundation

| ID | Requirement | Depends | Owner / target location | Acceptance | Security | Tests | Ops |
|---|---|---|---|---|---|---|---|
| TF-0201 | Unified provider adapter contract | TF-0004 | Earth data / `src/lib/providers` | Capabilities, validation, fetch, normalize, attribution, limitations | Internal | Contract tests per adapter | Provider credentials |
| TF-0202 | Canonical observation and unit schema | TF-0201 | Data / Prisma + normalization | Native and normalized values/units retained; invalid records rejected | Tenant | Unit/range/time/duplicate tests | Migration |
| TF-0203 | Dataset catalog and nine-state source health | TF-0201 | Data / `sources`, `DataSource` | Coverage gap, empty response, stale and outage distinct | Public | State-transition tests | Provider probes |
| TF-0204 | Versioned ingestion and analysis lineage | TF-0202 | Science / jobs + `AnalysisRun` | Inputs, versions, config, environment, artifacts persisted | Tenant | Reproducibility/idempotency tests | Object storage |
| TF-0205 | Verify additional provider APIs/licenses | TF-0201 | Data / `docs/data` | Endpoint, auth, limits, terms, coverage and verification date recorded | Internal | Live acceptance or explicit blocked state | Credentials/licenses |
| TF-0206 | Object-storage raster lifecycle | TF-0204 | Science / raster service | Hashes, tenant ownership, retention and authorized retrieval | Sensitive | Storage/auth tests | Object storage |

## W3 — Global observatory

| ID | Requirement | Depends | Owner / target location | Acceptance | Security | Tests | Ops |
|---|---|---|---|---|---|---|---|
| TF-0301 | MapLibre global/admin exploration | TF-0104, TF-0203 | Observatory / explorer | Country/district/farm navigation respects permissions | Public/Tenant | Map/browser tests | Boundary tiles |
| TF-0302 | Source-backed layer catalog and metadata | TF-0203 | Observatory / map + sources | Resolution, dates, legend, quality, attribution and staleness shown | Public | Metadata contract tests | Provider tiles |
| TF-0303 | Time Explorer and historical comparison | TF-0302 | Observatory / timeline | Date/range/season/year comparison; missing dates explicit | Public | Temporal/state tests | GIBS availability |
| TF-0304 | Spatial selection, measurement and export | TF-0301 | Observatory / geospatial API | Polygon/MultiPolygon/line/point tools; authorized GeoJSON/screenshot export | Tenant/Sensitive | Geometry/export/auth tests | PostGIS |
| TF-0305 | Saveable/shareable authorized map views | TF-0301 | Observatory / `SavedMapView` | Owner/org scope and public-sensitive controls enforced | Tenant | Cross-tenant tests | PostgreSQL |

## W4 — Agricultural intelligence

| ID | Requirement | Depends | Owner / target location | Acceptance | Security | Tests | Ops |
|---|---|---|---|---|---|---|---|
| TF-0401 | PostGIS farm and field boundaries | TF-0202 | Agriculture / schema + `src/lib/geometry` | Polygon/MultiPolygon/holes/CRS/overlap validated without silent rewrite | Sensitive | Geometry/RLS tests | PostGIS migration |
| TF-0402 | Farm, field, crop season and planting records | TF-0401 | Agriculture / farms APIs | Complete registration/history/permissions/export workflow | Tenant | Farmer E2E | PostgreSQL |
| TF-0403 | Soil samples and report provenance | TF-0402 | Agriculture / soil APIs | Measured/farmer/imported/modeled strictly distinguished | Sensitive | Unit/source/auth tests | Upload scanner |
| TF-0404 | Farm health evidence summary | TF-0403, TF-0204 | Agriculture + science | Current/history/baseline/coverage/uncertainty; no synthetic universal score | Tenant | Scientific/UI tests | Observation coverage |
| TF-0405 | Crop knowledge and planting calendars | TF-0402 | Agriculture / crop domain | Regional/seasonal applicability, citations, expert review | Public/Tenant | Knowledge validation | Expert review |
| TF-0406 | Rotation planner upgrade | TF-0403, TF-0405 | Agriculture / rotation engine | Constraints, alternatives, factor explanations, history/export; no profit/yield | Tenant | Existing + new engine tests | None |
| TF-0407 | Farm diary and extension workflows | TF-0402 | Agriculture / diary + tasks | Activity log, assignments, follow-up, audit and offline queue | Tenant | Workflow/offline tests | Sync service |
| TF-0408 | Livestock reference and observation domain | TF-0402 | Agriculture / livestock | Registration/observations/referrals; no diagnosis | Sensitive | Safety/auth tests | Veterinary review |

## W5 — Early warning network

| ID | Requirement | Depends | Owner / target location | Acceptance | Security | Tests | Ops |
|---|---|---|---|---|---|---|---|
| TF-0501 | Common hazard assessment model | TF-0204 | Hazards / assessments domain | Geometry, sources, freshness, method, severity, uncertainty, review and lifecycle | Safety-critical | Contract/RLS tests | PostgreSQL |
| TF-0502 | Drought indicators | TF-0501, TF-0202 | Hazards / drought | Valid rainfall/VI/soil indicators, persistence and baseline; no single-image inference | Safety-critical | Scientific benchmarks | Verified data coverage |
| TF-0503 | Flood monitoring and forecast adapter | TF-0501, TF-0205 | Hazards / flood | Supported forecast/monitoring only; coverage limits explicit | Safety-critical | Provider/science tests | GloFAS or approved feed |
| TF-0504 | Heat, rainfall anomaly and vegetation stress | TF-0501 | Hazards / indicators | Documented thresholds, period, uncertainty and missingness | Safety-critical | Scientific tests | POWER/verified products |
| TF-0505 | Fire lifecycle upgrade | TF-0501 | Hazards / existing fire modules | Clustering/history/review/ack/assignment/report; detection not incident | Safety-critical | Existing + workflow tests | VIIRS/FIRMS |
| TF-0506 | Alert publication and channel delivery | TF-0501 | Notifications / outbox adapters | Acceptance, delivery and acknowledgement separate; provider verified | Safety-critical | Retry/replay/provider tests | Channel credentials |
| TF-0507 | Field verification and closure | TF-0506, TF-0704 | Hazards + response | Findings attached, status auditable, outcome recorded | Safety-critical | E2E/RLS tests | Authorized teams |

## W6 — Food, water and ecosystems

| ID | Requirement | Depends | Owner / target location | Acceptance | Security | Tests | Ops |
|---|---|---|---|---|---|---|---|
| TF-0601 | Market semantic schema and normalization | TF-0202 | Food / `MarketPrice` | Price type/admin/source ID/validation/unit retained | Public/Tenant | Aggregation/unit tests | HDX migration |
| TF-0602 | Food Systems Observatory | TF-0601, TF-0502 | Food / food APIs/UI | Trends/comparison/accessibility/disruption/evidence brief with gaps | Public/Tenant | Workflow/science tests | Verified datasets |
| TF-0603 | Regional food-security assessment | TF-0602 | Food / assessments | Separate signals, analyst review, no famine/household claims | Safety-critical | Safety/RLS tests | Analyst authorization |
| TF-0604 | Water Observatory | TF-0205 | Water / water domain | Product/resolution/period/quality/procedure/limits per analysis | Public/Tenant | Science/provider tests | WaPOR/approved feeds |
| TF-0605 | Ecosystem and restoration monitoring | TF-0604 | Ecosystems / domain | Land-cover/trend/degradation/restoration evidence and registry | Public/Tenant | Geospatial tests | Licensed datasets |

## W7 — Community and response

| ID | Requirement | Depends | Owner / target location | Acceptance | Security | Tests | Ops |
|---|---|---|---|---|---|---|---|
| TF-0701 | Community report creation and consent | TF-0401, TF-0206 | Community / reports | Categories, precision, evidence, consent, visibility, duplicates, review state | Sensitive | Upload/privacy/RLS tests | Malware scanner |
| TF-0702 | Moderation and verification lifecycle | TF-0701 | Community / review APIs | All states, rationale/history; no verification by report count | Safety-critical | State-transition tests | Reviewer roles |
| TF-0703 | Cooperatives and knowledge commons | TF-0702 | Community / domains | Membership, attribution, evidence, license, moderation/revisions | Tenant/Public | Authorization/content tests | Expert moderation |
| TF-0704 | Incidents and field assessments | TF-0501, TF-0702 | Response / incidents/assessments | Assignment/checklist/offline evidence/supervisor review/closure | Sensitive | E2E/RLS/offline tests | Authorized orgs |
| TF-0705 | Intervention and response plans | TF-0704 | Response / interventions | Human approval lifecycle, activities, follow-up, outcome/audit | Safety-critical | Authorization/E2E tests | Human approvers |
| TF-0706 | Sensitive-location and beneficiary safeguards | TF-0701, TF-0705 | Security / privacy services | Precision/public granularity/export/access audit; no automated aid allocation | Sensitive | Privacy/security tests | Retention policy |

## W8 — Intelligence engine

| ID | Requirement | Depends | Owner / target location | Acceptance | Security | Tests | Ops |
|---|---|---|---|---|---|---|---|
| TF-0801 | Model gateway and provider adapters | TF-0201 | AI / `src/lib/ai` | Timeouts, budgets, retries, cancellation, versioning, audit | Privileged | Gateway/provider tests | Model credentials |
| TF-0802 | Agent and scoped tool registry | TF-0801, TF-0004 | AI / registry | Six agents; services only; permission-aware invocation | Privileged | Tool authorization tests | Scoped services |
| TF-0803 | Evidence-grounded response contract | TF-0802 | AI / response schema | Ten required fields; source types distinguished; citations validated | Safety-critical | Hallucination/unit/geography tests | Evidence store |
| TF-0804 | Ask TerraField conversation | TF-0803 | AI / UI + API | Authorized location context, follow-ups, source navigation | Tenant | E2E/cross-tenant tests | Model gateway |
| TF-0805 | AI safety evaluation and approval gates | TF-0804 | AI / evaluations | Injection, unsafe advice, unauthorized data and overreach blocked | Safety-critical | Adversarial suite | Evaluation dataset |

## W9 — Field access

| ID | Requirement | Depends | Owner / target location | Acceptance | Security | Tests | Ops |
|---|---|---|---|---|---|---|---|
| TF-0901 | PWA shell and versioned cache | TF-0103 | PWA / service worker/manifest | Install/update/offline fallback; cached freshness explicit | Public | PWA/browser tests | Static assets |
| TF-0902 | Secure offline records and mutation queue | TF-0901, TF-0407, TF-0701 | Offline / client storage | Farms/activities/reports/photos/assessments queued locally | Sensitive | Offline/storage tests | Browser storage |
| TF-0903 | Idempotent sync and conflict resolution | TF-0902 | Offline / sync API/UI | Version checks, stable IDs, human scientific-conflict resolution, history | Sensitive | Reconnect/conflict/RLS tests | Sync workers |
| TF-0904 | Localization framework and reviewed languages | TF-0101 | UX / i18n | en/sw preserved; scalable locales; safety-critical human review | Safety-critical | Locale/content tests | Translators |
| TF-0905 | Verified messaging adapters | TF-0506, TF-0904 | Notifications / channels | SMS/WhatsApp/voice/push enabled only after real acceptance | Safety-critical | Provider delivery tests | Local provider accounts |

## W10 — Impact observatory

| ID | Requirement | Depends | Owner / target location | Acceptance | Security | Tests | Ops |
|---|---|---|---|---|---|---|---|
| TF-1001 | Metric definitions and periods | TF-0506, TF-0705 | Impact / metric domain | All required metrics have definition/source/calculation/coverage/missingness | Public/Tenant | Calculation tests | Aggregation jobs |
| TF-1002 | Evidence-backed impact aggregation | TF-1001 | Impact / APIs/UI | Activity/output/outcome/impact separated; empty until real data | Sensitive | Privacy/calculation tests | PostgreSQL |
| TF-1003 | Public impact reports | TF-1002 | Impact / reports | Period, methodology, verification and privacy included | Public | Publication/auth tests | Reviewer approval |

## W11 — Security, performance and operations

| ID | Requirement | Depends | Owner / target location | Acceptance | Security | Tests | Ops |
|---|---|---|---|---|---|---|---|
| TF-1101 | New-domain RLS and worker tenancy | TF-0401, TF-0501, TF-0701 | Security / migrations/services | Cross-tenant reads/writes denied; workers scoped | Sensitive | RLS matrix | Tenant DB role |
| TF-1102 | Upload security and malware quarantine | TF-0206 | Security / upload service | Untrusted files isolated/scanned before use | Sensitive | Malicious payload tests | Scanner |
| TF-1103 | Privacy, consent, retention and export | TF-0706 | Governance / privacy APIs | Export/delete/retention/de-identification audited | Sensitive | Lifecycle tests | Retention jobs |
| TF-1104 | Expanded observability and runbooks | TF-0203, TF-0506 | SRE / monitoring | Required metrics/alerts have owners and runbook links | Privileged | Alert/config tests | Prometheus/Grafana |
| TF-1105 | Backup, off-host retention and restore drill | TF-1104 | SRE / operations | Restore verified by checksums and domain queries | Privileged | Timed restore drill | Off-host storage |
| TF-1106 | Measured performance budgets | TF-0104, TF-0301 | Performance / benchmarks | Baselines/budgets recorded; bottlenecks measured | Public | Micro/full targeted benchmarks | Staging |
| TF-1107 | Scientific pipeline and reproducibility | TF-0204 | Science / processing service | Every step status, CRS/nodata/resampling/method/config persisted | Tenant | Raster/statistical tests | Python runtime/object storage |
| TF-1108 | Public Atlas and open reports | TF-0305, TF-1003 | Public / public routes | Only licensed non-sensitive data; private assets denied | Public | Privacy/export tests | Content review |

## W12 — Research and release

| ID | Requirement | Depends | Owner / target location | Acceptance | Security | Tests | Ops |
|---|---|---|---|---|---|---|---|
| TF-1201 | Research projects and reproducible analyses | TF-1107 | Research / domain | Datasets/config/versions/artifacts independently reproducible | Tenant | Reproduction tests | Object storage |
| TF-1202 | Dataset search and exports | TF-1201, TF-0203 | Research / APIs | Spatial/temporal filters; CSV/GeoJSON/raster exports authorized | Tenant/Sensitive | Export/auth tests | Storage |
| TF-1203 | 550-case edge register and deterministic automation | All domain contracts | QA / `docs/testing` | Category minimums and required fields satisfied | Safety-critical | Register lint + automated cases | Test infra |
| TF-1204 | End-to-end workflows A–G | TF-0402, TF-0507, TF-0603, TF-0705, TF-0804, TF-0903, TF-1201 | QA / E2E | Every acceptance-critical workflow passes with real persistence | Safety-critical | E2E suite | Staging |
| TF-1205 | Staging release and rollback drill | TF-1105, TF-1204 | SRE / release | Migrations, health, providers, delivery, sync and rollback verified | Privileged | Release checklist | Staging/production access |
| TF-1206 | Production release evidence and feature matrix | TF-1205 | Platform / `docs` | 25-item package and honest Verified/Partial/Blocked matrix | Privileged | Evidence review | Production monitoring |

## Dependency graph

```mermaid
flowchart LR
  W0[W0 Baseline] --> W1[W1 Shell]
  W0 --> W2[W2 Data]
  W0 --> W11[W11 Security and Ops]
  W1 --> W3[W3 Observatory]
  W2 --> W3
  W2 --> W4[W4 Agriculture]
  W2 --> W5[W5 Hazards]
  W2 --> W6[W6 Food Water]
  W4 --> W9[W9 Offline]
  W5 --> W7[W7 Community Response]
  W6 --> W7
  W7 --> W9
  W2 --> W8[W8 Intelligence]
  W4 --> W8
  W5 --> W8
  W5 --> W10[W10 Impact]
  W7 --> W10
  W2 --> W12[W12 Research Release]
  W9 --> W12
  W10 --> W12
  W11 --> W12
```

## Definition of done

A requirement is complete only with working UI/API/persistence, authorization and tenant tests, loading/empty/error/degraded states, provenance and limitations, relevant unit/integration/E2E evidence, operational monitoring, documentation and rollback. Provider-dependent requirements remain Blocked until actual provider acceptance is recorded.
