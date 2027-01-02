'use strict';
/*
 * Phase 3.2 deterministic regression tests for production engine functions.
 *
 * Uses only the phase32-simulation-adapter (production validateWorldData,
 * normalizeAuthoredWorld, normalizeLivingWorldState, runLivingWorldTick,
 * syncNPCSchedules). No model calls.
 *
 * Run: node --test --test-isolation=none worlds/tests/phase32/phase32.test.js
 * Longterm 168h is intentionally not in this suite; it is covered by
 * worlds/tests/phase32-benchmark.js (about one minute).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createWorldDefinition } = require('../world-definition.js');
const { runWorld, buildSimulationContext32, buildSession32 } = require('../phase32-simulation-adapter.js');

const context = buildSimulationContext32();
const definition = createWorldDefinition();
const byFile = file => JSON.parse(fs.readFileSync(path.join(__dirname, file), 'utf8'));

test('all six Phase 3.2 worlds pass the production validator (Node factory)', () => {
    for (const file of fs.readdirSync(__dirname).filter(name => name.endsWith('.json'))) {
        assert.doesNotThrow(() => definition.validateWorldData(byFile(file), file), file);
    }
});

test('all six Phase 3.2 worlds import and initialize through production steps', () => {
    for (const file of fs.readdirSync(__dirname).filter(name => name.endsWith('.json'))) {
        const world = byFile(file);
        assert.doesNotThrow(() => context.normalizeAuthoredWorld(world), file);
        const npcs = world.entities.filter(entity => entity.type === 'npc');
        const session = {
            id: 'phase32_test', turnCount: 0,
            playerLocation: world.startLocationId || world.locations[0].id,
            bonusTimeMinutes: 0, inventory: [],
            entityStates: Object.fromEntries(world.entities.map(entity => [entity.id, {
                location: entity.startLocation || entity.locationId,
                ...(entity.type === 'npc' ? { inventory: [], goal: entity.goal, goalAutonomy: 'high' } : {})
            }])),
            placeDiscoveries: Object.fromEntries(npcs.map(npc =>
                [npc.id, world.locations.map(place => place.id)])),
            locationStates: {}, unlockedExits: {}, npcRelationships: {}, turnEvents: []
        };
        assert.doesNotThrow(() => context.normalizeLivingWorldState(world, session), file);
    }
});

test('household: need rules complete and schedule blocks are observed', () => {
    const report = runWorld({ file: 'npc-activity-phase32-household.json', hours: 6 }, context);
    assert.equal(report.status, 'PASS');
    assert(report.assertions.some(a => a.id === 'p32.household.mara-need-rule' && a.status === 'PASS'));
    assert(report.assertions.some(a => a.id === 'p32.household.schedule-mara' && a.status === 'PASS'));
    assert(report.assertions.some(a => a.id === 'p32.household.relationships-seeded' && a.status === 'PASS'));
    assert.equal(report.metrics.activities.instances > 0, true);
});

test('household: split food is consumed with a committed proof and no hoarding', () => {
    const report = runWorld({ file: 'npc-activity-phase32-household.json', hours: 6 }, context);
    const mara = report.metrics.npcs['p32-mara'];
    const hunger = Object.values(mara.activityRegister || {}).filter(activity =>
        activity.goal === 'Cook food' && activity.goalType === 'situational'
        && activity.status === 'completed');
    assert(hunger.length >= 1);
    assert(hunger.every(activity => activity.completionProof?.eventId));
    assert.equal(mara.inventory.length, 0);
    assert(!Object.values(mara.goalStates || {}).some(goal =>
        goal.goalActionProgress?.blockedDetail === 'item_not_held_or_present'));
});

test('free time: a known interest becomes a low-priority goal with movement proof', () => {
    const world = byFile('npc-activity-phase32-household.json');
    world.hudConfig.enableSchedules = false;
    world.npcActivityRules = [];
    const mara = world.entities.find(entity => entity.id === 'p32-mara');
    Object.assign(mara, { goal: '', longTermGoals: [], shortTermGoals: [],
        goalPool: [], schedule: [], semanticOverrides: { interests: ['Kitchen'] } });
    const session = buildSession32(world, context);
    context.normalizeLivingWorldState(world, session);
    for (let turn = 1; turn <= 24; turn++) {
        session.turnCount = turn;
        context.runLivingWorldTick(world, session);
    }
    const state = session.entityStates[mara.id];
    const visit = Object.values(state.activityRegister || {}).find(activity =>
        activity.goal === 'Visit Kitchen' && activity.status === 'completed');
    assert.equal(state.location, 'kitchen');
    assert(visit?.completionProof?.eventId);
    assert.equal(visit.goalType, 'personal');
});

test('no eligible goal: waiting is a recorded decision without a fabricated action', () => {
    const world = byFile('npc-activity-phase32-household.json');
    world.hudConfig.enableSchedules = false;
    world.npcActivityRules = [];
    world.settings.npcPersonality = false;
    for (const npc of world.entities.filter(entity => entity.type === 'npc'))
        Object.assign(npc, { goal: '', longTermGoals: [], shortTermGoals: [],
            goalPool: [], schedule: [] });
    const session = buildSession32(world, context);
    context.normalizeLivingWorldState(world, session);
    session.turnCount = 1;
    context.runLivingWorldTick(world, session);
    const state = session.entityStates['p32-mara'];
    assert.match(state.goalSelection.waitReason, /no eligible goal/);
    assert.equal(state.goalSelection.selectedGoalId, '');
    assert.equal((session.turnEvents || []).filter(event => event.actor_id === 'p32-mara'
        && event.committed === true).length, 0);
});

test('school: locked classroom, deadline failure and alternative route work', () => {
    const report = runWorld({ file: 'npc-activity-phase32-school.json', hours: 6 }, context);
    assert.equal(report.status, 'PASS');
    const adaClass = report.metrics.npcs['p32-ada'].goalStates['p32-ada-class'];
    assert.equal(adaClass.goalStatus, 'failed'); // deadlineTurn 12 expires before access
    assert(report.metrics.npcs['p32-ada'].locationHistory.some(entry => entry.location === 'yard'));
});

test('workshop: skilled NPC builds, unskilled NPC is gated by requiredSkills on the subgoal', () => {
    const report = runWorld({ file: 'npc-activity-phase32-workshop.json', hours: 6 }, context);
    assert.equal(report.status, 'PASS');
    const wrenBuild = report.metrics.npcs['p32-wren'].goalStates['p32-wren-build'];
    const pipBuild = report.metrics.npcs['p32-pip'].goalStates['p32-pip-build'];
    assert.equal(wrenBuild.goalStatus, 'completed');
    assert.notEqual(pipBuild.goalStatus, 'completed');
    assert(!report.metrics.actionLedger.some(entry => entry.actorId === 'p32-pip'
        && entry.targetId === 'p32-workbench'));
});

test('inn: distinct schedules, hunger situational goals and guest arrival', () => {
    const report = runWorld({ file: 'npc-activity-phase32-inn.json', hours: 6 }, context);
    assert.equal(report.status, 'PASS');
    assert(new Set(report.metrics.scheduleObservations.map(entry => entry.npcId)).size >= 2);
    assert.equal(report.metrics.npcs['p32-guest'].goalStates['p32-gwen-visit'].goalStatus, 'completed');
    assert.equal(Object.keys(report.metrics.npcRelationships).length >= 3, true);
});

test('village: parallel ticks, schedules and apple pickup', () => {
    const report = runWorld({ file: 'npc-activity-phase32-village.json', hours: 6 }, context);
    assert.equal(report.status, 'PASS');
    assert(report.metrics.parallelTicks.length > 0);
    assert.equal(report.metrics.npcs['p32-child'].goalStates['p32-jory-apple'].goalStatus, 'completed');
});

test('longterm 24h: schedule defers to goal and hunger recurs', () => {
    const report = runWorld({ file: 'npc-activity-phase32-longterm.json', hours: 24 }, context);
    assert.equal(report.status, 'PASS');
    assert(report.assertions.some(a => a.id === 'p32.longterm.hunger-consumed' && a.status === 'PASS'));
    assert(report.metrics.scheduleEvidence.deviatedTicks > 0);
    const hunger = Object.values(report.metrics.npcs['p32-cyra'].activityRegister || {})
        .filter(activity => activity.goal === 'Cook food' && activity.status === 'completed');
    assert(hunger.length >= 2);
    assert(new Set(hunger.map(activity => activity.id)).size === hunger.length);
    const food = report.metrics.resourceStocks.find(item => item.id === 'food');
    assert(food.confirmedConsumes >= 2);
    assert(food.remainingQuantity < food.initialQuantity);
});

test('benchmark helpers derive metrics only from recorded state', () => {
    const { deriveMetrics, thresholdRises } = require('../phase32-benchmark.js');
    assert.equal(thresholdRises([20, 65, 20, 70], 60), 2);
    assert.equal(thresholdRises([20, 65, 70], 60), 1);
    const report = runWorld({ file: 'npc-activity-phase32-school.json', hours: 1 }, context);
    const derived = deriveMetrics(report);
    assert.equal(derived.skills, null);
    assert.equal(derived.activities.instances, report.metrics.activities.instances);
});
