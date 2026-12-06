'use client';

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type FormEvent } from 'react';
import { useSession as useAccountSession } from 'next-auth/react';
import { CloudOff, RefreshCw, Send, ShieldCheck, Trash2, Wifi, WifiOff } from 'lucide-react';
import { request } from '@/lib/api-client';
import { useSession } from '@/components/state/store';
import { useOrganizationStore } from '@/components/state/organization-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { HudPanel, SectionHeader, StatusPill, TelemetryStat } from '@/components/ui-mc/kit';
import { useToast } from '@/hooks/use-toast';
import { ACTIVITY_TYPES, type FarmActivityType, type OfflineMutationView, type OfflineQueueRecord } from '@/lib/offline/contracts';
import {
  createFarmActivity, discardMutation, fetchRemoteQueue,
  registerOfflineServiceWorker, resolveConflict, retryMutation, syncPending,
} from '@/lib/offline/client';
import { onQueueChange, readQueueSummary } from '@/lib/offline/queue';

interface LatestVersion { version: number; label: string }

function subscribeToOnline(listener: () => void): () => void {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

function onlineSnapshot(): boolean {
  return navigator.onLine;
}

function serverOnlineSnapshot(): boolean {
  return true;
}

function isActivityType(value: string): value is FarmActivityType {
  return (ACTIVITY_TYPES as readonly string[]).includes(value);
}

function remoteRecord(mutation: OfflineMutationView, scopeKey: string): OfflineQueueRecord {
  return {
    ...mutation,
    scopeKey,
    currentVersion: null,
    serverId: mutation.id,
  };
}

function payloadSummary(record: OfflineQueueRecord): string {
  if ('notes' in record.payload && record.payload.notes) return record.payload.notes;
  if ('name' in record.payload && record.payload.name) return record.payload.name;
  return `${record.entityType} ${record.operation}`;
}

function formatTime(value: string | null): string {
  if (!value) return 'Never';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function localDateTimeValue(): string {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

/** Offline farm diary: durable local intentions, explicit freshness, human conflict resolution. */
export function OfflineView() {
  const account = useAccountSession();
  const { activeFarmId } = useSession();
  const activeOrganizationId = useOrganizationStore((state) => state.activeOrganizationId);
  const { toast } = useToast();
  const authenticated = account.status === 'authenticated';
  const scopeKey = activeOrganizationId
    ? `organization:${activeOrganizationId}`
    : `personal:${account.data?.user?.email ?? 'unauthenticated'}`;

  const online = useSyncExternalStore(subscribeToOnline, onlineSnapshot, serverOnlineSnapshot);
  const [records, setRecords] = useState<OfflineQueueRecord[]>([]);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [encryption, setEncryption] = useState<'available' | 'unavailable'>('available');
  const [legacyPlaintext, setLegacyPlaintext] = useState(0);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [farmOptions, setFarmOptions] = useState<{ scopeKey: string; farms: Array<{ id: string; name: string }> } | null>(null);
  const [farmId, setFarmId] = useState<string | null>(null);
  const farms = online && farmOptions?.scopeKey === scopeKey ? farmOptions.farms : [];
  const selectedFarmId = farmId ?? activeFarmId ?? '';
  const [type, setType] = useState<FarmActivityType>('observation');
  const [occurredAt, setOccurredAt] = useState(localDateTimeValue);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [latest, setLatest] = useState<Record<string, LatestVersion>>({});
  const [checking, setChecking] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const local = await readQueueSummary(scopeKey);
      let remote: OfflineMutationView[] = [];
      let remoteLastSync: string | null = null;
      if (authenticated && navigator.onLine) {
        try {
          const response = await fetchRemoteQueue();
          remote = response.mutations;
          remoteLastSync = response.lastSync;
        } catch {
          setQueueError('Server queue unavailable. Device queue remains visible and is not presented as current.');
        }
      }
      const merged = new Map(local.records.map((record) => [record.clientMutationId, record]));
      for (const mutation of remote) {
        const localRecord = merged.get(mutation.clientMutationId);
        merged.set(mutation.clientMutationId, {
          ...(localRecord ?? {}),
          ...remoteRecord(mutation, scopeKey),
          serverId: mutation.id,
          status: mutation.status,
          error: mutation.error,
          currentVersion: localRecord?.currentVersion ?? null,
        });
      }
      setRecords([...merged.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setEncryption(local.encryption);
      setLegacyPlaintext(local.legacyPlaintext ?? 0);
      setLastSync([local.lastSync, remoteLastSync].filter((value): value is string => Boolean(value)).sort().at(-1) ?? null);
    } catch (error) {
      setQueueError(error instanceof Error ? error.message : 'The device queue could not be read.');
    } finally {
      setLoading(false);
    }
  }, [authenticated, scopeKey]);

  const runSync = useCallback(async () => {
    if (!authenticated || !navigator.onLine) return;
    setSyncing(true);
    try {
      await syncPending(scopeKey);
      await refresh();
    } finally {
      setSyncing(false);
    }
  }, [authenticated, refresh, scopeKey]);

  useEffect(() => {
    registerOfflineServiceWorker();
    const handleOnline = () => {
      if (navigator.onLine) void runSync();
    };
    const unsubscribe = onQueueChange(() => { void refresh(); });
    window.addEventListener('online', handleOnline);
    const initialSync = window.setTimeout(() => {
      void refresh();
      if (authenticated && navigator.onLine) void runSync();
    }, 0);
    return () => {
      unsubscribe();
      window.removeEventListener('online', handleOnline);
      window.clearTimeout(initialSync);
    };
  }, [authenticated, refresh, runSync]);

  useEffect(() => {
    if (!authenticated || !online) return;
    let current = true;
    void request<{ farms: Array<{ id: string; name: string }> }>('/api/v1/farms?limit=100').then((response) => {
      if (current) setFarmOptions({ scopeKey, farms: response.farms });
    }).catch(() => undefined);
    return () => { current = false; };
  }, [authenticated, online, scopeKey]);

  const counts = useMemo(() => ({
    pending: records.filter((record) => record.status === 'pending').length,
    synced: records.filter((record) => record.status === 'synced').length,
    failed: records.filter((record) => record.status === 'failed').length,
    conflict: records.filter((record) => record.status === 'conflict').length,
  }), [records]);

  async function submitActivity(event: FormEvent) {
    event.preventDefault();
    if (!authenticated || !selectedFarmId.trim()) return;
    setSubmitting(true);
    try {
      const payload = {
        farmId: selectedFarmId.trim(),
        type,
        occurredAt: new Date(occurredAt).toISOString(),
        notes,
        clientMutationId: crypto.randomUUID(),
      };
      const result = await createFarmActivity(payload, scopeKey);
      toast({
        title: result.queued ? 'Activity stored on this device' : 'Activity synced',
        description: result.queued
          ? 'Durable offline intent queued. It is not current server data until replay succeeds.'
          : 'The server accepted the activity with its stable client mutation ID.',
      });
      setNotes('');
      await refresh();
    } catch (error) {
      toast({ title: 'Activity was not saved', description: error instanceof Error ? error.message : 'Unexpected error', variant: 'destructive' });
    } finally {
      setSubmitting(false);
    }
  }

  async function refetchConflict(record: OfflineQueueRecord) {
    setChecking(record.clientMutationId);
    try {
      if (record.entityType === 'Field') {
        const response = await request<{ field: { version: number; name: string } }>(`/api/v1/fields/${encodeURIComponent(record.entityId)}`);
        setLatest((current) => ({ ...current, [record.clientMutationId]: { version: response.field.version, label: response.field.name } }));
      } else {
        const response = await request<{ activity: { version: number; type: string } }>(`/api/v1/activities/${encodeURIComponent(record.entityId)}`);
        setLatest((current) => ({ ...current, [record.clientMutationId]: { version: response.activity.version, label: response.activity.type } }));
      }
    } catch (error) {
      toast({ title: 'Could not refetch latest record', description: error instanceof Error ? error.message : 'Unexpected error', variant: 'destructive' });
    } finally {
      setChecking(null);
    }
  }

  async function confirmConflict(record: OfflineQueueRecord) {
    const latestVersion = latest[record.clientMutationId];
    if (!latestVersion) return;
    setChecking(record.clientMutationId);
    try {
      await resolveConflict(scopeKey, record, latestVersion.version);
      setLatest((current) => {
        const next = { ...current };
        delete next[record.clientMutationId];
        return next;
      });
      await refresh();
      toast({ title: 'Conflict resolved', description: `Resubmitted intentionally against version ${latestVersion.version}.` });
    } catch (error) {
      toast({ title: 'Conflict remains unresolved', description: error instanceof Error ? error.message : 'Unexpected error', variant: 'destructive' });
    } finally {
      setChecking(null);
    }
  }

  async function discard(record: OfflineQueueRecord) {
    if (!window.confirm('Discard this unsynced change? This cannot be undone.')) return;
    try {
      await discardMutation(record);
      await refresh();
    } catch (error) {
      toast({ title: 'Could not discard change', description: error instanceof Error ? error.message : 'Unexpected error', variant: 'destructive' });
    }
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <SectionHeader
        kicker="Farm diary · resilient operations"
        title="Offline Sync"
        description="Create farm activities without a connection. Intentions stay in an encrypted device queue until the server accepts them; cached queue data is never labeled as current farm data."
        actions={<StatusPill status={online ? 'live' : 'offline'} />}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Offline queue status summary">
        <TelemetryStat label="Pending" value={counts.pending} hint="awaiting replay" />
        <TelemetryStat label="Synced" value={counts.synced} hint="accepted by server" />
        <TelemetryStat label="Failed" value={counts.failed} hint="retry or discard" deltaTone={counts.failed ? 'down' : 'flat'} />
        <TelemetryStat label="Conflicts" value={counts.conflict} hint="human resolution" deltaTone={counts.conflict ? 'down' : 'flat'} />
      </div>

      <HudPanel className="flex flex-col gap-3 border-caution/30">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {online ? <Wifi className="h-4 w-4 text-signal" aria-hidden /> : <WifiOff className="h-4 w-4 text-caution" aria-hidden />}
            <p className="text-sm text-ink">{online ? 'Network available' : 'Offline — live farm records are unavailable'}</p>
          </div>
          <p className="font-mono text-[11px] text-dim">Last successful sync: {formatTime(lastSync)}</p>
        </div>
        <p className="text-xs leading-relaxed text-faint">
          Device payload protection: {encryption === 'available' ? 'AES-GCM encrypted where WebCrypto is supported' : 'encryption unavailable; new offline changes are refused rather than stored in plaintext'}.
          The service worker caches only the application shell and public static assets, never private API responses.
          {legacyPlaintext > 0 && <span> {legacyPlaintext} legacy plaintext payload(s) remain on this device; open the app in a secure context (HTTPS or localhost) so they can be migrated to AES-GCM.</span>}
        </p>
        {queueError && <p className="text-xs text-caution" role="status">{queueError}</p>}
      </HudPanel>

      <HudPanel>
        <form onSubmit={submitActivity} className="flex flex-col gap-4" aria-label="Create offline farm activity">
          <div>
            <h3 className="font-display text-sm font-bold uppercase tracking-wide-mc text-ink">New farm activity</h3>
            <p className="mt-1 text-xs text-dim">A stable client mutation ID is generated for every submission, including retries.</p>
          </div>
          {!authenticated && <p className="border border-edge bg-panel-2/60 p-3 text-sm text-caution">Sign in to create or sync farm activities.</p>}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="flex flex-col gap-1.5">
              <span className="font-mono text-[10px] uppercase tracking-wide-mc text-faint">Farm</span>
              {farms.length > 0 ? (
                <Select value={selectedFarmId} onValueChange={setFarmId}>
                  <SelectTrigger aria-label="Farm"><SelectValue placeholder="Select a live farm" /></SelectTrigger>
                  <SelectContent>{farms.map((farm) => <SelectItem key={farm.id} value={farm.id}>{farm.name}</SelectItem>)}</SelectContent>
                </Select>
              ) : (
                <Input aria-label="Farm ID" value={selectedFarmId} onChange={(event) => setFarmId(event.target.value)} placeholder="Farm ID (available offline)" required />
              )}
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-mono text-[10px] uppercase tracking-wide-mc text-faint">Activity</span>
              <Select value={type} onValueChange={(value) => { if (isActivityType(value)) setType(value); }}>
                <SelectTrigger aria-label="Activity type"><SelectValue /></SelectTrigger>
                <SelectContent>{ACTIVITY_TYPES.map((value) => <SelectItem key={value} value={value}>{value.replaceAll('_', ' ')}</SelectItem>)}</SelectContent>
              </Select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-mono text-[10px] uppercase tracking-wide-mc text-faint">Occurred at</span>
              <Input aria-label="Activity date and time" type="datetime-local" value={occurredAt} onChange={(event) => setOccurredAt(event.target.value)} required />
            </label>
            <div className="flex items-end">
              <Button type="submit" disabled={!authenticated || submitting || !selectedFarmId.trim()} className="w-full">
                <Send className="mr-2 h-3.5 w-3.5" aria-hidden />
                {submitting ? 'Saving…' : online ? 'Save activity' : 'Queue offline'}
              </Button>
            </div>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="font-mono text-[10px] uppercase tracking-wide-mc text-faint">Notes</span>
            <Textarea aria-label="Activity notes" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="What happened, what was applied, or what needs follow-up?" maxLength={2000} required />
          </label>
        </form>
      </HudPanel>

      <HudPanel>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-bold uppercase tracking-wide-mc text-ink">Mutation queue</h3>
            <p className="mt-1 text-xs text-dim">Device copies are marked as queued or stale until the server confirms replay.</p>
          </div>
          <Button variant="outline" onClick={() => { void runSync(); }} disabled={!authenticated || !online || syncing}>
            <RefreshCw className={`mr-2 h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} aria-hidden />
            {syncing ? 'Syncing…' : 'Retry pending'}
          </Button>
        </div>
        <div className="mt-4 flex flex-col gap-3" aria-live="polite">
          {loading && records.length === 0 && <p className="text-sm text-faint">Reading the durable device queue…</p>}
          {!loading && records.length === 0 && (
            <div className="flex items-center gap-3 border border-edge/60 bg-panel-2/40 p-4">
              <CloudOff className="h-5 w-5 text-faint" aria-hidden />
              <p className="text-sm text-dim">No offline mutations in this workspace.</p>
            </div>
          )}
          {records.map((record) => {
            const latestVersion = latest[record.clientMutationId];
            return (
              <article key={record.clientMutationId} className="border border-edge/70 bg-panel-2/40 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill status={record.status} pulse={false} />
                      <span className="font-mono text-[10px] uppercase tracking-wide-mc text-faint">{record.entityType} · {record.operation} · base v{record.baseVersion}</span>
                    </div>
                    <p className="mt-2 break-words text-sm text-ink">{payloadSummary(record)}</p>
                    <p className="mt-1 font-mono text-[10px] text-faint">Created {formatTime(record.createdAt)} · {record.serverId ? 'server queue' : 'stored on this device only'}</p>
                    {record.status !== 'synced' && <p className="mt-1 text-[11px] text-caution">Queued device copy — not current server data.</p>}
                    {record.error && <p className="mt-2 text-xs text-crit">{record.error}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(record.status === 'pending' || record.status === 'failed') && (
                      <Button variant="outline" size="sm" onClick={() => { void retryMutation(scopeKey, record.clientMutationId).then(refresh); }} disabled={!authenticated || !online}>
                        <RefreshCw className="mr-1.5 h-3 w-3" aria-hidden /> Retry
                      </Button>
                    )}
                    {record.status === 'conflict' && (
                      <>
                        <Button variant="outline" size="sm" onClick={() => { void refetchConflict(record); }} disabled={!online || checking === record.clientMutationId}>
                          {checking === record.clientMutationId ? 'Refetching…' : 'Refetch latest'}
                        </Button>
                        {latestVersion && (
                          <Button size="sm" onClick={() => { void confirmConflict(record); }} disabled={checking === record.clientMutationId}>
                            Resolve &amp; resubmit v{latestVersion.version}
                          </Button>
                        )}
                      </>
                    )}
                    {record.status !== 'synced' && (
                      <Button variant="ghost" size="sm" onClick={() => { void discard(record); }} aria-label={`Discard ${record.entityType} mutation`}>
                        <Trash2 className="h-3.5 w-3.5" aria-hidden /> Discard
                      </Button>
                    )}
                  </div>
                </div>
                {record.status === 'conflict' && latestVersion && (
                  <div className="mt-3 border-l-2 border-caution bg-caution/5 p-3 text-xs text-dim">
                    <ShieldCheck className="mr-1 inline h-3.5 w-3.5 text-caution" aria-hidden />
                    Latest server record: <strong className="text-ink">{latestVersion.label}</strong> at version {latestVersion.version}. Resubmitting applies your saved payload intentionally; it does not silently overwrite an unseen version.
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </HudPanel>
    </div>
  );
}
