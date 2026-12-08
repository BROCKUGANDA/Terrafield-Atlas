'use client';

import React, { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Database, Globe2, Radar, Search, UploadCloud } from 'lucide-react';
import { api, ApiRequestError, type RasterStatsResponse, type StacSearchResponse } from '@/lib/api-client';
import { useSession } from '@/components/state/store';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { HudPanel, SectionHeader, StatusPill } from '@/components/ui-mc/kit';
import { useCapabilities } from '@/components/system/capability-gate';
import { FaultPanel } from '@/components/system/query-state';
import { SourceStatusBadge } from '@/components/atlas/states';
import { mapLegacyLiveState } from '@/lib/design/source-status';
import type { DatasetCatalogEntry } from '@/lib/providers/contract';

type DatasetCatalogResponse = { datasets: DatasetCatalogEntry[] };

export function SourcesView() {
  const capabilities = useCapabilities();
  const verifiedAccount = capabilities.data?.authenticated === true;
  
  const location = useSession((state) => state.location);
  const { toast } = useToast();
  const sources = useQuery({ queryKey: ['sources'], queryFn: api.sources, retry: 1 });
  const datasets = useQuery({ queryKey: ['datasets'], queryFn: async () => { const response = await fetch('/api/v1/datasets'); if (!response.ok) throw new Error('Dataset catalog unavailable'); return response.json() as unknown as DatasetCatalogResponse; }, retry: 1 });
  const [form, setForm] = useState({ from: '', to: '', collections: '', geometry: '', limit: 20, checkAssets: false, year: 2024, layers: '' });
  const [result, setResult] = useState<StacSearchResponse | null>(null);
  const [rasterFile, setRasterFile] = useState<File | null>(null);
  const [datasetVariable, setDatasetVariable] = useState('');
  const [datasetCrs, setDatasetCrs] = useState('');
  const [persistRaster, setPersistRaster] = useState(false);
  const [rasterResult, setRasterResult] = useState<RasterStatsResponse | null>(null);
  const assets = useQuery({ queryKey: ['raster-assets'], queryFn: api.rasterAssets, enabled: verifiedAccount, retry: 1 });
  const raster = useMutation({
    mutationFn: () => {
      if (!verifiedAccount) return Promise.reject(new ApiRequestError(401, { code: 'AUTH_REQUIRED', message: 'A verified account is required for raster processing.' }));
      const name = (rasterFile?.name ?? '').toLowerCase();
      return name.endsWith('.nc') || name.endsWith('.nc4') || name.endsWith('.zip')
        ? api.rasterDataset(rasterFile!, { variable: datasetVariable || undefined, crs: datasetCrs || undefined, persist: persistRaster })
        : api.rasterStats(rasterFile!, { persist: persistRaster });
    },
    onSuccess: (data) => { setRasterResult(data); if (persistRaster) void assets.refetch(); },
    onError: (error) => toast({ title: 'Raster processing failed', description: error instanceof ApiRequestError ? error.message : 'Unexpected error.', variant: 'destructive' }),
  });
  const search = useMutation({
    mutationFn: () => api.stacSearch(form),
    onSuccess: (data) => setResult(data),
    onError: (error) => toast({ title: 'STAC discovery failed', description: error instanceof ApiRequestError ? error.message : 'Unexpected error.', variant: 'destructive' }),
  });
  const rasterDisplay = rasterResult ? {
    ...rasterResult,
    ...(rasterResult.rasterAsset && !rasterResult.rasterAsset.available ? { artifactRef: undefined } : {}),
    rasterAsset: rasterResult.rasterAsset ? {
      assetId: rasterResult.rasterAsset.assetId,
      scanStatus: rasterResult.rasterAsset.scanStatus,
      available: rasterResult.rasterAsset.available,
      ...(rasterResult.rasterAsset.available ? { artifactRef: rasterResult.rasterAsset.artifactRef } : {}),
    } : undefined,
  } : null;
  const useCurrentArea = () => {
    const d = 0.1;
    setForm((current) => ({ ...current, geometry: JSON.stringify({ type: 'Polygon', coordinates: [[[location.lon - d, location.lat - d], [location.lon - d, location.lat + d], [location.lon + d, location.lat + d], [location.lon + d, location.lat - d], [location.lon - d, location.lat - d]]] }) }));
  };

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <SectionHeader kicker="Data governance · provenance before presentation" title="Data Catalogue" description="Registered Earth-observation products, structured access/licensing metadata, and bounded STAC discovery. A catalogue entry never implies NASA endorsement or unrestricted commercial use." actions={<StatusPill status={`${sources.data?.sources.length ?? 0} registered sources`} pulse={false} className="border-aqua/40 text-aqua" />} />

      <HudPanel calm className="flex flex-col gap-3">
        <div className="flex items-center gap-2"><Database className="h-4 w-4 text-aqua" /><h3 className="font-display text-sm font-bold uppercase tracking-wide-mc text-ink">Governed source register</h3></div>
        {sources.isError ? <FaultPanel error={sources.error} onRetry={() => sources.refetch()} label="Data sources" /> : <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable data source catalogue"><table className="mc-table cardable w-full md:min-w-[900px]"><thead><tr><th>Provider / product</th><th>Version</th><th>Resolution</th><th>Access</th><th>License</th><th>Status</th></tr></thead><tbody>{(sources.data?.sources ?? []).map((source) => <tr key={source.id} className="border-b border-edge/60 align-top last:border-0"><td data-label="Version" className="px-2 py-2"><span className="text-ink">{source.datasetName}</span><span className="telemetry ml-2 text-[10px] text-faint">{source.provider}</span><SourceStatusBadge state={mapLegacyLiveState(String(source.status).toLowerCase())} className="ml-2" /><p className="mt-1 max-w-xl text-[10px] leading-relaxed text-faint">{source.limitations}</p></td><td data-label="Resolution" className="telemetry px-2 py-2">{source.productVersion ?? source.productId ?? '—'}</td><td data-label="Access" className="telemetry px-2 py-2">{source.nativeResolutionM ? `${source.nativeResolutionM.toLocaleString()} m` : source.spatialResolution}</td><td data-label="License" className="max-w-xs px-2 py-2 text-[10px] text-dim">{source.accessConditions ?? (source.authRequired ? 'Credentials required' : 'Public')}</td><td data-label="Status" className="max-w-xs px-2 py-2 text-[10px] text-dim">{source.license}</td><td data-label="Version"><StatusPill status={source.status} pulse={false} /></td></tr>)}</tbody></table></div>}
      </HudPanel>

      <HudPanel className="flex flex-col gap-3">
        <div className="flex items-center gap-2"><Database className="h-4 w-4 text-aqua" /><h3 className="font-display text-sm font-bold uppercase tracking-wide-mc text-ink">Dataset catalog</h3><span className="telemetry ml-auto text-[10px] text-faint">{datasets.data?.datasets.length ?? 0} datasets</span></div>
        <p className="text-[11px] leading-relaxed text-dim">Provider-backed catalog entries with declared license, coverage, access method, update cadence, and limitations. Live availability is shown in the source register above and is not implied by catalog presence.</p>
        {datasets.isError ? <FaultPanel error={datasets.error} onRetry={() => datasets.refetch()} label="Dataset catalog" /> : <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable dataset catalog"><table className="mc-table cardable w-full md:min-w-[900px]"><thead><tr><th>Dataset</th><th>Provider</th><th>Resolution</th><th>License</th><th>Access</th><th>Limitations</th></tr></thead><tbody>{(datasets.data?.datasets ?? []).map((dataset) => <tr key={dataset.datasetId} className="border-b border-edge/60 align-top last:border-0"><td data-label="Provider" className="px-2 py-2"><span className="text-ink">{dataset.product}</span><p className="mt-1 max-w-xl text-[10px] leading-relaxed text-faint">{dataset.description}</p></td><td data-label="Resolution" className="telemetry px-2 py-2 text-dim">{dataset.provider}</td><td data-label="License" className="telemetry px-2 py-2">{dataset.spatialResolution ?? '—'} / {dataset.temporalResolution ?? '—'}</td><td data-label="Access" className="px-2 py-2 text-[11px] text-dim">{dataset.license}</td><td data-label="Limitations" className="px-2 py-2 text-[11px] text-dim">{dataset.accessMethod}<span className="block text-[10px] text-faint">{dataset.authentication} · {dataset.updateCadence}</span></td><td data-label="Provider" className="px-2 py-2 text-[10px] text-faint">{dataset.limitations.map((limitation) => limitation.detail ? `${limitation.summary}: ${limitation.detail}` : limitation.summary).join(' ') || '—'}</td></tr>)}</tbody></table></div>}
      </HudPanel>

      <HudPanel className="flex flex-col gap-3 p-4">
        <div className="flex items-center gap-2"><Radar className="h-4 w-4 text-iris" /><h3 className="font-display text-sm font-bold uppercase tracking-wide-mc text-ink">STAC discovery · NASA MAAP</h3><Globe2 className="ml-auto h-4 w-4 text-faint" /></div>
        <p className="text-[11px] leading-relaxed text-dim">Search up to 50 STAC items by geometry, date, and collection. Asset probes are optional and limited to five HEAD requests; no raster data is downloaded.</p>
        <div className="grid gap-3 md:grid-cols-4">
          <Label className="grid gap-1 text-[11px] text-dim">From<Input type="date" value={form.from} onChange={(event) => setForm({ ...form, from: event.target.value })} className="border-edge bg-panel text-ink" /></Label>
          <Label className="grid gap-1 text-[11px] text-dim">To<Input type="date" value={form.to} onChange={(event) => setForm({ ...form, to: event.target.value })} className="border-edge bg-panel text-ink" /></Label>
          <Label className="grid gap-1 text-[11px] text-dim">Collections (comma-separated)<Input value={form.collections} onChange={(event) => setForm({ ...form, collections: event.target.value })} placeholder="collection-id" className="border-edge bg-panel text-ink" /></Label>
          <Label className="grid gap-1 text-[11px] text-dim">Limit<Input type="number" min={1} max={50} value={form.limit} onChange={(event) => setForm({ ...form, limit: Number(event.target.value) })} className="border-edge bg-panel text-ink" /></Label>
          <Label className="grid gap-1 text-[11px] text-dim">Year<Input type="number" min={1900} max={2100} value={form.year || 2024} onChange={(event) => setForm({ ...form, year: Number(event.target.value) })} className="border-edge bg-panel text-ink" /></Label>
          <Label className="grid gap-1 text-[11px] text-dim">Layers<Input value={form.layers} onChange={(event) => setForm({ ...form, layers: event.target.value })} placeholder="FIRMS_STREAM,GIBS" className="border-edge bg-panel text-ink" /></Label>
        </div>
        <Label className="grid gap-1 text-[11px] text-dim">GeoJSON Polygon / MultiPolygon (optional)<Textarea value={form.geometry} onChange={(event) => setForm({ ...form, geometry: event.target.value })} rows={3} placeholder='{"type":"Polygon","coordinates":[...]}' className="border-edge bg-panel font-mono text-[11px] text-ink" /></Label>
        <div className="flex flex-wrap items-center gap-3"><Button onClick={useCurrentArea} variant="outline" className="h-8 font-mono text-[10px] uppercase tracking-wide-mc">Use current map area</Button><label className="flex items-center gap-2 text-[11px] text-dim"><input type="checkbox" checked={form.checkAssets} onChange={(event) => setForm({ ...form, checkAssets: event.target.checked })} />Probe up to five assets</label><Button onClick={() => search.mutate()} disabled={search.isPending} className="ml-auto h-9 font-mono text-xs uppercase tracking-wide-mc"><Search className="h-3.5 w-3.5" />{search.isPending ? 'Searching STAC…' : 'Discover items'}</Button></div>
      </HudPanel>

      <HudPanel calm className="flex flex-col gap-3 p-4">
        <div className="flex items-center gap-2"><UploadCloud className="h-4 w-4 text-signal" /><h3 className="font-display text-sm font-bold uppercase tracking-wide-mc text-ink">Quantitative raster statistics</h3></div>
        <p className="text-[11px] leading-relaxed text-dim">Upload a GeoTIFF (≤ 50 MB) for pixel statistics, or a NetCDF/Zarr ZIP with CRS metadata for dataset statistics. Persisted artifacts remain quarantined unless a configured malware scanner reports clean; byte download is not available.</p>
        <div className="flex flex-wrap items-center gap-3"><input type="file" aria-label="Raster dataset file" accept=".tif,.tiff,image/tiff,.nc,.nc4,.zip" onChange={(event) => setRasterFile(event.target.files?.[0] ?? null)} className="text-xs text-dim" /><Input value={datasetVariable} onChange={(event) => setDatasetVariable(event.target.value)} placeholder="Dataset variable (optional)" className="h-9 w-48 border-edge bg-panel text-ink" /><Input value={datasetCrs} onChange={(event) => setDatasetCrs(event.target.value)} placeholder="CRS override (optional)" className="h-9 w-40 border-edge bg-panel text-ink" /><label className="flex items-center gap-2 text-[11px] text-dim"><input type="checkbox" checked={persistRaster} disabled={!verifiedAccount} onChange={(event) => setPersistRaster(event.target.checked)} />Persist derived asset</label><Button onClick={() => raster.mutate()} disabled={raster.isPending || !rasterFile || !verifiedAccount} className="h-9 font-mono text-xs uppercase tracking-wide-mc">{raster.isPending ? 'Processing…' : 'Compute statistics'}</Button></div>
        {!verifiedAccount && !capabilities.isPending && <p className="text-[11px] text-faint">Raster upload and persistence require a verified account. Public catalogue and STAC discovery remain read-only.</p>}
        {rasterResult?.rasterAsset && !rasterResult.rasterAsset.available && <div className="rounded-sm border border-signal/40 bg-signal/5 p-3 text-[11px] text-signal"><strong>Pending scan — artifact unavailable.</strong> Statistics were computed, but no dataset was published. Configure a malware scanner and re-upload to request a clean scan.</div>}
        {rasterDisplay && <pre className="max-h-80 overflow-auto rounded-sm border border-edge bg-void p-3 font-mono text-[11px] text-dim">{JSON.stringify(rasterDisplay, null, 2)}</pre>}
        <div className="border-t border-edge pt-3">
          <p className="font-mono text-[9px] uppercase tracking-wide-mc text-faint">Persisted raster assets · {(assets.data?.assets ?? []).length}</p>
          <div className="mt-2 grid gap-2">{(assets.data?.assets ?? []).map((asset) => <div key={asset.id} className="flex flex-wrap items-center gap-2 border-b border-edge/60 py-2 text-[10px] last:border-0"><span className="font-mono text-aqua">{asset.filename}</span><span className="telemetry text-faint">{asset.format} · {asset.artifactBytes.toLocaleString()} bytes · {asset.scanStatus === 'clean' ? asset.artifactRef : 'quarantined reference withheld'}</span><StatusPill status={asset.scanStatus === 'clean' ? 'scan clean · metadata only' : 'pending scan · unavailable'} pulse={false} /><span className="telemetry ml-auto text-faint">{new Date(asset.createdAt).toISOString().slice(0, 16).replace('T', ' ')}Z</span></div>)}</div>
        </div>
      </HudPanel>

      {result && <HudPanel calm className="flex flex-col gap-3"><div className="flex items-center gap-2"><StatusPill status={`${result.count} STAC items`} pulse={false} /><span className="telemetry text-[10px] text-faint">retrieved {result.retrievedAt}</span></div><div className="grid gap-2">{result.items.map((item) => <div key={item.id} className="border-b border-edge/60 py-2 last:border-0"><div className="flex flex-wrap items-center gap-2"><span className="font-mono text-xs text-ink">{item.id}</span><StatusPill status={item.collection ?? 'no collection'} pulse={false} />{item.cloudCover !== null && <span className="telemetry text-[10px] text-faint">cloud {item.cloudCover}%</span>}</div><p className="telemetry mt-1 text-[10px] text-faint">{item.datetime ?? item.start ?? 'time unknown'}</p><div className="mt-1 flex flex-wrap gap-2">{item.assets.map((asset) => /^https?:/i.test(asset.href) ? <a key={asset.name} href={asset.href} target="_blank" rel="noreferrer" className="font-mono text-[10px] text-aqua underline">{asset.name}</a> : <span key={asset.name} className="font-mono text-[10px] text-faint" title={asset.href}>{asset.name} · provider access</span>)}</div></div>)}</div>{result.assetAccessibility.length > 0 && <div className="border-t border-edge pt-2"><p className="font-mono text-[9px] uppercase tracking-wide-mc text-faint">Asset accessibility</p>{result.assetAccessibility.map((asset) => <p key={asset.href} className="telemetry mt-1 text-[10px] text-dim">{asset.status ?? '—'} · {asset.note} · {asset.href}</p>)}</div>}<p className="text-[10px] leading-relaxed text-caution">{result.limitations.join(' ')}</p></HudPanel>}
    </div>
  );
}
