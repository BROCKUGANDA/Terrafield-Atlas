import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fieldBoundariesOverlap, parseBoundaryGeoJson, parseFieldBoundaryGeoJson } from '@/lib/geo';
import { countLegacyPlaintextRows, decryptPayload, encryptPayload, migrateLegacyStoredPayload } from '@/lib/offline/queue';

const square = (lon: number, lat: number, size = 0.001): number[][][] => [[
  [lon, lat], [lon + size, lat], [lon + size, lat + size], [lon, lat + size], [lon, lat],
]];

const polygon = (coordinates: number[][][] = square(0, 0)): { type: 'Polygon'; coordinates: number[][][] } => ({ type: 'Polygon', coordinates });

describe('field boundary validation', () => {
  test('accepts Polygon and MultiPolygon without rewriting coordinates', () => {
    const original = polygon([[[0, 0, 12], [0.001, 0, 13], [0.001, 0.001, 14], [0, 0.001, 15], [0, 0, 12]]]);
    const parsed = parseFieldBoundaryGeoJson(JSON.stringify(original));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.geometry).toEqual(original);
    expect(parsed.areaHa).toBeGreaterThan(1);
    expect(parsed.areaHa).toBeLessThan(1.3);
    expect(parsed.polygons).toBe(1);

    const multi: { type: 'MultiPolygon'; coordinates: number[][][][] } = { type: 'MultiPolygon', coordinates: [square(0, 0), square(0.01, 0.01)] };
    const parsedMulti = parseFieldBoundaryGeoJson(JSON.stringify(multi));
    expect(parsedMulti.ok).toBe(true);
    if (!parsedMulti.ok) return;
    expect(parsedMulti.geometry).toEqual(multi);
    expect(parsedMulti.areaHa).toBeGreaterThan(2);
    expect(parsedMulti.polygons).toBe(2);
  });

  test('supports interior holes and subtracts their area', () => {
    const withHole = polygon([
      [[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01], [0, 0]],
      [[0.002, 0.002], [0.004, 0.002], [0.004, 0.004], [0.002, 0.004], [0.002, 0.002]],
    ]);
    const solid = parseFieldBoundaryGeoJson(JSON.stringify(polygon(withHole.coordinates.slice(0, 1))));
    const holed = parseFieldBoundaryGeoJson(JSON.stringify(withHole));
    expect(solid.ok && holed.ok).toBe(true);
    if (!solid.ok || !holed.ok) return;
    expect(holed.areaHa).toBeLessThan(solid.areaHa);
    expect(holed.centroid.lon).toBeGreaterThan(solid.centroid.lon);
    expect(holed.centroid.lat).toBeGreaterThan(solid.centroid.lat);
  });

  test('rejects malformed, crossing, duplicate, overlapping and unsupported geometry', () => {
    const invalid: unknown[] = [
      { type: 'Feature', geometry: polygon() },
      { type: 'Point', coordinates: [0, 0] },
      { ...polygon(), crs: { type: 'name', properties: { name: 'EPSG:3857' } } },
      polygon([[[0, 0], [0.001, 0], [0.001, 0.001], [0, 0.001]]]),
      polygon([[[0, 0], [0.001, 0.001], [0, 0.001], [0.001, 0], [0, 0]]]),
      polygon([[[0, 0], [0.001, 0], [0.001, 0], [0.001, 0.001], [0, 0]]]),
      polygon([[[0, 0], [181, 0], [181, 0.001], [0, 0.001], [0, 0]]]),
      { type: 'MultiPolygon', coordinates: [square(0, 0, 0.01), square(0.005, 0.005, 0.01)] },
      polygon([
        [[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01], [0, 0]],
        [[0.02, 0.02], [0.03, 0.02], [0.03, 0.03], [0.02, 0.03], [0.02, 0.02]],
      ]),
    ];
    for (const geometry of invalid) {
      const parsed = parseFieldBoundaryGeoJson(JSON.stringify(geometry));
      expect(parsed.ok, JSON.stringify(geometry)).toBe(false);
    }
  });

  test('detects overlap between two valid field boundaries', () => {
    const a = JSON.stringify(polygon(square(0, 0)));
    const overlapping = JSON.stringify(polygon(square(0.0005, 0.0005)));
    const disjoint = JSON.stringify(polygon(square(1, 1)));
    expect(fieldBoundariesOverlap(a, overlapping)).toBe(true);
    expect(fieldBoundariesOverlap(a, disjoint)).toBe(false);
    expect(fieldBoundariesOverlap(a, '{"type":"Point","coordinates":[0,0]}')).toBe(false);
  });

  test('keeps the historical farm boundary contract strict', () => {
    expect(parseBoundaryGeoJson(JSON.stringify({ type: 'MultiPolygon', coordinates: [square(0, 0)] })).ok).toBe(false);
    expect(parseBoundaryGeoJson(JSON.stringify(polygon([
      [[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01], [0, 0]],
      [[0.002, 0.002], [0.004, 0.002], [0.004, 0.004], [0.002, 0.004], [0.002, 0.002]],
    ]))).ok).toBe(false);
  });
});

describe('offline queue privacy and shell caching', () => {
  test('encrypts payload bytes where WebCrypto is available', async () => {
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    const payload = { farmId: 'farm-1', type: 'observation', occurredAt: '2026-11-28T10:00:00.000Z', notes: 'private scouting note' };
    const stored = await encryptPayload(payload, key);
    expect(stored.encryption).toBe('aes-gcm');
    expect(JSON.stringify(stored)).not.toContain('private scouting note');
    expect(await decryptPayload(stored, key)).toEqual(payload);
  });

  test('refuses plaintext queue writes when WebCrypto is unavailable', async () => {
    const payload = { farmId: 'farm-1', type: 'observation', occurredAt: '2026-11-28T10:00:00.000Z', notes: 'private scouting note' };
    await expect(encryptPayload(payload, null)).rejects.toThrow('Secure offline storage is unavailable');
  });

  test('migrates legacy plaintext payloads to AES-GCM without changing the payload', async () => {
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    const payload = { farmId: 'farm-1', type: 'observation', occurredAt: '2026-11-28T10:00:00.000Z', notes: 'private scouting note' };
    const legacy = { encryption: 'none' as const, payload };
    const migrated = await migrateLegacyStoredPayload(legacy, key);
    expect(migrated.encryption).toBe('aes-gcm');
    expect(JSON.stringify(migrated)).not.toContain('private scouting note');
    expect(await decryptPayload(migrated, key)).toEqual(payload);
    expect(await migrateLegacyStoredPayload(migrated, key)).toBe(migrated);
    await expect(migrateLegacyStoredPayload(legacy, null)).rejects.toThrow('Secure offline storage is unavailable');
  });

  test('counts only legacy plaintext rows for the offline summary', () => {
    const payload = { farmId: 'farm-1', type: 'observation', occurredAt: '2026-11-28T10:00:00.000Z', notes: 'note' };
    expect(countLegacyPlaintextRows([])).toBe(0);
    expect(countLegacyPlaintextRows([
      { payload: { encryption: 'none', payload } },
      { payload: { encryption: 'aes-gcm', iv: 'iv', ciphertext: 'ct' } },
      { payload: { encryption: 'none', payload } },
    ])).toBe(2);
  });

  test('service worker excludes private API and RSC responses from caching', () => {
    const source = readFileSync(resolve(process.cwd(), 'public/sw.js'), 'utf8');
    expect(source).toContain("pathname.startsWith('/api/')");
    expect(source).toContain("pathname.startsWith('/_next/data/')");
    expect(source).toContain('never cached');
    expect(source).toContain("cache.put('/', response.clone())");
  });

  test('offline view exposes durable, stale, conflict and retry states', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/components/views/offline.tsx'), 'utf8');
    expect(source).toContain('export function OfflineView()');
    expect(source).toContain('Queued device copy — not current server data.');
    expect(source).toContain('Refetch latest');
    expect(source).toContain('Resolve &amp; resubmit');
    expect(source).toContain('Last successful sync');
  });
});
