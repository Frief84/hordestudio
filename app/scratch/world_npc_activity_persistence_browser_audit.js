'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '..');
const fixture = JSON.parse(fs.readFileSync(path.join(__dirname,
    'fixtures/worlds2-rpg-live.horde_world'), 'utf8'));
const phase32 = JSON.parse(fs.readFileSync(path.join(root,
    'worlds/tests/phase32/npc-activity-phase32-longterm.json'), 'utf8'));

(async () => {
    const browser = await chromium.launch(launchOptions);
    try {
        const context = await browser.newContext();
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.hostname !== 'npc-activity-persistence.test') return route.abort();
            const file = path.resolve(root, '.' + (url.pathname === '/'
                ? '/index.html' : decodeURIComponent(url.pathname)));
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file)
                || !fs.statSync(file).isFile()) return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ contentType: { '.html': 'text/html', '.js': 'text/javascript',
                '.css': 'text/css' }[path.extname(file)] || 'application/octet-stream',
                body: fs.readFileSync(file) });
        });
        let page = await context.newPage();
        await page.goto('https://npc-activity-persistence.test/');
        await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined'
            && !!companionAgencyTimer, { timeout: 30000 });
        const first = await page.evaluate(async source => {
            clearInterval(companionAgencyTimer);
            clearInterval(companionAlwaysOnTimer);
            const world = structuredClone(source);
            world.id = 'npc_activity_persistence_fixture';
            world.gameRules.modules.schedules = true;
            world.hudConfig.enableSchedules = true;
            world.entities.find(entity => entity.id === 'iven').schedule = [
                { time: '00:00', locationId: 'square', activity: 'Watching the well' }];
            state.worlds = [world];
            state.worldInstances = { [world.id]: { sessions: [], activeSessionId: null } };
            state.activeWorldId = world.id;
            const sess = prepareCurrentWorldSession();
            sess.setupComplete = true;
            sess.playerLocation = 'square';
            syncNPCSchedules(world, sess);
            const scheduled = sess.entityStates.iven.currentActivity;
            applyWorldEntityPatches(world, sess, [{ entity_id: 'iven',
                activity: 'Speaking with a traveler' }]);
            syncNPCSchedules(world, sess);
            const receipt = sess.entityStates.iven.currentActivity;
            const until = sess.entityStates.iven.currentActivityUntilTurn;
            sess.turnCount = until + 1;
            syncNPCSchedules(world, sess);
            const resumed = sess.entityStates.iven.currentActivity;
            applyWorldEntityPatches(world, sess, [{ entity_id: 'iven',
                activity: 'Reading a notice' }]);
            const second = structuredClone(sess);
            second.id = 'other_timeline';
            second.entityStates.iven.currentActivity = 'Watching the well';
            second.entityStates.iven.currentActivitySource = 'schedule';
            state.worldInstances[world.id].sessions.push(second);
            await saveWorldsState();
            return { scheduled, receipt, resumed,
                first: sess.entityStates.iven.currentActivity,
                second: second.entityStates.iven.currentActivity };
        }, fixture);
        assert.deepEqual(first, { scheduled: 'Watching the well',
            receipt: 'Speaking with a traveler', resumed: 'Watching the well',
            first: 'Reading a notice', second: 'Watching the well' });
        await page.reload();
        await page.waitForFunction(() => state.worldInstances?.npc_activity_persistence_fixture
            ?.sessions?.length === 2, { timeout: 30000 });
        const reloaded = await page.evaluate(() => state.worldInstances
            .npc_activity_persistence_fixture.sessions.map(sess =>
                [sess.id, sess.entityStates.iven.currentActivity,
                    sess.entityStates.iven.currentActivitySource]));
        assert.equal(reloaded[0][1], 'Reading a notice');
        assert.equal(reloaded[0][2], 'receipt');
        assert.equal(reloaded[1][1], 'Watching the well');
        await page.close();
        page = await context.newPage();
        await page.goto('https://npc-activity-persistence.test/');
        await page.waitForFunction(() => state.worldInstances?.npc_activity_persistence_fixture
            ?.sessions?.length === 2, { timeout: 30000 });
        const restarted = await page.evaluate(() => state.worldInstances
            .npc_activity_persistence_fixture.sessions.map(sess =>
                sess.entityStates.iven.currentActivity));
        assert.deepEqual(restarted, ['Reading a notice', 'Watching the well']);
        const goalCheckpoint = await page.evaluate(async () => {
            const world = state.worlds.find(item => item.id === 'npc_activity_persistence_fixture');
            const sess = state.worldInstances[world.id].sessions[0];
            const npc = sess.entityStates.iven;
            npc.goal = 'Reach the archive';
            npc.goalId = 'goal_long_archive';
            npc.goalStatus = 'suspended';
            npc.goalProgress = 40;
            npc.goalActionProgress = { goalId: npc.goalId, status: 'blocked',
                blockedReason: 'locked_connection', key: 'archive_door' };
            npc.goalActionProposal = { goal: npc.goal, goalId: npc.goalId,
                reason: 'alternate route', effect: { type: 'actor_move',
                    payload: { to_location_id: 'square' } } };
            npc.goalStates = {
                goal_long_archive: { goalId: 'goal_long_archive', goal: npc.goal,
                    goalType: 'personal', goalHorizon: 'long', goalStatus: 'suspended',
                    goalProgress: 40, goalActionProgress: structuredClone(npc.goalActionProgress),
                    goalActionProposal: structuredClone(npc.goalActionProposal) },
                goal_sub_key: { goalId: 'goal_sub_key', goalParentId: 'goal_long_archive',
                    goal: 'Find an access item', goalStatus: 'completed', goalProgress: 100,
                    goalCompletionProof: { eventId: 'confirmed_key' } },
                goal_situational_rest: { goalId: 'goal_situational_rest',
                    goal: 'Rest', goalType: 'situational', goalStatus: 'active',
                    goalProgress: 20, goalTrigger: 'fatigue' }
            };
            npc.goalPool = [{ id: 'goal_sub_key', parentId: 'goal_long_archive',
                goal: 'Find an access item' }];
            npc.currentActivity = 'Finding another route';
            npc.location = 'square';
            npc.inventory = [{ id: 'apple', name: 'Apple', quantity: 1 }];
            npc.needState = { causes: { sustenance: { hunger: 80, thirst: 25 } },
                lastMinute: 480, lastDelta: {}, lastCause: 'initialized', influences: [] };
            HordeNpcGoalActions.syncNpcActivities(
                world.entities.find(entity => entity.id === 'iven'), sess,
                getWorldTimeData(world, sess).currentTotalMinutes, sess.turnCount);
            const fields = () => ({ goal: npc.goal, goalId: npc.goalId,
                goalStatus: npc.goalStatus, goalProgress: npc.goalProgress,
                goalStates: npc.goalStates, goalPool: npc.goalPool,
                goalActionProgress: npc.goalActionProgress,
                goalActionProposal: npc.goalActionProposal,
                currentActivity: npc.currentActivity,
                location: npc.location, inventory: npc.inventory, needState: npc.needState,
                activityRegister: npc.activityRegister });
            const expected = structuredClone(fields());
            const snapshot = captureWorldTurnState(world, sess);
            sess.history = [{ id: 'npc_goal_before', role: 'user', content: 'Wait' },
                { id: 'npc_goal_reply', role: 'dm', content: 'Time passes', turnSnapshot: snapshot }];
            await saveWorldsState();
            const stored = (await HordeDB.get(`worldInstance:${world.id}`))
                ?.sessions?.find(item => item.id === sess.id)?.entityStates?.iven;
            return { expected, stored: stored && Object.fromEntries(Object.keys(expected)
                .map(key => [key, stored[key]])) };
        });
        assert.deepEqual(goalCheckpoint.stored, goalCheckpoint.expected);
        await page.reload();
        await page.waitForFunction(() => state.worldInstances?.npc_activity_persistence_fixture
            ?.sessions?.[0]?.entityStates?.iven?.goalStates?.goal_sub_key);
        const goalReload = await page.evaluate(() => {
            const npc = state.worldInstances.npc_activity_persistence_fixture
                .sessions[0].entityStates.iven;
            return Object.fromEntries(Object.keys({ goal: 1, goalId: 1, goalStatus: 1,
                goalProgress: 1, goalStates: 1, goalPool: 1, goalActionProgress: 1,
                goalActionProposal: 1, currentActivity: 1, location: 1, inventory: 1,
                needState: 1, activityRegister: 1 }).map(key => [key, npc[key]]));
        });
        assert.deepEqual(goalReload, goalCheckpoint.expected);
        const rewound = await page.evaluate(async () => {
            const world = state.worlds.find(item => item.id === 'npc_activity_persistence_fixture');
            const sess = state.worldInstances[world.id].sessions[0];
            const npc = sess.entityStates.iven;
            npc.goalStatus = 'completed';
            npc.goalProgress = 100;
            npc.goalStates.goal_long_archive.goalStatus = 'completed';
            npc.goalStates.goal_situational_rest.goalStatus = 'abandoned';
            HordeNpcGoalActions.syncNpcActivities(
                world.entities.find(entity => entity.id === 'iven'), sess,
                getWorldTimeData(world, sess).currentTotalMinutes + 5, sess.turnCount + 1);
            npc.currentActivity = 'Finished';
            sess.turnCount++;
            const audit = rollbackWorldTimeline(world, sess, 'npc_goal_before').audit;
            await saveWorldsState();
            return { audit: audit.consistency, npc: Object.fromEntries(
                Object.keys({ goal: 1, goalId: 1, goalStatus: 1, goalProgress: 1,
                    goalStates: 1, goalPool: 1, goalActionProgress: 1,
                    goalActionProposal: 1, currentActivity: 1, location: 1,
                    inventory: 1, needState: 1, activityRegister: 1 })
                    .map(key => [key, sess.entityStates.iven[key]])) };
        });
        assert.equal(rewound.audit, 'restored');
        assert.deepEqual(rewound.npc, goalCheckpoint.expected);
        await page.reload();
        await page.waitForFunction(() => state.worldInstances?.npc_activity_persistence_fixture
            ?.sessions?.[0]?.entityStates?.iven?.goalStatus === 'suspended');
        assert.deepEqual(await page.evaluate(() => state.worldInstances
            .npc_activity_persistence_fixture.sessions[0].entityStates.iven.goalStates),
        goalCheckpoint.expected.goalStates);
        const legacy = await page.evaluate(() => {
            const world = state.worlds.find(item => item.id === 'npc_activity_persistence_fixture');
            const sess = state.worldInstances[world.id].sessions[0];
            const mara = world.entities.find(entity => entity.id === 'mara');
            mara.goal = 'Open the secret hatch';
            mara.goalSteps = ['Opened the secret hatch'];
            mara.goalActionSteps = [];
            Object.assign(sess.entityStates.mara, { goal: mara.goal, goalSteps: mara.goalSteps,
                goalProgress: 99, goalDifficulty: 0, goalAutonomy: 'high', goalStatus: 'active',
                goalStepIndex: 0, goalStepReported: -1 });
            const startMinute = getWorldTimeData(world, sess).currentTotalMinutes;
            for (let index = 1; index <= 2; index++) {
                sess.turnCount++;
                sess.worldClock = { absoluteMinutes: startMinute + index * 10,
                    turnCount: sess.turnCount };
                runLivingWorldTick(world, sess);
            }
            return { status: sess.entityStates.mara.goalStatus,
                progress: sess.entityStates.mara.goalProgress,
                continuedGoal: sess.entityStates.iven.goalStates?.goal_long_archive,
                continuedChild: sess.entityStates.iven.goalStates?.goal_sub_key,
                continuedActivities: Object.values(sess.entityStates.iven.activityRegister || {})
                    .map(item => ({ id: item.id, goalId: item.goalId,
                        progress: item.progress, status: item.status })),
                lastNpcSimulationMinute: sess.lastNpcSimulationMinute,
                clock: getWorldTimeData(world, sess).currentTotalMinutes,
                blocked: sess.entityStates.mara.goalBlockedReason,
                news: (sess.worldNews || []).filter(item => item.type === 'npc_goal'
                    && item.text.includes('Mara Venn')).map(item => item.text),
                duplicateCommittedEvents: (() => {
                    const ids = (sess.turnEvents || []).filter(event => event.committed === true)
                        .map(event => event.id).filter(Boolean);
                    return ids.length - new Set(ids).size;
                })() };
        });
        assert.equal(legacy.status, 'active', JSON.stringify(legacy));
        assert.equal(legacy.blocked, 'awaiting_goal_decision');
        assert.equal(legacy.duplicateCommittedEvents, 0, JSON.stringify(legacy));
        assert.equal(legacy.continuedChild.goalStatus, 'completed');
        assert.equal(legacy.continuedChild.goalCompletionProof.eventId, 'confirmed_key');
        assert.ok(legacy.continuedGoal.goalProgress >= 40);
        assert.equal(new Set(legacy.continuedActivities.map(item => item.id)).size,
            legacy.continuedActivities.length);
        assert(legacy.continuedActivities.some(item =>
            item.goalId === 'goal_long_archive' && item.progress >= 40));
        assert(legacy.news.every(text => !text.includes('Opened the secret hatch')));
        const phase32Checkpoint = await page.evaluate(async source => {
            const world = structuredClone(source);
            state.worlds.push(world);
            state.worldInstances[world.id] = { sessions: [], activeSessionId: null };
            state.activeWorldId = world.id;
            const sess = prepareCurrentWorldSession();
            sess.setupComplete = true;
            const start = getWorldTimeData(world, sess).currentTotalMinutes;
            for (let turn = 1; turn <= 144; turn++) {
                sess.turnCount = turn;
                sess.worldClock = { absoluteMinutes: start + turn * 5, turnCount: turn };
                runLivingWorldTick(world, sess);
                syncNPCSchedules(world, sess);
            }
            const npc = sess.entityStates['p32-cyra'];
            const snapshot = captureWorldTurnState(world, sess);
            sess.history = [{ id: 'phase32_before', role: 'user', content: 'Wait' },
                { id: 'phase32_after', role: 'dm', content: 'Time passes', turnSnapshot: snapshot }];
            await saveWorldsState();
            return { register: structuredClone(npc.activityRegister),
                turn: sess.turnCount, eventIds: (sess.turnEvents || [])
                    .filter(event => event.committed === true).map(event => event.id) };
        }, phase32);
        await page.reload();
        await page.waitForFunction(() => state.worldInstances
            ?.['npc-activity-phase32-longterm']?.sessions?.[0]?.entityStates
            ?.['p32-cyra']?.activityRegister);
        const phase32Restored = await page.evaluate(() => {
            const sess = state.worldInstances['npc-activity-phase32-longterm'].sessions[0];
            return { register: sess.entityStates['p32-cyra'].activityRegister,
                turn: sess.turnCount, eventIds: (sess.turnEvents || [])
                    .filter(event => event.committed === true).map(event => event.id) };
        });
        assert.deepEqual(phase32Restored, phase32Checkpoint);
        const phase32Continuation = await page.evaluate(async () => {
            const world = state.worlds.find(item => item.id === 'npc-activity-phase32-longterm');
            const sess = state.worldInstances[world.id].sessions[0];
            const start = getWorldTimeData(world, sess).currentTotalMinutes;
            for (let turn = 145; turn <= 288; turn++) {
                sess.turnCount = turn;
                sess.worldClock = { absoluteMinutes: start + (turn - 144) * 5, turnCount: turn };
                runLivingWorldTick(world, sess);
                syncNPCSchedules(world, sess);
            }
            const npc = sess.entityStates['p32-cyra'];
            const completed = Object.values(npc.activityRegister || {})
                .filter(item => item.goal === 'Cook food' && item.status === 'completed');
            const ids = (sess.turnEvents || []).filter(event => event.committed === true)
                .map(event => event.id);
            const rewind = rollbackWorldTimeline(world, sess, 'phase32_before').audit.consistency;
            await saveWorldsState();
            return { completed: completed.length, duplicates: ids.length - new Set(ids).size,
                rewind, register: sess.entityStates['p32-cyra'].activityRegister };
        });
        assert(phase32Continuation.completed >= 2, JSON.stringify(phase32Continuation));
        assert.equal(phase32Continuation.duplicates, 0);
        assert.equal(phase32Continuation.rewind, 'restored');
        assert.deepEqual(phase32Continuation.register, phase32Checkpoint.register);
        await context.close();
        console.log('PASS NPC activity: IndexedDB reload, rewind and continuation including Phase 3.2 longterm');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
