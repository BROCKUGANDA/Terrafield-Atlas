import { describe, expect, test } from 'bun:test';
import { closeAssessmentSchema } from '@/lib/hazards/contracts';

describe('hazard assessment closure contract', () => {
  test('requires a non-empty bounded reason and rejects extra fields', () => {
    expect(closeAssessmentSchema.parse({ reason: 'Event concluded and verified in field' })).toEqual({
      reason: 'Event concluded and verified in field',
    });
    expect(() => closeAssessmentSchema.parse({})).toThrow();
    expect(() => closeAssessmentSchema.parse({ reason: '   ' })).toThrow();
    expect(() => closeAssessmentSchema.parse({ reason: 'x'.repeat(1001) })).toThrow();
    expect(() => closeAssessmentSchema.parse({ reason: 'done', status: 'closed' })).toThrow();
  });
});
