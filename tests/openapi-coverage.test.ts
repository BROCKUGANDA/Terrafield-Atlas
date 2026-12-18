// ORZARYN-style drift guard for TerraField: the published OpenAPI document must
// cover every /api/v1 route file. When a route is added and not documented this
// test fails and names the missing path, so the public API contract cannot
// silently lag the code.
import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { openApiDocument } from '@/lib/openapi';

const API_ROOT = join(import.meta.dir, '..', 'src', 'app', 'api', 'v1');

function routeFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...routeFiles(full));
    else if (entry === 'route.ts') out.push(full);
  }
  return out;
}

function openApiPath(file: string): string {
  const rel = '/' + relative(API_ROOT, file).replaceAll('\\', '/').replace(/\/route\.ts$/, '');
  return rel === '/route.ts' ? '/' : rel.replace(/\[([^\]]+)\]/g, '{$1}');
}

describe('OpenAPI document covers every API route', () => {
  it('has no undocumented /api/v1 route', () => {
    const documented = new Set(Object.keys(openApiDocument.paths));
    const missing = routeFiles(API_ROOT).map(openApiPath).filter((p) => !documented.has(p)).sort();
    expect(missing).toEqual([]);
  });
});
