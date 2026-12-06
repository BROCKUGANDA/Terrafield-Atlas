import type { Prisma } from '@prisma/client';
import type { TenantContext } from '@/lib/tenancy';
import type { ImpactMetricRecord, ImpactObservationRecord } from '@/lib/food-water/impact';

export type { ImpactMetricRecord, ImpactObservationRecord } from '@/lib/food-water/impact';

export const IMPACT_OBSERVATION_CAP = 500;
export const IMPACT_DEFINITION_CAP = 100;

interface ImpactDefinitionRow {
  id: string;
  ownerId: string | null;
  organizationId: string | null;
  key: string;
  name: string;
  definition: string;
  unit: string;
  source: string;
  securityClass: string;
}

interface ImpactObservationRow {
  id: string;
  ownerId: string | null;
  organizationId: string | null;
  definitionId: string;
  periodStart: Date;
  periodEnd: Date;
  value: number;
  numerator: number | null;
  denominator: number | null;
  evidenceJson: string;
  verificationStatus: string;
  measuredAt: Date;
}

export function impactDefinitionReadScope(context: TenantContext): Prisma.ImpactMetricDefinitionWhereInput {
  const publicRows: Prisma.ImpactMetricDefinitionWhereInput = { ownerId: null, securityClass: 'public' };
  if (context.organizationId) return { OR: [{ organizationId: context.organizationId }, publicRows] };
  return context.userId ? { OR: [{ ownerId: context.userId }, publicRows] } : publicRows;
}

export function impactObservationReadScope(context: TenantContext): Prisma.ImpactMetricObservationWhereInput {
  const publicRows: Prisma.ImpactMetricObservationWhereInput = { ownerId: null, verificationStatus: 'verified' };
  if (context.organizationId) return { OR: [{ organizationId: context.organizationId }, publicRows] };
  return context.userId ? { OR: [{ ownerId: context.userId }, publicRows] } : publicRows;
}

function serializeObservation(row: ImpactObservationRow): ImpactObservationRecord {
  return {
    id: row.id,
    periodStart: row.periodStart.toISOString(),
    periodEnd: row.periodEnd.toISOString(),
    value: row.value,
    numerator: row.numerator,
    denominator: row.denominator,
    evidence: JSON.parse(row.evidenceJson) as unknown,
    verificationStatus: row.verificationStatus === 'verified' ? 'verified' : 'unverified',
    measuredAt: row.measuredAt.toISOString(),
  };
}

function isMissingEvidence(evidence: unknown): boolean {
  if (evidence === null || evidence === undefined) return true;
  if (typeof evidence === 'string') return evidence.trim() === '';
  if (Array.isArray(evidence)) return evidence.length === 0;
  if (typeof evidence === 'object') return Object.keys(evidence).length === 0;
  return false;
}

/** Sums only stored values and exposes every input ID; no imputation or cadence is invented. */
export function summarizeImpactObservations(
  definition: ImpactDefinitionRow,
  rows: ImpactObservationRow[],
  period: { from: string; to: string },
  truncated: boolean,
): ImpactMetricRecord {
  const observations = rows.map(serializeObservation);
  const verifiedCount = observations.filter((row) => row.verificationStatus === 'verified').length;
  const missingNumeratorCount = observations.filter((row) => row.numerator === null).length;
  const missingDenominatorCount = observations.filter((row) => row.denominator === null).length;
  const missingEvidenceCount = observations.filter((row) => isMissingEvidence(row.evidence)).length;
  const completeParts = missingNumeratorCount === 0 && missingDenominatorCount === 0;
  const numeratorSum = completeParts ? observations.reduce((sum, row) => sum + row.numerator!, 0) : null;
  const denominatorSum = completeParts ? observations.reduce((sum, row) => sum + row.denominator!, 0) : null;
  const ratio = completeParts && denominatorSum !== 0 ? numeratorSum! / denominatorSum! : null;
  const ratioUnavailableReason = observations.length === 0
    ? 'No observations overlap the requested period.'
    : !completeParts
      ? 'At least one observation is missing a numerator or denominator.'
      : denominatorSum === 0
        ? 'The summed denominator is zero.'
        : null;
  return {
    id: definition.id,
    key: definition.key,
    name: definition.name,
    definition: definition.definition,
    unit: definition.unit,
    source: definition.source,
    securityClass: definition.securityClass,
    period,
    state: observations.length === 0 ? 'empty' : truncated ? 'incomplete' : 'available',
    observationCount: observations.length,
    verifiedCount,
    unverifiedCount: observations.length - verifiedCount,
    value: observations.length > 0 ? observations.reduce((sum, row) => sum + row.value, 0) : null,
    verifiedValue: verifiedCount > 0 ? observations.filter((row) => row.verificationStatus === 'verified').reduce((sum, row) => sum + row.value, 0) : null,
    calculation: observations.length > 0 ? {
      operation: 'sum_recorded_values',
      formula: 'sum(ImpactMetricObservation.value) for visible observations whose stored period overlaps the requested period',
      unit: definition.unit,
      inputObservationIds: observations.map((row) => row.id),
      truncated,
      numeratorSum,
      denominatorSum,
      ratio,
      ratioUnavailableReason,
    } : null,
    missingness: {
      missingValueCount: observations.filter((row) => !Number.isFinite(row.value)).length,
      missingNumeratorCount,
      missingDenominatorCount,
      missingEvidenceCount,
      expectedObservationCount: null,
      completeness: 'unknown',
      reason: 'The metric definition does not specify an observation cadence, so missing periods cannot be inferred.',
    },
    observations,
  };
}

export function serializeImpactMetric(
  definition: ImpactDefinitionRow,
  rows: ImpactObservationRow[],
  period: { from: string; to: string },
): ImpactMetricRecord {
  return summarizeImpactObservations(definition, rows.slice(0, IMPACT_OBSERVATION_CAP), period, rows.length > IMPACT_OBSERVATION_CAP);
}
