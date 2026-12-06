import { z } from 'zod';
import type { Prisma } from '@prisma/client';

export const LOCATION_PRECISIONS = ['exact', 'approximate', 'admin_area'] as const;
export const PUBLIC_REPORT_STATUSES = ['SUBMITTED', 'PROCESSING', 'NEEDS_CLARIFICATION', 'UNDER_REVIEW', 'VERIFIED', 'PARTIALLY_VERIFIED', 'REJECTED'] as const;
export const INCIDENT_SEVERITIES = ['informational', 'watch', 'advisory', 'warning', 'critical'] as const;
export const INCIDENT_STATUSES = ['open', 'assigned', 'monitoring', 'closed'] as const;
export const ASSESSMENT_STATUSES = ['draft', 'assigned', 'submitted', 'approved', 'rejected'] as const;
export const INTERVENTION_STATUSES = ['draft', 'review', 'approved', 'active', 'monitoring', 'completed', 'cancelled'] as const;

export const latitudeSchema = z.number().finite().min(-90).max(90);
export const longitudeSchema = z.number().finite().min(-180).max(180);
export const expectedVersionSchema = z.number().int().positive();
export const rationaleSchema = z.string().trim().min(10, 'Provide a rationale of at least 10 characters').max(2000);
export const jsonObjectSchema = z.record(z.string(), z.unknown()).refine(
  (value) => JSON.stringify(value).length <= 64_000,
  'JSON must be at most 64 KB',
);

export const reportCreateSchema = z.object({
  category: z.string().trim().min(1).max(80),
  description: z.string().trim().min(10).max(5000),
  latitude: latitudeSchema,
  longitude: longitudeSchema,
  locationPrecision: z.enum(LOCATION_PRECISIONS).default('approximate'),
  observedAt: z.coerce.date(),
  visibility: z.enum(['public', 'private']).default('private'),
  publicConsent: z.boolean().default(false),
}).strict().superRefine((body, ctx) => {
  if (body.visibility === 'public' && !body.publicConsent) {
    ctx.addIssue({ code: 'custom', path: ['publicConsent'], message: 'Explicit consent is required before a report can be public' });
  }
  if (body.observedAt.getTime() > Date.now() + 30_000) {
    ctx.addIssue({ code: 'custom', path: ['observedAt'], message: 'observedAt cannot be in the future' });
  }
});

export const attachmentCreateSchema = z.object({
  filename: z.string().trim().min(1).max(255),
  contentType: z.string().trim().min(1).max(120),
  bytes: z.number().int().positive().max(25 * 1024 * 1024),
  sha256: z.string().regex(/^[a-f0-9]{64}$/i),
  storageRef: z.string().trim().min(1).max(500),
}).strict();

export const attachmentScanSchema = z.object({
  expectedVersion: expectedVersionSchema,
  status: z.enum(['clean', 'rejected']),
  scanner: z.string().trim().min(1).max(200),
}).strict();

/** Scan results are terminal: only a pending attachment can be marked clean or rejected, never the reverse. */
export function nextAttachmentScanStatus(current: string, target: string): string | null {
  return current === 'pending' && (target === 'clean' || target === 'rejected') ? target : null;
}

export const reportReviewSchema = z.object({
  expectedVersion: expectedVersionSchema,
  status: z.enum(['PROCESSING', 'NEEDS_CLARIFICATION', 'UNDER_REVIEW', 'VERIFIED', 'PARTIALLY_VERIFIED', 'REJECTED', 'ARCHIVED']),
  rationale: rationaleSchema,
}).strict();
export const consentWithdrawSchema = z.object({ expectedVersion: expectedVersionSchema }).strict();

export const duplicateSchema = z.object({
  expectedVersion: expectedVersionSchema,
  duplicateOfId: z.string().min(1).max(128),
  rationale: rationaleSchema,
}).strict();

export const incidentCreateSchema = z.object({
  sourceReportId: z.string().min(1).max(128).optional(),
  title: z.string().trim().min(1).max(160).optional(),
  category: z.string().trim().min(1).max(80).optional(),
  severity: z.enum(INCIDENT_SEVERITIES),
  description: z.string().trim().min(10).max(5000).optional(),
  latitude: latitudeSchema.optional(),
  longitude: longitudeSchema.optional(),
}).strict().superRefine((body, ctx) => {
  if (!body.sourceReportId && (!body.title || !body.category || !body.description || body.latitude === undefined || body.longitude === undefined)) {
    ctx.addIssue({ code: 'custom', message: 'Analyst-created incidents require title, category, description, latitude and longitude' });
  }
});

export const incidentTransitionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('assign'), expectedVersion: expectedVersionSchema, assignedToUserId: z.string().min(1).max(128).optional(), assignedOrganizationId: z.string().min(1).max(128).optional() }).strict().refine((body) => Boolean(body.assignedToUserId) !== Boolean(body.assignedOrganizationId), 'Choose exactly one assignee'),
  z.object({ action: z.literal('monitor'), expectedVersion: expectedVersionSchema }).strict(),
  z.object({ action: z.literal('close'), expectedVersion: expectedVersionSchema, reason: rationaleSchema }).strict(),
]);

export const checklistItemSchema = z.object({
  key: z.string().trim().min(1).max(80),
  label: z.string().trim().min(1).max(300),
  checked: z.boolean().default(false),
  note: z.string().max(2000).optional(),
}).strict();
export const checklistSchema = z.array(checklistItemSchema).min(1).max(50).refine(
  (items) => new Set(items.map((item) => item.key)).size === items.length,
  'Checklist keys must be unique',
).refine((items) => JSON.stringify(items).length <= 64_000, 'Checklist must be at most 64 KB');

export const assessmentCreateSchema = z.object({
  incidentId: z.string().min(1).max(128),
  title: z.string().trim().min(1).max(160),
  checklistJson: checklistSchema,
  dueAt: z.coerce.date().optional(),
}).strict();

export const assessmentTransitionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('assign'), expectedVersion: expectedVersionSchema, assignedToUserId: z.string().min(1).max(128), dueAt: z.coerce.date().optional() }).strict(),
  z.object({ action: z.literal('submit'), expectedVersion: expectedVersionSchema, findingsJson: jsonObjectSchema.refine((value) => Object.keys(value).length > 0, 'Findings cannot be empty') }).strict(),
  z.object({ action: z.literal('review'), expectedVersion: expectedVersionSchema, decision: z.enum(['approved', 'rejected']), rationale: rationaleSchema }).strict(),
]);

export const interventionCreateSchema = z.object({
  incidentId: z.string().min(1).max(128),
  title: z.string().trim().min(1).max(160),
  category: z.string().trim().min(1).max(80),
}).strict();
export const interventionTransitionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('submit'), expectedVersion: expectedVersionSchema }).strict(),
  z.object({ action: z.literal('authorize'), expectedVersion: expectedVersionSchema, rationale: rationaleSchema }).strict(),
  z.object({ action: z.literal('start'), expectedVersion: expectedVersionSchema }).strict(),
  z.object({ action: z.literal('monitor'), expectedVersion: expectedVersionSchema }).strict(),
  z.object({ action: z.literal('complete'), expectedVersion: expectedVersionSchema, outcomeJson: jsonObjectSchema.refine((value) => Object.keys(value).length > 0, 'Outcome cannot be empty') }).strict(),
  z.object({ action: z.literal('cancel'), expectedVersion: expectedVersionSchema, reason: rationaleSchema }).strict(),
]);

export interface VersionedResource {
  id: string;
  ownerId: string | null;
  organizationId: string | null;
  version: number;
}

export interface TenantScope { userId: string | null; organizationId: string | null }
export interface TenantWhere { organizationId?: string | null; ownerId?: string | null }

export function inTenant<T extends VersionedResource>(context: TenantScope, row: T | null): row is T {
  if (!row || !context.userId) return false;
  if (context.organizationId) return row.organizationId === context.organizationId;
  return row.ownerId === context.userId && row.organizationId === null;
}

export function tenantWhere(context: TenantScope): TenantWhere {
  if (context.organizationId) return { organizationId: context.organizationId };
  if (!context.userId) throw new Error('A verified tenant user is required');
  return { ownerId: context.userId, organizationId: null };
}

export function nextIncidentStatus(current: string, action: 'assign' | 'monitor' | 'close'): string | null {
  if (action === 'assign' && ['open', 'assigned', 'monitoring'].includes(current)) return 'assigned';
  if (action === 'monitor' && ['open', 'assigned'].includes(current)) return 'monitoring';
  if (action === 'close' && ['open', 'assigned', 'monitoring'].includes(current)) return 'closed';
  return null;
}

export function reportScope(context: TenantScope, includePublic: boolean) {
  if (!includePublic) return tenantWhere(context);
  const publicWhere: Prisma.CommunityReportWhereInput = { visibility: 'public', publicConsentWithdrawnAt: null, status: { in: [...PUBLIC_REPORT_STATUSES] } };
  return context.userId ? { OR: [tenantWhere(context), publicWhere] } : publicWhere;
}

export function incidentScope(context: TenantScope): Prisma.IncidentWhereInput {
  return tenantWhere(context);
}

export function versionMatches(row: VersionedResource, expectedVersion: number): boolean {
  return row.version === expectedVersion;
}

export function nextReportStatus(current: string, target: string): string | null {
  const allowed: Record<string, readonly string[]> = {
    DRAFT: [],
    SUBMITTED: ['PROCESSING', 'NEEDS_CLARIFICATION', 'UNDER_REVIEW', 'VERIFIED', 'PARTIALLY_VERIFIED', 'REJECTED', 'DUPLICATE'],
    PROCESSING: ['NEEDS_CLARIFICATION', 'UNDER_REVIEW', 'VERIFIED', 'PARTIALLY_VERIFIED', 'REJECTED', 'DUPLICATE'],
    NEEDS_CLARIFICATION: ['SUBMITTED', 'PROCESSING', 'UNDER_REVIEW', 'VERIFIED', 'PARTIALLY_VERIFIED', 'REJECTED', 'DUPLICATE'],
    UNDER_REVIEW: ['PROCESSING', 'NEEDS_CLARIFICATION', 'VERIFIED', 'PARTIALLY_VERIFIED', 'REJECTED', 'DUPLICATE'],
    VERIFIED: ['ARCHIVED'],
    PARTIALLY_VERIFIED: ['ARCHIVED'],
    REJECTED: ['ARCHIVED'],
    DUPLICATE: ['ARCHIVED'],
    ARCHIVED: [],
  };
  return allowed[current]?.includes(target) ? target : null;
}


export function nextAssessmentStatus(current: string, action: 'assign' | 'submit' | 'review', decision?: 'approved' | 'rejected'): string | null {
  if (action === 'assign' && ['draft', 'assigned', 'rejected'].includes(current)) return 'assigned';
  if (action === 'submit' && current === 'assigned') return 'submitted';
  if (action === 'review' && current === 'submitted') return decision ?? null;
  return null;
}

export function nextInterventionStatus(current: string, action: string): string | null {
  const transitions: Record<string, Record<string, string>> = {
    draft: { submit: 'review', cancel: 'cancelled' },
    review: { authorize: 'approved', cancel: 'cancelled' },
    approved: { start: 'active', cancel: 'cancelled' },
    active: { monitor: 'monitoring', complete: 'completed', cancel: 'cancelled' },
    monitoring: { complete: 'completed', cancel: 'cancelled' },
  };
  return transitions[current]?.[action] ?? null;
}

export function publicReportDto(row: {
  id: string; category: string; description: string; latitude: number; longitude: number;
  locationPrecision: string; observedAt: Date; visibility: string; consentAt: Date | null;
  publicConsentWithdrawnAt?: Date | null; status: string; createdAt: Date;
}) {
  const exposeExact = row.visibility === 'public' && row.consentAt !== null && !row.publicConsentWithdrawnAt && row.locationPrecision === 'exact';
  return {
    id: row.id, category: row.category, description: row.description,
    latitude: exposeExact ? row.latitude : null,
    longitude: exposeExact ? row.longitude : null,
    locationPrecision: row.locationPrecision, observedAt: row.observedAt, status: row.status, createdAt: row.createdAt,
    locationRedacted: !exposeExact,
  };
}

export function isPubliclyVisible(row: { visibility: string; consentAt: Date | null; publicConsentWithdrawnAt?: Date | null; status: string }): boolean {
  return row.visibility === 'public' && row.consentAt !== null && !row.publicConsentWithdrawnAt && (PUBLIC_REPORT_STATUSES as readonly string[]).includes(row.status);
}
