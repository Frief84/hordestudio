'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('../../scratch/browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '../..');
const model = process.env.HORDE_TEST_MODEL || 'qwen2.5:14b-instruct-q4_K_M';

(async () => {
    const browser = await chromium.launch(launchOptions);
    const pendingRequests = new Set();
    let context;
    try {
        context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.hostname !== 'goal-multiround.test') return route.abort();
            const target = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html'
                : decodeURIComponent(url.pathname)));
            if (!target.startsWith(root + path.sep) || !fs.existsSync(target)
                || !fs.statSync(target).isFile()) return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ contentType: { '.html': 'text/html', '.js': 'text/javascript',
                '.css': 'text/css' }[path.extname(target)] || 'application/octet-stream',
                body: fs.readFileSync(target) });
        });
        let providerCalls = 0;
        await context.route('https://goal-multiround.test/v1/chat/completions', async route => {
            providerCalls++;
            const request = JSON.parse(route.request().postData());
            request.temperature = 0;
            const controller = new AbortController();
            pendingRequests.add(controller);
            const timeout = setTimeout(() => controller.abort(), 90000);
            try {
                const response = await fetch('http://127.0.0.1:11434/v1/chat/completions', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(request), signal: controller.signal });
                await route.fulfill({ status: response.status, contentType: 'application/json',
                    body: await response.text() });
            } catch { try { await route.abort(); } catch {} }
            finally { clearTimeout(timeout); pendingRequests.delete(controller); }
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto('https://goal-multiround.test/');
        await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined'
            && !!companionAgencyTimer);
        await page.evaluate(() => {
            clearInterval(companionAgencyTimer); clearInterval(companionAlwaysOnTimer);
            document.getElementById('modal-overlay').classList.add('hidden');
            document.getElementById('create-new-world-btn').click();
        });
        await page.locator('.world-studio-tab[data-tab="w-basics"]').click();
        await page.locator('#w-studio-name').fill('Multi-round goal acceptance');
        await page.locator('.world-studio-tab[data-tab="w-entities"]').click();
        await page.locator('#add-entity-btn').click();
        await page.locator('#world-record-body .ent-name').fill('Aster');
        await page.locator('#world-record-tabs [data-tab="simulation"]').click();
        await page.locator('#world-record-body .ent-goal-pool')
            .fill('Inspect orchard | every 3 turns');
        const setup = await page.evaluate(async modelName => {
            state.globalSettings.apiProvider = 'local';
            state.globalSettings.localBaseUrl = 'https://goal-multiround.test/v1';
            const world = state.editingWorld;
            const npc = world.entities.find(item => item.name === 'Aster');
            const recurrence = npc.goalPool?.[0];
            npc.goal = 'Take Copper key and go to Garden';
            npc.longTermGoals = ['Visit Garden'];
            npc.goalAutonomy = 'high';
            npc.goalSteps = ['took Copper key', 'went to Garden'];
            npc.persona = 'A patient gardener who keeps promises.';
            const origin = world.locations[0].id;
            const garden = 'multiround_garden';
            world.locations.push({ id: garden, name: 'Garden', exits: [] });
            world.locations[0].exits ||= [];
            world.locations[0].exits.push({ targetLocationId: garden });
            npc.startLocation = origin;
            world.entities.push({ id: 'multiround_key', type: 'item',
                name: 'Copper key', locationId: origin });
            await saveWorld();
            const liveWorld = state.worlds.find(item => item.id === world.id);
            liveWorld.model = modelName;
            document.getElementById('world-record-close')?.click();
            enterWorld(liveWorld.id);
            document.getElementById('world-session-zero-overlay')?.classList.add('hidden');
            const sess = getCurrentWorldSession();
            sess.setupComplete = true;
            sess.playerLocation = garden;
            sess.turnCount = 1;
            sess.placeDiscoveries ||= {};
            sess.placeDiscoveries[npc.id] = [garden];
            const actor = sess.entityStates[npc.id];
            actor.location = origin;
            HordeNpcGoalActions.selectNpcGoal(npc, liveWorld, sess, 1);
            const options = HordeNpcGoalActions.npcGoalOptions(npc, liveWorld, sess)
                .filter(item => ['item_transfer', 'actor_move'].includes(item.effect.type))
                .map(item => ({ label: item.label, effect: item.effect }));
            return { worldId: world.id, npcId: npc.id, sessionId: sess.id,
                origin, garden, goal: actor.goal, goalId: actor.goalId, options,
                recurrence };
        }, model);
        assert.equal(setup.recurrence?.recurring, true);
        assert.equal(setup.recurrence?.recurrenceAfterTurns, 3);
        const decision = await page.evaluate(async data => {
            const world = state.worlds.find(item => item.id === data.worldId);
            const sess = getCurrentWorldSession();
            const system = 'Plan the NPC objective using only the supplied local effects. Return JSON only: {"plan":[{"goal":"one short imperative subgoal naming an available target","depends_on":[]}]}. Include one subgoal for every distinct outcome in the objective, ordered by prerequisites. For each depends_on, use only earlier zero-based indexes. Planning does not perform an action.';
            let last = '';
            for (let attempt = 0; attempt < 4; attempt++) {
                const response = await fetch('/v1/chat/completions', { method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ model: data.model, temperature: 0, max_tokens: 256,
                        response_format: { type: 'json_object' }, messages: [
                            { role: 'system', content: system },
                            { role: 'user', content: JSON.stringify({ goal: data.goal,
                                goal_id: data.goalId, options: data.options,
                                feedback: last ? 'The prior plan was rejected. Use exact available target names and only earlier dependency indexes.' : '' }) }
                        ] }) });
                const payload = await response.json();
                last = payload.choices?.[0]?.message?.content || JSON.stringify(payload.error || {});
                let plan;
                try { plan = JSON.parse(last).plan; } catch { continue; }
                const accepted = applyWorldAgentProposals(world, sess, {
                    npc_goal_actions: [{ npc_id: data.npcId, goal: data.goal,
                        goal_id: data.goalId, plan }] }, [], sess.turnCount)
                    .outcomes[0]?.outcome === 'succeeded';
                if (accepted) return { accepted, plan, attempts: attempt + 1 };
            }
            return { accepted: false, last };
        }, { ...setup, model });
        assert.equal(decision.accepted, true, decision.last);
        console.log('LIVE_PLAN_ACCEPTED', JSON.stringify({ attempts: decision.attempts,
            plan: decision.plan }));
        if (process.env.HORDE_PLAN_ONLY === '1') {
            assert.equal(providerCalls >= 1, true);
            assert.deepEqual(errors, []);
            console.log('PASS live World Agent plan proposal and validation');
            return;
        }
        const gameplay = await page.evaluate(async data => {
            const world = state.worlds.find(item => item.id === data.worldId);
            const sess = getCurrentWorldSession();
            const rows = [];
            const before = captureWorldTurnState(world, sess);
            for (let turn = 2; turn <= 7; turn++) {
                sess.turnCount = turn;
                HordeWorldTime.advanceMinutes(world, sess, 5);
                if (turn === 3) {
                    world.entities.push({ id: 'multiround_apple', type: 'item',
                        name: 'Apple', locationId: data.origin });
                    sess.entityStates.multiround_apple = { location: data.origin };
                    world.reactionRules = [{ id: 'respond_to_threat',
                        on: { tag: 'danger' }, goal: { goal: 'Take Apple',
                            priority: 95 } }];
                    sess.turnEvents ||= [];
                    sess.turnEvents.push({ id: 'multiround_threat', type: 'threat',
                        committed: true, actor_id: 'storm', target_id: data.npcId,
                        turn: 2 });
                    sess.entityStates[data.npcId].observations ||= [];
                    sess.entityStates[data.npcId].observations.push({ id: 'observed_threat',
                        eventId: 'multiround_threat', sourceType: 'witnessed',
                        evidenceMode: 'direct', tags: ['danger'], turn: 2,
                        text: 'A storm threatened the orchard.' });
                }
                const start = performance.now();
                runLivingWorldTick(world, sess);
                const actor = sess.entityStates[data.npcId];
                rows.push({ turn, goal: actor.goal, goalId: actor.goalId,
                    status: actor.goalStatus, parentId: actor.goalParentId,
                    location: actor.location, inventory: structuredClone(actor.inventory || []),
                    actionEvent: actor.goalActionProgress?.eventId || '',
                    tickMs: performance.now() - start });
            }
            let actor = sess.entityStates[data.npcId];
            worldDebugSelectedNpcId = data.npcId;
            setWorldStatusTab('debug');
            renderWorldDirectorPanel(world, sess);
            const directorText = document.getElementById('world-debug-inspector')?.textContent || '';
            const snapshots = structuredClone(actor.goalStates || {});
            await saveWorldsState({ worldId: world.id });
            return { rows, before, snapshots, directorText,
                sessionId: sess.id, worldId: world.id };
        }, setup);
        assert.ok(gameplay.rows.some(row => row.inventory.some(item => item.id === 'multiround_key')));
        assert.ok(gameplay.rows.some(row => row.location === setup.garden));
        assert.equal(gameplay.rows[0].goal.toLowerCase(), decision.plan[0].goal.toLowerCase());
        assert.equal(gameplay.rows[1].goal, 'Take Apple');
        assert.equal(gameplay.rows[2].goal.toLowerCase(), decision.plan[1].goal.toLowerCase());
        assert.match(gameplay.directorText, /confirmed_subgoals/);
        assert.ok(Object.values(gameplay.snapshots).some(item => item.goal === setup.goal
            && item.goalStatus === 'completed' && item.goalCompletionProof?.eventId
            && Object.keys(item.goalBeatProofs || {}).length === 2));
        console.log('LIVE_GAMEPLAY_CONFIRMED', JSON.stringify(gameplay.rows));
        if (process.env.HORDE_PLAN_EXECUTION_ONLY === '1') {
            await page.reload();
            await page.waitForFunction(id => state.worldInstances?.[id]?.sessions?.length,
                setup.worldId);
            const restored = await page.evaluate(data => {
                const sess = state.worldInstances[data.worldId].sessions.find(item =>
                    item.id === data.sessionId);
                const actor = sess?.entityStates?.[data.npcId];
                const parent = Object.values(actor?.goalStates || {}).find(item =>
                    item.goal === data.goal);
                return { inventory: actor?.inventory || [], location: actor?.location,
                    status: parent?.goalStatus, proof: parent?.goalCompletionProof,
                    children: Object.values(actor?.goalStates || {}).filter(item =>
                        item.goalParentId === parent?.goalId).map(item => ({
                            status: item.goalStatus, proof: item.goalCompletionProof })) };
            }, { ...setup, sessionId: gameplay.sessionId });
            assert.ok(restored.inventory.some(item => item.id === 'multiround_key'));
            assert.equal(restored.location, setup.garden);
            assert.equal(restored.status, 'completed');
            assert.ok(restored.proof?.eventId);
            assert.equal(restored.children.length, 2);
            assert.ok(restored.children.every(item => item.status === 'completed'
                && item.proof?.eventId));
            assert.deepEqual(errors, []);
            console.log('PASS live World Agent plan, confirmed execution and IndexedDB reload');
            return;
        }
        const situational = await page.evaluate(async data => {
            const world = state.worlds.find(item => item.id === data.worldId);
            const sess = getCurrentWorldSession();
            const npc = world.entities.find(item => item.id === data.npcId);
            const actor = sess.entityStates[data.npcId];
            const options = HordeNpcGoalActions.npcGoalOptions(npc, world, sess)
                .filter(item => item.effect.type === 'item_transfer')
                .map(item => item.label);
            const context = { persona: npc.persona, goals: Object.values(actor.goalStates || {})
                .map(item => ({ goal: item.goal, status: item.goalStatus })),
            needs: actor.needState || npc.needs || null,
            emotions: actor.personalityState?.emotions || null,
            obligations: npc.obligations || [],
            relationships: sess.npcRelationships || {},
            observations: (actor.observations || []).slice(-5),
            known_news: (sess.worldNews || []).filter(item =>
                item.knownBy?.includes(data.npcId)).slice(-5),
            inventory: actor.inventory, options };
            let last = '';
            for (let attempt = 0; attempt < 4; attempt++) {
                const response = await fetch('/v1/chat/completions', { method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ model: data.model, temperature: 0, max_tokens: 256,
                        response_format: { type: 'json_object' }, messages: [
                            { role: 'system', content: 'You are an autonomous NPC goal planner. From the NPC context, choose one NEW situational goal that the NPC can pursue without a player instruction. Return JSON only: {"goal":"exact label from options","motivation":"short reason grounded in context"}. Choose a label from options, avoid any already listed goal, and do not claim an action happened.' },
                            { role: 'user', content: JSON.stringify({ ...context,
                                feedback: last ? 'The previous goal was invalid or already used. Choose a different exact option label.' : '' }) }
                        ] }) });
                const payload = await response.json();
                last = payload.choices?.[0]?.message?.content || JSON.stringify(payload.error || {});
                let choice;
                try { choice = JSON.parse(last); } catch { continue; }
                if (!options.includes(choice.goal)
                    || context.goals.some(item => item.goal.toLowerCase() === choice.goal.toLowerCase()))
                    continue;
                sess.turnCount = 8;
                const outcome = applyWorldAgentProposals(world, sess, {
                    npc_goal_updates: [{ npc_id: data.npcId, goal: choice.goal,
                        motivation: choice.motivation || '', goal_progress_change: 0,
                        status: 'active' }] }, [], sess.turnCount).outcomes[0];
                if (outcome?.outcome !== 'succeeded') continue;
                HordeWorldTime.advanceMinutes(world, sess, 5);
                runLivingWorldTick(world, sess);
                await saveWorldsState({ worldId: world.id });
                return { accepted: true, goal: choice.goal,
                    origin: sess.entityStates[data.npcId].goalOrigin,
                    eventId: sess.entityStates[data.npcId].goalActionProgress?.eventId,
                    attempts: attempt + 1 };
            }
            return { accepted: false, last, options };
        }, { ...setup, model });
        assert.equal(situational.accepted, true, situational.last);
        assert.equal(situational.origin, 'world_agent');
        assert.ok(situational.eventId);
        console.log('LIVE_SITUATIONAL_CONFIRMED', JSON.stringify(situational));
        await page.reload();
        await page.waitForFunction(id => state.worldInstances?.[id]?.sessions?.length,
            setup.worldId);
        const persistence = await page.evaluate(async data => {
            clearInterval(companionAgencyTimer); clearInterval(companionAlwaysOnTimer);
            enterWorld(data.worldId);
            const world = state.worlds.find(item => item.id === data.worldId);
            const original = getCurrentWorldSession();
            const actor = original.entityStates[data.npcId];
            const completed = Object.values(actor.goalStates || {}).find(item =>
                item.goal === data.goal);
            const persisted = { sessionId: original.id, location: actor.location,
                parentId: completed?.goalId, status: completed?.goalStatus,
                proof: completed?.goalCompletionProof };
            const rollbacks = {};
            for (const action of ['delete', 'edit', 'undo']) {
                const branchWorld = structuredClone(world);
                const branch = structuredClone(original);
                branch.history = [{ id: `user_${action}`, role: 'user', text: 'Act' },
                    { id: `dm_${action}`, role: 'dm', text: 'Result',
                        turnSnapshot: data.before }];
                const outcome = rollbackWorldTimeline(branchWorld, branch,
                    `user_${action}`, action);
                rollbacks[action] = { consistency: outcome.audit.consistency,
                    location: branch.entityStates[data.npcId].location,
                    planCount: branch.entityStates[data.npcId].goalPool?.length || 0,
                    keyCount: branch.entityStates[data.npcId].inventory?.length || 0 };
            }
            await createNewWorldSession();
            const alternate = getCurrentWorldSession();
            return { persisted, rollbacks, alternate: {
                sessionId: alternate.id,
                planCount: alternate.entityStates[data.npcId].goalPool?.length || 0,
                keyCount: alternate.entityStates[data.npcId].inventory?.length || 0 } };
        }, { ...setup, before: gameplay.before });
        assert.equal(persistence.persisted.sessionId, setup.sessionId);
        assert.equal(persistence.persisted.location, setup.garden);
        assert.equal(persistence.persisted.status, 'completed');
        assert.equal(persistence.persisted.proof.childEventIds.length, decision.plan.length);
        for (const outcome of Object.values(persistence.rollbacks)) {
            assert.equal(outcome.consistency, 'restored');
            assert.equal(outcome.location, setup.origin);
            assert.equal(outcome.planCount, decision.plan.length);
            assert.equal(outcome.keyCount, 0);
        }
        assert.notEqual(persistence.alternate.sessionId, setup.sessionId);
        assert.equal(persistence.alternate.planCount, 0);
        assert.equal(persistence.alternate.keyCount, 0);
        const obstacle = await page.evaluate(async data => {
            const world = state.worlds.find(item => item.id === data.worldId);
            const sess = getCurrentWorldSession();
            const npc = world.entities.find(item => item.id === data.npcId);
            let actor = sess.entityStates[data.npcId];
            sess.setupComplete = true;
            sess.turnCount = 1;
            sess.playerLocation = data.garden;
            actor.location = data.origin;
            actor.goal = data.goal;
            actor.goalStatus = 'active';
            actor.goalAutonomy = 'high';
            sess.placeDiscoveries ||= {};
            sess.placeDiscoveries[data.npcId] = [data.garden];
            HordeNpcGoalActions.selectNpcGoal(npc, world, sess, 1);
            const parentId = actor.goalId;
            const initial = applyWorldAgentProposals(world, sess, {
                npc_goal_actions: [{ npc_id: data.npcId, goal: data.goal,
                    goal_id: parentId, plan: data.plan }] }, [], 1).outcomes[0];
            if (initial?.outcome !== 'succeeded')
                return { accepted: false, reason: 'initial_plan_rejected', initial };
            const initialPool = structuredClone(actor.goalPool || []);
            sess.turnCount = 2;
            HordeWorldTime.advanceMinutes(world, sess, 5);
            runLivingWorldTick(world, sess);
            actor = sess.entityStates[data.npcId];
            const firstChild = actor.goal;
            const direct = world.locations.find(item => item.id === data.origin).exits
                .find(item => item.targetLocationId === data.garden);
            direct.doorId = 'blocked_direct_road';
            direct.physicalDoor = false;
            sess.unlockedExits.blocked_direct_road = 'sealed';
            sess.turnCount = 3;
            HordeWorldTime.advanceMinutes(world, sess, 5);
            runLivingWorldTick(world, sess);
            actor = sess.entityStates[data.npcId];
            const blocked = { goal: actor.goal, status: actor.goalStatus,
                reason: actor.goalBlockedReason };
            const shed = 'multiround_shed';
            world.locations.push({ id: shed, name: 'Shed', exits: [
                { targetLocationId: data.garden }] });
            world.locations.find(item => item.id === data.origin).exits.push({
                targetLocationId: shed });
            sess.placeDiscoveries[data.npcId].push(shed);
            sess.turnCount = 4;
            const revisionContext = { parent_goal: data.goal, parent_goal_id: parentId,
                blocked, completed: Object.values(actor.goalStates || {})
                    .filter(item => item.goalStatus === 'completed')
                    .map(item => ({ goal: item.goal, event_id: item.goalCompletionProof?.eventId })),
                options: HordeNpcGoalActions.npcGoalOptions(npc, world, sess)
                    .map(item => ({ label: item.label, effect: item.effect })),
                known_destinations: [data.garden, shed] };
            let last = '';
            let lastOutcome = null;
            for (let attempt = 0; attempt < 4; attempt++) {
                const response = await fetch('/v1/chat/completions', { method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ model: data.model, temperature: 0, max_tokens: 256,
                        response_format: { type: 'json_object' }, messages: [
                            { role: 'system', content: 'Revise an NPC goal plan after an action was blocked. Keep already completed subgoals; propose only the remaining route as new ordered subgoals. Use only locations and local actions supplied in the context. Return JSON only: {"plan":[{"goal":"concrete imperative subgoal","depends_on":[]}]}. Each dependency points to an earlier zero-based subgoal. Do not claim any action happened.' },
                            { role: 'user', content: JSON.stringify({ ...revisionContext,
                                feedback: last ? 'The previous revision was rejected. In zero-based depends_on, first step must use []; second step may use [0], never [1]. Name the available alternative location and final destination in distinct subgoals.' : '' }) }
                        ] }) });
                const payload = await response.json();
                last = payload.choices?.[0]?.message?.content || JSON.stringify(payload.error || {});
                let plan;
                try { plan = JSON.parse(last).plan; } catch { continue; }
                const outcome = applyWorldAgentProposals(world, sess, {
                    npc_goal_actions: [{ npc_id: data.npcId, goal: data.goal,
                        goal_id: parentId, revise: true, plan }] }, [], 4)
                    .outcomes[0];
                lastOutcome = outcome;
                const accepted = outcome?.outcome === 'succeeded';
                if (!accepted) continue;
                const rows = [];
                for (let turn = 5; turn <= 8; turn++) {
                    sess.turnCount = turn;
                    HordeWorldTime.advanceMinutes(world, sess, 5);
                    runLivingWorldTick(world, sess);
                    actor = sess.entityStates[data.npcId];
                    rows.push({ turn, goal: actor.goal, status: actor.goalStatus,
                        location: actor.location, eventId: actor.goalActionProgress?.eventId });
                }
                const parent = actor.goalStates[parentId];
                return { accepted: true, plan, attempts: attempt + 1,
                    firstChild, initialPool, blocked, rows,
                    parent: { status: parent?.goalStatus,
                        revision: parent?.goalPlanRevision,
                        proof: parent?.goalCompletionProof },
                    children: (actor.goalPool || []).map(entry => ({ id: entry.id,
                        goal: entry.goal, status: actor.goalStates?.[entry.id]?.goalStatus,
                        proof: actor.goalStates?.[entry.id]?.goalCompletionProof })),
                    oldChildStatuses: Object.values(actor.goalStates || {})
                        .filter(item => item.goal === blocked.goal)
                        .map(item => item.goalStatus) };
            }
            return { accepted: false, blocked, last, lastOutcome,
                current: { goal: actor.goal, id: actor.goalId,
                    parentId: actor.goalParentId, status: actor.goalStatus,
                    pool: actor.goalPool }, revisionContext };
        }, { ...setup, model, plan: decision.plan });
        assert.equal(obstacle.accepted, true, JSON.stringify(obstacle));
        assert.equal(obstacle.blocked.status, 'blocked');
        assert.ok(obstacle.children.some(item => item.goal.toLowerCase().includes('shed')
            && item.status === 'completed' && item.proof?.eventId));
        assert.ok(obstacle.rows.some(row => row.location === setup.garden));
        assert.equal(obstacle.parent.status, 'completed');
        assert.ok(obstacle.oldChildStatuses.includes('abandoned'));
        const override = await page.evaluate(async data => {
            const world = state.worlds.find(item => item.id === data.worldId);
            const npc = world.entities.find(item => item.id === data.npcId);
            openNpcDossier(data.npcId);
            document.getElementById('dossier-goal').value = 'Document the orchard';
            document.getElementById('dossier-goal-progress').value = '100';
            await document.getElementById('dossier-save-goal').onclick();
            const sess = getCurrentWorldSession();
            const actor = sess.entityStates[data.npcId];
            worldDebugSelectedNpcId = data.npcId;
            setWorldStatusTab('debug');
            renderWorldDirectorPanel(world, sess);
            const director = document.getElementById('world-debug-inspector')?.textContent || '';
            const manual = { origin: actor.goalOrigin, status: actor.goalStatus,
                proof: structuredClone(actor.goalCompletionProof),
                override: structuredClone(actor.goalAuthorOverride) };
            const recurring = Object.values(actor.goalStates || {}).find(item =>
                item.goal === 'Inspect orchard');
            recurring.goalStatus = 'completed';
            recurring.goalResolvedTurn = 8;
            HordeNpcGoalActions.selectNpcGoal(npc, world, sess, 10);
            const beforeInterval = recurring.goalStatus;
            HordeNpcGoalActions.selectNpcGoal(npc, world, sess, 11);
            const afterInterval = { status: recurring.goalStatus,
                count: recurring.goalRecurrenceCount };
            return { ...manual, director, beforeInterval, afterInterval,
                recurrence: npc.goalPool?.[0] };
        }, setup);
        assert.equal(override.origin, 'author_override');
        assert.equal(override.status, 'completed');
        assert.equal(override.proof?.condition?.type, 'author_override');
        assert.match(override.director, /Author Override/);
        assert.equal(override.recurrence?.recurrenceAfterTurns, 3);
        assert.equal(override.beforeInterval, 'completed');
        assert.equal(override.afterInterval.status, 'pending');
        assert.equal(override.afterInterval.count, 1);
        assert.deepEqual(errors, []);
        console.log(JSON.stringify({ decision, situational, obstacle, override: {
            origin: override.origin, status: override.status,
            recurrence: override.recurrence }, providerCalls,
            rows: gameplay.rows, parent: Object.values(gameplay.snapshots)
                .find(item => item.goal === setup.goal), persistence, errors }));
    } finally {
        for (const controller of pendingRequests) controller.abort();
        await context?.close();
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
