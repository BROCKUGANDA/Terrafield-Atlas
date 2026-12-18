// TerraField Atlas — event catalogue and notification routing.
// The catalogue must cover every event the platform emits, or subscribers can
// never receive it; the email routing must be data-driven, never a wildcard.
import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { WEBHOOK_EVENTS, PERSONAL_EVENTS, isPersonalEvent } from '@/lib/webhooks/events';
import { wantsEmail } from '@/lib/notification-email';

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(ts|tsx)$/.test(entry)) out.push(full);
  }
  return out;
}

describe('event catalogue', () => {
  it('lists every eventType literal emitted in src/', () => {
    const emitted = new Set<string>();
    for (const file of sourceFiles(join(import.meta.dir, '..', 'src'))) {
      const source = readFileSync(file, 'utf8');
      for (const match of source.matchAll(/eventType:\s*'([a-z0-9_.]+)'/g)) emitted.add(match[1]);
    }
    const documented = new Set<string>(WEBHOOK_EVENTS);
    const missing = [...emitted].filter((event) => !documented.has(event)).sort();
    expect(missing).toEqual([]);
  });

  it('has no duplicate entries', () => {
    expect(new Set(WEBHOOK_EVENTS).size).toBe(WEBHOOK_EVENTS.length);
  });

  it('treats personal events as personal and domain events as not', () => {
    for (const event of PERSONAL_EVENTS) expect(isPersonalEvent(event)).toBe(true);
    expect(isPersonalEvent('farm.created')).toBe(false);
  });

  it('routes account, invitation, security and money events to email', () => {
    expect(wantsEmail('account.registered')).toBe(true);
    expect(wantsEmail('organization.invitation.created')).toBe(true);
    expect(wantsEmail('hazard.alert.issued')).toBe(true);
    expect(wantsEmail('invoice.paid')).toBe(true);
    expect(wantsEmail('job.failed')).toBe(true);
    expect(wantsEmail('farm.created')).toBe(false);
  });
});
