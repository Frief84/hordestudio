const assert = require('node:assert/strict');
const view = require('../player-view');

const world = {
    locations: [
        { id: 'hall', name: 'Hall', exits: [{ to: 'garden' }, { to: 'vault', hidden: true }] },
        { id: 'garden', name: 'Garden', exits: [] },
        { id: 'vault', name: 'Vault', exits: [] }
    ],
    entities: [{ id: 'anya', type: 'npc', name: 'Anya', playerDescription: 'a guard', locationId: 'hall' }]
};
const session = {
    id: 'test', playerLocation: 'hall', entityStates: { anya: { location: 'hall' } }, history: []
};
const original = JSON.stringify(session);
const projected = view.scene(world, session);
assert.equal(projected.people.length, 1);
assert.notEqual(projected.people[0].name, 'Anya');
assert.equal(JSON.stringify(session), original, 'projection must not mutate the session');
const exits = view.allowedExits(world, session, world.locations[0], (w, exit) =>
    w.locations.find(place => place.id === exit.to));
assert.deepEqual(exits.map(row => row.target.id), ['garden']);

session.history.push({ role: 'dm', id: 'reply', location: 'hall', witnesses: ['anya'],
    speechAttributions: [{ speaker: 'anya', statement: 'My name is Anya.', listeners: ['player'] }] });
assert.equal(view.scene(world, session).people[0].name, 'Anya');
console.log('Passed player-view privacy, discovered exits, introduction and read-only projection.');
