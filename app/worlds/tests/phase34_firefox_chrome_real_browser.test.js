'use strict';
const assert = require('node:assert/strict');
const { chromium, launchOptions } = require('../../scratch/browser_runtime').browserRuntime();
const { firefox } = require(process.env.HORDE_PLAYWRIGHT_MODULE || 'playwright');

const NAME = 'Phase 3.4 Firefox/Chrome check';

(async () => {
    const id = `phase34_ff_chrome_${Date.now()}`;
    const timelineId = `${id}_timeline`;
    console.log('step: launch chrome');
    const chrome = await chromium.launch({ ...launchOptions, timeout: 180000 });
    let ff = null, chromePage, errored = false;
    try {
        const chromeCtx = await chrome.newContext();
        chromePage = await chromeCtx.newPage();
        const errors = [];
        chromePage.on('pageerror', e => errors.push(`chrome: ${e.message}`));
        // Scope conflict-copy assertions to this run only: exact display
        // name plus this run's unique timelineId. Conflict copies left by
        // earlier runs share the display name and turn 7, so a name-only
        // filter could satisfy the assertions without this run's copy.
        const read = (page, wid) => page.evaluate(({ wid, name, timelineId }) => {
            const copyTurns = state.worlds
                .filter(w => w.name === `${name} (local conflict copy)`
                    && state.worldInstances[w.id]?.sessions?.some(session => session.id === timelineId))
                .map(w => state.worldInstances[w.id]?.sessions?.find(session => session.id === timelineId)?.turnCount);
            return {
                name: state.worlds.find(w => w.id === wid)?.name,
                turn: state.worldInstances[wid]?.sessions?.find(session => session.id === timelineId)?.turnCount,
                copies: copyTurns.length,
                copyTurns,
                mainCount: state.worlds.filter(w => w.id === wid).length
            };
        }, { wid, name: NAME, timelineId });
        const setTurn = (page, wid, turn) => page.evaluate(async ({ wid, turn }) => {
            state.worldInstances[wid].sessions[0].turnCount = turn;
            await saveWorldsState({ worldId: wid });
        }, { wid, turn });
        const setTurnCatch = (page, wid, turn) => page.evaluate(async ({ wid, turn }) => {
            state.worldInstances[wid].sessions[0].turnCount = turn;
            try { await saveWorldsState({ worldId: wid }); return null; }
            catch (error) { return error.message; }
        }, { wid, turn });

        // 1. Chrome creates the World and timeline centrally.
        console.log('step: chrome goto');
        await chromePage.goto('http://127.0.0.1:43127/', { waitUntil: 'domcontentloaded', timeout: 180000 });
        await chromePage.waitForFunction(() => window.__hordeStartup?.loadStateMs != null, null, { timeout: 600000 });
        console.log('step: chrome loaded');
        await chromePage.evaluate(async ({ id, timelineId }) => {
            const world = { id, name: 'Phase 3.4 Firefox/Chrome check', description: 'Isolated test World',
                locations: [], entities: [], mediaAssets: [] };
            const timeline = { id: timelineId, name: 'Isolated test timeline', history: [], turnCount: 1 };
            state.worlds.push(world);
            state.worldInstances[id] = { activeSessionId: timelineId, sessions: [timeline] };
            await saveState({ allWorldInstances: true });
            await writeLivingWorldFile(world, timeline, { required: true });
        }, { id, timelineId });

        // 2. Isolated Firefox profile sees the central World and timeline.
        console.log('step: launch firefox');
        ff = await firefox.launch({ headless: true, timeout: 180000 });
        const ffCtx = await ff.newContext();
        const ffPage = await ffCtx.newPage();
        ffPage.on('pageerror', e => errors.push(`firefox: ${e.message}`));
        console.log('step: firefox goto');
        await ffPage.goto('http://localhost:43127/', { waitUntil: 'domcontentloaded', timeout: 180000 });
        await ffPage.waitForFunction(() => window.__hordeStartup?.loadStateMs != null, null, { timeout: 600000 });
        console.log('step: firefox loaded');
        // Reconcile isolates per-world errors now (BUG-02 fix); the
        // .catch here only guards against a whole-reconcile failure so the
        // adoption assertions below still run and report from state.
        const reconcile = page => page.evaluate(() => reconcileLivingWorldBridge())
            .catch(error => console.log('reconcile tolerated error:', error.message));
        await reconcile(ffPage);
        const initial = await read(ffPage, id);
        assert.equal(initial.name, NAME);
        assert.equal(initial.turn, 1);
        assert.equal(initial.mainCount, 1);

        // 3. Chrome timeline edit syncs to Firefox.
        console.log('step: chrome->firefox turn 2');
        await setTurn(chromePage, id, 2);
        await reconcile(ffPage);
        assert.equal((await read(ffPage, id)).turn, 2);

        // 4. Firefox edit syncs back to Chrome (data preservation both ways).
        console.log('step: firefox->chrome turn 3');
        await setTurn(ffPage, id, 3);
        await reconcile(chromePage);
        assert.equal((await read(chromePage, id)).turn, 3);

        // 5. Conflict: Chrome advances to 4; Firefox's stale-revision save to 7
        //    is rejected, its local copy must survive as a conflict copy.
        //    Use the direct bridge write here so the stale-revision rejection
        //    is observed exactly as the bridge returns it, without an
        //    intervening saveWorldsState round-trip (which now throws on
        //    bridge failure, BUG-01 fix).
        const setTurnBridge = (page, turn, catchError = false) => page.evaluate(async ({ wid, turn, catchError }) => {
            const world = state.worlds.find(w => w.id === wid);
            const timeline = state.worldInstances[wid].sessions[0];
            timeline.turnCount = turn;
            try {
                await saveState({ allWorldInstances: true });
                await writeLivingWorldFile(world, timeline, { required: true });
                return null;
            } catch (error) { return catchError ? error.message : Promise.reject(error); }
        }, { wid: id, turn, catchError });
        console.log('step: conflict setup');
        assert.equal(await setTurnBridge(chromePage, 4), null);
        const conflictError = await setTurnBridge(ffPage, 7, true);
        assert.match(String(conflictError), /changed in another browser|409/i,
            `expected revision conflict, got: ${conflictError}`);
        await reconcile(ffPage);
        const ffAfter = await read(ffPage, id);
        assert.equal(ffAfter.turn, 4, 'Firefox must adopt the central version after conflict');
        assert.ok(ffAfter.copies >= 1, 'Firefox must keep the divergent local version');
        assert.ok(ffAfter.copyTurns.includes(7), `conflict copy must retain the local timeline (got ${JSON.stringify(ffAfter.copyTurns)})`);
        await reconcile(chromePage);
        const chromeAfter = await read(chromePage, id);
        assert.equal(chromeAfter.turn, 4);
        assert.equal(chromeAfter.mainCount, 1, 'no duplicate central World');
        console.log('step: conflict assertions done, pageerrors:', JSON.stringify(errors));
        console.log('PASS Firefox<->Chrome: create, timeline sync both ways, conflict copy preserved');
        assert.deepEqual(errors, []);
    } catch (error) { errored = true; console.error(error); }
    finally {
        try {
            // Match the unique World ID and the conflict copy's unique
            // timeline ID. A prior test may use the same display name.
            // Bound the cleanup like browser.close() below: an unbounded
            // evaluate would hang the finally block and orphan the Node
            // process before the forced exit is reached.
            if (chromePage && !chromePage.isClosed()) await Promise.race([
                chromePage.evaluate(async ({ id, timelineId, name }) => {
                    const worlds = state.worlds.filter(w => w.id === id ||
                        w.name === `${name} (local conflict copy)`
                        && state.worldInstances[w.id]?.sessions?.some(session => session.id === timelineId));
                    for (const world of worlds) {
                        await deleteLivingWorldBridgeWorld(world);
                        state.worlds = state.worlds.filter(item => item.id !== world.id);
                        delete state.worldInstances[world.id];
                    }
                    await saveState({ allWorldInstances: true, replaceWorldLibrary: true });
                }, { id, timelineId, name: NAME }),
                new Promise((_, reject) => setTimeout(
                    () => reject(new Error('cleanup evaluate timed out after 20000 ms')), 20000))
            ]);
        } catch (error) {
            // Cleanup failure must not mask the recorded assertion result:
            // report it, but leave `errored` (and thus the exit code) as
            // set by the try block above.
            console.error('cleanup failed (test result unchanged):', error);
        }
        console.log('step: closing browsers');
        await Promise.race([
            Promise.all([chrome.close().catch(() => {}), ff?.close().catch(() => {})]),
            new Promise(resolve => setTimeout(resolve, 20000))
        ]);
        console.log('step: browsers closed');
        // A pending close() promise keeps the driver spinning; force exit
        // with the recorded status (catch above already printed failures).
        setTimeout(() => process.exit(errored ? 1 : 0), 500);
    }
})();
