'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();

const root = path.resolve(__dirname, '..');
const fixturePath = path.join(root, 'worlds',
    '7f3682c46afc9a1ce081267efa3c1a44cea0aafff066d9f607604b9bfdba7204.liv_world');
const fixture = JSON.parse(fs.readFileSync(fixturePath, 'utf8')).world;
const expected = { npc_jonas: 'loc_kueche', npc_mara: 'loc_garten', npc_elif: 'loc_wohnzimmer' };

(async () => {
    const browser = await chromium.launch(launchOptions);
    try {
        const context = await browser.newContext();
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.hostname !== 'lw010.test') return route.abort();
            const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html'
                : decodeURIComponent(url.pathname)));
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file))
                return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ contentType: { '.html': 'text/html', '.js': 'text/javascript',
                '.css': 'text/css' }[path.extname(file)] || 'application/octet-stream',
                body: fs.readFileSync(file) });
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto('https://lw010.test/');
        await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined' && !!companionAgencyTimer);
        const result = await page.evaluate(async source => {
            clearInterval(companionAgencyTimer); clearInterval(companionAlwaysOnTimer);
            const world = structuredClone(source);
            world.id = 'lw010_isolated_fixture';
            state.worlds = [world];
            state.worldInstances = {};
            saveWorldsState = async () => {};
            const capture = sess => Object.fromEntries(['npc_jonas', 'npc_mara', 'npc_elif']
                .map(id => [id, structuredClone(sess.entityStates[id])]));
            const waitForIntro = async sess => {
                for (let i = 0; i < 100 && (!sess.history.length || worldTurnInProgress); i++)
                    await new Promise(resolve => setTimeout(resolve, 20));
                if (!sess.history.length || worldTurnInProgress)
                    throw Error('Opening scene did not finish');
            };
            enterWorld(world.id);
            const first = getCurrentWorldSession();
            document.getElementById('sz-begin-btn').click();
            await waitForIntro(first);
            const opening = { npcs: capture(first), history: first.history.map(m => m.text),
                tick: first.lastLivingWorldTick, npcMinute: first.lastNpcSimulationMinute,
                worldMinute: getWorldTimeData(world, first).currentTotalMinutes };
            renderWorldNpcDebugger(world, first);
            const debuggerCards = [...document.querySelectorAll('#world-debug-monitor .world-debug-npc')]
                .map(card => card.textContent);
            // Simulate the first ordinary player turn at the same pre-turn clock.
            syncNPCSchedules(world, first);
            runLivingWorldTick(world, first);
            const afterAction = { npcs: capture(first), tick: first.lastLivingWorldTick,
                npcMinute: first.lastNpcSimulationMinute };
            // A saved journey must survive re-entry unchanged.
            const saved = structuredClone(first);
            saved.history.push({ role: 'user', text: 'Saved turn' });
            saved.entityStates.npc_jonas = {
                ...saved.entityStates.npc_jonas, location: null,
                journey: { originId: 'loc_garten', destinationId: 'loc_kueche',
                    path: ['loc_garten', 'loc_kueche'], progressIndex: 0,
                    departureMinute: 590, arrivalMinute: 600 },
                currentActivity: 'Travelling to Küche.' };
            saved.entityStates.npc_mara.location = 'loc_kueche';
            state.worldInstances[world.id].sessions[0] = saved;
            state.worldInstances[world.id].activeSessionId = saved.id;
            enterWorld(world.id);
            const restored = capture(saved);
            // A second timeline from the same authored world starts fresh.
            await createNewWorldSession();
            const second = getCurrentWorldSession();
            document.getElementById('sz-begin-btn').click();
            await waitForIntro(second);
            const independent = { npcs: capture(second), tick: second.lastLivingWorldTick,
                npcMinute: second.lastNpcSimulationMinute };
            return { opening, debuggerCards, afterAction, restored, independent,
                worldLocations: Object.fromEntries(world.entities.filter(e => e.type === 'npc')
                    .map(e => [e.id, e.startLocation])) };
        }, fixture);
        assert.deepEqual(errors, []);
        for (const snapshot of [result.opening.npcs, result.independent.npcs]) {
            for (const [id, location] of Object.entries(expected)) {
                assert.equal(snapshot[id].location, location, id);
                assert.equal(snapshot[id].journey, undefined, id);
                assert.equal(snapshot[id].goalSelection, undefined, id);
                assert.equal(snapshot[id].goalActionProgress, undefined, id);
                assert.ok(snapshot[id].goalStatus == null || snapshot[id].goalStatus === 'active', id);
                assert.equal(snapshot[id].goalWaitStatus, undefined, id);
            }
        }
        assert.equal(result.opening.worldMinute, 590);
        assert.equal(result.opening.tick, 0);
        assert.ok(!result.opening.npcMinute);
        assert.match(result.opening.history[0], /Samstag, 9:50 Uhr/);
        assert.equal(result.debuggerCards.length, 3);
        for (const [id, location] of Object.entries(expected))
            assert.ok(result.debuggerCards.some(card => card.includes(id) && card.includes(location)));
        assert.ok(result.debuggerCards.every(card => !card.includes('in transit')
            && !card.includes('Confirmed:') && !card.includes('awaiting_decision')));
        assert.equal(result.afterAction.tick, 1);
        assert.equal(result.afterAction.npcMinute, 590);
        assert.ok(Object.values(result.afterAction.npcs).some(npc => npc.goalSelection
            || npc.goalActionProgress || npc.journey || npc.location !== expected[
                Object.entries(result.afterAction.npcs).find(([, value]) => value === npc)?.[0]]));
        assert.equal(result.restored.npc_jonas.location, null);
        assert.equal(result.restored.npc_jonas.journey.destinationId, 'loc_kueche');
        assert.equal(result.restored.npc_mara.location, 'loc_kueche');
        assert.deepEqual(result.worldLocations, expected);
        console.log('PASS LW-010 opening, debugger, first turn, resume transit, independent session, world definition');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
