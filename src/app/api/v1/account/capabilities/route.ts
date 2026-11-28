import { apiHandler, jsonResponse } from '@/lib/api/helpers';
import { hasPermission, resolveTenantContext } from '@/lib/tenancy';

/** Non-erroring capability discovery for shell navigation and write controls. */
export const GET = apiHandler(async (req, { correlationId }) => {
  const context = await resolveTenantContext(req);
  const canManageBilling = hasPermission(context, 'billing.manage');
  return jsonResponse({
    authenticated: context.userId !== null,
    isAdmin: context.isPlatformAdmin,
    permissions: context.permissions,
    canRunAnalysis: hasPermission(context, 'analysis.run'),
    canWriteFarms: hasPermission(context, 'farm.write'),
    canPersistReports: hasPermission(context, 'report.create'),
    canReadCommunity: hasPermission(context, 'community.read'),
    canWriteCommunity: hasPermission(context, 'community.write'),
    canReviewCommunity: hasPermission(context, 'community.review'),
    canReadResponse: hasPermission(context, 'response.read'),
    canWriteResponse: hasPermission(context, 'response.write'),
    canApproveResponse: hasPermission(context, 'response.approve'),
    canReviewHazards: hasPermission(context, 'hazard.review'),
    canReadFood: hasPermission(context, 'food.read'),
    canWriteFood: hasPermission(context, 'food.write'),
    canReadWater: hasPermission(context, 'water.read'),
    canWriteWater: hasPermission(context, 'water.write'),
    canWriteEcosystem: hasPermission(context, 'ecosystem.write'),
    canReadImpact: hasPermission(context, 'impact.read'),
    canSyncOffline: hasPermission(context, 'sync.write'),
    canManageOrganizations: hasPermission(context, 'org.manage'),
    canManageBilling,
    canAssignPlans: context.isPlatformAdmin && canManageBilling,
    canIssueInvoices: canManageBilling,
    canSettleInvoices: context.isPlatformAdmin && canManageBilling,
    canVoidInvoices: canManageBilling,
    canManageApiKeys: hasPermission(context, 'api_key.manage'),
    canManageWebhooks: hasPermission(context, 'webhook.manage'),
    canInvalidateCache: context.isPlatformAdmin,
  }, { correlationId });
});
