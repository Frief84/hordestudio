'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('../../scratch/browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '../..');
const model = process.env.HORDE_TEST_MODEL || 'qwen2.5:14b-instruct-q4_K_M';

(async () => {
    const browser = await chromium.launch(launchOptions);
    try {
        const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.hostname !== 'goal-acceptance.test') return route.abort();
            const target = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html'
                : decodeURIComponent(url.pathname)));
            if (!target.startsWith(root + path.sep) || !fs.existsSync(target)
                || !fs.statSync(target).isFile()) return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ contentType: { '.html': 'text/html', '.js': 'text/javascript',
                '.css': 'text/css' }[path.extname(target)] || 'application/octet-stream',
                body: fs.readFileSync(target) });
        });
        let providerCalls = 0;
        const providerReplies = [];
        await context.route('https://goal-acceptance.test/v1/chat/completions', async route => {
            providerCalls++;
            const request = JSON.parse(route.request().postData());
            request.temperature = 0;
            const response = await fetch('http://127.0.0.1:11434/v1/chat/completions', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(request) });
            const body = await response.text();
            try { providerReplies.push(JSON.parse(body).choices?.[0]?.message?.content || ''); }
            catch { providerReplies.push(body.slice(0, 1000)); }
            await route.fulfill({ status: response.status, contentType: 'application/json', body });
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto('https://goal-acceptance.test/');
        await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined'
            && !!companionAgencyTimer);
        await page.evaluate(() => {
            clearInterval(companionAgencyTimer); clearInterval(companionAlwaysOnTimer);
            document.getElementById('modal-overlay').classList.add('hidden');
            document.getElementById('create-new-world-btn').click();
        });
        await page.locator('.world-studio-tab[data-tab="w-basics"]').click();
        await page.locator('#w-studio-name').fill('Goal acceptance browser fixture');
        await page.locator('.world-studio-tab[data-tab="w-entities"]').click();
        await page.locator('#add-entity-btn').click();
        await page.locator('#world-record-body .ent-name').fill('Aster');
        const setup = await page.evaluate(async modelName => {
            state.globalSettings.apiProvider = 'local';
            state.globalSettings.localBaseUrl = 'https://goal-acceptance.test/v1';
            const world = state.editingWorld;
            world.model = modelName;
            world.worldAgent = { enabled: true, model: modelName, intervalTurns: 8 };
            const npc = world.entities.find(item => item.name === 'Aster');
            npc.goal = 'Take Copper key and go to Garden';
            npc.goalSteps = ['took Copper key', 'went to Garden'];
            npc.longTermGoals = ['Visit Garden'];
            npc.goalAutonomy = 'high';
            npc.persona = 'A patient gardener who keeps promises.';
            const origin = world.locations[0].id;
            const garden = 'goal_acceptance_garden';
            world.locations.push({ id: garden, name: 'Garden', exits: [] });
            world.locations[0].exits ||= [];
            world.locations[0].exits.push({ targetLocationId: garden,
                doorId: 'goal_acceptance_gate', requiredItem: 'Copper key',
                lockState: 'locked' });
            npc.startLocation = origin;
            world.entities.push({ id: 'goal_acceptance_key', type: 'item',
                name: 'Copper key', locationId: origin });
            await saveWorld();
            const liveWorld = state.worlds.find(item => item.id === world.id);
            liveWorld.model = modelName;
            liveWorld.worldAgent = { enabled: true, model: modelName, intervalTurns: 8 };
            document.getElementById('world-record-close')?.click();
            enterWorld(liveWorld.id);
            document.getElementById('world-session-zero-overlay')?.classList.add('hidden');
            const sess = getCurrentWorldSession();
            sess.setupComplete = true;
            sess.playerLocation = garden;
            sess.turnCount = 8;
            sess.placeDiscoveries ||= {};
            sess.placeDiscoveries[npc.id] = [garden];
            const actor = sess.entityStates[npc.id];
            actor.location = origin;
            HordeNpcGoalActions.selectNpcGoal(npc, world, sess, sess.turnCount);
            return { worldId: world.id, npcId: npc.id, sessionId: sess.id,
                origin, garden, goalId: actor.goalId };
        }, model);
        const first = await page.evaluate(async data => {
            const world = state.worlds.find(item => item.id === data.worldId);
            const sess = getCurrentWorldSession();
            let result;
            try { result = await runWorldAgent(world, sess); }
            catch (error) { result = { error: String(error.message || error) }; }
            return { result, pool: sess.entityStates[data.npcId].goalPool || [],
                goal: sess.entityStates[data.npcId].goal,
                goalId: sess.entityStates[data.npcId].goalId };
        }, setup);
        const rounds = await page.evaluate(async data => {
            const world = state.worlds.find(item => item.id === data.worldId);
            const sess = getCurrentWorldSession();
            const rows = [];
            for (let turn = 8; turn <= 24; turn++) {
                sess.turnCount = turn;
                if (turn > 8 && shouldRunWorldAgent(world, sess))
                    try { await runWorldAgent(world, sess); }
                    catch (error) { rows.push({ turn, providerError: String(error.message || error) }); }
                const start = performance.now();
                runLivingWorldTick(world, sess);
                const fullTickMs = performance.now() - start;
                const actor = sess.entityStates[data.npcId];
                rows.push({ turn, goal: actor.goal, goalId: actor.goalId,
                    status: actor.goalStatus, location: actor.location,
                    inventory: actor.inventory, pool: (actor.goalPool || []).map(item => ({
                        id: item.id, goal: item.goal, parentId: item.parentId })),
                    action: actor.goalActionProgress?.status,
                    eventId: actor.goalActionProgress?.eventId,
                    fullTickMs });
                HordeWorldTime.advanceMinutes(world, sess, 5);
            }
            await saveWorldsState({ worldId: world.id });
            return rows;
        }, setup);
        assert.deepEqual(errors, []);
        assert.deepEqual(rounds.filter(row => row.providerError), []);
        console.log(JSON.stringify({ setup, first, rounds, providerCalls,
            providerReplies: providerReplies.map(reply => reply.slice(0, 1000)), errors }));
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
