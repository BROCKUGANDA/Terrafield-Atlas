'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { api, type AccountCapabilities } from '@/lib/api-client';

export type CapabilityFlag = keyof Omit<AccountCapabilities, 'permissions'>;

/** One shared server-authoritative capability query for every console surface. */
export function useCapabilities() {
  return useQuery({
    queryKey: ['account-capabilities'],
    queryFn: api.capabilities,
    retry: false,
    staleTime: 60_000,
  });
}

export function CapabilityGate({
  capability,
  children,
  className,
}: {
  capability: CapabilityFlag;
  children: React.ReactNode;
  className?: string;
}) {
  const capabilities = useCapabilities();
  if (capabilities.data?.[capability] === true) return <>{children}</>;

  const authenticated = capabilities.data?.authenticated === true;
  return (
    <div className={className ?? 'rounded-sm border border-edge bg-panel-2/40 p-3'} role="status">
      <p className="text-[11px] leading-relaxed text-dim">
        {capabilities.isPending
          ? 'Checking account permissions…'
          : authenticated
            ? 'Your current account or organization role is not authorized for this action. Read-only data remains available.'
            : 'This action requires a verified account. Public exploration remains available read-only.'}
      </p>
      {!authenticated && !capabilities.isPending && (
        <Link href="/account" className="mt-2 inline-flex min-h-8 items-center text-[11px] text-aqua underline underline-offset-4">
          Account sign-in or registration
        </Link>
      )}
    </div>
  );
}
