'use strict';
const assert = require('node:assert/strict');
const { executeLinkedActions } = require('../worlds/linked-world-actions');
const intent = require('../worlds/resolved-intent');

const world = { id: 'source_anchor_fixture', locations: [
    { id: 'workroom', name: 'Workroom' }, { id: 'pantry', name: 'Pantry' }
], entities: [
    { id: 'table', name: 'Table', type: 'interactable', locationId: 'workroom' },
    { id: 'shelf', name: 'Shelf', type: 'interactable', locationId: 'workroom' },
    { id: 'stock', name: 'Clay cup', type: 'item', locationId: 'workroom', quantity: 3 },
    { id: 'keeper', name: 'Keeper', type: 'npc', startLocation: 'workroom' }
] };
const baseSession = { id: 'source_anchor_session', playerLocation: 'workroom',
    inventory: [], turnCount: 1, entityStates: {
        table: { location: 'workroom' }, shelf: { location: 'workroom' },
        stock: { location: 'workroom', quantity: 3, anchorId: 'table',
            spatialRelation: 'on' }, keeper: { location: 'workroom', inventory: [] }
    }, sceneItemSeeds: {}, history: [], turnEvents: [] };
const plan = (itemId, fromId, toId, sourceAnchor, actorId = 'player') => ({
    actions: [{ action_id: 'take', kind: 'physical', status: 'resolved',
        request: 'Take one clay cup.', response_id: 'take_p', action_effects: {
            item_transfer: [{ actor_id: actorId, item_id: itemId,
                from_id: fromId, to_id: toId, quantity: 1,
                ...(sourceAnchor ? { from_anchor_id: sourceAnchor } : {}) }] } }],
    events: [{ id: 'take_e', action_id: 'take', passage_id: 'take_p',
        type: 'inventory', actor_id: actorId, status: 'completed',
        action: 'take', item: 'Clay cup' }],
    narrative: [{ id: 'take_p', action_id: 'take', text: 'Take one clay cup.' }]
});
const execute = (draft, session = baseSession, useWorld = world) =>
    executeLinkedActions(draft, structuredClone(useWorld), structuredClone(session),
        { requireEffectWitnesses: true });
const outcome = result => result.outcomes.get('take');

const confirmed = execute(plan('stock', 'workroom', 'player', 'table'));
assert.equal(outcome(confirmed), 'succeeded');
const confirmedState = structuredClone(confirmed.working.prepare());
const split = confirmedState.world.entities.find(entity => entity.splitFromId === 'stock');
assert(split && confirmedState.session.inventory.some(entry => entry.id === split.id));
assert.equal(confirmedState.session.entityStates.stock.anchorId, 'table');
assert.equal(confirmedState.session.entityStates.stock.quantity, 2);

const unknownAnchor = structuredClone(baseSession);
delete unknownAnchor.entityStates.stock.anchorId;
const withoutPrecondition = execute(plan('stock', 'workroom', 'player'), unknownAnchor);
assert.equal(outcome(withoutPrecondition), 'succeeded');
assert.equal(withoutPrecondition.working.prepare().session.inventory.length, 1);
const unsupportedPrecondition = execute(plan('stock', 'workroom', 'player', 'table'), unknownAnchor);
assert.equal(outcome(unsupportedPrecondition), 'blocked');
assert.equal(unsupportedPrecondition.working.prepare().session.inventory.length, 0);

const differentAnchor = structuredClone(baseSession);
differentAnchor.entityStates.stock.anchorId = 'shelf';
assert.equal(outcome(execute(plan('stock', 'workroom', 'player', 'table'),
    differentAnchor)), 'blocked');
const elsewhere = structuredClone(baseSession);
elsewhere.entityStates.stock.location = 'pantry';
assert.equal(outcome(execute(plan('stock', 'workroom', 'player'), elsewhere)), 'blocked');
const npcOwned = structuredClone(baseSession);
npcOwned.entityStates.stock.location = '';
npcOwned.entityStates.keeper.inventory = [{ id: 'stock', name: 'Clay cup', quantity: 3 }];
assert.equal(outcome(execute(plan('stock', 'workroom', 'player'), npcOwned)), 'blocked');

const npcTake = execute(plan('stock', 'workroom', 'keeper'), unknownAnchor);
assert.equal(outcome(npcTake), 'succeeded');
assert.equal(npcTake.working.prepare().session.entityStates.keeper.inventory.length, 1);

const ambiguousWorld = structuredClone(world);
ambiguousWorld.entities.push({ id: 'second_cup', name: 'Clay cup',
    type: 'item', locationId: 'workroom' });
const ambiguous = intent.validate({ protocol: 'resolved_intent_v1', steps: [{
    source_quote: 'Take a clay cup.', kind: 'transfer', operation: 'take',
    item_id: 'Clay cup' }] }, { input: 'Take a clay cup.',
    references: ambiguousWorld.entities, currentLocationId: 'workroom' });
assert(ambiguous.errors.some(error => error.reason === 'ambiguous_intent_item'));

const reloaded = JSON.parse(JSON.stringify(confirmedState));
assert.equal(reloaded.session.inventory[0].id, split.id);
const failedAgain = execute(plan('stock', 'workroom', 'player', 'shelf'),
    reloaded.session, reloaded.world);
assert.equal(outcome(failedAgain), 'blocked');
assert.equal(failedAgain.working.prepare().session.entityStates.stock.quantity, 2);
console.log('PASS source anchors: confirmed, unknown, conflicting, remote, NPC ownership, ambiguity, split, reload and rollback');
