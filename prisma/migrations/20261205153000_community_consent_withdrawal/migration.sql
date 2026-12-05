-- Preserve a durable withdrawal event while immediately revoking public exposure.
ALTER TABLE "CommunityReport"
  ADD COLUMN "publicConsentWithdrawnAt" TIMESTAMP(3);

CREATE INDEX "CommunityReport_publicConsentWithdrawnAt_idx"
  ON "CommunityReport"("publicConsentWithdrawnAt");
