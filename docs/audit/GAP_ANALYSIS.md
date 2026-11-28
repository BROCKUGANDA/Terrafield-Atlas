# TerraField Atlas — Gap Analysis

Date: 2026-11-28  
Comparison: master transformation directive versus observed repository implementation.

## 1. Capability gap summary

| Domain | Existing foundation | Gap | Priority |
|---|---|---|---|
| Audit and governance | Architecture, methodology, limitations, release evidence | Required consolidated audit, requirement IDs and risk controls | P0 |
| Design shell | Custom dark mission console, responsive drawer, command palette, original assets | Four semantic themes, comprehensive permission-aware workspaces, component contracts and WCAG proof | P1 |
| Earth data | POWER, GIBS, VIIRS, FIRMS, EONET, SoilGrids, STAC, HDX | Unified provider contract, canonical native/normalized schema, full nine-state health, verified new sources | P0 |
| Observatory | MapLibre, several GIBS layers, date/location selection, saved views | Multi-layer/time comparison, admin boundaries, measurement/export, availability calendar, full metadata | P1 |
| Farms | Farm CRUD, JSON Polygon boundary, soil tests, observations | PostGIS, fields, MultiPolygon/holes/CRS/overlap validation, crop seasons, diary, planting calendar, livestock, extension | P0 |
| Farm intelligence | Explainable rotation, soil and POWER context | Regional crop knowledge review, constraints/scenario history, no universal health score | P1 |
| Hazards | Real VIIRS ingestion, watchlists, scheduler, SSE/email/webhook digests | Common hazard model, drought/flood/heat/stress, reviewer lifecycle, acknowledgement and field verification | P0 |
| Food systems | WFP/FIT Uganda HDX prices and monthly aggregates | Price type/admin/source ID/validation, accessibility, supply disruption, regional assessments | P1 |
| Water/ecosystems | SMAP visualization and POWER context | Watershed/surface-water/ET/land-cover/restoration domains and verified sources | P2 |
| Community | No operational domain | Reports, consent, attachments, moderation, verification, cooperatives, knowledge commons | P0 |
| Response | No operational domain | Incidents, assignments, field assessments, interventions, plans, recovery and safeguards | P0 |
| Research | Trends, raster statistics, STAC, report exports | Projects, dataset search, reproducible analysis registry, GeoJSON/raster exports | P1 |
| Intelligence | Deterministic plans, tool execution evidence, approvals | Model gateway, six agents, grounded conversational answers, citation validation and evaluations | P1 |
| Offline | PWA manifest only | Service worker, secure cache, local queue, conflict resolution, sync center | P0 |
| Localization | English/Swahili partial chrome | Full workflow strings and human-reviewed regional/safety-critical translations | P1 |
| Impact | Usage/audit records | Metric definitions, periods, real aggregation, outcome baselines and public reports | P2 |
| Security/privacy | RLS, RBAC, SSRF, signatures, rate limits, CSP | New-domain RLS, malware scanning, location precision, consent, retention/export workflows | P0 |
| Operations | Durable jobs, health/readiness, Prometheus/Grafana, backup/restore scripts | Current restore evidence, off-host backup, measured budgets, broader alert/runbook coverage | P0 |
| Testing | 72 test files and browser scripts | Passing reproducible baseline, 550-case register, independent science validation, new-domain/E2E/a11y/offline tests | P0 |
| Documentation | Strong existing core docs | Required full documentation tree and actual implementation parity | P1 |

## 2. Critical correctness gaps

1. **Geometry:** `Farm.boundaryGeoJson` is a string; no PostGIS geometry or spatial index exists. Validator accepts only one Polygon exterior ring, rejects holes/MultiPolygon, caps at 64 vertices, uses planar area and vertex-average centroid. No overlap or CRS checks.
2. **Offline:** no service worker, IndexedDB, background sync, mutation queue or conflict records. Installability is not offline capability.
3. **Permissions in navigation:** only admin visibility is filtered. Other destinations rely on API denial; this violates role-aware navigation requirements.
4. **Hazards:** fire detections/watchlists exist, but no common assessment/review/acknowledgement/field-verification lifecycle or non-fire hazard domain.
5. **Community/response:** required tables, APIs and workflows are absent.
6. **Market semantics:** `MarketPrice` lacks price type, administrative area, source record identifier and validation status; aggregation must not imply wholesale/retail equivalence.
7. **AI:** existing deterministic intelligence plans must not be represented as the specified generative, evidence-grounded Ask TerraField system.
8. **File safety:** raster upload limits/hashing exist, but malware quarantine/scanning is not established.
9. **Science reproducibility:** methods store useful outputs but do not yet persist a complete versioned analysis execution record with data versions and environment.
10. **Provider evidence:** docs record historical live checks; this audit did not execute live provider acceptance. Historical claims are not current verification.

## 3. Honesty-contract preservation gates

Every workstream must retain:

- Missing observations remain missing; no imputation presented as observed data.
- GIBS rendered tiles remain visualization, not quantitative analysis.
- SoilGrids remains modeled and separate from measured tests.
- Thermal anomalies remain detections until verified.
- Environmental correlation is not causation.
- No yield, profit, veterinary diagnosis, famine declaration or aid eligibility is inferred without a separately validated authorized system.
- Provider acceptance, recipient delivery and acknowledgement remain separate.
- Cached/offline data is labeled with freshness.
- AI answers cite only successful scoped tool results.
- Public outputs exclude sensitive farm/community/institutional data.

## 4. Sequencing constraints

```mermaid
flowchart LR
  A[Baseline and disposable test infrastructure] --> B[Design shell and permission map]
  A --> C[Provider and canonical data contracts]
  C --> D[Observatory]
  A --> E[PostGIS and farm domain]
  E --> F[Farmer workflows]
  C --> G[Hazard assessments]
  G --> H[Community and response]
  C --> I[Food water ecosystems]
  E --> J[Offline sync]
  H --> J
  G --> K[Impact metrics]
  H --> K
  C --> L[Grounded intelligence]
  E --> L
  G --> L
  B --> M[Release verification]
  D --> M
  F --> M
  H --> M
  I --> M
  J --> M
  K --> M
  L --> M
```

P0 items unblock trustworthy core workflows. P1 items complete major product surfaces. P2 items extend coverage after their data and governance dependencies are verified. No priority permits fake data or hidden degradation.

## 5. External dependencies

- Earthdata/AppEEARS credentials for quantitative MOD13Q1/SMAP products.
- FIRMS MAP key and verified egress for direct area/CSV use.
- Licensing/API verification for WaPOR, Copernicus, GloFAS, Digital Earth Africa, FEWS NET, FAO and national authorities.
- Object-storage service and retention policy for production raster artifacts.
- Malware-scanning service for uploads.
- SMS/WhatsApp/voice/push provider accounts with local coverage and delivery callbacks.
- Model provider configuration, evaluation datasets and cost controls.
- Off-host backup target and restore evidence.
- Human-reviewed agricultural and hazard translations.
- Institutional review for public data, community consent and humanitarian safeguards.

## 6. Exit criteria for Workstream 0

- Capability inventory accounts for existing and absent modules.
- Baseline commands and environment blockers are recorded without false pass claims.
- Dependency graph, target architecture, migration/rollback and risk register exist.
- Every implementation workstream has requirement IDs and acceptance gates.
- Existing user changes remain intact; no application behavior is changed during the audit.
