/** AP37: real local TinyBrain worker, linked World turn, durable reload. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '..');
const modelRoot = path.join(__dirname, 'wp03-tinybrain');

(async () => {
    for (const name of ['engine.js', 'model.bin'])
        assert(fs.existsSync(path.join(modelRoot, name)), `Local-only ${name} is required`);
    const browser = await chromium.launch(launchOptions);
    try {
        const context = await browser.newContext();
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.hostname !== 'wp03-tinybrain.test') return route.abort();
            if (url.pathname.startsWith('/labs/tinybrain3/')) {
                const name = url.pathname.split('/').at(-1);
                if (!['engine.js', 'model.bin'].includes(name)) return route.fulfill({ status: 404 });
                return route.fulfill({ contentType: name.endsWith('.js') ? 'text/javascript'
                    : 'application/octet-stream', body: fs.readFileSync(path.join(modelRoot, name)) });
            }
            if (url.pathname === '/worlds/bundled/manifest.json')
                return route.fulfill({ contentType: 'application/json', body: '{"starter":[],"included":[]}' });
            if (url.pathname === '/living-worlds/list' || url.pathname === '/living-worlds/catalog')
                return route.fulfill({ contentType: 'application/json', body: '{"worlds":[],"timelines":[]}' });
            if (url.pathname === '/living-worlds/save-definition' || url.pathname === '/living-worlds/save')
                return route.fulfill({ contentType: 'application/json', body: '{"revision":"test"}' });
            const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
                return route.fulfill({ status: 404, body: '' });
            const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(file)]
                || 'application/octet-stream';
            return route.fulfill({ contentType: mime, body: fs.readFileSync(file) });
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        page.on('dialog', dialog => dialog.accept());
        await page.goto('https://wp03-tinybrain.test/');
        await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined' && !!companionAgencyTimer);
        await page.evaluate(() => { clearInterval(companionAgencyTimer); clearInterval(companionAlwaysOnTimer); hideGlobalSettings(); });
        await page.click('#labs-modal-btn');
        await page.locator('input[name="labs-runtime"][value="tinybrain3"]').check();
        await page.click('#labs-tinybrain3-verify-btn');
        await page.waitForFunction(() => HordeLabsTinyBrain3Provider.isVerified(), null, { timeout: 30000 });
        await page.check('#labs-enabled');
        await page.locator('#labs-policy-worlds').selectOption('assist');
        await page.click('#labs-save-btn');
        const first = await page.evaluate(async () => {
            await Promise.all([saveStateInFlight, worldSaveInFlight].filter(Boolean));
            state.apiKey = 'offline';
            state.globalSettings.apiProvider = 'openrouter';
            const world = { id: 'tinybrain_persistence_fixture', name: 'TinyBrain fixture',
                model: 'offline/model', contextSize: 65536, maxTokens: 1024,
                startLocationId: 'square', locations: [
                    { id: 'square', name: 'Square', exits: [{ targetLocationId: 'market' }] },
                    { id: 'market', name: 'Market', exits: [{ targetLocationId: 'square' }] }],
                entities: [], kernel: { enabled: true, memoryMode: 'ledger', sceneDrafts: true,
                    sceneDraftProtocol: 'scene_draft_v3', resolveFirst: true, serverBindings: false },
                hudConfig: { startTimeHours: 8, timeStep: 5 },
                gameRules: { modules: { livingWorld: false } } };
            state.worlds = [world];
            state.worldInstances = { [world.id]: { sessions: [], activeSessionId: null } };
            state.activeWorldId = world.id;
            const session = prepareCurrentWorldSession();
            session.setupComplete = true;
            switchView('worldPlay'); renderWorldPlayState();
            const realFetch = window.fetch;
            let modelCalls = 0;
            window.fetch = async (url, options = {}) => {
                if (!String(url).includes('/chat/completions')) return realFetch(url, options);
                modelCalls++;
                const draft = { protocol: 'scene_draft_v3', actions: [{ kind: 'physical',
                    status: 'resolved', effects: [], response: [{ text: 'You arrive at the market.' }] }] };
                return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(draft) },
                    finish_reason: 'stop' }] }), { headers: { 'Content-Type': 'application/json' } });
            };
            document.getElementById('world-user-input').value = 'I go to the market';
            await executeWorldTurn();
            window.fetch = realFetch;
            const saved = (await HordeDB.get(`worldInstance:${world.id}`))?.sessions
                ?.find(item => item.id === session.id);
            return { modelCalls, location: session.playerLocation, savedLocation: saved?.playerLocation,
                receipts: session.worldTurnReceipts?.length || 0,
                savedReceipts: saved?.worldTurnReceipts?.length || 0,
                tinybrain: session.lastTurnAudit?.calls?.find(call => call.tinybrain3Action)?.tinybrain3Action
                    || session.history.at(-1)?.callAudit?.tinybrain3Action,
                error: document.getElementById('world-turn-error-text')?.textContent,
                config: window.HordeLabs.currentConfig() };
        });
        assert.equal(first.location, 'market', JSON.stringify(first));
        assert.equal(first.savedLocation, 'market', JSON.stringify(first));
        assert(first.receipts >= 1 && first.savedReceipts >= 1, JSON.stringify(first));
        assert.equal(first.modelCalls, 1, JSON.stringify(first));
        assert.equal(first.tinybrain?.status, 'review_approved', JSON.stringify(first));
        await page.reload();
        await page.waitForFunction(() => getCurrentWorldSession()?.playerLocation === 'market');
        const reloaded = await page.evaluate(() => ({
            location: getCurrentWorldSession().playerLocation,
            receipts: getCurrentWorldSession().worldTurnReceipts.length,
            config: HordeLabs.currentConfig(), verified: HordeLabsTinyBrain3Provider.isVerified() }));
        assert.equal(reloaded.location, 'market');
        assert(reloaded.receipts >= 1);
        assert.equal(reloaded.config.runtime, 'tinybrain3');
        assert.equal(reloaded.config.enabled, true);
        assert.equal(reloaded.verified, false);
        assert.deepEqual(errors, []);
        console.log('PASS TinyBrain 3 browser action, persisted World turn, reload, and verification reset');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
