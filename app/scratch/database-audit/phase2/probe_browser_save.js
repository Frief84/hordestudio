'use strict';
// Phase-2 feasibility probe: can saveState/HordeDB be measured in an
// isolated browser profile (fresh IndexedDB, system Chrome, static files)?
// No productive data is touched: fresh --user-data-dir under
// phase2/results/, static http.server only, bridge not started.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

async function main() {
  const port = 18099;
  const server = spawn('python', ['-u', '-m', 'http.server', String(port), '--bind', '127.0.0.1', '--directory', ROOT],
    { stdio: 'pipe' });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server did not start')), 15000);
    server.stdout.on('data', d => { if (String(d).includes('Serving HTTP')) { clearTimeout(timer); resolve(); } });
    server.stderr.on('data', d => { if (String(d).includes('Serving HTTP')) { clearTimeout(timer); resolve(); } });
    server.on('exit', () => reject(new Error('server exited early')));
  });
  console.log('static server on', port);
  const profile = path.join(__dirname, 'results', 'browser-profile');
  fs.rmSync(profile, { recursive: true, force: true });
  let context;
  try {
    context = await chromium.launchPersistentContext(profile, { executablePath: CHROME, headless: true,
      args: ['--no-sandbox'] });
    const page = await context.newPage();
    page.on('console', m => { if (m.type() === 'error') console.log('PAGE ERROR:', m.text().slice(0, 300)); });
    page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 300)));
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.__hordeStartup?.readyMs !== undefined, null, { timeout: 60000 })
      .catch(e => console.log('readyMs wait:', e.message.slice(0, 200)));
    const probe = await page.evaluate(async () => {
      const out = { startup: window.__hordeStartup || null,
        hordeDB: typeof HordeDB, stateType: typeof state,
        safeJsonClone: typeof safeJsonClone };
      try {
        const t0 = performance.now();
        await HordeDB.set('__phase2_probe', { hello: 'world', n: 1 });
        out.set_ms = performance.now() - t0;
        out.read_back = await HordeDB.get('__phase2_probe');
        const t1 = performance.now();
        await HordeDB.delete('__phase2_probe');
        out.delete_ms = performance.now() - t1;
      } catch (e) { out.hordeDB_error = String(e).slice(0, 300); }
      return out;
    });
    console.log(JSON.stringify(probe, null, 2));
  } finally {
    if (context) await context.close();
    server.kill();
    fs.rmSync(profile, { recursive: true, force: true });
  }
}
main().catch(e => { console.error('PROBE FAILED:', e.message.slice(0, 500)); process.exit(1); });
