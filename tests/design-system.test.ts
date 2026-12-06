import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ATLAS_THEMES, contrastRatio, isAtlasThemeId, themeContrastReport } from "@/lib/design/themes";
import {
  SOURCE_STATUS_META,
  isSourceStatusState,
  legacySourceSignMeta,
  mapLegacyLiveState,
  sourceStatusMeta,
} from "@/lib/design/source-status";
import { canAccessView } from "@/lib/view-access";

describe("WS1 visual environments", () => {
  test("four directive themes exist with unique ids", () => {
    expect(ATLAS_THEMES.map((t) => t.id)).toEqual(["observatory", "fieldwork", "intelligence", "response"]);
    expect(isAtlasThemeId("mission")).toBe(true);
    expect(isAtlasThemeId("neon")).toBe(false);
  });

  test("every text/background token pair meets WCAG AA 4.5:1", () => {
    const report = themeContrastReport();
    expect(report).toHaveLength(20);
    for (const pair of report) {
      expect(pair.ratio, pair.theme + " " + pair.pair).toBeGreaterThanOrEqual(4.5);
    }
  });

  test("contrastRatio is symmetric and black/white is 21:1", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 1);
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 1);
  });

  test("globals.css carries each theme block synced to the TS tokens", () => {
    const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
    for (const theme of ATLAS_THEMES) {
      expect(css).toContain('[data-theme="' + theme.id + '"]');
      expect(css.toLowerCase()).toContain(theme.tokens.panel.toLowerCase());
      expect(css.toLowerCase()).toContain(theme.tokens.void.toLowerCase());
      expect(css.toLowerCase()).toContain(theme.tokens.ink.toLowerCase());
      expect(css.toLowerCase()).toContain(theme.tokens.accent.toLowerCase());
    }
  });
});

describe("canonical source status (directive 6.7)", () => {
  test("all nine states carry a label and description (never color alone)", () => {
    expect(SOURCE_STATUS_META).toHaveLength(9);
    for (const meta of SOURCE_STATUS_META) {
      expect(meta.label.length).toBeGreaterThan(0);
      expect(meta.description.length).toBeGreaterThan(10);
      expect(isSourceStatusState(meta.state)).toBe(true);
    }
    expect(isSourceStatusState("LIVE")).toBe(false);
  });

  test("legacy probe vocabulary maps honestly", () => {
    expect(mapLegacyLiveState("live")).toBe("AVAILABLE");
    expect(mapLegacyLiveState("degraded")).toBe("DEGRADED");
    expect(mapLegacyLiveState("unreachable")).toBe("UNREACHABLE");
    expect(mapLegacyLiveState("checking")).toBe("DEGRADED");
    expect(mapLegacyLiveState("something-new")).toBe("DEGRADED");
    expect(sourceStatusMeta("COVERAGE_GAP").tone).toBe("info");
  });

  test("live source-sign chips use canonical labels without hiding checking", () => {
    expect(legacySourceSignMeta("live")).toMatchObject({ label: "AVAILABLE" });
    expect(legacySourceSignMeta("live").description).toContain("Source responded");
    expect(legacySourceSignMeta("degraded").label).toBe("DEGRADED");
    expect(legacySourceSignMeta("unreachable").label).toBe("UNREACHABLE");
    expect(legacySourceSignMeta("checking")).toEqual({
      label: "CHECKING",
      description: "Probe in flight; availability has not been established yet.",
    });
  });
});

describe("permission-aware navigation (WS1)", () => {
  const member = { authenticated: true, isAdmin: false, permissions: ["farm.read", "org.read", "analysis.run"] };
  const viewerOnly = { authenticated: true, isAdmin: false, permissions: ["farm.read"] };

  test("private workspaces require their server permission", () => {
    expect(canAccessView("farm", member)).toBe(true);
    expect(canAccessView("farm", viewerOnly)).toBe(true);
    expect(canAccessView("farm", { authenticated: true, isAdmin: false, permissions: [] })).toBe(false);
    expect(canAccessView("organizations", member)).toBe(true);
    expect(canAccessView("organizations", viewerOnly)).toBe(true); // preserved behavior: any verified account
    expect(canAccessView("intelligence", member)).toBe(true);
    expect(canAccessView("intelligence", viewerOnly)).toBe(true); // preserved behavior: visibility ungated; execution requires analysis.run server-side
  });

  test("billing stays visible to verified accounts; management remains server-gated", () => {
    const personal = { authenticated: true, isAdmin: false, permissions: ["farm.read", "billing.manage", "analysis.run"] };
    expect(canAccessView("billing", personal)).toBe(true);
    expect(canAccessView("billing", member)).toBe(true); // visibility ungated by design; manage actions check billing.manage server-side
  });

  test("anonymous users keep only public views; admin stays admin-only", () => {
    expect(canAccessView("explorer", null)).toBe(true);
    expect(canAccessView("farm", null)).toBe(false);
    expect(canAccessView("admin", member)).toBe(false);
    expect(canAccessView("admin", { authenticated: true, isAdmin: true, permissions: [] })).toBe(true);
  });
});
