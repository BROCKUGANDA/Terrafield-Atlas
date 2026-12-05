import { afterEach, beforeEach, expect, spyOn, test } from 'bun:test';
import { db } from '@/lib/db';
import { redisRuntime } from '@/lib/redis';
import { sourceSigns } from '@/lib/source-health';
import { createFetchMock } from './fetch-mock';

const originalFetch = globalThis.fetch;
const host = globalThis as typeof globalThis & { __terraSourceProbeMem?: Map<string, unknown> };
async function clearProbeState() {
  host.__terraSourceProbeMem?.clear();
  try {
    await redisRuntime().deletePrefix('source-probe:');
    await redisRuntime().deletePrefix('source-signs:');
  } catch {
    // Redis not configured in local unit runs; in-memory fallback is cleared above.
  }
}
beforeEach(clearProbeState);
afterEach(async () => { globalThis.fetch = originalFetch; await clearProbeState(); });

test('only a sparse FIRMS 404 proves host reachability; other HTTP errors stay degraded (status 404)', async () => {
  const write = spyOn(db.dataSource, 'updateMany').mockResolvedValue({ count: 0 });
  try {
    globalThis.fetch = createFetchMock(async () => new Response(null, { status: 404 }));
    const report = await sourceSigns(true);
    const fireStream = report.signs.find((sign) => sign.key === 'FIRMS_STREAM');
    expect(report.summary.live).toBe(1);
    expect(fireStream?.state).toBe('live');
    expect(fireStream?.detail).toContain('no data established for this sampled tile/date');
    expect(report.signs.filter((sign) => sign.key !== 'FIRMS_STREAM').every((sign) => sign.state !== 'live')).toBe(true);
  } finally { write.mockRestore(); }
});

test('only a sparse FIRMS 404 proves host reachability; other HTTP errors stay degraded (status 429)', async () => {
  const write = spyOn(db.dataSource, 'updateMany').mockResolvedValue({ count: 0 });
  try {
    globalThis.fetch = createFetchMock(async () => new Response(null, { status: 429 }));
    const report = await sourceSigns(true);
    expect(report.summary.live).toBe(0);
    expect(report.signs.every((sign) => sign.state !== 'live')).toBe(true);
  } finally { write.mockRestore(); }
});

test('only a sparse FIRMS 404 proves host reachability; other HTTP errors stay degraded (status 500)', async () => {
  const write = spyOn(db.dataSource, 'updateMany').mockResolvedValue({ count: 0 });
  try {
    globalThis.fetch = createFetchMock(async () => new Response(null, { status: 500 }));
    const report = await sourceSigns(true);
    expect(report.summary.live).toBe(0);
    expect(report.signs.every((sign) => sign.state !== 'live')).toBe(true);
  } finally { write.mockRestore(); }
});

test('20 concurrent source refreshes across calls execute only six probes', async () => {
  const write = spyOn(db.dataSource, 'updateMany').mockResolvedValue({ count: 0 });
  let calls = 0;
  globalThis.fetch = createFetchMock(async () => { calls++; await Bun.sleep(30); return new Response('{}', { status: 200 }); });
  try {
    const reports = await Promise.all(Array.from({ length: 20 }, () => sourceSigns(true)));
    expect(calls).toBe(6);
    expect(reports.every((report) => report.summary.live === 6)).toBe(true);
  } finally { write.mockRestore(); }
});

test('successful endpoint responses report live and POWER uses a real daily query', async () => {
  const urls: string[] = [];
  const write = spyOn(db.dataSource, 'updateMany').mockResolvedValue({ count: 0 });
  globalThis.fetch = createFetchMock(async (input: string | URL | Request) => {
    urls.push(String(input));
    return new Response('{}', { status: 200 });
  });
  try {
    expect((await sourceSigns(true)).summary.live).toBe(6);
    expect(urls.some((url) => url.includes('/api/temporal/daily/point?'))).toBe(true);
    expect(urls.some((url) => url.includes('/stop'))).toBe(false);
  } finally { write.mockRestore(); }
});