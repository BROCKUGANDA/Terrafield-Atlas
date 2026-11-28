import type { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { hasPermission, type TenantContext } from '@/lib/tenancy';
import {
  assessmentFieldsSchema,
  type AlertDeliveryRecord,
  type AssessmentFields,
  type HazardAssessmentRecord,
  type HazardConfidence,
  type IntelligenceAlertRecord,
} from './contracts';

interface HazardOwner {
  ownerId: string | null;
  organizationId: string | null;
}

interface DeliveryRow {
  id: string;
  alertId: string;
  channel: string;
  status: string;
  providerRef: string | null;
  attemptedAt: Date | null;
  deliveredAt: Date | null;
  error: string | null;
  createdAt: Date;
  updatedAt: Date;
  version: number;
}

interface AlertRow {
  id: string;
  assessmentId: string;
  status: string;
  issuedByUserId: string;
  issuedAt: Date;
  acknowledgedByUserId: string | null;
  acknowledgedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  version: number;
  deliveries?: DeliveryRow[];
}

interface AssessmentRow extends HazardOwner {
  id: string;
  hazardType: string;
  severity: string;
  status: string;
  latitude: number;
  longitude: number;
  observedFrom: Date;
  observedTo: Date;
  methodVersion: string;
  evidenceJson: string;
  limitationsJson: string;
  confidenceJson: string;
  reviewerId: string | null;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  version: number;
  alerts?: AlertRow[];
}

function parseStoredJson<T>(value: string): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    throw new Error('Stored hazard evidence is invalid JSON');
  }
}

export function serializeDelivery(row: DeliveryRow): AlertDeliveryRecord {
  return {
    id: row.id,
    alertId: row.alertId,
    channel: row.channel as AlertDeliveryRecord['channel'],
    status: row.status as AlertDeliveryRecord['status'],
    providerRef: row.providerRef,
    attemptedAt: row.attemptedAt?.toISOString() ?? null,
    deliveredAt: row.deliveredAt?.toISOString() ?? null,
    error: row.error,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    version: row.version,
  };
}

export function serializeAlert(row: AlertRow): IntelligenceAlertRecord {
  return {
    id: row.id,
    assessmentId: row.assessmentId,
    status: row.status as IntelligenceAlertRecord['status'],
    issuedByUserId: row.issuedByUserId,
    issuedAt: row.issuedAt.toISOString(),
    acknowledgedByUserId: row.acknowledgedByUserId,
    acknowledgedAt: row.acknowledgedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    version: row.version,
    deliveries: (row.deliveries ?? []).map(serializeDelivery),
  };
}

export function serializeAssessment(row: AssessmentRow): HazardAssessmentRecord {
  return {
    id: row.id,
    ownerId: row.ownerId,
    organizationId: row.organizationId,
    hazardType: row.hazardType as HazardAssessmentRecord['hazardType'],
    severity: row.severity as HazardAssessmentRecord['severity'],
    status: row.status as HazardAssessmentRecord['status'],
    latitude: row.latitude,
    longitude: row.longitude,
    observedFrom: row.observedFrom.toISOString(),
    observedTo: row.observedTo.toISOString(),
    methodVersion: row.methodVersion,
    evidence: parseStoredJson(row.evidenceJson),
    limitations: parseStoredJson(row.limitationsJson),
    confidence: parseStoredJson<HazardConfidence>(row.confidenceJson),
    reviewerId: row.reviewerId,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    version: row.version,
    ...(row.alerts ? { alerts: row.alerts.map(serializeAlert) } : {}),
  };
}

export function hazardReadScope(context: TenantContext): Prisma.HazardAssessmentWhereInput {
  if (!hasPermission(context, 'hazard.review')) return { status: 'published' };
  if (context.organizationId) {
    return { OR: [{ organizationId: context.organizationId }, { status: 'published' }] };
  }
  return context.userId
    ? { OR: [{ ownerId: context.userId }, { status: 'published' }] }
    : { status: 'published' };
}

export function hazardOwnerScope(context: TenantContext): Prisma.HazardAssessmentWhereInput {
  return context.organizationId
    ? { organizationId: context.organizationId }
    : { ownerId: context.userId };
}

export function canReadHazard(context: TenantContext, row: HazardOwner & { status: string }): boolean {
  if (row.status === 'published') return true;
  if (!hasPermission(context, 'hazard.review')) return false;
  if (context.organizationId) return row.organizationId === context.organizationId;
  return context.userId !== null && row.ownerId === context.userId;
}

export function ownsHazard(context: TenantContext, row: HazardOwner): boolean {
  if (context.organizationId) return row.organizationId === context.organizationId;
  return context.userId !== null && row.ownerId === context.userId;
}

export async function findVisibleAssessment(id: string, context: TenantContext): Promise<AssessmentRow | null> {
  const row = await db.hazardAssessment.findUnique({
    where: { id },
    include: {
      alerts: {
        orderBy: { issuedAt: 'desc' },
        include: { deliveries: { orderBy: { createdAt: 'asc' } } },
      },
    },
  });
  return row && canReadHazard(context, row) ? row : null;
}

export async function findOwnedAssessment(id: string, context: TenantContext): Promise<AssessmentRow | null> {
  const row = await db.hazardAssessment.findUnique({ where: { id } });
  return row && ownsHazard(context, row) ? row : null;
}

export async function findOwnedAlert(id: string, context: TenantContext) {
  const alert = await db.intelligenceAlert.findUnique({
    where: { id },
    include: { deliveries: { orderBy: { createdAt: 'asc' } } },
  });
  if (!alert) return null;
  const assessment = await db.hazardAssessment.findUnique({ where: { id: alert.assessmentId }, select: { ownerId: true, organizationId: true } });
  return assessment && ownsHazard(context, assessment) ? alert : null;
}

/**
 * References are supplied by the caller, never generated. Fire references must
 * resolve to stored detections; community reports must exist and be visible to
 * the tenant. Other source references remain explicitly reviewer-verifiable.
 */
export async function validateEvidenceReferences(
  tx: Prisma.TransactionClient,
  context: TenantContext,
  fields: Pick<AssessmentFields, 'hazardType' | 'latitude' | 'longitude' | 'observedFrom' | 'observedTo' | 'evidence'>,
): Promise<string | null> {
  const from = Date.parse(fields.observedFrom);
  const to = Date.parse(fields.observedTo);
  for (const reference of fields.evidence) {
    const observedAt = Date.parse(reference.observedAt);
    if (observedAt < from || observedAt > to) return 'every evidence observation must fall inside the assessment window';
    if (reference.kind === 'community_report') {
      const report = await tx.communityReport.findUnique({ where: { id: reference.reference } });
      if (!report) return `community report ${reference.reference} was not found or is not accessible in this workspace`;
      if (report.visibility !== 'public' && !ownsHazard(context, report)) return `community report ${reference.reference} was not found or is not accessible in this workspace`;
      if (Math.abs(observedAt - report.observedAt.getTime()) > 60_000) {
        return `community report ${reference.reference} does not match the evidence observation time`;
      }
      continue;
    }
    if (reference.kind !== 'fire_detection') continue;
    if (fields.hazardType !== 'fire') return 'fire detection evidence can only support a fire assessment';
    const detection = await tx.fireObservation.findUnique({ where: { id: reference.reference } });
    if (!detection) return `fire detection ${reference.reference} was not found`;
    if (detection.obsDate.toISOString().slice(0, 10) !== new Date(observedAt).toISOString().slice(0, 10)) {
      return `fire detection ${reference.reference} does not match the evidence observation date`;
    }
    const acquisition = /^(\d{2})(\d{2})$/.exec(detection.acqTime);
    if (!acquisition || Number(acquisition[1]) > 23 || Number(acquisition[2]) > 59) return `fire detection ${reference.reference} has an invalid acquisition time`;
    const detectedAt = Date.UTC(
      detection.obsDate.getUTCFullYear(), detection.obsDate.getUTCMonth(), detection.obsDate.getUTCDate(),
      Number(acquisition[1]), Number(acquisition[2]),
    );
    if (Math.abs(observedAt - detectedAt) > 60_000) return `fire detection ${reference.reference} does not match the evidence observation time`;
    if (Math.abs(detection.latitude - fields.latitude) > 0.1 || Math.abs(detection.longitude - fields.longitude) > 0.1) {
      return `fire detection ${reference.reference} does not match the assessment location`;
    }
  }
  return null;
}

export function assessmentFieldsFromRow(row: AssessmentRow): AssessmentFields {
  return assessmentFieldsSchema.parse({
    hazardType: row.hazardType,
    severity: row.severity,
    latitude: row.latitude,
    longitude: row.longitude,
    observedFrom: row.observedFrom.toISOString(),
    observedTo: row.observedTo.toISOString(),
    methodVersion: row.methodVersion,
    evidence: parseStoredJson(row.evidenceJson),
    limitations: parseStoredJson(row.limitationsJson),
    confidence: parseStoredJson(row.confidenceJson),
  });
}

export function assessmentWriteData(fields: AssessmentFields) {
  return {
    hazardType: fields.hazardType,
    severity: fields.severity,
    latitude: fields.latitude,
    longitude: fields.longitude,
    observedFrom: new Date(fields.observedFrom),
    observedTo: new Date(fields.observedTo),
    methodVersion: fields.methodVersion,
    evidenceJson: JSON.stringify(fields.evidence),
    limitationsJson: JSON.stringify(fields.limitations),
    confidenceJson: JSON.stringify(fields.confidence),
  };
}
