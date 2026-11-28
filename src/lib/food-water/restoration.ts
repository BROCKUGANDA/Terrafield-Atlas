import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import type { TenantContext } from '@/lib/tenancy';

export const RESTORATION_STATUSES = ['proposed', 'active', 'monitoring', 'completed'] as const;
export type RestorationStatus = (typeof RESTORATION_STATUSES)[number];

const boundedText = (max: number) => z.string().trim().min(1).max(max);
const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, 'must be a real calendar date');
const position = z.tuple([z.number().finite().min(-180).max(180), z.number().finite().min(-90).max(90)]);
const linearRing = z.array(position).min(4).refine((ring) => {
  const first = ring[0];
  const last = ring.at(-1)!;
  return first[0] === last[0] && first[1] === last[1];
}, 'linear rings must close');
const polygon = z.object({ type: z.literal('Polygon'), coordinates: z.array(linearRing).min(1) }).strict();
const multiPolygon = z.object({ type: z.literal('MultiPolygon'), coordinates: z.array(z.array(linearRing).min(1)).min(1) }).strict();
export const geometrySchema = z.union([polygon, multiPolygon]);

export const restorationOutcomeSchema = z.object({
  summary: boundedText(2000),
  observedAt: calendarDate,
  metrics: z.array(z.object({
    key: boundedText(120),
    value: z.number().finite(),
    unit: boundedText(80),
  }).strict()).max(100).default([]),
  evidenceIds: z.array(z.string().trim().min(1).max(160)).max(200).default([]),
}).strict();

export const restorationCreateSchema = z.object({
  name: boundedText(200),
  region: boundedText(160),
  description: boundedText(5000),
  geometry: geometrySchema.optional(),
}).strict();

export const restorationUpdateSchema = restorationCreateSchema.partial().strict().extend({
  expectedVersion: z.number().int().positive(),
  outcome: restorationOutcomeSchema.optional(),
}).refine((value) => Object.keys(value).length > 1, 'at least one project field is required');

export const restorationTransitionSchema = z.object({
  expectedVersion: z.number().int().positive(),
  status: z.enum(['active', 'monitoring', 'completed']),
  startedAt: calendarDate.optional(),
  completedAt: calendarDate.optional(),
  outcome: restorationOutcomeSchema.optional(),
}).strict();

export interface RestorationProjectRecord {
  id: string;
  ownerId: string | null;
  organizationId: string | null;
  name: string;
  region: string;
  description: string;
  geometry: z.infer<typeof geometrySchema> | null;
  status: RestorationStatus;
  startedAt: string | null;
  completedAt: string | null;
  outcome: z.infer<typeof restorationOutcomeSchema> | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

interface RestorationRow {
  id: string;
  ownerId: string | null;
  organizationId: string | null;
  name: string;
  region: string;
  description: string;
  geometryGeoJson: string | null;
  status: string;
  startedAt: Date | null;
  completedAt: Date | null;
  outcomeJson: string | null;
  createdAt: Date;
  updatedAt: Date;
  version: number;
}

export function restorationReadScope(context: TenantContext): Prisma.RestorationProjectWhereInput {
  if (context.organizationId) return { organizationId: context.organizationId };
  return context.userId ? { ownerId: context.userId } : { ownerId: '__no_authenticated_owner__' };
}

export function restorationTransitionAllowed(current: RestorationStatus, target: RestorationStatus): boolean {
  return (current === 'proposed' && target === 'active')
    || (current === 'active' && target === 'monitoring')
    || (current === 'monitoring' && target === 'completed');
}

export function isRestorationStatus(value: string): value is RestorationStatus {
  return (RESTORATION_STATUSES as readonly string[]).includes(value);
}

export function serializeRestorationProject(row: RestorationRow): RestorationProjectRecord {
  return {
    id: row.id,
    ownerId: row.ownerId,
    organizationId: row.organizationId,
    name: row.name,
    region: row.region,
    description: row.description,
    geometry: row.geometryGeoJson ? JSON.parse(row.geometryGeoJson) as z.infer<typeof geometrySchema> : null,
    status: isRestorationStatus(row.status) ? row.status : 'proposed',
    startedAt: row.startedAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
    outcome: row.outcomeJson ? JSON.parse(row.outcomeJson) as z.infer<typeof restorationOutcomeSchema> : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    version: row.version,
  };
}
