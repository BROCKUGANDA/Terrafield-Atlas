import { describe, expect, test } from 'bun:test';
import { buildEvidenceContract, type AnalysisPlan } from '@/lib/intelligence';

const plan: AnalysisPlan = {
  intent: 'climate.trend',
  agent: 'Climate Analyst',
  geographicScope: { farmId: 'farm-1', lat: -0.28, lon: 36.07, label: 'Test farm' },
  datasets: ['NASA POWER daily observations'],
  method: 'Stored-observation seasonal Mann-Kendall',
  tools: ['climate.trend'],
  dateRange: { from: '2023-01-01', to: '2026-01-01' },
  requiresApproval: true,
  limitations: ['POWER is MERRA-2 reanalysis, not farm microclimate.'],
};

describe('evidence-grounded response contract (WS8)', () => {
  test('reports freshness only when a tool result actually carries it', () => {
    const withFreshness = buildEvidenceContract(plan, { 'climate.trend': { jobId: 'job-1', retrievedAt: '2026-12-01T00:00:00.000Z' } }, [{ sourceType: 'tool', sourceId: 'climate.trend' }]);
    expect(withFreshness.freshness).toEqual({ state: 'reported', retrievedAt: '2026-12-01T00:00:00.000Z', checkedAt: null });
    expect(withFreshness.missingInformation).toEqual([]);

    const without = buildEvidenceContract(plan, { 'climate.trend': { jobId: 'job-1' } }, []);
    expect(without.freshness.state).toBe('not_reported');
    expect(without.freshness.retrievedAt).toBeNull();
    expect(without.missingInformation).toContain('Tool results did not report retrieval freshness; treat recency as unknown.');
    expect(without.missingInformation).toContain('No evidence references were recorded for this run.');
  });

  test('never fabricates confidence and surfaces truncation as missing information', () => {
    const contract = buildEvidenceContract(plan, { 'climate.trend': { truncated: true, checkedAt: '2026-12-02T00:00:00.000Z' } }, [{ sourceType: 'tool', sourceId: 'climate.trend' }]);
    expect(contract.confidence.state).toBe('not_computed');
    expect(contract.confidence.note).toContain('do not compute a confidence score');
    expect(contract.missingInformation).toContain('climate.trend: result was truncated; not all records are included.');
    expect(contract.observationPeriod).toEqual({ from: '2023-01-01', to: '2026-01-01' });
    expect(contract.geographicContext.farmId).toBe('farm-1');
    expect(contract.recommendedNextStep).toContain('trend job result');
    expect(contract.limitations).toEqual(plan.limitations);
  });
});
