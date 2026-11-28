-- Additive community intelligence, response, food/water, ecosystem, impact,
-- cooperative, knowledge, and offline-sync domains. Every new tenant table has
-- direct owner/organization scope, optimistic versioning, and RLS. Public read
-- is a separate SELECT policy and always requires an explicit publication or
-- visibility marker; a pair of NULL tenant identifiers never grants access.

ALTER TABLE "Farm" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "Farm" ADD CONSTRAINT "Farm_version_check" CHECK ("version" > 0);
CREATE INDEX "Farm_ownerId_createdAt_idx" ON "Farm"("ownerId", "createdAt");

CREATE TABLE "Field" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT,
    "organizationId" TEXT,
    "farmId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "boundaryGeoJson" TEXT NOT NULL,
    "areaHa" DOUBLE PRECISION,
    "cropKey" TEXT,
    "plantedOn" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "Field_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Field_farmId_name_key" ON "Field"("farmId", "name");
CREATE INDEX "Field_organizationId_createdAt_idx" ON "Field"("organizationId", "createdAt");
CREATE INDEX "Field_ownerId_createdAt_idx" ON "Field"("ownerId", "createdAt");
CREATE INDEX "Field_farmId_createdAt_idx" ON "Field"("farmId", "createdAt");
ALTER TABLE "Field" ADD CONSTRAINT "Field_version_check" CHECK ("version" > 0);
ALTER TABLE "Field" ADD CONSTRAINT "Field_areaHa_check" CHECK ("areaHa" IS NULL OR "areaHa" >= 0);
ALTER TABLE "Field" ADD CONSTRAINT "Field_boundaryGeoJson_check" CHECK (jsonb_typeof("boundaryGeoJson"::jsonb) = 'object');

CREATE TABLE "FarmActivity" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT,
    "organizationId" TEXT,
    "farmId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "notes" TEXT NOT NULL,
    "clientMutationId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "FarmActivity_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "FarmActivity_clientMutationId_key" ON "FarmActivity"("clientMutationId");
CREATE INDEX "FarmActivity_organizationId_createdAt_idx" ON "FarmActivity"("organizationId", "createdAt");
CREATE INDEX "FarmActivity_ownerId_createdAt_idx" ON "FarmActivity"("ownerId", "createdAt");
CREATE INDEX "FarmActivity_farmId_occurredAt_idx" ON "FarmActivity"("farmId", "occurredAt");
CREATE INDEX "FarmActivity_createdById_idx" ON "FarmActivity"("createdById");
ALTER TABLE "FarmActivity" ADD CONSTRAINT "FarmActivity_version_check" CHECK ("version" > 0);

CREATE TABLE "CommunityReport" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT,
    "organizationId" TEXT,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "locationPrecision" TEXT NOT NULL DEFAULT 'approximate',
    "observedAt" TIMESTAMP(3) NOT NULL,
    "visibility" TEXT NOT NULL DEFAULT 'private',
    "consentAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "reviewerId" TEXT,
    "verificationRationale" TEXT,
    "duplicateOfId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "CommunityReport_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CommunityReport_organizationId_createdAt_idx" ON "CommunityReport"("organizationId", "createdAt");
CREATE INDEX "CommunityReport_ownerId_createdAt_idx" ON "CommunityReport"("ownerId", "createdAt");
CREATE INDEX "CommunityReport_status_observedAt_idx" ON "CommunityReport"("status", "observedAt");
CREATE INDEX "CommunityReport_visibility_status_observedAt_idx" ON "CommunityReport"("visibility", "status", "observedAt");
CREATE INDEX "CommunityReport_reviewerId_idx" ON "CommunityReport"("reviewerId");
CREATE INDEX "CommunityReport_duplicateOfId_idx" ON "CommunityReport"("duplicateOfId");
ALTER TABLE "CommunityReport" ADD CONSTRAINT "CommunityReport_version_check" CHECK ("version" > 0);
ALTER TABLE "CommunityReport" ADD CONSTRAINT "CommunityReport_latitude_check" CHECK ("latitude" BETWEEN -90 AND 90);
ALTER TABLE "CommunityReport" ADD CONSTRAINT "CommunityReport_longitude_check" CHECK ("longitude" BETWEEN -180 AND 180);
ALTER TABLE "CommunityReport" ADD CONSTRAINT "CommunityReport_locationPrecision_check" CHECK ("locationPrecision" IN ('exact', 'approximate', 'admin_area'));
ALTER TABLE "CommunityReport" ADD CONSTRAINT "CommunityReport_visibility_check" CHECK ("visibility" IN ('public', 'private'));
ALTER TABLE "CommunityReport" ADD CONSTRAINT "CommunityReport_status_check" CHECK ("status" IN ('DRAFT', 'SUBMITTED', 'PROCESSING', 'NEEDS_CLARIFICATION', 'UNDER_REVIEW', 'VERIFIED', 'PARTIALLY_VERIFIED', 'REJECTED', 'DUPLICATE', 'ARCHIVED'));
ALTER TABLE "CommunityReport" ADD CONSTRAINT "CommunityReport_review_check" CHECK (
    "status" NOT IN ('VERIFIED', 'PARTIALLY_VERIFIED', 'REJECTED')
    OR ("reviewerId" IS NOT NULL AND "verificationRationale" IS NOT NULL)
);

CREATE TABLE "CommunityAttachment" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT,
    "organizationId" TEXT,
    "reportId" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "storageRef" TEXT NOT NULL,
    "scanStatus" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "CommunityAttachment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CommunityAttachment_reportId_sha256_key" ON "CommunityAttachment"("reportId", "sha256");
CREATE INDEX "CommunityAttachment_organizationId_createdAt_idx" ON "CommunityAttachment"("organizationId", "createdAt");
CREATE INDEX "CommunityAttachment_ownerId_createdAt_idx" ON "CommunityAttachment"("ownerId", "createdAt");
CREATE INDEX "CommunityAttachment_reportId_createdAt_idx" ON "CommunityAttachment"("reportId", "createdAt");
CREATE INDEX "CommunityAttachment_scanStatus_idx" ON "CommunityAttachment"("scanStatus");
ALTER TABLE "CommunityAttachment" ADD CONSTRAINT "CommunityAttachment_version_check" CHECK ("version" > 0);
ALTER TABLE "CommunityAttachment" ADD CONSTRAINT "CommunityAttachment_bytes_check" CHECK ("bytes" > 0);
ALTER TABLE "CommunityAttachment" ADD CONSTRAINT "CommunityAttachment_sha256_check" CHECK ("sha256" ~ '^[0-9a-fA-F]{64}$');
ALTER TABLE "CommunityAttachment" ADD CONSTRAINT "CommunityAttachment_scanStatus_check" CHECK ("scanStatus" IN ('pending', 'clean', 'rejected'));

CREATE TABLE "Incident" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT,
    "organizationId" TEXT,
    "sourceReportId" TEXT,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'informational',
    "status" TEXT NOT NULL DEFAULT 'open',
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "description" TEXT NOT NULL,
    "assignedOrganizationId" TEXT,
    "assignedToUserId" TEXT,
    "closedAt" TIMESTAMP(3),
    "closureReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "Incident_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Incident_organizationId_createdAt_idx" ON "Incident"("organizationId", "createdAt");
CREATE INDEX "Incident_ownerId_createdAt_idx" ON "Incident"("ownerId", "createdAt");
CREATE INDEX "Incident_status_createdAt_idx" ON "Incident"("status", "createdAt");
CREATE INDEX "Incident_assignedOrganizationId_status_idx" ON "Incident"("assignedOrganizationId", "status");
CREATE INDEX "Incident_assignedToUserId_status_idx" ON "Incident"("assignedToUserId", "status");
CREATE INDEX "Incident_sourceReportId_idx" ON "Incident"("sourceReportId");
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_version_check" CHECK ("version" > 0);
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_latitude_check" CHECK ("latitude" BETWEEN -90 AND 90);
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_longitude_check" CHECK ("longitude" BETWEEN -180 AND 180);
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_severity_check" CHECK ("severity" IN ('informational', 'watch', 'advisory', 'warning', 'critical'));
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_status_check" CHECK ("status" IN ('open', 'assigned', 'monitoring', 'closed'));
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_closure_check" CHECK (
    ("status" = 'closed' AND "closedAt" IS NOT NULL AND "closureReason" IS NOT NULL)
    OR ("status" <> 'closed' AND "closedAt" IS NULL AND "closureReason" IS NULL)
);

CREATE TABLE "FieldAssessment" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT,
    "organizationId" TEXT,
    "incidentId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "assignedToUserId" TEXT,
    "dueAt" TIMESTAMP(3),
    "checklistJson" TEXT NOT NULL,
    "findingsJson" TEXT,
    "reviewedByUserId" TEXT,
    "reviewRationale" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "FieldAssessment_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "FieldAssessment_organizationId_createdAt_idx" ON "FieldAssessment"("organizationId", "createdAt");
CREATE INDEX "FieldAssessment_ownerId_createdAt_idx" ON "FieldAssessment"("ownerId", "createdAt");
CREATE INDEX "FieldAssessment_incidentId_status_idx" ON "FieldAssessment"("incidentId", "status");
CREATE INDEX "FieldAssessment_assignedToUserId_status_dueAt_idx" ON "FieldAssessment"("assignedToUserId", "status", "dueAt");
CREATE INDEX "FieldAssessment_reviewedByUserId_idx" ON "FieldAssessment"("reviewedByUserId");
ALTER TABLE "FieldAssessment" ADD CONSTRAINT "FieldAssessment_version_check" CHECK ("version" > 0);
ALTER TABLE "FieldAssessment" ADD CONSTRAINT "FieldAssessment_status_check" CHECK ("status" IN ('draft', 'assigned', 'submitted', 'approved', 'rejected'));
ALTER TABLE "FieldAssessment" ADD CONSTRAINT "FieldAssessment_review_check" CHECK (
    "status" NOT IN ('approved', 'rejected')
    OR ("reviewedByUserId" IS NOT NULL AND "reviewRationale" IS NOT NULL)
);

CREATE TABLE "Intervention" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT,
    "organizationId" TEXT,
    "incidentId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "authorizedByUserId" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "outcomeJson" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "Intervention_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Intervention_organizationId_createdAt_idx" ON "Intervention"("organizationId", "createdAt");
CREATE INDEX "Intervention_ownerId_createdAt_idx" ON "Intervention"("ownerId", "createdAt");
CREATE INDEX "Intervention_incidentId_status_idx" ON "Intervention"("incidentId", "status");
CREATE INDEX "Intervention_authorizedByUserId_idx" ON "Intervention"("authorizedByUserId");
ALTER TABLE "Intervention" ADD CONSTRAINT "Intervention_version_check" CHECK ("version" > 0);
ALTER TABLE "Intervention" ADD CONSTRAINT "Intervention_status_check" CHECK ("status" IN ('draft', 'review', 'approved', 'active', 'monitoring', 'completed', 'cancelled'));
ALTER TABLE "Intervention" ADD CONSTRAINT "Intervention_authorization_check" CHECK (
    "status" NOT IN ('approved', 'active', 'monitoring', 'completed')
    OR "authorizedByUserId" IS NOT NULL
);
ALTER TABLE "Intervention" ADD CONSTRAINT "Intervention_completion_check" CHECK (
    ("status" = 'completed' AND "completedAt" IS NOT NULL)
    OR ("status" <> 'completed' AND "completedAt" IS NULL)
);
ALTER TABLE "Intervention" ADD CONSTRAINT "Intervention_dates_check" CHECK (
    "startedAt" IS NULL OR "completedAt" IS NULL OR "completedAt" >= "startedAt"
);

CREATE TABLE "HazardAssessment" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT,
    "organizationId" TEXT,
    "hazardType" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'informational',
    "status" TEXT NOT NULL DEFAULT 'draft',
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "observedFrom" TIMESTAMP(3) NOT NULL,
    "observedTo" TIMESTAMP(3) NOT NULL,
    "methodVersion" TEXT NOT NULL,
    "evidenceJson" TEXT NOT NULL,
    "limitationsJson" TEXT NOT NULL,
    "confidenceJson" TEXT NOT NULL,
    "reviewerId" TEXT,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "HazardAssessment_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "HazardAssessment_organizationId_createdAt_idx" ON "HazardAssessment"("organizationId", "createdAt");
CREATE INDEX "HazardAssessment_ownerId_createdAt_idx" ON "HazardAssessment"("ownerId", "createdAt");
CREATE INDEX "HazardAssessment_status_observedFrom_idx" ON "HazardAssessment"("status", "observedFrom");
CREATE INDEX "HazardAssessment_hazardType_severity_observedFrom_idx" ON "HazardAssessment"("hazardType", "severity", "observedFrom");
CREATE INDEX "HazardAssessment_reviewerId_idx" ON "HazardAssessment"("reviewerId");
ALTER TABLE "HazardAssessment" ADD CONSTRAINT "HazardAssessment_version_check" CHECK ("version" > 0);
ALTER TABLE "HazardAssessment" ADD CONSTRAINT "HazardAssessment_latitude_check" CHECK ("latitude" BETWEEN -90 AND 90);
ALTER TABLE "HazardAssessment" ADD CONSTRAINT "HazardAssessment_longitude_check" CHECK ("longitude" BETWEEN -180 AND 180);
ALTER TABLE "HazardAssessment" ADD CONSTRAINT "HazardAssessment_hazardType_check" CHECK ("hazardType" IN ('drought', 'flood', 'fire', 'heat', 'vegetation_stress', 'heavy_rainfall', 'water_stress', 'land_degradation'));
ALTER TABLE "HazardAssessment" ADD CONSTRAINT "HazardAssessment_severity_check" CHECK ("severity" IN ('informational', 'watch', 'advisory', 'warning', 'critical'));
ALTER TABLE "HazardAssessment" ADD CONSTRAINT "HazardAssessment_status_check" CHECK ("status" IN ('draft', 'review', 'published', 'closed'));
ALTER TABLE "HazardAssessment" ADD CONSTRAINT "HazardAssessment_dates_check" CHECK ("observedTo" >= "observedFrom");
ALTER TABLE "HazardAssessment" ADD CONSTRAINT "HazardAssessment_publication_check" CHECK (
    "status" <> 'published' OR ("reviewerId" IS NOT NULL AND "publishedAt" IS NOT NULL)
);

CREATE TABLE "IntelligenceAlert" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT,
    "organizationId" TEXT,
    "assessmentId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'issued',
    "issuedByUserId" TEXT NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL,
    "acknowledgedByUserId" TEXT,
    "acknowledgedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "IntelligenceAlert_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "IntelligenceAlert_assessmentId_key" ON "IntelligenceAlert"("assessmentId");
CREATE INDEX "IntelligenceAlert_organizationId_createdAt_idx" ON "IntelligenceAlert"("organizationId", "createdAt");
CREATE INDEX "IntelligenceAlert_ownerId_createdAt_idx" ON "IntelligenceAlert"("ownerId", "createdAt");
CREATE INDEX "IntelligenceAlert_status_issuedAt_idx" ON "IntelligenceAlert"("status", "issuedAt");
CREATE INDEX "IntelligenceAlert_acknowledgedByUserId_idx" ON "IntelligenceAlert"("acknowledgedByUserId");
ALTER TABLE "IntelligenceAlert" ADD CONSTRAINT "IntelligenceAlert_version_check" CHECK ("version" > 0);
ALTER TABLE "IntelligenceAlert" ADD CONSTRAINT "IntelligenceAlert_status_check" CHECK ("status" IN ('issued', 'delivered', 'acknowledged', 'closed'));
ALTER TABLE "IntelligenceAlert" ADD CONSTRAINT "IntelligenceAlert_acknowledgement_check" CHECK (
    "status" <> 'acknowledged'
    OR ("acknowledgedByUserId" IS NOT NULL AND "acknowledgedAt" IS NOT NULL)
);
ALTER TABLE "IntelligenceAlert" ADD CONSTRAINT "IntelligenceAlert_acknowledgedAt_check" CHECK (
    "acknowledgedAt" IS NULL OR "acknowledgedAt" >= "issuedAt"
);

CREATE TABLE "AlertDelivery" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT,
    "organizationId" TEXT,
    "alertId" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "providerRef" TEXT,
    "attemptedAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "AlertDelivery_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AlertDelivery_alertId_channel_key" ON "AlertDelivery"("alertId", "channel");
CREATE INDEX "AlertDelivery_organizationId_createdAt_idx" ON "AlertDelivery"("organizationId", "createdAt");
CREATE INDEX "AlertDelivery_ownerId_createdAt_idx" ON "AlertDelivery"("ownerId", "createdAt");
CREATE INDEX "AlertDelivery_status_attemptedAt_idx" ON "AlertDelivery"("status", "attemptedAt");
ALTER TABLE "AlertDelivery" ADD CONSTRAINT "AlertDelivery_version_check" CHECK ("version" > 0);
ALTER TABLE "AlertDelivery" ADD CONSTRAINT "AlertDelivery_channel_check" CHECK ("channel" IN ('in_app', 'email', 'webhook', 'sms', 'whatsapp', 'push', 'voice'));
ALTER TABLE "AlertDelivery" ADD CONSTRAINT "AlertDelivery_status_check" CHECK ("status" IN ('pending', 'accepted', 'delivered', 'failed'));
ALTER TABLE "AlertDelivery" ADD CONSTRAINT "AlertDelivery_delivery_check" CHECK ("status" <> 'delivered' OR "deliveredAt" IS NOT NULL);
ALTER TABLE "AlertDelivery" ADD CONSTRAINT "AlertDelivery_failure_check" CHECK ("status" <> 'failed' OR "error" IS NOT NULL);

CREATE TABLE "FoodSecurityAssessment" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT,
    "organizationId" TEXT,
    "region" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "marketSummaryJson" TEXT NOT NULL,
    "environmentalSummaryJson" TEXT NOT NULL,
    "limitationsJson" TEXT NOT NULL,
    "reviewerId" TEXT,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "FoodSecurityAssessment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "FoodSecurityAssessment_organizationId_ownerId_region_periodStart_periodEnd_key" ON "FoodSecurityAssessment"("organizationId", "ownerId", "region", "periodStart", "periodEnd");
CREATE INDEX "FoodSecurityAssessment_organizationId_createdAt_idx" ON "FoodSecurityAssessment"("organizationId", "createdAt");
CREATE INDEX "FoodSecurityAssessment_ownerId_createdAt_idx" ON "FoodSecurityAssessment"("ownerId", "createdAt");
CREATE INDEX "FoodSecurityAssessment_region_periodStart_periodEnd_idx" ON "FoodSecurityAssessment"("region", "periodStart", "periodEnd");
CREATE INDEX "FoodSecurityAssessment_status_publishedAt_idx" ON "FoodSecurityAssessment"("status", "publishedAt");
CREATE INDEX "FoodSecurityAssessment_reviewerId_idx" ON "FoodSecurityAssessment"("reviewerId");
ALTER TABLE "FoodSecurityAssessment" ADD CONSTRAINT "FoodSecurityAssessment_version_check" CHECK ("version" > 0);
ALTER TABLE "FoodSecurityAssessment" ADD CONSTRAINT "FoodSecurityAssessment_status_check" CHECK ("status" IN ('draft', 'reviewed', 'published'));
ALTER TABLE "FoodSecurityAssessment" ADD CONSTRAINT "FoodSecurityAssessment_dates_check" CHECK ("periodEnd" >= "periodStart");
ALTER TABLE "FoodSecurityAssessment" ADD CONSTRAINT "FoodSecurityAssessment_publication_check" CHECK (
    "status" <> 'published' OR ("reviewerId" IS NOT NULL AND "publishedAt" IS NOT NULL)
);

CREATE TABLE "WaterAssessment" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT,
    "organizationId" TEXT,
    "region" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "productIdsJson" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "procedureJson" TEXT NOT NULL,
    "limitationsJson" TEXT NOT NULL,
    "reviewerId" TEXT,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "WaterAssessment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "WaterAssessment_organizationId_ownerId_region_periodStart_periodEnd_key" ON "WaterAssessment"("organizationId", "ownerId", "region", "periodStart", "periodEnd");
CREATE INDEX "WaterAssessment_organizationId_createdAt_idx" ON "WaterAssessment"("organizationId", "createdAt");
CREATE INDEX "WaterAssessment_ownerId_createdAt_idx" ON "WaterAssessment"("ownerId", "createdAt");
CREATE INDEX "WaterAssessment_region_periodStart_periodEnd_idx" ON "WaterAssessment"("region", "periodStart", "periodEnd");
CREATE INDEX "WaterAssessment_status_publishedAt_idx" ON "WaterAssessment"("status", "publishedAt");
CREATE INDEX "WaterAssessment_reviewerId_idx" ON "WaterAssessment"("reviewerId");
ALTER TABLE "WaterAssessment" ADD CONSTRAINT "WaterAssessment_version_check" CHECK ("version" > 0);
ALTER TABLE "WaterAssessment" ADD CONSTRAINT "WaterAssessment_status_check" CHECK ("status" IN ('draft', 'reviewed', 'published'));
ALTER TABLE "WaterAssessment" ADD CONSTRAINT "WaterAssessment_dates_check" CHECK ("periodEnd" >= "periodStart");
ALTER TABLE "WaterAssessment" ADD CONSTRAINT "WaterAssessment_publication_check" CHECK (
    "status" <> 'published' OR ("reviewerId" IS NOT NULL AND "publishedAt" IS NOT NULL)
);

CREATE TABLE "RestorationProject" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT,
    "organizationId" TEXT,
    "name" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "geometryGeoJson" TEXT,
    "status" TEXT NOT NULL DEFAULT 'proposed',
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "outcomeJson" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "RestorationProject_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "RestorationProject_organizationId_ownerId_name_region_key" ON "RestorationProject"("organizationId", "ownerId", "name", "region");
CREATE INDEX "RestorationProject_organizationId_createdAt_idx" ON "RestorationProject"("organizationId", "createdAt");
CREATE INDEX "RestorationProject_ownerId_createdAt_idx" ON "RestorationProject"("ownerId", "createdAt");
CREATE INDEX "RestorationProject_region_status_idx" ON "RestorationProject"("region", "status");
ALTER TABLE "RestorationProject" ADD CONSTRAINT "RestorationProject_version_check" CHECK ("version" > 0);
ALTER TABLE "RestorationProject" ADD CONSTRAINT "RestorationProject_status_check" CHECK ("status" IN ('proposed', 'active', 'monitoring', 'completed'));
ALTER TABLE "RestorationProject" ADD CONSTRAINT "RestorationProject_completion_check" CHECK (
    ("status" = 'completed' AND "completedAt" IS NOT NULL)
    OR ("status" <> 'completed' AND "completedAt" IS NULL)
);
ALTER TABLE "RestorationProject" ADD CONSTRAINT "RestorationProject_dates_check" CHECK (
    "startedAt" IS NULL OR "completedAt" IS NULL OR "completedAt" >= "startedAt"
);
ALTER TABLE "RestorationProject" ADD CONSTRAINT "RestorationProject_geometryGeoJson_check" CHECK (
    "geometryGeoJson" IS NULL OR jsonb_typeof("geometryGeoJson"::jsonb) = 'object'
);

CREATE TABLE "ImpactMetricDefinition" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT,
    "organizationId" TEXT,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "definition" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "securityClass" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "ImpactMetricDefinition_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ImpactMetricDefinition_key_key" ON "ImpactMetricDefinition"("key");
CREATE INDEX "ImpactMetricDefinition_organizationId_createdAt_idx" ON "ImpactMetricDefinition"("organizationId", "createdAt");
CREATE INDEX "ImpactMetricDefinition_ownerId_createdAt_idx" ON "ImpactMetricDefinition"("ownerId", "createdAt");
CREATE INDEX "ImpactMetricDefinition_securityClass_idx" ON "ImpactMetricDefinition"("securityClass");
ALTER TABLE "ImpactMetricDefinition" ADD CONSTRAINT "ImpactMetricDefinition_version_check" CHECK ("version" > 0);

CREATE TABLE "ImpactMetricObservation" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT,
    "organizationId" TEXT,
    "definitionId" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "numerator" DOUBLE PRECISION,
    "denominator" DOUBLE PRECISION,
    "evidenceJson" TEXT NOT NULL,
    "verificationStatus" TEXT NOT NULL DEFAULT 'unverified',
    "measuredAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "ImpactMetricObservation_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ImpactMetricObservation_definitionId_periodStart_periodEnd_measuredAt_key" ON "ImpactMetricObservation"("definitionId", "periodStart", "periodEnd", "measuredAt");
CREATE INDEX "ImpactMetricObservation_organizationId_createdAt_idx" ON "ImpactMetricObservation"("organizationId", "createdAt");
CREATE INDEX "ImpactMetricObservation_ownerId_createdAt_idx" ON "ImpactMetricObservation"("ownerId", "createdAt");
CREATE INDEX "ImpactMetricObservation_definitionId_periodStart_periodEnd_idx" ON "ImpactMetricObservation"("definitionId", "periodStart", "periodEnd");
CREATE INDEX "ImpactMetricObservation_verificationStatus_measuredAt_idx" ON "ImpactMetricObservation"("verificationStatus", "measuredAt");
ALTER TABLE "ImpactMetricObservation" ADD CONSTRAINT "ImpactMetricObservation_version_check" CHECK ("version" > 0);
ALTER TABLE "ImpactMetricObservation" ADD CONSTRAINT "ImpactMetricObservation_dates_check" CHECK ("periodEnd" >= "periodStart");
ALTER TABLE "ImpactMetricObservation" ADD CONSTRAINT "ImpactMetricObservation_verificationStatus_check" CHECK ("verificationStatus" IN ('unverified', 'verified'));
ALTER TABLE "ImpactMetricObservation" ADD CONSTRAINT "ImpactMetricObservation_ratio_check" CHECK (
    ("numerator" IS NULL AND "denominator" IS NULL)
    OR ("numerator" IS NOT NULL AND "denominator" IS NOT NULL AND "denominator" <> 0)
);

CREATE TABLE "Cooperative" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT,
    "organizationId" TEXT,
    "name" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "Cooperative_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Cooperative_organizationId_ownerId_name_region_key" ON "Cooperative"("organizationId", "ownerId", "name", "region");
CREATE INDEX "Cooperative_organizationId_createdAt_idx" ON "Cooperative"("organizationId", "createdAt");
CREATE INDEX "Cooperative_ownerId_createdAt_idx" ON "Cooperative"("ownerId", "createdAt");
CREATE INDEX "Cooperative_region_status_idx" ON "Cooperative"("region", "status");
ALTER TABLE "Cooperative" ADD CONSTRAINT "Cooperative_version_check" CHECK ("version" > 0);
ALTER TABLE "Cooperative" ADD CONSTRAINT "Cooperative_status_check" CHECK ("status" IN ('active', 'suspended'));

CREATE TABLE "CooperativeMembership" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT,
    "organizationId" TEXT,
    "cooperativeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'member',
    "status" TEXT NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "CooperativeMembership_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CooperativeMembership_cooperativeId_userId_key" ON "CooperativeMembership"("cooperativeId", "userId");
CREATE INDEX "CooperativeMembership_organizationId_createdAt_idx" ON "CooperativeMembership"("organizationId", "createdAt");
CREATE INDEX "CooperativeMembership_ownerId_createdAt_idx" ON "CooperativeMembership"("ownerId", "createdAt");
CREATE INDEX "CooperativeMembership_cooperativeId_status_idx" ON "CooperativeMembership"("cooperativeId", "status");
CREATE INDEX "CooperativeMembership_userId_status_idx" ON "CooperativeMembership"("userId", "status");
ALTER TABLE "CooperativeMembership" ADD CONSTRAINT "CooperativeMembership_version_check" CHECK ("version" > 0);
ALTER TABLE "CooperativeMembership" ADD CONSTRAINT "CooperativeMembership_role_check" CHECK ("role" IN ('owner', 'admin', 'member'));
ALTER TABLE "CooperativeMembership" ADD CONSTRAINT "CooperativeMembership_status_check" CHECK ("status" IN ('active', 'suspended'));

CREATE TABLE "KnowledgeArticle" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT,
    "organizationId" TEXT,
    "title" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "geography" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "evidenceJson" TEXT NOT NULL,
    "applicability" TEXT NOT NULL,
    "limitations" TEXT NOT NULL,
    "license" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "reviewerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "KnowledgeArticle_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "KnowledgeArticle_organizationId_ownerId_language_title_key" ON "KnowledgeArticle"("organizationId", "ownerId", "language", "title");
CREATE INDEX "KnowledgeArticle_organizationId_createdAt_idx" ON "KnowledgeArticle"("organizationId", "createdAt");
CREATE INDEX "KnowledgeArticle_ownerId_createdAt_idx" ON "KnowledgeArticle"("ownerId", "createdAt");
CREATE INDEX "KnowledgeArticle_status_topic_geography_idx" ON "KnowledgeArticle"("status", "topic", "geography");
CREATE INDEX "KnowledgeArticle_reviewerId_idx" ON "KnowledgeArticle"("reviewerId");
ALTER TABLE "KnowledgeArticle" ADD CONSTRAINT "KnowledgeArticle_version_check" CHECK ("version" > 0);
ALTER TABLE "KnowledgeArticle" ADD CONSTRAINT "KnowledgeArticle_status_check" CHECK ("status" IN ('draft', 'review', 'published'));
ALTER TABLE "KnowledgeArticle" ADD CONSTRAINT "KnowledgeArticle_publication_check" CHECK (
    "status" <> 'published' OR "reviewerId" IS NOT NULL
);

CREATE TABLE "OfflineMutation" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT,
    "organizationId" TEXT,
    "userId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "clientMutationId" TEXT NOT NULL,
    "baseVersion" INTEGER NOT NULL,
    "operation" TEXT NOT NULL,
    "payloadJson" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "error" TEXT,
    "syncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "OfflineMutation_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "OfflineMutation_clientMutationId_key" ON "OfflineMutation"("clientMutationId");
CREATE INDEX "OfflineMutation_organizationId_createdAt_idx" ON "OfflineMutation"("organizationId", "createdAt");
CREATE INDEX "OfflineMutation_ownerId_createdAt_idx" ON "OfflineMutation"("ownerId", "createdAt");
CREATE INDEX "OfflineMutation_userId_status_createdAt_idx" ON "OfflineMutation"("userId", "status", "createdAt");
CREATE INDEX "OfflineMutation_entityType_entityId_idx" ON "OfflineMutation"("entityType", "entityId");
ALTER TABLE "OfflineMutation" ADD CONSTRAINT "OfflineMutation_version_check" CHECK ("version" > 0);
ALTER TABLE "OfflineMutation" ADD CONSTRAINT "OfflineMutation_baseVersion_check" CHECK ("baseVersion" >= 0);
ALTER TABLE "OfflineMutation" ADD CONSTRAINT "OfflineMutation_operation_check" CHECK ("operation" IN ('create', 'update'));
ALTER TABLE "OfflineMutation" ADD CONSTRAINT "OfflineMutation_status_check" CHECK ("status" IN ('pending', 'synced', 'conflict', 'failed'));
ALTER TABLE "OfflineMutation" ADD CONSTRAINT "OfflineMutation_sync_check" CHECK (
    ("status" = 'synced' AND "syncedAt" IS NOT NULL AND "error" IS NULL)
    OR ("status" <> 'synced' AND "syncedAt" IS NULL)
);
ALTER TABLE "OfflineMutation" ADD CONSTRAINT "OfflineMutation_failure_check" CHECK (
    "status" NOT IN ('conflict', 'failed') OR "error" IS NOT NULL
);

-- AccountUser and Organization references always restrict deletion. Only the
-- three contract-defined ownership parents cascade: Farm -> Field/FarmActivity
-- and CommunityReport -> CommunityAttachment. Assessment, alert, evidence, and
-- audit-like history links restrict deletion.
ALTER TABLE "Field"
    ADD CONSTRAINT "Field_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "Field_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "Field_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "Farm"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FarmActivity"
    ADD CONSTRAINT "FarmActivity_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "FarmActivity_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "FarmActivity_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "Farm"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "FarmActivity_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommunityReport"
    ADD CONSTRAINT "CommunityReport_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "CommunityReport_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "CommunityReport_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "CommunityReport_duplicateOfId_fkey" FOREIGN KEY ("duplicateOfId") REFERENCES "CommunityReport"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommunityAttachment"
    ADD CONSTRAINT "CommunityAttachment_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "CommunityAttachment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "CommunityAttachment_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "CommunityReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Incident"
    ADD CONSTRAINT "Incident_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "Incident_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "Incident_sourceReportId_fkey" FOREIGN KEY ("sourceReportId") REFERENCES "CommunityReport"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "Incident_assignedOrganizationId_fkey" FOREIGN KEY ("assignedOrganizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "Incident_assignedToUserId_fkey" FOREIGN KEY ("assignedToUserId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FieldAssessment"
    ADD CONSTRAINT "FieldAssessment_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "FieldAssessment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "FieldAssessment_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "FieldAssessment_assignedToUserId_fkey" FOREIGN KEY ("assignedToUserId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "FieldAssessment_reviewedByUserId_fkey" FOREIGN KEY ("reviewedByUserId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Intervention"
    ADD CONSTRAINT "Intervention_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "Intervention_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "Intervention_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "Intervention_authorizedByUserId_fkey" FOREIGN KEY ("authorizedByUserId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "HazardAssessment"
    ADD CONSTRAINT "HazardAssessment_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "HazardAssessment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "HazardAssessment_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "IntelligenceAlert"
    ADD CONSTRAINT "IntelligenceAlert_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "IntelligenceAlert_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "IntelligenceAlert_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "HazardAssessment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "IntelligenceAlert_issuedByUserId_fkey" FOREIGN KEY ("issuedByUserId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "IntelligenceAlert_acknowledgedByUserId_fkey" FOREIGN KEY ("acknowledgedByUserId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AlertDelivery"
    ADD CONSTRAINT "AlertDelivery_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "AlertDelivery_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "AlertDelivery_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "IntelligenceAlert"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FoodSecurityAssessment"
    ADD CONSTRAINT "FoodSecurityAssessment_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "FoodSecurityAssessment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "FoodSecurityAssessment_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WaterAssessment"
    ADD CONSTRAINT "WaterAssessment_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "WaterAssessment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "WaterAssessment_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RestorationProject"
    ADD CONSTRAINT "RestorationProject_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "RestorationProject_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ImpactMetricDefinition"
    ADD CONSTRAINT "ImpactMetricDefinition_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "ImpactMetricDefinition_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ImpactMetricObservation"
    ADD CONSTRAINT "ImpactMetricObservation_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "ImpactMetricObservation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "ImpactMetricObservation_definitionId_fkey" FOREIGN KEY ("definitionId") REFERENCES "ImpactMetricDefinition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Cooperative"
    ADD CONSTRAINT "Cooperative_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "Cooperative_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CooperativeMembership"
    ADD CONSTRAINT "CooperativeMembership_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "CooperativeMembership_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "CooperativeMembership_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "CooperativeMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "KnowledgeArticle"
    ADD CONSTRAINT "KnowledgeArticle_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "KnowledgeArticle_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "KnowledgeArticle_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OfflineMutation"
    ADD CONSTRAINT "OfflineMutation_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "OfflineMutation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "OfflineMutation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AccountUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Unlike the legacy helper, this helper never treats (NULL, NULL) as public.
CREATE OR REPLACE FUNCTION app.can_access_tenant_row(p_owner_id text, p_organization_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT (p_owner_id IS NOT NULL OR p_organization_id IS NOT NULL)
      AND app.can_read_row(p_owner_id, p_organization_id)
$$;

-- Child rows must carry exactly their parent's tenant scope. The aggregate type
-- is selected from a fixed whitelist before it is used as a SQL identifier.
CREATE OR REPLACE FUNCTION app.can_access_tenant_parent(
    p_aggregate_type text,
    p_parent_id text,
    p_owner_id text,
    p_organization_id text
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    allowed boolean;
    target_schema text := app.current_schema_name();
    target_table text;
BEGIN
    IF p_parent_id IS NULL OR app.current_user_id() IS NULL THEN
        RETURN false;
    END IF;

    CASE p_aggregate_type
        WHEN 'Farm' THEN target_table := 'Farm';
        WHEN 'CommunityReport' THEN target_table := 'CommunityReport';
        WHEN 'Incident' THEN target_table := 'Incident';
        WHEN 'HazardAssessment' THEN target_table := 'HazardAssessment';
        WHEN 'IntelligenceAlert' THEN target_table := 'IntelligenceAlert';
        WHEN 'ImpactMetricDefinition' THEN target_table := 'ImpactMetricDefinition';
        WHEN 'Cooperative' THEN target_table := 'Cooperative';
        ELSE RETURN false;
    END CASE;

    EXECUTE format(
        'SELECT parent."ownerId" IS NOT DISTINCT FROM $2
            AND parent."organizationId" IS NOT DISTINCT FROM $3
            AND app.can_access_tenant_row(parent."ownerId", parent."organizationId")
           FROM %I."%s" parent WHERE parent.id = $1',
        target_schema, target_table
    ) USING p_parent_id, p_owner_id, p_organization_id INTO allowed;
    RETURN COALESCE(allowed, false);
END;
$$;

-- Mutation effects for the new domains must remain visible through the existing
-- tenant-scoped outbox. Direct records resolve their own tenant columns; child
-- records resolve the same parent contract used by their table RLS policy.
CREATE OR REPLACE FUNCTION app.can_access_outbox_aggregate(p_aggregate_type text, p_aggregate_id text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    target_schema text := app.current_schema_name();
    parent_table text;
    parent_column text;
    allowed boolean;
BEGIN
    IF (p_aggregate_type IS NULL OR p_aggregate_id IS NULL) OR app.current_user_id() IS NULL THEN
        RETURN false;
    END IF;

    CASE p_aggregate_type
        WHEN 'Organization' THEN
            EXECUTE format(
                'SELECT id = app.current_organization_id() OR app.can_access_org(id)
                   FROM %I."Organization" WHERE id = $1', target_schema
            ) USING p_aggregate_id INTO allowed;
        WHEN 'Membership' THEN
            EXECUTE format(
                'SELECT "userId" = app.current_user_id() OR app.can_access_org("organizationId")
                   FROM %I."Membership" WHERE id = $1', target_schema
            ) USING p_aggregate_id INTO allowed;
        WHEN 'Workspace', 'WebhookEndpoint', 'OAuthClient' THEN
            EXECUTE format(
                'SELECT app.can_access_org("organizationId")
                   FROM %I."%s" WHERE id = $1', target_schema, p_aggregate_type
            ) USING p_aggregate_id INTO allowed;
        WHEN 'SoilTest', 'RotationScenario' THEN
            EXECUTE format(
                'SELECT app.can_read_row(f."ownerId", f."organizationId")
                   FROM %I."%s" child JOIN %I."Farm" f ON f.id = child."farmId"
                  WHERE child.id = $1', target_schema, p_aggregate_type, target_schema
            ) USING p_aggregate_id INTO allowed;
        WHEN 'OnchainPayment' THEN
            EXECUTE format(
                'SELECT app.can_read_row(i."ownerId", i."organizationId")
                   FROM %I."OnchainPayment" child
                   JOIN %I."OnchainPaymentIntent" i ON i.id = child."intentId"
                  WHERE child.id = $1', target_schema, target_schema
            ) USING p_aggregate_id INTO allowed;
        WHEN 'FieldAssessment', 'Intervention' THEN
            parent_table := 'Incident';
            parent_column := 'incidentId';
        WHEN 'IntelligenceAlert' THEN
            parent_table := 'HazardAssessment';
            parent_column := 'assessmentId';
        WHEN 'AlertDelivery' THEN
            parent_table := 'IntelligenceAlert';
            parent_column := 'alertId';
        WHEN 'ImpactMetricObservation' THEN
            parent_table := 'ImpactMetricDefinition';
            parent_column := 'definitionId';
        WHEN 'CooperativeMembership' THEN
            parent_table := 'Cooperative';
            parent_column := 'cooperativeId';
        WHEN 'Farm', 'FireWatchlist', 'ProcessingJob', 'Subscription', 'ApiKey',
             'AgentRun', 'Invoice', 'OnchainPaymentIntent', 'ReportRecord', 'RasterAsset' THEN
            EXECUTE format(
                'SELECT app.can_read_row("ownerId", "organizationId")
                   FROM %I."%s" WHERE id = $1', target_schema, p_aggregate_type
            ) USING p_aggregate_id INTO allowed;
        WHEN 'Field', 'FarmActivity', 'CommunityReport', 'CommunityAttachment', 'Incident',
             'HazardAssessment', 'FoodSecurityAssessment', 'WaterAssessment',
             'RestorationProject', 'ImpactMetricDefinition', 'Cooperative',
             'KnowledgeArticle', 'OfflineMutation' THEN
            EXECUTE format(
                'SELECT app.can_access_tenant_row("ownerId", "organizationId")
                   FROM %I."%s" WHERE id = $1', target_schema, p_aggregate_type
            ) USING p_aggregate_id INTO allowed;
        WHEN 'FeatureFlag', 'System' THEN
            EXECUTE format(
                'SELECT "isAdmin" FROM %I."AccountUser" WHERE id = app.current_user_id()', target_schema
            ) INTO allowed;
        WHEN 'Experiment' THEN
            allowed := true;
        ELSE
            allowed := false;
    END CASE;

    IF parent_table IS NOT NULL THEN
        EXECUTE format(
            'SELECT app.can_access_tenant_parent(%L, child.%I, child."ownerId", child."organizationId")
               FROM %I."%s" child WHERE child.id = $1',
            parent_table, parent_column, target_schema, p_aggregate_type
        ) USING p_aggregate_id INTO allowed;
    END IF;
    RETURN COALESCE(allowed, false);
END;
$$;

ALTER TABLE "Field" ENABLE ROW LEVEL SECURITY;
CREATE POLICY terrafield_tenant_access ON "Field" FOR ALL TO terrafield_app
  USING (app.can_access_tenant_parent('Farm', "farmId", "ownerId", "organizationId"))
  WITH CHECK (app.can_access_tenant_parent('Farm', "farmId", "ownerId", "organizationId"));

ALTER TABLE "FarmActivity" ENABLE ROW LEVEL SECURITY;
CREATE POLICY terrafield_tenant_access ON "FarmActivity" FOR ALL TO terrafield_app
  USING (app.can_access_tenant_parent('Farm', "farmId", "ownerId", "organizationId"))
  WITH CHECK (app.can_access_tenant_parent('Farm', "farmId", "ownerId", "organizationId"));

ALTER TABLE "CommunityReport" ENABLE ROW LEVEL SECURITY;
CREATE POLICY terrafield_tenant_access ON "CommunityReport" FOR ALL TO terrafield_app
  USING (app.can_access_tenant_row("ownerId", "organizationId"))
  WITH CHECK (app.can_access_tenant_row("ownerId", "organizationId"));
CREATE POLICY terrafield_public_read ON "CommunityReport" FOR SELECT TO terrafield_app
  USING ("visibility" = 'public' AND "status" IN ('VERIFIED', 'PARTIALLY_VERIFIED'));

ALTER TABLE "CommunityAttachment" ENABLE ROW LEVEL SECURITY;
CREATE POLICY terrafield_tenant_access ON "CommunityAttachment" FOR ALL TO terrafield_app
  USING (app.can_access_tenant_parent('CommunityReport', "reportId", "ownerId", "organizationId"))
  WITH CHECK (app.can_access_tenant_parent('CommunityReport', "reportId", "ownerId", "organizationId"));
CREATE POLICY terrafield_public_read ON "CommunityAttachment" FOR SELECT TO terrafield_app
  USING (EXISTS (
    SELECT 1 FROM "CommunityReport" report
    WHERE report.id = "CommunityAttachment"."reportId"
      AND report."visibility" = 'public'
      AND report."status" IN ('VERIFIED', 'PARTIALLY_VERIFIED')
      AND "CommunityAttachment"."scanStatus" = 'clean'
      AND report."ownerId" IS NOT DISTINCT FROM "CommunityAttachment"."ownerId"
      AND report."organizationId" IS NOT DISTINCT FROM "CommunityAttachment"."organizationId"
  ));

ALTER TABLE "Incident" ENABLE ROW LEVEL SECURITY;
CREATE POLICY terrafield_tenant_access ON "Incident" FOR ALL TO terrafield_app
  USING (app.can_access_tenant_row("ownerId", "organizationId"))
  WITH CHECK (app.can_access_tenant_row("ownerId", "organizationId"));

ALTER TABLE "FieldAssessment" ENABLE ROW LEVEL SECURITY;
CREATE POLICY terrafield_tenant_access ON "FieldAssessment" FOR ALL TO terrafield_app
  USING (app.can_access_tenant_parent('Incident', "incidentId", "ownerId", "organizationId"))
  WITH CHECK (app.can_access_tenant_parent('Incident', "incidentId", "ownerId", "organizationId"));

ALTER TABLE "Intervention" ENABLE ROW LEVEL SECURITY;
CREATE POLICY terrafield_tenant_access ON "Intervention" FOR ALL TO terrafield_app
  USING (app.can_access_tenant_parent('Incident', "incidentId", "ownerId", "organizationId"))
  WITH CHECK (app.can_access_tenant_parent('Incident', "incidentId", "ownerId", "organizationId"));

ALTER TABLE "HazardAssessment" ENABLE ROW LEVEL SECURITY;
CREATE POLICY terrafield_tenant_access ON "HazardAssessment" FOR ALL TO terrafield_app
  USING (app.can_access_tenant_row("ownerId", "organizationId"))
  WITH CHECK (app.can_access_tenant_row("ownerId", "organizationId"));
CREATE POLICY terrafield_public_read ON "HazardAssessment" FOR SELECT TO terrafield_app
  USING ("status" = 'published');

ALTER TABLE "IntelligenceAlert" ENABLE ROW LEVEL SECURITY;
CREATE POLICY terrafield_tenant_access ON "IntelligenceAlert" FOR ALL TO terrafield_app
  USING (app.can_access_tenant_parent('HazardAssessment', "assessmentId", "ownerId", "organizationId"))
  WITH CHECK (app.can_access_tenant_parent('HazardAssessment', "assessmentId", "ownerId", "organizationId"));

ALTER TABLE "AlertDelivery" ENABLE ROW LEVEL SECURITY;
CREATE POLICY terrafield_tenant_access ON "AlertDelivery" FOR ALL TO terrafield_app
  USING (app.can_access_tenant_parent('IntelligenceAlert', "alertId", "ownerId", "organizationId"))
  WITH CHECK (app.can_access_tenant_parent('IntelligenceAlert', "alertId", "ownerId", "organizationId"));

ALTER TABLE "FoodSecurityAssessment" ENABLE ROW LEVEL SECURITY;
CREATE POLICY terrafield_tenant_access ON "FoodSecurityAssessment" FOR ALL TO terrafield_app
  USING (app.can_access_tenant_row("ownerId", "organizationId"))
  WITH CHECK (app.can_access_tenant_row("ownerId", "organizationId"));
CREATE POLICY terrafield_public_read ON "FoodSecurityAssessment" FOR SELECT TO terrafield_app
  USING ("status" = 'published');

ALTER TABLE "WaterAssessment" ENABLE ROW LEVEL SECURITY;
CREATE POLICY terrafield_tenant_access ON "WaterAssessment" FOR ALL TO terrafield_app
  USING (app.can_access_tenant_row("ownerId", "organizationId"))
  WITH CHECK (app.can_access_tenant_row("ownerId", "organizationId"));
CREATE POLICY terrafield_public_read ON "WaterAssessment" FOR SELECT TO terrafield_app
  USING ("status" = 'published');

ALTER TABLE "RestorationProject" ENABLE ROW LEVEL SECURITY;
CREATE POLICY terrafield_tenant_access ON "RestorationProject" FOR ALL TO terrafield_app
  USING (app.can_access_tenant_row("ownerId", "organizationId"))
  WITH CHECK (app.can_access_tenant_row("ownerId", "organizationId"));

ALTER TABLE "ImpactMetricDefinition" ENABLE ROW LEVEL SECURITY;
CREATE POLICY terrafield_tenant_access ON "ImpactMetricDefinition" FOR ALL TO terrafield_app
  USING (app.can_access_tenant_row("ownerId", "organizationId"))
  WITH CHECK (app.can_access_tenant_row("ownerId", "organizationId"));
CREATE POLICY terrafield_public_read ON "ImpactMetricDefinition" FOR SELECT TO terrafield_app
  USING ("securityClass" = 'public');

ALTER TABLE "ImpactMetricObservation" ENABLE ROW LEVEL SECURITY;
CREATE POLICY terrafield_tenant_access ON "ImpactMetricObservation" FOR ALL TO terrafield_app
  USING (app.can_access_tenant_parent('ImpactMetricDefinition', "definitionId", "ownerId", "organizationId"))
  WITH CHECK (app.can_access_tenant_parent('ImpactMetricDefinition', "definitionId", "ownerId", "organizationId"));

ALTER TABLE "Cooperative" ENABLE ROW LEVEL SECURITY;
CREATE POLICY terrafield_tenant_access ON "Cooperative" FOR ALL TO terrafield_app
  USING (app.can_access_tenant_row("ownerId", "organizationId"))
  WITH CHECK (app.can_access_tenant_row("ownerId", "organizationId"));

ALTER TABLE "CooperativeMembership" ENABLE ROW LEVEL SECURITY;
CREATE POLICY terrafield_tenant_access ON "CooperativeMembership" FOR ALL TO terrafield_app
  USING (app.can_access_tenant_parent('Cooperative', "cooperativeId", "ownerId", "organizationId"))
  WITH CHECK (app.can_access_tenant_parent('Cooperative', "cooperativeId", "ownerId", "organizationId"));

ALTER TABLE "KnowledgeArticle" ENABLE ROW LEVEL SECURITY;
CREATE POLICY terrafield_tenant_access ON "KnowledgeArticle" FOR ALL TO terrafield_app
  USING (app.can_access_tenant_row("ownerId", "organizationId"))
  WITH CHECK (app.can_access_tenant_row("ownerId", "organizationId"));
CREATE POLICY terrafield_public_read ON "KnowledgeArticle" FOR SELECT TO terrafield_app
  USING ("status" = 'published');

ALTER TABLE "OfflineMutation" ENABLE ROW LEVEL SECURITY;
CREATE POLICY terrafield_tenant_access ON "OfflineMutation" FOR ALL TO terrafield_app
  USING (app.can_access_tenant_row("ownerId", "organizationId"))
  WITH CHECK (app.can_access_tenant_row("ownerId", "organizationId"));
