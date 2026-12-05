import { describe, expect, test } from 'bun:test';
import { NAV, NAV_GROUPS, getVisibleNavigation } from '@/components/app-shell';
import type { ViewKey } from '@/components/state/store';
import { canAccessView, isPublicView, type ViewCapabilities } from '@/lib/view-access';
import { dictionaries, type Locale } from '@/lib/i18n';
import { getVisibleNavigationCommands } from '@/components/system/command-palette';

const NEW_VIEWS: ViewKey[] = ['community', 'response', 'offline', 'food', 'water', 'impact', 'hazards'];
const PUBLIC_DOMAIN_VIEWS: ViewKey[] = ['community', 'food', 'water'];
const PRIVATE_VIEW_PERMISSIONS = {
  response: 'response.read',
  offline: 'sync.write',
  impact: 'impact.read',
  hazards: 'hazard.review',
} as const satisfies Partial<Record<ViewKey, string>>;
const EXISTING_VIEWS: ViewKey[] = [
  'landing', 'dashboard', 'explorer', 'sources', 'analysis', 'farm', 'rotation',
  'markets', 'provenance', 'fire', 'reports', 'organizations', 'billing',
  'intelligence', 'admin', 'settings',
];

function capabilities(authenticated: boolean, permissions: string[] = [], isAdmin = false): ViewCapabilities {
  return { authenticated, permissions, isAdmin };
}

function visibleKeys(access?: ViewCapabilities | null): ViewKey[] {
  return getVisibleNavigation(access).flatMap((group) => group.items.map((item) => item.key));
}

describe('domain navigation registry', () => {
  test('every new view has one destination in a declared group and both locale labels', () => {
    for (const key of NEW_VIEWS) {
      const destinations = NAV.filter((item) => item.key === key);
      expect(destinations).toHaveLength(1);
      expect(NAV_GROUPS).toContain(destinations[0].group);
      for (const locale of ['en', 'sw'] satisfies Locale[]) {
        const label = dictionaries[locale][`nav.${key}`];
        expect(label).not.toBe(`nav.${key}`);
        expect(label.trim().length).toBeGreaterThan(0);
      }
    }
    for (const group of NAV_GROUPS) {
      for (const locale of ['en', 'sw'] satisfies Locale[]) {
        const label = dictionaries[locale][`nav.group.${group}`];
        expect(label).not.toBe(`nav.group.${group}`);
        expect(label.trim().length).toBeGreaterThan(0);
      }
    }
  });

  test('existing navigation destinations remain registered', () => {
    const registered = new Set(NAV.map((item) => item.key));
    for (const key of EXISTING_VIEWS) expect(registered.has(key)).toBe(true);
  });

  test('existing public and verified-account destinations keep their access behavior', () => {
    const publicKeys = visibleKeys(capabilities(false));
    for (const key of ['landing', 'dashboard', 'explorer', 'sources', 'analysis', 'fire', 'markets', 'provenance', 'reports', 'settings'] as ViewKey[]) {
      expect(publicKeys).toContain(key);
    }
    const verifiedKeys = visibleKeys(capabilities(true, ['farm.read']));
    for (const key of ['farm', 'rotation', 'organizations', 'billing', 'intelligence'] as ViewKey[]) {
      expect(verifiedKeys).toContain(key);
    }
  });

  test('command palette exposes every permitted new view and preserves existing shortcuts', () => {
    const unauthorized = getVisibleNavigationCommands(capabilities(true)).map((item) => item.key);
    for (const key of PUBLIC_DOMAIN_VIEWS) expect(unauthorized).toContain(key);
    for (const key of Object.keys(PRIVATE_VIEW_PERMISSIONS) as ViewKey[]) expect(unauthorized).not.toContain(key);

    const authorized = getVisibleNavigationCommands(capabilities(true, [...Object.values(PRIVATE_VIEW_PERMISSIONS), 'farm.read']));
    const keys = authorized.map((item) => item.key);
    for (const key of NEW_VIEWS) expect(keys).toContain(key);
    expect(new Set(keys).size).toBe(keys.length);

    const shortcuts = {
      landing: 'O', dashboard: 'D', explorer: 'E', sources: 'C', analysis: 'A', fire: 'F',
      farm: 'W', rotation: 'R', markets: 'M', reports: 'B', organizations: 'G', billing: 'U',
      intelligence: 'I', provenance: 'P', settings: 'S',
    } as const satisfies Partial<Record<ViewKey, string>>;
    for (const [key, shortcut] of Object.entries(shortcuts) as [ViewKey, string][]) {
      expect(authorized.find((item) => item.key === key)?.shortcut).toBe(shortcut);
    }
  });

  test('rendered groups are non-empty, unique, and contain only accessible destinations', () => {
    const allPermissions = [...Object.values(PRIVATE_VIEW_PERMISSIONS)];
    const identities = [
      undefined,
      capabilities(false),
      capabilities(true),
      capabilities(true, allPermissions),
      capabilities(true, allPermissions, true),
    ];
    for (const identity of identities) {
      const groups = getVisibleNavigation(identity);
      expect(groups.length).toBeGreaterThan(0);
      expect(new Set(groups.map((group) => group.key)).size).toBe(groups.length);
      for (const group of groups) {
        expect(group.items.length).toBeGreaterThan(0);
        for (const item of group.items) expect(canAccessView(item.key, identity)).toBe(true);
      }
    }
  });
});

describe('domain view authorization', () => {
  test('public users can open community, food, and water public surfaces', () => {
    for (const key of PUBLIC_DOMAIN_VIEWS) {
      expect(isPublicView(key)).toBe(true);
      expect(canAccessView(key, capabilities(false))).toBe(true);
      expect(canAccessView(key, undefined)).toBe(true);
      expect(visibleKeys(capabilities(false))).toContain(key);
      expect(visibleKeys(undefined)).toContain(key);
    }
  });

  test('public and unresolved identities cannot open private workspaces or administration', () => {
    for (const identity of [undefined, capabilities(false), capabilities(true)]) {
      for (const key of Object.keys(PRIVATE_VIEW_PERMISSIONS) as ViewKey[]) {
        expect(canAccessView(key, identity)).toBe(false);
        expect(visibleKeys(identity)).not.toContain(key);
      }
      expect(canAccessView('admin', identity)).toBe(false);
      expect(visibleKeys(identity)).not.toContain('admin');
    }
  });

  test('each server permission opens only its corresponding private domain view', () => {
    for (const [key, permission] of Object.entries(PRIVATE_VIEW_PERMISSIONS) as [ViewKey, string][]) {
      const identity = capabilities(true, [permission]);
      expect(canAccessView(key, identity)).toBe(true);
      expect(visibleKeys(identity)).toContain(key);
      for (const otherKey of Object.keys(PRIVATE_VIEW_PERMISSIONS) as ViewKey[]) {
        if (otherKey !== key) expect(canAccessView(otherKey, identity)).toBe(false);
      }
    }
  });

  test('platform-admin capability alone opens administration but not private domain workspaces', () => {
    const identity = capabilities(true, [], true);
    expect(canAccessView('admin', identity)).toBe(true);
    expect(visibleKeys(identity)).toContain('admin');
    for (const key of Object.keys(PRIVATE_VIEW_PERMISSIONS) as ViewKey[]) {
      expect(canAccessView(key, identity)).toBe(false);
    }
  });

  test('authorized users can reach every new destination without duplicate navigation', () => {
    const identity = capabilities(true, Object.values(PRIVATE_VIEW_PERMISSIONS));
    const keys = visibleKeys(identity);
    for (const key of NEW_VIEWS) expect(keys).toContain(key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
