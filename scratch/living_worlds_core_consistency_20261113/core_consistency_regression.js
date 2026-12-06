'use strict';
const assert = require('node:assert/strict');
const intentApi = require('../../worlds/resolved-intent');
const { executeLinkedActions } = require('../../worlds/linked-world-actions');

const refs = [
    { id: 'loc_kueche', name: 'Küche', type: 'location' },
    { id: 'loc_garten', name: 'Garten', type: 'location' },
    { id: 'obj_fenster', name: 'Fenster', type: 'interactable' },
    { id: 'item_axt', name: 'Axt', type: 'item' },
    { id: 'npc_jonas', name: 'Jonas', type: 'npc' },
    { id: 'npc_mara', name: 'Mara', type: 'npc' }
];
const check = (input, steps) => intentApi.validate({ protocol: 'resolved_intent_v1', steps },
    { input, references: refs, currentLocationId: 'loc_kueche' });
const failure = (input, steps, reason) => assert(check(input, steps).errors.some(error =>
    error.reason === reason), `${reason}: ${input}`);

failure('Ich öffne das nicht vorhandene Portal.', [
    { source_quote: 'Ich öffne das nicht vorhandene Portal.', kind: 'other' }
], 'untyped_physical_interaction');
const contradiction = 'Ich gehe in den Garten und bleibe gleichzeitig in der Küche.';
failure(contradiction, [
    { source_quote: 'Ich gehe in den Garten', kind: 'travel', destination_id: 'loc_garten' },
    { source_quote: 'und bleibe gleichzeitig in der Küche.', kind: 'activity',
        activity: 'bleibe gleichzeitig in der Küche.' }
], 'simultaneous_location_conflict');
failure('I go to the garden and stay here.', [
    { source_quote: 'I go to the garden', kind: 'travel', destination_id: 'loc_garten' },
    { source_quote: 'and stay here.', kind: 'activity', activity: 'stay here.' }
], 'simultaneous_location_conflict');
assert(check('Ich bleibe zuerst in der Küche, dann gehe ich in den Garten.', [
    { source_quote: 'Ich bleibe zuerst in der Küche', kind: 'activity',
        activity: 'bleibe zuerst in der Küche' },
    { source_quote: 'dann gehe ich in den Garten.', kind: 'travel',
        destination_id: 'loc_garten' }
]).ok, 'explicitly sequential stay and travel remain valid');
failure('Ich öffne das Fenster und schließe es gleichzeitig.', [
    { source_quote: 'Ich öffne das Fenster', kind: 'interaction',
        operation: 'open', target_id: 'obj_fenster' },
    { source_quote: 'und schließe es gleichzeitig.', kind: 'interaction',
        operation: 'close', target_id: 'obj_fenster' }
], 'simultaneous_object_state_conflict');
failure('Ich nehme die Axt und lege sie gleichzeitig ab.', [
    { source_quote: 'Ich nehme die Axt', kind: 'transfer', operation: 'take', item_id: 'item_axt' },
    { source_quote: 'und lege sie gleichzeitig ab.', kind: 'transfer',
        operation: 'drop', item_id: 'item_axt' }
], 'simultaneous_item_transfer_conflict');
failure('Ich gebe Jonas die Axt und gebe Mara gleichzeitig die Axt.', [
    { source_quote: 'Ich gebe Jonas die Axt', kind: 'transfer', operation: 'give',
        item_id: 'item_axt', recipient_id: 'npc_jonas' },
    { source_quote: 'und gebe Mara gleichzeitig die Axt.', kind: 'transfer',
        operation: 'give', item_id: 'item_axt', recipient_id: 'npc_mara' }
], 'simultaneous_item_transfer_conflict');
failure('Entweder gehe ich in den Garten oder bleibe hier.', [
    { source_quote: 'Entweder gehe ich in den Garten', kind: 'travel',
        destination_id: 'loc_garten' },
    { source_quote: 'oder bleibe hier.', kind: 'activity', activity: 'bleibe hier.' }
], 'unresolved_alternative_actions');
failure('Ich warte gleichzeitig fünf und zehn Minuten.', [
    { source_quote: 'Ich warte gleichzeitig fünf', kind: 'wait', minutes: 5 },
    { source_quote: 'und zehn Minuten.', kind: 'wait', minutes: 10 }
], 'simultaneous_time_conflict');
assert(check('Ich öffne das Fenster und schließe es dann.', [
    { source_quote: 'Ich öffne das Fenster', kind: 'interaction',
        operation: 'open', target_id: 'obj_fenster' },
    { source_quote: 'und schließe es dann.', kind: 'interaction',
        operation: 'close', target_id: 'obj_fenster' }
]).ok, 'sequential transitions remain valid');
assert(check('Ich tanze im Garten.', [
    { source_quote: 'Ich tanze im Garten.', kind: 'other' }
]).ok, 'free actions remain valid');

const world = { id: 'core_world', entities: [
    { id: 'npc_jonas', name: 'Jonas', type: 'npc' },
    { id: 'item_axt', name: 'Axt', type: 'item', locationId: 'loc_kueche' }
], locations: [
    { id: 'loc_kueche', name: 'Küche' }, { id: 'loc_garten', name: 'Garten' }
] };
const session = { id: 'core_session', playerLocation: 'loc_kueche',
    inventory: [], entityStates: { npc_jonas: { location: 'loc_kueche', inventory: [] },
        item_axt: { location: 'loc_kueche', quantity: 1 } },
    locationStates: {}, unlockedExits: {}, worldStateVersion: 1 };
const contact = executeLinkedActions({ actions: [
    { action_id: 'move', kind: 'travel', status: 'resolved', request: 'I go to the garden.',
        action_effects: { actor_move: [{ actor_id: 'player', to_location_id: 'loc_garten' }] } },
    { action_id: 'ask', kind: 'question', status: 'resolved', request: 'I ask Jonas.',
        response_id: 'answer', state_conditions: [{ fact: 'actor_at',
            subject_id: 'npc_jonas', operator: 'equals', value: 'loc_garten' }], action_effects: {} }
], events: [], narrative: [{ action_id: 'move', text: 'You reach the garden.' },
    { id: 'answer', action_id: 'ask', text: 'You ask Jonas.' }] }, world, session,
{ canMove: () => ({ ok: true }) });
assert(contact.ok, JSON.stringify(contact.errors));
assert.equal(contact.outcomes.get('move'), 'succeeded');
assert.equal(contact.outcomes.get('ask'), 'blocked');
assert.equal(contact.working.getSession('playerLocation'), 'loc_garten');
assert.equal(contact.working.getEntity('npc_jonas').state.location, 'loc_kueche');
assert(!contact.narrative.includes('You ask Jonas.'));
assert.equal(session.playerLocation, 'loc_kueche', 'canonical state remains detached before commit');
const movingNpc = executeLinkedActions({ actions: [
    { action_id: 'npc_leaves', kind: 'physical', status: 'resolved',
        request: 'Jonas leaves.', action_effects: {
            actor_move: [{ actor_id: 'npc_jonas', to_location_id: 'loc_garten' }] } },
    { action_id: 'ask_after_move', kind: 'question', status: 'resolved',
        request: 'I ask Jonas.', response_id: 'ask_passage',
        state_conditions: [{ fact: 'actor_at', subject_id: 'npc_jonas',
            operator: 'equals', value: 'loc_kueche' }], action_effects: {} }
], events: [], narrative: [
    { action_id: 'npc_leaves', text: 'Jonas leaves for the garden.' },
    { id: 'ask_passage', action_id: 'ask_after_move', text: 'You ask Jonas.' }
] }, world, session, { canMove: () => ({ ok: true }) });
assert(movingNpc.ok, JSON.stringify(movingNpc.errors));
assert.equal(movingNpc.outcomes.get('npc_leaves'), 'succeeded');
assert.equal(movingNpc.outcomes.get('ask_after_move'), 'blocked');
assert.equal(movingNpc.working.getEntity('npc_jonas').state.location, 'loc_garten');

const pickup = executeLinkedActions({ actions: [{ action_id: 'pickup', kind: 'physical',
    status: 'resolved', request: 'I take the axe.', action_effects: {
        item_transfer: [{ item_id: 'item_axt', from_id: 'loc_kueche', to_id: 'player' }] } }],
    events: [], narrative: [{ action_id: 'pickup', text: 'You take the axe.' }]
}, world, session);
assert(pickup.ok, JSON.stringify(pickup.errors));
assert.deepEqual(pickup.working.getSession('inventory'),
    [{ id: 'item_axt', name: 'Axt', quantity: 1 }]);
assert.deepEqual(JSON.parse(JSON.stringify(pickup.working.getSession('inventory'))),
    pickup.working.getSession('inventory'), 'serialized identity is stable');
assert.equal(pickup.working.getEntity('item_axt').state.quantity, 0);
const chainedTransfer = executeLinkedActions({ actions: [
    { action_id: 'take', kind: 'physical', status: 'resolved', request: 'I take the axe.',
        action_effects: { item_transfer: [{ item_id: 'item_axt',
            from_id: 'loc_kueche', to_id: 'player' }] } },
    { action_id: 'give', kind: 'physical', status: 'resolved', request: 'I give Jonas the axe.',
        depends_on: [{ action_id: 'take', outcome: 'succeeded' }],
        action_effects: { item_transfer: [{ item_id: 'item_axt',
            from_id: 'player', to_id: 'npc_jonas' }] } }
], events: [], narrative: [
    { action_id: 'take', text: 'You take the axe.' },
    { action_id: 'give', text: 'You give Jonas the axe.' }
] }, world, session);
assert(chainedTransfer.ok, JSON.stringify(chainedTransfer.errors));
assert.deepEqual(chainedTransfer.working.getSession('inventory'), []);
assert.deepEqual(chainedTransfer.working.getEntity('npc_jonas').state.inventory,
    [{ id: 'item_axt', name: 'Axt', quantity: 1 }]);
const npcOwned = structuredClone(session);
npcOwned.entityStates.item_axt = { location: '', quantity: 0 };
npcOwned.entityStates.npc_jonas.inventory =
    [{ id: 'item_axt', name: 'Axt', quantity: 1 }];
const npcReturn = executeLinkedActions({ actions: [{ action_id: 'npc_return',
    kind: 'physical', status: 'resolved', request: 'Jonas hands over the axe.',
    action_effects: { item_transfer: [{ actor_id: 'npc_jonas',
        item_id: 'item_axt', from_id: 'npc_jonas', to_id: 'player' }] } }],
    events: [], narrative: [{ action_id: 'npc_return', text: 'Jonas hands over the axe.' }]
}, world, npcOwned);
assert(npcReturn.ok, JSON.stringify(npcReturn.errors));
assert.equal(npcReturn.outcomes.get('npc_return'), 'succeeded');
assert.deepEqual(npcReturn.working.getSession('inventory'),
    [{ id: 'item_axt', name: 'Axt', quantity: 1 }]);
assert.deepEqual(npcReturn.working.getEntity('npc_jonas').state.inventory, []);
const remoteReturn = structuredClone(npcOwned);
remoteReturn.entityStates.npc_jonas.location = 'loc_garten';
const remoteTransfer = executeLinkedActions({ actions: [{ action_id: 'remote',
    kind: 'physical', status: 'resolved', request: 'Jonas hands over the axe.',
    action_effects: { item_transfer: [{ actor_id: 'npc_jonas',
        item_id: 'item_axt', from_id: 'npc_jonas', to_id: 'player' }] } }],
    events: [], narrative: [{ action_id: 'remote', text: 'Jonas hands over the axe.' }]
}, world, remoteReturn);
assert(remoteTransfer.ok, JSON.stringify(remoteTransfer.errors));
assert.equal(remoteTransfer.outcomes.get('remote'), 'blocked');
assert.deepEqual(remoteTransfer.working.getSession('inventory'), []);
const ambiguousWorld = structuredClone(world);
ambiguousWorld.entities.push({ id: 'item_axt_2', name: 'Axt', type: 'item' });
const legacySession = structuredClone(session);
legacySession.inventory = ['Axt'];
legacySession.entityStates.item_axt = { location: '', quantity: 0 };
legacySession.entityStates.item_axt_2 = { location: '', quantity: 0 };
const ambiguousTransfer = executeLinkedActions({ actions: [{ action_id: 'give',
    kind: 'physical', status: 'resolved', request: 'I give Jonas the axe.',
    action_effects: { item_transfer: [{ item_id: 'item_axt',
        from_id: 'player', to_id: 'npc_jonas' }] } }], events: [],
    narrative: [{ action_id: 'give', text: 'You give Jonas the axe.' }]
}, ambiguousWorld, legacySession);
assert(ambiguousTransfer.ok, JSON.stringify(ambiguousTransfer.errors));
assert.equal(ambiguousTransfer.outcomes.get('give'), 'blocked');
assert.deepEqual(ambiguousTransfer.working.getSession('inventory'), ['Axt']);
console.log('PASS intent conflicts, direct NPC reachability, authorized NPC return, canonical transfers and serialization');
