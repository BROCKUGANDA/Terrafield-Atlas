# WS6 Market Semantics — Implementation Plan

**Design:** `docs/superpowers/specs/2026-12-05-ws2-ws12-delivery-design.md`  
**Scope:** additive WFP/HDX market record semantics and a query path that never aggregates across incomparable price types. No change to live provider acceptance claims.

## Current evidence

- `src/lib/adapters/marketPrices.ts` recognizes `admin1` and `priceType` headers and skips non-retail rows, but `WfpPriceRow` drops the type and area after parsing; it has no source record identifier.
- `src/lib/markets.ts` persists rows without `admin1`/price type and monthly queries group by commodity, market, unit and currency only.
- `MarketPrice` stores `category`, `unit`, `currency`, nominal value/date, market and commodity IDs, but no persisted price type, administrative area, original source row ID or validation state.
- Existing `tests/market-prices.test.ts` covers CSV parsing, row caps, resource choice and monthly median, but not type separation or field persistence.

## Changes

1. Extend the normalized parser row with a `priceType` that is `retail` only when present and recognized; otherwise `unknown`. Keep the current fail/skip policy for explicitly unsupported types. Carry `admin1` into persistence. Extract `sourceRecordId` only from an actual recognized provider column; otherwise store null.
2. Add `MarketPrice.priceType`, `administrativeArea`, `sourceRecordId`, and `validationStatus` in an additive migration. Legacy rows receive explicit `unknown`/`legacy_unverified`, never an inferred retail label. New structurally accepted CSV rows use a precise parser-validation status.
3. Update the natural-key uniqueness/upsert contract so distinct price types are not overwritten; preserve idempotency for replayed copies of the same feed row. Do not fabricate a source row ID from other columns.
4. Extend query/API contracts to accept and return the selected price type and area. Monthly aggregation must use one explicit price type, unit and currency at a time; unknown values remain clearly labeled and cannot silently mix with retail values.
5. Surface price type and administrative area in the markets view and keep no-data, stale and ingestion failure states explicit.
6. Add parser, aggregate isolation, duplicate/idempotency and schema integration assertions. Live HDX acceptance remains separate.

## Acceptance

- Different price types cannot be combined in one series.
- Missing source type remains `unknown`; absent source ID remains null.
- Admin area survives parse → persistence → query response.
- Existing records are preserved and labeled as legacy/unverified by migration.
- Nominal prices retain stated currency/unit; no real-price conversion or forecast is implied.
- Focused tests pass; disposable-Postgres migration test is run in CI. Provider acceptance is not claimed without live smoke evidence.
