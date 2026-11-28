# TerraField Atlas — Target Architecture

Date: 2026-11-28  
Status: approved implementation direction for Workstream 0; this document describes the target, not completed functionality.

## 1. Architecture decision

Retain the Next.js modular monolith, PostgreSQL/PostGIS, Redis/BullMQ, dedicated worker/scheduler/outbox services, Caddy edge and private Prometheus/Grafana. Add domain modules and a dedicated scientific processing service behind existing versioned APIs. Do not create a second application or replace working routes.

The current single-route console remains reachable while role-aware workspaces are introduced as routes under the same shell. Migrations are additive and expand/contract. Existing API contracts remain stable until every caller and compatibility test has moved.

## 2. System context

```mermaid
flowchart LR
  U[Farmers and communities] --> E[Caddy HTTPS edge]
  I[Institutions and developers] --> E
  E --> W1[Next.js web replica]
  E --> W2[Next.js web replica]
  W1 --> PG[(PostgreSQL + PostGIS)]
  W2 --> PG
  W1 --> R[(Redis)]
  W2 --> R
  W1 --> Q[Durable jobs + outbox]
  Q --> WK[Worker service]
  Q --> SC[Scheduler service]
  Q --> OB[Outbox and delivery service]
  WK --> PG
  SC --> PG
  OB --> PG
  WK --> SP[Scientific processing service]
  SP --> OS[(Object storage)]
  WK --> PA[Provider adapters]
  SC --> PA
  PA --> EXT[NASA, ISRIC, WFP/HDX and approved sources]
  PG --> M[Private Prometheus + Grafana]
  R --> M
  WK --> M
  SC --> M
  OB --> M
```

### Boundaries

| Boundary | Owns | Must not own |
|---|---|---|
| Identity and tenancy | Accounts, sessions, organizations, roles, permissions, API identities, RLS context | Scientific calculations or provider payloads |
| Earth data | Provider adapters, canonical observations, dataset catalog, source health, ingestion lineage | Farm authorization or humanitarian decisions |
| Science | Versioned analysis methods, raster processing, quality masks, uncertainty, reproducible outputs | Unscoped database access or unsupported recommendations |
| Agriculture | Farms, fields, geometry, soil samples, crop seasons, diary, rotation scenarios | Calling modeled soil a measurement; yield/profit claims |
| Hazards and alerts | Assessments, evidence, review lifecycle, watchlists, delivery/acknowledgement states | Treating detections as verified incidents |
| Food and water | Prices, units, market context, water/ecosystem observations and qualified assessments | Household eligibility or famine declarations |
| Community and response | Reports, consent, moderation, incidents, field assessments, interventions | Automated aid allocation or verification by report count |
| Intelligence | Scoped tools, model gateway, structured answers, approval gates, evaluations | Direct database access or high-consequence autonomous actions |
| Impact | Metric definitions, periods, evidence-backed aggregation | Equating activity with outcomes |
| Operations | Jobs, outbox, health, audit, billing, quotas, backups | Business-rule duplication |

## 3. Request and event rules

1. Edge authenticates transport; application handlers resolve identity and active membership.
2. Every tenant query enters an explicit tenant context. Request-scoped Prisma calls use the non-BYPASSRLS application role; workers receive a narrow, audited service context.
3. External input is validated before domain work. Provider errors remain errors; empty valid responses and coverage gaps are distinct states.
4. A mutation commits domain state, audit event, outbox event and idempotency response atomically.
5. Consumers are idempotent by stable event ID. Delivery acceptance, recipient delivery and acknowledgement are separate records.
6. Expensive ingestion, raster and analysis work returns a durable job reference. Queue messages contain pointers, not authoritative state.
7. Scientific outputs persist configuration, input versions, geometry, quality filters, missing-data policy, method version, environment and artifact hashes.

## 4. Data and storage

- PostgreSQL/PostGIS: transactional domain state, validated geometry, spatial indexes, workflow history, evidence references, RLS and audit records.
- Object storage: rasters, COGs, Zarr, scientific outputs, report artifacts and quarantined uploads. Database rows hold references, hashes, ownership and retention metadata.
- Redis: short-lived cache, rate limits, single-flight coordination, pub/sub and BullMQ transport. Redis loss must not erase authoritative work.
- No large raster payloads in ordinary relational rows. No scientific evidence cascade deletion.

Canonical observations retain native value/unit and normalized value/unit, provider record identity, acquisition time, retrieval time, quality flags and dataset version. Invalid records are rejected or quarantined, never silently clamped or imputed.

## 5. Scientific processing

```mermaid
flowchart LR
  A[Validated request] --> B[Source availability]
  B --> C[Acquisition]
  C --> D[Quality validation]
  D --> E[CRS and temporal alignment]
  E --> F[Spatial processing]
  F --> G[Statistical processing]
  G --> H[Uncertainty and limitations]
  H --> I[Persist artifacts]
  I --> J[Provenance and publication]
```

Each step records status, timing, input references and error details. Raster resampling records source/target resolution and method. Visualization tiles are never used as quantitative observations.

## 6. Provider contract

All adapters converge on `DataProviderAdapter<TRequest, TRecord>` with capabilities, validation, fetch, normalization, attribution and limitations. Shared infrastructure supplies timeout, cancellation, retry, circuit breaking, rate limiting, response validation, pagination, provenance and source-health emission.

Source-health states: `AVAILABLE`, `DEGRADED`, `STALE`, `UNREACHABLE`, `AUTHENTICATION_REQUIRED`, `RATE_LIMITED`, `CREDENTIALS_NOT_CONFIGURED`, `COVERAGE_GAP`, `DISABLED`. Reachability does not imply current coverage.

## 7. Intelligence architecture

A provider-independent model gateway sits behind six scoped agent definitions: Earth Observation, Agricultural Intelligence, Climate Risk, Food Security, Community Intelligence and Response Coordination. Tools call authenticated application services, not raw database connections.

Every substantive answer carries answer, geography, observation period, evidence, freshness, explanation, uncertainty, missing information, limitations and next step. Output validation rejects fabricated citations, unsupported values and unauthorized resource references. Human approval is mandatory for publication, notifications, assignments and interventions.

## 8. Offline architecture

PWA shell and explicitly selected farm/report/assessment records are cached with version and freshness metadata. Mutations receive stable client IDs and entity versions, enter a durable local queue and replay idempotently. Server version conflicts surface for human resolution. Cached data is always labeled cached; offline status never implies current provider observations.

## 9. Security and privacy

- Database-enforced tenant isolation plus application resource authorization.
- Least-privilege service identities and scoped API tools.
- Location precision classes, consent, visibility and sensitive-location access audit.
- Quarantined, size/type-limited uploads with malware scanning before publication.
- SSRF-safe provider/webhook fetching with DNS pinning and redirect controls.
- Encryption for secrets and sensitive artifacts; no secrets in browser bundles or logs.
- Human review for hazard publication, report verification, agricultural high-risk advice and humanitarian actions.

## 10. Reliability and scale

Keep stateless web replicas and database-leased scheduler/worker coordination. Add database advisory locks where current in-process quota guards are insufficient. Define measured latency, map, spatial-query, job and sync budgets before optimization. Paginate, virtualize and tile large results; never load global datasets into the browser.

Single-VPS hosting remains a documented failure domain until a measured multi-node requirement justifies change. Backups require off-host replication and successful restore drills.

## 11. Feature-to-service mapping

| Capability | Primary service | Persistence | Async path |
|---|---|---|---|
| Accounts, organizations, RLS | Next.js identity/tenancy modules | PostgreSQL | Outbox |
| Farms, fields, soil, diary | Next.js agriculture modules | PostgreSQL/PostGIS | Outbox; later sync workers |
| Earth observations and catalog | Provider/data modules | PostgreSQL + object storage | Worker ingestion |
| Trends and raster analysis | Scientific service | Object storage + analysis references | Durable processing jobs |
| Observatory | Next.js map modules + GIBS tiles | Saved views, source metadata | Tile/cache workers |
| Hazards and fire | Next.js hazard modules | PostgreSQL | Scheduler + worker |
| Alerts and notifications | Outbox/delivery modules | PostgreSQL delivery ledger | Outbox workers |
| Food, water, ecosystems | Next.js domain modules | PostgreSQL/PostGIS | Ingestion/analysis workers |
| Community and response | Next.js workflow modules | PostgreSQL/PostGIS | Outbox; offline sync |
| Ask TerraField | Intelligence gateway | PostgreSQL run/evidence ledger | Scoped tool jobs |
| Impact | Next.js impact modules | PostgreSQL metric observations | Aggregation jobs |
| Billing and developer API | Next.js commercial/developer modules | PostgreSQL | Outbox |
| Operations | Worker/scheduler/outbox + monitoring | PostgreSQL/Redis/metrics | Health and recovery loops |

## 12. Delivery constraints

No module is operational until its UI, API, migration, authorization, failure states, tests, provenance and documentation agree. External adapters remain disabled or explicitly degraded until credentials and actual provider acceptance are verified. Public Atlas exposes only licensed, non-sensitive data.
