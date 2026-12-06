import { z } from 'zod';

export const ASSESSMENT_STATUSES = ['draft', 'reviewed', 'published', 'closed'] as const;
export type AssessmentStatus = (typeof ASSESSMENT_STATUSES)[number];

const boundedText = (max: number) => z.string().trim().min(1).max(max);
const identifier = z.string().trim().min(1).max(160);
const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, 'must be a real calendar date');
const periodShape = z.object({ periodStart: calendarDate, periodEnd: calendarDate });
const validatePeriod = (value: { periodStart?: string; periodEnd?: string }, context: z.RefinementCtx) => {
  if (value.periodStart && value.periodEnd && value.periodStart > value.periodEnd) {
    context.addIssue({ code: 'custom', path: ['periodEnd'], message: 'periodStart must be on or before periodEnd' });
  }
};
const references = (max: number) => z.array(identifier).max(max).transform((values) => [...new Set(values)]);
const expectedVersion = z.number().int().positive();

const foodAssessmentFieldsSchema = periodShape.extend({
  region: boundedText(160),
  environmentalObservationIds: references(200).default([]),
}).strict();

export const foodAssessmentCreateSchema = foodAssessmentFieldsSchema.superRefine(validatePeriod);

export const waterProcedureSchema = z.object({
  method: boundedText(500),
  steps: z.array(boundedText(1000)).min(1).max(30),
  parameters: z.record(z.string(), z.union([z.string().max(500), z.number().finite(), z.boolean()])).default({}),
}).strict();

const waterAssessmentFieldsSchema = periodShape.extend({
  region: boundedText(160),
  productIds: references(50).refine((values) => values.length > 0, 'at least one existing product ID is required'),
  environmentalObservationIds: references(200).default([]),
  procedure: waterProcedureSchema,
  limitations: z.array(boundedText(1000)).min(1).max(30),
}).strict();

export const waterAssessmentCreateSchema = waterAssessmentFieldsSchema.superRefine(validatePeriod);

export const foodAssessmentUpdateSchema = foodAssessmentFieldsSchema.partial().strict().extend({ expectedVersion }).refine(
  (value) => Object.keys(value).length > 1,
  'at least one assessment field is required',
).superRefine(validatePeriod);

export const waterAssessmentUpdateSchema = waterAssessmentFieldsSchema.partial().strict().extend({ expectedVersion }).refine(
  (value) => Object.keys(value).length > 1,
  'at least one assessment field is required',
).superRefine((value, context) => {
  if (value.productIds && value.productIds.length === 0) {
    context.addIssue({ code: 'custom', path: ['productIds'], message: 'at least one existing product ID is required' });
  }
  validatePeriod(value, context);
});

export const reviewAssessmentSchema = z.object({ expectedVersion: expectedVersion }).strict();
export const publishAssessmentSchema = z.object({ expectedVersion: expectedVersion }).strict();
export const closeAssessmentSchema = z.object({ expectedVersion: expectedVersion, reason: boundedText(1000) }).strict();

export interface MarketAggregate {
  key: string;
  countryCode: string;
  marketId: string;
  marketName: string;
  commodityId: string;
  commodityName: string;
  unit: string;
  currency: string;
  observationCount: number;
  minimum: number;
  maximum: number;
  mean: number;
  firstObservedAt: string;
  lastObservedAt: string;
  sourceRecordIds: string[];
}

export interface FoodMarketSummary {
  region: string;
  periodStart: string;
  periodEnd: string;
  rowCount: number;
  truncated: boolean;
  aggregates: MarketAggregate[];
  limitations: string[];
}

export interface FoodEnvironmentalSummary {
  regionLinkage: 'explicit_observation_references';
  rowCount: number;
  observations: Array<{
    id: string;
    variable: string;
    obsDate: string;
    value: number;
    unit: string;
    sourceProvider: string;
    datasetVersion: string;
  }>;
  limitations: string[];
}

export interface FoodAssessmentRecord {
  id: string;
  region: string;
  periodStart: string;
  periodEnd: string;
  status: AssessmentStatus;
  marketSummary: FoodMarketSummary;
  environmentalSummary: FoodEnvironmentalSummary;
  limitations: string[];
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface WaterProductReference {
  id: string;
  provider: string;
  datasetName: string;
  productId: string;
  productVersion: string | null;
  license: string;
  status: string;
}

export interface WaterAssessmentRecord {
  id: string;
  region: string;
  periodStart: string;
  periodEnd: string;
  productIds: string[];
  products: WaterProductReference[];
  observationIds: string[];
  status: AssessmentStatus;
  procedure: z.infer<typeof waterProcedureSchema>;
  limitations: string[];
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface AssessmentListResponse<T> {
  assessments: T[];
  count: number;
  nextCursor: string | null;
}
