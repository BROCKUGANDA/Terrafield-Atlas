import { describe, expect, test } from 'bun:test';
import type { Prisma } from '@prisma/client';
import type { TenantContext } from '@/lib/tenancy';
import {
  aggregateMarketPrices, assessmentOwnerScope, assessmentReadScope, assessmentTransitionAllowed,
  buildFoodSummary, buildWaterReferences, canCloseAssessment, canPublishAssessment, InvalidEvidenceError, nonPublicObservationIds,
} from '@/lib/food-water/service';
import { restorationTransitionAllowed } from '@/lib/food-water/restoration';
import { closeAssessmentSchema } from '@/lib/food-water/contracts';

const personal: TenantContext = {
  userId: 'user-a', organizationId: null, organizationName: null, role: 'personal',
  permissions: ['food.read', 'food.write'], isPlatformAdmin: false,
};
const organization: TenantContext = {
  userId: 'user-a', organizationId: 'org-a', organizationName: 'A', role: 'analyst',
  permissions: ['food.read', 'food.write'], isPlatformAdmin: false,
};
const otherUser: TenantContext = { ...personal, userId: 'user-b' };
const anonymous: TenantContext = { ...personal, userId: null, permissions: [] };

function price(id: string, unit: string, currency: string, value: number) {
  return {
    id, sourceProvider: 'HDX_WFP', datasetId: 'feed', countryCode: 'UG', marketId: 'market-1', marketName: 'Central',
    commodityId: 'maize', commodityName: 'Maize', unit, currency, price: value, priceDate: new Date('2026-05-15T00:00:00.000Z'),
  };
}

describe('food assessment calculations', () => {
  test('never mixes units or currencies and preserves source-record traceability', () => {
    const result = aggregateMarketPrices([
      price('row-1', 'kg', 'UGX', 1000),
      price('row-2', 'kg', 'UGX', 3000),
      price('row-3', 'kg', 'USD', 2),
      price('row-4', 'sack', 'UGX', 50_000),
    ], { region: 'UG', periodStart: '2026-05-01', periodEnd: '2026-05-31', truncated: false });

    expect(result.aggregates).toHaveLength(3);
    const ugxKg = result.aggregates.find((group) => group.unit === 'kg' && group.currency === 'UGX')!;
    expect(ugxKg.mean).toBe(2000);
    expect(ugxKg.minimum).toBe(1000);
    expect(ugxKg.maximum).toBe(3000);
    expect(ugxKg.sourceRecordIds).toEqual(['row-1', 'row-2']);
    expect(result.aggregates.find((group) => group.currency === 'USD')?.sourceRecordIds).toEqual(['row-3']);
    expect(result.limitations.join(' ')).toContain('no unit or currency conversion');
    expect(result.limitations.join(' ')).toContain('not household');
  });

  test('reads real market rows and rejects missing or foreign environmental evidence', async () => {
    const queries: unknown[] = [];
    const tx = {
      marketPrice: { findMany: async (query: unknown) => { queries.push(query); return [price('row-1', 'kg', 'UGX', 1000)]; } },
      environmentalObservation: { findMany: async (query: unknown) => { queries.push(query); return []; } },
    } as unknown as Prisma.TransactionClient;
    await expect(buildFoodSummary(tx, {
      region: 'UG', periodStart: '2026-05-01', periodEnd: '2026-05-31', environmentalObservationIds: ['foreign-observation'],
    }, personal)).rejects.toBeInstanceOf(InvalidEvidenceError);
    expect(queries).toHaveLength(2);
    expect(JSON.stringify(queries[0])).toContain('2026-05-01');
    expect(JSON.stringify(queries[1])).toContain('ownerId');
  });

  test('empty stored evidence produces an explicit empty summary, not a zero price', async () => {
    const tx = {
      marketPrice: { findMany: async () => [] },
      environmentalObservation: { findMany: async () => [] },
    } as unknown as Prisma.TransactionClient;
    const result = await buildFoodSummary(tx, {
      region: 'UG', periodStart: '2026-05-01', periodEnd: '2026-05-31', environmentalObservationIds: [],
    }, personal);
    expect(result.marketSummary.rowCount).toBe(0);
    expect(result.marketSummary.aggregates).toEqual([]);
    expect(result.environmentalSummary.observations).toEqual([]);
  });

  test('water references reject unknown products and foreign observations instead of inventing links', async () => {
    const tx = {
      dataSource: { findMany: async () => [] },
      environmentalObservation: { findMany: async () => [] },
    } as unknown as Prisma.TransactionClient;
    await expect(buildWaterReferences(tx, {
      productIds: ['unknown-product'], periodStart: '2026-05-01', periodEnd: '2026-05-31', environmentalObservationIds: [],
    }, personal)).rejects.toBeInstanceOf(InvalidEvidenceError);

    const txWithProduct = {
      dataSource: { findMany: async () => [{ id: 'source-1', provider: 'NASA', datasetName: 'POWER', productId: 'POWER', productVersion: 'v1', license: 'CC', status: 'operational' }] },
      environmentalObservation: { findMany: async () => [] },
    } as unknown as Prisma.TransactionClient;
    await expect(buildWaterReferences(txWithProduct, {
      productIds: ['POWER'], periodStart: '2026-05-01', periodEnd: '2026-05-31', environmentalObservationIds: ['foreign-observation'],
    }, personal)).rejects.toBeInstanceOf(InvalidEvidenceError);
  });
});

describe('assessment review gates and privacy', () => {
  test('only draft to reviewed and reviewed to published transitions are legal', () => {
    expect(assessmentTransitionAllowed('draft', 'reviewed')).toBe(true);
    expect(assessmentTransitionAllowed('reviewed', 'published')).toBe(true);
    expect(assessmentTransitionAllowed('draft', 'published')).toBe(false);
    expect(assessmentTransitionAllowed('published', 'reviewed')).toBe(false);
    expect(assessmentTransitionAllowed('reviewed', 'draft')).toBe(false);
    expect(assessmentTransitionAllowed('published', 'closed')).toBe(true);
    expect(assessmentTransitionAllowed('closed', 'published')).toBe(false);
    expect(canCloseAssessment('published')).toBe(true);
    expect(canCloseAssessment('draft')).toBe(false);
    expect(closeAssessmentSchema.parse({ expectedVersion: 3, reason: 'Period concluded' })).toEqual({ expectedVersion: 3, reason: 'Period concluded' });
    expect(() => closeAssessmentSchema.parse({ expectedVersion: 3 })).toThrow();
    expect(() => closeAssessmentSchema.parse({ expectedVersion: 3, reason: '  ' })).toThrow();
  });

  test('unreviewed or reviewer-less assessments cannot become public', () => {
    const publishable = (status: 'draft' | 'reviewed' | 'published', reviewerId: string | null) => canPublishAssessment(status, reviewerId);
    expect(publishable('draft', 'user-a')).toBe(false);
    expect(publishable('reviewed', null)).toBe(false);
    expect(publishable('reviewed', 'user-a')).toBe(true);
  });

  test('read scopes expose only owned or explicitly published rows', () => {
    expect(assessmentReadScope(personal)).toEqual({ OR: [{ ownerId: 'user-a' }, { status: 'published' }] });
    expect(assessmentReadScope(otherUser)).toEqual({ OR: [{ ownerId: 'user-b' }, { status: 'published' }] });
    expect(assessmentReadScope(anonymous)).toEqual({ status: 'published' });
    expect(assessmentReadScope(organization)).toEqual({ OR: [{ organizationId: 'org-a' }, { status: 'published' }] });
    expect(assessmentOwnerScope(otherUser)).toEqual({ ownerId: 'user-b' });
    expect(assessmentOwnerScope(organization)).toEqual({ organizationId: 'org-a' });
  });

  test('publication refuses private or missing environmental evidence', async () => {
    const tx = {
      environmentalObservation: { findMany: async () => [
        { id: 'public', ownerId: null, namespace: 'public' },
        { id: 'private', ownerId: 'user-a', namespace: 'private' },
        { id: 'org-private', ownerId: null, organizationId: 'org-a', namespace: 'private' },
      ] },
    } as unknown as Prisma.TransactionClient;
    await expect(nonPublicObservationIds(tx, ['public', 'private', 'org-private', 'missing'])).resolves.toEqual(['private', 'org-private', 'missing']);
  });

  test('restoration lifecycle is forward-only and completion cannot be skipped', () => {
    expect(restorationTransitionAllowed('proposed', 'active')).toBe(true);
    expect(restorationTransitionAllowed('active', 'monitoring')).toBe(true);
    expect(restorationTransitionAllowed('monitoring', 'completed')).toBe(true);
    expect(restorationTransitionAllowed('proposed', 'completed')).toBe(false);
    expect(restorationTransitionAllowed('completed', 'active')).toBe(false);
  });
});
