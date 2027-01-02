'use strict';
// Deterministic engine harness. It supplies time and a fixed fixture; all
// decisions and world mutations go through the production goal/action module.
const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const goals = require('../npc-goal-actions');
require('../npc-personality');
const SCENARIO_VERSION = 1;
const METRICS_VERSION = 1;
const fixture = path.join(__dirname, 'fixtures', 'npc-activity-world.json');
const allowedHours = new Set([1, 6, 24, 72]);
function run({ hours = 1, npcId = '', scenario = 'standard' } = {}) {
    if (!allowedHours.has(hours) || scenario !== 'standard') throw Error('Unsupported benchmark selection');
    let world = JSON.parse(fs.readFileSync(fixture, 'utf8'));
    const npcs = world.entities.filter(entity => entity.type === 'npc'
        && (!npcId || entity.id === npcId));
    if (!npcs.length) throw Error(`Unknown NPC: ${npcId}`);
    let session = { id: 'npc_benchmark_timeline_v1', turnCount: 0,
        playerLocation: 'study', inventory: [], unlockedExits: {},
        locationStates: {}, npcRelationships: {}, entityStates: {},
        worldClock: { absoluteMinutes: 0 }, turnEvents: [] };
    for (const entity of world.entities) {
        session.entityStates[entity.id] = { location: entity.startLocation || entity.locationId };
        if (entity.type === 'npc') Object.assign(session.entityStates[entity.id], {
            inventory: [], goal: entity.goal, goalStatus: 'active', goalAutonomy: 'high',
            needs: entity.id === 'ada' ? { hunger: 80 } : entity.id === 'ben'
                ? { thirst: 80 } : entity.id === 'daro' ? { fatigue: 70 } : {} });
    }
    const metrics = Object.fromEntries(npcs.map(npc => [npc.id, {
        started: 0, completedActivities: 0, blockedActivities: 0,
        completedGoals: 0, completedLongTermGoals: 0, completedSituationalGoals: 0,
        confirmedEvents: 0, moves: 0, itemInteractions: 0, idleTicks: 0,
        repeatedFailures: 0, locationHistory: [], decisions: [] }]));
    const start = performance.now();
    let maxTickMs = 0;
    const ticks = hours * 12;
    for (let tick = 1; tick <= ticks; tick++) {
        const tickStart = performance.now();
        session.turnCount = tick;
        session.worldClock.absoluteMinutes = tick * 5;
        for (const npc of npcs) {
            const state = session.entityStates[npc.id], row = metrics[npc.id];
            const before = state.goalId;
            const selected = goals.selectNpcGoal(npc, world, session, tick,
                { knowsPlace: () => true });
            if (selected && state.goalId !== before) row.started++;
            const step = goals.decideNpcGoalStep(npc, world, session,
                { knowsPlace: () => true });
            if (!step) { row.idleTicks++; continue; }
            const inspection = goals.inspectNpcGoalStep(npc, step, world, session, tick,
                { knowsPlace: () => true });
            if (!inspection.ok) { row.blockedActivities++; row.repeatedFailures++; continue; }
            const result = goals.executeNpcGoalStep(npc, step, world, session,
                { simulationMinute: tick * 5 });
            if (!result.ok) {
                goals.recordNpcGoalStep(npc, step, session, tick, inspection, result);
                state.goalStatus = 'blocked';
                goals.rememberNpcGoal(state);
                row.blockedActivities++;
                continue;
            }
            world = result.candidate.world;
            session = result.candidate.session;
            const committed = session.entityStates[npc.id];
            const proof = goals.goalCompletionProof(npc, step, world, session, result.event);
            goals.recordNpcGoalStep(npc, step, session, tick, inspection, result);
            committed.goalConfirmedEvents = [...(committed.goalConfirmedEvents || []), result.event.id];
            if (proof) {
                committed.goalCompletionProof = proof;
                committed.goalStatus = 'completed';
                committed.goalProgress = 100;
                row.completedGoals++;
                if (committed.goalHorizon === 'long') row.completedLongTermGoals++;
                if (committed.goalType === 'situational') row.completedSituationalGoals++;
            }
            goals.rememberNpcGoal(committed);
            session.turnEvents.push({ ...result.event, committed: true, turn: tick });
            row.completedActivities++;
            row.confirmedEvents++;
            if (step.effect.type === 'actor_move') row.moves++;
            if (step.effect.type.startsWith('item_')) row.itemInteractions++;
            row.decisions.push({ tick, goalId: committed.goalId, effect: step.effect.type,
                eventId: result.event.id, completed: !!proof });
            row.locationHistory.push(committed.location);
        }
        maxTickMs = Math.max(maxTickMs, performance.now() - tickStart);
    }
    const runtimeMs = performance.now() - start;
    return { scenarioVersion: SCENARIO_VERSION, metricsVersion: METRICS_VERSION,
        scenario, hours, tickMinutes: 5, ticks, runtimeMs, averageTickMs: runtimeMs / ticks,
        maxTickMs, modelRequests: 0, engineViolations: 0, npcs: metrics,
        finalState: { entityStates: session.entityStates,
            unlockedExits: session.unlockedExits, committedEvents: session.turnEvents } };
}
if (require.main === module) {
    const args = process.argv.slice(2);
    const value = flag => args[args.indexOf(flag) + 1];
    const report = run({ hours: args.includes('--hours') ? Number(value('--hours')) : 1,
        npcId: args.includes('--npc') ? value('--npc') : '' });
    const output = args.includes('--out') ? value('--out') : '';
    if (output) fs.writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
    const totals = Object.values(report.npcs).reduce((sum, npc) => ({
        actions: sum.actions + npc.completedActivities,
        goals: sum.goals + npc.completedGoals,
        idle: sum.idle + npc.idleTicks }), { actions: 0, goals: 0, idle: 0 });
    process.stdout.write(`${report.hours}h: ${totals.actions} confirmed actions, ${totals.goals} goals, ${totals.idle} idle NPC ticks, ${report.runtimeMs.toFixed(1)} ms\n`);
    if (args.includes('--baseline')) {
        const baseline = JSON.parse(fs.readFileSync(value('--baseline'), 'utf8'));
        if (baseline.scenarioVersion !== report.scenarioVersion
            || baseline.metricsVersion !== report.metricsVersion
            || baseline.hours !== report.hours) throw Error('Incompatible baseline');
        const sum = data => Object.values(data.npcs).reduce((total, row) => ({
            actions: total.actions + row.completedActivities,
            goals: total.goals + row.completedGoals,
            idle: total.idle + row.idleTicks,
            failures: total.failures + row.repeatedFailures }),
        { actions: 0, goals: 0, idle: 0, failures: 0 });
        const old = sum(baseline), next = sum(report);
        process.stdout.write(`vs baseline: actions ${next.actions - old.actions >= 0 ? '+' : ''}${next.actions - old.actions}, goals ${next.goals - old.goals >= 0 ? '+' : ''}${next.goals - old.goals}, idle ${next.idle - old.idle}, repeated failures ${next.failures - old.failures}\n`);
    }
}
module.exports = { run, SCENARIO_VERSION, METRICS_VERSION };
