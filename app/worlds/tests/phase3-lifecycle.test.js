'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { WORLD_SPECS, runWorld, buildSimulationContext, buildSession } =
    require('./phase3-simulation-adapter');

const context = buildSimulationContext();
const reports = WORLD_SPECS.map(spec => runWorld(spec, context));
assert(reports.every(report => report.status === 'PASS'),
    reports.map(report => `${report.world}: ${report.status}`).join(', '));
const activities = reports.flatMap(report => report.metrics.activities.register);
const transitions = activities.flatMap(entry => entry.transitions);
for (const status of ['pending', 'active', 'suspended', 'blocked', 'completed'])
    assert(transitions.some(entry => entry.from === status || entry.to === status),
        `Missing ${status} lifecycle transition`);
for (const report of reports) {
    const register = report.metrics.activities.register;
    assert.equal(new Set(register.map(entry => entry.id)).size, register.length);
    const events = report.metrics.actionLedger.map(entry => entry.eventId);
    assert.equal(new Set(events).size, events.length);
    for (const activity of register) {
        assert(activity.npcId && activity.goalId && activity.id);
        assert(activity.progress >= 0 && activity.progress <= 100);
        for (let index = 0; index < activity.transitions.length; index++) {
            const transition = activity.transitions[index];
            if (transition.from !== 'suspended' || transition.to !== 'active') continue;
            const suspended = activity.transitions.slice(0, index).reverse()
                .find(item => item.to === 'suspended');
            assert(suspended && transition.progress >= suspended.progress,
                `Lost progress on resume: ${activity.id}`);
        }
        if (activity.status === 'completed')
            assert(events.includes(activity.completionProof?.eventId));
    }
    assert.equal(report.metrics.activities.instances, register.length);
}
function run(file, edit, ticks) {
    const world = JSON.parse(fs.readFileSync(path.join(__dirname, file), 'utf8'));
    edit(world);
    context.normalizeAuthoredWorld(world);
    const session = buildSession(world);
    context.normalizeLivingWorldState(world, session);
    for (let turn = 1; turn <= ticks; turn++) {
        session.turnCount = turn;
        context.runLivingWorldTick(world, session);
    }
    return session;
}
const deadline = run('npc-activity-blocked-world.json', world => {
    world.entities.find(item => item.id === 'npc4').longTermGoals[0].deadlineTurn = 1;
}, 4);
const failed = Object.values(deadline.entityStates.npc4.activityRegister || {})
    .find(item => item.goalId === 'goal4');
assert.equal(failed?.status, 'failed');
assert(failed.transitions.some(item => item.to === 'failed'));

const endedTrigger = run('npc-activity-multiple-npcs.json', world => {
    delete world.npcActivityRules[0].completion;
}, 5);
const abandoned = Object.values(endedTrigger.entityStates.npc6.activityRegister || {})
    .find(item => item.goalType === 'situational');
assert.equal(abandoned?.status, 'abandoned');
assert(abandoned.transitions.some(item => item.to === 'abandoned'));

const releaseWorld = JSON.parse(fs.readFileSync(path.join(__dirname,
    'npc-activity-blocked-world.json'), 'utf8'));
releaseWorld.locations[0].exits[0].allowCheckUnlock = true;
context.normalizeAuthoredWorld(releaseWorld);
const releaseSession = buildSession(releaseWorld);
context.normalizeLivingWorldState(releaseWorld, releaseSession);
for (let turn = 1; turn <= 4; turn++) {
    releaseSession.turnCount = turn;
    context.runLivingWorldTick(releaseWorld, releaseSession);
}
const before = Object.values(releaseSession.entityStates.npc4.activityRegister)
    .find(item => item.goalId === 'goal4');
assert.equal(before?.status, 'blocked');
assert.equal(context.applyWorldExitUnlocks(releaseWorld, releaseSession,
    [{ from_location_id: 'hall', to_location_id: 'room' }]).length, 1);
for (let turn = 5; turn <= 8; turn++) {
    releaseSession.turnCount = turn;
    context.runLivingWorldTick(releaseWorld, releaseSession);
}
const after = Object.values(releaseSession.entityStates.npc4.activityRegister)
    .find(item => item.goalId === 'goal4');
assert(after.transitions.some(item => item.from === 'blocked' && item.to === 'active'));
assert.equal(after.status, 'completed');

console.log('PASS Phase 3 failed deadline and abandoned trigger lifecycle');
