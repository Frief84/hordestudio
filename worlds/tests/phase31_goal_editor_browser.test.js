'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('../../scratch/browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '../..');

(async () => {
    const browser = await chromium.launch(launchOptions);
    try {
        const context = await browser.newContext();
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.hostname !== 'phase31-goals.test') return route.abort();
            const target = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
            if (!target.startsWith(root + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile())
                return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(target)] || 'application/octet-stream',
                body: fs.readFileSync(target) });
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto('https://phase31-goals.test/');
        await page.waitForFunction(() => window.__hordeStartup?.loadStateMs > 0);
        await page.evaluate(() => {
            clearInterval(companionAgencyTimer);
            clearInterval(companionAlwaysOnTimer);
            document.getElementById('modal-overlay').classList.add('hidden');
            document.getElementById('create-new-world-btn').click();
        });
        await page.locator('.world-studio-tab[data-tab="w-basics"]').click();
        await page.locator('#w-studio-name').fill('Goal Editor Verification');
        await page.locator('.world-studio-tab[data-tab="w-entities"]').click();
        await page.locator('#add-entity-btn').click();
        await page.locator('#world-record-body .ent-name').fill('Aster');
        await page.locator('#world-record-tabs [data-tab="simulation"]').click();
        const goals = page.locator('.npc-goals-editor');
        await goals.locator('.goal-card[data-list="primary"] [data-field="goal"]').fill('Guard the passage');
        await goals.locator('.goal-card[data-list="primary"] summary').first().click();
        await goals.locator('.goal-card[data-list="primary"] [data-field="priority"]').fill('70');
        await goals.locator('.goal-card[data-list="primary"] [data-field="significance"]').fill('90');
        await goals.locator('.goal-card[data-list="primary"] .goal-action-add').click();
        await goals.locator('.goal-card[data-list="primary"] summary').first().click();
        await goals.locator('.goal-card[data-list="primary"] .goal-action-label').fill('Visit the passage');
        await goals.locator('.goal-card[data-list="primary"] .goal-action-payload[data-key="to_location_id"]').fill('exit_room');
        await goals.locator('.goal-add[data-list="longTermGoals"]').click();
        let long = goals.locator('.goal-card[data-list="longTermGoals"]').first();
        await long.locator('[data-field="goal"]').fill('Find an exit');
        await long.locator('summary').first().click();
        await long.locator('[data-field="priority"]').fill('80');
        await long.locator('[data-field="significance"]').fill('95');
        await long.locator('.goal-completion-type').first().selectOption('actor_location');
        long = goals.locator('.goal-card[data-list="longTermGoals"]').first();
        await long.locator('summary').first().click();
        await long.locator('.goal-completion-field[data-field="locationId"]').fill('exit_room');
        await long.locator(':scope > details > summary').last().click();
        await long.locator('.goal-add-subgoal').click();
        long = goals.locator('.goal-card[data-list="longTermGoals"]').first();
        await long.locator(':scope > details > summary').last().click();
        await long.locator('.goal-card[data-list="subgoals"] [data-field="goal"]').first().fill('Observe the guards');
        await long.locator('[data-field="goal"]').first().fill('Locate an exit');
        await goals.locator('.goal-short-add').click();
        await goals.locator('.goal-short').fill('Win a guard’s trust');
        await goals.locator('.goal-add[data-list="goalPool"]').click();
        let pool = goals.locator('.goal-card[data-list="goalPool"]').first();
        await pool.locator('[data-field="goal"]').fill('Rest at home');
        await pool.locator('summary').first().click();
        await pool.locator('.goal-recurring').check();
        await pool.locator('[data-field="recurrenceAfterTurns"]').fill('3');
        await pool.locator('[data-field="goal"]').fill('Recover at home');
        const before = await page.evaluate(() => {
            const npc = state.editingWorld.entities.find(item => item.name === 'Aster');
            return { long: structuredClone(npc.longTermGoals[0]), pool: structuredClone(npc.goalPool[0]),
                shortId: npc.shortTermGoalIds[0], primary: npc.goal };
        });
        assert.ok(before.long.id && before.pool.id && before.shortId);
        assert.equal(before.long.goal, 'Locate an exit');
        assert.equal(before.long.significance, 95);
        assert.equal(before.long.subgoals[0].goal, 'Observe the guards');
        assert.equal(before.pool.recurrenceAfterTurns, 3);
        const worldId = await page.evaluate(async () => {
            const id = state.editingWorld.id;
            if (await saveWorld() === false) throw new Error('Editor save rejected goal controls');
            return id;
        });
        await page.reload();
        await page.waitForFunction(() => window.__hordeStartup?.loadStateMs > 0);
        const after = await page.evaluate(id => {
            const npc = state.worlds.find(world => world.id === id).entities.find(item => item.name === 'Aster');
            return { long: npc.longTermGoals[0], pool: npc.goalPool[0],
                shortId: npc.shortTermGoalIds[0], primary: npc.goal,
                priority: npc.goalPriority, significance: npc.goalSignificance };
        }, worldId);
        assert.equal(after.long.id, before.long.id);
        assert.equal(after.pool.id, before.pool.id);
        assert.equal(after.shortId, before.shortId);
        assert.equal(after.primary, 'Guard the passage');
        assert.equal(after.priority, 70);
        assert.equal(after.significance, 90);
        assert.equal(await page.evaluate(id => state.worlds.find(world => world.id === id)
            .entities.find(item => item.name === 'Aster').goalActionSteps[0]
            .effect.payload.to_location_id, worldId), 'exit_room');
        assert.equal(after.long.completion.locationId, 'exit_room');
        const selected = await page.evaluate(id => {
            const world = state.worlds.find(item => item.id === id);
            const npc = world.entities.find(item => item.name === 'Aster');
            const session = { id: 'phase31_goal_session', turnCount: 1,
                worldClock: { absoluteMinutes: 100 }, playerLocation: 'elsewhere',
                inventory: [], unlockedExits: {}, locationStates: {}, npcRelationships: {},
                entityStates: { [npc.id]: { location: npc.startLocation || world.locations[0]?.id || 'elsewhere',
                    inventory: [], goal: npc.goal, goalStatus: 'active', goalAutonomy: 'medium' } } };
            HordeNpcGoalActions.selectNpcGoal(npc, world, session, 1);
            return session.entityStates[npc.id].goalSelection;
        }, worldId);
        assert.ok(selected.candidates.some(entry => entry.goalId === after.long.id));
        assert.ok(selected.candidates.some(entry => entry.goalId === after.shortId));
        assert.equal(selected.candidates.find(entry => entry.goalId === after.long.id)
            .factors.significanceBoost, 28.5);
        assert.deepEqual(errors, []);
        console.log('PASS structured goal editor rename, metadata, subgoals and reload');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
