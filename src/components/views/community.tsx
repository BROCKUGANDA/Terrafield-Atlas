'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardCheck, FilePlus2, MapPin, ShieldCheck } from 'lucide-react';
import { request, ApiRequestError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { HudPanel, SectionHeader, StatusPill } from '@/components/ui-mc/kit';
import { EmptyState, FaultPanel, QueryState } from '@/components/system/query-state';

const CATEGORIES = ['crop_damage', 'flood', 'drought', 'fire', 'pest', 'water', 'health', 'infrastructure', 'other'];
const REVIEW_STATUSES = ['PROCESSING', 'NEEDS_CLARIFICATION', 'UNDER_REVIEW', 'VERIFIED', 'PARTIALLY_VERIFIED', 'REJECTED', 'ARCHIVED'];
type Report = {
  id: string; ownerId?: string | null; category: string; description: string; latitude: number | null; longitude: number | null;
  locationPrecision: string; observedAt: string; visibility: string; status: string; createdAt: string;
  version?: number; consentAt?: string | null; publicConsentWithdrawnAt?: string | null; verificationRationale?: string | null; duplicateOfId?: string | null;
  locationRedacted?: boolean; attachments?: Attachment[]; duplicateOf?: { id: string; status: string } | null;
};
type Attachment = { id: string; filename: string; contentType: string; bytes: number; sha256: string; scanStatus: string; createdAt: string };
type Audit = { id: string; action: string; detail: string | null; actor: string; createdAt: string };
type ReportDetail = { report: Report; history: Audit[]; canWithdrawPublicConsent?: boolean };
type Capabilities = { permissions: string[] };

const post = <T,>(path: string, body: unknown) => request<T>(path, { method: 'POST', body: JSON.stringify(body) });
const errorText = (error: unknown) => error instanceof ApiRequestError ? error.message : 'The request could not be completed.';

export function CommunityView() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ category: 'flood', description: '', latitude: '-0.28', longitude: '36.07', locationPrecision: 'approximate', observedAt: '', visibility: 'private', publicConsent: false });
  const [review, setReview] = useState({ status: 'UNDER_REVIEW', rationale: '' });
  const [duplicateOfId, setDuplicateOfId] = useState('');
  const [duplicateRationale, setDuplicateRationale] = useState('');
  const [notice, setNotice] = useState('');
  const [attachmentForm, setAttachmentForm] = useState({ filename: '', contentType: 'text/plain', bytes: '1', sha256: '', storageRef: '' });

  const capabilities = useQuery({ queryKey: ['community-capabilities'], queryFn: () => request<Capabilities>('/api/v1/account/capabilities'), retry: 1 });
  const reports = useQuery({ queryKey: ['community-reports'], queryFn: () => request<{ reports: Report[] }>('/api/v1/community/reports?limit=100'), retry: 1 });
  const detail = useQuery({ queryKey: ['community-report', selectedId], queryFn: () => request<ReportDetail>(`/api/v1/community/reports/${selectedId}`), enabled: selectedId !== null, retry: 1 });
  const permissions = capabilities.data?.permissions ?? [];
  const current = detail.data?.report;
  const canCreate = permissions.includes('community.write');
  const canWrite = canCreate && (!current || current.ownerId !== undefined);
  const canReview = permissions.includes('community.review') && (!current || current.ownerId !== undefined);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['community-reports'] });
    void queryClient.invalidateQueries({ queryKey: ['community-report', selectedId] });
  };
  const create = useMutation({ mutationFn: () => post<{ report: Report }>('/api/v1/community/reports', { ...form, latitude: Number(form.latitude), longitude: Number(form.longitude), observedAt: new Date(form.observedAt).toISOString() }), onSuccess: () => { setCreating(false); setForm({ ...form, description: '' }); setNotice('Report draft created.'); invalidate(); }, onError: (error) => setNotice(errorText(error)) });
  const submit = useMutation({ mutationFn: () => post<{ report: Report }>(`/api/v1/community/reports/${selectedId}/submit`, { expectedVersion: current?.version }), onSuccess: () => { setNotice('Report submitted for human review.'); invalidate(); }, onError: (error) => setNotice(errorText(error)) });
  const reviewReport = useMutation({ mutationFn: () => post<{ report: Report }>(`/api/v1/community/reports/${selectedId}/review`, { ...review, expectedVersion: current?.version }), onSuccess: () => { setReview({ ...review, rationale: '' }); setNotice('Human review decision recorded.'); invalidate(); }, onError: (error) => setNotice(errorText(error)) });
  const duplicate = useMutation({ mutationFn: () => post<{ report: Report }>(`/api/v1/community/reports/${selectedId}/duplicate`, { expectedVersion: current?.version, duplicateOfId, rationale: duplicateRationale }), onSuccess: () => { setDuplicateOfId(''); setDuplicateRationale(''); setNotice('Report marked as a duplicate.'); invalidate(); }, onError: (error) => setNotice(errorText(error)) });
  const registerAttachment = useMutation({ mutationFn: () => post<{ attachment: Attachment }>(`/api/v1/community/reports/${selectedId}/attachments`, { ...attachmentForm, bytes: Number(attachmentForm.bytes) }), onSuccess: () => { setAttachmentForm({ filename: '', contentType: 'text/plain', bytes: '1', sha256: '', storageRef: '' }); setNotice('Attachment metadata registered; malware scanning is pending.'); invalidate(); }, onError: (error) => setNotice(errorText(error)) });
  const withdrawConsent = useMutation({ mutationFn: () => post<{ report: Report; publicExposureRemoved: boolean }>(`/api/v1/community/reports/${selectedId}/consent/withdraw`, { expectedVersion: current?.version }), onSuccess: () => { setNotice('Public consent withdrawn. The report is now private.'); invalidate(); }, onError: (error) => setNotice(errorText(error)) });

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <SectionHeader kicker="Community reporting · consent-first evidence" title="Community Reports" description="Capture local observations, protect precise locations, and route every verification decision through an accountable human reviewer." actions={canCreate ? <Button onClick={() => setCreating((value) => !value)} className="h-9 font-mono text-xs uppercase tracking-wide-mc"><FilePlus2 className="h-3.5 w-3.5" /> New report</Button> : undefined} />
      <p className="border-l-2 border-signal bg-panel px-4 py-3 text-xs leading-relaxed text-dim">No automated verification, diagnosis, or aid allocation occurs here. Review outcomes and rationales are recorded as human decisions.</p>
      {notice && <p role="status" aria-live="polite" className="text-xs text-signal">{notice}</p>}

      {creating && canCreate && (
        <HudPanel calm className="grid gap-4 p-4">
          <h3 className="font-display text-sm font-semibold uppercase tracking-wide-mc text-ink">New observation</h3>
          <div className="grid gap-3 md:grid-cols-2">
            <Label className="grid gap-1 text-xs text-dim">Category<Select value={form.category} onValueChange={(category) => setForm({ ...form, category })}><SelectTrigger className="border-edge bg-panel text-ink"><SelectValue /></SelectTrigger><SelectContent>{CATEGORIES.map((category) => <SelectItem key={category} value={category}>{category.replaceAll('_', ' ')}</SelectItem>)}</SelectContent></Select></Label>
            <Label className="grid gap-1 text-xs text-dim">Observed at<input type="datetime-local" required value={form.observedAt} onChange={(event) => setForm({ ...form, observedAt: event.target.value })} className="h-9 rounded-md border border-edge bg-panel px-3 text-sm text-ink" /></Label>
          </div>
          <Label className="grid gap-1 text-xs text-dim">What was observed?<Textarea required minLength={10} maxLength={5000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className="border-edge bg-panel text-ink" placeholder="Describe the observed impact without naming private individuals." /></Label>
          <fieldset className="grid gap-3 md:grid-cols-3"><legend className="mb-2 text-xs text-dim">Location and precision</legend>
            <Label className="grid gap-1 text-xs text-dim">Latitude<Input required type="number" step="any" min="-90" max="90" value={form.latitude} onChange={(event) => setForm({ ...form, latitude: event.target.value })} className="border-edge bg-panel text-ink" /></Label>
            <Label className="grid gap-1 text-xs text-dim">Longitude<Input required type="number" step="any" min="-180" max="180" value={form.longitude} onChange={(event) => setForm({ ...form, longitude: event.target.value })} className="border-edge bg-panel text-ink" /></Label>
            <Label className="grid gap-1 text-xs text-dim">Precision<Select value={form.locationPrecision} onValueChange={(locationPrecision) => setForm({ ...form, locationPrecision })}><SelectTrigger className="border-edge bg-panel text-ink"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="exact">Exact</SelectItem><SelectItem value="approximate">Approximate</SelectItem><SelectItem value="admin_area">Administrative area</SelectItem></SelectContent></Select></Label>
          </fieldset>
          <div className="grid gap-3 md:grid-cols-2">
            <Label className="grid gap-1 text-xs text-dim">Visibility<Select value={form.visibility} onValueChange={(visibility) => setForm({ ...form, visibility, publicConsent: visibility === 'private' ? false : form.publicConsent })}><SelectTrigger className="border-edge bg-panel text-ink"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="private">Private to workspace</SelectItem><SelectItem value="public">Public after submission</SelectItem></SelectContent></Select></Label>
            {form.visibility === 'public' && <label className="flex items-start gap-2 border border-edge bg-panel p-3 text-xs leading-relaxed text-dim"><input type="checkbox" checked={form.publicConsent} onChange={(event) => setForm({ ...form, publicConsent: event.target.checked })} className="mt-0.5 accent-[var(--signal)]" />I explicitly consent to publishing this report. Exact coordinates are public only when exact precision is selected.</label>}
          </div>
          <Button type="button" onClick={() => create.mutate()} disabled={create.isPending || form.description.trim().length < 10 || !form.latitude || !form.longitude || !form.observedAt || (form.visibility === 'public' && !form.publicConsent)} className="w-fit font-mono text-xs uppercase tracking-wide-mc">{create.isPending ? 'Creating…' : 'Create report draft'}</Button>
        </HudPanel>
      )}

      <QueryState isLoading={reports.isLoading} isError={reports.isError} error={reports.error} onRetry={() => reports.refetch()} label="Community reports" isEmpty={(reports.data?.reports.length ?? 0) === 0} empty={<EmptyState label="No community reports" hint="Reports submitted by your workspace and explicitly public reports will appear here." />}>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <HudPanel calm className="overflow-hidden"><div className="mc-table max-h-[36rem] overflow-auto"><table className="w-full"><thead><tr><th>Observation</th><th>Status</th><th>Location</th></tr></thead><tbody>
            {reports.data?.reports.map((report) => <tr key={report.id} className={`border-b border-edge/60 last:border-0 ${selectedId === report.id ? 'bg-panel' : ''}`}><td className="px-2 py-3"><button type="button" onClick={() => { setSelectedId(report.id); setNotice(''); }} className="text-left text-ink hover:text-signal"><span className="block text-sm">{report.category.replaceAll('_', ' ')}</span><span className="telemetry text-[10px] text-faint">{new Date(report.observedAt).toLocaleString()}</span></button></td><td><StatusPill status={report.status} pulse={false} /></td><td className="text-[11px] text-dim">{report.locationRedacted ? 'Redacted' : report.latitude === null ? 'Not public' : `${report.latitude.toFixed(3)}, ${report.longitude?.toFixed(3)}`}<span className="block text-faint">{report.locationPrecision.replaceAll('_', ' ')}</span></td></tr>)}
          </tbody></table></div></HudPanel>
          <HudPanel calm className="p-4">
            {!selectedId ? <EmptyState label="Select a report" hint="Open an observation to review its consent, attachments, and audit history." /> : <QueryState isLoading={detail.isLoading} isError={detail.isError} error={detail.error} onRetry={() => detail.refetch()} label="Report detail" isEmpty={!detail.data} empty={<EmptyState label="Report unavailable" hint="The report may not be visible in this workspace." />}>
              {current && <div className="grid gap-4">
                <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-display text-lg font-bold uppercase text-ink">{current.category.replaceAll('_', ' ')}</p><p className="text-xs text-faint">{current.visibility} · {current.ownerId === undefined ? 'public view · publication consent recorded' : `v${current.version} · ${current.publicConsentWithdrawnAt ? 'public consent withdrawn' : current.visibility === 'public' ? 'public consent active' : 'no public consent'}`}</p></div><StatusPill status={current.status} pulse={false} /></div>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-dim">{current.description}</p>
                <div className="flex items-center gap-2 border border-edge p-3 text-xs text-dim"><MapPin className="h-4 w-4 text-signal" /><span>{current.locationRedacted ? 'Precise location withheld from public view.' : current.latitude === null ? 'Location is not publicly visible.' : `${current.locationPrecision.replaceAll('_', ' ')} location: ${current.latitude}, ${current.longitude}${current.ownerId === undefined ? ' (public consent recorded)' : ' (workspace only)'}`}</span></div>
                {detail.data?.canWithdrawPublicConsent && current.visibility === 'public' && !current.publicConsentWithdrawnAt && <Button variant="outline" onClick={() => withdrawConsent.mutate()} disabled={withdrawConsent.isPending} className="w-fit font-mono text-xs uppercase tracking-wide-mc">{withdrawConsent.isPending ? 'Withdrawing consent…' : 'Withdraw public consent'}</Button>}
                {current.verificationRationale && <div className="border-l-2 border-caution pl-3 text-xs text-dim"><strong className="text-ink">Review rationale:</strong> {current.verificationRationale}</div>}
                {current.attachments && <section><h3 className="mb-2 font-mono text-[10px] uppercase tracking-wide-mc text-faint">Attachment metadata</h3>{current.attachments.length === 0 ? <p className="text-xs text-faint">No attachments registered.</p> : <ul className="grid gap-2">{current.attachments.map((file) => <li key={file.id} className="flex items-center justify-between gap-3 border border-edge p-2 text-xs"><span className="text-dim">{file.filename}<span className="block text-faint">{(file.bytes / 1024).toFixed(1)} KB · {file.contentType}</span></span><StatusPill status={file.scanStatus} pulse={false} /></li>)}</ul>}</section>}
                {canWrite && ['DRAFT', 'NEEDS_CLARIFICATION'].includes(current.status) && <form onSubmit={(event) => { event.preventDefault(); registerAttachment.mutate(); }} className="grid gap-3 border-t border-edge pt-4"><h3 className="text-xs font-semibold text-ink">Register attachment metadata</h3><p className="text-[11px] text-faint">Metadata only. Files must be uploaded through an approved private storage workflow before their opaque storage reference is registered.</p><div className="grid gap-3 md:grid-cols-2"><Label className="grid gap-1 text-xs text-dim">Filename<Input required maxLength={255} value={attachmentForm.filename} onChange={(event) => setAttachmentForm({ ...attachmentForm, filename: event.target.value })} className="border-edge bg-panel text-ink" /></Label><Label className="grid gap-1 text-xs text-dim">Content type<Input required maxLength={120} value={attachmentForm.contentType} onChange={(event) => setAttachmentForm({ ...attachmentForm, contentType: event.target.value })} className="border-edge bg-panel text-ink" /></Label><Label className="grid gap-1 text-xs text-dim">Size in bytes<Input required type="number" min="1" max="26214400" value={attachmentForm.bytes} onChange={(event) => setAttachmentForm({ ...attachmentForm, bytes: event.target.value })} className="border-edge bg-panel text-ink" /></Label><Label className="grid gap-1 text-xs text-dim">SHA-256<Input required pattern="[A-Fa-f0-9]{64}" title="64 hexadecimal characters" value={attachmentForm.sha256} onChange={(event) => setAttachmentForm({ ...attachmentForm, sha256: event.target.value })} className="border-edge bg-panel text-ink" /></Label><Label className="grid gap-1 text-xs text-dim md:col-span-2">Private storage reference<Input required maxLength={500} value={attachmentForm.storageRef} onChange={(event) => setAttachmentForm({ ...attachmentForm, storageRef: event.target.value })} className="border-edge bg-panel text-ink" /></Label></div><Button type="submit" disabled={registerAttachment.isPending || !attachmentForm.filename || !/^[a-f0-9]{64}$/i.test(attachmentForm.sha256) || !attachmentForm.storageRef || Number(attachmentForm.bytes) < 1} className="w-fit font-mono text-[10px] uppercase tracking-wide-mc">{registerAttachment.isPending ? 'Registering…' : 'Register metadata'}</Button></form>}
                {canWrite && ['DRAFT', 'NEEDS_CLARIFICATION'].includes(current.status) && <Button onClick={() => submit.mutate()} disabled={submit.isPending} className="w-fit font-mono text-xs uppercase tracking-wide-mc"><ClipboardCheck className="h-3.5 w-3.5" />{submit.isPending ? 'Submitting…' : 'Submit for human review'}</Button>}
                {canReview && !['DRAFT', 'ARCHIVED'].includes(current.status) && <form onSubmit={(event) => { event.preventDefault(); reviewReport.mutate(); }} className="grid gap-3 border-t border-edge pt-4"><h3 className="flex items-center gap-2 text-xs font-semibold text-ink"><ShieldCheck className="h-4 w-4 text-signal" />Record human review</h3><Label className="grid gap-1 text-xs text-dim">Decision<Select value={review.status} onValueChange={(status) => setReview({ ...review, status })}><SelectTrigger className="border-edge bg-panel text-ink"><SelectValue /></SelectTrigger><SelectContent>{REVIEW_STATUSES.filter((status) => ['VERIFIED', 'PARTIALLY_VERIFIED', 'REJECTED', 'DUPLICATE'].includes(current.status) ? status === 'ARCHIVED' : status !== 'ARCHIVED').map((status) => <SelectItem key={status} value={status}>{status.replaceAll('_', ' ')}</SelectItem>)}</SelectContent></Select></Label><Label className="grid gap-1 text-xs text-dim">Rationale<Textarea required minLength={10} maxLength={2000} value={review.rationale} onChange={(event) => setReview({ ...review, rationale: event.target.value })} className="border-edge bg-panel text-ink" /></Label><Button type="submit" disabled={reviewReport.isPending || review.rationale.trim().length < 10} className="w-fit font-mono text-xs uppercase tracking-wide-mc">{reviewReport.isPending ? 'Recording…' : 'Record decision'}</Button></form>}
                {canReview && ['SUBMITTED', 'PROCESSING', 'NEEDS_CLARIFICATION', 'UNDER_REVIEW'].includes(current.status) && <form onSubmit={(event) => { event.preventDefault(); duplicate.mutate(); }} className="grid gap-3 border-t border-edge pt-4"><h3 className="text-xs font-semibold text-ink">Mark duplicate</h3><Label className="grid gap-1 text-xs text-dim">Original report ID<Input required value={duplicateOfId} onChange={(event) => setDuplicateOfId(event.target.value)} className="border-edge bg-panel text-ink" /></Label><Label className="grid gap-1 text-xs text-dim">Rationale<Textarea required minLength={10} value={duplicateRationale} onChange={(event) => setDuplicateRationale(event.target.value)} className="border-edge bg-panel text-ink" /></Label><Button type="submit" variant="outline" disabled={duplicate.isPending || !duplicateOfId || duplicateRationale.trim().length < 10} className="w-fit font-mono text-xs uppercase tracking-wide-mc">Mark duplicate</Button></form>}
                {detail.data?.history && <section><h3 className="mb-2 font-mono text-[10px] uppercase tracking-wide-mc text-faint">Audit history</h3>{detail.data.history.length === 0 ? <p className="text-xs text-faint">No audit entries.</p> : <ol className="grid gap-2">{detail.data.history.map((entry) => <li key={entry.id} className="border-l border-edge pl-3 text-xs text-dim"><span className="text-ink">{entry.action}</span><span className="block text-faint">{entry.actor} · {new Date(entry.createdAt).toLocaleString()}</span>{entry.detail && <span className="block">{entry.detail}</span>}</li>)}</ol>}</section>}
              </div>}
            </QueryState>}
          </HudPanel>
        </div>
      </QueryState>
      {capabilities.isError && <FaultPanel error={capabilities.error} onRetry={() => capabilities.refetch()} label="Permissions" />}
    </div>
  );
}
