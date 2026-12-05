'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AtlasThemeId } from '@/lib/design/themes';

/**
 * Ephemeral UI overlay state (command palette, shortcuts help, mission log).
 * Deliberately NOT persisted — overlays are transient.
 */
interface UiState {
  paletteOpen: boolean;
  setPaletteOpen: (open: boolean) => void;
  helpOpen: boolean;
  setHelpOpen: (open: boolean) => void;
  logOpen: boolean;
  setLogOpen: (open: boolean) => void;
}

export const useUiStore = create<UiState>()((set) => ({
  paletteOpen: false,
  setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
  helpOpen: false,
  setHelpOpen: (helpOpen) => set({ helpOpen }),
  logOpen: false,
  setLogOpen: (logOpen) => set({ logOpen }),
}));

interface ThemeState {
  theme: AtlasThemeId;
  setTheme: (theme: AtlasThemeId) => void;
}

/**
 * Visual environment (WS1). Persisted across reloads; applied to the html
 * element as data-theme by the app shell. "mission" is the default palette
 * and intentionally sets no attribute.
 */
export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      theme: "mission",
      setTheme: (theme) => set({ theme }),
    }),
    {
      name: "terrafield-theme",
      partialize: (state) => ({ theme: state.theme }),
    },
  ),
);
