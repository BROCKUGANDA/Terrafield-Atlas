# TerraField Atlas — Domain Delivery Report

Date: 2026-11-28  
Scope: implementation after Workstream 0 and critical remediation.

## Implemented capabilities

| Domain | Implementation | Verification |
|---|---|---|
| Community Network | Consented reports, location precision, attachment metadata, human review, duplicate marking and privacy-safe public reads | `tests/community-response.test.ts`, `tests/community-response.integration.ts` |
| Response Coordination | Incident creation from verified evidence or analyst observation, assignment, monitoring, reasoned closure, field assessments and human-authorized interventions | Same suites; end-to-end response workflow passed on disposable PostgreSQL |
| Fields and offline | Polygon/MultiPolygon field validation, farm activities, encrypted offline queue, idempotent replay, version conflicts and Sync Center | `tests/field-geometry-offline.test.ts`, `tests/field-offline.integration.ts` |
| Food Systems | Assessments compiled from stored WFP/HDX market data and real observations with unit/currency separation and review gates | `tests/food-water-domain.test.ts` |
| Water and Ecosystems | Qualified water assessments, restoration registry with forward-only lifecycle and explicit limitations | Same suite |
| Impact Observatory | Database-derived sums/ratios with definitions, periods, evidence, missingness and verification state | `tests/impact-domain.test.ts` |
| Hazards and alerts | Evidence-backed assessment draft/review/publication, alert issue, delivery states and authenticated acknowledgement | `tests/hazards-lifecycle.integration.ts` |
| Shell | Seven new role-aware workspaces, lazy routes, command palette, deep links, en/sw labels and public/private filtering | `tests/domain-navigation.test.ts`, browser suite |

## Edge-case mitigation approach

The 550-case register remains a design register, not a claim of 550 automated tests. Mitigations were implemented once at the boundary where they apply: geometry validation, consent/precision validation, idempotent mutations, version checks, atomic delivery claims, state-transition guards, reviewed publication, quarantined uploads, bounded multipart parsing, provider error preservation, tenant RLS and explicit conflict states. Planned cases remain labeled planned.

## Verification evidence

| Gate | Result |
|---|---|
| Prisma schema validation | Pass |
| Lint | Pass with 3 pre-existing unused-variable warnings |
| TypeScript typecheck | Pass |
| Focused domain/unit suite | 99 pass, 0 fail, 678 assertions |
| Focused post-CSP suite with Redis | 76 pass, 0 fail, 276 assertions |
| Real PostgreSQL RLS suite | 2 pass, 0 fail |
| Tenant proxy RLS suite | 4 pass, 0 fail |
| Community/response integration | 1 pass, 0 fail |
| Offline integration | 1 pass, 0 fail |
| Hazard integration | 1 pass, 0 fail |
| Browser suite | Pass: Edge/Firefox/WebKit, 6 viewports × 22 modules each, 1,656 assertions, 0 failures |
| Complete repository suite | 423 pass, 0 fail, 4,431 assertions across 50 files |
| Production build | Pass, 95 static pages generated |
| Live provider smoke | NASA POWER, GIBS, EONET, SoilGrids and WFP/HDX all HTTP 200 with response-shape validation |
| Scanner smoke | Blocked: no `RASTER_SCANNER_URL`; uploads correctly remain pending |
| Dependency audit | 0 vulnerabilities after `tmp` and `prismjs` overrides |
| Restore drill | Real `pg_dump`/`pg_restore`: 19 migrations and 71 tables matched |
| Automated WCAG 2.1 AA | 0 violations across 8 public surfaces |

## Defects found and fixed during verification

1. Outbox RLS self-referential `STABLE` policy could not see rows during `INSERT ... RETURNING`; fixed with a follow-up migration and aggregate-direct authorization.
2. Missing outbox aggregate cases for all new domains; fixed in the same migration.
3. Personal raster artifact uniqueness failed under SQL `NULL` semantics; added a partial unique index migration.
4. Organization bootstrap compared UTC and session-local times; fixed in a follow-up migration.
5. Trend statistics compressed irregular years and used raw p despite FDR claims; corrected in the earlier remediation wave.
6. Browser WCAG found two tonal uses of one brand color, unfocusable scroll regions, an unlabeled file input, and a CSP that blocked genuine GIBS tile fetches; all fixed and rechecked.
7. High-severity `tmp` and moderate `prismjs` advisories fixed with lockfile overrides.
8. Full suite exposed and fixed a missing `sessionVersion` comparison in `getSessionAccount`; revoked cookies, account deletion and private SSE now fail closed.

## Remaining constraints

- Physical-device certification and screen-reader manual review are not automated.
- Earthdata/AppEEARS quantitative MOD13Q1/SMAP products, direct FIRMS API, SMS/WhatsApp/voice/push providers and onchain deployment require credentials or contracts not available here.
- Real malware scanner acceptance requires a configured `RASTER_SCANNER_URL`; the standard EICAR smoke is provided but not executed against a live scanner.
- Object-storage, Redis, Caddy certificate and Grafana volume recovery are not covered by the PostgreSQL restore drill.
- Snyk CLI is unavailable; `bun audit` is the executed dependency scan.
- The complete master-directive backlog still includes items beyond this delivery; no unverified capability is marked complete.
