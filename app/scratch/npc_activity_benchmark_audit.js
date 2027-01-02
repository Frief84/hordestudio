'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { run } = require('../worlds/tests/npc-activity-benchmark');
const baseline = JSON.parse(fs.readFileSync(path.join(__dirname,
    '../worlds/tests/npc-activity-baseline-v1.json'), 'utf8'));
const short = run({ hours: 1 });
assert.equal(short.scenarioVersion, baseline.scenarioVersion);
assert.equal(short.metricsVersion, baseline.metricsVersion);
assert.ok(Object.values(short.npcs).reduce((sum, npc) => sum + npc.completedActivities, 0)
    > Object.values(baseline.npcs).reduce((sum, npc) => sum + npc.completedActivities, 0));
assert.equal(short.finalState.entityStates.ada.location, 'study');
assert.equal(short.finalState.entityStates.cyra.location, 'study');
assert.equal(short.finalState.unlockedExits.study_door, true);
for (const row of Object.values(short.npcs)) for (const decision of row.decisions)
    assert.ok(short.finalState.committedEvents.some(event => event.id === decision.eventId
        && event.committed === true));
const restored = JSON.parse(JSON.stringify(short.finalState));
assert.equal(restored.entityStates.ada.goalStates[short.finalState.entityStates.ada.goalId].goalStatus,
    'completed', 'goal state survives JSON persistence');
for (const hours of [6, 24, 72]) {
    const report = run({ hours });
    assert.equal(report.ticks, hours * 12);
    assert.equal(report.engineViolations, 0);
    assert.equal(report.modelRequests, 0);
}
assert.deepEqual(run({ hours: 1, npcId: 'ada' }).npcs.ada.decisions,
    run({ hours: 1, npcId: 'ada' }).npcs.ada.decisions);
console.log('PASS NPC activity benchmark v1');
