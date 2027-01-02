'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('../../scratch/browser_runtime').browserRuntime();

(async () => {
    const browser = await chromium.launch(launchOptions);
    let errored = false;
    try {
        const context = await browser.newContext();
        const page = await context.newPage();
        const startupFailures = [];
        page.on('console', message => {
            if (message.text().startsWith('phase34 progress')) console.log(message.text());
            if (message.type() === 'error' && /startup task failed|Included character installation failed|Living World bridge refresh failed/.test(message.text()))
                startupFailures.push(message.text());
        });
        page.on('pageerror', error => startupFailures.push(error.message));
        await page.goto('http://127.0.0.1:43127/', { waitUntil: 'domcontentloaded', timeout: 60000 });
        await page.waitForFunction(() => typeof simulateWorldSurvival === 'function', null, { timeout: 120000 });
        await page.waitForFunction(() => window.__hordeStartup?.loadStateMs != null, null, { timeout: 120000 });
        // Keep background agency/always-on work from mutating state during
        // long probes; the simulation itself runs on a cloned probe world.
        await page.evaluate(() => { try { clearInterval(companionAgencyTimer); clearInterval(companionAlwaysOnTimer); } catch { /* timers may not exist yet */ } });
        // All startup tasks that can seed or reconcile Worlds must finish
        // before a probe snapshots the active state. A timed-out startup is
        // a test failure, not a reason to compare two incomplete snapshots.
        await page.waitForFunction(() =>
            ['livingWorldBridge', 'bundledHumans', 'vectorMemory', 'companionAgency', 'alwaysOn']
                .every(name => typeof window.__hordeStartup?.background?.[name] === 'number')
            && !saveStateInFlight && !worldSaveInFlight && !virtualHumanSaveInFlight,
            null, { timeout: 120000 });
        const deadline = Date.now() + 120000;
        let previous = null;
        let stableSamples = 0;
        while (Date.now() < deadline && stableSamples < 3) {
            const snapshot = await page.evaluate(() => JSON.stringify({ worlds: state.worlds, instances: state.worldInstances }));
            stableSamples = snapshot === previous ? stableSamples + 1 : 0;
            previous = snapshot;
            if (stableSamples < 3) await page.waitForTimeout(1500);
        }
        assert.equal(stableSamples, 3, 'startup World state did not settle');
        assert.deepEqual(startupFailures, [], 'startup logged an error before survival began');
        const seeded = await page.evaluate(() => Object.keys(state.worldInstances).length);
        assert(seeded >= 8, `startup seeded only ${seeded} World instances`);
        const fixture = name => JSON.parse(fs.readFileSync(path.join(__dirname, 'phase33', `${name}.json`), 'utf8'));
        for (const [name, days] of [['household', 1], ['household', 7], ['household', 30],
            ['missing', 7], ['alternative', 1], ['finite', 7], ['school', 7]]
            .filter(([name, days]) => (!process.argv[2] || process.argv[2] === name)
                && (!process.argv[3] || Number(process.argv[3]) === days))) {
            const world = fixture(name);
            // The Phase 3.3 harness seeds all fixture places as discovered. Make
            // that same initial knowledge explicit in the authored browser case.
            for (const place of world.locations) place.placeAwareness = {
                ...(place.placeAwareness || {}),
                npcs: Object.fromEntries(world.entities.filter(entity => entity.type === 'npc')
                    .map(entity => [entity.id, 'know']))
            };
            const result = await page.evaluate(async ({ world, days }) => {
                const before = JSON.stringify(world);
                const activeBefore = JSON.stringify({ worlds: state.worlds, instances: state.worldInstances });
                const storedBefore = JSON.stringify(await HordeDB.get('worlds'));
                const staticResult = validateNpcSupply(world);
                const report = await simulateWorldSurvival(world, days, { onProgress: progress => {
                    if (progress.completed % 24 === 0) console.log(`phase34 progress ${progress.completed}/${progress.total}`);
                } });
                const deterministic = days === 1
                    ? JSON.stringify(report) === JSON.stringify(await simulateWorldSurvival(world, days)) : null;
                return { report, staticResult, unchanged: before === JSON.stringify(world),
                    deterministic,
                    activeUnchanged: activeBefore === JSON.stringify({ worlds: state.worlds, instances: state.worldInstances }),
                    storedUnchanged: storedBefore === JSON.stringify(await HordeDB.get('worlds')) };
            }, { world, days });
            assert(result.unchanged, `${name}: authored World changed`);
            assert(result.activeUnchanged, `${name}: active World changed`);
            assert(result.storedUnchanged, `${name}: persisted World changed`);
            assert(result.report.stats.simulated > 0);
            if (days === 1) assert(result.deterministic, `${name}: identical probes diverged`);
            if (name === 'household') {
                assert.equal(result.report.stats.deceased, 0);
                if (days > 1) assert(result.report.stats.confirmedSupply > 0);
            }
            if (name === 'missing') {
                assert(result.staticResult[0].supplies.some(item => !item.available));
                assert(result.report.npcs[0].end.health.general < result.report.npcs[0].start.health.general);
            }
            if (name === 'alternative') {
                assert(result.staticResult[0].supplies.some(item => item.options.some(option => option.reason === 'blocked_or_unreachable')));
                assert(result.report.npcs[0].supplyProofs.some(proof => proof.locationId === 'well'));
            }
            if (name === 'finite') {
                assert(result.report.stats.depleted.includes('food'));
                assert.equal(result.report.stats.consumed.food, 3);
            }
            if (name === 'school') assert.equal(result.report.stats.simulated, 3);
            console.log(`${name} ${days}d PASS: ${result.report.stats.survivors} alive, ${result.report.stats.confirmedSupply} supply uses`);
        }
        if (!process.argv[2] || process.argv[2] === 'ui') {
            const uiWorld = fixture('household');
            for (const place of uiWorld.locations) place.placeAwareness = { npcs: { resident: 'know' } };
            await page.evaluate(world => { state.editingWorld = world; renderWorldAudit(); }, uiWorld);
            console.log('World Health Check panel rendered');
            assert(await page.locator('#check-npc-supply-btn').count());
            await page.evaluate(() => document.getElementById('check-npc-supply-btn').click());
            console.log('Static supply button clicked');
            assert.match(await page.locator('#npc-survival-results').innerText(), /NPC supply validation/);
            await page.evaluate(() => document.getElementById('run-npc-survival-btn').click());
            console.log('Survival button clicked');
            await page.waitForFunction(() => document.getElementById('npc-survival-results')
                ?.textContent?.includes('1 day survival simulation · completed'), null, { timeout: 120000 });
            assert.match(await page.locator('#npc-survival-results').innerText(), /confirmed supply uses/);
            console.log('World Health Check panel PASS: static and dynamic results rendered');
        }
        if (process.argv[2] && process.argv[2] !== 'abort') return;
        const abortWorld = fixture('household');
        const aborted = await page.evaluate(async world => {
            const before = JSON.stringify({ worlds: state.worlds, instances: state.worldInstances });
            const controller = new AbortController();
            try {
                await simulateWorldSurvival(world, 30, { signal: controller.signal,
                    onProgress: () => controller.abort() });
                return false;
            } catch (error) {
                return error.name === 'AbortError' && before === JSON.stringify({
                    worlds: state.worlds, instances: state.worldInstances });
            }
        }, abortWorld);
        assert(aborted, 'cancelled simulation changed the active World');
        console.log('cancelled simulation PASS: no active World mutation');
    } catch (error) { errored = true; console.error(error); }
    finally {
        // browser.close() alone hung indefinitely after the school scenario
        // (assertions passed, process stuck in teardown; context.close()
        // spun as well). Bound the close; the pending close() promise keeps
        // the driver spinning even after the race resolves, so force exit
        // instead of relying on natural process exit. The catch above has
        // already printed any failure, and `errored` preserves its exit code.
        console.log('teardown: closing browser');
        await Promise.race([
            browser.close().catch(() => {}),
            new Promise(resolve => setTimeout(resolve, 20000))
        ]);
        console.log('teardown: close race resolved, still connected:', browser.isConnected?.());
        setTimeout(() => process.exit(errored ? 1 : 0), 500);
    }
})();
