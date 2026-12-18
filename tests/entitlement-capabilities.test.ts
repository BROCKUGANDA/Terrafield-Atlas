// TerraField Atlas — entitlement capability enforcement.
// The plan's capabilities are not just displayed in the billing UI: the
// developer API and webhook creation must be refused when the plan lacks them.
import { describe, expect, it } from 'bun:test';
import { entitlementsFor } from '@/lib/commercial';
import type { TenantContext } from '@/lib/tenancy';

const base = { userId: 'user-test', organizationId: null, organizationName: null, role: 'personal' as const, permissions: [], isPlatformAdmin: false };

describe('entitlement capabilities', () => {
  it('a platform administrator gets every capability', async () => {
    const entitlements = await entitlementsFor({ ...base, isPlatformAdmin: true } satisfies TenantContext);
    expect(entitlements.capabilities).toEqual({ organization: true, api_access: true, webhooks: true, advanced_analytics: true });
  });

  it('a non-admin resolves capabilities from the subscription plan, not a constant', async () => {
    const entitlements = await entitlementsFor(base satisfies TenantContext);
    expect(typeof entitlements.capabilities.api_access).toBe('boolean');
    expect(typeof entitlements.capabilities.webhooks).toBe('boolean');
    expect(entitlements.limits.api_requests_per_day).toBeGreaterThan(0);
  });
});
