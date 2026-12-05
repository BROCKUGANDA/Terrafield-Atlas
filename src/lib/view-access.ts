import type { ViewKey } from '@/components/state/store';

import type { AccountCapabilities } from '@/lib/api-client';

export type ViewCapabilities = Pick<AccountCapabilities, 'authenticated' | 'isAdmin' | 'permissions'>;

/** Views with an intentionally public, read-only server surface. */
const PUBLIC_VIEWS: Partial<Record<ViewKey, true>> = {
  landing: true,
  dashboard: true,
  explorer: true,
  sources: true,
  analysis: true,
  fire: true,
  markets: true,
  provenance: true,
  reports: true,
  settings: true,
  community: true,
  food: true,
  water: true,
};

/** Server permissions required for private domain workspaces. */
const VIEW_PERMISSIONS: Partial<Record<ViewKey, readonly string[]>> = {
  response: ['response.read'],
  offline: ['sync.write'],
  impact: ['impact.read'],
  hazards: ['hazard.review'],
  farm: ['farm.read'],
  rotation: ['farm.read'],
};

export function isPublicView(view: ViewKey): boolean {
  return PUBLIC_VIEWS[view] === true;
}

/**
 * Navigation and deep-link authorization share this server-authoritative policy.
 * Public views expose only their public read surface; their private panels remain
 * permission-gated inside the view. Unknown/missing capabilities never grant access.
 */
export function canAccessView(view: ViewKey, capabilities?: ViewCapabilities | null): boolean {
  if (isPublicView(view)) return true;
  if (capabilities?.authenticated !== true) return false;
  if (view === 'admin') return capabilities.isAdmin === true;

  const requiredPermissions = VIEW_PERMISSIONS[view];
  if (!requiredPermissions) return true;
  return Array.isArray(capabilities.permissions)
    && requiredPermissions.some((permission) => capabilities.permissions.includes(permission));
}
