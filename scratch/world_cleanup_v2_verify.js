'use strict';
// Regression: fresh profile + cleanup v2 must leave exactly the 6 kept
// worlds locally and remotely after post-startup reconciliation settles.
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:43127/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__hordeStartup?.readyMs, { timeout: 30000 });
  await page.waitForTimeout(6000); // post-startup reconcile + interval-free settle
  const result = await page.evaluate(async () => ({
    local: state.worlds.map(w => w.id),
    instances: Object.keys(state.worldInstances || {}),
    cleanup: document.documentElement.dataset.worldCleanup || null,
    marker: localStorage.getItem('horde_world_cleanup_20261231_v2_done'),
    pending: localStorage.getItem('horde_world_cleanup_20261231_v2_pending'),
    remote: (await (await fetch('/living-worlds/catalog')).json()).worlds.filter(w => !w.deleted).map(w => w.worldId),
    timelines: (await (await fetch('/living-worlds/catalog')).json()).timelines.length,
  }));
  const keep = ['world_bellwether_2005', 'world_1793739264950', 'world_policy_panic_bramble_pike', 'world_aldenmere', 'world_1796755261232', 'world_vaelora_living_realm'];
  const ok = JSON.stringify([...result.local].sort()) === JSON.stringify([...keep].sort())
    && JSON.stringify([...result.remote].sort()) === JSON.stringify([...keep].sort())
    && result.timelines === 0 && result.marker === '1' && !result.pending && errors.length === 0;
  console.log(JSON.stringify({ ok, result, errors }));
  await browser.close();
  process.exitCode = ok ? 0 : 1;
})().catch(e => { console.error(e); process.exitCode = 1; });
