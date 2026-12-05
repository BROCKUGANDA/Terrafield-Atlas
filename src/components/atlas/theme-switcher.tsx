"use client";

import { Palette } from "lucide-react";
import { ATLAS_THEMES, isAtlasThemeId } from "@/lib/design/themes";
import type { AtlasThemeId } from "@/lib/design/themes";
import { useThemeStore } from "@/components/state/ui-store";

/**
 * Visual-environment switcher (WS1). "Mission" is the default console palette
 * (no data-theme attribute); the four directive environments re-point the
 * semantic CSS variables. Choice persists across reloads.
 */
export function AtlasThemeSwitcher() {
  const theme = useThemeStore((s) => s.theme);
  const setTheme = useThemeStore((s) => s.setTheme);
  const onChange = (value: string) => {
    if (isAtlasThemeId(value)) setTheme(value as AtlasThemeId);
  };
  return (
    <span className="flex items-center gap-1.5" data-tour="hdr-theme">
      <Palette className="h-4 w-4 text-faint" aria-hidden />
      <label className="sr-only" htmlFor="atlas-theme-select">Visual environment</label>
      <select
        id="atlas-theme-select"
        aria-label="Visual environment"
        value={theme}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 rounded-md border border-edge bg-panel-2 px-2 text-[11px] text-dim outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"
      >
        <option value="mission">Mission</option>
        {ATLAS_THEMES.map((t) => (
          <option key={t.id} value={t.id}>{t.label}</option>
        ))}
      </select>
    </span>
  );
}
