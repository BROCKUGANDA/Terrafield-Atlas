import { sendEmail, mailTransport } from '@/lib/mail';
import { db } from '@/lib/db';
import { isPersonalEvent } from '@/lib/webhooks/events';

/**
 * Notification email for domain events.
 *
 * Recipients are resolved from the event payload (organizationId → the org's
 * owner/admin addresses) or from the personal subject (account.* events and
 * organization invitations go to the addressed user). Every send is honest:
 * with no mail transport configured the function records `configured: false`
 * and sends nothing rather than pretending.
 *
 * Templates are plain-text and derived from the event payload only; no user
 * content is interpolated beyond ids and short status words.
 */

export interface NotificationResult {
  sent: number;
  configured: boolean;
  recipients: string[];
}

const EVENT_LABELS: Record<string, string> = {
  'account.registered': 'Your account was created',
  'account.password_reset_requested': 'Password reset requested',
  'account.password_changed': 'Your password was changed',
  'account.deleted': 'Your account was deleted',
  'organization.created': 'Organization created',
  'organization.updated': 'Organization updated',
  'organization.invitation.created': 'You were invited to an organization',
  'organization.member.joined': 'A member joined your organization',
  'organization.member.updated': 'A member role changed',
  'workspace.created': 'Workspace created',
  'subscription.updated': 'Subscription updated',
  'invoice.issued': 'A new invoice was issued',
  'invoice.paid': 'Invoice paid',
  'invoice.voided': 'Invoice voided',
  'api_key.created': 'API key created',
  'api_key.revoked': 'API key revoked',
  'webhook.created': 'Webhook endpoint created',
  'webhook.updated': 'Webhook endpoint updated',
  'webhook.disabled': 'Webhook endpoint disabled',
  'farm.created': 'New farm created',
  'farm.updated': 'Farm updated',
  'field.created': 'New field created',
  'job.succeeded': 'Processing job succeeded',
  'job.failed': 'Processing job failed',
  'hazard.alert.issued': 'Hazard alert issued',
  'hazard.assessment.published': 'Hazard assessment published',
  'community.report.reviewed': 'Community report reviewed',
  'onchain.payment.verified': 'Onchain payment verified',
};

function label(eventType: string): string {
  return EVENT_LABELS[eventType] ?? eventType;
}

/** Recipients for one event: personal subject, or the organization's owners/admins. */
async function recipientsFor(eventType: string, payload: Record<string, unknown>): Promise<string[]> {
  const email = typeof payload.email === 'string' ? payload.email : null;
  if (email && (eventType.startsWith('account.') || eventType === 'organization.invitation.created')) {
    return [email];
  }
  const organizationId = typeof payload.organizationId === 'string' ? payload.organizationId : null;
  if (!organizationId) return email ? [email] : [];
  const members = await db.membership.findMany({
    where: { organizationId, role: { in: ['owner', 'admin'] }, status: 'active' },
    include: { user: { select: { email: true } } },
    take: 25,
  });
  const emails = members.map((m) => m.user.email).filter(Boolean);
  if (emails.length === 0 && email) emails.push(email);
  return [...new Set(emails)];
}

function configured(): boolean {
  return mailTransport(process.env) === 'resend'
    ? Boolean(process.env.RESEND_API_KEY?.trim() && (process.env.EMAIL_FROM?.trim() || process.env.DIGEST_EMAIL_FROM?.trim()))
    : Boolean(process.env.DIGEST_SMTP_HOST?.trim() && (process.env.EMAIL_FROM?.trim() || process.env.DIGEST_EMAIL_FROM?.trim()));
}

function render(eventType: string, payload: Record<string, unknown>, to: string): { subject: string; text: string } {
  const subject = `[TerraField Atlas] ${label(eventType)}`;
  const lines = [
    `Hello,`,
    ``,
    `${label(eventType)} (${eventType}).`,
  ];
  const detail: Array<[string, unknown]> = [
    ['Organization', payload.organizationId],
    ['Resource', payload.farmId ?? payload.reportId ?? payload.assessmentId ?? payload.invoiceId ?? payload.planCode],
    ['Status', payload.status ?? payload.to ?? payload.planCode],
    ['Amount', payload.amountMinor ?? payload.amount],
  ];
  for (const [k, v] of detail) if (v !== undefined && v !== null && v !== '') lines.push(`${k}: ${String(v)}`);
  lines.push(
    ``,
    `Open the console to review: ${process.env.NEXT_PUBLIC_SITE_URL ?? 'https://terrafieldatlas.us'}`,
    ``,
    `You receive this because ${to} is an owner or administrator of the organization, or the subject of this event.`,
    `Manage webhooks and notification settings in Plans & Usage.`,
  );
  return { subject, text: lines.join('\n') };
}

/** Deliver notification email for one domain event. Never throws on transport failure. */
export async function notifyEvent(input: { eventType: string; payload: Record<string, unknown> }): Promise<NotificationResult> {
  const { eventType, payload } = input;
  const isConfigured = configured();
  const recipients = await recipientsFor(eventType, payload).catch(() => [] as string[]);
  if (!isConfigured || recipients.length === 0) return { sent: 0, configured: isConfigured, recipients };
  const from = process.env.EMAIL_FROM?.trim() || process.env.DIGEST_EMAIL_FROM?.trim() || '';
  let sent = 0;
  for (const to of recipients) {
    const { subject, text } = render(eventType, payload, to);
    try {
      await sendEmail({ from, to: [to], subject, text });
      sent += 1;
    } catch {
      // Transport failure is surfaced through the returned count, never faked.
    }
  }
  return { sent, configured: true, recipients };
}

/** True when an event should produce notification mail at all. */
export function wantsEmail(eventType: string): boolean {
  return isPersonalEvent(eventType) || eventType.startsWith('hazard.alert.') || eventType.startsWith('invoice.') || eventType === 'job.failed';
}
