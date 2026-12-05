import { describe, expect, test } from "bun:test";
import { NextRequest } from "next/server";
import { powerAdapter } from "@/lib/providers/power-adapter";
import { getProvider, listDatasetCatalog, listProviderIds, registerProvider, resetProvidersForTests } from "@/lib/providers/registry";
import { canonicalSourceState } from "@/lib/design/source-status";

const VALID_REQUEST = {
  lat: 0.3476,
  lon: 32.5825,
  start: "2024-01-01",
  end: "2024-01-31",
  variables: ["T2M"] as ["T2M"],
};

describe("WS2 provider contract", () => {
  test("POWER capabilities declare coverage, license, cadence and limitations", async () => {
    const caps = await powerAdapter.getCapabilities();
    expect(caps.providerId).toBe("nasa-power");
    expect(caps.authentication).toBe("none");
    expect(caps.license).toContain("NASA");
    expect(caps.spatialResolution).toContain("0.5");
    expect(caps.limitations.length).toBeGreaterThanOrEqual(3);
    expect(powerAdapter.getAttribution().citation).toContain("NASA POWER");
    expect(powerAdapter.getLimitations()).toEqual(caps.limitations);
  });

  test("validateRequest delegates to POWER validation (no live call)", async () => {
    expect(await powerAdapter.validateRequest(VALID_REQUEST)).toEqual({ valid: true, errors: [] });
    const badLat = await powerAdapter.validateRequest({ ...VALID_REQUEST, lat: 999 });
    expect(badLat.valid).toBe(false);
    expect(badLat.errors[0]).toContain("latitude");
    const reversed = await powerAdapter.validateRequest({ ...VALID_REQUEST, start: "2024-02-01", end: "2024-01-01" });
    expect(reversed.valid).toBe(false);
  });

  test("normalize flattens series and preserves fill values as null", async () => {
    const raw = {
      lat: 0.3476, lon: 32.5825, start: "2024-01-01", end: "2024-01-02",
      series: [
        { variable: "T2M", unit: "degC", points: [ { date: "2024-01-01", value: 21.5 }, { date: "2024-01-02", value: null } ] },
      ],
      meta: {},
    };
    const out = await powerAdapter.normalize(raw);
    expect(out.dropped).toBe(0);
    expect(out.records).toEqual([
      { date: "2024-01-01", variable: "T2M", value: 21.5, unit: "degC" },
      { date: "2024-01-02", variable: "T2M", value: null, unit: "degC" },
    ]);
    expect(out.warnings[0]).toContain("missing");
  });

  test("normalize rejects malformed provider responses instead of fabricating records", () => {
    expect(() => powerAdapter.normalize(null)).toThrow("not a PowerFetchResult");
    expect(() => powerAdapter.normalize({ series: [{ variable: "T2M" }] })).toThrow("malformed series");
    expect(() => powerAdapter.normalize({ series: [{ variable: "T2M", unit: "degC", points: [{ date: 5, value: 1 }] }] })).toThrow("malformed observation");
  });
});

describe("provider registry and dataset catalog", () => {
  test("catalog derives from registered adapter capabilities", async () => {
    expect(listProviderIds()).toContain("nasa-power");
    expect(getProvider("nasa-power")).toBe(powerAdapter);
    const catalog = await listDatasetCatalog();
    const power = catalog.find((e) => e.datasetId === "nasa-power");
    expect(power).toBeTruthy();
    expect(power?.provider).toBe("NASA POWER");
    expect(power?.attribution).toBe("NASA POWER, NASA LaRC");
    expect(power?.license).toContain("NASA");
    expect(power?.authentication).toBe("none");
    expect(power?.limitations.length).toBeGreaterThanOrEqual(3);
  });

  test("duplicate registration is rejected; reset restores a clean registry", async () => {
    expect(() => registerProvider(powerAdapter)).toThrow("already registered");
    resetProvidersForTests();
    try {
      expect(listProviderIds()).toEqual([]);
      expect(await listDatasetCatalog()).toEqual([]);
    } finally {
      registerProvider(powerAdapter);
    }
    expect(listProviderIds()).toEqual(["nasa-power"]);
  });

  test("GET /api/v1/datasets serves the catalog", async () => {
    const { GET } = await import("@/app/api/v1/datasets/route");
    const res = await GET(new NextRequest("http://localhost/api/v1/datasets"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.count).toBeGreaterThanOrEqual(1);
    expect(body.datasets[0].datasetId).toBe("nasa-power");
  });
});

describe("canonical source state classifier", () => {
  test("auth and rate-limit signals take precedence over legacy state", () => {
    expect(canonicalSourceState({ legacyState: "live", httpStatus: 401 })).toBe("AUTHENTICATION_REQUIRED");
    expect(canonicalSourceState({ legacyState: "live", httpStatus: 403 })).toBe("AUTHENTICATION_REQUIRED");
    expect(canonicalSourceState({ legacyState: "degraded", httpStatus: 429 })).toBe("RATE_LIMITED");
    expect(canonicalSourceState({ legacyState: "live", credentialsConfigured: false })).toBe("CREDENTIALS_NOT_CONFIGURED");
    expect(canonicalSourceState({ legacyState: "live", httpStatus: 200, credentialsConfigured: true })).toBe("AVAILABLE");
    expect(canonicalSourceState({ legacyState: "unreachable" })).toBe("UNREACHABLE");
  });
});
