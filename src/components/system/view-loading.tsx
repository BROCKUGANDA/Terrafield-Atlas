import { SkeletonPanel } from '@/components/system/skeletons';

/**
 * Themed loading state for a lazily-imported console module. Passed to
 * next/dynamic `loading:`, so switching views shows the HUD skeleton instead of
 * a blank frame while the chunk downloads.
 */
export function ViewLoading({ label }: { label: string }) {
  return (
    <div role="status" aria-live="polite" aria-label={`${label} loading`} className="grid gap-4 py-4">
      <SkeletonPanel label={label} rows={4} />
      <div className="grid gap-4 md:grid-cols-2">
        <SkeletonPanel label="Telemetry" rows={3} />
        <SkeletonPanel label="Modules" rows={3} />
      </div>
    </div>
  );
}
