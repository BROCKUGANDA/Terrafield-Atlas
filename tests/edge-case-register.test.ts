import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'bun:test';
import { validateEdgeCaseRegister } from '../scripts/check-edge-case-register';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const registerPath = resolve(projectRoot, 'docs/testing/TERRAFIELD_EDGE_CASE_REGISTER.md');

test('the authored register matches its declared 550 cases and category counts', () => {
  const result = validateEdgeCaseRegister(readFileSync(registerPath, 'utf8'));
  expect(result.issues).toEqual([]);
  expect(result.totalCases).toBe(550);
  expect(result.categoryCount).toBe(18);
});

test('duplicate case IDs are rejected', () => {
  const register = [
    '| Category | ID prefix | Required minimum | Register cases | Surplus | Rationale |',
    '| --- | --- | ---: | ---: | ---: | --- |',
    '| Demo cases | DEMO | 1 | 2 | 1 | test |',
    '## 1. Demo',
    '| ID | Feature | Preconditions | Input | Unusual/failure condition | Expected result | Security implication | Recovery | Automation | Test location |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    '| DEMO-001 | demo | ready | input | edge | safe | tenant | retry | Existing coverage | tests/demo.test.ts |',
    '| DEMO-001 | duplicate | ready | input | edge | safe | tenant | retry | Existing coverage | tests/demo.test.ts |',
  ].join('\n');
  expect(validateEdgeCaseRegister(register).issues).toContain('duplicate case ID DEMO-001');
});

test('existing-coverage claims are rejected when the named test file is missing', () => {
  const register = [
    '| Category | ID prefix | Required minimum | Register cases | Surplus | Rationale |',
    '| --- | --- | ---: | ---: | ---: | --- |',
    '| Demo cases | DEMO | 1 | 1 | 0 | test |',
    '## 1. Demo',
    '| ID | Feature | Preconditions | Input | Unusual/failure condition | Expected result | Security implication | Recovery | Automation | Test location |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    '| DEMO-001 | demo | ready | input | edge | safe | tenant | retry | Existing coverage | tests/demo.test.ts |',
  ].join('\n');
  expect(validateEdgeCaseRegister(register, () => false).issues).toContain('line 7 (DEMO-001) claims existing coverage at missing test file tests/demo.test.ts');
  expect(validateEdgeCaseRegister(register, () => true).issues).toEqual([]);
});
