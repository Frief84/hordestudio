'use strict';
// WP13 manual-equivalent interaction check: real navigation across the shell
// in Chrome and Firefox, state checks, screenshots. No provider calls.
const fs = require('node:fs'); const path = require('node:path');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();
const { firefox } = require(process.env.HORDE_PLAYWRIGHT_MODULE || 'playwright');
const OUT = path.join(__dirname, '..', 'scratch', 'root-consolidation-verify');
fs.mkdirSync(OUT, { recursive: true });
const checks = [];
const check = (name, ok, extra = '') => { checks.push({ name, ok, extra }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${extra}`); };
async function run(browser, label) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:43127/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.__hordeStartup?.readyMs, { timeout: 60000 });
  await page.waitForTimeout(4000); // deferred reconcile settles
  check(`${label}: startup ready`, true, `readyMs=${await page.evaluate(() => window.__hordeStartup.readyMs)}`);
  check(`${label}: exactly 6 worlds`, await page.evaluate(() => state.worlds.length === 6));
  check(`${label}: no conflict copies`, await page.evaluate(() => !state.worlds.some(w => w.name.endsWith('(local conflict copy)'))));
  check(`${label}: library visible`, await page.evaluate(() => !document.getElementById('library-view')?.classList.contains('hidden')));
  await page.screenshot({ path: path.join(OUT, `${label}-library.png`) });
  // Navigate via real nav buttons (companions = Virtual Humans entry point)
  for (const [view, sel, viewId] of [['worlds', '[data-view="worlds"]', 'worlds-view'], ['companions', '[data-view="companions"]', 'companions-view'], ['pip', '[data-view="pip"]', 'pip-view']]) {
    const clicked = await page.evaluate(s => { const el = document.querySelector(s); if (!el) return 'missing'; el.click(); return 'ok'; }, sel);
    await page.waitForTimeout(1500);
    check(`${label}: nav ${view}`, clicked === 'ok' && await page.evaluate(id => !document.getElementById(id)?.classList.contains('hidden'), viewId), `click=${clicked}`);
  }
  await page.screenshot({ path: path.join(OUT, `${label}-virtual-humans.png`) });
  // Chat view via the real switchView entry point, then type in the composer
  // (no send = no provider needed).
  await page.evaluate(() => switchView('chat'));
  await page.waitForTimeout(1000);
  check(`${label}: chat view visible`, await page.evaluate(() => !document.getElementById('chat-view')?.classList.contains('hidden')));
  const composer = await page.evaluate(() => { const el = document.getElementById('user-input'); if (!el) return null; el.value = 'WP13 probe'; el.dispatchEvent(new Event('input', { bubbles: true })); return el.value; });
  check(`${label}: chat composer accepts input`, composer === 'WP13 probe');
  check(`${label}: no pageerrors`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
(async () => {
  const chrome = await chromium.launch({ ...launchOptions, timeout: 120000 });
  try { await run(chrome, 'chrome'); } finally { await chrome.close(); }
  const ff = await firefox.launch({ timeout: 120000 });
  try { await run(ff, 'firefox'); } finally { await ff.close(); }
  const failed = checks.filter(c => !c.ok);
  console.log(failed.length ? `${failed.length} CHECKS FAILED` : 'ALL BROWSER CHECKS PASS');
  process.exitCode = failed.length ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
