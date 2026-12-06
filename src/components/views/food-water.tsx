'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, ShieldCheck } from 'lucide-react';
import { request } from '@/lib/api-client';
import { ApiRequestError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { HudPanel, SectionHeader, StatusPill } from '@/components/ui-mc/kit';
import { EmptyState, QueryState } from '@/components/system/query-state';
import { useToast } from '@/hooks/use-toast';
import type { FoodAssessmentRecord, WaterAssessmentRecord } from '@/lib/food-water/contracts';
import type { RestorationProjectRecord, RestorationStatus } from '@/lib/food-water/restoration';
import { useSession } from '@/components/state/store';
import { useCapabilities } from '@/components/system/capability-gate';

type FoodList = { assessments: FoodAssessmentRecord[]; count: number; nextCursor: string | null };
type WaterList = { assessments: WaterAssessmentRecord[]; count: number; nextCursor: string | null };
type RestorationList = { projects: RestorationProjectRecord[]; count: number; nextCursor: string | null };
type AssessmentAction = 'review' | 'publish' | 'close';

const inputClass = 'h-9 w-full rounded-md border border-edge bg-panel px-3 text-xs text-ink placeholder:text-faint focus:outline-none focus:ring-1 focus:ring-aqua';
const labelClass = 'grid gap-1.5 font-mono text-[10px] uppercase tracking-wide-mc text-faint';
const today = new Date().toISOString().slice(0, 10);
const yearStart = `${today.slice(0, 4)}-01-01`;

function identifiers(value: string): string[] {
  return [...new Set(value.split(/[\n,]+/).map((part) => part.trim()).filter(Boolean))];
}

function lines(value: string): string[] {
  return value.split('\n').map((part) => part.trim()).filter(Boolean);
}

function errorMessage(error: unknown): string {
  return error instanceof ApiRequestError ? error.message : 'The request failed. No assessment state was changed.';
}

function AssessmentActions({ status, version, busy, canWrite, onAction }: {
  status: 'draft' | 'reviewed' | 'published' | 'closed';
  version: number;
  busy: boolean;
  canWrite: boolean;
  onAction: (action: AssessmentAction, reason?: string) => void;
}) {
  const [closeReason, setCloseReason] = useState('');
  if (!canWrite) {
    return <div className="flex flex-wrap items-center gap-2"><StatusPill status="read-only evidence" pulse={false} /><span className="font-mono text-[10px] text-faint">v{version}</span></div>;
  }
  return (
    <div className="flex flex-wrap gap-2">
      {status === 'draft' ? (
        <Button size="sm" variant="outline" disabled={busy} onClick={() => onAction('review')} className="font-mono text-[10px] uppercase tracking-wide-mc">
          <ShieldCheck className="mr-1.5 h-3.5 w-3.5" aria-hidden /> Record human review
        </Button>
      ) : null}
      {status === 'reviewed' ? (
        <Button size="sm" disabled={busy} onClick={() => onAction('publish')} className="font-mono text-[10px] uppercase tracking-wide-mc">
          Publish reviewed assessment
        </Button>
      ) : null}
      {status === 'published' ? <StatusPill status="human reviewed · published" pulse={false} className="border-signal/40 text-signal" /> : null}
      {status === 'published' ? (
        <span className="flex flex-wrap items-center gap-2">
          <textarea aria-label="Assessment closure reason" maxLength={1000} rows={1} value={closeReason} onChange={(event) => setCloseReason(event.target.value)} placeholder="Closure reason" className={`${inputClass} w-56`} />
          <Button size="sm" variant="outline" disabled={busy || !closeReason.trim()} onClick={() => onAction('close', closeReason.trim())} className="font-mono text-[10px] uppercase tracking-wide-mc">Close assessment</Button>
        </span>
      ) : null}
      {status === 'closed' ? <StatusPill status="closed" pulse={false} /> : null}
      <span className="self-center font-mono text-[10px] text-faint">v{version}</span>
    </div>
  );
}

function FoodAssessmentCard({ assessment, busy, canWrite, onAction }: {
  assessment: FoodAssessmentRecord;
  busy: boolean;
  canWrite: boolean;
  onAction: (action: AssessmentAction, reason?: string) => void;
}) {
  return (
    <HudPanel calm className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-wide-mc text-aqua">Food evidence · {assessment.region}</p>
          <h3 className="font-display text-base font-bold text-ink">{assessment.periodStart.slice(0, 10)} → {assessment.periodEnd.slice(0, 10)}</h3>
        </div>
        <StatusPill status={assessment.status} pulse={false} />
      </div>
      <AssessmentActions status={assessment.status} version={assessment.version} busy={busy} canWrite={canWrite} onAction={onAction} />
      <div className="grid gap-2 sm:grid-cols-3">
        <Metric label="Stored price rows" value={assessment.marketSummary.rowCount.toLocaleString()} />
        <Metric label="Segregated groups" value={assessment.marketSummary.aggregates.length.toLocaleString()} />
        <Metric label="Environmental records" value={assessment.environmentalSummary.rowCount.toLocaleString()} />
      </div>
      {assessment.marketSummary.aggregates.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="mc-table w-full min-w-[760px]">
            <caption className="sr-only">Market price aggregates segregated by market, commodity, unit and currency</caption>
            <thead><tr><th>Market</th><th>Commodity</th><th>Unit</th><th>Currency</th><th>Mean</th><th>Min</th><th>Max</th><th>Rows</th></tr></thead>
            <tbody>{assessment.marketSummary.aggregates.map((group) => (
              <tr key={group.key} className="border-b border-edge/60 last:border-0">
                <td className="px-2 py-1.5 text-ink">{group.marketName}</td>
                <td className="px-2 py-1.5">{group.commodityName}</td>
                <td className="px-2 py-1.5 text-aqua">{group.unit}</td>
                <td className="px-2 py-1.5 text-aqua">{group.currency}</td>
                <td className="telemetry px-2 py-1.5">{group.mean.toLocaleString(undefined, { maximumFractionDigits: 4 })}</td>
                <td className="telemetry px-2 py-1.5">{group.minimum.toLocaleString()}</td>
                <td className="telemetry px-2 py-1.5">{group.maximum.toLocaleString()}</td>
                <td className="telemetry px-2 py-1.5">{group.observationCount}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : <EmptyState label="Market evidence" hint="No stored market rows match the exact country code or market name and period. The value is absent, not zero." />}
      {assessment.environmentalSummary.observations.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="mc-table w-full min-w-[620px]">
            <caption className="sr-only">Explicitly referenced environmental observations</caption>
            <thead><tr><th>Record</th><th>Variable</th><th>Observed</th><th>Value</th><th>Unit</th><th>Source</th></tr></thead>
            <tbody>{assessment.environmentalSummary.observations.map((observation) => (
              <tr key={observation.id} className="border-b border-edge/60 last:border-0">
                <td className="telemetry px-2 py-1.5">{observation.id}</td>
                <td className="px-2 py-1.5">{observation.variable}</td>
                <td className="telemetry px-2 py-1.5">{observation.obsDate.slice(0, 10)}</td>
                <td className="telemetry px-2 py-1.5">{observation.value}</td>
                <td className="px-2 py-1.5">{observation.unit}</td>
                <td className="px-2 py-1.5">{observation.sourceProvider} · {observation.datasetVersion}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : null}
      <Limitations items={assessment.limitations} />
    </HudPanel>
  );
}

function WaterAssessmentCard({ assessment, busy, canWrite, onAction }: {
  assessment: WaterAssessmentRecord;
  busy: boolean;
  canWrite: boolean;
  onAction: (action: AssessmentAction, reason?: string) => void;
}) {
  return (
    <HudPanel calm className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-wide-mc text-aqua">Water evidence · {assessment.region}</p>
          <h3 className="font-display text-base font-bold text-ink">{assessment.periodStart.slice(0, 10)} → {assessment.periodEnd.slice(0, 10)}</h3>
        </div>
        <StatusPill status={assessment.status} pulse={false} />
      </div>
      <AssessmentActions status={assessment.status} version={assessment.version} busy={busy} canWrite={canWrite} onAction={onAction} />
      <div className="grid gap-3 lg:grid-cols-2">
        <div>
          <h4 className="mb-2 font-mono text-[10px] uppercase tracking-wide-mc text-faint">Registered products</h4>
          {assessment.products.length > 0 ? <ul className="space-y-2">{assessment.products.map((product) => (
            <li key={product.id} className="rounded border border-edge/60 bg-panel/60 p-2 text-xs text-dim">
              <span className="text-ink">{product.datasetName}</span> · {product.productId}<br />
              <span className="font-mono text-[10px] text-faint">{product.provider} · {product.status} · {product.license}</span>
            </li>
          ))}</ul> : <p className="text-xs text-faint">No registered products.</p>}
        </div>
        <div>
          <h4 className="mb-2 font-mono text-[10px] uppercase tracking-wide-mc text-faint">Declared procedure</h4>
          <p className="text-xs text-ink">{assessment.procedure.method}</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-dim">{assessment.procedure.steps.map((step, index) => <li key={`${index}-${step}`}>{step}</li>)}</ol>
          {Object.keys(assessment.procedure.parameters).length > 0 ? <pre className="mt-2 overflow-x-auto rounded bg-black/20 p-2 font-mono text-[10px] text-faint">{JSON.stringify(assessment.procedure.parameters, null, 2)}</pre> : null}
        </div>
      </div>
      <p className="font-mono text-[10px] text-faint">Observation references: {assessment.observationIds.length > 0 ? assessment.observationIds.join(', ') : 'none selected'}</p>
      <Limitations items={assessment.limitations} />
    </HudPanel>
  );
}

function RestorationCard({ project, busy, outcome, onOutcomeChange, onTransition }: {
  project: RestorationProjectRecord;
  busy: boolean;
  outcome: string;
  onOutcomeChange: (value: string) => void;
  onTransition: (status: RestorationStatus, outcome?: string) => void;
}) {
  const nextStatus: RestorationStatus | null = project.status === 'proposed' ? 'active' : project.status === 'active' ? 'monitoring' : project.status === 'monitoring' ? 'completed' : null;
  return (
    <HudPanel calm className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="font-mono text-[10px] uppercase tracking-wide-mc text-aqua">{project.region}</p><h3 className="font-display text-base font-bold text-ink">{project.name}</h3></div>
        <StatusPill status={project.status} pulse={false} />
      </div>
      <p className="text-xs leading-relaxed text-dim">{project.description}</p>
      <div className="flex flex-wrap gap-4 font-mono text-[10px] text-faint">
        <span>Started {project.startedAt?.slice(0, 10) ?? '—'}</span>
        <span>Completed {project.completedAt?.slice(0, 10) ?? '—'}</span>
        <span>v{project.version}</span>
      </div>
      {project.outcome ? (
        <div className="rounded border border-edge/60 bg-panel/60 p-3">
          <p className="text-xs text-ink">{project.outcome.summary}</p>
          <p className="mt-1 font-mono text-[10px] text-faint">Observed {project.outcome.observedAt} · {project.outcome.metrics.length} recorded metrics · {project.outcome.evidenceIds.length} evidence references</p>
        </div>
      ) : null}
      {project.status === 'monitoring' && !project.outcome ? (
        <label className={labelClass}>Completion outcome summary
          <textarea value={outcome} onChange={(event) => onOutcomeChange(event.target.value)} rows={3} className={`${inputClass} h-auto py-2`} placeholder="Describe the measured outcome; do not infer unrecorded impact." />
        </label>
      ) : null}
      {nextStatus ? (
        <Button size="sm" variant="outline" disabled={busy || (nextStatus === 'completed' && !project.outcome && !outcome.trim())} onClick={() => onTransition(nextStatus, nextStatus === 'completed' ? outcome.trim() || undefined : undefined)} className="w-fit font-mono text-[10px] uppercase tracking-wide-mc">
          {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden /> : null} Advance to {nextStatus}
        </Button>
      ) : <p className="font-mono text-[10px] uppercase tracking-wide-mc text-signal">Lifecycle complete · record immutable</p>}
    </HudPanel>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="rounded border border-edge/60 bg-panel/60 p-3"><p className="font-mono text-[10px] uppercase tracking-wide-mc text-faint">{label}</p><p className="mt-1 font-display text-lg font-bold text-ink">{value}</p></div>;
}

function Limitations({ items }: { items: string[] }) {
  return (
    <details className="rounded border border-caution/30 bg-caution/5 p-3">
      <summary className="cursor-pointer font-mono text-[10px] uppercase tracking-wide-mc text-caution">Limitations and prohibited inferences · {items.length}</summary>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-dim">{items.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>
    </details>
  );
}

export function FoodWaterView() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { view } = useSession();
  const [lastView, setLastView] = useState(view);
  const [tab, setTab] = useState<'food' | 'water' | 'restoration'>(view === 'water' ? 'water' : 'food');
  if (lastView !== view) {
    setLastView(view);
    if (view === 'water' || view === 'food') setTab(view);
  }
  const [region, setRegion] = useState('');
  const [periodStart, setPeriodStart] = useState(yearStart);
  const [periodEnd, setPeriodEnd] = useState(today);
  const [foodObservationIds, setFoodObservationIds] = useState('');
  const [productIds, setProductIds] = useState('');
  const [waterObservationIds, setWaterObservationIds] = useState('');
  const [method, setMethod] = useState('');
  const [steps, setSteps] = useState('');
  const [limitations, setLimitations] = useState('');
  const [projectName, setProjectName] = useState('');
  const [projectRegion, setProjectRegion] = useState('');
  const [projectDescription, setProjectDescription] = useState('');
  const [projectOutcomes, setProjectOutcomes] = useState<Record<string, string>>({});


  const capabilities = useCapabilities();
  const permissions = capabilities.data?.permissions ?? [];
  const canWriteFood = permissions.includes('food.write');
  const canWriteWater = permissions.includes('water.write');
  const canWriteEcosystem = permissions.includes('ecosystem.write');
  const canWriteCurrentAssessment = tab === 'food' ? canWriteFood : canWriteWater;

  const food = useQuery({ queryKey: ['food-security-assessments'], queryFn: () => request<FoodList>('/api/v1/food-security'), retry: 1 });
  const water = useQuery({ queryKey: ['water-assessments'], queryFn: () => request<WaterList>('/api/v1/water'), retry: 1 });
  const restoration = useQuery({ queryKey: ['restoration-projects'], queryFn: () => request<RestorationList>('/api/v1/ecosystems/restoration'), enabled: canWriteEcosystem, retry: 1 });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['food-security-assessments'] });
    void queryClient.invalidateQueries({ queryKey: ['water-assessments'] });
    void queryClient.invalidateQueries({ queryKey: ['restoration-projects'] });
  };

  const createFood = useMutation({
    mutationFn: () => request<{ assessment: FoodAssessmentRecord }>('/api/v1/food-security', {
      method: 'POST', body: JSON.stringify({ region: region.trim(), periodStart, periodEnd, environmentalObservationIds: identifiers(foodObservationIds) }),
    }),
    onSuccess: () => { invalidate(); toast({ title: 'Food assessment drafted', description: 'Stored market and environmental evidence is separated. Human review is still required.' }); },
    onError: (error) => toast({ title: 'Food assessment not created', description: errorMessage(error), variant: 'destructive' }),
  });
  const createWater = useMutation({
    mutationFn: () => request<{ assessment: WaterAssessmentRecord }>('/api/v1/water', {
      method: 'POST', body: JSON.stringify({
        region: region.trim(), periodStart, periodEnd, productIds: identifiers(productIds), environmentalObservationIds: identifiers(waterObservationIds),
        procedure: { method: method.trim(), steps: lines(steps), parameters: {} }, limitations: lines(limitations),
      }),
    }),
    onSuccess: () => { invalidate(); toast({ title: 'Water assessment drafted', description: 'Product and observation references were validated. No potability claim was made.' }); },
    onError: (error) => toast({ title: 'Water assessment not created', description: errorMessage(error), variant: 'destructive' }),
  });
  const createProject = useMutation({
    mutationFn: () => request<{ project: RestorationProjectRecord }>('/api/v1/ecosystems/restoration', {
      method: 'POST', body: JSON.stringify({ name: projectName.trim(), region: projectRegion.trim(), description: projectDescription.trim() }),
    }),
    onSuccess: () => { invalidate(); setProjectName(''); setProjectDescription(''); toast({ title: 'Restoration project proposed' }); },
    onError: (error) => toast({ title: 'Project not created', description: errorMessage(error), variant: 'destructive' }),
  });
  const assessmentAction = useMutation({
    mutationFn: ({ kind, id, action, version, reason }: { kind: 'food-security' | 'water'; id: string; action: AssessmentAction; version: number; reason?: string }) => request<{ assessment: FoodAssessmentRecord | WaterAssessmentRecord }>(`/api/v1/${kind}/${id}/${action}`, {
      method: 'POST', body: JSON.stringify({ expectedVersion: version, ...(action === 'close' ? { reason: reason ?? '' } : {}) }),
    }),
    onSuccess: (_data, variables) => { invalidate(); toast({ title: variables.action === 'review' ? 'Human review recorded' : variables.action === 'close' ? 'Assessment closed' : 'Assessment published' }); },
    onError: (error) => toast({ title: 'Assessment transition refused', description: errorMessage(error), variant: 'destructive' }),
  });
  const projectTransition = useMutation({
    mutationFn: ({ id, status, version, outcome }: { id: string; status: RestorationStatus; version: number; outcome?: string }) => request<{ project: RestorationProjectRecord }>(`/api/v1/ecosystems/restoration/${id}/transition`, {
      method: 'POST', body: JSON.stringify({
        expectedVersion: version, status,
        ...(outcome ? { outcome: { summary: outcome, observedAt: today, metrics: [], evidenceIds: [] } } : {}),
      }),
    }),
    onSuccess: () => { invalidate(); toast({ title: 'Restoration lifecycle advanced' }); },
    onError: (error) => toast({ title: 'Lifecycle transition refused', description: errorMessage(error), variant: 'destructive' }),
  });

  const creating = createFood.isPending || createWater.isPending || createProject.isPending;
  const canCreateAssessment = Boolean(region.trim() && periodStart && periodEnd && periodStart <= periodEnd);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <SectionHeader kicker="Evidence Registry · Food / Water / Ecosystems" title="Food, Water & Restoration" description="Drafts are compiled from stored records and explicit references. Market units and currencies stay segregated. Assessments require recorded human review before publication; no household insecurity, famine or potable-water claim is inferred." />
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Evidence registry sections">
        {(['food', 'water'] as const).map((value) => <Button key={value} variant={tab === value ? 'default' : 'outline'} size="sm" onClick={() => setTab(value)} className="font-mono text-[10px] uppercase tracking-wide-mc" role="tab" aria-selected={tab === value}>{value}</Button>)}
        {canWriteEcosystem ? <Button variant={tab === 'restoration' ? 'default' : 'outline'} size="sm" onClick={() => setTab('restoration')} className="font-mono text-[10px] uppercase tracking-wide-mc" role="tab" aria-selected={tab === 'restoration'}>restoration</Button> : null}
      </div>

      {tab !== 'restoration' && canWriteCurrentAssessment ? (
        <HudPanel calm className="flex flex-col gap-4">
          <h3 className="font-display text-sm font-bold uppercase tracking-wide-mc text-ink">New {tab} assessment draft</h3>
          <div className="grid gap-3 md:grid-cols-3">
            <label className={labelClass}>{tab === 'food' ? 'Country code or exact market name' : 'Region label'}
              <input value={region} onChange={(event) => setRegion(event.target.value)} className={inputClass} placeholder={tab === 'food' ? 'UG or market name' : 'Region name'} maxLength={160} />
            </label>
            <label className={labelClass}>Period start<input type="date" value={periodStart} onChange={(event) => setPeriodStart(event.target.value)} className={inputClass} /></label>
            <label className={labelClass}>Period end<input type="date" value={periodEnd} onChange={(event) => setPeriodEnd(event.target.value)} className={inputClass} /></label>
          </div>
          {tab === 'food' ? (
            <>
              <label className={labelClass}>Public environmental observation IDs (optional, comma or newline separated)
                <textarea value={foodObservationIds} onChange={(event) => setFoodObservationIds(event.target.value)} rows={3} className={`${inputClass} h-auto py-2`} placeholder="Public stored observation IDs only; coordinates are never used to infer the region" />
              </label>
              <Button disabled={creating || !canCreateAssessment} onClick={() => createFood.mutate()} className="w-fit font-mono text-[10px] uppercase tracking-wide-mc">Compile food evidence draft</Button>
            </>
          ) : (
            <>
              <div className="grid gap-3 lg:grid-cols-2">
                <label className={labelClass}>Registered product IDs
                  <textarea value={productIds} onChange={(event) => setProductIds(event.target.value)} rows={3} className={`${inputClass} h-auto py-2`} placeholder="Existing DataSource.productId values" />
                </label>
                <label className={labelClass}>Public environmental observation IDs (optional)
                  <textarea value={waterObservationIds} onChange={(event) => setWaterObservationIds(event.target.value)} rows={3} className={`${inputClass} h-auto py-2`} />
                </label>
              </div>
              <label className={labelClass}>Procedure method<input value={method} onChange={(event) => setMethod(event.target.value)} className={inputClass} maxLength={500} /></label>
              <label className={labelClass}>Procedure steps (one per line)<textarea value={steps} onChange={(event) => setSteps(event.target.value)} rows={4} className={`${inputClass} h-auto py-2`} /></label>
              <label className={labelClass}>Limitations (one per line)<textarea value={limitations} onChange={(event) => setLimitations(event.target.value)} rows={3} className={`${inputClass} h-auto py-2`} /></label>
              <Button disabled={creating || !canCreateAssessment || identifiers(productIds).length === 0 || !method.trim() || lines(steps).length === 0 || lines(limitations).length === 0} onClick={() => createWater.mutate()} className="w-fit font-mono text-[10px] uppercase tracking-wide-mc">Compile water evidence draft</Button>
            </>
          )}
        </HudPanel>
      ) : null}

      {tab === 'restoration' && canWriteEcosystem ? (
        <HudPanel calm className="flex flex-col gap-4">
          <h3 className="font-display text-sm font-bold uppercase tracking-wide-mc text-ink">Propose restoration project</h3>
          <div className="grid gap-3 md:grid-cols-2">
            <label className={labelClass}>Project name<input value={projectName} onChange={(event) => setProjectName(event.target.value)} className={inputClass} maxLength={200} /></label>
            <label className={labelClass}>Region<input value={projectRegion} onChange={(event) => setProjectRegion(event.target.value)} className={inputClass} maxLength={160} /></label>
          </div>
          <label className={labelClass}>Description<textarea value={projectDescription} onChange={(event) => setProjectDescription(event.target.value)} rows={4} className={`${inputClass} h-auto py-2`} maxLength={5000} /></label>
          <Button disabled={creating || !projectName.trim() || !projectRegion.trim() || !projectDescription.trim()} onClick={() => createProject.mutate()} className="w-fit font-mono text-[10px] uppercase tracking-wide-mc">Create proposed project</Button>
        </HudPanel>
      ) : null}

      {tab !== 'restoration' && !canWriteCurrentAssessment ? <HudPanel calm><p className="text-xs text-dim">Published summaries are public and read-only. Authoring, human review and publication require the corresponding server-issued write permission.</p></HudPanel> : null}

      {tab === 'food' ? <QueryState isLoading={food.isLoading} isError={food.isError} error={food.error} onRetry={() => food.refetch()} label="Food assessments" isEmpty={(food.data?.count ?? 0) === 0} empty={<EmptyState label="Food assessments" hint="No published public assessments or visible workspace drafts exist. No food-security score is generated." />}><div className="flex flex-col gap-4">{food.data?.assessments.map((assessment) => <FoodAssessmentCard key={assessment.id} assessment={assessment} busy={assessmentAction.isPending} canWrite={canWriteFood} onAction={(action, reason) => assessmentAction.mutate({ kind: 'food-security', id: assessment.id, action, version: assessment.version, reason })} />)}</div></QueryState> : null}
      {tab === 'water' ? <QueryState isLoading={water.isLoading} isError={water.isError} error={water.error} onRetry={() => water.refetch()} label="Water assessments" isEmpty={(water.data?.count ?? 0) === 0} empty={<EmptyState label="Water assessments" hint="No published public assessments or visible workspace drafts exist. Product references and procedures are required for drafts." />}><div className="flex flex-col gap-4">{water.data?.assessments.map((assessment) => <WaterAssessmentCard key={assessment.id} assessment={assessment} busy={assessmentAction.isPending} canWrite={canWriteWater} onAction={(action, reason) => assessmentAction.mutate({ kind: 'water', id: assessment.id, action, version: assessment.version, reason })} />)}</div></QueryState> : null}
      {canWriteEcosystem ? <>
      {tab === 'restoration' ? <QueryState isLoading={restoration.isLoading} isError={restoration.isError} error={restoration.error} onRetry={() => restoration.refetch()} label="Restoration projects" isEmpty={(restoration.data?.count ?? 0) === 0} empty={<EmptyState label="Restoration projects" hint="No projects exist in this workspace. Proposed projects advance through active and monitoring before a recorded completion outcome." />}><div className="flex flex-col gap-4">{restoration.data?.projects.map((project) => <RestorationCard key={project.id} project={project} busy={projectTransition.isPending} outcome={projectOutcomes[project.id] ?? ''} onOutcomeChange={(value) => setProjectOutcomes((current) => ({ ...current, [project.id]: value }))} onTransition={(status, outcome) => projectTransition.mutate({ id: project.id, status, version: project.version, outcome })} />)}</div></QueryState> : null}
      </> : null}
    </div>
  );
}
