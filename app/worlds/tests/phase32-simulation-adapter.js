'use strict';
/*
 * Phase 3.2 deterministic simulation adapter.
 *
 * Reuses the Phase 3 harness pattern (scratch/app_source buildContext,
 * production runLivingWorldTick / normalizeAuthoredWorld /
 * normalizeLivingWorldState / syncNPCSchedules) but runs the six Phase 3.2
 * worlds from worlds/tests/phase32/ and records the additional schedule
 * evidence Phase 3.2 needs: distinct schedule observations, ticks in which a
 * due schedule block was followed, travelled toward, or deviated from by a
 * goal-driven source, and action-ledger participants for social evidence.
 *
 * Relationships are seeded through the
 * production seedRelationshipsFromWorld (the same seeding session creation
 * uses), never by hand-writing npcRelationships. No model calls, no
 * injected need profiles, no invented fields: worlds run exactly as
 * authored. Assertions observe only committed events and end-of-tick state.
 *
 * CLI:
 *   node worlds/tests/phase32-simulation-adapter.js --all [--strict] [--out-dir <path>]
 *   node worlds/tests/phase32-simulation-adapter.js --world <file> --hours <n> [--out <path>] [--strict]
 * Exit: diagnostic mode exits 1 only on TEST ERROR; --strict also exits 1
 * when any assertion FAILs.
 */
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { buildContext } = require('../../scratch/app_source');

const APP_ROOT = path.resolve(__dirname, '../..');
const WORLD_DIR = path.join(__dirname, 'phase32');
const REPORT_DIR = path.join(APP_ROOT, 'scratch');

const modules = {
    HordeNpcGoalActions: require('../npc-goal-actions'),
    HordeNpcNeeds: require('../npc-needs'),
    HordeNpcHealth: require('../npc-health'),
    HordeNpcPersonality: require('../npc-personality'),
    HordeWorldTime: require('../world-time'),
    HordeWorldLore: require('../../assets/worlds/world-lore')
};

const WORLD_SPECS = [
    { file: 'npc-activity-phase32-household.json', hours: 6 },
    { file: 'npc-activity-phase32-school.json', hours: 6 },
    { file: 'npc-activity-phase32-workshop.json', hours: 6 },
    { file: 'npc-activity-phase32-inn.json', hours: 6 },
    { file: 'npc-activity-phase32-village.json', hours: 6 },
    { file: 'npc-activity-phase32-longterm.json', hours: 168 }
];

const { createWorldDefinition } = require('./world-definition.js');
const definition = createWorldDefinition();
const verify = require('./verifyActivityState.js');

function buildSimulationContext32() {
    const context = { console: { log() {}, warn() {}, error() {} },
        state: { globalSettings: { apiProvider: 'openrouter' } },
        normalizeWorldGameRules: world => ({ modules: { livingWorld: true,
            schedules: world?.hudConfig?.enableSchedules === true } }),
        isPlainObject: value => value !== null && typeof value === 'object' && !Array.isArray(value),
        safeJsonClone: value => JSON.parse(JSON.stringify(value)), ...modules };
    return buildContext(vm, [
        'normalizeLivingWorldState', 'normalizeAuthoredWorld', 'runLivingWorldTick',
        'getWorldTimeData', 'sessionNpcs', 'isNpcActive', 'worldForSession',
        'worldLinkedMovementVerdict', 'worldExitLegacySealed', 'worldDebugActivity',
        'worldDebugModuleEnabled', 'buildNpcLocationIndex', 'queueEngineEvent',
        'addWorldNews', 'livingClamp', 'livingId', 'stableWorldRoll', 'getLocationRef',
        'factionStanding', 'factionRelationScore', 'nextFactionAim',
        'adjustFactionRelation', 'relationshipKey', 'witnessesAt',
        'isVisibleToSession', 'questTextKey', 'syncNPCSchedules',
        'advanceNpcJourney', 'startNpcJourney', 'isScheduleBlockForWorldDay',
        'isValidScheduleTime', 'applyWorldExitUnlocks', 'resolveWorldExitTarget',
        'worldExitDoorKeys', 'seedRelationshipsFromWorld'
    ], context);
}

function buildSession32(world, context) {
    const npcs = world.entities.filter(entity => entity.type === 'npc');
    return {
        id: 'phase32_simulation',
        turnCount: 0,
        playerLocation: world.startLocationId || world.locations[0].id,
        bonusTimeMinutes: 0,
        inventory: [],
        entityStates: Object.fromEntries(world.entities.map(entity => [entity.id, {
            location: entity.startLocation || entity.locationId,
            ...(entity.type === 'npc' ? {
                inventory: [], goal: entity.goal, goalAutonomy: 'high'
            } : {})
        }])),
        placeDiscoveries: Object.fromEntries(npcs.map(npc =>
            [npc.id, world.locations.map(place => place.id)])),
        locationStates: {}, unlockedExits: {},
        npcRelationships: context.seedRelationshipsFromWorld(world) || {},
        turnEvents: []
    };
}

// The block syncNPCSchedules would select for this NPC at the current clock,
// using only the production day filter. Used solely to classify observed
// currentActivitySource values; it never changes state.
function dueScheduleBlock(context, world, session, npc) {
    if (world.hudConfig?.enableSchedules !== true || !Array.isArray(npc.schedule)
        || npc.schedule.length === 0) return null;
    const time = context.getWorldTimeData(world, session);
    const currentTimeStr = `${String(time.hours24).padStart(2, '0')}:${String(time.mins).padStart(2, '0')}`;
    const usable = npc.schedule.filter(block => context.isValidScheduleTime?.(block?.time) !== false
        && block?.time && block?.locationId);
    if (!usable.length) return null;
    const today = usable.filter(block => context.isScheduleBlockForWorldDay(world, block, time.days));
    const sorted = [...today].sort((a, b) => String(a.time).localeCompare(String(b.time)));
    let active = null;
    for (const block of sorted) {
        if (block.time <= currentTimeStr) active = block; else break;
    }
    return active;
}

function evaluatePhase32Assertions(report) {
    const metrics = report.metrics;
    const out = [];
    const add = fn => out.push(fn());
    const byId = (npcId, goalId) => metrics.npcs[npcId]?.goalStates?.[goalId];
    const activitiesOf = npcId => Object.values(metrics.npcs[npcId]?.activityRegister || {});
    const situational = npcId => activitiesOf(npcId).filter(entry => entry.goalType === 'situational');
    const completedSituational = npcId => situational(npcId).filter(entry =>
        entry.status === 'completed' && entry.completionProof?.eventId);
    const scheduleSeen = (npcId, activity) => metrics.scheduleObservations.some(entry =>
        entry.npcId === npcId && entry.activity === activity);
    const result = (id, description, ok, evidence) =>
        ({ id, description, status: ok ? 'PASS' : 'FAIL', evidence: String(evidence).slice(0, 600) });

    switch (report.world) {
        case 'npc-activity-phase32-household.json':
            add(() => verify.assertSituationalCreated(metrics, 'p32-mara', 1));
            add(() => result('p32.household.mara-need-rule',
                'Mara hunger need_rule goal is created (separate from personality-derived goals)',
                Object.values(metrics.npcs['p32-mara'].goalStates || {}).some(goal =>
                    goal.goalOrigin === 'need_rule' && goal.goal === 'Cook food'),
                JSON.stringify(Object.values(metrics.npcs['p32-mara'].goalStates || {})
                    .map(g => [g.goal, g.goalOrigin, g.goalStatus]))));
            add(() => result('p32.household.mara-need-rule-completion',
                'Mara hunger need_rule goal completes with proof (consume path)',
                Object.values(metrics.npcs['p32-mara'].activityRegister || {}).some(activity =>
                    activity.goal === 'Cook food' && activity.goalType === 'situational'
                    && activity.status === 'completed' && !!activity.completionProof?.eventId),
                JSON.stringify(Object.values(metrics.npcs['p32-mara'].goalStates || {})
                    .filter(g => g.goalOrigin === 'need_rule')
                    .map(g => [g.goal, g.goalStatus, g.goalBlockedReason]))));
            add(() => result('p32.household.mara-fatigue',
                'Mara creates a fatigue situational activity',
                situational('p32-mara').some(entry => entry.trigger?.cause === 'fatigue'),
                JSON.stringify(situational('p32-mara').map(entry => entry.trigger))));
            add(() => verify.assertSituationalCreated(metrics, 'p32-theo', 1));
            add(() => result('p32.household.schedule-mara',
                'Mara schedule block (07:00 kitchen, Cook food) is observed',
                scheduleSeen('p32-mara', 'Cook food'),
                JSON.stringify(metrics.scheduleObservations.filter(e => e.npcId === 'p32-mara'))));
            add(() => result('p32.household.relationships-seeded',
                'Household relationship is seeded into the session',
                !!metrics.npcRelationships?.['p32-mara|p32-theo'],
                JSON.stringify(metrics.npcRelationships)));
            break;
        case 'npc-activity-phase32-school.json':
            add(() => result('p32.school.ada-deadline',
                'Ada classroom goal with deadlineTurn 12 is failed or completed with proof',
                ['failed', 'completed'].includes(byId('p32-ada', 'p32-ada-class')?.goalStatus)
                    && (byId('p32-ada', 'p32-ada-class')?.goalStatus !== 'completed'
                        || !!byId('p32-ada', 'p32-ada-class')?.goalCompletionProof?.eventId),
                JSON.stringify(byId('p32-ada', 'p32-ada-class') || null)));
            add(() => result('p32.school.ada-blocked-or-failed',
                'Ada classroom goal is observed blocked or failed (locked door / deadline)',
                ['blocked', 'failed'].includes(byId('p32-ada', 'p32-ada-class')?.goalStatus)
                    || metrics.npcs['p32-ada'].blockedActionSteps >= 1,
                `status=${byId('p32-ada', 'p32-ada-class')?.goalStatus}, blockedActionSteps=${metrics.npcs['p32-ada'].blockedActionSteps}`));
            add(() => verify.assertNpcVisited(metrics, 'p32-ada', 'yard'));
            add(() => verify.assertGoalCompleted(metrics, 'p32-ada', 'p32-ada-book'));
            add(() => result('p32.school.schedule',
                'A weekday schedule block is observed for a school NPC',
                metrics.scheduleObservations.some(entry => ['Lessons', 'Teaching', 'Break', 'Study'].includes(entry.activity)),
                JSON.stringify(metrics.scheduleObservations)));
            break;
        case 'npc-activity-phase32-workshop.json':
            add(() => verify.assertGoalCompleted(metrics, 'p32-wren', 'p32-wren-gather'));
            add(() => result('p32.workshop.wren-build',
                'Wren build-table subgoal completes with proof (skilled)',
                byId('p32-wren', 'p32-wren-build')?.goalStatus === 'completed'
                    && !!byId('p32-wren', 'p32-wren-build')?.goalCompletionProof?.eventId,
                JSON.stringify(byId('p32-wren', 'p32-wren-build') || null)));
            add(() => result('p32.workshop.pip-no-completion',
                'Pip (no carpentry skill) does not complete the carpentry build subgoal',
                byId('p32-pip', 'p32-pip-build')?.goalStatus !== 'completed',
                JSON.stringify(byId('p32-pip', 'p32-pip-build') || null)));
            add(() => result('p32.workshop.pip-no-confirmed-build-event',
                'Pip has no confirmed action for the build subgoal target (skill gate)',
                !metrics.actionLedger.some(entry => entry.actorId === 'p32-pip'
                    && entry.targetId === 'p32-workbench'),
                JSON.stringify(metrics.actionLedger.filter(e => e.actorId === 'p32-pip'))));
            break;
        case 'npc-activity-phase32-inn.json':
            add(() => verify.assertConfirmedActions(metrics, 'p32-cook', 1));
            add(() => verify.assertSituationalCreated(metrics, 'p32-cook', 1));
            add(() => result('p32.inn.schedule-distinct',
                'At least two distinct inn NPCs show a schedule observation',
                new Set(metrics.scheduleObservations.map(entry => entry.npcId)).size >= 2,
                JSON.stringify(metrics.scheduleObservations)));
            add(() => verify.assertGoalCompleted(metrics, 'p32-guest', 'p32-gwen-visit'));
            add(() => result('p32.inn.relationships-seeded',
                'All three inn relationships are seeded into the session',
                Object.keys(metrics.npcRelationships || {}).length >= 3,
                JSON.stringify(metrics.npcRelationships)));
            break;
        case 'npc-activity-phase32-village.json':
            add(() => verify.assertConfirmedActions(metrics, 'p32-farmer', 1));
            add(() => verify.assertConfirmedActions(metrics, 'p32-child', 1));
            add(() => verify.assertParallelTicks(report));
            add(() => result('p32.village.schedule-distinct',
                'At least two villagers show a schedule observation',
                new Set(metrics.scheduleObservations.map(entry => entry.npcId)).size >= 2,
                JSON.stringify(metrics.scheduleObservations)));
            add(() => verify.assertGoalCompleted(metrics, 'p32-child', 'p32-jory-apple'));
            break;
        case 'npc-activity-phase32-longterm.json':
            add(() => verify.assertSituationalCreated(metrics, 'p32-cyra', 1));
            add(() => result('p32.longterm.hunger-consumed',
                'Cyra hunger falls below 45 after rising (a confirmed consume reduced it)',
                (metrics.npcs['p32-cyra'].needHistory || []).some(entry =>
                    entry.turn > 12 && Number(entry.causes?.sustenance?.hunger) < 45),
                JSON.stringify((metrics.npcs['p32-cyra'].needHistory || []).map(e => e.causes?.sustenance?.hunger))));
            add(() => result('p32.longterm.hunger-recurrence',
                'Cyra completes at least two hunger-rule situational activities (goal "Cook food")',
                completedSituational('p32-cyra').filter(entry => entry.goal === 'Cook food').length >= 2,
                JSON.stringify(completedSituational('p32-cyra').map(e => [e.id, e.goal, e.recurrence]))));
            add(() => result('p32.longterm.new-instances',
                'Recurring completions use distinct activity instances (recurrence > 0 present)',
                completedSituational('p32-cyra').some(entry => entry.recurrence >= 1)
                    && new Set(completedSituational('p32-cyra').map(entry => entry.id)).size
                        === completedSituational('p32-cyra').length,
                JSON.stringify(completedSituational('p32-cyra').map(e => [e.id, e.recurrence, e.status]))));
            add(() => result('p32.longterm.history-preserved',
                'Completed activity history is preserved (at least two completed entries at end)',
                completedSituational('p32-cyra').length >= 2,
                `completedSituational=${completedSituational('p32-cyra').length}`));
            break;
    }
    return out;
}

function runWorld(spec, context) {
    const { file, hours } = spec;
    const ticks = hours * 12;
    const report = { world: file, hours, ticks, status: 'UNVERIFIED',
        import: {}, initialState: null, finalState: null, assertions: [],
        metrics: null, error: null };
    const assertion = (id, description, status, evidence) =>
        report.assertions.push({ id, description, status, evidence });
    try {
        let raw;
        try { raw = fs.readFileSync(path.join(WORLD_DIR, file), 'utf8'); }
        catch (error) { throw new Error(`Cannot read world file: ${error.message}`); }
        let parsed;
        try { parsed = JSON.parse(raw); }
        catch (error) { throw new Error(`World file is not valid JSON: ${error.message}`); }
        let world;
        try {
            world = definition.validateWorldData(parsed, file);
            report.import.validateWorldData = { ok: true };
        } catch (error) {
            report.import.validateWorldData = { ok: false, error: error.message };
            assertion('import.validate', 'validateWorldData accepts the world', 'FAIL', error.message);
            report.status = 'FAIL';
            return report;
        }
        assertion('import.validate', 'validateWorldData accepts the world', 'PASS', 'no error');
        try {
            context.normalizeAuthoredWorld(world);
            report.import.normalizeAuthoredWorld = { ok: true };
            assertion('import.normalizeAuthored', 'normalizeAuthoredWorld accepts the world', 'PASS', 'no error');
        } catch (error) {
            report.import.normalizeAuthoredWorld = { ok: false, error: error.message };
            assertion('import.normalizeAuthored', 'normalizeAuthoredWorld accepts the world', 'FAIL', error.message);
        }
        const session = buildSession32(world, context);
        try {
            context.normalizeLivingWorldState(world, session);
            report.import.normalizeLivingWorldState = { ok: true };
        } catch (error) {
            report.error = `normalizeLivingWorldState failed: ${error.message}`;
            report.status = 'TEST ERROR';
            return report;
        }
        const npcs = world.entities.filter(entity => entity.type === 'npc');
        const authoredItems = world.entities.filter(entity => entity.type === 'item')
            .map(item => ({ id: item.id, name: item.name,
                initialQuantity: Number(item.quantity ?? 1) }));
        const clockBefore = context.getWorldTimeData(world, session);
        const snapshot = label => ({
            label, turnCount: session.turnCount,
            clock: context.getWorldTimeData(world, session),
            npcs: Object.fromEntries(npcs.map(npc => {
                const state = session.entityStates[npc.id];
                return [npc.id, {
                    location: state.location,
                    needs: structuredClone(state.needs || {}),
                    needState: structuredClone(state.needState || {}),
                    inventory: structuredClone(state.inventory || []),
                    goal: state.goal, goalStatus: state.goalStatus,
                    currentActivity: state.currentActivity || '',
                    plannedActivity: state.plannedActivity || '',
                    scheduleDecision: structuredClone(state.scheduleDecision || null),
                    scheduleHistory: structuredClone(state.scheduleHistory || []),
                    goalStates: structuredClone(state.goalStates || {}),
                    activityRegister: structuredClone(state.activityRegister || {})
                }];
            })),
            unlockedExits: structuredClone(session.unlockedExits || {})
        });
        report.initialState = snapshot('initial');
        assertion('import.initialize', 'normalizeLivingWorldState initializes the session', 'PASS',
            `startMinutes=${clockBefore.startMinutes}, npcs=${npcs.map(npc => npc.id).join(',')}`);

        const previous = Object.fromEntries(npcs.map(npc => [npc.id, { events: 0, goals: {}, failedKey: '' }]));
        const metrics = Object.fromEntries(npcs.map(npc => [npc.id, {
            confirmedActions: 0, moves: 0, itemInteractions: 0, idleTicks: 0,
            createdSituationalGoals: [], completedSituationalGoals: [],
            completedLongTermGoals: [], completedSubgoals: [],
            suspendedGoals: 0, resumedGoals: 0, abandonedSituationalGoals: 0,
            blockedActionSteps: 0, blockedReasons: [],
            locationHistory: [], needHistory: [], inventoryHistory: []
        }]));
        const start = performance.now();
        const actionLedger = [], parallelTicks = [], activitySnapshots = [], scheduleObservations = [];
        const scheduleEvidence = { dueTicks: 0, followedTicks: 0, travellingTicks: 0,
            deviatedTicks: 0, deviationExamples: [] };
        const seenScheduleKeys = new Set();
        let maxDistinctActorsPerTick = 0;
        for (let turn = 1; turn <= ticks; turn++) {
            session.turnCount = turn;
            context.runLivingWorldTick(world, session);
            if (world.hudConfig?.enableSchedules) context.syncNPCSchedules(world, session);
            const tickClock = context.getWorldTimeData(world, session).currentTotalMinutes;
            const activeIds = [], blockedIds = [];
            const actorsThisTurn = new Set();
            for (const npc of npcs) {
                const state = session.entityStates[npc.id];
                const row = metrics[npc.id];
                for (const activity of Object.values(state.activityRegister || {})) {
                    if (activity.status === 'active') activeIds.push(activity.id);
                    if (activity.status === 'blocked') blockedIds.push(activity.id);
                }
                const due = dueScheduleBlock(context, world, session, npc);
                if (due && state.location === due.locationId) {
                    scheduleEvidence.dueTicks++;
                    if (state.currentActivitySource === 'schedule') scheduleEvidence.followedTicks++;
                    else if (state.currentActivitySource === 'journey') scheduleEvidence.travellingTicks++;
                    else {
                        scheduleEvidence.deviatedTicks++;
                        if (scheduleEvidence.deviationExamples.length < 5)
                            scheduleEvidence.deviationExamples.push({ npcId: npc.id, turn,
                                due: due.activity, source: state.currentActivitySource || null,
                                currentActivity: state.currentActivity || '' });
                    }
                }
                if (state.currentActivitySource === 'schedule') {
                    const key = `${npc.id}|${state.currentActivity}|${state.location}`;
                    if (!seenScheduleKeys.has(key)) {
                        seenScheduleKeys.add(key);
                        scheduleObservations.push({ npcId: npc.id, turn, minute: tickClock,
                            activity: state.currentActivity, location: state.location });
                    }
                }
                const old = previous[npc.id];
                const ownEvents = (session.turnEvents || []).filter(event =>
                    event.committed === true && event.actor_id === npc.id);
                const actions = Math.max(0, ownEvents.length - old.events);
                for (const event of ownEvents.slice(old.events)) {
                    actionLedger.push({ actorId: npc.id, turn, simulatedMinutes: tickClock,
                        eventId: event.id, type: event.type,
                        targetId: event.target_id || null,
                        participants: Array.isArray(event.participants) ? event.participants : [] });
                    if (event.type === 'movement' || event.type === 'actor_move') row.moves++;
                    if (String(event.type || '').startsWith('item_')
                        || event.type === 'interactable_transition') row.itemInteractions++;
                }
                if (actions > 0) actorsThisTurn.add(npc.id);
                row.confirmedActions += actions;
                old.events = ownEvents.length;
                for (const [id, goal] of Object.entries(state.goalStates || {})) {
                    if (goal.goalStatus !== old.goals[id]) {
                        if (old.goals[id] === undefined && goal.goalType === 'situational')
                            row.createdSituationalGoals.push({ id, goal: goal.goal, turn, origin: goal.goalOrigin || '' });
                        if (goal.goalStatus === 'suspended') row.suspendedGoals++;
                        if (old.goals[id] === 'suspended' && goal.goalStatus === 'active') row.resumedGoals++;
                        if (goal.goalStatus === 'completed' && goal.goalCompletionProof?.eventId) {
                            const entry = { id, goal: goal.goal, turn };
                            if (goal.goalParentId) row.completedSubgoals.push(entry);
                            if (goal.goalHorizon === 'long') row.completedLongTermGoals.push(entry);
                            if (goal.goalType === 'situational') row.completedSituationalGoals.push(entry);
                        }
                        if (goal.goalStatus === 'abandoned' && goal.goalType === 'situational')
                            row.abandonedSituationalGoals++;
                    }
                    old.goals[id] = goal.goalStatus;
                }
                const blockedKey = state.goalActionProgress?.status === 'blocked'
                    ? `${state.goalId}|${state.goalActionProgress.key}` : '';
                if (blockedKey && blockedKey !== old.failedKey) {
                    row.blockedActionSteps++;
                    row.blockedReasons.push(state.goalActionProgress.blockedReason || 'unknown');
                }
                old.failedKey = blockedKey;
                if (actions || turn === 1 || turn % 12 === 0) {
                    row.locationHistory.push({ turn, location: state.location });
                    row.inventoryHistory.push({ turn, inventory: structuredClone(state.inventory || []) });
                }
                if (turn % 12 === 0 || turn === 1) {
                    row.needHistory.push({ turn, needs: structuredClone(state.needs || {}),
                        causes: structuredClone(state.needState?.causes || {}) });
                }
                if (!actions) row.idleTicks++;
            }
            maxDistinctActorsPerTick = Math.max(maxDistinctActorsPerTick, actorsThisTurn.size);
            activitySnapshots.push({ turn, active: activeIds.length, blocked: blockedIds.length, activeIds, blockedIds });
            if (actorsThisTurn.size >= 2)
                parallelTicks.push({ turn, simulatedMinutes: tickClock, actors: [...actorsThisTurn] });
        }
        const runtimeMs = performance.now() - start;
        const clockAfter = context.getWorldTimeData(world, session);
        const activities = npcs.flatMap(npc =>
            Object.values(session.entityStates[npc.id].activityRegister || {}));
        const transitions = activities.flatMap(entry => entry.transitions.map(item =>
            ({ activityId: entry.id, npcId: entry.npcId, ...item })));
        const counts = status => activities.filter(entry => entry.status === status).length;
        const durations = activities.filter(entry => entry.endedAt != null && entry.startedAt != null)
            .map(entry => entry.endedAt - entry.startedAt);
        const switches = Object.fromEntries(npcs.map(npc => [npc.id,
            Number(session.entityStates[npc.id].activitySwitches) || 0]));
        const transitionReasons = transitions.reduce((all, entry) => {
            all[entry.reason] = (all[entry.reason] || 0) + 1; return all;
        }, {});
        const intraTickTransitions = Object.entries(transitions.reduce((all, entry) => {
            all[entry.turn] = (all[entry.turn] || 0) + 1; return all;
        }, {})).map(([turn, count]) => ({ turn: Number(turn), count }));
        report.finalState = snapshot('final');
        report.metrics = { runtimeMs, averageTickMs: runtimeMs / ticks,
            simulatedMinutesElapsed: clockAfter.currentTotalMinutes - clockBefore.currentTotalMinutes,
            clock: clockAfter, actionLedger, parallelTicks, maxDistinctActorsPerTick,
            scheduleObservations, scheduleEvidence, activitySnapshots,
            resourceStocks: authoredItems.map(item => ({ ...item,
                remainingQuantity: Number(session.entityStates?.[item.id]?.quantity
                    ?? item.initialQuantity),
                confirmedConsumes: (session.turnEvents || []).filter(event =>
                    event.committed === true && event.action === 'consume'
                    && (event.item === item.id
                        || String(event.item || '').startsWith(`${item.id}_`))).length })),
            npcRelationships: structuredClone(session.npcRelationships || {}),
            activities: { instances: activities.length,
                started: activities.filter(entry => entry.startedAt != null).length,
                active: counts('active'), completed: activities.filter(entry =>
                    entry.status === 'completed' && entry.completionProof?.eventId).length,
                interrupted: transitions.filter(entry => entry.to === 'suspended').length,
                resumed: transitions.filter(entry => entry.from === 'suspended' && entry.to === 'active').length,
                blocked: counts('blocked'), failed: counts('failed'),
                abandoned: counts('abandoned'),
                durationMinutes: { values: durations,
                    mean: durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : 0,
                    max: durations.length ? Math.max(...durations) : 0 },
                progress: activities.map(entry => ({ id: entry.id, value: entry.progress })),
                switches, transitionReasons, intraTickTransitions,
                register: structuredClone(activities) },
            npcs: Object.fromEntries(npcs.map(npc => {
                const row = metrics[npc.id];
                const state = session.entityStates[npc.id];
                return [npc.id, { ...row, location: state.location,
                    needs: structuredClone(state.needs || {}),
                    needState: structuredClone(state.needState || {}),
                    inventory: structuredClone(state.inventory || []),
                    goal: state.goal, goalStatus: state.goalStatus,
                    currentActivity: state.currentActivity || '',
                    plannedActivity: state.plannedActivity || '',
                    scheduleDecision: structuredClone(state.scheduleDecision || null),
                    scheduleHistory: structuredClone(state.scheduleHistory || []),
                    goalStates: structuredClone(state.goalStates || {}),
                    activityRegister: structuredClone(state.activityRegister || {}) }];
            })) };
        assertion('sim.runs', `Simulation ran ${ticks} ticks (${hours}h at 5-minute steps) without error`,
            'PASS', `${ticks} ticks, runtimeMs=${Math.round(runtimeMs)}`);
        assertion('sim.clock', 'World clock advanced through the simulation',
            clockAfter.currentTotalMinutes > clockBefore.currentTotalMinutes ? 'PASS' : 'FAIL',
            `startMinutes=${clockBefore.startMinutes} -> currentTotalMinutes=${clockAfter.currentTotalMinutes} `
            + `(${report.metrics.simulatedMinutesElapsed} minutes elapsed)`);
        for (const assertion of evaluatePhase32Assertions(report)) report.assertions.push(assertion);
        for (const npc of npcs)
            report.assertions.push(verify.assertStateChanged(report.initialState, report.finalState, npc.id));
        report.status = report.assertions.some(a => a.status === 'FAIL') ? 'FAIL' : 'PASS';
    } catch (error) {
        report.error = `${error.name}: ${error.message}`;
        report.status = 'TEST ERROR';
    }
    return report;
}

function writeReport(report, outPath, outDir) {
    const target = outPath || path.join(outDir || REPORT_DIR,
        `phase32-simulation-${report.world.replace(/\.json$/, '')}-${report.hours}h.json`);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, `${JSON.stringify(report, null, 2)}\n`);
    return target;
}

function main() {
    const args = process.argv.slice(2);
    const strict = args.includes('--strict');
    const outDirIndex = args.indexOf('--out-dir');
    const outDir = outDirIndex >= 0 && args[outDirIndex + 1] ? args[outDirIndex + 1] : null;
    let context;
    try { context = buildSimulationContext32(); }
    catch (error) {
        console.error(`TEST ERROR: could not build simulation context: ${error.message}`);
        process.exitCode = 1;
        return;
    }
    if (args.includes('--all')) {
        const reports = WORLD_SPECS.map(spec => runWorld(spec, context));
        for (const report of reports) {
            const target = writeReport(report, null, outDir);
            const counts = report.assertions.reduce((acc, a) => {
                acc[a.status] = (acc[a.status] || 0) + 1; return acc;
            }, {});
            console.log(`${report.world} (${report.hours}h): ${report.status} `
                + `[${Object.entries(counts).map(([k, v]) => `${k}=${v}`).join(', ')}] -> ${target}`);
        }
        const summary = { generated: 'phase32-simulation-adapter --all',
            results: reports.map(report => ({ world: report.world, hours: report.hours,
                status: report.status, assertions: report.assertions })) };
        fs.writeFileSync(path.join(outDir || REPORT_DIR, 'phase32-simulation-summary.json'),
            `${JSON.stringify(summary, null, 2)}\n`);
        if (reports.some(report => report.status === 'TEST ERROR')
            || (strict && reports.some(report => report.status !== 'PASS')))
            process.exitCode = 1;
        return;
    }
    const worldIndex = args.indexOf('--world');
    const hoursIndex = args.indexOf('--hours');
    const outIndex = args.indexOf('--out');
    if (worldIndex < 0 || !args[worldIndex + 1]) {
        console.error('Usage: node worlds/tests/phase32-simulation-adapter.js --all [--strict] [--out-dir <path>]'
            + ' | --world <file> [--hours <n>] [--out <path>] [--strict]');
        process.exitCode = 1;
        return;
    }
    const spec = { file: args[worldIndex + 1],
        hours: hoursIndex >= 0 ? Number(args[hoursIndex + 1]) : 1 };
    const report = runWorld(spec, context);
    const target = writeReport(report, outIndex >= 0 ? args[outIndex + 1] : null, outDir);
    console.log(`${report.world} (${report.hours}h): ${report.status} -> ${target}`);
    if (report.status === 'TEST ERROR' || (strict && report.status !== 'PASS')) process.exitCode = 1;
}

if (require.main === module) main();
module.exports = { WORLD_SPECS, runWorld, buildSimulationContext32, buildSession32, evaluatePhase32Assertions };
