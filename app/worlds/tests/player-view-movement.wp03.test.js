const assert = require('node:assert/strict');
require('../player-view.js');
require('../app/session-state.js');

const { worldNpcMovementNarration } = globalThis.HordeWorldSessionState.create({
    worldOutputLanguage: () => 'en', sessionNpcs: world => world.entities
});
const world = { locations: [
    { id: 'hall', name: 'Hall' }, { id: 'garden', name: 'Garden' }
], entities: [{ id: 'anya', type: 'npc', name: 'Anya', playerDescription: 'a guard' }] };
const before = { id: 'test', playerLocation: 'hall', history: [], entityStates: { anya: { location: 'hall' } } };
const after = { ...before, entityStates: { anya: { location: 'garden' } } };
const notes = worldNpcMovementNarration(world, before, after);
assert.equal(notes.length, 1);
assert.equal(notes[0].actorId, 'anya');
assert.doesNotMatch(notes[0].text, /Anya/);
assert.match(notes[0].text, /guard|Stranger/i);
console.log('Passed player-facing movement narration without private NPC names.');
