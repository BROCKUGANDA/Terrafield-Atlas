import { db } from '@/lib/db';
import {
  apiHandler, clientKey, errorResponse, jsonResponse, parseBody, rateLimit, rateLimitResponse,
  withIdempotency, writeMutationEffects,
} from '@/lib/api/helpers';
import { requirePermission, resolveTenantContext } from '@/lib/tenancy';
import { consentWithdrawSchema, inTenant, versionMatches } from '../../../../_domain';

type Ctx = { params: Promise<{ reportId: string }> };

/** Withdraw explicit public-report consent. The report becomes private immediately. */
export const POST = apiHandler<Ctx>((req, { correlationId, params }) =>
  withIdempotency(req, '/api/v1/community/reports/consent/withdraw', async (req, { userId }) => {
    const rl = await rateLimit(clientKey(req, 'community:consent:withdraw'), { capacity: 20, refillPerMinute: 10 });
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec, correlationId);
    const parsed = await parseBody(req, consentWithdrawSchema);
    if (!parsed.ok) return parsed.res;
    const context = await resolveTenantContext(req);
    requirePermission(context, 'community.write');
    const { reportId } = await params;
    const existing = await db.communityReport.findUnique({ where: { id: reportId } });
    if (!inTenant(context, existing)) return errorResponse(404, 'NOT_FOUND', 'report not found', correlationId);
    if (existing.ownerId !== userId) return errorResponse(403, 'CONSENT_OWNER_REQUIRED', 'only the reporting account can withdraw public consent', correlationId);
    if (existing.visibility !== 'public' || existing.publicConsentWithdrawnAt) {
      return errorResponse(409, 'NO_ACTIVE_PUBLIC_CONSENT', 'the report has no active public consent', correlationId);
    }
    if (!versionMatches(existing, parsed.data.expectedVersion)) return errorResponse(409, 'VERSION_CONFLICT', 'report version does not match expectedVersion', correlationId);

    return {
      commit: async (tx) => {
        const current = await tx.communityReport.findUnique({ where: { id: reportId } });
        if (!inTenant(context, current) || current.ownerId !== userId || current.visibility !== 'public' || current.publicConsentWithdrawnAt || !versionMatches(current, parsed.data.expectedVersion)) {
          return errorResponse(409, 'STATE_CHANGED', 'report visibility or version changed; refresh and retry', correlationId);
        }
        const changed = await tx.communityReport.updateMany({
          where: {
            id: reportId,
            ownerId: userId,
            organizationId: context.organizationId,
            visibility: 'public',
            publicConsentWithdrawnAt: null,
            version: parsed.data.expectedVersion,
          },
          data: { visibility: 'private', publicConsentWithdrawnAt: new Date(), version: { increment: 1 } },
        });
        if (changed.count !== 1) return errorResponse(409, 'STATE_CHANGED', 'report visibility or version changed; refresh and retry', correlationId);
        const report = await tx.communityReport.findUniqueOrThrow({ where: { id: reportId } });
        await writeMutationEffects(tx, {
          actor: `account:${userId}`,
          action: 'community.report.public_consent.withdraw',
          targetId: reportId,
          detail: 'public visibility withdrawn by reporting account',
          organizationId: context.organizationId,
          aggregateType: 'CommunityReport',
          aggregateId: reportId,
          eventType: 'community.report.public_consent_withdrawn',
          payload: { reportId, version: report.version, visibility: report.visibility },
        });
        return jsonResponse({ report, publicExposureRemoved: true }, { correlationId, headers: { 'Cache-Control': 'no-store' } });
      },
    };
  }),
);
