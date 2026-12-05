import { apiHandler, jsonResponse } from "@/lib/api/helpers";
import { listDatasetCatalog } from "@/lib/providers/registry";

/**
 * GET /api/v1/datasets — dataset catalog derived from registered provider
 * adapters (WS2). Public metadata only: provider, product, license,
 * coverage, cadence and limitations. Live availability probing stays on
 * GET /api/v1/system/sources and is intentionally not merged here.
 */
export const GET = apiHandler(async (_req, { correlationId }) => {
  const datasets = await listDatasetCatalog();
  return jsonResponse(
    {
      checkedAt: new Date().toISOString(),
      count: datasets.length,
      datasets,
    },
    { correlationId },
  );
});
