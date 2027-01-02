/** Measure actual IndexedDB shard sizes and decode times for 100-turn sessions. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();

const root = path.resolve(__dirname, '..');
const audit = path.join(__dirname, 'living_worlds_snapshot_20261113');
const baseline = JSON.stringify(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(audit,
    'baseline_session_100.json.gz')))));
const compact = fs.readFileSync(path.join(audit, 'compact_session_100.json'), 'utf8');

(async () => {
    const browser = await chromium.launch(launchOptions);
    try {
        const results = [];
        for (const [label, body] of [['baseline', baseline], ['compact', compact]]) {
            const context = await browser.newContext();
            await context.route('**/*', route => {
                const url = new URL(route.request().url());
                if (url.hostname !== 'snapshot-storage.test') return route.abort();
                if (url.pathname === '/fixture.json')
                    return route.fulfill({ contentType: 'application/json', body });
                const target = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
                if (!target.startsWith(root + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile())
                    return route.fulfill({ status: 404, body: '' });
                return route.fulfill({ contentType: { '.html': 'text/html', '.js': 'text/javascript',
                    '.css': 'text/css' }[path.extname(target)] || 'application/octet-stream', body: fs.readFileSync(target) });
            });
            const page = await context.newPage();
            await page.goto('https://snapshot-storage.test/');
            await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined' && !!companionAgencyTimer,
                null, { timeout: 30000 });
            await page.evaluate(() => { clearInterval(companionAgencyTimer); clearInterval(companionAlwaysOnTimer); });
            await page.waitForFunction(() => !saveStateInFlight && !worldSaveInFlight && !virtualHumanSaveInFlight,
                null, { timeout: 30000 });
            const result = await page.evaluate(async () => {
                const session = await (await fetch('/fixture.json')).json();
                const key = 'worldInstance:snapshot_storage_fixture';
                const start = performance.now();
                await HordeDB.setMultiple({ [key]: { activeSessionId: session.id, sessions: [session] } });
                const writeMs = Math.round(performance.now() - start);
                const raw = await new Promise((resolve, reject) => {
                    const tx = HordeDB.db.transaction('state', 'readonly');
                    const req = tx.objectStore('state').get(key);
                    req.onsuccess = () => resolve(req.result);
                    req.onerror = () => reject(req.error);
                });
                const readMs = [];
                for (let index = 0; index < 3; index++) {
                    const start = performance.now();
                    const restored = await HordeDB.get(key);
                    readMs.push(Math.round(performance.now() - start));
                    if (restored.sessions[0].history.length !== 200) throw new Error('Lost history');
                }
                return { serialBytes: new TextEncoder().encode(JSON.stringify(session)).length,
                    historyEntries: session.history.length,
                    shardBlobBytes: raw?.blob?.size || 0, writeMs, readMs,
                    storageUsageBytes: (await navigator.storage.estimate()).usage };
            });
            results.push({ label, ...result });
            console.log(JSON.stringify(results.at(-1)));
            await context.close();
        }
        assert(results[0].shardBlobBytes > results[1].shardBlobBytes * 5);
        assert.equal(results[0].historyEntries, 200);
        assert.equal(results[1].historyEntries, 200);
        fs.writeFileSync(path.join(audit, 'indexeddb_comparison.json'), JSON.stringify(results, null, 2));
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
