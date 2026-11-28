import { z } from 'zod';
import { rawDb } from '@/lib/db';
import { apiHandler, errorResponse, jsonResponse, parseBody, withIdempotency, writeMutationEffects } from '@/lib/api/helpers';
import { normalizeEmail, tokenHash } from '@/lib/account-security';

const schema = z.object({ token: z.string().min(32).max(256) });

/**
 * POST /api/v1/organizations/invitations/accept
 *
 * The invitee has no membership yet, so the invitation row is invisible under
 * RLS. Acceptance is a bootstrap operation like sign-in: it runs on the owner
 * connection after token, expiry and invited-email checks.
 */
export const POST = apiHandler((req, { correlationId }) => withIdempotency(req, '/api/v1/organizations/invitations/accept', async (req, { userId }) => {
  const parsed = await parseBody(req, schema);
  if (!parsed.ok) return parsed.res;
  const user = await rawDb.accountUser.findUniqueOrThrow({ where: { id: userId }, select: { email: true } });
  const invitedEmail = normalizeEmail(user.email);
  const hash = tokenHash(parsed.data.token);
  return {
    commit: async () => rawDb.$transaction(async (tx) => {
      const claimedAt = new Date();
      const invitations = await tx.$queryRaw<Array<{
        id: string;
        organizationId: string;
        role: string;
      }>>`
        UPDATE "OrganizationInvitation"
        SET "acceptedAt" = ${claimedAt}
        WHERE "tokenHash" = ${hash}
          AND "acceptedAt" IS NULL
          AND "expiresAt" > ${claimedAt}
          AND lower(btrim("email")) = ${invitedEmail}
        RETURNING "id", "organizationId", "role"
      `;
      const invitation = invitations[0];
      if (!invitation) return errorResponse(400, 'INVALID_INVITATION', 'invitation is invalid, expired, or belongs to another account', correlationId);
      await tx.membership.upsert({
        where: { organizationId_userId: { organizationId: invitation.organizationId, userId } },
        create: { organizationId: invitation.organizationId, userId, role: invitation.role },
        update: { role: invitation.role, status: 'active' },
      });
      await writeMutationEffects(tx, {
        actor: `account:${userId}`,
        action: 'organization.invitation.accept',
        targetId: invitation.id,
        organizationId: invitation.organizationId,
        aggregateType: 'Organization',
        aggregateId: invitation.organizationId,
        eventType: 'organization.member.joined',
        payload: { userId, role: invitation.role },
      });
      return jsonResponse({ accepted: true, organizationId: invitation.organizationId, role: invitation.role }, { correlationId });
    }),
  };
}));
