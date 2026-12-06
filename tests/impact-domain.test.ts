import { describe, expect, test } from 'bun:test';
import type { TenantContext } from '@/lib/tenancy';
import {
  impactDefinitionReadScope, impactObservationReadScope, summarizeImpactObservations,
} from '@/app/api/v1/impact/service';

const owner: TenantContext = {
  userId: 'user-a', organizationId: null, organizationName: null, role: 'personal',
  permissions: ['impact.read'], isPlatformAdmin: false,
};
const organization: TenantContext = { ...owner, organizationId: 'org-a', role: 'analyst' };
const definition = {
  id: 'definition-1', ownerId: 'user-a', organizationId: null, key: 'trees_surviving', name: 'Trees surviving',
  definition: 'Count of surviving trees in recorded monitoring rounds.', unit: 'trees', source: 'Restoration monitoring records', securityClass: 'internal',
};

function observation(id: string, value: number, numerator: number | null, denominator: number | null, verificationStatus = 'verified') {
  return {
    id, ownerId: 'user-a', organizationId: null, definitionId: definition.id,
    periodStart: new Date('2026-01-01T00:00:00.000Z'), periodEnd: new Date('2026-03-31T23:59:59.999Z'),
    value, numerator, denominator, evidenceJson: JSON.stringify({ recordId: `evidence-${id}` }), verificationStatus,
    measuredAt: new Date('2026-04-01T00:00:00.000Z'),
  };
}

describe('impact calculation traceability', () => {
  test('sums stored values and exposes every input ID, definition, period and source', () => {
    const result = summarizeImpactObservations(definition, [
      observation('obs-1', 80, 80, 100), observation('obs-2', 90, 90, 100, 'unverified'),
    ], { from: '2026-01-01', to: '2026-03-31' }, false);

    expect(result.value).toBe(170);
    expect(result.calculation?.inputObservationIds).toEqual(['obs-1', 'obs-2']);
    expect(result.calculation?.numeratorSum).toBe(170);
    expect(result.calculation?.denominatorSum).toBe(200);
    expect(result.calculation?.ratio).toBe(0.85);
    expect(result.definition).toBe(definition.definition);
    expect(result.source).toBe(definition.source);
    expect(result.period).toEqual({ from: '2026-01-01', to: '2026-03-31' });
    expect(result.verifiedCount).toBe(1);
    expect(result.unverifiedCount).toBe(1);
    expect(result.verifiedValue).toBe(80);
    expect(result.observations[0].evidence).toEqual({ recordId: 'evidence-obs-1' });
  });

  test('missing numerators or denominators suppress the ratio instead of imputing', () => {
    const result = summarizeImpactObservations(definition, [
      observation('obs-1', 80, 80, 100), observation('obs-2', 90, null, null),
    ], { from: '2026-01-01', to: '2026-03-31' }, false);
    expect(result.value).toBe(170);
    expect(result.calculation?.ratio).toBeNull();
    expect(result.missingness.missingNumeratorCount).toBe(1);
    expect(result.missingness.missingDenominatorCount).toBe(1);
    expect(result.missingness.completeness).toBe('unknown');
    expect(result.calculation?.ratioUnavailableReason).toContain('missing a numerator');
  });

  test('empty periods return null values and an explicit empty state', () => {
    const result = summarizeImpactObservations(definition, [], { from: '2026-01-01', to: '2026-03-31' }, false);
    expect(result.state).toBe('empty');
    expect(result.value).toBeNull();
    expect(result.verifiedValue).toBeNull();
    expect(result.calculation).toBeNull();
    expect(result.observationCount).toBe(0);
  });

  test('empty-object evidence counts as missing evidence, not present evidence', () => {
    const withEmptyEvidence = { ...observation('obs-1', 80, 80, 100), evidenceJson: '{}' };
    const withRealEvidence = observation('obs-2', 90, 90, 100);
    const result = summarizeImpactObservations(definition, [withEmptyEvidence, withRealEvidence], { from: '2026-01-01', to: '2026-03-31' }, false);
    expect(result.missingness.missingEvidenceCount).toBe(1);
  });

  test('truncated reads are marked incomplete and never presented as a complete sum', () => {
    const result = summarizeImpactObservations(definition, [observation('obs-1', 80, 80, 100)], { from: '2026-01-01', to: '2026-03-31' }, true);
    expect(result.state).toBe('incomplete');
    expect(result.calculation?.truncated).toBe(true);
  });
});

describe('impact privacy', () => {
  test('private and restricted definitions are not made public by owner-less filtering alone', () => {
    expect(impactDefinitionReadScope(owner)).toEqual({ OR: [{ ownerId: 'user-a' }, { ownerId: null, securityClass: 'public' }] });
    expect(impactDefinitionReadScope(organization)).toEqual({ OR: [{ organizationId: 'org-a' }, { ownerId: null, securityClass: 'public' }] });
    expect(impactDefinitionReadScope({ ...owner, userId: null })).toEqual({ ownerId: null, securityClass: 'public' });
  });

  test('public observations must be verified; private unverified observations stay scoped', () => {
    expect(impactObservationReadScope(owner)).toEqual({ OR: [{ ownerId: 'user-a' }, { ownerId: null, verificationStatus: 'verified' }] });
    expect(impactObservationReadScope({ ...owner, userId: null })).toEqual({ ownerId: null, verificationStatus: 'verified' });
  });
});
