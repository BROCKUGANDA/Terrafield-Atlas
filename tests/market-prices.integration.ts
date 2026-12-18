import { afterAll, expect, spyOn, test } from 'bun:test';
import { NextRequest } from 'next/server';
import { createPostgresTestDatabase, deployMigrations } from './postgres-test-database';

const database = await createPostgresTestDatabase('market_semantics');
const __previousDatabaseUrl = process.env.DATABASE_URL;
process.env.DATABASE_URL = database.url;
const migration = deployMigrations(database.url);
if (migration.status !== 0) throw new Error(`${migration.stdout}\n${migration.stderr}`);
// Prisma binds DATABASE_URL at module load, so DB-dependent imports must follow the disposable schema setup.

const { db } = await import('@/lib/db');
const { ingestMarketPrices, queryMarketPrices } = await import('@/lib/markets');
const { GET } = await import('@/app/api/v1/markets/prices/route');
import * as http from '@/lib/http';

const csvUrl = 'https://data.humdata.org/test-market-prices.csv';
const csv = [
  'date,admin1,market,market_id,commodity,commodity_id,unit,pricetype,currency,price,category,source_record_id',
  '2026-11-15,Kampala,Owino,258,Maize,51,KG,Retail,UGX,1300,cereals,wfp-row-retail',
  '2026-11-15,Kampala,Owino,258,Maize,51,KG,,UGX,900,cereals,wfp-row-unknown',
].join('\r\n');

afterAll(async () => {
  await db.$disconnect();
  if (__previousDatabaseUrl === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = __previousDatabaseUrl;
  await database.drop();
});

test('market ingestion persists type, area, source identity and filters incomparable series', async () => {
  let packageCalls = 0;
  let csvCalls = 0;
  const fetchSpy = spyOn(http, 'resilientFetch').mockImplementation(async (url: string) => {
    if (url.includes('/api/3/action/package_show')) {
      packageCalls++;
      const body = new TextEncoder().encode(JSON.stringify({ success: true, result: {
        title: 'Uganda food prices',
        resources: [{ id: 'resource-csv', name: 'market-prices.csv', format: 'CSV', url: csvUrl, last_modified: '2026-11-20T00:00:00Z' }],
      } })).buffer;
      return { ok: true, status: 200, body, latencyMs: 1, attempts: 1 };
    }
    if (url.includes('test-market-prices.csv')) {
      csvCalls++;
      const body = new TextEncoder().encode(csv).buffer;
      return { ok: true, status: 200, body, latencyMs: 1, attempts: 1 };
    }
    throw new Error(`unexpected market test URL: ${url}`);
  });

  const ingested = await ingestMarketPrices();
  expect(packageCalls).toBe(1);
  expect(csvCalls).toBe(1);
  expect(ingested.counts.inserted).toBe(2);
  const rows = await db.marketPrice.findMany({ orderBy: { priceType: 'asc' } });
  expect(rows).toHaveLength(2);
  expect(rows.map((row) => row.priceType)).toEqual(['retail', 'unknown']);
  expect(rows.map((row) => row.administrativeArea)).toEqual(['Kampala', 'Kampala']);
  expect(rows.map((row) => row.sourceRecordId)).toEqual(['wfp-row-retail', 'wfp-row-unknown']);
  expect(rows.every((row) => row.validationStatus === 'structurally_valid')).toBe(true);

  const retail = await queryMarketPrices({
    commodityId: '51', marketId: '258', priceType: 'retail', validationStatus: 'structurally_valid',
    from: '2026-11-01', to: '2026-11-30',
  });
  expect(retail.selection).toMatchObject({ priceType: 'retail', validationStatus: 'structurally_valid', administrativeArea: 'Kampala' });
  expect(retail.series.map((point) => point.median)).toEqual([1300]);

  const unknown = await queryMarketPrices({
    commodityId: '51', marketId: '258', priceType: 'unknown', validationStatus: 'structurally_valid',
    from: '2026-11-01', to: '2026-11-30',
  });
  expect(unknown.selection.priceType).toBe('unknown');
  expect(unknown.series.map((point) => point.median)).toEqual([900]);

  const routeResponse = await GET(new NextRequest('https://markets.example.test/api/v1/markets/prices?commodityId=51&marketId=258&priceType=retail&validationStatus=structurally_valid&from=2026-11-01&to=2026-11-30'));
  expect(routeResponse.status).toBe(200);
  expect((await routeResponse.json()).selection.priceType).toBe('retail');

  await ingestMarketPrices();
  expect(packageCalls).toBe(2);
  expect(csvCalls).toBe(2);
  expect(await db.marketPrice.count()).toBe(2);
  fetchSpy.mockRestore();
});
