export interface ImpactObservationRecord {
  id: string;
  periodStart: string;
  periodEnd: string;
  value: number;
  numerator: number | null;
  denominator: number | null;
  evidence: unknown;
  verificationStatus: 'unverified' | 'verified';
  measuredAt: string;
}

export interface ImpactMetricRecord {
  id: string;
  key: string;
  name: string;
  definition: string;
  unit: string;
  source: string;
  securityClass: string;
  period: { from: string; to: string };
  state: 'empty' | 'available' | 'incomplete';
  observationCount: number;
  verifiedCount: number;
  unverifiedCount: number;
  value: number | null;
  verifiedValue: number | null;
  calculation: {
    operation: 'sum_recorded_values';
    formula: string;
    unit: string;
    inputObservationIds: string[];
    truncated: boolean;
    numeratorSum: number | null;
    denominatorSum: number | null;
    ratio: number | null;
    ratioUnavailableReason: string | null;
  } | null;
  missingness: {
    missingValueCount: number;
    missingNumeratorCount: number;
    missingDenominatorCount: number;
    missingEvidenceCount: number;
    expectedObservationCount: number | null;
    completeness: 'unknown';
    reason: string;
  };
  observations: ImpactObservationRecord[];
}
