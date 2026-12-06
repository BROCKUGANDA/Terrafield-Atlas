'use client';

import React from 'react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { request, ApiRequestError } from '@/lib/api-client';
import {
  ALERT_CHANNELS, ASSESSMENT_STATUSES, EVIDENCE_KINDS,
  HAZARD_SEVERITIES, HAZARD_TYPES,
  type AlertChannel, type AssessmentListResponse, type AssessmentStatus,
  type EvidenceKind, type HazardAssessmentRecord, type HazardSeverity, type HazardType,
  type IntelligenceAlertRecord,
} from '@/lib/hazards/contracts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useCapabilities } from '@/components/system/capability-gate';
import { EmptyState, QueryState } from '@/components/system/query-state';
import { HudPanel, SectionHeader, StatusPill } from '@/components/ui-mc/kit';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import {
  AlertTriangle, Check, CheckCircle2, ChevronRight, ClipboardCheck, FileSearch,
  Loader2, Pencil, Plus, Send, ShieldCheck, Trash2, X,
} from 'lucide-react';

interface EvidenceDraft {
  kind: EvidenceKind;
  source: string;
  reference: string;
  observedAt: string;
  uri: string;
  note: string;
}

interface AssessmentDraft {
  hazardType: HazardType;
  severity: HazardSeverity;
  latitude: string;
  longitude: string;
  observedFrom: string;
  observedTo: string;
  methodVersion: string;
  evidence: EvidenceDraft[];
  limitations: string;
  confidenceLevel: 'low' | 'moderate' | 'high';
  confidenceScore: string;
  confidenceRationale: string;
}

const STATUS_LABELS: Record<AssessmentStatus, string> = {
  draft: 'Draft — not reviewed',
  review: 'In review — not public',
  published: 'Published — public',
  closed: 'Closed',
};

const DELIVERY_LABELS: Record<string, string> = {
  pending: 'Pending — no provider acceptance recorded',
  accepted: 'Accepted by provider — delivery not confirmed',
  delivered: 'Delivered — provider confirmation recorded',
  failed: 'Failed — provider reported an error',
};

const emptyEvidence = (): EvidenceDraft => ({ kind: 'field_observation', source: '', reference: '', observedAt: '', uri: '', note: '' });
const emptyDraft = (): AssessmentDraft => ({
  hazardType: 'drought',
  severity: 'informational',
  latitude: '',
  longitude: '',
  observedFrom: '',
  observedTo: '',
  methodVersion: '',
  evidence: [emptyEvidence()],
  limitations: '',
  confidenceLevel: 'low',
  confidenceScore: '',
  confidenceRationale: '',
});

function localDateTime(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function draftFromAssessment(assessment: HazardAssessmentRecord): AssessmentDraft {
  return {
    hazardType: assessment.hazardType,
    severity: assessment.severity,
    latitude: String(assessment.latitude),
    longitude: String(assessment.longitude),
    observedFrom: localDateTime(assessment.observedFrom),
    observedTo: localDateTime(assessment.observedTo),
    methodVersion: assessment.methodVersion,
    evidence: assessment.evidence.map((item) => ({
      kind: item.kind,
      source: item.source,
      reference: item.reference,
      observedAt: localDateTime(item.observedAt),
      uri: item.uri ?? '',
      note: item.note ?? '',
    })),
    limitations: assessment.limitations.join('\n'),
    confidenceLevel: assessment.confidence.level,
    confidenceScore: String(assessment.confidence.score),
    confidenceRationale: assessment.confidence.rationale,
  };
}

function payloadFromDraft(draft: AssessmentDraft) {
  return {
    hazardType: draft.hazardType,
    severity: draft.severity,
    latitude: Number(draft.latitude),
    longitude: Number(draft.longitude),
    observedFrom: new Date(draft.observedFrom).toISOString(),
    observedTo: new Date(draft.observedTo).toISOString(),
    methodVersion: draft.methodVersion,
    evidence: draft.evidence.map((item) => ({
      kind: item.kind,
      source: item.source,
      reference: item.reference,
      observedAt: new Date(item.observedAt).toISOString(),
      ...(item.uri ? { uri: item.uri } : {}),
      ...(item.note ? { note: item.note } : {}),
    })),
    limitations: draft.limitations.split('\n').map((item) => item.trim()).filter(Boolean),
    confidence: {
      level: draft.confidenceLevel,
      score: Number(draft.confidenceScore),
      rationale: draft.confidenceRationale,
    },
  };
}

function Field({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <span className="font-mono text-[10px] uppercase tracking-wide-mc text-faint">{label}</span>
      {children}
      {hint && <span className="text-[11px] leading-relaxed text-faint">{hint}</span>}
    </label>
  );
}

function Lifecycle({ status }: { status: AssessmentStatus }) {
  const current = ASSESSMENT_STATUSES.indexOf(status);
  return (
    <ol aria-label="Assessment lifecycle" className="grid grid-cols-4 gap-1">
      {ASSESSMENT_STATUSES.map((step, index) => {
        const complete = index < current || status === 'closed';
        const active = index === current;
        return (
          <li key={step} aria-current={active ? 'step' : undefined} className="min-w-0">
            <div className={cn('h-1 border', active ? 'border-caution bg-caution' : complete ? 'border-signal bg-signal' : 'border-edge bg-panel-2')} aria-hidden />
            <span className={cn('mt-2 block font-mono text-[9px] uppercase tracking-wide-mc', active ? 'text-caution' : complete ? 'text-signal' : 'text-faint')}>
              {complete ? '✓ ' : ''}{step}
            </span>
            <span className="sr-only">{STATUS_LABELS[step]}</span>
          </li>
        );
      })}
    </ol>
  );
}

function AssessmentEditor({
  draft,
  setDraft,
  onSubmit,
  onCancel,
  editing,
  pending,
}: {
  draft: AssessmentDraft;
  setDraft: React.Dispatch<React.SetStateAction<AssessmentDraft>>;
  onSubmit: () => void;
  onCancel?: () => void;
  editing: boolean;
  pending: boolean;
}) {
  const updateEvidence = (index: number, patch: Partial<EvidenceDraft>) => {
    setDraft((current) => ({ ...current, evidence: current.evidence.map((item, i) => i === index ? { ...item, ...patch } : item) }));
  };
  return (
    <form className="grid gap-5" onSubmit={(event) => { event.preventDefault(); onSubmit(); }}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Hazard type">
          <Select value={draft.hazardType} onValueChange={(value) => setDraft((current) => ({ ...current, hazardType: value as HazardType }))}>
            <SelectTrigger aria-label="Hazard type"><SelectValue /></SelectTrigger>
            <SelectContent>{HAZARD_TYPES.map((type) => <SelectItem key={type} value={type}>{type.replaceAll('_', ' ')}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <Field label="Severity">
          <Select value={draft.severity} onValueChange={(value) => setDraft((current) => ({ ...current, severity: value as HazardSeverity }))}>
            <SelectTrigger aria-label="Hazard severity"><SelectValue /></SelectTrigger>
            <SelectContent>{HAZARD_SEVERITIES.map((severity) => <SelectItem key={severity} value={severity}>{severity}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <Field label="Latitude"><Input aria-label="Latitude" type="number" min="-90" max="90" step="any" required value={draft.latitude} onChange={(event) => setDraft((current) => ({ ...current, latitude: event.target.value }))} /></Field>
        <Field label="Longitude"><Input aria-label="Longitude" type="number" min="-180" max="180" step="any" required value={draft.longitude} onChange={(event) => setDraft((current) => ({ ...current, longitude: event.target.value }))} /></Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Observed from"><Input aria-label="Observed from" type="datetime-local" required value={draft.observedFrom} onChange={(event) => setDraft((current) => ({ ...current, observedFrom: event.target.value }))} /></Field>
        <Field label="Observed to"><Input aria-label="Observed to" type="datetime-local" required value={draft.observedTo} onChange={(event) => setDraft((current) => ({ ...current, observedTo: event.target.value }))} /></Field>
        <Field label="Method version" hint="Required for reproducibility."><Input aria-label="Method version" required maxLength={80} value={draft.methodVersion} onChange={(event) => setDraft((current) => ({ ...current, methodVersion: event.target.value }))} /></Field>
      </div>

      <fieldset className="grid gap-3 border border-edge p-4">
        <legend className="px-2 font-mono text-[10px] uppercase tracking-wide-mc text-aqua">Supplied evidence references</legend>
        <p className="text-[11px] leading-relaxed text-dim">Enter source records; the system does not generate indicators. Fire references must resolve to stored FireObservation detections. Other references require reviewer authentication.</p>
        {draft.evidence.map((item, index) => (
          <div key={index} className="grid gap-3 border-l-2 border-aqua/40 pl-3 sm:grid-cols-2 lg:grid-cols-6">
            <Field label={`Evidence ${index + 1} kind`}>
              <Select value={item.kind} onValueChange={(value) => updateEvidence(index, { kind: value as EvidenceKind })}>
                <SelectTrigger aria-label={`Evidence ${index + 1} kind`}><SelectValue /></SelectTrigger>
                <SelectContent>{EVIDENCE_KINDS.map((kind) => <SelectItem key={kind} value={kind}>{kind.replaceAll('_', ' ')}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Source"><Input aria-label={`Evidence ${index + 1} source`} required maxLength={160} value={item.source} onChange={(event) => updateEvidence(index, { source: event.target.value })} /></Field>
            <Field label="Reference ID"><Input aria-label={`Evidence ${index + 1} reference`} required maxLength={500} value={item.reference} onChange={(event) => updateEvidence(index, { reference: event.target.value })} /></Field>
            <Field label="Observed at"><Input aria-label={`Evidence ${index + 1} observed at`} type="datetime-local" required value={item.observedAt} onChange={(event) => updateEvidence(index, { observedAt: event.target.value })} /></Field>
            <Field label="HTTP(S) link"><Input aria-label={`Evidence ${index + 1} link`} type="url" value={item.uri} onChange={(event) => updateEvidence(index, { uri: event.target.value })} /></Field>
            <div className="flex items-end">
              <Button type="button" variant="outline" aria-label={`Remove evidence ${index + 1}`} disabled={draft.evidence.length === 1} onClick={() => setDraft((current) => ({ ...current, evidence: current.evidence.filter((_, i) => i !== index) }))}><X className="mr-1 h-3.5 w-3.5" />Remove</Button>
            </div>
            <Field label="Evidence note" className="sm:col-span-2 lg:col-span-6"><Input aria-label={`Evidence ${index + 1} note`} maxLength={1000} value={item.note} onChange={(event) => updateEvidence(index, { note: event.target.value })} /></Field>
          </div>
        ))}
        <Button type="button" variant="outline" className="w-fit" onClick={() => setDraft((current) => ({ ...current, evidence: [...current.evidence, emptyEvidence()] }))}><Plus className="mr-1 h-3.5 w-3.5" />Add evidence reference</Button>
      </fieldset>

      <div className="grid gap-4 lg:grid-cols-2">
        <Field label="Limitations — one per line" hint="At least one explicit limitation is required."><Textarea aria-label="Assessment limitations" required value={draft.limitations} onChange={(event) => setDraft((current) => ({ ...current, limitations: event.target.value }))} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Confidence level">
            <Select value={draft.confidenceLevel} onValueChange={(value) => setDraft((current) => ({ ...current, confidenceLevel: value as AssessmentDraft['confidenceLevel'] }))}>
              <SelectTrigger aria-label="Confidence level"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="low">Low</SelectItem><SelectItem value="moderate">Moderate</SelectItem><SelectItem value="high">High</SelectItem></SelectContent>
            </Select>
          </Field>
          <Field label="Confidence score (0–1)"><Input aria-label="Confidence score" type="number" min="0" max="1" step="0.01" required value={draft.confidenceScore} onChange={(event) => setDraft((current) => ({ ...current, confidenceScore: event.target.value }))} /></Field>
          <Field label="Confidence rationale" className="sm:col-span-2"><Textarea aria-label="Confidence rationale" required maxLength={1000} value={draft.confidenceRationale} onChange={(event) => setDraft((current) => ({ ...current, confidenceRationale: event.target.value }))} /></Field>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>{pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : editing ? <Pencil className="mr-2 h-4 w-4" /> : <Plus className="mr-2 h-4 w-4" />}{editing ? 'Save draft' : 'Create evidence-backed draft'}</Button>
        {onCancel && <Button type="button" variant="outline" onClick={onCancel}>Cancel edit</Button>}
      </div>
    </form>
  );
}

function AlertPanel({ alert }: { alert: IntelligenceAlertRecord }) {
  return (
    <section aria-labelledby="alert-heading" className="mt-5 border-t border-edge pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 id="alert-heading" className="font-display text-sm font-bold uppercase tracking-wide-mc text-ink">Intelligence alert</h4>
        <StatusPill status={alert.status} />
      </div>
      <p className="mt-2 text-xs text-dim">Issued by <span className="font-mono text-ink">{alert.issuedByUserId}</span> · {new Date(alert.issuedAt).toISOString()}</p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-left text-xs">
          <caption className="sr-only">Provider delivery states for this alert</caption>
          <thead><tr className="border-y border-edge font-mono text-[9px] uppercase tracking-wide-mc text-faint"><th className="py-2 pr-3">Channel</th><th className="py-2 pr-3">Delivery state</th><th className="py-2 pr-3">Provider reference</th><th className="py-2 pr-3">Attempted</th><th className="py-2">Delivered / error</th></tr></thead>
          <tbody>{alert.deliveries.map((delivery) => <tr key={delivery.id} className="border-b border-edge/60"><td className="py-2 pr-3 text-ink">{delivery.channel}</td><td className="py-2 pr-3 text-dim" aria-label={`Delivery status: ${DELIVERY_LABELS[delivery.status]}`}>{DELIVERY_LABELS[delivery.status]}</td><td className="py-2 pr-3 font-mono text-faint">{delivery.providerRef ?? 'Not recorded'}</td><td className="py-2 pr-3 text-faint">{delivery.attemptedAt ? new Date(delivery.attemptedAt).toISOString() : 'Not attempted'}</td><td className="py-2 text-faint">{delivery.error ?? (delivery.deliveredAt ? new Date(delivery.deliveredAt).toISOString() : 'Not confirmed')}</td></tr>)}</tbody>
        </table>
      </div>
      <div className="mt-3 border border-edge bg-panel-2/40 p-3 text-xs leading-relaxed text-dim" role="note">
        Delivery states are distinct provider facts. This view never marks a delivery accepted, delivered, or failed.
      </div>
      <div className="mt-3 text-xs" aria-live="polite">
        {alert.acknowledgedAt
          ? <span className="text-signal"><CheckCircle2 className="mr-1 inline h-3.5 w-3.5" aria-hidden />Acknowledged by <span className="font-mono">{alert.acknowledgedByUserId}</span> at {new Date(alert.acknowledgedAt).toISOString()}</span>
          : <span className="text-faint">Acknowledgement: not recorded. An authenticated tenant actor must acknowledge this alert.</span>}
      </div>
    </section>
  );
}

function AssessmentDetail({
  assessment,
  canReview,
  authenticated,
  pendingAction,
  onAction,
}: {
  assessment: HazardAssessmentRecord;
  canReview: boolean;
  authenticated: boolean;
  pendingAction: string | null;
  onAction: (action: string, body?: Record<string, unknown>) => void;
}) {
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [channels, setChannels] = useState<AlertChannel[]>(['in_app']);
  const alert = assessment.alerts?.[0];
  return (
    <div>
      <Lifecycle status={assessment.status} />
      <p className="mt-3 text-sm font-semibold text-ink" role="status">{STATUS_LABELS[assessment.status]}</p>
      <dl className="mt-4 grid gap-x-5 gap-y-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
        <div><dt className="font-mono text-[9px] uppercase tracking-wide-mc text-faint">Severity</dt><dd className="mt-1 uppercase text-caution">{assessment.severity}</dd></div>
        <div><dt className="font-mono text-[9px] uppercase tracking-wide-mc text-faint">Method</dt><dd className="mt-1 font-mono text-ink">{assessment.methodVersion}</dd></div>
        <div><dt className="font-mono text-[9px] uppercase tracking-wide-mc text-faint">Reviewer</dt><dd className="mt-1 break-all font-mono text-ink">{assessment.reviewerId ?? 'Not assigned'}</dd></div>
        <div><dt className="font-mono text-[9px] uppercase tracking-wide-mc text-faint">Published</dt><dd className="mt-1 text-dim">{assessment.publishedAt ? new Date(assessment.publishedAt).toISOString() : 'Not published'}</dd></div>
        <div><dt className="font-mono text-[9px] uppercase tracking-wide-mc text-faint">Confidence</dt><dd className="mt-1 text-ink">{assessment.confidence.level} · {assessment.confidence.score.toFixed(2)}</dd></div>
        <div><dt className="font-mono text-[9px] uppercase tracking-wide-mc text-faint">Location</dt><dd className="mt-1 font-mono text-ink">{assessment.latitude}, {assessment.longitude}</dd></div>
        <div><dt className="font-mono text-[9px] uppercase tracking-wide-mc text-faint">Version</dt><dd className="mt-1 font-mono text-ink">{assessment.version}</dd></div>
        <div><dt className="font-mono text-[9px] uppercase tracking-wide-mc text-faint">Evidence</dt><dd className="mt-1 text-ink">{assessment.evidence.length} supplied reference(s)</dd></div>
      </dl>

      <section aria-labelledby="evidence-heading" className="mt-5 border-t border-edge pt-4">
        <h4 id="evidence-heading" className="font-display text-sm font-bold uppercase tracking-wide-mc text-ink">Evidence dossier</h4>
        <ul className="mt-3 grid gap-2">{assessment.evidence.map((item, index) => <li key={`${item.reference}-${index}`} className="border border-edge bg-panel-2/40 p-3"><div className="flex flex-wrap items-center gap-2"><span className="font-mono text-[9px] uppercase tracking-wide-mc text-aqua">{item.kind.replaceAll('_', ' ')}</span><span className="break-all font-mono text-xs text-ink">{item.reference}</span></div><p className="mt-1 text-xs text-dim">{item.source} · observed {new Date(item.observedAt).toISOString()}</p>{item.uri && <a href={item.uri} target="_blank" rel="noreferrer" className="mt-1 inline-block break-all text-xs text-aqua underline underline-offset-4">Open supplied source</a>}{item.note && <p className="mt-1 text-xs text-faint">{item.note}</p>}</li>)}</ul>
      </section>
      <section aria-labelledby="limitations-heading" className="mt-5 border-t border-edge pt-4">
        <h4 id="limitations-heading" className="font-display text-sm font-bold uppercase tracking-wide-mc text-ink">Limitations & confidence</h4>
        <ul className="mt-2 list-disc pl-5 text-xs leading-relaxed text-dim">{assessment.limitations.map((limitation) => <li key={limitation}>{limitation}</li>)}</ul>
        <p className="mt-3 border-l-2 border-caution/50 pl-3 text-xs leading-relaxed text-dim">{assessment.confidence.rationale}</p>
      </section>
      {alert && <AlertPanel alert={alert} />}

      <section aria-labelledby="actions-heading" className="mt-5 border-t border-edge pt-4">
        <h4 id="actions-heading" className="font-display text-sm font-bold uppercase tracking-wide-mc text-ink">Controlled actions</h4>
        {!canReview && <p role="status" className="mt-2 text-xs text-faint">Review, publication, issuance, provider-event recording and closure require the hazard.review permission.</p>}
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          {assessment.status === 'draft' && <Field label="Review note"><Textarea aria-label="Review note" maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} /></Field>}
          {assessment.status === 'review' && <Field label="Publication note (optional)"><Textarea aria-label="Publication note" maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} /></Field>}
          {assessment.status === 'published' && !alert && <fieldset className="border border-edge p-3"><legend className="px-1 font-mono text-[9px] uppercase tracking-wide-mc text-faint">Issue alert — pending deliveries only</legend><div className="flex flex-wrap gap-3">{ALERT_CHANNELS.map((channel) => <label key={channel} className="flex min-h-8 items-center gap-2 text-xs text-dim"><input type="checkbox" checked={channels.includes(channel)} onChange={(event) => setChannels((current) => event.target.checked ? [...current, channel] : current.filter((item) => item !== channel))} />{channel.replaceAll('_', ' ')}</label>)}</div></fieldset>}
          {alert && alert.status !== 'closed' && <Field label="Closure reason"><Textarea aria-label="Closure reason" maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} /></Field>}
          {assessment.status === 'published' && !alert && <Field label="Assessment closure reason"><Textarea aria-label="Assessment closure reason" maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} /></Field>}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {assessment.status === 'draft' && <Button disabled={!canReview || !note.trim() || pendingAction !== null} onClick={() => onAction('review', { note })}><ClipboardCheck className="mr-2 h-4 w-4" />Submit for review</Button>}
          {assessment.status === 'review' && <Button disabled={!canReview || pendingAction !== null} onClick={() => onAction('publish', note.trim() ? { note } : {})}><ShieldCheck className="mr-2 h-4 w-4" />Publish reviewed assessment</Button>}
          {assessment.status === 'published' && !alert && <Button disabled={!canReview || channels.length === 0 || pendingAction !== null} onClick={() => onAction('issue', { assessmentId: assessment.id, channels })}><Send className="mr-2 h-4 w-4" />Issue alert</Button>}
          {assessment.status === 'published' && !alert && <Button variant="outline" disabled={!canReview || !reason.trim() || pendingAction !== null} onClick={() => onAction('close-assessment', { reason })}><X className="mr-2 h-4 w-4" />Close assessment</Button>}
          {alert && ['issued', 'delivered'].includes(alert.status) && <Button variant="outline" disabled={!authenticated || pendingAction !== null} onClick={() => onAction('acknowledge', {})}><Check className="mr-2 h-4 w-4" />Acknowledge as signed-in actor</Button>}
          {alert && alert.status !== 'closed' && <Button variant="outline" disabled={!canReview || !reason.trim() || pendingAction !== null} onClick={() => onAction('close', { reason })}><X className="mr-2 h-4 w-4" />Close alert</Button>}
          {pendingAction && <span role="status" className="inline-flex items-center gap-2 text-xs text-faint"><Loader2 className="h-3.5 w-3.5 animate-spin" />{pendingAction}…</span>}
        </div>
      </section>
    </div>
  );
}

export function HazardsView() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const capabilities = useCapabilities();
  const canReview = capabilities.data?.permissions.includes('hazard.review') === true;
  const authenticated = capabilities.data?.authenticated === true;
  const [statusFilter, setStatusFilter] = useState<'all' | AssessmentStatus>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<AssessmentDraft>(emptyDraft);
  const [pendingAction, setPendingAction] = useState<string | null>(null);

  const assessments = useQuery({
    queryKey: ['hazards', statusFilter],
    queryFn: () => request<AssessmentListResponse>(`/api/v1/hazards${statusFilter === 'all' ? '' : `?status=${statusFilter}`}`),
    refetchInterval: 30_000,
    retry: 1,
  });
  const detail = useQuery({
    queryKey: ['hazard-assessment', selectedId],
    queryFn: () => request<{ assessment: HazardAssessmentRecord }>(`/api/v1/hazards/${selectedId}`),
    enabled: selectedId !== null,
    refetchInterval: 30_000,
    retry: 1,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['hazards'] });
    void queryClient.invalidateQueries({ queryKey: ['hazard-assessment', selectedId] });
  };
  const showError = (error: unknown) => toast({
    title: 'Hazard workflow request failed',
    description: error instanceof ApiRequestError ? error.message : 'Unexpected request error',
    variant: 'destructive',
  });

  const save = useMutation({
    mutationFn: () => request<{ assessment: HazardAssessmentRecord }>(editingId ? `/api/v1/hazards/${editingId}` : '/api/v1/hazards', {
      method: editingId ? 'PATCH' : 'POST',
      body: JSON.stringify(payloadFromDraft(draft)),
    }),
    onSuccess: () => {
      toast({ title: editingId ? 'Draft updated' : 'Evidence-backed draft created', description: 'The assessment remains a draft until an authorized reviewer submits and publishes it.' });
      setDraft(emptyDraft());
      setEditingId(null);
      invalidate();
    },
    onError: showError,
  });
  const remove = useMutation({
    mutationFn: (id: string) => request<{ deleted: boolean }>(`/api/v1/hazards/${id}`, { method: 'DELETE' }),
    onSuccess: (_data, id) => {
      if (selectedId === id) setSelectedId(null);
      toast({ title: 'Draft deleted' });
      invalidate();
    },
    onError: showError,
  });
  const action = useMutation({
    mutationFn: async ({ name, body }: { name: string; body: Record<string, unknown> }) => {
      const alertId = detail.data?.assessment.alerts?.[0]?.id;
      const path = name === 'issue'
        ? '/api/v1/alerts'
        : name === 'close-assessment'
          ? `/api/v1/hazards/${selectedId}/close`
          : name === 'acknowledge' || name === 'close'
          ? `/api/v1/alerts/${alertId}/${name}`
          : `/api/v1/hazards/${selectedId}/${name}`;
      return request<{ assessment?: HazardAssessmentRecord; alert?: IntelligenceAlertRecord }>(path, { method: 'POST', body: JSON.stringify(body) });
    },
    onMutate: ({ name }) => setPendingAction(name),
    onSettled: () => setPendingAction(null),
    onSuccess: (_data, { name }) => {
      toast({ title: name === 'issue' ? 'Alert issued with pending deliveries' : `${name} completed`, description: name === 'publish' ? 'Publication was an explicit authorized action.' : undefined });
      invalidate();
    },
    onError: showError,
  });

  const selected = detail.data?.assessment;
  const rows = assessments.data?.assessments ?? [];
  return (
    <div className="grid gap-6">
      <SectionHeader
        kicker="Evidence / review / consequence"
        title="Hazard assessment & alert lifecycle"
        description="Evidence-backed assessments move from draft to review to explicit publication. Fire detections remain detections until reviewed. Alerts and provider deliveries retain separate, non-simulated states."
        actions={<Button onClick={() => { setEditingId(null); setDraft(emptyDraft()); document.getElementById('assessment-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}><Plus className="mr-2 h-4 w-4" />New assessment</Button>}
      />

      <div className="grid gap-3 sm:grid-cols-3" aria-label="Hazard workflow summary">
        <HudPanel><p className="font-mono text-[9px] uppercase tracking-wide-mc text-faint">Visible assessments</p><p className="telemetry mt-2 text-2xl text-ink">{rows.length}</p></HudPanel>
        <HudPanel><p className="font-mono text-[9px] uppercase tracking-wide-mc text-faint">Awaiting review</p><p className="telemetry mt-2 text-2xl text-caution">{rows.filter((row) => row.status === 'draft' || row.status === 'review').length}</p></HudPanel>
        <HudPanel><p className="font-mono text-[9px] uppercase tracking-wide-mc text-faint">Published</p><p className="telemetry mt-2 text-2xl text-signal">{rows.filter((row) => row.status === 'published').length}</p></HudPanel>
      </div>

      <HudPanel id="assessment-editor" className="scroll-mt-24">
        <div className="mb-4 flex items-center justify-between gap-3"><h3 className="font-display text-base font-bold uppercase tracking-wide-mc text-ink">{editingId ? 'Edit draft assessment' : 'Create from supplied evidence'}</h3><FileSearch className="h-5 w-5 text-aqua" aria-hidden /></div>
        {!canReview ? <p role="status" className="text-xs text-faint">Assessment authoring and review require an authenticated account or organization role with hazard.review.</p> : <AssessmentEditor draft={draft} setDraft={setDraft} editing={editingId !== null} pending={save.isPending} onSubmit={() => save.mutate()} onCancel={editingId ? () => { setEditingId(null); setDraft(emptyDraft()); } : undefined} />}
      </HudPanel>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(300px,0.8fr)_minmax(0,1.5fr)]">
        <section aria-labelledby="assessment-list-heading">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 id="assessment-list-heading" className="font-display text-base font-bold uppercase tracking-wide-mc text-ink">Assessment register</h3><Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as typeof statusFilter)}><SelectTrigger className="w-40" aria-label="Filter assessment status"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem>{ASSESSMENT_STATUSES.map((status) => <SelectItem key={status} value={status}>{status}</SelectItem>)}</SelectContent></Select></div>
          <QueryState isLoading={assessments.isLoading} isError={assessments.isError} error={assessments.error} onRetry={() => void assessments.refetch()} isEmpty={rows.length === 0} label="Hazard assessments" empty={<EmptyState label="Hazard assessments" hint="Create a draft from supplied evidence references. No hazard indicators are generated automatically." />}>
            <ul className="grid gap-2" aria-label="Hazard assessments">{rows.map((row) => <li key={row.id}><button type="button" aria-pressed={selectedId === row.id} onClick={() => setSelectedId(row.id)} className={cn('hud hud-calm w-full p-4 text-left transition-colors hover:border-aqua/50 focus-visible:outline-2 focus-visible:outline-offset-2', selectedId === row.id && 'border-aqua/60 bg-aqua/5')}><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="font-mono text-[9px] uppercase tracking-wide-mc text-aqua">{row.hazardType.replaceAll('_', ' ')}</p><p className="mt-1 break-all font-mono text-xs text-ink">{row.id}</p></div><ChevronRight className="h-4 w-4 shrink-0 text-faint" aria-hidden /></div><div className="mt-3 flex flex-wrap items-center gap-2"><StatusPill status={row.status} pulse={false} /><span className="font-mono text-[10px] uppercase text-caution">{row.severity}</span></div><p className="mt-2 text-[11px] text-faint" aria-label={`Assessment status: ${STATUS_LABELS[row.status]}`}>{STATUS_LABELS[row.status]}</p></button></li>)}</ul>
          </QueryState>
        </section>

        <HudPanel aria-live="polite">
          {!selectedId ? <EmptyState label="Assessment detail" hint="Select an assessment to inspect its evidence, reviewer, lifecycle, alerts, delivery states and acknowledgement." /> : <QueryState isLoading={detail.isLoading} isError={detail.isError} error={detail.error} onRetry={() => void detail.refetch()} label="Assessment detail">{selected && <><div className="mb-4 flex flex-wrap items-start justify-between gap-3"><div><p className="font-mono text-[10px] uppercase tracking-wide-mc text-aqua">{selected.hazardType.replaceAll('_', ' ')}</p><h3 className="mt-1 break-all font-mono text-sm text-ink">{selected.id}</h3></div><div className="flex gap-2">{selected.status === 'draft' && canReview && <><Button variant="outline" size="sm" onClick={() => { setEditingId(selected.id); setDraft(draftFromAssessment(selected)); document.getElementById('assessment-editor')?.scrollIntoView({ behavior: 'smooth' }); }}><Pencil className="mr-1 h-3.5 w-3.5" />Edit</Button><Button variant="outline" size="sm" disabled={remove.isPending} onClick={() => remove.mutate(selected.id)}><Trash2 className="mr-1 h-3.5 w-3.5" />Delete draft</Button></>}</div></div><AssessmentDetail assessment={selected} canReview={canReview} authenticated={authenticated} pendingAction={pendingAction} onAction={(name, body = {}) => action.mutate({ name, body })} /></>}</QueryState>}
        </HudPanel>
      </div>
      <p className="flex items-start gap-2 border border-caution/30 bg-caution/5 p-3 text-xs leading-relaxed text-dim" role="note"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-caution" aria-hidden />No automated high-consequence publication, aid allocation, famine declaration, veterinary diagnosis or potable-water claim is performed here. Provider delivery states are never advanced by this interface.</p>
    </div>
  );
}
