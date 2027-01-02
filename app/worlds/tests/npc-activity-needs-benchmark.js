'use strict';
const fs = require('node:fs');
const path = require('node:path');
const goals = require('../npc-goal-actions');
const needs = require('../npc-needs');
require('../world-time');
function run(hours = 1, withLongTerm = false, scenario = 'v1', npcId = 'ada', externalEvent = '') {
    if (![1, 6, 24, 72].includes(hours)) throw Error('Unsupported duration');
    if (!['v1', 'v2'].includes(scenario) || !['ada', 'ben', 'daro'].includes(npcId)
        || scenario === 'v1' && npcId !== 'ada') throw Error('Unsupported scenario');
    let world = JSON.parse(fs.readFileSync(path.join(__dirname,
        'fixtures', scenario === 'v1' ? 'npc-activity-needs-world.json'
            : 'npc-activity-multineed-world.json'), 'utf8'));
    let npc = world.entities.find(item => item.id === npcId);
    const need = npcId === 'daro' ? 'rest' : 'sustenance';
    const cause = npcId === 'daro' ? 'fatigue' : npcId === 'ben' ? 'thirst' : 'hunger';
    const otherCause = npcId === 'ben' ? 'hunger' : 'thirst';
    npc = { ...npc, goal: withLongTerm ? 'Go to Study' : '', longTermGoals: [],
        needProfile: { enabled: true,
        needs: { [need]: { rate: 0, causes: { [cause]: { start: 80 },
            ...(need === 'sustenance' ? { [otherCause]: { enabled: false } } : {}) } } } } };
    world.entities = world.entities.map(item => item.id === npc.id ? npc : item);
    let session = { id: `needs_benchmark_${scenario}`, turnCount: 0, playerLocation: 'hall',
        inventory: [], unlockedExits: {}, locationStates: {}, npcRelationships: {},
        worldClock: { absoluteMinutes: 0 }, turnEvents: [], entityStates: {
            [npcId]: { location: npc.startLocation, inventory: [], needs: { [need]: 80 },
                goal: npc.goal, goalAutonomy: 'high',
                observations: npcId === 'daro' ? [{ entityId: 'bed', locationId: 'study',
                    sourceType: 'witnessed' }] : [] },
            apple: { location: 'hall' }, water: { location: 'kitchen' },
            bed: { location: 'study' } } };
    needs.ensure(world, session, npc, 0);
    if (externalEvent === 'need_appears') {
        session.entityStates[npcId].needState.causes[need][cause] = 20;
        session.entityStates[npcId].needs[need] = 20;
        session.entityStates[npcId].observations.push({ id: 'known_apple',
            entityId: 'apple', sourceLocationId: 'hall',
            sourceType: 'witnessed', evidenceMode: 'direct', text: 'Apple in Hall' });
        goals.selectNpcGoal(npc, world, session, 0, { knowsPlace: () => true });
        session.entityStates[npcId].goalStatus = 'active';
        goals.rememberNpcGoal(session.entityStates[npcId]);
    }
    const metrics = { createdGoals: 0, completedGoals: 0, confirmedActions: 0,
        duplicateGoals: 0, idleTicks: 0, goalTransitions: [],
        needBefore: session.entityStates[npcId].needState.causes[need][cause],
        needAfter: null, events: [] };
    for (let tick = 1; tick <= hours * 12; tick++) {
        session.turnCount = tick;
        session.worldClock.absoluteMinutes = tick * 5;
        if (externalEvent === 'need_appears' && tick === 2) {
            session.entityStates[npcId].needState.causes[need][cause] = 80;
            session.entityStates[npcId].needs[need] = 80;
        }
        if (['need_resolved', 'need_returns'].includes(externalEvent) && tick === 2) {
            session.entityStates[npcId].needState.causes[need][cause] = 20;
            session.entityStates[npcId].needs[need] = 20;
        }
        if (externalEvent === 'need_returns' && tick === 3) {
            session.entityStates[npcId].needState.causes[need][cause] = 80;
            session.entityStates[npcId].needs[need] = 80;
        }
        const before = session.entityStates[npcId].goalPool?.length || 0;
        goals.selectNpcGoal(npc, world, session, tick, { knowsPlace: () => true });
        const state = session.entityStates[npcId];
        if (metrics.goalTransitions.at(-1)?.goalId !== state.goalId)
            metrics.goalTransitions.push({ tick, goalId: state.goalId,
                goalType: state.goalType, status: state.goalStatus,
                previousLongTermStatus: Object.values(state.goalStates || {})
                    .find(item => item.goal === npc.goal)?.goalStatus || '' });
        const length = state.goalPool?.length || 0;
        metrics.createdGoals += Math.max(0, length - before);
        metrics.duplicateGoals = Math.max(metrics.duplicateGoals, length - 1);
        const step = goals.decideNpcGoalStep(npc, world, session,
            { knowsPlace: () => true });
        if (!step) { metrics.idleTicks++; continue; }
        const inspection = goals.inspectNpcGoalStep(npc, step, world, session, tick,
            { knowsPlace: () => true });
        if (!inspection.ok) { metrics.idleTicks++; continue; }
        const result = goals.executeNpcGoalStep(npc, step, world, session,
            { simulationMinute: tick * 5 });
        if (!result.ok) { metrics.idleTicks++; continue; }
        world = result.candidate.world;
        session = result.candidate.session;
        if (['item_consume', 'interactable_transition'].includes(step.effect.type))
            needs.applyConfirmed(world, session, npc,
            world.entities.find(item => item.id === (step.effect.payload.item_id
                || step.effect.payload.target_id))
                ?.properties?.needEffects || [],
            { committed: true, id: result.event.id, source: step.effect.type });
        const committed = session.entityStates[npcId];
        const proof = goals.goalCompletionProof(npc, step, world, session, result.event);
        goals.recordNpcGoalStep(npc, step, session, tick, inspection, result);
        if (proof) {
            committed.goalStatus = 'completed';
            committed.goalCompletionProof = proof;
            committed.goalProgress = 100;
            metrics.completedGoals++;
        }
        goals.rememberNpcGoal(committed);
        session.turnEvents.push({ ...result.event, committed: true });
        metrics.confirmedActions++;
        metrics.events.push({ id: result.event.id, type: step.effect.type,
            goalId: committed.goalId, completed: !!proof });
    }
    metrics.needAfter = session.entityStates[npcId].needState.causes[need][cause];
    return { scenario: `needs_${scenario}`, npcId, hours, ticks: hours * 12,
        modelRequests: 0, metrics, finalState: session.entityStates[npcId] };
}
if (require.main === module) {
    const args = process.argv.slice(2);
    const hours = args.includes('--hours') ? Number(args[args.indexOf('--hours') + 1]) : 1;
    const scenario = args.includes('--scenario') ? args[args.indexOf('--scenario') + 1] : 'v1';
    const npcId = args.includes('--npc') ? args[args.indexOf('--npc') + 1] : 'ada';
    const report = run(hours, args.includes('--long-term'), scenario, npcId,
        args.includes('--external') ? args[args.indexOf('--external') + 1] : '');
    if (args.includes('--out')) fs.writeFileSync(args[args.indexOf('--out') + 1],
        `${JSON.stringify(report, null, 2)}\n`);
    console.log(JSON.stringify(report.metrics));
}
module.exports = { run };
