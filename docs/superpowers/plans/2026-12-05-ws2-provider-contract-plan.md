# WS2 Provider Contract — Implementation Plan

**Design:** `docs/superpowers/specs/2026-12-05-ws2-ws12-delivery-design.md`  
**Scope:** first approved vertical slice only: route existing NASA POWER ingestion through the WS2 provider contract without losing lineage metadata; correct catalog provider identity.  
**External acceptance:** no live provider claim; existing NASA POWER transport remains responsible for current credentials, retry, cache and transport behavior.

## Findings

- `src/lib/providers/contract.ts` defines adapter fetch results as normalized `records`, `retrievedAt`, and `source`, but has no typed place for upstream version metadata.
- `src/lib/providers/power-adapter.ts` wraps the legacy POWER transport and normalizes records, but the operational `src/lib/ingest/power.ts` still calls `fetchPowerDaily` directly. The new contract therefore does not yet govern the ingestion write path.
- `src/lib/providers/registry.ts` derives catalog entries from capabilities, but sets catalog `provider` to `caps.attribution`; the actual adapter exposes provider identity separately through `getAttribution().provider`.
- `tests/provider-contract.test.ts` covers capability/normalization/catalog shape; existing ingestion tests cover persistence/idempotency. Add assertions at the actual seams instead of claiming the whole ingestion system is newly verified.

## Tasks

1. Extend `ProviderFetchResult` with optional, string-valued provider metadata while preserving existing public shape for other adapters.
2. Have the POWER adapter return API version/source metadata alongside normalized records and retrieval timestamp.
3. Change `ingestPowerForLocation` to request POWER through `powerAdapter.fetch` while retaining private-provider attribution context, cancellation/deadline signaling, missing-value counts, natural-key upsert semantics, source provider semantics, and dataset-version provenance. Confirm all consumers of raw `fetchPowerDaily` remain unchanged.
4. Correct the catalog provider field to use adapter attribution's provider name; retain citation/license fields separately.
5. Add focused tests: POWER fetch metadata survives adapter normalization; catalog provider is `NASA POWER` rather than the citation; ingestion's normalized record mapping and dataset-version composition remain stable using deterministic transport behavior.
6. Verify provider contract tests, relevant ingestion tests, typecheck and lint. Run Postgres integration only if the configured disposable database is reachable; do not mark unrun suites pass.
7. Update the implementation ledger/audit only with evidence actually produced. Do not update provider-live acceptance without a real provider smoke result.

## Acceptance

- The operational ingestion path uses the provider adapter contract.
- Stored observation values/units, missing counts, namespace, owner/org, natural-key idempotency and dataset version preserve their existing semantics.
- Catalog `provider` is the provider identity and `attribution` remains citation text.
- No network behavior is weakened, and no new integration is represented as live-verified.
