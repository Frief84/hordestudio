'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildSimulationContext32, buildSession32 } = require('../phase32-simulation-adapter');
const { createWorldDefinition } = require('../world-definition');

const definition = createWorldDefinition();
function prepare(name) {
    const world = JSON.parse(fs.readFileSync(path.join(__dirname, `${name}.json`), 'utf8'));
    definition.validateWorldData(world, name);
    const context = buildSimulationContext32();
    context.normalizeAuthoredWorld(world);
    const session = buildSession32(world, context);
    context.normalizeLivingWorldState(world, session);
    return { world, session, context };
}
function advance(run, turns) {
    for (let i = 0; i < turns; i++) {
        run.session.turnCount++;
        run.context.runLivingWorldTick(run.world, run.session);
    }
    return run;
}
const events = run => (run.session.turnEvents || []).filter(event => event.committed);
const supply = (run, kind, actor) => events(run).filter(event =>
    event.action === 'supply_use' && event.supply === kind
    && (!actor || event.actor_id === actor));
const activities = (run, npc) => Object.values(run.session.entityStates[npc].activityRegister || {});
const uniqueProofs = run => {
    const ids = events(run).map(event => event.id);
    assert.equal(new Set(ids).size, ids.length, 'duplicate committed event');
    for (const npc of run.world.entities.filter(entity => entity.type === 'npc'))
        for (const activity of activities(run, npc.id).filter(entry => entry.status === 'completed'))
            assert(ids.includes(activity.completionProof?.eventId), 'missing completion proof');
};

const house = advance(prepare('household'), 720); // 30 simulated days at 60 minutes/turn.
const resident = house.session.entityStates.resident;
for (const kind of ['food', 'water', 'sleep', 'hygiene'])
    assert(supply(house, kind).length > 0, `no confirmed ${kind} use`);
for (const kind of ['food', 'water', 'sleep', 'hygiene'])
    assert(supply(house, kind).length >= 2, `no recurring ${kind} use`);
assert.notEqual(resident.status, 'dead', 'supplied NPC died');
assert(Number(resident.healthState?.general) > 0, 'health reached zero');
assert(resident.needState?.appliedProofIds?.length > 20, 'needs were stabilized without confirmed effects');
assert(resident.needState.appliedProofIds.every(id => events(house).some(event => event.id === id)),
    'need relief lacks a committed proof');
assert.equal(new Set(resident.needState.appliedProofIds).size,
    resident.needState.appliedProofIds.length, 'need effect applied twice');
assert(activities(house, 'resident').filter(entry => entry.status === 'active')
    .every(entry => entry.elapsedActiveMinutes < 1440), 'activity stalled for a full day');
assert(activities(house, 'resident').some(entry => entry.status === 'completed'
    && entry.goal === 'Meet sleep need'));
uniqueProofs(house);
console.log(`household 30d PASS: ${events(house).length} committed events, health ${resident.healthState.general}`);

const care = advance(prepare('care'), 72);
const firstTreatment = prepare('care');
for (let turn = 0; turn < 48 && !supply(firstTreatment, 'medical').length; turn++)
    advance(firstTreatment, 1);
assert.equal(supply(firstTreatment, 'medical').length, 1);
assert.equal(firstTreatment.session.entityStates.resident.healthState.conditions.bruise.severity, 40,
    'medical care treated an unrelated condition');
assert(firstTreatment.session.entityStates.resident.healthState.conditions.sprain.severity < 60);
assert(supply(care, 'rest').length > 0, 'rest facility not used');
assert(supply(care, 'medical').length > 0, 'medical facility not used');
assert((care.session.entityStates.resident.healthState?.conditions?.sprain?.severity || 0) < 60,
    'targeted condition was not treated');
uniqueProofs(care);
console.log('rest and targeted medical care 3d PASS');

const concrete = advance(prepare('concrete'), 72);
for (const kind of ['sleep', 'rest', 'hygiene', 'medical'])
    assert(supply(concrete, kind).length > 0, `concrete ${kind} not used`);
uniqueProofs(concrete);
console.log('concrete reusable interactables 3d PASS');

const interrupted = advance(prepare('interruption'), 48);
const visit = activities(interrupted, 'resident').find(entry => entry.goalId === 'visit_clinic');
assert(visit?.transitions.some(entry => entry.to === 'suspended'),
    'basic need did not interrupt the ongoing activity');
assert(visit.transitions.some(entry => entry.from === 'suspended' && entry.to === 'active'),
    'interrupted activity did not resume');
uniqueProofs(interrupted);
console.log('need interruption and activity resumption 2d PASS');

const school = advance(prepare('school'), 168); // seven days, three independent NPCs.
for (const id of ['ada', 'ben', 'cyra']) {
    assert(supply(school, 'food', id).length >= 2, `${id} did not eat repeatedly`);
    assert(supply(school, 'water', id).length >= 2, `${id} did not drink repeatedly`);
    assert.notEqual(school.session.entityStates[id].status, 'dead');
}
uniqueProofs(school);
console.log('boarding school 7d PASS: three NPCs supplied themselves');

const alternative = prepare('alternative');
const routeDecisions = [];
for (let turn = 0; turn < 48; turn++) {
    advance(alternative, 1);
    routeDecisions.push(structuredClone(alternative.session.entityStates.resident.goalRoute || {}));
}
assert(supply(alternative, 'food').some(event => event.target_id === 'well'));
assert(supply(alternative, 'water').some(event => event.target_id === 'well'));
assert(!supply(alternative, 'food').some(event => event.target_id === 'kitchen'));
assert(routeDecisions.some(route => route.candidates?.some(candidate =>
    candidate.locationId === 'kitchen' && candidate.reason === 'missing_access_item')),
    'blocked kitchen was not explained in the route diagnostics');
uniqueProofs(alternative);
console.log('blocked kitchen PASS: well selected');

const missing = advance(prepare('missing'), 120);
assert.equal(supply(missing, 'food').length, 0);
assert.equal(supply(missing, 'water').length, 0);
assert(Object.keys(missing.session.entityStates.resident.healthState?.conditions || {}).length > 0
    || missing.session.entityStates.resident.healthState?.general < 100,
    'missing supply had no health consequence');
assert(activities(missing, 'resident').some(entry => entry.status === 'blocked'
    && entry.transitions.some(transition => transition.to === 'blocked'
        && ['no_available_supply', 'no_known_resource'].includes(transition.reason))),
    'missing food or water did not produce a blocked activity');
console.log('missing supply 5d PASS: health consequences observed');

const finite = advance(prepare('finite'), 96);
const consumes = events(finite).filter(event => event.action === 'consume');
const byItem = item => consumes.filter(event => event.item?.startsWith(item));
assert.equal(byItem('food').length, 3, 'finite food was created or not consumed');
assert.equal(byItem('water').length, 3, 'finite water was created or not consumed');
assert.equal(Number(finite.session.entityStates.food.quantity), 0);
assert.equal(Number(finite.session.entityStates.water.quantity), 0);
uniqueProofs(finite);
console.log('finite stock 4d PASS: three food and three water units consumed');

const persisted = advance(prepare('household'), 72);
const snapshot = JSON.parse(JSON.stringify({ world: persisted.world, session: persisted.session }));
const baseline = advance(persisted, 24);
const restored = { world: snapshot.world, session: snapshot.session,
    context: buildSimulationContext32() };
restored.context.normalizeLivingWorldState(restored.world, restored.session);
advance(restored, 24);
assert.deepEqual(restored.session.entityStates.resident.needState,
    baseline.session.entityStates.resident.needState);
assert.deepEqual(restored.session.entityStates.resident.healthState,
    baseline.session.entityStates.resident.healthState);
assert.deepEqual(events(restored).map(event => event.id), events(baseline).map(event => event.id));
uniqueProofs(restored);
console.log('serialized reload and deterministic continuation PASS');
