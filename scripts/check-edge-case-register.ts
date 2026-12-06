import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CASE_ID = /^([A-Z][A-Z0-9]*)-(\d{3})$/;
const REQUIRED_CASE_FIELDS = ['Feature', 'Preconditions', 'Input', 'Unusual/failure condition', 'Expected result', 'Security implication', 'Recovery', 'Automation', 'Test location'];

export interface EdgeRegisterValidation {
  issues: string[];
  totalCases: number;
  categoryCount: number;
}

export function validateEdgeCaseRegister(markdown: string, fileExists?: (path: string) => boolean): EdgeRegisterValidation {
  const issues: string[] = [];
  const lines = markdown.split(/\r?\n/);
  const summaryEnd = lines.findIndex((line) => line.startsWith('## 1.'));
  const summaryLines = summaryEnd < 0 ? lines : lines.slice(0, summaryEnd);
  const declared = new Map<string, { minimum: number; registered: number }>();

  for (const line of summaryLines) {
    if (!line.startsWith('|')) continue;
    const cells = line.split('|').slice(1, -1).map((cell) => cell.trim());
    if (cells.length !== 6 || !/^[A-Z][A-Z0-9]*$/.test(cells[1])) continue;
    const minimum = Number(cells[2]);
    const registered = Number(cells[3]);
    if (!Number.isInteger(minimum) || !Number.isInteger(registered)) continue;
    if (declared.has(cells[1])) issues.push(`duplicate category prefix ${cells[1]} in summary`);
    declared.set(cells[1], { minimum, registered });
  }

  const seen = new Set<string>();
  const actual = new Map<string, number>();
  let totalCases = 0;
  for (const [index, line] of lines.entries()) {
    if (!line.startsWith('|')) continue;
    const cells = line.split('|').slice(1, -1).map((cell) => cell.trim());
    const id = cells[0];
    if (!id || !CASE_ID.test(id)) continue;
    totalCases += 1;
    if (cells.length !== 10) issues.push(`line ${index + 1} (${id}) has ${cells.length} cells; expected 10`);
    if (seen.has(id)) issues.push(`duplicate case ID ${id}`);
    seen.add(id);
    const prefix = id.split('-')[0];
    actual.set(prefix, (actual.get(prefix) ?? 0) + 1);

    for (const [fieldIndex, column] of REQUIRED_CASE_FIELDS.entries()) {
      if (!cells[fieldIndex + 1]) issues.push(`line ${index + 1} (${id}) is missing ${column}`);
    }
    const automation = cells[8];
    const testLocation = cells[9];
    if (automation === 'Planned' && !testLocation.startsWith('planned:')) {
      issues.push(`line ${index + 1} (${id}) marks planned coverage without a planned: location`);
    }
    if (automation === 'Existing coverage' && !/^(tests|mini-services)\//.test(testLocation)) {
      issues.push(`line ${index + 1} (${id}) claims existing coverage without a test-file path`);
    }
    if (automation === 'Existing coverage' && /^(tests|mini-services)\//.test(testLocation) && fileExists && !fileExists(testLocation)) {
      issues.push(`line ${index + 1} (${id}) claims existing coverage at missing test file ${testLocation}`);
    }
    if (testLocation.startsWith('planned:') && automation !== 'Planned') {
      issues.push(`line ${index + 1} (${id}) uses planned: location without Planned status`);
    }
  }

  for (const [prefix, declaration] of declared) {
    const count = actual.get(prefix) ?? 0;
    if (count !== declaration.registered) issues.push(`${prefix} declares ${declaration.registered} cases but has ${count}`);
    if (count < declaration.minimum) issues.push(`${prefix} has ${count} cases; minimum is ${declaration.minimum}`);
  }
  for (const prefix of actual.keys()) {
    if (!declared.has(prefix)) issues.push(`${prefix} cases have no category summary row`);
  }
  const declaredTotal = [...declared.values()].reduce((sum, category) => sum + category.registered, 0);
  if (totalCases !== declaredTotal) issues.push(`summary totals ${declaredTotal} cases but register contains ${totalCases}`);

  return { issues, totalCases, categoryCount: declared.size };
}

if (import.meta.main) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const markdown = readFileSync(join(root, 'docs/testing/TERRAFIELD_EDGE_CASE_REGISTER.md'), 'utf8');
  const result = validateEdgeCaseRegister(markdown, (path) => existsSync(join(root, path)));
  if (result.issues.length > 0) {
    console.error(result.issues.join('\n'));
    process.exitCode = 1;
  } else {
    console.log(`Validated ${result.totalCases} designed cases across ${result.categoryCount} categories; this is not an execution report.`);
  }
}
