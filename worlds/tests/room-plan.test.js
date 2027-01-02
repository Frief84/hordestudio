const test = require('node:test');
const assert = require('node:assert/strict');
require('../world-time.js');
require('../app/travel.js');
globalThis.HordeWorldTravel.create({});
const view = require('../player-view');

const world = {
    locations: [
        { id: 'hall', name: 'Hall', roomType: 'hall', exits: [
            { targetLocationId: 'garden', mode: 'walk', travelTime: 2 },
            { targetLocationId: 'station', mode: 'bus', travelTime: 12, routeName: 'Line 1' },
            { targetLocationId: 'vault', hidden: true } ] },
        { id: 'garden', name: 'Garden', exits: [] },
        { id: 'station', name: 'Station', exits: [] },
        { id: 'vault', name: 'Vault', exits: [] }
    ],
    entities: [{ id: 'anya', type: 'npc', name: 'Anya', playerDescription: 'a guard' }]
};
const resolveExit = (w, exit) => w.locations.find(place => place.id === exit.targetLocationId) || null;

test('room plan shows only visited rooms and knowledge-gated exits', () => {
    const session = { id: 't', playerLocation: 'hall', entityStates: { anya: { location: 'hall' } }, history: [] };
    const before = JSON.stringify(session);
    const plan = view.roomPlan(world, session, 'hall', resolveExit);
    assert.equal(plan.known, true);
    assert.equal(plan.symbol, 'room');
    assert.deepEqual(plan.exits.map(exit => exit.targetId), ['garden', 'station']);
    assert.equal(plan.exits[1].label, 'Bus · 12 min');
    assert.equal(plan.people.length, 1);
    assert.notEqual(plan.people[0].name, 'Anya');
    assert.equal(view.roomPlan(world, session, 'vault', resolveExit).known, false);
    assert.equal(JSON.stringify(session), before, 'room plan must not mutate the session');
});
