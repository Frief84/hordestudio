'use strict';
const assert = require('node:assert/strict');
const { run } = require('../worlds/tests/npc-activity-fulltick-benchmark');
for (const hours of [1, 6, 24, 72]) {
    const report = run(hours);
    assert.equal(report.ticks, hours * 12);
    assert.equal(report.simulatedMinutes, hours * 60);
    assert.equal(report.modelRequests, 0);
    assert.equal(report.engineViolations, 0, JSON.stringify(report.invariantChecks));
    assert.ok(report.confirmedEventCount >= 16);
    const eventIds = new Set(report.finalState.turnEvents.map(event => event.id));
    assert.equal(eventIds.size, report.finalState.turnEvents.length);
    assert.equal(report.finalState.unlockedExits.study_door, true);
    for (const [id, expected] of Object.entries({ ada: 3, ben: 3, cyra: 2, daro: 3 })) {
        const npc = report.npcs[id];
        assert.equal(npc.completedActivities, Object.values(npc.activityRegister)
            .filter(activity => activity.status === 'completed'
                && eventIds.has(activity.completionProof?.eventId)).length);
        assert(npc.startedActivities >= npc.completedActivities);
        assert.equal(npc.confirmedActionSteps, npc.confirmedActions);
        assert.equal(npc.completedGoals, expected, `${id} goals after ${hours}h`);
        assert.equal(npc.completedSituationalGoals, id === 'cyra' ? 0 : 1);
        for (const goal of Object.values(npc.goalStates)) if (goal.goalStatus === 'completed')
            assert.ok(eventIds.has(goal.goalCompletionProof?.eventId),
                `${id} has a completed goal without a committed proof event`);
    }
    assert.equal(report.npcs.ada.location, 'study');
    assert.equal(report.npcs.ben.location, 'yard');
    assert.ok(report.npcs.ada.needs.sustenance <= 45);
    assert.ok(report.npcs.ben.needs.sustenance <= 45);
    assert.ok(report.npcs.daro.needs.rest <= 45);
    for (const itemId of ['apple', 'water', 'study_key', 'bread']) {
        const owners = Object.values(report.npcs).filter(npc =>
            npc.inventory.some(item => (typeof item === 'string' ? item : item.id) === itemId));
        assert.ok(owners.length <= 1, `${itemId} has multiple owners`);
    }
}
const delayedBefore = run(24, 'delayed-door');
const delayedAfter = run(72, 'delayed-door');
const beforeGoal = Object.values(delayedBefore.npcs.eira.goalStates)
    .find(goal => goal.goal === 'Go to Study');
const afterGoal = Object.values(delayedAfter.npcs.eira.goalStates)
    .find(goal => goal.goal === 'Go to Study');
assert.equal(delayedBefore.npcs.eira.location, 'closet');
assert.equal(beforeGoal.goalStatus, 'active');
assert.equal(beforeGoal.goalBlockedReason, 'missing_access_item');
assert.equal(beforeGoal.goalRoute?.requiredItem, 'unavailable_key');
assert.equal(delayedBefore.npcs.eira.confirmedActions, 0);
assert.equal(delayedAfter.externalEvents[0].turn, 576);
assert.equal(delayedAfter.npcs.eira.location, 'study');
assert.equal(afterGoal.goalStatus, 'completed');
assert.ok(delayedAfter.finalState.turnEvents.some(event =>
    event.id === afterGoal.goalCompletionProof?.eventId));
assert.equal(delayedAfter.npcs.eira.unsuccessfulActionRepeats, 0);
console.log('PASS NPC activity production tick, four durations and delayed door over two days');
