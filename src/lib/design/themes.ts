/**
 * TerraField Atlas design-system themes (Workstream 1).
 *
 * Four coordinated visual environments from the product directive, expressed
 * as CSS-variable token sets. The default "mission" theme is the pre-existing
 * :root palette in globals.css and needs no data-theme attribute; selecting
 * another theme sets data-theme on the html element, and globals.css re-points the semantic variables.
 * Status colors (signal, caution, crit) intentionally stay constant across
 * themes: status meaning must not shift with the visual environment.
 */

export type AtlasThemeId =
  | "mission"
  | "observatory"
  | "fieldwork"
  | "intelligence"
  | "response";

export interface AtlasThemeTokens {
  void: string;
  panel: string;
  panel2: string;
  ink: string;
  dim: string;
  faint: string;
  accent: string;
  accentForeground: string;
}

export interface AtlasTheme {
  id: AtlasThemeId;
  label: string;
  environment: string;
  tokens: AtlasThemeTokens;
}

export const ATLAS_THEMES: AtlasTheme[] = [
  {
    id: "observatory",
    label: "Observatory",
    environment: "Global Earth intelligence",
    tokens: {
      void: "#071321", panel: "#0B1B2B", panel2: "#10283A",
      ink: "#E6F4FF", dim: "#91A8BA", faint: "#7E97AD",
      accent: "#6ED5C3", accentForeground: "#071321",
    },
  },
  {
    id: "fieldwork",
    label: "Fieldwork",
    environment: "Farming and community tools",
    tokens: {
      void: "#111B17", panel: "#1B2B23", panel2: "#24382C",
      ink: "#D0DECF", dim: "#A9C4A1", faint: "#8FAE94",
      accent: "#B4DB8D", accentForeground: "#111B17",
    },
  },
  {
    id: "intelligence",
    label: "Intelligence",
    environment: "Scientific analysis",
    tokens: {
      void: "#171525", panel: "#282340", panel2: "#332C52",
      ink: "#D5C9E9", dim: "#B0A6D6", faint: "#968CC0",
      accent: "#C6B5FF", accentForeground: "#171525",
    },
  },
  {
    id: "response",
    label: "Response",
    environment: "Operational response coordination",
    tokens: {
      void: "#1D1913", panel: "#33281B", panel2: "#423320",
      ink: "#E9D7B7", dim: "#C9B18C", faint: "#A98F6D",
      accent: "#F4C77A", accentForeground: "#1D1913",
    },
  },
];

function channelLuminance(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(hex: string): number {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!m) throw new Error("expected #RRGGBB hex color, got: " + hex);
  const n = parseInt(m[1], 16);
  const r = channelLuminance((n >> 16) & 255);
  const g = channelLuminance((n >> 8) & 255);
  const b = channelLuminance(n & 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

export interface ThemeContrastPair {
  theme: string;
  pair: string;
  ratio: number;
}

export function themeContrastReport(): ThemeContrastPair[] {
  const pairs: ThemeContrastPair[] = [];
  for (const theme of ATLAS_THEMES) {
    const t = theme.tokens;
    pairs.push({ theme: theme.id, pair: "ink/panel", ratio: contrastRatio(t.ink, t.panel) });
    pairs.push({ theme: theme.id, pair: "dim/panel", ratio: contrastRatio(t.dim, t.panel) });
    pairs.push({ theme: theme.id, pair: "faint/panel", ratio: contrastRatio(t.faint, t.panel) });
    pairs.push({ theme: theme.id, pair: "ink/void", ratio: contrastRatio(t.ink, t.void) });
    pairs.push({ theme: theme.id, pair: "accentForeground/accent", ratio: contrastRatio(t.accentForeground, t.accent) });
  }
  return pairs;
}

export function isAtlasThemeId(value: string): value is AtlasThemeId {
  return value === "mission" || ATLAS_THEMES.some((t) => t.id === value);
}

export function themeById(id: AtlasThemeId): AtlasTheme | null {
  return ATLAS_THEMES.find((t) => t.id === id) ?? null;
}
