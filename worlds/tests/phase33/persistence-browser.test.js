'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('../../../scratch/browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '../../..');
const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'household.json'), 'utf8'));

(async () => {
    const browser = await chromium.launch(launchOptions);
    try {
        const context = await browser.newContext();
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.hostname !== 'phase33-persistence.test') return route.abort();
            const file = path.resolve(root, '.' + (url.pathname === '/'
                ? '/index.html' : decodeURIComponent(url.pathname)));
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file)
                || !fs.statSync(file).isFile()) return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ contentType: { '.html': 'text/html', '.js': 'text/javascript',
                '.css': 'text/css' }[path.extname(file)] || 'application/octet-stream',
                body: fs.readFileSync(file) });
        });
        const page = await context.newPage();
        await page.goto('https://phase33-persistence.test/');
        await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined'
            && !!companionAgencyTimer, { timeout: 30000 });
        await page.evaluate(source => {
            state.editingWorld = structuredClone(source);
            openWorldRecordInspector('location', 'kitchen', 'commerce');
        }, fixture);
        const foodMode = page.locator('.basic-supply-mode[data-kind="food"]');
        assert.equal(await foodMode.inputValue(), 'abstract');
        await foodMode.selectOption('concrete');
        assert.equal(await page.evaluate(() => state.editingWorld.locations
            .find(place => place.id === 'kitchen').environmentProfile.foodAccess), undefined);
        await page.locator('.basic-supply-entity[data-kind="food"]').fill('food');
        await page.locator('.basic-supply-entity[data-kind="food"]').dispatchEvent('change');
        assert.equal(await page.evaluate(() => state.editingWorld.locations
            .find(place => place.id === 'kitchen').basicSupply.food.entityId), 'food');
        await page.locator('.basic-supply-mode[data-kind="food"]').selectOption('abstract');
        assert.equal(await page.evaluate(() => state.editingWorld.locations
            .find(place => place.id === 'kitchen').environmentProfile.foodAccess), 100);
        const before = await page.evaluate(async source => {
            clearInterval(companionAgencyTimer); clearInterval(companionAlwaysOnTimer);
            const world = structuredClone(source);
            state.worlds = [world];
            state.worldInstances = { [world.id]: { sessions: [], activeSessionId: null } };
            state.activeWorldId = world.id;
            const session = prepareCurrentWorldSession();
            session.setupComplete = true;
            session.placeDiscoveries ||= {};
            session.placeDiscoveries.resident = world.locations.map(place => place.id);
            const start = getWorldTimeData(world, session).currentTotalMinutes;
            for (let turn = 1; turn <= 48; turn++) {
                session.turnCount = turn;
                session.worldClock = { absoluteMinutes: start + turn * 60, turnCount: turn };
                runLivingWorldTick(world, session);
            }
            const snapshot = captureWorldTurnState(world, session);
            session.history = [{ id: 'phase33_before', role: 'user', content: 'Wait' },
                { id: 'phase33_after', role: 'dm', content: 'Time passes', turnSnapshot: snapshot }];
            await saveWorldsState();
            return { needState: structuredClone(session.entityStates.resident.needState),
                healthState: structuredClone(session.entityStates.resident.healthState),
                register: structuredClone(session.entityStates.resident.activityRegister),
                eventIds: (session.turnEvents || []).filter(event => event.committed).map(event => event.id) };
        }, fixture);
        assert(before.eventIds.length > 0);
        await page.reload();
        await page.waitForFunction(() => state.worldInstances?.['phase33-household']
            ?.sessions?.[0]?.entityStates?.resident?.activityRegister, { timeout: 30000 });
        const after = await page.evaluate(async () => {
            clearInterval(companionAgencyTimer); clearInterval(companionAlwaysOnTimer);
            const world = state.worlds.find(entry => entry.id === 'phase33-household');
            const session = state.worldInstances[world.id].sessions[0];
            const restored = { needState: structuredClone(session.entityStates.resident.needState),
                healthState: structuredClone(session.entityStates.resident.healthState),
                register: structuredClone(session.entityStates.resident.activityRegister),
                eventIds: (session.turnEvents || []).filter(event => event.committed).map(event => event.id) };
            const start = getWorldTimeData(world, session).currentTotalMinutes;
            for (let turn = 49; turn <= 72; turn++) {
                session.turnCount = turn;
                session.worldClock = { absoluteMinutes: start + (turn - 48) * 60, turnCount: turn };
                runLivingWorldTick(world, session);
            }
            const continued = { ids: (session.turnEvents || []).filter(event => event.committed)
                .map(event => event.id), supply: (session.turnEvents || [])
                .filter(event => event.committed && event.action === 'supply_use').length };
            const rewind = rollbackWorldTimeline(world, session, 'phase33_before').audit.consistency;
            const rewound = { needState: structuredClone(session.entityStates.resident.needState),
                healthState: structuredClone(session.entityStates.resident.healthState),
                register: structuredClone(session.entityStates.resident.activityRegister),
                eventIds: (session.turnEvents || []).filter(event => event.committed).map(event => event.id) };
            const rewindStart = getWorldTimeData(world, session).currentTotalMinutes;
            for (let turn = 49; turn <= 72; turn++) {
                session.turnCount = turn;
                session.worldClock = { absoluteMinutes: rewindStart + (turn - 48) * 60, turnCount: turn };
                runLivingWorldTick(world, session);
            }
            return { restored, continued, rewind,
                rewound, replayIds: (session.turnEvents || [])
                    .filter(event => event.committed).map(event => event.id) };
        });
        assert.deepEqual(after.restored, before);
        assert.equal(after.continued.ids.length, new Set(after.continued.ids).size);
        assert(after.continued.supply > before.eventIds.length / 5);
        assert.equal(after.rewind, 'restored');
        assert.deepEqual(after.rewound, before);
        assert.deepEqual(after.replayIds, after.continued.ids);
        await context.close();
        console.log('PASS Phase 3.3 IndexedDB reload, continuation and timeline rewind');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
