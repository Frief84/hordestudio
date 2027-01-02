'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '..');

(async () => {
    const browser = await chromium.launch(launchOptions);
    try {
        const context = await browser.newContext();
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.hostname !== 'debug-recording.test') return route.abort();
            const file = path.resolve(root, '.' + (url.pathname === '/'
                ? '/index.html' : decodeURIComponent(url.pathname)));
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file))
                return route.fulfill({ status: 404 });
            return route.fulfill({ contentType: { '.html': 'text/html',
                '.js': 'text/javascript', '.css': 'text/css' }[path.extname(file)]
                || 'application/octet-stream', body: fs.readFileSync(file) });
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto('https://debug-recording.test/');
        await page.waitForFunction(() => typeof runLivingWorldTick === 'function'
            && !!globalThis.HordeNpcGoalActions
            && !!document.querySelector('[data-world-status-tab="debug"]')?.onclick);
        const result = await page.evaluate(() => {
            clearInterval(companionAgencyTimer); clearInterval(companionAlwaysOnTimer);
            const world = { id: 'debug_recording_fixture', name: 'Debug Recording',
                startLocationId: 'player_room', hudConfig: { timeStep: 5 },
                gameRules: { modules: { livingWorld: true } }, locations: [
                    { id: 'player_room', name: 'Player room', exits: [] },
                    { id: 'hall', name: 'Hall', exits: [{ targetLocationId: 'workshop', travelTime: 1 }] },
                    { id: 'workshop', name: 'Workshop', exits: [{ targetLocationId: 'hall', travelTime: 1 }] }
                ], entities: [
                    { id: 'a', type: 'npc', name: 'Ada', startLocation: 'hall',
                        goal: 'Tell Ben about the crash', goalPriority: 90 },
                    { id: 'b', type: 'npc', name: 'Ben', startLocation: 'hall',
                        goal: 'Maintain Hall', goalPriority: 20 },
                    { id: 'c', type: 'npc', name: 'Cy', startLocation: 'hall' }
                ], reactionRules: [{ id: 'investigate_report',
                    on: { sourceType: 'told', evidenceMode: 'hearsay', kind: 'disturbance' },
                    goal: { goal: 'Inspect Workshop', priority: 95,
                        completion: { type: 'actor_location', locationId: 'workshop' } } }] };
            state.worlds = [world]; state.activeWorldId = world.id;
            state.worldInstances = { [world.id]: { sessions: [], activeSessionId: null } };
            const sess = prepareCurrentWorldSession(); sess.setupComplete = true;
            normalizeLivingWorldState(world, sess);
            sess.placeDiscoveries ||= {};
            for (const id of ['a', 'b', 'c']) sess.placeDiscoveries[id] = ['hall', 'workshop'];
            sess.entityStates.a.observations = [{ id: 'obs_crash_a',
                eventId: 'event_crash', text: 'A crash came from Workshop.',
                sourceType: 'witnessed', evidenceMode: 'direct', kind: 'disturbance',
                allowedToShare: true, turn: 0, confidence: 1 }];
            const initial = structuredClone(sess);
            const defaultOff = !worldDebugEnabled();
            sess.turnCount = 1;
            runLivingWorldTick(world, sess);
            const offRecords = worldDebugEntries(world, sess).length;
            Object.assign(sess, structuredClone(initial));
            localStorage.setItem(WORLD_DEBUG_ENABLED_KEY, 'true');
            const begin = (attemptId, turn) => {
                worldDebugActiveTrace = { worldId: world.id, sessionId: sess.id,
                    attemptId, turn, turnId: null, nextSequence: 1,
                    bytes: 0, events: [], truncated: false, flushed: false };
            };
            begin('attempt_one', 1);
            sess.turnCount = 1;
            runLivingWorldTick(world, sess);
            recordWorldDebugTurn(world, sess, { turnId: 'turn_one',
                commitStatus: 'committed', worldTurn: 1, input: 'First action', calls: [] });
            worldDebugActiveTrace = null;
            const first = structuredClone(worldDebugEntries(world, sess)[0]);
            const received = sess.entityStates.c.observations.find(item =>
                item.sourceObservationId === 'obs_crash_a');
            sess.turnCount = 2;
            sess.worldClock.absoluteMinutes += 5;
            begin('attempt_two', 2);
            const npcC = world.entities.find(item => item.id === 'c');
            startNpcJourney(world, sess, npcC, world.locations.find(item => item.id === 'workshop'),
                'Visit the workshop', sess.worldClock.absoluteMinutes);
            advanceNpcJourney(world, sess, npcC, sess.worldClock.absoluteMinutes + 10);
            runLivingWorldTick(world, sess);
            recordWorldDebugTurn(world, sess, { turnId: 'turn_two',
                commitStatus: 'committed', worldTurn: 2, input: 'Second action', calls: [] });
            worldDebugActiveTrace = null;
            const second = structuredClone(worldDebugEntries(world, sess)[0]);
            begin('attempt_three', 3);
            worldDebugActivity(world, sess, 'late_background_result', {
                npcId: 'a', result: 'confirmed_after_reply'
            }, { turn: 1, turnId: 'turn_one' });
            const lateBound = worldDebugEntries(world, sess).find(item =>
                item.turnId === 'turn_one')?.activities?.some(item =>
                    item.kind === 'late_background_result');
            const leakedToCurrent = worldDebugActiveTrace.events.some(item =>
                item.kind === 'late_background_result');
            worldDebugActiveTrace = null;
            const beforeOff = worldDebugEntries(world, sess).length;
            localStorage.setItem(WORLD_DEBUG_ENABLED_KEY, 'false');
            addWorldNews(sess, 'No extra Debug record after switching off.', { id: 'off_news' });
            const retained = worldDebugEntries(world, sess).length === beforeOff;
            localStorage.setItem(WORLD_DEBUG_ENABLED_KEY, 'true');
            begin('attempt_failed', 3);
            worldDebugActivity(world, sess, 'early_bound_event', {
                npcId: 'c', reason: 'bound_before_attempt_record'
            }, { turn: 3, turnId: 'turn_failed' });
            sess.entityStates.c.location = 'hall';
            const npcCFailed = world.entities.find(item => item.id === 'c');
            startNpcJourney(world, sess, npcCFailed,
                world.locations.find(item => item.id === 'workshop'),
                'Unfinished journey', sess.worldClock.absoluteMinutes);
            sess.entityStates.c.location = 'hall';
            advanceNpcJourney(world, sess, npcCFailed, sess.worldClock.absoluteMinutes + 1);
            worldDebugActivity(world, sess, 'npc_goal_step_blocked', {
                npcId: 'b', reason: 'fixture_failure' });
            recordWorldDebugTurn(world, sess, { turnId: 'turn_failed',
                commitStatus: 'failed', worldTurn: 3, input: 'Failed action', calls: [] });
            worldDebugActiveTrace = null;
            const failed = structuredClone(worldDebugEntries(world, sess)[0]);
            const rows = worldTurnDebugRows(world, sess);
            return { defaultOff, offRecords, sessionId: sess.id,
                first, second, failed,
                received, retained, lateBound, leakedToCurrent,
                rows: rows.map(row => ({ kind: row.kind,
                    turnId: row.turnId, attemptId: row.attemptId })) };
        });
        assert(result.defaultOff, 'Debug recording defaults to off');
        assert.equal(result.offRecords, 0, 'off mode writes no Debug record');
        assert.equal(result.first.sessionId, result.sessionId);
        assert.equal(result.first.attemptId, 'attempt_one');
        assert.equal(result.first.worldTurn, 1);
        assert(result.first.activities.every(item => item.turnId === 'turn_one'
            && item.persistenceStatus === 'saved'));
        assert.equal(result.second.attemptId, 'attempt_two');
        assert.equal(result.second.worldTurn, 2);
        assert(result.second.activities.every(item => item.turnId === 'turn_two'
            && item.persistenceStatus === 'saved'));
        const dialogue = result.first.activities.find(item => item.kind === 'npc_dialogue');
        assert(dialogue, 'autonomous confirmed dialogue is recorded');
        assert.equal(dialogue.data.speakerId, 'a');
        assert.deepEqual(dialogue.data.listenerIds, ['c']);
        assert.equal(dialogue.data.transferredInformation, 'A crash came from Workshop.');
        assert.equal(dialogue.data.spokenText, null, 'the engine does not create literal words');
        assert.equal(dialogue.data.spokenTextStatus,
            'not_generated_by_autonomous_knowledge_share');
        assert(dialogue.data.eventIds.length > 0);
        assert.equal(dialogue.data.recipientObservationId, result.received.id);
        assert(result.first.activities.some(item => item.kind === 'confirmed_npc_event'
            && item.data.event?.committed === true
            && dialogue.data.eventIds.includes(item.data.eventId)));
        assert(result.first.activities.some(item => item.kind === 'npc_goal_step_executed'));
        assert(result.first.activities.some(item => item.kind === 'generated_news'
            && item.data.spokenTextStatus === 'not_applicable_generated_news'));
        assert(result.second.activities.some(item => item.kind === 'npc_movement_started'
            && item.data.npcId === 'c'));
        assert(result.second.activities.some(item => item.kind === 'npc_movement_completed'
            && item.data.npcId === 'c'));
        assert(result.second.activities.some(item => item.kind === 'npc_movement_completed'
            && item.data.npcId === 'b'));
        assert(result.second.activities.some(item => item.kind === 'npc_movement_started'
            && item.data.npcId === 'b' && item.data.instantaneous === true));
        assert(result.second.activities.some(item => item.kind === 'npc_goal_step_executed'
            && item.data.npcId === 'b' && item.data.completionProof?.eventId));
        assert(result.second.activities.some(item => item.kind === 'confirmed_npc_event'
            && item.data.event?.actor_id === 'b'));
        assert(result.retained, 'turning Debug off retains earlier records');
        assert(result.lateBound, 'late background work attaches by the original turn ID');
        assert(!result.leakedToCurrent, 'late background work does not enter the next attempt');
        assert.equal(result.failed.activityCommitStatus, 'candidate_or_partial');
        assert.equal(result.failed.attemptId, 'attempt_failed');
        assert.equal(result.failed.sessionId, result.sessionId);
        assert.equal(result.failed.worldTurn, 3);
        assert(result.failed.activities.every(item => item.turnId === 'turn_failed'
            && item.persistenceStatus === 'discarded'));
        assert(result.failed.activities.some(item => item.kind === 'early_bound_event'));
        assert(result.failed.activities.some(item => item.kind === 'npc_movement_interrupted'
            && item.data.reason === 'explicit_placement'));
        assert(result.rows.some(row => row.kind === 'failed' && row.turnId === 'turn_failed'));
        assert.deepEqual(errors, [], 'browser runtime errors');
        console.log('World Debug recording regression passed');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
