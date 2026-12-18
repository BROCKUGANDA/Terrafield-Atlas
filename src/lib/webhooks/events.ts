/**
 * Stable event names emitted by the domain (OutboxEvent.eventType).
 *
 * This catalogue is the subscription surface for organization webhooks and for
 * the account email notifications, so it must list every event the platform
 * actually emits. `tests/webhook-events.test.ts` cross-checks it against the
 * `eventType:` literals in src/, so an event can never be emitted without being
 * subscribable.
 *
 * Events with personal (not organization) data such as account.* and
 * organization.invitation.created are emailed to their owner; the rest fan out
 * to matching organization webhooks.
 */
export const WEBHOOK_EVENTS = [
  // Identity, organization and billing
  'account.registered',
  'account.password_reset_requested',
  'account.password_changed',
  'account.deleted',
  'organization.created',
  'organization.updated',
  'organization.invitation.created',
  'organization.member.joined',
  'organization.member.updated',
  'workspace.created',
  'subscription.updated',
  'invoice.issued',
  'invoice.paid',
  'invoice.voided',
  'webhook.created',
  'webhook.updated',
  'webhook.disabled',
  'api_key.created',
  'api_key.revoked',
  'oauth_client.created',
  'oauth_client.revoked',
  'feature_flag.updated',
  'system.cache.invalidated',
  // Earth intelligence, farms and fields
  'farm.created',
  'farm.updated',
  'field.created',
  'field.updated',
  'field.deleted',
  'farm_activity.created',
  'farm_activity.updated',
  'farm_activity.deleted',
  'soil-test.created',
  'soil-test.soilgrids-created',
  'scenario.created',
  'scenario.compared',
  'intelligence.plan.created',
  'watchlist.created',
  'watchlist.updated',
  'watchlist.deleted',
  'watchlist.digest',
  'digest.webhook.received',
  // Jobs and durable processing
  'job.enqueued',
  'job.succeeded',
  'job.failed',
  // Hazards, alerts, response and assessments
  'hazard.assessment.created',
  'hazard.assessment.updated',
  'hazard.assessment.reviewed',
  'hazard.assessment.published',
  'hazard.assessment.closed',
  'hazard.assessment.deleted',
  'hazard.alert.issued',
  'hazard.alert.acknowledged',
  'hazard.alert.closed',
  'response.incident.created',
  'response.assessment.created',
  'response.intervention.created',
  'food.assessment.created',
  'food.assessment.updated',
  'food.assessment.reviewed',
  'food.assessment.published',
  'food.assessment.closed',
  'water.assessment.created',
  'water.assessment.updated',
  'water.assessment.reviewed',
  'water.assessment.published',
  'water.assessment.closed',
  'ecosystem.project.created',
  'ecosystem.project.updated',
  // Community and offline sync
  'community.report.created',
  'community.report.submitted',
  'community.report.reviewed',
  'community.report.duplicated',
  'community.report.public_consent_withdrawn',
  'community.attachment.registered',
  'community.attachment.scanned',
  'offline_mutation.queued',
  'offline_mutation.resolved',
  'offline_mutation.discarded',
  // Onchain
  'onchain.intent.created',
  'onchain.payment.verified',
] as const;

export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

/** Events whose subject is a person, not an organization (email, never an org webhook). */
export const PERSONAL_EVENTS = [
  'account.registered',
  'account.password_reset_requested',
  'account.password_changed',
  'account.deleted',
  'organization.invitation.created',
  'organization.member.joined',
] as const satisfies readonly WebhookEvent[];

export function isPersonalEvent(event: string): boolean {
  return (PERSONAL_EVENTS as readonly string[]).includes(event);
}
