-- Preserve WFP market-record semantics without inferring values for existing rows.
ALTER TABLE "MarketPrice"
  ADD COLUMN "priceType" TEXT NOT NULL DEFAULT 'unknown',
  ADD COLUMN "administrativeArea" TEXT,
  ADD COLUMN "sourceRecordId" TEXT,
  ADD COLUMN "validationStatus" TEXT NOT NULL DEFAULT 'legacy_unverified';

ALTER TABLE "MarketPrice"
  ADD CONSTRAINT "MarketPrice_priceType_check"
    CHECK ("priceType" IN ('retail', 'unknown')),
  ADD CONSTRAINT "MarketPrice_validationStatus_check"
    CHECK ("validationStatus" IN ('legacy_unverified', 'structurally_valid')),
  ADD CONSTRAINT "MarketPrice_administrativeArea_length_check"
    CHECK ("administrativeArea" IS NULL OR length("administrativeArea") <= 120),
  ADD CONSTRAINT "MarketPrice_sourceRecordId_length_check"
    CHECK ("sourceRecordId" IS NULL OR length("sourceRecordId") <= 160);

DROP INDEX "MarketPrice_sourceProvider_marketId_commodityId_priceDate_unit_currency_key";
CREATE UNIQUE INDEX "MarketPrice_sourceProvider_marketId_commodityId_priceDate_unit_currency_priceType_key"
  ON "MarketPrice"("sourceProvider", "marketId", "commodityId", "priceDate", "unit", "currency", "priceType");
CREATE INDEX "MarketPrice_countryCode_commodityId_priceType_validationStatus_priceDate_idx"
  ON "MarketPrice"("countryCode", "commodityId", "priceType", "validationStatus", "priceDate");
