'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { run } = require('../worlds/tests/npc-activity-needs-benchmark');
const baseline = JSON.parse(fs.readFileSync(path.join(__dirname,
    '../worlds/tests/npc-activity-needs-baseline-v1.json'), 'utf8'));
assert.equal(baseline.metrics.confirmedActions, 0);
const report = run(1);
assert.equal(report.modelRequests, 0);
assert.equal(report.metrics.createdGoals, 1);
assert.equal(report.metrics.duplicateGoals, 0);
assert.equal(report.metrics.confirmedActions, 2);
assert.equal(report.metrics.completedGoals, 1);
assert.ok(report.metrics.needAfter <= 45);
assert.deepEqual(report.metrics.events.map(event => event.type),
    ['item_transfer', 'item_consume']);
assert.ok(report.finalState.goalCompletionProof?.eventId
    === report.metrics.events.at(-1).id);
for (const hours of [6, 24, 72]) {
    const long = run(hours);
    assert.equal(long.metrics.createdGoals, 1);
    assert.equal(long.metrics.duplicateGoals, 0);
    assert.equal(long.metrics.completedGoals, 1);
}
const competing = run(1, true);
assert.deepEqual(competing.metrics.events.map(event => event.type),
    ['item_transfer', 'item_consume', 'actor_move', 'actor_move']);
assert.equal(competing.finalState.location, 'study');
assert.equal(competing.finalState.goalStates[competing.metrics.events[0].goalId].goalStatus,
    'completed');
const interrupted = run(1, true, 'v1', 'ada', 'need_appears');
assert.deepEqual(interrupted.metrics.goalTransitions.map(item => item.goalType),
    ['personal', 'situational', 'personal']);
assert.equal(interrupted.metrics.goalTransitions[1].previousLongTermStatus, 'suspended');
assert.equal(interrupted.metrics.goalTransitions[2].previousLongTermStatus, 'suspended');
assert.deepEqual(interrupted.metrics.events.map(event => event.type),
    ['actor_move', 'actor_move', 'item_transfer', 'item_consume',
        'actor_move', 'actor_move']);
assert.equal(interrupted.finalState.goalStates[interrupted.metrics.events[0].goalId]
    .goalStatus, 'completed');
assert.equal(interrupted.finalState.goalStates[interrupted.metrics.events[2].goalId]
    .goalStatus, 'completed');
for (const [npcId, effects] of Object.entries({
    ada: ['item_transfer', 'item_consume'],
    ben: ['item_transfer', 'item_consume'],
    daro: ['actor_move', 'interactable_transition'] })) {
    const report = run(1, false, 'v2', npcId);
    assert.equal(report.metrics.createdGoals, 1);
    assert.equal(report.metrics.duplicateGoals, 0);
    assert.equal(report.metrics.completedGoals, 1);
    assert.ok(report.metrics.needAfter <= 45);
    assert.deepEqual(report.metrics.events.map(event => event.type), effects);
}
const resolvedExternally = run(1, false, 'v1', 'ada', 'need_resolved');
assert.equal(resolvedExternally.metrics.completedGoals, 0);
assert.equal(resolvedExternally.metrics.confirmedActions, 1);
assert.equal(resolvedExternally.finalState.goalStatus, 'abandoned');
const returned = run(1, false, 'v1', 'ada', 'need_returns');
assert.equal(returned.metrics.createdGoals, 1);
assert.equal(returned.metrics.duplicateGoals, 0);
assert.equal(returned.metrics.completedGoals, 1);
assert.deepEqual(returned.metrics.events.map(event => event.type),
    ['item_transfer', 'item_consume']);
console.log('PASS NPC activity needs v1');
