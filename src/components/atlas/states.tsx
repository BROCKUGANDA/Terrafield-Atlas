"use client";

import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Inbox, Info, Loader2, XCircle } from "lucide-react";
import { sourceStatusMeta } from "@/lib/design/source-status";
import type { SourceStatusState, SourceStatusTone } from "@/lib/design/source-status";
import { cn } from "@/lib/utils";

/**
 * Shared loading / empty / error / status primitives (WS1, directive 10.9).
 * Status is always text + icon, never color alone.
 */

const TONE_CHIP: Record<SourceStatusTone, string> = {
  success: "border-success/40 bg-success/10 text-success",
  warning: "border-warning/40 bg-warning/10 text-warning",
  critical: "border-critical/40 bg-critical/10 text-critical",
  info: "border-info/40 bg-info/10 text-info",
  neutral: "border-edge bg-panel-2 text-dim",
};

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-lg border border-critical/40 bg-critical/10 p-4">
      <p className="flex items-center gap-2 text-sm font-medium text-critical">
        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden /> Something went wrong
      </p>
      <p className="text-sm text-dim">{message}</p>
      {onRetry ? (
        <button type="button" onClick={onRetry} className="rounded-md border border-edge bg-panel-2 px-3 py-1.5 text-xs text-ink hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Retry
        </button>
      ) : null}
    </div>
  );
}

export function EmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-edge bg-panel px-4 py-10 text-center">
      <Inbox className="h-6 w-6 text-faint" aria-hidden />
      <p className="text-sm font-medium text-ink">{title}</p>
      {description ? <p className="max-w-md text-sm text-dim">{description}</p> : null}
    </div>
  );
}

export interface QueryStateProps {
  loading: boolean;
  error?: string | null;
  isEmpty?: boolean;
  onRetry?: () => void;
  emptyTitle: string;
  emptyDescription?: string;
  loadingLabel?: string;
  children: ReactNode;
}

export function QueryState({ loading, error, isEmpty, onRetry, emptyTitle, emptyDescription, loadingLabel, children }: QueryStateProps) {
  if (loading) {
    return (
      <div role="status" aria-busy="true" className="flex flex-col gap-3" aria-label={loadingLabel ?? "Loading"}>
        <span className="flex items-center gap-2 text-sm text-dim">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> {loadingLabel ?? "Loading…"}
        </span>
        <span className="h-4 animate-pulse rounded bg-panel-2" aria-hidden />
        <span className="h-4 w-2/3 animate-pulse rounded bg-panel-2" aria-hidden />
        <span className="h-24 animate-pulse rounded bg-panel-2" aria-hidden />
      </div>
    );
  }
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  if (isEmpty) return <EmptyState title={emptyTitle} description={emptyDescription} />;
  return children;
}

function ToneIcon({ tone, className }: { tone: SourceStatusTone; className?: string }) {
  if (tone === "success") return <CheckCircle2 className={className} aria-hidden />;
  if (tone === "critical") return <XCircle className={className} aria-hidden />;
  if (tone === "warning") return <AlertTriangle className={className} aria-hidden />;
  return <Info className={className} aria-hidden />;
}

export function SourceStatusBadge({ state, className }: { state: SourceStatusState; className?: string }) {
  const meta = sourceStatusMeta(state);
  return (
    <span
      title={meta.description}
      className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium", TONE_CHIP[meta.tone], className)}
    >
      <ToneIcon tone={meta.tone} className="h-3.5 w-3.5 shrink-0" />
      {meta.label}
    </span>
  );
}

export function ConfidenceIndicator({
  label, value, percent, explanation,
}: {
  label: string;
  value: string;
  percent?: number | null;
  explanation?: string;
}) {
  const hasBar = typeof percent === "number" && Number.isFinite(percent);
  const clamped = hasBar ? Math.min(100, Math.max(0, percent)) : null;
  return (
    <span className="inline-flex flex-col gap-1">
      <span className="text-xs text-dim">
        {label}: <span className="font-medium text-ink">{value}</span>
      </span>
      {clamped !== null ? (
        <span
          role="progressbar"
          aria-valuenow={Math.round(clamped)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={label}
          className="h-1.5 w-28 overflow-hidden rounded bg-panel-2"
        >
          <span className="block h-full rounded bg-info" style={{ width: clamped + "%" }} />
        </span>
      ) : null}
      {explanation ? <span className="text-[11px] text-faint">{explanation}</span> : null}
    </span>
  );
}
