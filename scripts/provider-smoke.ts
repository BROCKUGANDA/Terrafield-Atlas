import { HDX_PACKAGE_URL } from '../src/lib/adapters/marketPrices';

const checks: Array<{ provider: string; url: string; validate: (body: Uint8Array, contentType: string) => string }> = [
  {
    provider: 'NASA_POWER',
    url: 'https://power.larc.nasa.gov/api/temporal/daily/point?parameters=T2M,PRECTOTCORR&community=AG&longitude=36.07&latitude=-0.28&start=20260101&end=20260102&format=JSON',
    validate: (body) => {
      const json = JSON.parse(new TextDecoder().decode(body)) as { properties?: { parameter?: Record<string, unknown> } };
      const keys = Object.keys(json.properties?.parameter ?? {});
      if (!keys.includes('T2M') || !keys.includes('PRECTOTCORR')) throw new Error('POWER response is missing requested parameters');
      return `parameters=${keys.join(',')}`;
    },
  },
  {
    provider: 'NASA_GIBS',
    url: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_CorrectedReflectance_TrueColor/default/2026-11-20/GoogleMapsCompatible_Level9/3/3/4.jpg',
    validate: (body, contentType) => {
      if (!contentType.startsWith('image/') || body.byteLength < 100) throw new Error('GIBS did not return a non-empty image');
      return `bytes=${body.byteLength}`;
    },
  },
  {
    provider: 'NASA_EONET',
    url: 'https://eonet.gsfc.nasa.gov/api/v3/events?category=wildfires&status=open&days=10&limit=5',
    validate: (body) => {
      const json = JSON.parse(new TextDecoder().decode(body)) as { events?: unknown[] };
      if (!Array.isArray(json.events)) throw new Error('EONET response has no events array');
      return `events=${json.events.length}`;
    },
  },
  {
    provider: 'ISRIC_SOILGRIDS',
    url: 'https://rest.isric.org/soilgrids/v2.0/properties/query?lon=36.0765&lat=-0.2877&property=phh2o&depth=0-5cm&value=mean',
    validate: (body) => {
      const json = JSON.parse(new TextDecoder().decode(body)) as { properties?: { layers?: unknown[] } };
      if (!Array.isArray(json.properties?.layers) || json.properties.layers.length === 0) throw new Error('SoilGrids returned no layers');
      return `layers=${json.properties.layers.length}`;
    },
  },
  {
    provider: 'HDX_WFP',
    url: HDX_PACKAGE_URL,
    validate: (body) => {
      const json = JSON.parse(new TextDecoder().decode(body)) as { result?: { resources?: unknown[] } };
      if (!Array.isArray(json.result?.resources) || json.result.resources.length === 0) throw new Error('HDX package has no resources');
      return `resources=${json.result.resources.length}`;
    },
  },
];

let failed = false;
for (const check of checks) {
  const started = Date.now();
  try {
    const response = await fetch(check.url, { signal: AbortSignal.timeout(20_000) });
    const body = new Uint8Array(await response.arrayBuffer());
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const detail = check.validate(body, response.headers.get('content-type') ?? '');
    console.log(JSON.stringify({ provider: check.provider, ok: true, status: response.status, ms: Date.now() - started, detail }));
  } catch (error) {
    failed = true;
    console.log(JSON.stringify({ provider: check.provider, ok: false, status: 0, ms: Date.now() - started, error: error instanceof Error ? error.message : String(error) }));
  }
}

if (failed) process.exitCode = 1;
