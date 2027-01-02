'use strict';
const assert = require('node:assert/strict');
const { chromium, launchOptions } = require('../../scratch/browser_runtime').browserRuntime();

(async () => {
    const id = `phase34_live_${Date.now()}`;
    const timelineId = `${id}_timeline`;
    const browser = await chromium.launch(launchOptions);
    let pageA;
    try {
        const a = await browser.newContext(), b = await browser.newContext();
        pageA = await a.newPage();
        const pageB = await b.newPage();
        await pageA.goto('http://127.0.0.1:43127/', { waitUntil: 'domcontentloaded' });
        await pageA.waitForFunction(() => window.__hordeStartup?.loadStateMs != null);
        await pageA.evaluate(async ({ id, timelineId }) => {
            const world = { id, name: 'Phase 3.4 live browser check', description: 'Isolated test World',
                locations: [], entities: [], mediaAssets: [] };
            const timeline = { id: timelineId, name: 'Isolated test timeline', history: [], turnCount: 1 };
            state.worlds.push(world);
            state.worldInstances[id] = { activeSessionId: timelineId, sessions: [timeline] };
            await saveState({ allWorldInstances: true });
            await writeLivingWorldFile(world, timeline, { required: true });
        }, { id, timelineId });
        await pageB.goto('http://localhost:43127/', { waitUntil: 'domcontentloaded' });
        await pageB.waitForFunction(() => window.__hordeStartup?.loadStateMs != null);
        // Reconciliation is deferred until after startup (navigation must not
        // block on the bridge), so wait until the synced World is present.
        await pageB.waitForFunction(id => state.worlds.some(world => world.id === id), id, { timeout: 30000 });
        const read = page => page.evaluate(id => ({
            name: state.worlds.find(world => world.id === id)?.name,
            turn: state.worldInstances[id]?.sessions?.[0]?.turnCount
        }), id);
        assert.deepEqual(await read(pageB), { name: 'Phase 3.4 live browser check', turn: 1 });
        await pageA.evaluate(async id => {
            state.worldInstances[id].sessions[0].turnCount = 2;
            await saveWorldsState({ worldId: id });
        }, id);
        await pageB.evaluate(() => reconcileLivingWorldBridge());
        assert.equal((await read(pageB)).turn, 2);
        console.log('PASS real bridge: isolated Chrome profiles at 127.0.0.1 and localhost share World and timeline changes');
    } finally {
        try {
            if (pageA && !pageA.isClosed()) await pageA.evaluate(async id => {
                const world = state.worlds.find(item => item.id === id);
                if (!world) return;
                await deleteLivingWorldBridgeWorld(world);
                state.worlds = state.worlds.filter(item => item.id !== id);
                delete state.worldInstances[id];
                await saveState({ allWorldInstances: true, replaceWorldLibrary: true });
            }, id);
        } finally { await browser.close(); }
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
