import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BillingView } from '@/components/views/billing';
import type { AccountCapabilities } from '@/lib/api-client';

const baseCapabilities: AccountCapabilities = {
  authenticated: true,
  isAdmin: false,
  permissions: [],
  canRunAnalysis: false,
  canWriteFarms: false,
  canPersistReports: false,
  canManageOrganizations: false,
  canManageBilling: false,
  canAssignPlans: false,
  canIssueInvoices: false,
  canSettleInvoices: false,
  canVoidInvoices: false,
  canManageApiKeys: false,
  canManageWebhooks: false,
  canInvalidateCache: false,
};

const billingData = {
  plans: [
    {
      id: 'plan-free', code: 'free', name: 'Free', description: 'Public exploration',
      monthlyPriceMinor: 0, currency: 'USD', active: true, sortOrder: 1,
      entitlements: { limits: { farms: 1, processing_jobs_per_month: 1, reports_per_month: 1 }, capabilities: { api_access: true, webhooks: false } },
    },
    {
      id: 'plan-professional', code: 'professional', name: 'Professional', description: 'Higher compute quotas',
      monthlyPriceMinor: 2500, currency: 'USD', active: true, sortOrder: 2,
      entitlements: { limits: { farms: 10, processing_jobs_per_month: 100, reports_per_month: 100 }, capabilities: { api_access: true, webhooks: true } },
    },
  ],
  subscription: { id: 'subscription-1', organizationId: null, ownerId: 'user-1', planId: 'plan-free', status: 'active' },
  entitlements: { limits: { farms: 1, processing_jobs_per_month: 1, api_requests_per_day: 100, reports_per_month: 1, ai_runs_per_month: 1, storage_mb: 100 }, capabilities: { api_access: true, webhooks: false } },
  usage: {},
  events: [],
  paymentNote: 'Manual billing only.',
};

const invoice = {
  id: 'invoice-1', number: 'TF-202611-abcdef', status: 'open', amountMinor: 2500, currency: 'USD',
  periodStart: '2026-11-01T00:00:00.000Z', periodEnd: '2026-12-01T00:00:00.000Z',
  dueAt: '2026-12-15T00:00:00.000Z', paidAt: null, payments: [],
};

function renderBilling(capabilities: AccountCapabilities, includeInvoice = false): string {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(['account-capabilities'], capabilities);
  client.setQueryData(['billing'], billingData);
  if (includeInvoice) client.setQueryData(['billing-invoices', null], { invoices: [invoice], count: 1, paymentNote: 'Manual settlement.' });
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <BillingView />
    </QueryClientProvider>,
  );
}

test('ordinary accounts see no plan-assignment or invoice mutation controls', () => {
  const html = renderBilling(baseCapabilities);
  expect(html).not.toContain('Select plan');
  expect(html).not.toContain('Issue period invoice');
  expect(html).not.toContain('Record settlement');
  expect(html).not.toContain('>Void<');
  expect(html).toContain('Plan assignment is unavailable');
  expect(html).toContain('Invoice records and administration are unavailable');
});

test('billing managers can issue and void but cannot assign plans or self-settle', () => {
  const html = renderBilling({
    ...baseCapabilities,
    canManageBilling: true,
    canIssueInvoices: true,
    canVoidInvoices: true,
  }, true);
  expect(html).toContain('Issue period invoice');
  expect(html).toContain('>Void<');
  expect(html).not.toContain('Record settlement');
  expect(html).not.toContain('Select plan');
  expect(html).toContain('Plan assignment is unavailable');
});

test('platform administrators see the authorized billing controls', () => {
  const html = renderBilling({
    ...baseCapabilities,
    isAdmin: true,
    canManageBilling: true,
    canAssignPlans: true,
    canIssueInvoices: true,
    canSettleInvoices: true,
    canVoidInvoices: true,
  }, true);
  expect(html).toContain('Select plan');
  expect(html).toContain('Issue period invoice');
  expect(html).toContain('Record settlement');
  expect(html).toContain('>Void<');
});
