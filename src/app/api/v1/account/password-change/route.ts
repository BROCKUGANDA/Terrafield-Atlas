import { NextRequest } from 'next/server';
import { z } from 'zod';
import { db, rawDb } from '@/lib/db';
import { getSessionAccount } from '@/lib/auth';
import { errorResponse, jsonResponse, parseBody } from '@/lib/api/helpers';
import { getCorrelationId } from '@/lib/correlation';
import { accountRateLimit, hashPassword, sameAccountOrigin, verifyPassword } from '@/lib/account-security';
import { sendAccountEmail } from '@/lib/mail';

export const runtime = 'nodejs';

const schema = z.object({
  currentPassword: z.string().min(1).max(1024),
  newPassword: z.string().min(12).max(128),
});

/**
 * POST /api/v1/account/password-change
 *
 * Authenticated password change. Requires the current password (a stolen
 * session alone cannot rotate the credential), refuses to reuse it, revokes
 * every other session by bumping sessionVersion, records an audit event and
 * emails the account owner. OAuth-only accounts get an explicit 501.
 */
export async function POST(req: NextRequest) {
  const correlationId = getCorrelationId(req.headers.get('x-correlation-id'));
  if (!sameAccountOrigin(req) || !req.headers.get('content-type')?.startsWith('application/json')) {
    return errorResponse(403, 'INVALID_ORIGIN', 'same-origin JSON request required', correlationId);
  }
  const user = await getSessionAccount(req);
  if (!user) return errorResponse(401, 'AUTH_REQUIRED', 'a verified account session is required', correlationId);
  if (!await accountRateLimit('password-change', user.id, 5, 15 * 60_000)) {
    return errorResponse(429, 'RATE_LIMITED', 'too many password-change attempts', correlationId);
  }
  const parsed = await parseBody(req, schema);
  if (!parsed.ok) return parsed.res;
  const current = await rawDb.accountUser.findUnique({ where: { id: user.id }, select: { email: true, passwordHash: true } });
  if (!current?.passwordHash) {
    return errorResponse(501, 'PASSWORD_STEP_UP_UNAVAILABLE', 'OAuth-only accounts have no password to change', correlationId);
  }
  if (!await verifyPassword(parsed.data.currentPassword, current.passwordHash)) {
    return errorResponse(401, 'INVALID_PASSWORD', 'current password is incorrect', correlationId);
  }
  if (parsed.data.currentPassword === parsed.data.newPassword) {
    return errorResponse(400, 'PASSWORD_REUSED', 'new password must differ from the current password', correlationId);
  }
  const passwordHash = await hashPassword(parsed.data.newPassword);
  await db.$transaction(async (tx) => {
    await tx.accountUser.update({ where: { id: user.id }, data: { passwordHash, sessionVersion: { increment: 1 } } });
    await tx.auditEvent.create({ data: { actor: `account:${user.id}`, action: 'account.password_changed', targetId: user.id } });
  });
  // Other sessions are now invalid (sessionVersion bumped); this one must re-auth.
  await sendAccountEmail(
    current.email,
    'Your TerraField Atlas password was changed',
    'Your password was changed and all other sessions were signed out.\nIf this was not you, reset your password immediately.',
  ).catch(() => undefined);
  return jsonResponse({ ok: true, correlationId }, { correlationId });
}
