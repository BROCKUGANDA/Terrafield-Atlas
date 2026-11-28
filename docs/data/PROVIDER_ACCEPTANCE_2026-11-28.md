# Provider acceptance — 2026-11-28

Executed live public-provider requests from the development workstation. These checks establish endpoint reachability and response shape at the recorded time; they do not guarantee future availability or certify credentialed products.

| Provider | Result | HTTP | Latency | Validated response |
|---|---|---:|---:|---|
| NASA POWER | PASS | 200 | 1,869 ms | Requested `T2M` and `PRECTOTCORR` parameters present |
| NASA GIBS | PASS | 200 | 1,885 ms | Non-empty JPEG tile, 18,165 bytes |
| NASA EONET | PASS | 200 | 4,298 ms | Valid events array, 3,577-byte response |
| ISRIC SoilGrids | PASS | 200 | 2,600 ms | Non-empty property layers, 361-byte response |
| WFP/FIT Uganda via HDX | PASS | 200 | 1,283 ms | CKAN package contained two resources |

Repeat with:

```bash
bun run provider:smoke
```

## Not accepted

- **FIRMS direct API:** no `FIRMS_MAP_KEY` configured; no direct FIRMS acceptance claimed. GIBS VIIRS remains the documented detection path.
- **Quantitative MOD13Q1/SMAP:** no Earthdata/AppEEARS credentials; rendered GIBS layers remain visualization only.
- **Raster malware scanner:** no `RASTER_SCANNER_URL` configured. Uploads remain pending and unpublished. After configuring a real scanner, run `bun run scanner:smoke`; the standard EICAR test must be rejected.
- **SMS/WhatsApp/voice/push:** no provider credentials or delivery callbacks configured.
- **Onchain RPC/contract:** no production deployment configuration; support remains disabled.

## Honesty boundary

A successful HTTP response is not proof that the newest observation date is available, that spatial coverage is complete, or that a scientific product is suitable for field-level decisions. Adapter normalization, quality checks, provenance and product limitations still apply.
