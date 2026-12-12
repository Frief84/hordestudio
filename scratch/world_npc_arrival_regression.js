'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { buildContext } = require('./app_source');

const fixture = JSON.parse(fs.readFileSync(path.join(__dirname,
    'world-model-p43b-2026-10-27/import-session.json'), 'utf8'));
const runtime = () => buildContext(vm, ['worldArrivalSceneFrame',
    'worldNarrationWithArrivalPeople', 'applyWorldEntityPatches'], {
    worldForSession: world => world,
    sessionNpcs: world => world.entities.filter(entity => entity.type === 'npc'),
    getLocationRef: (world, id) => world.locations.find(location => location.id === id),
    selectWorldNpcKnowledge: () => [],
    isNpcActive: state => !['dead', 'gone'].includes(state?.status),
    worldOutputLanguage: () => 'en'
});

const world = fixture.world;
const before = structuredClone(fixture.session);
const after = structuredClone(before);
after.playerLocation = 'loc_cell_1';
const ctx = runtime();
const frame = ctx.worldArrivalSceneFrame(world, before, after, 'Enter Cell 1');
assert.equal(frame.locationName, 'Cell 1');
assert(frame.presentPeople.some(person => person.name === 'Alexis'));
assert.equal(frame.presentPeople.find(person => person.name === 'Alexis').activity, null,
    'the available save copy has no stored Alexis activity');
assert.equal(frame.presentPeople.find(person => person.name === 'Alexis').goal, '',
    'a simple arrival must not expose the NPC’s private goal');
assert.match(ctx.worldNarrationWithArrivalPeople(world, before, after,
    'Enter Cell 1', 'You reach Cell 1.'), /Alexis/);

const alexis = world.entities.find(entity => entity.name === 'Alexis');
after.entityStates[alexis.id].currentActivity = 'Reading by the wall';
assert.match(ctx.worldNarrationWithArrivalPeople(world, before, after,
    'Enter Cell 1', 'Alexis is here.'), /Reading by the wall/);
after.entityStates[alexis.id].hidden = true;
assert(!ctx.worldArrivalSceneFrame(world, before, after, '').presentPeople
    .some(person => person.id === alexis.id));
assert(!ctx.worldNarrationWithArrivalPeople(world, before, after,
    'Enter Cell 1', 'You reach Cell 1.').includes('Alexis'));

after.entityStates[alexis.id].hidden = false;
after.entityStates[alexis.id].activityPrivate = true;
assert.equal(ctx.worldArrivalSceneFrame(world, before, after, '')
    .presentPeople.find(person => person.id === alexis.id).activity, null);
delete after.entityStates[alexis.id].activityPrivate;
ctx.applyWorldEntityPatches(world, after, [{ entity_id: alexis.id,
    activity: 'Reading by the wall' }]);
assert.equal(after.entityStates[alexis.id].currentActivitySource, 'receipt');
const saved = JSON.parse(JSON.stringify(after));
const restarted = runtime();
assert.match(restarted.worldNarrationWithArrivalPeople(world, before, saved,
    'Enter Cell 1', 'You reach Cell 1.'), /Reading by the wall/);
const otherTimeline = structuredClone(before);
otherTimeline.playerLocation = 'loc_cell_1';
otherTimeline.entityStates[alexis.id].location = 'loc_antechamber';
assert(!restarted.worldNarrationWithArrivalPeople(world, before, otherTimeline,
    'Enter Cell 1', 'You reach Cell 1.').includes('Alexis'));
console.log('PASS NPC arrival: Alexis save copy, stored activity, hidden NPC, reload/restart, timeline isolation');
