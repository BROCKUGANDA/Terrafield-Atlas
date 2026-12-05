import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const testsDirectory = join(projectRoot, 'tests');
const suites = readdirSync(testsDirectory)
  .filter((name) => name.endsWith('.integration.ts'))
  .sort();

let failed = false;
for (const suite of suites) {
  const path = join(testsDirectory, suite);
  console.log(`\n=== ${suite} ===`);
  const result = spawnSync(process.execPath, ['test', path], {
    cwd: projectRoot,
    env: process.env,
    stdio: 'inherit',
    timeout: 300_000,
  });
  if (result.error) {
    console.error(`${suite}: ${result.error.message}`);
    failed = true;
  } else if (result.status !== 0) {
    console.error(`${suite}: exited with ${result.status ?? 'no status'}`);
    failed = true;
  }
}

if (failed) process.exitCode = 1;
