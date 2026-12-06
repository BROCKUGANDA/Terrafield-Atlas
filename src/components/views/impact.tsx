'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { request } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { HudPanel, SectionHeader, StatusPill } from '@/components/ui-mc/kit';
import { EmptyState, QueryState } from '@/components/system/query-state';
import type { ImpactMetricRecord } from '@/lib/food-water/impact';

interface ImpactResponse {
  metrics: ImpactMetricRecord[];
  count: number;
  definitionsTruncated: boolean;
  emptyState: string | null;
}

const inputClass = 'h-9 rounded-md border border-edge bg-panel px-3 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-aqua';
const today = new Date().toISOString().slice(0, 10);

function formatValue(value: number | null): string {
  return value === null || !Number.isFinite(value) ? '—' : value.toLocaleString(undefined, { maximumFractionDigits: 6 });
}

function ImpactMetricCard({ metric }: { metric: ImpactMetricRecord }) {
  return (
    <HudPanel calm className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-wide-mc text-aqua">{metric.key} · {metric.securityClass}</p>
          <h3 className="font-display text-base font-bold text-ink">{metric.name}</h3>
          <p className="mt-1 max-w-3xl text-xs leading-relaxed text-dim">{metric.definition}</p>
        </div>
        <StatusPill status={metric.state} pulse={false} />
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded border border-edge/60 bg-panel/60 p-3">
          <p className="font-mono text-[10px] uppercase tracking-wide-mc text-faint">Recorded sum</p>
          <p className="mt-1 font-display text-2xl font-bold text-ink">{formatValue(metric.value)}</p>
          <p className="font-mono text-[10px] text-aqua">{metric.unit}</p>
          {metric.unverifiedCount > 0 ? <p className="font-mono text-[10px] text-faint">Verified-only sum: {formatValue(metric.verifiedValue)} · {metric.verifiedCount} verified</p> : null}
        </div>
        <div className="rounded border border-edge/60 bg-panel/60 p-3"><p className="font-mono text-[10px] uppercase tracking-wide-mc text-faint">Observations</p><p className="mt-1 font-display text-2xl font-bold text-ink">{metric.observationCount}</p><p className="font-mono text-[10px] text-faint">{metric.verifiedCount} verified · {metric.unverifiedCount} unverified</p></div>
        <div className="rounded border border-edge/60 bg-panel/60 p-3"><p className="font-mono text-[10px] uppercase tracking-wide-mc text-faint">Numerator sum</p><p className="mt-1 font-display text-2xl font-bold text-ink">{formatValue(metric.calculation?.numeratorSum ?? null)}</p><p className="font-mono text-[10px] text-faint">Only when complete</p></div>
        <div className="rounded border border-edge/60 bg-panel/60 p-3"><p className="font-mono text-[10px] uppercase tracking-wide-mc text-faint">Recorded ratio</p><p className="mt-1 font-display text-2xl font-bold text-ink">{formatValue(metric.calculation?.ratio ?? null)}</p><p className="font-mono text-[10px] text-faint">Σ numerator / Σ denominator</p></div>
      </div>
      {metric.state === 'empty' ? <EmptyState label={`${metric.name} observations`} hint="No visible stored observations overlap this period. The value is null, not zero." /> : null}
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded border border-edge/60 p-3">
          <h4 className="font-mono text-[10px] uppercase tracking-wide-mc text-faint">Definition & source</h4>
          <p className="mt-2 text-xs text-dim"><span className="text-ink">Source:</span> {metric.source}</p>
          <p className="mt-1 text-xs text-dim"><span className="text-ink">Period:</span> {metric.period.from} → {metric.period.to}</p>
          {metric.calculation ? <p className="mt-1 text-xs text-dim"><span className="text-ink">Calculation:</span> {metric.calculation.formula}</p> : null}
          {metric.calculation?.ratioUnavailableReason ? <p className="mt-1 text-xs text-caution">{metric.calculation.ratioUnavailableReason}</p> : null}
        </div>
        <div className="rounded border border-edge/60 p-3">
          <h4 className="font-mono text-[10px] uppercase tracking-wide-mc text-faint">Missingness</h4>
          <p className="mt-2 text-xs text-dim">{metric.missingness.reason}</p>
          <p className="mt-1 font-mono text-[10px] text-faint">Missing values {metric.missingness.missingValueCount} · numerators {metric.missingness.missingNumeratorCount} · denominators {metric.missingness.missingDenominatorCount} · evidence {metric.missingness.missingEvidenceCount}</p>
        </div>
      </div>
      {metric.observations.length > 0 ? (
        <details className="rounded border border-edge/60">
          <summary className="cursor-pointer p-3 font-mono text-[10px] uppercase tracking-wide-mc text-aqua">Calculation trace · {metric.calculation?.inputObservationIds.length ?? 0} input records</summary>
          <div className="overflow-x-auto border-t border-edge/60">
            <table className="mc-table w-full min-w-[820px]">
              <caption className="sr-only">Stored impact observations used in the calculation</caption>
              <thead><tr><th>Record</th><th>Period</th><th>Measured</th><th>Value</th><th>Numerator</th><th>Denominator</th><th>Verification</th><th>Evidence</th></tr></thead>
              <tbody>{metric.observations.map((observation) => (
                <tr key={observation.id} className="border-b border-edge/60 last:border-0">
                  <td className="telemetry px-2 py-1.5">{observation.id}</td>
                  <td className="telemetry px-2 py-1.5">{observation.periodStart.slice(0, 10)} → {observation.periodEnd.slice(0, 10)}</td>
                  <td className="telemetry px-2 py-1.5">{observation.measuredAt.slice(0, 10)}</td>
                  <td className="telemetry px-2 py-1.5 text-ink">{formatValue(observation.value)}</td>
                  <td className="telemetry px-2 py-1.5">{formatValue(observation.numerator)}</td>
                  <td className="telemetry px-2 py-1.5">{formatValue(observation.denominator)}</td>
                  <td className="px-2 py-1.5"><StatusPill status={observation.verificationStatus} pulse={false} /></td>
                  <td className="px-2 py-1.5"><pre className="max-w-[280px] overflow-x-auto font-mono text-[10px] text-faint">{JSON.stringify(observation.evidence)}</pre></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </details>
      ) : null}
    </HudPanel>
  );
}

export function ImpactView() {
  const [from, setFrom] = useState(`${today.slice(0, 4)}-01-01`);
  const [to, setTo] = useState(today);
  const [appliedRange, setAppliedRange] = useState({ from: `${today.slice(0, 4)}-01-01`, to: today });
  const [verificationStatus, setVerificationStatus] = useState<'all' | 'unverified' | 'verified'>('all');
  const query = useQuery({
    queryKey: ['impact-metrics', appliedRange, verificationStatus],
    queryFn: () => {
      const params = new URLSearchParams({ from: appliedRange.from, to: appliedRange.to });
      if (verificationStatus !== 'all') params.set('verificationStatus', verificationStatus);
      return request<ImpactResponse>(`/api/v1/impact?${params.toString()}`);
    },
    retry: 1,
  });

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <SectionHeader kicker="Evidence Registry · Impact Accounting" title="Impact Metrics" description="Every value is a sum of stored observations for a named definition and period. Input record IDs, numerator/denominator availability, evidence, verification state and missingness are exposed. Empty periods remain null; the platform never manufactures impact." />
      <HudPanel calm className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1.5 font-mono text-[10px] uppercase tracking-wide-mc text-faint">From<input type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} className={inputClass} /></label>
        <label className="grid gap-1.5 font-mono text-[10px] uppercase tracking-wide-mc text-faint">To<input type="date" value={to} min={from} onChange={(event) => setTo(event.target.value)} className={inputClass} /></label>
        <label className="grid gap-1.5 font-mono text-[10px] uppercase tracking-wide-mc text-faint">Verification
          <select value={verificationStatus} onChange={(event) => setVerificationStatus(event.target.value as 'all' | 'unverified' | 'verified')} className={inputClass}>
            <option value="all">All visible states</option><option value="verified">Verified only</option><option value="unverified">Unverified only</option>
          </select>
        </label>
        <Button disabled={!from || !to || from > to || query.isFetching} onClick={() => setAppliedRange({ from, to })} className="font-mono text-[10px] uppercase tracking-wide-mc">Apply period</Button>
        {query.isFetching ? <span className="pb-2 font-mono text-[10px] text-aqua" role="status">reading stored observations…</span> : null}
      </HudPanel>
      <QueryState
        isLoading={query.isLoading}
        isError={query.isError}
        error={query.error}
        onRetry={() => query.refetch()}
        label="Impact metrics"
        isEmpty={(query.data?.count ?? 0) === 0}
        empty={<EmptyState label="Impact metrics" hint={query.data?.emptyState ?? 'No visible metric definitions exist. No values have been fabricated.'} />}
      >
        <div className="flex flex-col gap-4">
          {query.data?.definitionsTruncated ? <p className="font-mono text-[10px] text-caution">Definition list is capped at 100; refine the source registry to inspect additional metrics.</p> : null}
          {query.data?.metrics.map((metric) => <ImpactMetricCard key={metric.id} metric={metric} />)}
        </div>
      </QueryState>
    </div>
  );
}
