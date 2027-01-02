'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '..');
const filename = 'Policy Panic at Bramble and Pike.horde_world';
const archivePath = `worlds/bundled/${filename}`;
const old = JSON.parse(execFileSync('git', ['show', `HEAD:${archivePath}`], { cwd: root, maxBuffer: 16 * 1024 * 1024 }));
const current = JSON.parse(fs.readFileSync(path.join(root, archivePath), 'utf8'));
const manifest = { starter: [], included: [filename] };

(async () => {
    const browser = await chromium.launch(launchOptions);
    try {
        const context = await browser.newContext();
        let served = old;
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.hostname !== 'wp03-policy-update.test') return route.abort();
            const requested = decodeURIComponent(url.pathname).slice(1);
            if (requested === 'worlds/bundled/manifest.json')
                return route.fulfill({ contentType: 'application/json', body: JSON.stringify(manifest) });
            if (requested === archivePath)
                return route.fulfill({ contentType: 'application/json', body: JSON.stringify(served) });
            const file = path.resolve(root, requested || 'index.html');
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
                return route.fulfill({ status: 404, body: '' });
            const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(file)] || 'application/octet-stream';
            return route.fulfill({ contentType: mime, body: fs.readFileSync(file) });
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const open = async () => {
            await page.goto('https://wp03-policy-update.test/');
            await page.waitForFunction(() => state.worlds.some(world => world.id === 'world_policy_panic_bramble_pike') && !saveStateInFlight);
        };
        await open();
        await page.evaluate(async () => {
            state.worlds.find(world => world.id === 'world_policy_panic_bramble_pike').name = 'My edited name';
            await saveState();
        });
        served = current;
        await open();
        const upgraded = await page.evaluate(() => {
            const world = state.worlds.find(item => item.id === 'world_policy_panic_bramble_pike');
            return { name: world.name, bundledId: world.bundledId,
                objectIds: world.entities.map(entity => entity.id), receipts: state.globalSettings.includedWorldReceipts };
        });
        assert.equal(upgraded.name, 'My edited name');
        assert.equal(upgraded.bundledId, 'policy-panic-v5');
        assert(upgraded.objectIds.includes('bp_claims_evidence_desk'));
        assert(upgraded.receipts.includes('policy-panic-v5'));
        served = { ...current, description: 'Updated file definition' };
        await open();
        await page.waitForFunction(() => state.worlds.find(item => item.id === 'world_policy_panic_bramble_pike')?.description === 'Updated file definition');
        assert.deepEqual(await page.evaluate(() => {
            const world = state.worlds.find(item => item.id === 'world_policy_panic_bramble_pike');
            return [world.name, world.description];
        }), ['My edited name', 'Updated file definition']);
        await page.evaluate(async () => {
            state.worlds = state.worlds.filter(world => world.id !== 'world_policy_panic_bramble_pike');
            await saveState();
        });
        await page.reload();
        await page.waitForFunction(() => !saveStateInFlight);
        assert.equal(await page.evaluate(() => state.worlds.some(world => world.id === 'world_policy_panic_bramble_pike')), false);
        assert.deepEqual(errors, []);
        console.log('PASS Policy Panic file update, user edit, later file replacement, and deletion receipt');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
