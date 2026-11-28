# TerraField Atlas — Existing Capability Inventory

Date: 2026-11-28  
Audited commit: `7a42b555eea88ea8518dfafbecf206d8b8927991`

## Status rules

- **VERIFIED:** implementation and focused tests directly establish the scoped capability.
- **PARTIALLY VERIFIED:** operational subset exists; material workflows, validation or deployment paths are incomplete.
- **DEGRADED:** implementation exists but is blocked, misleading, unsafe or not repeatably operable.
- **NOT IMPLEMENTED:** no operational implementation was found.

Tests listed are existing coverage, not a claim that the current baseline is green. Synthetic provider fixtures are not live integration proof. Historical release/browser evidence is not independently reproduced. See `BASELINE_TEST_REPORT.md`.

## 1. Application and identity

| Module | Frontend | Backend | Database | APIs | Data sources | Jobs | Security | Tests | Status | Risks | Upgrade |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Application shell | `src/app/page.tsx`, `app-shell.tsx`, 16 client views | URL-hash view sync | None | `/` plus marketing/account pages | None | None | Admin nav filtered; guest operator is local-only | Browser layout matrix exists | DEGRADED | Guest write actions; incomplete permission filtering; deep-link gap | Role-aware routes/actions; verified-account gating |
| Design system | `globals.css`, UI primitives, brand assets | None | None | None | Local fonts/assets | None | Public | UI regression tests | PARTIALLY VERIFIED | One forced dark theme; raw colors; incomplete four-theme system | Semantic themes, component contracts, WCAG proof |
| Accounts/sessions | Account forms, session controls | `src/lib/auth.ts`, account routes | `AccountUser`, identities, verification, resets | NextAuth, register, verify, reset, session | Google OAuth; Resend/SMTP | Account email inline | scrypt, PKCE/state, hashed tokens, sessionVersion | `account-isolation.test.ts`, `session.test.ts` | PARTIALLY VERIFIED | SSE/deletion revocation gaps; OAuth-only deletion | Central step-up/session validation |
| Organizations/RBAC | `organizations.tsx`, switcher | `tenancy.ts`, organization routes | `Organization`, `Membership`, `Workspace`, invitations | `/api/v1/organizations/*` | Email | Outbox | Membership revalidation, role guards, RLS | Enterprise integration | PARTIALLY VERIFIED | Creator bypass; invitation claim transaction; frozen scopes | Complete policies and atomic invitation acceptance |
| Localization | Locale switcher, translated chrome | `src/lib/i18n.ts` | None | Cookie/query locale | Typed dictionaries | None | Public | `i18n.test.ts` | PARTIALLY VERIFIED | Domain forms and safety copy mostly English | Full workflow localization and human review |
| Billing/quotas | `billing.tsx` | `commercial.ts`, billing routes | `Plan`, `Subscription`, `Invoice`, `Payment`, `UsageEvent` | `/api/v1/billing/*` | Manual bank/cash | Usage metering | Admin-only plan/settlement | Billing integration | DEGRADED | Admin controls exposed; process-local quota guard | Capability-gated UI; distributed quota lock |
| Onchain support | Support card | `onchain.ts`, contract/verifier | `OnchainPaymentIntent`, `OnchainPayment` | `/api/v1/billing/onchain/*` | Configured JSON-RPC | None | Exact receipt/log/chain/amount checks | `onchain-payments.test.ts` | DEGRADED | No deployed contract/RPC configuration | Keep disabled until live acceptance |
| OAuth/API keys | API key panel, developer pages | `oauth.ts`, `api-auth.ts`, developer routes | `OAuthClient/Token`, `ApiKey` | `/oauth/token`, `/api-keys`, `/developer/*` | None | None | Hashed secrets, scopes, active membership | OAuth/API integration | PARTIALLY VERIFIED | No auth-code flow/rotation/GC; role-change scope retention | Token lifecycle and revocation propagation |

## 2. Earth observation and science

| Module | Frontend | Backend | Database | APIs | Data sources | Jobs | Security | Tests | Status | Risks | Upgrade |
|---|---|---|---|---|---|---|---|---|---|---|---|
| NASA POWER | Dashboard, analysis | `adapters/power.ts`, `ingest/power.ts` | `EnvironmentalObservation`, job/log/source | `/observations/ingest`, `/observations` | POWER daily/MERRA-2 | `power-ingest` | Tenant-scoped private calls | Adapter validation, synthetic jobs | PARTIALLY VERIFIED | Weak response/unit/date validation; no coverage rows | Canonical validation and request linkage |
| GIBS/MODIS true color | Explorer/MapLibre | `gibsLayers.ts`, map component | `DataSource` metadata | `/observations/sources` | GIBS WMTS | None | Public tiles | Synthetic URL tests | PARTIALLY VERIFIED | Start/lag validation; duplicate date logic; unlogged client tiles | Central tile contract and availability tests |
| MOD13Q1 NDVI | Rendered map layer | GIBS registry | Metadata only | Source registry | GIBS rendered composite | None | Public | No product-specific tests | PARTIALLY VERIFIED | Visualization only; early/incomplete dates accepted | Composite calendar tests; clear rendered label |
| SMAP L4 moisture | Rendered map layer | GIBS registry | Metadata only | Source registry | GIBS SPL4SMGP visualization | None | Public | None specific | PARTIALLY VERIFIED | Visualization only; start/lag mismatch | Product availability rules; no field-scale claims |
| Quantitative MOD13Q1/SMAP | None | No Earthdata/AppEEARS adapter | None | None | None | None | N/A | None | NOT IMPLEMENTED | Docs imply seam that is absent | Authenticated science adapter with QA/units |
| VIIRS fire | Fire view/map | `gibsFires.ts`, fire routes | `FireObservation`, `FireCoverageDay` | `/api/v1/fires` | GIBS VIIRS MVT | `fires-ingest`, private snapshot | Public/private separation, tenant guards | Tile/coverage/resilience tests | PARTIALLY VERIFIED | Detection is not incident; partial coverage persistence | Common assessment and review lifecycle |
| FIRMS | Recent detections | `firms.ts` | Logs/source only | `/fires/recent` | FIRMS area/CSV | None | Server-only key | Synthetic parser tests | DEGRADED | No MAP_KEY; fallback request semantics | Verified credentials/fallback contract |
| EONET | Source/fire panels | `eonet.ts` | Cache/logs | `/system/sources` | NASA EONET | None | Public | Generic transport mocks | PARTIALLY VERIFIED | Weak schema; missing local source registration; date semantics | Adapter validation and catalog registration |
| SoilGrids | Farm soil section | `soilgrids.ts` | `SoilTest`, logs/source | SoilGrids farm route | ISRIC point REST | Inline | Farm authorization/private cache | Mocked conversion/resilience | DEGRADED | Historical 0/2 successful logs; status says operational | Range/composition validation; current canary |
| STAC catalog | Data catalogue | `stac.ts` | `DataSource` | `/stac/search` | NASA MAAP STAC | Inline | Feature/rate guards | STAC hardening tests | PARTIALLY VERIFIED | Live item-search acceptance not current | Verified capabilities and coverage tests |
| Trend pipeline | Analysis view | `stats/analyze.ts`, job handler | `TrendAnalysis`, job | `/analysis/trends` | Stored POWER | `trends` | Tenant preflight | Aggregation/orchestration tests | DEGRADED | Audited elapsed-time/full-year/BH defects | Scientific correctness remediation |
| Seasonal MK/Hamed-Rao | Analysis results | `stats/core.ts` | Inside trend JSON | Trend API | Stored POWER | `trends` | Tenant | Synthetic primitive tests | DEGRADED | Index time, rank diagnostics and missing-year issues | Actual time deltas/reference benchmarks |
| Theil-Sen | Analysis results | `stats/core.ts` | Inside trend JSON | Trend API | Stored POWER | `trends` | Tenant | Slope/CI fixtures | DEGRADED | Index denominator; seasonal CI validation gap | Elapsed-time slopes and independent validation |
| BH FDR | Analysis results | `benjaminiHochberg` | Inside trend JSON | Trend API | Stored POWER | `trends` | Tenant | Formula tests | DEGRADED | Raw p drives significance despite FDR claim | Persist/use adjusted p |
| Provenance | Provenance view | HTTP logger, provenance route | `ApiRequestLog`, `DataSource` | `/provenance` | Provider requests | None | Tenant-scoped logs | Redaction/isolation tests | DEGRADED | Hardcoded empty jobs/report provenance; observation linkage absent | Real scoped lineage |
| Raster processing | Sources view/client methods | FastAPI/Rasterio service | `RasterAsset` | `/raster/*` | User rasters | Synchronous proxy | Auth/quota; private service | Python synthetic tests | DEGRADED | Broken image contents, upload limits, no scan/retention path | Harden upload/quarantine and container |
| Durable jobs | Job polling/queue admin | Queue/runtime/worker/handlers | `ProcessingJob`, `JobLease`, outbox | Job/system routes | Providers/internal | BullMQ + DB ledger | Tenant scope/leases | Jobs integration | DEGRADED | Stale recovery race; single worker | Atomic recovery and capacity tests |

## 3. Agriculture, hazards and markets

| Module | Frontend | Backend | Database | APIs | Data sources | Jobs | Security | Tests | Status | Risks | Upgrade |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Farm registry | Farm workspace/map drawing | Farms routes, `geo.ts` | `Farm` | `/api/v1/farms/*` | None | None | Writer/tenant/idempotency | Workflow/isolation/UI tests | PARTIALLY VERIFIED | No fields/PostGIS/MultiPolygon/import/overlap | Spatial farm/field domain |
| Soil tests | Soil editor | Soil routes | `SoilTest` | Farm soil-test routes | Farmer/lab/SoilGrids | Inline provider | Farm authorization | Workflow + mocked adapter | PARTIALLY VERIFIED | No sample location/report upload/import class | Full sample provenance |
| Rotation engine | Planner/crop browser | `rotation-engine.ts`, catalogue | `RotationScenario`, `CropCharacteristic` | `/rotation/*`, `/crops` | FAO/ICRISAT citations | None | Pure engine; API guarded | `rotation.test.ts` | VERIFIED | Scope is deterministic engine only | Regional expert validation and richer constraints |
| Rotation workflow | Planner UI | Compare/scenario routes | Scenario/preferences | Rotation APIs | Stored POWER/soil | Synthetic succeeded job record | Farm authorization | Workflow integration | PARTIALLY VERIFIED | No planting calendar/scenario history/expert review | Upgrade workflow; remove synthetic job semantics |
| Fire watchlists | Fire/watchlist UI | Watchlist engine/evaluation | Watchlist/event/coverage | `/fires/watchlists/*` | GIBS/FIRMS | Evaluation jobs | Owner/org, leases/CAS | Watchlist/private suites | PARTIALLY VERIFIED | No acknowledgement/assignment/incident lifecycle | Reviewed assessment workflow |
| Fire scheduler | Status/digests | `scheduler.ts`, worker | `JobLease`, events/outbox | Digest/SSE | GIBS via jobs | 60-second tick | DB leadership lease | Schedule/replica tests | PARTIALLY VERIFIED | Embedded/default topology differs from docs | Separate service and live cadence proof |
| Market prices | Markets view | `markets.ts`, HDX adapter | `MarketPrice`, `MarketIngestion` | `/markets/*` | WFP/FIT Uganda HDX | Synchronous ingest | Writer/rate/SSRF | Synthetic parser/aggregation | PARTIALLY VERIFIED | Missing price type/admin/source ID/validation; no route integration | Semantic schema and durable ingest |
| Reports | Reports view | Report/PDF/CSV routes | `ReportRecord` | `/reports/*` | Stored observations/soil/scenarios | Inline | Tenant/resource/quota | Workflow/enterprise integration | DEGRADED | Provenance hardcoded empty/static FIRMS status | Real provenance or explicit unavailable |
| Drought/flood/heat/stress | None | None | None | None | None | None | N/A | None | NOT IMPLEMENTED | No common hazard assessment | Build hazard domain after data verification |
| Food security | None beyond prices | None | None | None | None | None | N/A | None | NOT IMPLEMENTED | No regional assessment/accessibility | Verified multi-signal workflow |
| Water/ecosystems | SMAP/POWER context only | None dedicated | None | None | None | None | N/A | None | NOT IMPLEMENTED | No watershed/ET/restoration domain | Verified sources and qualified analytics |
| Planting calendar/diary/livestock/extension | None | None | None | None | None | None | N/A | None | NOT IMPLEMENTED | Core farmer workflows absent | Add agriculture domains and offline support |

## 4. Community, response, intelligence and impact

| Module | Frontend | Backend | Database | APIs | Data sources | Jobs | Security | Tests | Status | Risks | Upgrade |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Community reports | None | None | None | None | None | None | N/A | None | NOT IMPLEMENTED | No consent/moderation/verification | Full report lifecycle |
| Cooperatives/knowledge commons | None | None | None | None | None | None | N/A | None | NOT IMPLEMENTED | No membership/content review | Community domains |
| Incidents/field assessments | None | None | None | None | None | None | N/A | None | NOT IMPLEMENTED | No accountable response workflow | Incident/assessment domain |
| Interventions/response plans | None | None | None | None | None | None | N/A | None | NOT IMPLEMENTED | No authorization/outcome tracking | Human-approved response domain |
| Deterministic intelligence | Intelligence view | Plan/run/approval routes | `AgentRun`, `ToolExecution`, `EvidenceReference` | `/intelligence/*` | Scoped internal tools | Inline | Approval and permission registry | Enterprise integration | PARTIALLY VERIFIED | Not generative Ask TerraField; no model gateway | Grounded conversational engine |
| Impact Observatory | None | None | None | None | None | None | N/A | None | NOT IMPLEMENTED | Activity could be mistaken for impact | Defined evidence-backed metrics |
| Public Atlas | Public landing/marketing | Public source/health routes | Public observations | Public read APIs | NASA/ISRIC | None | Public-only data | Public diagnostics tests | PARTIALLY VERIFIED | No coherent public map/report workspace | Permission-safe public experience |
| Offline/PWA | Manifest only | None | None | None | None | None | N/A | Network-abort browser test only | NOT IMPLEMENTED | Installability mistaken for offline capability | Service worker, secure queue, sync/conflicts |

## 5. Security and operations

| Module | Frontend | Backend | Database | APIs | Data sources | Jobs | Security | Tests | Status | Risks | Upgrade |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Tenant RLS | Organization UI | `tenant-db.ts`, policies | Tenant tables | All scoped APIs | PostgreSQL | Workers owner context | Transaction-local GUCs, restricted role | Tenant RLS integration | DEGRADED | Compose wiring and policy coverage incomplete | Repair role URLs/policies; cross-domain tests |
| Webhooks | Webhook panel | Crypto/network/outbox | `WebhookEndpoint/Delivery`, receipts | `/webhooks/*` | Tenant endpoints | Worker/outbox | AES-GCM, HMAC, DNS pinning, SSRF | Signature/SSRF/replica tests | DEGRADED | Concurrent duplicate dispatch; no idempotency header | Atomic claim and stable key |
| SSE notifications | Digest stream/hooks | Redis hub/channel | Watchlist/event/outbox | Digest-stream | Redis pub/sub | Outbox | Signed cookie, owner revalidation/caps | Private stream tests | PARTIALLY VERIFIED | SessionVersion not rechecked; no replay | Central session validation |
| SMTP/email | Account/digest surfaces | `mail.ts`, digest email | Audit/receipts | None | Resend/SMTP | Scheduler/outbox | Sanitized errors, fixed recipients | Mocked mail tests | PARTIALLY VERIFIED | SMTP TLS not required; no inbox acceptance | TLS and real provider evidence |
| Health/readiness/metrics | System Health | Health/ready/metrics/routes | DB/Redis/jobs/source | `/healthz`, `/readyz`, `/metrics`, `/system/*` | Provider probes | Scheduler/worker | Private metrics, redacted readiness | Runtime/deployment tests | PARTIALLY VERIFIED | Public health seeds DB; readiness unthrottled | Operational hardening and runbooks |
| Compose/Caddy/systemd | N/A | Deployment files | N/A | N/A | N/A | N/A | Fixed production edge; private networks | Static config tests | DEGRADED | Enterprise RLS env broken; raster image incomplete; root Caddy SSRF | Deployment repair and boot tests |
| Deploy/backup/restore | N/A | Release/backup scripts | PostgreSQL dumps | N/A | N/A | Manual | Checksums, readiness rollback | Static script tests | DEGRADED | `.env.tenant` deletion risk; no volume/off-host backup; no drill artifact | Protected deploy, full backup and restore proof |
| CI | N/A | GitHub workflows | Test PostgreSQL | N/A | N/A | CI | Read-only token | Source inspection | DEGRADED | No RLS/Python/image/security/restore gates | Complete required gates |
| CSP/headers | All pages | `middleware.ts`, Next config | None | CSP report intake | Browser | None | Strong headers; bounded report intake | `csp.test.ts` | PARTIALLY VERIFIED | Inline scripts remain | Nonce/dynamic rendering migration |

## 6. Historical data evidence boundary

Read-only inspection of legacy `db/custom.db` found 61,376 POWER observations, 87 VIIRS detections, 28 trend analyses, 69 fire coverage days and 44 processing jobs. Source logs recorded POWER 14/14 OK, GIBS 162/182 OK, EONET 9/11 OK and SoilGrids 0/2 OK; no FIRMS logs. All seven local `DataSource.lastCheckedAt` values were 2026-11-14. These are historical artifacts, not current provider acceptance or production PostgreSQL evidence.

## 7. Preservation verdict

The preserve-listed capabilities are present in some form: POWER, GIBS/MODIS/MOD13Q1/SMAP/VIIRS, FIRMS adapter, EONET, SoilGrids, ingestion, statistical methods, Farm Workspace, soil tests, Rotation Planner, Fire Intelligence/watchlists/scheduler, SSE, signed webhooks, SMTP, provenance, health, organizations/RLS, OAuth/API keys, reporting, HDX prices, localization, onchain support, monitoring, durable jobs and backup/restore procedures.

Presence does not equal verified operation. DEGRADED and PARTIALLY VERIFIED items must retain visible limitations until their listed upgrades and acceptance evidence are complete.
