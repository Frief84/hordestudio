/** Isolated browser check for per-timeline file saves and collision-safe import. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '..');

(async () => {
    const writes = [];
    const browser = await chromium.launch(launchOptions);
    try {
        const context = await browser.newContext();
        await context.route('**/*', async route => {
            const url = new URL(route.request().url());
            if (url.hostname !== 'living-world-files.test') return route.abort();
            if (url.pathname === '/living-worlds/list')
                return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ timelines: [] }) });
            if (url.pathname === '/living-worlds/save') {
                const payload = JSON.parse(route.request().postData());
                writes.push(payload);
                if (payload.world.name === 'Rollback Fixture')
                    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"injected disk failure"}' });
                return route.fulfill({ contentType: 'application/json', body: '{"file":"test.liv_world"}' });
            }
            const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
                return route.fulfill({ status: 404, body: '' });
            const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream';
            return route.fulfill({ contentType: mime, body: fs.readFileSync(file) });
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto('https://living-world-files.test/');
        await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined' && !!companionAgencyTimer, null, { timeout: 30000 });
        await page.evaluate(() => {
            clearInterval(companionAgencyTimer);
            clearInterval(companionAlwaysOnTimer);
        });
        await page.waitForFunction(() => !saveStateInFlight && !worldSaveInFlight, null, { timeout: 30000 });
        const result = await page.evaluate(async () => {
            window.confirm = () => true;
            const world = safeJsonClone(state.worlds[0]);
            world.id = 'living_file_fixture';
            world.name = 'File Fixture';
            world.locations = [...(world.locations || []),
                { id: 'only_one', name: 'Only One', sessionOrigin: 'one', exits: [] },
                { id: 'only_two', name: 'Only Two', sessionOrigin: 'two', exits: [] }];
            state.worlds.push(world);
            state.worldInstances[world.id] = { activeSessionId: 'one', sessions: [
                { id: 'one', name: 'One', history: [], inventory: ['apple'] },
                { id: 'two', name: 'Two', history: [], inventory: ['sword'] }
            ] };
            state.activeWorldId = world.id;
            await saveWorldsState();
            state.worldInstances[world.id].activeSessionId = 'two';
            await saveWorldsState();
            const before = state.worlds.find(item => item.id === world.id);
            const imported = await importLivingWorldState({ world: before,
                timeline: { id: 'one', name: 'One', history: [], inventory: ['apple'] } }, 'test');
            const copy = state.worlds.find(item => item.name === 'File Fixture (imported)');
            const rejected = safeJsonClone(before);
            rejected.id = 'rollback_fixture';
            rejected.name = 'Rollback Fixture';
            let rollbackError = false;
            try {
                await importLivingWorldState({ world: rejected,
                    timeline: { id: 'rollback_timeline', name: 'Rollback', history: [] } }, 'test');
            } catch (error) { rollbackError = /injected disk failure/.test(error.message); }
            const storedWorlds = await HordeDB.get('worlds');
            const storedIds = await HordeDB.get('worldInstanceIndex');
            const storedMedia = await HordeDB.get('worldMediaAssets');
            return { imported, originalExists: state.worlds.includes(before),
                copied: !!copy && copy.id !== before.id && state.worldInstances[copy.id].sessions.length === 1,
                rollbackClean: rollbackError && !state.worlds.some(item => item.id === rejected.id)
                    && !storedWorlds.some(item => item.id === rejected.id)
                    && !storedIds.includes(rejected.id) && !Object.hasOwn(storedMedia || {}, rejected.id) };
        });
        const one = writes.find(item => item.world.id === 'living_file_fixture' && item.timeline.id === 'one');
        const two = writes.find(item => item.world.id === 'living_file_fixture' && item.timeline.id === 'two');
        assert(one && two, 'both timeline files were written');
        assert(one.world.locations.some(item => item.id === 'only_one'));
        assert(!one.world.locations.some(item => item.id === 'only_two'));
        assert(two.world.locations.some(item => item.id === 'only_two'));
        assert(!two.world.locations.some(item => item.id === 'only_one'));
        assert(result.imported && result.originalExists && result.copied, 'ID collision creates an independent World copy');
        assert(result.rollbackClean, 'failed file import rolls back browser state and media');
        assert.deepEqual(errors, []);
        console.log('PASS: file autosave isolates timelines and import keeps existing World intact');
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
