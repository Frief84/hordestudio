'use strict';
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { buildContext } = require('../../scratch/app_source');
const modules = {
    HordeNpcGoalActions: require('../npc-goal-actions'),
    HordeNpcNeeds: require('../npc-needs'),
    HordeNpcHealth: require('../npc-health'),
    HordeNpcPersonality: require('../npc-personality'),
    HordeWorldTime: require('../world-time'),
    HordeWorldLore: require('../../assets/worlds/world-lore')
};
function run(hours = 1, scenario = 'standard') {
    if (![1, 6, 24, 72].includes(hours)) throw Error('Unsupported duration');
    if (!['standard', 'delayed-door'].includes(scenario)) throw Error('Unsupported scenario');
    const context = { console: { log() {}, warn() {}, error() {} },
        state: { globalSettings: { apiProvider: 'openrouter' } },
        normalizeWorldGameRules: () => ({ modules: { livingWorld: true, schedules: false } }),
        isPlainObject: value => value !== null && typeof value === 'object' && !Array.isArray(value),
        safeJsonClone: value => JSON.parse(JSON.stringify(value)), ...modules };
    buildContext(vm, [
        'normalizeLivingWorldState', 'runLivingWorldTick', 'getWorldTimeData',
        'sessionNpcs', 'isNpcActive', 'worldForSession', 'worldLinkedMovementVerdict',
        'worldExitLegacySealed', 'worldDebugActivity', 'worldDebugModuleEnabled',
        'buildNpcLocationIndex', 'queueEngineEvent', 'addWorldNews',
        'livingClamp', 'livingId', 'stableWorldRoll', 'getLocationRef',
        'factionStanding', 'factionRelationScore', 'nextFactionAim',
        'adjustFactionRelation', 'relationshipKey', 'witnessesAt',
        'isVisibleToSession', 'questTextKey'
    ], context);
    const world = JSON.parse(fs.readFileSync(path.join(__dirname,
        'fixtures', scenario === 'delayed-door'
            ? 'npc-activity-delayed-door-world.json'
            : 'npc-activity-multineed-world-v3.json'), 'utf8'));
    world.hudConfig.startTimeHours = 0;
    const npcs = world.entities.filter(entity => entity.type === 'npc');
    for (const npc of npcs) {
        const cause = npc.id === 'ada' ? 'hunger' : npc.id === 'ben'
            ? 'thirst' : npc.id === 'daro' ? 'fatigue' : '';
        if (!cause) continue;
        const need = cause === 'fatigue' ? 'rest' : 'sustenance';
        npc.needProfile = { enabled: true, needs: { [need]: { rate: 0,
            causes: { [cause]: { start: 80 },
                ...(need === 'sustenance'
                    ? { [cause === 'hunger' ? 'thirst' : 'hunger']: { enabled: false } }
                    : {}) } } } };
    }
    const session = { id: 'fulltick_activity_v1', turnCount: 0,
        playerLocation: 'study', bonusTimeMinutes: 0, inventory: [],
        entityStates: Object.fromEntries(world.entities.map(entity => [entity.id, {
            location: entity.startLocation || entity.locationId,
            ...(entity.type === 'npc' ? { inventory: [], goal: entity.goal,
                goalAutonomy: 'high',
                ...(entity.id === 'daro' ? { observations: [{ id: 'known_bed',
                    sourceLocationId: 'study', sourceType: 'witnessed',
                    evidenceMode: 'direct', text: 'Bed in Study' }] } : {}) } : {}) }])),
        placeDiscoveries: Object.fromEntries(npcs.map(npc =>
            [npc.id, world.locations.map(place => place.id)])),
        locationStates: {}, unlockedExits: {}, npcRelationships: {}, turnEvents: [] };
    context.normalizeLivingWorldState(world, session);
    const tickTimes = [];
    const trace = [];
    const externalEvents = [];
    const activityMetrics = Object.fromEntries(npcs.map(npc => [npc.id, {
        startedActivities: 0, completedActivities: 0, blockedActivities: 0,
        startedActionSteps: 0, confirmedActionSteps: 0, blockedActionSteps: 0,
        suspendedGoals: 0, resumedGoals: 0, completedSubgoals: 0,
        completedLongTermGoals: 0, completedSituationalGoals: 0,
        createdSituationalGoals: 0, abandonedSituationalGoals: 0,
        situationalTriggers: [], goalCompletionTurns: {},
        idleTicks: 0, activeWithoutActionTicks: 0, longestIdleStreak: 0,
        unsuccessfulActionRepeats: 0, moves: 0, itemInteractions: 0,
        planRevisions: 0, alternativeCandidates: 0,
        locationHistory: [], needHistory: [], healthHistory: [],
        motivationHistory: [], emotionHistory: [], inventoryHistory: [],
        decisionReasons: [], blockageReasons: [] }]));
    const previous = Object.fromEntries(npcs.map(npc => [npc.id, {
        events: 0, goals: {}, idleStreak: 0, failedKey: '',
        planRevision: 0 }]));
    const start = performance.now();
    for (let turn = 1; turn <= hours * 12; turn++) {
        session.turnCount = turn;
        if (scenario === 'delayed-door' && turn === 576) {
            for (const place of world.locations) for (const exit of place.exits || [])
                if (exit.doorId === 'closet_door') {
                    exit.lockState = 'open';
                    delete exit.requiredItem;
                }
            externalEvents.push({ turn, type: 'door_opened', doorId: 'closet_door' });
        }
        const tickStart = performance.now();
        context.runLivingWorldTick(world, session);
        tickTimes.push(performance.now() - tickStart);
        for (const npc of npcs) {
            const state = session.entityStates[npc.id], row = activityMetrics[npc.id];
            const old = previous[npc.id];
            const ownEvents = (session.turnEvents || []).filter(event =>
                event.committed === true && event.actor_id === npc.id);
            const events = ownEvents.length;
            const actions = Math.max(0, events - old.events);
            for (const event of ownEvents.slice(old.events)) {
                if (event.type === 'movement' || event.type === 'actor_move') row.moves++;
                if (String(event.type || '').startsWith('item_')
                    || event.type === 'interactable_transition') row.itemInteractions++;
            }
            row.startedActionSteps += actions;
            row.confirmedActionSteps += actions;
            old.events = events;
            for (const [id, goal] of Object.entries(state.goalStates || {})) {
                const before = old.goals[id];
                if (goal.goalStatus !== before) {
                    if (before === undefined && goal.goalType === 'situational') {
                        row.createdSituationalGoals++;
                        row.situationalTriggers.push({ goalId: id,
                            origin: goal.goalOrigin || '',
                            observationId: goal.sourceObservationId || '' });
                    }
                    if (goal.goalStatus === 'suspended') row.suspendedGoals++;
                    if (before === 'suspended' && goal.goalStatus === 'active') row.resumedGoals++;
                    if (goal.goalStatus === 'completed' && goal.goalCompletionProof?.eventId) {
                        row.goalCompletionTurns[id] = Math.max(0,
                            turn - (Number(goal.goalCreatedTurn) || turn));
                        if (goal.goalParentId) row.completedSubgoals++;
                        if (goal.goalHorizon === 'long') row.completedLongTermGoals++;
                        if (goal.goalType === 'situational') row.completedSituationalGoals++;
                    }
                    if (goal.goalStatus === 'abandoned' && goal.goalType === 'situational')
                        row.abandonedSituationalGoals++;
                }
                old.goals[id] = goal.goalStatus;
            }
            const blockedKey = state.goalActionProgress?.status === 'blocked'
                ? `${state.goalId}|${state.goalActionProgress.key}` : '';
            if (blockedKey && blockedKey !== old.failedKey) {
                row.startedActionSteps++;
                row.blockedActionSteps++;
                row.blockageReasons.push(state.goalActionProgress.blockedReason || 'unknown');
            } else if (blockedKey && blockedKey === old.failedKey) row.unsuccessfulActionRepeats++;
            old.failedKey = blockedKey;
            const planRevision = Number(state.goalPlanRevision) || 0;
            row.planRevisions += Math.max(0, planRevision - old.planRevision);
            old.planRevision = planRevision;
            old.idleStreak = actions ? 0 : old.idleStreak + 1;
            if (!actions) row.idleTicks++;
            if (!actions && state.goalStatus === 'active') row.activeWithoutActionTicks++;
            row.longestIdleStreak = Math.max(row.longestIdleStreak, old.idleStreak);
            if (actions || turn === 1 || turn % 12 === 0) {
                row.locationHistory.push({ turn, location: state.location });
                row.needHistory.push({ turn, needs: structuredClone(state.needs || {}) });
                row.healthHistory.push({ turn,
                    health: structuredClone(state.healthState || {}) });
                row.motivationHistory.push({ turn, motivations: structuredClone(
                    state.personalityState?.motivations || []) });
                row.emotionHistory.push({ turn, emotions: structuredClone(
                    state.personalityState?.emotions || {}) });
                row.inventoryHistory.push({ turn, inventory: structuredClone(
                    state.inventory || []) });
            }
            if (state.goalSelection?.turn === turn && turn <= 24) {
                row.alternativeCandidates += Math.max(0,
                    (state.goalSelection.candidates?.length || 0) - 1);
                row.decisionReasons.push({ turn, selectedGoalId: state.goalSelection.selectedGoalId,
                    candidates: state.goalSelection.candidates?.map(item => ({
                        goalId: item.goalId, score: item.score, factors: item.factors })) });
            }
        }
        if (turn <= 24) trace.push({ turn, actors: Object.fromEntries(npcs.map(npc => {
            const state = session.entityStates[npc.id];
            return [npc.id, { goal: state.goal, status: state.goalStatus,
                location: state.location, blocked: state.goalBlockedReason || '',
                need: state.needState?.causes?.sustenance?.hunger
                    ?? state.needState?.causes?.sustenance?.thirst
                    ?? state.needState?.causes?.rest?.fatigue }];
        })) });
    }
    const runtimeMs = performance.now() - start;
    const committed = (session.turnEvents || []).filter(event => event.committed === true);
    const perNpc = Object.fromEntries(npcs.map(npc => {
        const state = session.entityStates[npc.id];
        const events = committed.filter(event => event.actor_id === npc.id);
        const goals = Object.values(state.goalStates || {});
        const activities = Object.values(state.activityRegister || {});
        return [npc.id, { ...activityMetrics[npc.id],
            startedActivities: activities.filter(item => item.startedAt != null).length,
            completedActivities: activities.filter(item => item.status === 'completed'
                && item.completionProof?.eventId).length,
            blockedActivities: activities.filter(item => item.status === 'blocked').length,
            activityRegister: state.activityRegister || {},
            confirmedActions: events.length,
            completedGoals: goals.filter(goal => goal.goalStatus === 'completed'
                && goal.goalCompletionProof?.eventId).length,
            situationalGoals: goals.filter(goal => goal.goalType === 'situational').length,
            completedSituationalGoals: goals.filter(goal => goal.goalType === 'situational'
                && goal.goalStatus === 'completed' && goal.goalCompletionProof?.eventId).length,
            goalStates: state.goalStates || {}, location: state.location,
            needs: state.needs || {}, inventory: state.inventory || [],
            eventIds: events.map(event => event.id) }];
    }));
    const eventIds = new Set(committed.map(event => event.id));
    const duplicateEvents = committed.length - eventIds.size;
    const unprovenGoals = Object.values(perNpc).flatMap(npc =>
        Object.values(npc.goalStates)).filter(goal => goal.goalStatus === 'completed'
            && !eventIds.has(goal.goalCompletionProof?.eventId)).length;
    const owners = new Map();
    for (const [npcId, npc] of Object.entries(perNpc)) for (const item of npc.inventory) {
        const id = typeof item === 'string' ? item : item?.id;
        if (id) owners.set(id, new Set([...(owners.get(id) || []), npcId]));
    }
    const duplicateOwnership = [...owners.values()].filter(set => set.size > 1).length;
    return { scenarioVersion: scenario === 'standard' ? 2 : 3, metricsVersion: 5,
        scenario: scenario === 'standard' ? 'fulltick_four_npcs_doors'
            : 'fulltick_delayed_external_door', hours, ticks: hours * 12,
        simulatedMinutes: hours * 60, runtimeMs,
        averageTickMs: runtimeMs / (hours * 12),
        maxTickMs: Math.max(...tickTimes), modelRequests: 0,
        confirmedEventCount: committed.length,
        engineViolations: duplicateEvents + unprovenGoals + duplicateOwnership,
        invariantChecks: { duplicateEvents, unprovenGoals, duplicateOwnership },
        unauthorizedStateChanges: null, persistenceErrors: null,
        detectedActionLoops: Object.values(perNpc).reduce((sum, npc) =>
            sum + npc.unsuccessfulActionRepeats, 0), npcs: perNpc,
        trace, externalEvents,
        finalState: { entityStates: session.entityStates,
            unlockedExits: session.unlockedExits, turnEvents: committed } };
}
if (require.main === module) {
    const args = process.argv.slice(2);
    const hours = args.includes('--hours') ? Number(args[args.indexOf('--hours') + 1]) : 1;
    const scenario = args.includes('--scenario')
        ? args[args.indexOf('--scenario') + 1] : 'standard';
    const report = run(hours, scenario);
    if (args.includes('--out')) fs.writeFileSync(args[args.indexOf('--out') + 1],
        `${JSON.stringify(report, null, 2)}\n`);
    console.log(`${hours}h full tick: ${report.confirmedEventCount} confirmed events; `
        + Object.entries(report.npcs).map(([id, npc]) => `${id} ${npc.completedGoals} goals`)
            .join(', '));
}
module.exports = { run };
