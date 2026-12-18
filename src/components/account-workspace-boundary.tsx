'use client';

import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession as useAccountSession } from 'next-auth/react';
import { DEFAULT_ROTATION_DRAFTS, DEFAULT_ROTATION_PRIORITIES, useSession } from '@/components/state/store';
import { api } from '@/lib/api-client';

export function AccountWorkspaceBoundary() {
  const { data, status } = useAccountSession();
  const client = useQueryClient();
  const previous = useRef<string | undefined>(undefined);
  const identity = data?.user?.email || 'public-demo';
  useEffect(() => {
    if (status === 'loading' || previous.current === identity) return;
    if (previous.current === undefined && identity === 'public-demo') {
      previous.current = identity;
      return;
    }
    previous.current = identity;
    useSession.setState({
      privateWorkspace: identity !== 'public-demo',
      activeFarmId: null, farmBoundary: null, fireDetectionsGeoJson: null,
      rotationDrafts: DEFAULT_ROTATION_DRAFTS, rotationPriorities: DEFAULT_ROTATION_PRIORITIES,
      location: { lat: -0.28, lon: 36.07, label: 'Nakuru County — Rift Valley highlands', country: 'Kenya' },
    });
    void client.resetQueries();
  }, [identity, status, client]);

  // A farm id persisted in browser storage can outlive the farm (deleted,
  // another workspace, or another account). Every farm-scoped request would
  // then 404 "record not found", so validate it against the visible farms and
  // clear it when it no longer resolves.
  const farms = useQuery({ queryKey: ['farms'], queryFn: api.farms, staleTime: 60_000, retry: 1 });
  useEffect(() => {
    if (!farms.isSuccess) return;
    const active = useSession.getState().activeFarmId;
    if (!active) return;
    if (!(farms.data.farms ?? []).some((farm) => farm.id === active)) {
      useSession.getState().setActiveFarmId(null);
      void client.invalidateQueries();
    }
  }, [farms.isSuccess, farms.data, client]);
  return null;
}