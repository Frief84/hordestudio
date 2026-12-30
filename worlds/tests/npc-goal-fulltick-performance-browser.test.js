'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('../../scratch/browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '../..');

(async () => {
    const browser = await chromium.launch(launchOptions);
    try {
        const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.hostname !== 'goal-fulltick.test') return route.abort();
            const target = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html'
                : decodeURIComponent(url.pathname)));
            if (!target.startsWith(root + path.sep) || !fs.existsSync(target)
                || !fs.statSync(target).isFile()) return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ contentType: { '.html': 'text/html', '.js': 'text/javascript',
                '.css': 'text/css' }[path.extname(target)] || 'application/octet-stream',
                body: fs.readFileSync(target) });
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto('https://goal-fulltick.test/');
        await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined'
            && !!companionAgencyTimer);
        const result = await page.evaluate(() => {
            clearInterval(companionAgencyTimer); clearInterval(companionAlwaysOnTimer);
            const world = { id: 'goal_fulltick_isolated', name: 'Goal full tick',
                entities: [], locations: [{ id: 'room', name: 'Room', exits: [] }],
                settings: {}, hudConfig: { timeStep: 5 } };
            const session = { id: 'goal_fulltick_timeline', turnCount: 1,
                playerLocation: 'room', inventory: [], locationStates: {},
                npcRelationships: {}, worldClock: { absoluteMinutes: 480 },
                entityStates: {}, unlockedExits: {}, setupComplete: true };
            for (let index = 0; index < 500; index++) {
                const id = `npc_${index}`;
                world.entities.push({ id, type: 'npc', name: `Resident ${index}`,
                    goal: `Maintain routine ${index}`,
                    longTermGoals: [`Inspect district ${index}`, `Prepare supplies ${index}`],
                    goalAutonomy: 'high', startLocation: 'room' });
                session.entityStates[id] = { location: 'room', inventory: [],
                    goal: `Maintain routine ${index}`, goalStatus: 'active',
                    goalAutonomy: 'high' };
            }
            const timings = [];
            for (let tick = 0; tick < 10; tick++) {
                session.turnCount++;
                HordeWorldTime.advanceMinutes(world, session, 5);
                const start = performance.now();
                runLivingWorldTick(world, session);
                timings.push(performance.now() - start);
            }
            const ordered = [...timings].sort((a, b) => a - b);
            return { npcCount: world.entities.length, ticks: timings.length,
                medianMs: ordered[Math.floor(ordered.length / 2)],
                p95Ms: ordered[Math.ceil(ordered.length * 0.95) - 1],
                maxMs: Math.max(...timings), timings,
                goalSnapshots: Object.values(session.entityStates).reduce((sum, item) =>
                    sum + Object.keys(item.goalStates || {}).length, 0) };
        });
        assert.equal(result.npcCount, 500);
        assert.equal(result.ticks, 10);
        assert.ok(result.goalSnapshots >= 500);
        assert.ok(result.timings.every(value => Number.isFinite(value) && value >= 0));
        assert.ok(result.maxMs < 5000, `Full tick exceeded 5 s: ${result.maxMs} ms`);
        assert.deepEqual(errors, []);
        const out = process.argv.indexOf('--out');
        if (out >= 0 && process.argv[out + 1]) fs.writeFileSync(
            path.resolve(process.argv[out + 1]),
            `${JSON.stringify({ result, errors }, null, 2)}\n`);
        console.log(JSON.stringify({ result, errors }));
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
