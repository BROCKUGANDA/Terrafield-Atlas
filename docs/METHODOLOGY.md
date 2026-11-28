# Scientific methodology

## 1. Environmental trend detection ("Trend Detective" workflow)

Pipeline per variable (implementation: `src/lib/stats/analyze.ts`, primitives in `src/lib/stats/core.ts`):

1. **Temporal coverage** from stored observations; the record's dataset version and retrieval time are carried into every result.
2. **Daily → monthly aggregation**: months with < 20 valid days are excluded (never imputed); precipitation is summed (mm/month), other variables averaged. Valid observations in an excluded short month are reported separately from missing days.
3. **Missing-observation accounting**: POWER fill values (−999) and plausibility outliers become null. `missingCount` is the number of calendar days in the requested period with no valid daily observation, including absent rows and fill values; it is not a count of supplied rows.
4. **Seasonal-cycle handling**: the primary test is the **seasonal Mann-Kendall test** (Hirsch, Slack & Smith 1982; Hirsch & Slack 1984): S and its tie-corrected variance are computed *within each calendar month* and summed, so the annual cycle itself cannot manufacture a trend.
5. **Baseline statistics**: monthly climatology (mean, σ) over complete analysis years excluding the final complete year; that final year is scored as anomalies (z-scores) against the baseline; |z| ≥ 2 months are reported.
6. **Trend magnitude**: **Theil-Sen slope** — median of pooled within-month pairwise slopes divided by the *actual elapsed year difference*, with the **Sen (1968)/Gilbert (1987) rank-based 95% confidence interval**. Missing years are never compressed into adjacent array steps.
7. **Direction & significance**: two-sided raw p from the normal approximation of S. In a multi-variable request, **Benjamini-Hochberg adjusted p**, not raw p, determines the 0.05 significance flag, direction and significance narrative; both p-values are persisted in `resultJson`.
8. **Serial correlation**: a diagnostic lag-1 autocorrelation is computed from **detrended within-season ranks**, pairing only observations exactly one calendar year apart and retaining negative values. **No seasonal Hamed-Rao variance correction is applied.** Hamed-Rao was derived for the non-seasonal statistic, and the former one-term seasonal adaptation was not an exact implementation. The result therefore states this limitation and warns that positive serial correlation can make seasonal p-values and confidence intervals too liberal.
9. **Multiple testing**: **Benjamini-Hochberg FDR** across variables with a tested (non-null) raw p-value in one request. Insufficient-data results are not treated as tested hypotheses. Adjustment is applied once to completed analyses, without rerunning the statistical pipeline.
10. **Minimum evidence rule**: a complete analysis year must be wholly inside the requested period and contain all 12 usable monthly aggregates. At least **8 complete years** and ≥ 8 observations per calendar month are required before *any* significance claim; partial boundary years and incomplete interior years are excluded. Otherwise the result is "insufficient record" with period, usable/complete sample counts and missingness, and no direction, slope or p-value is emitted.
11. **Explanation**: every result ships a plain-language interpretation stating period, complete-year and usable-month sample sizes, method, elapsed-time slope with CI, raw and adjusted p when applicable, anomaly count, the seasonality guard, serial-correlation limitation and standing caveats (MERRA-2 grid cell, LST time standard, correlation ≠ causation).

Reference cross-check: the **non-seasonal** Hamed-Rao implementation in `mannKendall` was written against the published algorithm and cross-checked line-by-line with the R package `modifiedmk::mmkh` (CRAN), including detrending by Sen's slope, ACF of ranks, significant-lag zeroing and the correction-factor formula. That reference does not validate a seasonal correction, so none is claimed here.

Unit presentation follows the aggregation actually tested: rainfall slopes are reported in **mm/month per year** (with an annual-rainfall equivalent in the narrative); temperature/radiation/humidity/wetness slopes in their native units per year.

## 2. Crop-rotation decision engine

Implementation: `src/lib/crops/rotation-engine.ts` — a deterministic, pure function of (crop sequence, environmental record, soil information, farmer priorities, rule version).

### Criteria and their evidence

| Criterion | Evidence used | Rule source |
| --- | --- | --- |
| Family-sequence compatibility | botanical families of the chosen crops | Karlen et al. 1994 (repeated families concentrate pests) |
| Legume N contribution | fraction of N-fixing positions | FAO 2016 (biological N fixation) |
| Water-demand compatibility | FAO I&D Paper 33 seasonal ranges vs the best consecutive-window median/IQR rainfall from the stored POWER climatology | FAO 1979 + NASA POWER |
| Seasonal (thermal) feasibility | crop thermal class vs consecutive ≥ 12 °C / ≥ 5 °C season length from the POWER temperature climatology | FAO EcoCrop classes |
| Nutrient-balance sequence | consecutive high-N-demand non-fixing crops (penalty); legume→high-demand (benefit) | FAO extension guidance |
| Crop diversity | distinct families per position | Karlen et al. 1994 |
| Soil pH & texture suitability | measured (or SoilGrids, labeled) pH/texture vs documented ranges; > 0.5 outside the range is an incompatibility flag | FAO EcoCrop ranges |
| Staple-calorie presence | documented staple crops in sequence | FAO food-balance guidance |
| Economic viability | **not assessed** — no configured market-price source; never estimated | honesty rule |

### Scoring rules

- Farmer priorities are normalized to weights summing to 1 and distributed across criteria; the effective weights and the rule version are stored with every scenario (reproducibility: identical inputs → identical outputs, enforced by a byte-equality unit test).
- **Missing inputs remove the affected criterion from the weighted mean and reduce confidence** — they are never scored as zero. Confidence = weighted coverage of assessed criteria × data-quality factor (SoilGrids-only soil × 0.85; < 10-year record × 0.9).
- Incompatibilities (pH far out of range; thermal season too short; water demand above the p75 rainfall) are *flagged explicitly* in a dedicated list and in the narrative, not buried in the score.
- Narratives state the actual numbers ("cowpea needs 300–500 mm [FAO I&D 33]; its Sep–Dec window median rainfall is X mm (IQR a–b) in the 12-year POWER record…") and every factor card shows its weight.

### What the engine refuses to do

- Predict yields, harvests or profit.
- Treat modeled soil (SoilGrids) as equivalent to a measured test.
- Score economics without a price source.
- Invent agronomic values (catalogue rows are published ranges with citations; the catalogue is versioned).

## 3. Fire intelligence

- Detections are real VIIRS 375 m observations decoded from GIBS vector tiles (the FIRMS detection stream): latitude/longitude, acquisition date/time (UTC), satellite, day/night, confidence class (l/n/h), FRP (MW), brightness temperatures (K).
- Ingestion is per-date and bbox-bounded (≤ 12 tiles, ≤ 40 days per call), idempotent on (lat, lon, date, time, uid).
- **Honesty rules**: gap days in the GIBS archive are returned as `noDataDays` (never zero counts); the twice-daily-overpass limitation and cloud occlusion are displayed next to every fire result; the FIRMS CSV adapter's unavailability is stated rather than substituted.

## 4. Provenance

- Every external request is logged (provider, dataset, operation, URL, HTTP status, latency, bytes, correlation ID, retrieval time) in `ApiRequestLog`.
- Stored observations carry `sourceProvider` and `datasetVersion`; trend analyses store their full structured result, method and rule version; rotation scenarios store weights, scores, rule version and incompatibilities.
- The Evidence & Provenance page renders the live ledger; the compiled report embeds the most recent provenance rows.
