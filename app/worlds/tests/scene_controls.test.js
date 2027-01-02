const assert = require('node:assert/strict');
const controls = require('../scene-controls.js');
const resolved = require('../resolved-intent.js');

const world = {
    locations: [{ id: 'room', name: 'Room' }, { id: 'hall', name: 'Hall' }],
    entities: [
        { id: 'cup', type: 'item', name: 'Cup', locationId: 'room', quantity: 1 },
        { id: 'box', type: 'object', name: 'Box', locationId: 'room',
            interactable: { initialState: 'closed', transitions: [
                { from: 'closed', to: 'open' }, { from: 'open', to: 'closed' }
            ] } },
        { id: 'coin', type: 'item', name: 'Coin', locationId: 'room',
            properties: { containerId: 'box' } },
        { id: 'secret', type: 'item', name: 'Secret', locationId: 'room', hidden: true }
    ]
};
const session = { id: 'timeline', playerLocation: 'room', entityStates: {}, inventory: [] };
const before = JSON.stringify({ world, session });
const keys = controls.options(world, session, { inventory: true }).map(choice => choice.key);
assert(keys.includes('take:cup'));
assert(keys.includes('transition:box:open'));
assert(!keys.includes('take:coin'), 'A closed container must conceal its contents');
assert(!keys.includes('take:box'), 'An interactable fixture must not be offered as takeable');
assert(!keys.includes('take:secret'), 'A hidden object must not be offered');
assert.equal(controls.bind(world, session, ['take:secret'], { inventory: true }), null);
assert.equal(controls.bind(world, session, ['take:coin'], { inventory: true }), null);
assert.equal(controls.bind(world, session, ['take:cup'], { inventory: false }), null);

const bound = controls.bind(world, session, ['take:cup', 'transition:box:open'],
    { inventory: true });
assert(bound);
const checked = resolved.validate(bound.intent, { input: bound.input,
    references: [...world.entities, ...world.locations.map(place => ({ ...place, type: 'location' }))],
    currentLocationId: session.playerLocation });
assert(checked.ok, JSON.stringify(checked.errors));
assert.equal(JSON.stringify({ world, session }), before, 'Projection and binding must be read only');

session.playerLocation = 'hall';
assert.equal(controls.bind(world, session, ['take:cup'], { inventory: true }), null,
    'A stale room action must fail when the player moves');
session.playerLocation = 'room';
session.entityStates.box = { interactableState: 'open' };
assert(controls.options(world, session, { inventory: true }).some(choice => choice.key === 'take:coin'));
assert.equal(controls.bind(world, session, ['transition:box:open'], { inventory: true }), null,
    'A stale transition must fail after the state changes');

// Projection helpers used by player-view narrationContext / narration.
const room = controls.roomContents(world, session);
assert(room && room.items.some(item => item.id === 'cup'));
assert(room.fixtures.some(item => item.id === 'box'));
assert.deepEqual(controls.visibleContents(room.fixtures.find(item => item.id === 'box'), room, session), ['Coin']);
session.entityStates.box.interactableState = 'closed';
assert.equal(controls.visibleContents(room.fixtures.find(item => item.id === 'box'), room, session), null,
    'A closed container must conceal its contents');
assert.equal(controls.visibleContents(room.fixtures.find(item => item.id === 'box'), null, session), null);
const coinEntity = world.entities.find(item => item.id === 'coin');
const cupEntity = world.entities.find(item => item.id === 'cup');
assert.equal(controls.placement(coinEntity, room, session), 'in the box');
assert.equal(controls.placement(cupEntity, room, session), '');

// Physical doors are exit doors; state comes from session.unlockedExits.
world.locations[0].exits = [{ targetLocationId: 'hall', text: 'north door to Hall',
    doorId: 'door_fixture', doorInitialState: 'closed' }];
const doors = controls.physicalDoors(world, session, world.locations[0]);
assert.equal(doors.length, 1);
assert.equal(doors[0].current, 'closed');
assert(controls.options(world, session, { inventory: true })
    .some(choice => choice.key === 'door:door_fixture:open'));
session.unlockedExits = { door_fixture: 'locked' };
assert.equal(controls.physicalDoors(world, session, world.locations[0])[0].current, 'locked');
assert(controls.options(world, session, { inventory: true })
    .some(choice => choice.key === 'door:door_fixture:unlock'));
assert.equal(controls.bind(world, session, ['door:door_fixture:open'], { inventory: true }), null,
    'A locked door must be unlocked, not opened directly');
delete session.unlockedExits;

// Placement: held items only, on anchors or into open containers.
session.inventory = [{ id: 'cup', name: 'Cup' }];
world.entities.push({ id: 'table', type: 'interactable', name: 'Table', locationId: 'room' });
const placed = controls.bind(world, session, ['place:cup:on:table'], { inventory: true });
assert(placed, 'Placement of a held item on a visible anchor must bind');
assert.deepEqual(placed.intent.steps[0], { source_quote: 'Put Cup on Table.',
    kind: 'transfer', operation: 'drop', item_id: 'cup', anchor_id: 'table', relation: 'on' });
assert.equal(controls.bind(world, session, ['place:cup:on:table'], { inventory: false }), null);
assert.equal(JSON.stringify({ world, session }).includes('anchorId'), false,
    'Binding must not write placement state');

// NPC topics: present NPCs only, utterance stays inside its source quote.
world.entities.push({ id: 'mara', type: 'npc', name: 'Mara', locationId: 'room',
    dialogueTopics: [{ topic: 'your name', reply: 'I am Mara.' }, { topic: 'the gate', reply: 'Locked.' }] });
const topic = controls.bind(world, session, ['ask:mara:your name'], { inventory: true });
assert(topic, 'A present NPC topic must bind');
const topicChecked = resolved.validate(topic.intent, { input: topic.input,
    references: [...world.entities, ...world.locations.map(place => ({ ...place, type: 'location' }))],
    currentLocationId: session.playerLocation });
assert(topicChecked.ok, JSON.stringify(topicChecked.errors));
session.entityStates.mara = { location: 'hall' };
assert.equal(controls.bind(world, session, ['ask:mara:your name'], { inventory: true }), null,
    'A topic for an absent NPC must fail');
delete session.entityStates.mara;

// Multi-step sequences bind against the shadow state of earlier steps.
session.inventory = [];
session.entityStates.box = { interactableState: 'closed' };
const sequence = controls.bind(world, session,
    ['take:cup', 'place:cup:on:table', 'transition:box:open', 'take:coin'], { inventory: true });
assert(sequence, 'Take, place, open and take must bind as one sequence');
assert.equal(sequence.intent.steps.length, 4);
const sequenceChecked = resolved.validate(sequence.intent, { input: sequence.input,
    references: [...world.entities, ...world.locations.map(place => ({ ...place, type: 'location' }))],
    currentLocationId: session.playerLocation });
assert(sequenceChecked.ok, JSON.stringify(sequenceChecked.errors));
assert.equal(controls.bind(world, session, ['place:cup:on:table'], { inventory: true }), null,
    'Placement before take must fail');
assert.equal(controls.bind(world, session, ['take:cup', 'take:cup'], { inventory: true }), null,
    'A repeated take must fail');
assert.equal(controls.bind(world, session, ['take:cup'], { inventory: false }), null);
console.log('scene controls: PASS');
