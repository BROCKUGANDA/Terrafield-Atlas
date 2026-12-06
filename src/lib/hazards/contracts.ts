import { z } from 'zod';

export const HAZARD_TYPES = [
  'drought',
  'flood',
  'fire',
  'heat',
  'vegetation_stress',
  'heavy_rainfall',
  'water_stress',
  'land_degradation',
] as const;
export const HAZARD_SEVERITIES = ['informational', 'watch', 'advisory', 'warning', 'critical'] as const;
export const ASSESSMENT_STATUSES = ['draft', 'review', 'published', 'closed'] as const;
export const ALERT_STATUSES = ['issued', 'delivered', 'acknowledged', 'closed'] as const;
export const ALERT_CHANNELS = ['in_app', 'email', 'webhook', 'sms', 'whatsapp', 'push', 'voice'] as const;
export const DELIVERY_STATUSES = ['pending', 'accepted', 'delivered', 'failed'] as const;
export const EVIDENCE_KINDS = ['fire_detection', 'field_observation', 'community_report', 'remote_sensing', 'manual_record'] as const;

export type HazardType = (typeof HAZARD_TYPES)[number];
export type HazardSeverity = (typeof HAZARD_SEVERITIES)[number];
export type AssessmentStatus = (typeof ASSESSMENT_STATUSES)[number];
export type AlertStatus = (typeof ALERT_STATUSES)[number];
export type AlertChannel = (typeof ALERT_CHANNELS)[number];
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

const timestamp = z.string().datetime({ offset: true });
const boundedText = (max: number) => z.string().trim().min(1).max(max);

export const evidenceReferenceSchema = z.object({
  kind: z.enum(EVIDENCE_KINDS),
  source: boundedText(160),
  reference: boundedText(500),
  observedAt: timestamp,
  uri: z.string().url().max(2000).optional().refine((value) => {
    if (!value) return true;
    return ['http:', 'https:'].includes(new URL(value).protocol);
  }, 'evidence links must use HTTP or HTTPS'),
  note: z.string().trim().max(1000).optional(),
}).strict();

export const confidenceSchema = z.object({
  level: z.enum(['low', 'moderate', 'high']),
  score: z.number().min(0).max(1),
  rationale: boundedText(1000),
}).strict();

const assessmentFieldsObject = z.object({
  hazardType: z.enum(HAZARD_TYPES),
  severity: z.enum(HAZARD_SEVERITIES),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  observedFrom: timestamp,
  observedTo: timestamp,
  methodVersion: boundedText(80),
  evidence: z.array(evidenceReferenceSchema).min(1).max(20),
  limitations: z.array(boundedText(500)).min(1).max(20),
  confidence: confidenceSchema,
}).strict();

export const assessmentFieldsSchema = assessmentFieldsObject.refine((value) => Date.parse(value.observedFrom) <= Date.parse(value.observedTo), {
  message: 'observedFrom must be on or before observedTo',
  path: ['observedTo'],
});

export const createAssessmentSchema = assessmentFieldsSchema;
export const updateAssessmentSchema = assessmentFieldsObject.partial().strict().refine(
  (value) => Object.keys(value).length > 0,
  { message: 'at least one assessment field is required' },
);

export const reviewAssessmentSchema = z.object({ note: boundedText(1000) }).strict();
export const publishAssessmentSchema = z.object({ note: z.string().trim().max(1000).optional() }).strict();
export const closeAssessmentSchema = z.object({ reason: boundedText(1000) }).strict();
export const issueAlertSchema = z.object({
  assessmentId: z.string().trim().min(1).max(128),
  channels: z.array(z.enum(ALERT_CHANNELS)).min(1).max(ALERT_CHANNELS.length),
}).strict().refine((value) => new Set(value.channels).size === value.channels.length, {
  message: 'delivery channels must be unique',
  path: ['channels'],
});
export const acknowledgeAlertSchema = z.object({ note: z.string().trim().max(1000).optional() }).strict();
export const closeAlertSchema = z.object({ reason: boundedText(1000) }).strict();
export const recordDeliverySchema = z.object({
  deliveryId: z.string().trim().min(1).max(128),
  status: z.enum(['accepted', 'delivered', 'failed']),
  providerRef: boundedText(255),
  providerEventId: boundedText(255),
  occurredAt: timestamp,
  error: z.string().trim().max(1000).optional(),
}).strict().refine((value) => value.status !== 'failed' || Boolean(value.error), {
  message: 'a provider failure reason is required',
  path: ['error'],
}).refine((value) => Date.parse(value.occurredAt) <= Date.now() + 5 * 60_000, {
  message: 'provider event time cannot be in the future',
  path: ['occurredAt'],
});

export type EvidenceReference = z.infer<typeof evidenceReferenceSchema>;
export type HazardConfidence = z.infer<typeof confidenceSchema>;
export type AssessmentFields = z.infer<typeof assessmentFieldsSchema>;

export interface AlertDeliveryRecord {
  id: string;
  alertId: string;
  channel: AlertChannel;
  status: DeliveryStatus;
  providerRef: string | null;
  attemptedAt: string | null;
  deliveredAt: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface IntelligenceAlertRecord {
  id: string;
  assessmentId: string;
  status: AlertStatus;
  issuedByUserId: string;
  issuedAt: string;
  acknowledgedByUserId: string | null;
  acknowledgedAt: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
  deliveries: AlertDeliveryRecord[];
}

export interface HazardAssessmentRecord {
  id: string;
  ownerId: string | null;
  organizationId: string | null;
  hazardType: HazardType;
  severity: HazardSeverity;
  status: AssessmentStatus;
  latitude: number;
  longitude: number;
  observedFrom: string;
  observedTo: string;
  methodVersion: string;
  evidence: EvidenceReference[];
  limitations: string[];
  confidence: HazardConfidence;
  reviewerId: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
  alerts?: IntelligenceAlertRecord[];
}

export interface AssessmentListResponse {
  assessments: HazardAssessmentRecord[];
  count: number;
  nextCursor: string | null;
}

export interface AlertListResponse {
  alerts: IntelligenceAlertRecord[];
  count: number;
  nextCursor: string | null;
}
