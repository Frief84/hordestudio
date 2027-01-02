'use strict';
/*
 * Phase 3 deterministic simulation adapter for the seven Phase-3 test worlds.
 *
 * Uses only existing production infrastructure, mirroring
 * worlds/tests/npc-activity-fulltick-benchmark.js:
 *   - scratch/app_source.js buildContext to lift production functions
 *     (runLivingWorldTick, normalizeLivingWorldState, normalizeAuthoredWorld)
 *     into a vm context with the same stubs as the fulltick runner
 *     (normalizeWorldGameRules -> livingWorld on, schedules off).
 *   - The same session bootstrap as the fulltick runner (entityStates,
 *     placeDiscoveries for all locations).
 *   - No model calls, no external events, no injected need profiles and no
 *     artificial activity states: worlds run exactly as authored.
 *
 * Import check per world: JSON parse -> production validateWorldData
 * (worlds/app/editor/definition.js factory with production ports) ->
 * production normalizeAuthoredWorld (editor import step) ->
 * production normalizeLivingWorldState (session initialization).
 *
 * Assertions only observe committed events and end-of-tick state snapshots.
 * They never inject or repair state.
 *
 * CLI:
 *   node worlds/tests/phase3-simulation-adapter.js --all
 *   node worlds/tests/phase3-simulation-adapter.js --world <file> --hours <n> --out <path>
 * Exit code: diagnostic mode (default) exits 1 only on TEST ERROR;
 * --strict also exits 1 when any assertion FAILs.
 */
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { buildContext } = require('../../scratch/app_source');

const APP_ROOT = path.resolve(__dirname, '../..');
const WORLD_DIR = __dirname;
const REPORT_DIR = path.join(APP_ROOT, 'scratch');

const modules = {
    HordeNpcGoalActions: require('../npc-goal-actions'),
    HordeNpcNeeds: require('../npc-needs'),
    HordeNpcHealth: require('../npc-health'),
    HordeNpcPersonality: require('../npc-personality'),
    HordeWorldTime: require('../world-time'),
    HordeWorldLore: require('../../assets/worlds/world-lore')
};

// Phase-3 worlds and the simulation durations prescribed for this phase.
const WORLD_SPECS = [
    { file: 'npc-activity-multistep.json', hours: 6 },
    { file: 'npc-activity-time-dependent.json', hours: 24 },
    { file: 'npc-activity-interruption-world.json', hours: 6 },
    { file: 'npc-activity-blocked-world.json', hours: 72 },
    { file: 'npc-activity-alternative-world.json', hours: 6 },
    { file: 'npc-activity-multiple-npcs.json', hours: 24 },
    { file: 'npc-activity-recurring-needs.json', hours: 72 }
];

// Production validateWorldData via the shared definition factory
// (worlds/tests/world-definition.js), the same one validateWorld.js uses.
const { createWorldDefinition } = require('./world-definition.js');
const definition = createWorldDefinition();
// World-specific assertions live in the shared helper (verifyActivityState.js),
// so stored reports and independent re-evaluation use identical semantics.
const verify = require('./verifyActivityState.js');

function buildSimulationContext() {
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
        'applyWorldExitUnlocks', 'resolveWorldExitTarget', 'worldExitDoorKeys'
    ], context);
}

function buildSession(world) {
    const npcs = world.entities.filter(entity => entity.type === 'npc');
    return {
        id: 'phase3_simulation',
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
        locationStates: {}, unlockedExits: {}, npcRelationships: {}, turnEvents: []
    };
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
        // 1. Load + production schema validation.
        let raw;
        try {
            raw = fs.readFileSync(path.join(WORLD_DIR, file), 'utf8');
        } catch (error) {
            throw new Error(`Cannot read world file: ${error.message}`);
        }
        let parsed;
        try {
            parsed = JSON.parse(raw);
        } catch (error) {
            throw new Error(`World file is not valid JSON: ${error.message}`);
        }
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
        // 2. Production import step: normalizeAuthoredWorld.
        try {
            context.normalizeAuthoredWorld(world);
            report.import.normalizeAuthoredWorld = { ok: true };
            assertion('import.normalizeAuthored', 'normalizeAuthoredWorld accepts the world', 'PASS', 'no error');
        } catch (error) {
            report.import.normalizeAuthoredWorld = { ok: false, error: error.message };
            assertion('import.normalizeAuthored', 'normalizeAuthoredWorld accepts the world', 'FAIL', error.message);
        }
        // 3. Session initialization.
        const session = buildSession(world);
        try {
            context.normalizeLivingWorldState(world, session);
            report.import.normalizeLivingWorldState = { ok: true };
        } catch (error) {
            report.error = `normalizeLivingWorldState failed: ${error.message}`;
            report.status = 'TEST ERROR';
            return report;
        }
        const npcs = world.entities.filter(entity => entity.type === 'npc');
        const clockBefore = context.getWorldTimeData(world, session);
        const snapshot = (label) => ({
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
                    goalStates: structuredClone(state.goalStates || {}),
                    activityRegister: structuredClone(state.activityRegister || {})
                }];
            })),
            unlockedExits: structuredClone(session.unlockedExits || {})
        });
        report.initialState = snapshot('initial');
        assertion('import.initialize', 'normalizeLivingWorldState initializes the session', 'PASS',
            `startMinutes=${clockBefore.startMinutes}, npcs=${npcs.map(npc => npc.id).join(',')}`);

        // 4. Deterministic simulation via the production tick.
        const previous = Object.fromEntries(npcs.map(npc => [npc.id, {
            events: 0, goals: {}, failedKey: ''
        }]));
        const metrics = Object.fromEntries(npcs.map(npc => [npc.id, {
            confirmedActions: 0, moves: 0, itemInteractions: 0, idleTicks: 0,
            createdSituationalGoals: [], completedSituationalGoals: [],
            completedLongTermGoals: [], completedSubgoals: [],
            suspendedGoals: 0, resumedGoals: 0, abandonedSituationalGoals: 0,
            blockedActionSteps: 0, blockedReasons: [],
            locationHistory: [], needHistory: [], inventoryHistory: []
        }]));
        const start = performance.now();
        const actionLedger = [];
        const parallelTicks = [];
        const activitySnapshots = [];
        const scheduleLedger = [];
        let maxDistinctActorsPerTick = 0;
        for (let turn = 1; turn <= ticks; turn++) {
            session.turnCount = turn;
            context.runLivingWorldTick(world, session);
            if (world.hudConfig?.enableSchedules)
                context.syncNPCSchedules(world, session);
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
                if (state.currentActivitySource === 'schedule'
                    && !scheduleLedger.some(entry => entry.npcId === npc.id))
                    scheduleLedger.push({ npcId: npc.id, turn,
                        minute: tickClock, activity: state.currentActivity,
                        location: state.location });
                const old = previous[npc.id];
                const ownEvents = (session.turnEvents || []).filter(event =>
                    event.committed === true && event.actor_id === npc.id);
                const actions = Math.max(0, ownEvents.length - old.events);
                for (const event of ownEvents.slice(old.events)) {
                    actionLedger.push({ actorId: npc.id, turn, simulatedMinutes: tickClock,
                        eventId: event.id, type: event.type });
                    if (event.type === 'movement' || event.type === 'actor_move') row.moves++;
                    if (String(event.type || '').startsWith('item_')
                        || event.type === 'interactable_transition') row.itemInteractions++;
                }
                if (actions > 0) actorsThisTurn.add(npc.id);
                row.confirmedActions += actions;
                old.events = ownEvents.length;
                for (const [id, goal] of Object.entries(state.goalStates || {})) {
                    if (goal.goalStatus !== old.goals[id]) {
                        if (old.goals[id] === undefined && goal.goalType === 'situational') {
                            row.createdSituationalGoals.push({ id, goal: goal.goal, turn,
                                origin: goal.goalOrigin || '' });
                        }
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
                row.needHistory.push({ turn, needs: structuredClone(state.needs || {}),
                    causes: structuredClone(state.needState?.causes || {}) });
                if (!actions) row.idleTicks++;
            }
            maxDistinctActorsPerTick = Math.max(maxDistinctActorsPerTick, actorsThisTurn.size);
            activitySnapshots.push({ turn, active: activeIds.length,
                blocked: blockedIds.length, activeIds, blockedIds });
            if (actorsThisTurn.size >= 2) {
                parallelTicks.push({ turn, simulatedMinutes: tickClock,
                    actors: [...actorsThisTurn] });
            }
        }
        const runtimeMs = performance.now() - start;
        const clockAfter = context.getWorldTimeData(world, session);
        const activities = npcs.flatMap(npc =>
            Object.values(session.entityStates[npc.id].activityRegister || {}));
        const transitions = activities.flatMap(entry => entry.transitions.map(item =>
            ({ activityId: entry.id, npcId: entry.npcId, ...item })));
        const counts = status => activities.filter(entry => entry.status === status).length;
        const durations = activities.filter(entry => entry.endedAt != null
            && entry.startedAt != null).map(entry => entry.endedAt - entry.startedAt);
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
            scheduleLedger, activitySnapshots,
            activities: { instances: activities.length,
                started: activities.filter(entry => entry.startedAt != null).length,
                active: counts('active'), completed: activities.filter(entry =>
                    entry.status === 'completed' && entry.completionProof?.eventId).length,
                interrupted: transitions.filter(entry => entry.to === 'suspended').length,
                resumed: transitions.filter(entry => entry.from === 'suspended'
                    && entry.to === 'active').length,
                blocked: counts('blocked'), failed: counts('failed'),
                abandoned: counts('abandoned'),
                durationMinutes: { values: durations,
                    mean: durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : 0,
                    max: durations.length ? Math.max(...durations) : 0 },
                progress: activities.map(entry => ({ id: entry.id,
                    value: entry.progress })), switches, transitionReasons,
                intraTickTransitions, register: structuredClone(activities) },
            npcs: Object.fromEntries(npcs.map(npc => {
                const row = metrics[npc.id];
                const state = session.entityStates[npc.id];
                return [npc.id, { ...row, location: state.location,
                    needs: structuredClone(state.needs || {}),
                    needState: structuredClone(state.needState || {}),
                    inventory: structuredClone(state.inventory || []),
                    goal: state.goal, goalStatus: state.goalStatus,
                    goalStates: structuredClone(state.goalStates || {}),
                    activityRegister: structuredClone(state.activityRegister || {}) }];
            })) };
        assertion('sim.runs', `Simulation ran ${ticks} ticks (${hours}h at 5-minute steps) without error`,
            'PASS', `${ticks} ticks, runtimeMs=${Math.round(runtimeMs)}`);
        assertion('sim.clock', 'World clock advanced through the simulation',
            clockAfter.currentTotalMinutes > clockBefore.currentTotalMinutes ? 'PASS' : 'FAIL',
            `startMinutes=${clockBefore.startMinutes} -> currentTotalMinutes=${clockAfter.currentTotalMinutes} `
            + `(${report.metrics.simulatedMinutesElapsed} minutes elapsed)`);

        // 5. World-specific assertions from the shared helper (observed only),
        // plus state-change checks and harness-level UNVERIFIED items.
        for (const assertion of verify.evaluateWorldAssertions(report))
            report.assertions.push(assertion);
        for (const npc of npcs)
            report.assertions.push(verify.assertStateChanged(report.initialState, report.finalState, npc.id));
        if (file === 'npc-activity-time-dependent.json') {
            const timed = report.metrics.activities.register.find(entry =>
                entry.npcId === 'npc2' && entry.durationMinutes === 60);
            assertion('time-dependent.schedule', 'Schedule block (08:00 kitchen) drives the activity',
                report.metrics.scheduleLedger.some(entry => entry.npcId === 'npc2'
                    && entry.activity === 'Cook food' && entry.location === 'kitchen') ? 'PASS' : 'FAIL',
                JSON.stringify(report.metrics.scheduleLedger));
            assertion('time-dependent.duration', 'Cooking takes 60 minutes of simulated time',
                timed?.status === 'completed' && timed.elapsedActiveMinutes >= 60
                    && timed.endedAt - timed.startedAt >= 60 ? 'PASS' : 'FAIL',
                JSON.stringify(timed || null));
        }
        if (file === 'npc-activity-blocked-world.json') {
            assertion('blocked.exits', 'No exit is unlocked during the run',
                Object.keys(report.finalState.unlockedExits).length === 0 ? 'PASS' : 'FAIL',
                `unlockedExits=${JSON.stringify(report.finalState.unlockedExits)}`);
        }
        report.status = report.assertions.some(a => a.status === 'FAIL') ? 'FAIL' : 'PASS';
    } catch (error) {
        report.error = `${error.name}: ${error.message}`;
        report.status = 'TEST ERROR';
    }
    return report;
}

function writeReport(report, outPath, outDir) {
    const target = outPath || path.join(outDir || REPORT_DIR,
        `phase3-simulation-${report.world.replace(/\.json$/, '')}-${report.hours}h.json`);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, `${JSON.stringify(report, null, 2)}\n`);
    return target;
}

function main() {
    const args = process.argv.slice(2);
    // Diagnostic mode (default): exit 1 only on TEST ERROR. --strict: also
    // exit 1 when any assertion FAILs.
    const strict = args.includes('--strict');
    const outDirIndex = args.indexOf('--out-dir');
    const outDir = outDirIndex >= 0 && args[outDirIndex + 1] ? args[outDirIndex + 1] : null;
    let context;
    try {
        context = buildSimulationContext();
    } catch (error) {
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
        const summary = { generated: 'phase3-simulation-adapter --all',
            results: reports.map(report => ({ world: report.world, hours: report.hours,
                status: report.status, assertions: report.assertions })) };
        fs.writeFileSync(path.join(outDir || REPORT_DIR, 'phase3-simulation-summary.json'),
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
        console.error('Usage: node worlds/tests/phase3-simulation-adapter.js --all [--strict] [--out-dir <path>]'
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
module.exports = { WORLD_SPECS, runWorld, buildSimulationContext, buildSession };
