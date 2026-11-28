const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('../tools/browser-check/node_modules/playwright');
const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const base = process.env.TEST_URL || 'http://127.0.0.1:3000';
const reportPath = process.env.TEST_REPORT_PATH || path.resolve('test-results/a11y-browser.json');
const views = [
  ['public landing', '/'],
  ['public community feed', '/#view=community'],
  ['public food systems', '/#view=food'],
  ['public water observatory', '/#view=water'],
  ['public observatory', '/#view=explorer'],
  ['public data catalogue', '/#view=sources'],
  ['public markets', '/#view=markets'],
  ['account access', '/account'],
];

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const report = { base, startedAt: new Date().toISOString(), checks: [], violations: [] };
  try {
    for (const [name, url] of views) {
      await page.goto(`${base}${url}`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(750);
      const understood = page.getByRole('button', { name: 'Understood', exact: true });
      if (await understood.isVisible().catch(() => false)) await understood.click();
      await page.addScriptTag({ content: axeSource });
      const result = await page.evaluate(async () => window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
      }));
      const violations = result.violations.map((item) => ({
        id: item.id,
        impact: item.impact,
        description: item.description,
        nodes: item.nodes.map((node) => ({ target: node.target, summary: node.failureSummary })),
      }));
      report.checks.push({ name, url, violations: violations.length, passes: result.passes.length, incomplete: result.incomplete.length });
      report.violations.push(...violations.map((violation) => ({ name, ...violation })));
    }
  } finally {
    await browser.close();
  }
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ reportPath, checks: report.checks, violations: report.violations.length }, null, 2));
  if (report.violations.some((item) => item.impact === 'serious' || item.impact === 'critical')) process.exitCode = 1;
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
