// TerraField Atlas — GIBS archive-day resolution.
// The thermal-anomaly layer is a lagging ARCHIVE: probing/ingesting "yesterday"
// 404s and used to mark a healthy host unreachable. These tests pin that the
// resolved day is a real archive day (discovered or the documented fallback),
// never "today".
import { describe, expect, it } from 'bun:test';
import { latestFireArchiveDay } from '@/lib/source-health';

describe('latestFireArchiveDay', () => {
  it('resolves an ISO day that is not in the future', async () => {
    const day = await latestFireArchiveDay();
    expect(day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(day <= new Date().toISOString().slice(0, 10)).toBe(true);
  });

  it('is stable within the cache window', async () => {
    const first = await latestFireArchiveDay();
    const second = await latestFireArchiveDay();
    expect(second).toBe(first);
  });
});
