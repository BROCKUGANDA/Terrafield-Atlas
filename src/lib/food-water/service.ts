import type { Prisma } from '@prisma/client';
import type { TenantContext } from '@/lib/tenancy';
import {
  ASSESSMENT_STATUSES,
  type AssessmentStatus,
  type FoodAssessmentRecord,
  type FoodEnvironmentalSummary,
  type FoodMarketSummary,
  type MarketAggregate,
  type WaterAssessmentRecord,
  type WaterProductReference,
} from './contracts';

export const FOOD_QUERY_ROW_CAP = 10_000;
export const WATER_QUERY_ROW_CAP = 10_000;

interface OwnedAssessment {
  ownerId: string | null;
  organizationId: string | null;
}

interface FoodAssessmentRow extends OwnedAssessment {
  id: string;
  region: string;
  periodStart: Date;
  periodEnd: Date;
  status: string;
  marketSummaryJson: string;
  environmentalSummaryJson: string;
  limitationsJson: string;
  reviewerId: string | null;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  version: number;
}

interface WaterAssessmentRow extends OwnedAssessment {
  id: string;
  region: string;
  periodStart: Date;
  periodEnd: Date;
  productIdsJson: string;
  status: string;
  procedureJson: string;
  limitationsJson: string;
  reviewerId: string | null;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  version: number;
}

interface MarketPriceRow {
  id: string;
  sourceProvider: string;
  datasetId: string;
  countryCode: string;
  marketId: string;
  marketName: string;
  commodityId: string;
  commodityName: string;
  unit: string;
  currency: string;
  price: number;
  priceDate: Date;
}

interface EnvironmentalObservationRow {
  ownerId: string | null;
  namespace: string;
  id: string;
  variable: string;
  obsDate: Date;
  value: number;
  unit: string;
  sourceProvider: string;
  datasetVersion: string;
}

interface DataSourceRow {
  id: string;
  provider: string;
  datasetName: string;
  productId: string | null;
  productVersion: string | null;
  license: string;
  status: string;
}

function parseStoredJson<T>(value: string): T {
  return JSON.parse(value) as T;
}

function iso(value: Date): string {
  return value.toISOString();
}

function periodDates(periodStart: string, periodEnd: string) {
  return {
    start: new Date(`${periodStart}T00:00:00.000Z`),
    end: new Date(`${periodEnd}T23:59:59.999Z`),
  };
}

export interface FoodSummary {
  marketSummary: FoodMarketSummary;
  environmentalSummary: FoodEnvironmentalSummary;
  limitations: string[];
}

export interface WaterReferences {
  products: WaterProductReference[];
}

export interface StoredWaterAssessment {
  procedure: WaterAssessmentRecord['procedure'];
  environmentalObservationIds: string[];
  products: WaterProductReference[];
}

export interface AssessmentScope {
  OR?: Array<{ ownerId?: string | null; organizationId?: string | null; status?: string }>;
  ownerId?: string | null;
  status?: string;
  organizationId?: string | null;
}

export function assessmentReadScope(context: TenantContext): AssessmentScope {
  const publicRows: AssessmentScope = { status: 'published' };
  if (context.organizationId) {
    return { OR: [{ organizationId: context.organizationId }, publicRows] };
  }
  return context.userId
    ? { OR: [{ ownerId: context.userId }, publicRows] }
    : publicRows;
}

export function assessmentOwnerScope(context: TenantContext): AssessmentScope {
  if (context.organizationId) return { organizationId: context.organizationId };
  return context.userId ? { ownerId: context.userId } : { ownerId: '__no_authenticated_owner__' };
}

export function environmentalReadScope(context: TenantContext): Prisma.EnvironmentalObservationWhereInput {
  const publicRows: Prisma.EnvironmentalObservationWhereInput = { ownerId: null, namespace: 'public' };
  if (context.organizationId) {
    return { OR: [{ organizationId: context.organizationId }, publicRows] };
  }
  return context.userId
    ? { OR: [{ ownerId: context.userId }, publicRows] }
    : publicRows;
}

export function assessmentTransitionAllowed(current: AssessmentStatus, target: AssessmentStatus): boolean {
  return (current === 'draft' && target === 'reviewed') || (current === 'reviewed' && target === 'published') || (current === 'published' && target === 'closed');
}

export function isAssessmentStatus(value: string): value is AssessmentStatus {
  return (ASSESSMENT_STATUSES as readonly string[]).includes(value);
}

/** Prices are never converted or pooled across commodities, markets, units or currencies. */
export function aggregateMarketPrices(
  rows: MarketPriceRow[],
  input: { region: string; periodStart: string; periodEnd: string; truncated: boolean },
): FoodMarketSummary {
  const groups = new Map<string, MarketAggregate & { priceTotal: number }>();
  for (const row of rows) {
    const key = JSON.stringify([
      row.countryCode, row.marketId, row.commodityId, row.unit, row.currency,
    ]);
    const observedAt = iso(row.priceDate);
    const existing = groups.get(key);
    if (existing) {
      existing.observationCount += 1;
      existing.minimum = Math.min(existing.minimum, row.price);
      existing.maximum = Math.max(existing.maximum, row.price);
      existing.priceTotal += row.price;
      existing.firstObservedAt = observedAt < existing.firstObservedAt ? observedAt : existing.firstObservedAt;
      existing.lastObservedAt = observedAt > existing.lastObservedAt ? observedAt : existing.lastObservedAt;
      existing.sourceRecordIds.push(row.id);
      continue;
    }
    groups.set(key, {
      key,
      countryCode: row.countryCode,
      marketId: row.marketId,
      marketName: row.marketName,
      commodityId: row.commodityId,
      commodityName: row.commodityName,
      unit: row.unit,
      currency: row.currency,
      observationCount: 1,
      minimum: row.price,
      maximum: row.price,
      mean: row.price,
      priceTotal: row.price,
      firstObservedAt: observedAt,
      lastObservedAt: observedAt,
      sourceRecordIds: [row.id],
    });
  }
  const aggregates = [...groups.values()]
    .map(({ priceTotal, ...group }) => ({ ...group, mean: priceTotal / group.observationCount }))
    .sort((a, b) => a.marketName.localeCompare(b.marketName)
      || a.commodityName.localeCompare(b.commodityName)
      || a.unit.localeCompare(b.unit)
      || a.currency.localeCompare(b.currency));
  return {
    region: input.region,
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
    rowCount: rows.length,
    truncated: input.truncated,
    aggregates,
    limitations: [
      'Market rows are aggregated only within the same market, commodity, unit and currency; no unit or currency conversion is performed.',
      'Prices are market observations, not household income, consumption, access or food-insecurity measurements.',
      input.truncated ? `The source read was capped at ${FOOD_QUERY_ROW_CAP} rows; the summary is incomplete.` : 'The summary covers every stored row returned for the exact region and period.',
    ],
  };
}

export function summarizeEnvironmentalObservations(
  rows: EnvironmentalObservationRow[],
  observationIds: string[],
): FoodEnvironmentalSummary {
  return {
    regionLinkage: 'explicit_observation_references',
    rowCount: rows.length,
    observations: rows.map((row) => ({
      id: row.id,
      variable: row.variable,
      obsDate: iso(row.obsDate),
      value: row.value,
      unit: row.unit,
      sourceProvider: row.sourceProvider,
      datasetVersion: row.datasetVersion,
    })),
    limitations: [
      'Only public environmental observations are included by explicit stored-record ID; coordinates are never used to infer a region.',
      'Environmental conditions do not establish household food insecurity, famine or individual nutritional outcomes.',
      observationIds.length === 0 ? 'No environmental observation evidence was selected.' : 'Observation selection is documentary and does not establish causation.',
    ],
  };
}

export class InvalidEvidenceError extends Error {}

export async function buildFoodSummary(
  tx: Prisma.TransactionClient,
  input: { region: string; periodStart: string; periodEnd: string; environmentalObservationIds: string[] },
  context: TenantContext,
): Promise<FoodSummary> {
  const { start, end } = periodDates(input.periodStart, input.periodEnd);
  const [marketRows, observationRows] = await Promise.all([
    tx.marketPrice.findMany({
      where: {
        OR: [{ countryCode: input.region.toUpperCase() }, { marketName: input.region }],
        priceDate: { gte: start, lte: end },
      },
      orderBy: [{ priceDate: 'asc' }, { id: 'asc' }],
      take: FOOD_QUERY_ROW_CAP + 1,
    }),
    input.environmentalObservationIds.length > 0 ? tx.environmentalObservation.findMany({
      where: {
        AND: [
          environmentalReadScope(context),
          { id: { in: input.environmentalObservationIds } },
          { obsDate: { gte: start, lte: end } },
        ],
      },
      orderBy: [{ obsDate: 'asc' }, { id: 'asc' }],
      take: WATER_QUERY_ROW_CAP + 1,
    }) : Promise.resolve([]),
  ]);
  const privateObservationIds = observationRows.filter((row) => row.ownerId !== null || row.namespace !== 'public').map((row) => row.id);
  if (privateObservationIds.length > 0) {
    throw new InvalidEvidenceError('Only public environmental observations may be used in publishable assessments');
  }
  const foundObservationIds = new Set(observationRows.map((row) => row.id));
  const missingObservationIds = input.environmentalObservationIds.filter((id) => !foundObservationIds.has(id));
  if (missingObservationIds.length > 0) {
    throw new InvalidEvidenceError(`Environmental observations are missing, outside the period or not visible: ${missingObservationIds.join(', ')}`);
  }
  if (observationRows.length > WATER_QUERY_ROW_CAP) {
    throw new InvalidEvidenceError(`At most ${WATER_QUERY_ROW_CAP} environmental observations may be referenced`);
  }
  const marketSummary = aggregateMarketPrices(marketRows.slice(0, FOOD_QUERY_ROW_CAP), {
    region: input.region,
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
    truncated: marketRows.length > FOOD_QUERY_ROW_CAP,
  });
  const environmentalSummary = summarizeEnvironmentalObservations(observationRows, input.environmentalObservationIds);
  return {
    marketSummary,
    environmentalSummary,
    limitations: [
      ...marketSummary.limitations,
      ...environmentalSummary.limitations,
      'This assessment does not infer household food insecurity, famine, vulnerability or aid eligibility. Publication requires recorded human review.',
    ],
  };
}

export async function buildWaterReferences(
  tx: Prisma.TransactionClient,
  input: { productIds: string[]; periodStart: string; periodEnd: string; environmentalObservationIds: string[] },
  context: TenantContext,
): Promise<WaterReferences> {
  const { start, end } = periodDates(input.periodStart, input.periodEnd);
  const [sources, observations] = await Promise.all([
    tx.dataSource.findMany({ where: { productId: { in: input.productIds } }, orderBy: [{ id: 'asc' }] }),
    input.environmentalObservationIds.length > 0 ? tx.environmentalObservation.findMany({
      where: {
        AND: [
          environmentalReadScope(context),
          { id: { in: input.environmentalObservationIds } },
          { obsDate: { gte: start, lte: end } },
        ],
      },
      orderBy: [{ obsDate: 'asc' }, { id: 'asc' }],
      take: WATER_QUERY_ROW_CAP + 1,
    }) : Promise.resolve([]),
  ]);
  const productsByKey = new Map<string, DataSourceRow[]>();
  for (const source of sources) {
    if (source.productId === null) continue;
    const matches = productsByKey.get(source.productId) ?? [];
    matches.push(source);
    productsByKey.set(source.productId, matches);
  }
  const missingProducts = input.productIds.filter((productId) => !productsByKey.has(productId));
  if (missingProducts.length > 0) {
    throw new InvalidEvidenceError(`Product IDs are not present in the data-source registry: ${missingProducts.join(', ')}`);
  }
  const privateObservationIds = observations.filter((row) => row.ownerId !== null || row.namespace !== 'public').map((row) => row.id);
  if (privateObservationIds.length > 0) {
    throw new InvalidEvidenceError('Only public environmental observations may be used in publishable assessments');
  }
  const foundObservationIds = new Set(observations.map((row) => row.id));
  const missingObservationIds = input.environmentalObservationIds.filter((id) => !foundObservationIds.has(id));
  if (missingObservationIds.length > 0) {
    throw new InvalidEvidenceError(`Environmental observations are missing, outside the period or not visible: ${missingObservationIds.join(', ')}`);
  }
  if (observations.length > WATER_QUERY_ROW_CAP) {
    throw new InvalidEvidenceError(`At most ${WATER_QUERY_ROW_CAP} environmental observations may be referenced`);
  }
  const products = input.productIds.flatMap((productId) => productsByKey.get(productId)!.map((source) => ({
    id: source.id,
    provider: source.provider,
    datasetName: source.datasetName,
    productId,
    productVersion: source.productVersion,
    license: source.license,
    status: source.status,
  })));
  return { products };
}

export async function nonPublicObservationIds(tx: Prisma.TransactionClient, observationIds: string[]): Promise<string[]> {
  if (observationIds.length === 0) return [];
  const rows = await tx.environmentalObservation.findMany({
    where: { id: { in: observationIds } },
    select: { id: true, ownerId: true, namespace: true },
  });
  const byId = new Map(rows.map((row) => [row.id, row]));
  return observationIds.filter((id) => {
    const row = byId.get(id);
    return !row || row.ownerId !== null || row.namespace !== 'public';
  });
}

export function foodEvidenceObservationIds(environmentalSummaryJson: string): string[] {
  const summary = parseStoredJson<FoodEnvironmentalSummary>(environmentalSummaryJson);
  return summary.observations.map((row) => row.id);
}

export function parseStoredWaterAssessment(procedureJson: string): StoredWaterAssessment {
  return parseStoredJson<StoredWaterAssessment>(procedureJson);
}

export function serializeFoodAssessment(row: FoodAssessmentRow): FoodAssessmentRecord {
  return {
    id: row.id,
    region: row.region,
    periodStart: iso(row.periodStart),
    periodEnd: iso(row.periodEnd),
    status: isAssessmentStatus(row.status) ? row.status : 'draft',
    marketSummary: parseStoredJson<FoodMarketSummary>(row.marketSummaryJson),
    environmentalSummary: parseStoredJson<FoodEnvironmentalSummary>(row.environmentalSummaryJson),
    limitations: parseStoredJson<string[]>(row.limitationsJson),
    publishedAt: row.publishedAt ? iso(row.publishedAt) : null,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
    version: row.version,
  };
}

export function serializeWaterAssessment(row: WaterAssessmentRow): WaterAssessmentRecord {
  const stored = parseStoredWaterAssessment(row.procedureJson);
  return {
    id: row.id,
    region: row.region,
    periodStart: iso(row.periodStart),
    periodEnd: iso(row.periodEnd),
    productIds: parseStoredJson<string[]>(row.productIdsJson),
    products: stored.products,
    observationIds: stored.environmentalObservationIds,
    status: isAssessmentStatus(row.status) ? row.status : 'draft',
    procedure: stored.procedure,
    limitations: parseStoredJson<string[]>(row.limitationsJson),
    publishedAt: row.publishedAt ? iso(row.publishedAt) : null,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
    version: row.version,
  };
}

export function canPublishAssessment(status: AssessmentStatus, reviewerId: string | null): boolean {
  return status === 'reviewed' && reviewerId !== null;
}

export function canCloseAssessment(status: AssessmentStatus): boolean {
  return assessmentTransitionAllowed(status, 'closed');
}
