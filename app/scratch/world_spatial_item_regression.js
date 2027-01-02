'use strict';
const assert = require('node:assert/strict');
const { executeLinkedActions } = require('../worlds/linked-world-actions');
const intent = require('../worlds/resolved-intent');
const goals = require('../worlds/npc-goal-actions');

const world = { id: 'spatial_test', gameRules: { modules: { inventory: true } },
    locations: [{ id: 'kitchen', name: 'Kitchen', exits: [{ targetLocationId: 'lounge' }] },
        { id: 'lounge', name: 'Lounge', exits: [{ targetLocationId: 'kitchen' }] }],
    entities: [
        { id: 'cup', name: 'Cup', aliases: ['Tasse'], type: 'item', locationId: 'kitchen' },
        { id: 'table', name: 'Table', aliases: ['Tisch'], type: 'object', locationId: 'kitchen' },
        { id: 'counter', name: 'Counter', aliases: ['Anrichte'], type: 'object', locationId: 'kitchen' },
        { id: 'shelf', name: 'Shelf', aliases: ['Regal'], type: 'object', locationId: 'lounge' },
        { id: 'elif', name: 'Elif', type: 'npc' },
        { id: 'jonas', name: 'Jonas', type: 'npc' }
    ] };
const session = { id: 'save_test', playerLocation: 'kitchen', inventory: [],
    entityStates: { cup: { location: 'kitchen', quantity: 3,
        anchorId: 'table', spatialRelation: 'on' },
    elif: { location: 'kitchen', inventory: [], goal: 'move the cup', goalStatus: 'active' },
    jonas: { location: 'kitchen', inventory: [] } },
    sceneItemSeeds: {}, worldStateVersion: 0 };
const run = (state, actionId, actor, transfer) => executeLinkedActions({
    actions: [{ action_id: actionId, request: actionId, kind: 'physical',
        status: 'resolved', response_id: `${actionId}_p`,
        action_effects: { item_transfer: [transfer] } }],
    narrative: [{ id: `${actionId}_p`, action_id: actionId, text: actionId }],
    events: [{ id: `${actionId}_e`, action_id: actionId,
        passage_id: `${actionId}_p`, type: 'inventory', status: 'completed',
        actor_id: actor, action: 'place', item: transfer.item_id }]
}, state.world, state.session, { requireEffectWitnesses: true,
    worldModules: state.world.gameRules.modules });
const saved = result => structuredClone(result.working.prepare());

const compoundStock = executeLinkedActions({ actions: [
    { action_id: 'take_one', request: 'Take one cup from the table',
        kind: 'physical', status: 'resolved', response_id: 'take_one_p',
        action_effects: { item_transfer: [{ actor_id: 'player', item_id: 'cup',
            from_id: 'kitchen', to_id: 'player', quantity: 1,
            from_anchor_id: 'table' }] } },
    { action_id: 'place_one', request: 'Place it on the counter',
        kind: 'physical', status: 'resolved', response_id: 'place_one_p',
        action_effects: { item_transfer: [{ actor_id: 'player', item_id: 'cup',
            from_id: 'player', to_id: 'kitchen', quantity: 1,
            anchor_id: 'counter', relation: 'on' }] } }
], narrative: [
    { id: 'take_one_p', action_id: 'take_one', text: 'Take one cup.' },
    { id: 'place_one_p', action_id: 'place_one', text: 'Place it.' }
], events: [
    { id: 'take_one_e', action_id: 'take_one', passage_id: 'take_one_p',
        type: 'inventory', status: 'completed', actor_id: 'player',
        action: 'take', item: 'Cup' },
    { id: 'place_one_e', action_id: 'place_one', passage_id: 'place_one_p',
        type: 'inventory', status: 'completed', actor_id: 'player',
        action: 'drop', item: 'Cup' }
] }, world, session, { requireEffectWitnesses: true,
    worldModules: world.gameRules.modules });
assert(compoundStock.ok, JSON.stringify(compoundStock.errors));
assert.equal(compoundStock.outcomes.get('take_one'), 'succeeded');
assert.equal(compoundStock.outcomes.get('place_one'), 'succeeded');
const compoundSaved = saved(compoundStock);
assert.equal(compoundSaved.session.entityStates.cup.quantity, 2);
assert.equal(compoundSaved.session.entityStates.cup.anchorId, 'table');
const placedUnit = compoundSaved.world.entities.find(entity =>
    entity.splitFromId === 'cup');
assert(placedUnit && compoundSaved.session.entityStates[placedUnit.id].anchorId === 'counter');
assert.equal(compoundSaved.session.inventory.length, 0);
assert.equal(compoundStock.confirmedEffects[1].resolved_item_id, placedUnit.id);
const ambiguousStock = structuredClone({ world, session });
ambiguousStock.session.entityStates.cup.quantity = 1;
ambiguousStock.session.inventory = ['cup_2', 'cup_3'].map(id =>
    ({ id, name: 'Cup', quantity: 1 }));
for (const held of ambiguousStock.session.inventory) {
    ambiguousStock.world.entities.push({ ...structuredClone(world.entities[0]),
        id: held.id, splitFromId: 'cup' });
    ambiguousStock.session.entityStates[held.id] = { location: '', quantity: 1 };
}
const ambiguousFollowUp = run(ambiguousStock, 'ambiguous_follow_up', 'player',
    { actor_id: 'player', item_id: 'cup', from_id: 'player', to_id: 'kitchen',
        anchor_id: 'counter', relation: 'on' });
assert.equal(ambiguousFollowUp.outcomes.get('ambiguous_follow_up'), 'blocked');

const refs = world.entities.map(entity => ({ ...entity }));
for (const [input, itemName, anchorName] of [
    ['Ich stelle eine Tasse auf die Anrichte.', 'Tasse', 'Anrichte'],
    ['I place a cup on the counter.', 'Cup', 'Counter']
]) {
    const checked = intent.validate({ protocol: 'resolved_intent_v1', steps: [{
        source_quote: input, kind: 'transfer', operation: 'move',
        item_id: itemName, anchor_id: anchorName, relation: 'on' }] },
    { input, references: refs });
    assert(checked.ok, JSON.stringify(checked.errors));
    assert.equal(checked.intent.steps[0].item_id, 'cup');
    assert.equal(checked.intent.steps[0].anchor_id, 'counter');
}
let state = { world, session };
let result = run(state, 'reposition', 'player', { actor_id: 'player', item_id: 'cup',
    from_id: 'kitchen', to_id: 'kitchen', from_anchor_id: 'table',
    anchor_id: 'counter', relation: 'on' });
assert(result.ok, JSON.stringify(result.errors));
assert.equal(result.outcomes.get('reposition'), 'succeeded');
assert.equal(result.confirmedEffects[0].resolved_item_id, 'cup');
assert.equal(result.confirmedEffects[0].item_state_before.anchorId, 'table');
assert.equal(result.confirmedEffects[0].split_instances.length, 1);
state = saved(result);
assert.equal(state.session.entityStates.cup.quantity, 2);
assert.equal(state.session.entityStates.cup.anchorId, 'table');
const moved = state.world.entities.find(entity => entity.splitFromId === 'cup');
assert(moved && moved.id !== 'cup');
assert.equal(state.session.entityStates[moved.id].anchorId, 'counter');
assert.equal(state.session.entityStates[moved.id].quantity, 1);
assert.equal(state.session.inventory.length, 0);
for (const [input, anchor, expected] of [
    ['I place the cup on the table.', 'Table', 'table'],
    ['Ich stelle die Tasse auf die Anrichte.', 'Anrichte', 'counter']
]) {
    const checked = intent.validate({ protocol: 'resolved_intent_v1', steps: [{
        source_quote: input, kind: 'transfer', operation: 'move',
        item_id: moved.id, anchor_id: anchor }] }, { input,
        references: [...state.world.entities] });
    assert(checked.ok, JSON.stringify(checked.errors));
    result = run(state, `language_${expected}`, 'player', { actor_id: 'player',
        item_id: checked.intent.steps[0].item_id, from_id: 'kitchen',
        to_id: 'kitchen', anchor_id: checked.intent.steps[0].anchor_id });
    assert(result.ok, JSON.stringify(result.errors));
    state = saved(result);
    assert.equal(state.session.entityStates[moved.id].anchorId, expected);
    assert.equal(state.session.entityStates.cup.quantity, 2);
}
result = run(state, 'wrong_origin', 'player', { actor_id: 'player',
    item_id: moved.id, from_id: 'kitchen', to_id: 'player',
    from_anchor_id: 'table' });
assert.equal(result.outcomes.get('wrong_origin'), 'blocked');
result = run(state, 'take_from_counter', 'player', { actor_id: 'player',
    item_id: moved.id, from_id: 'kitchen', to_id: 'player',
    from_anchor_id: 'counter' });
assert(result.ok, JSON.stringify(result.errors));
state = saved(result);
assert.equal(state.session.inventory[0].id, moved.id);
result = run(state, 'replace_on_counter', 'player', { actor_id: 'player',
    item_id: moved.id, from_id: 'player', to_id: 'kitchen',
    anchor_id: 'counter' });
assert(result.ok, JSON.stringify(result.errors));
state = saved(result);
assert(goals.npcGoalOptions(world.entities.find(e => e.id === 'elif'),
    state.world, state.session).some(option => option.effect.type === 'item_transfer'
    && option.effect.payload.anchor_id === 'table'));

const npcPickup = goals.executeNpcGoalStep(world.entities.find(e => e.id === 'elif'), {
    label: 'take cup', effect: { type: 'item_transfer', payload: {
        actor_id: 'elif', item_id: moved.id, from_id: 'kitchen', to_id: 'elif' } }
}, state.world, state.session);
assert(npcPickup.ok, JSON.stringify(npcPickup));
state = structuredClone(npcPickup.candidate);
assert.equal(state.session.entityStates.elif.inventory[0].id, moved.id);
assert.equal(state.session.entityStates[moved.id].location, '');
const npcChoices = goals.npcGoalOptions(world.entities.find(e => e.id === 'elif'),
    state.world, state.session);
assert(npcChoices.some(option => option.effect.payload.from_id === 'elif'
    && option.effect.payload.to_id === 'jonas'));
assert(npcChoices.some(option => option.effect.payload.from_id === 'elif'
    && option.effect.payload.anchor_id === 'counter'));
result = run(state, 'contested', 'player', { actor_id: 'player', item_id: moved.id,
    from_id: 'kitchen', to_id: 'player' });
assert.equal(result.outcomes.get('contested'), 'blocked');

result = run(state, 'handoff', 'elif', { actor_id: 'elif', item_id: moved.id,
    from_id: 'elif', to_id: 'jonas' });
assert(result.ok, JSON.stringify(result.errors));
assert.equal(result.confirmedEffects[0].actor_id, 'elif');
assert.equal(result.confirmedEffects[0].source, 'npc');
state = saved(result);
assert.equal(state.session.entityStates.jonas.inventory[0].id, moved.id);
assert.equal(state.session.entityStates.elif.inventory.length, 0);

result = run(state, 'return', 'jonas', { actor_id: 'jonas', item_id: moved.id,
    from_id: 'jonas', to_id: 'elif' });
assert(result.ok, JSON.stringify(result.errors));
state = saved(result);
const travel = executeLinkedActions({ actions: [{ action_id: 'travel', request: 'travel',
    kind: 'physical', status: 'resolved', action_effects: { actor_move: [{
        actor_id: 'elif', to_location_id: 'lounge' }] } }], events: [], narrative: [] },
state.world, state.session);
assert(travel.ok, JSON.stringify(travel.errors));
state = saved(travel);
result = run(state, 'place', 'elif', { actor_id: 'elif', item_id: moved.id,
    from_id: 'elif', to_id: 'lounge', anchor_id: 'shelf', relation: 'on' });
assert(result.ok, JSON.stringify(result.errors));
state = saved(result);
assert.equal(state.session.entityStates[moved.id].location, 'lounge');
assert.equal(state.session.entityStates[moved.id].anchorId, 'shelf');
assert.equal(state.session.entityStates.elif.inventory.length, 0);
assert.equal(state.session.entityStates.cup.quantity, 2);
const reload = structuredClone(state);
assert.equal(reload.session.entityStates[moved.id].anchorId, 'shelf');

const emptySuccess = executeLinkedActions({ actions: [{ action_id: 'empty',
    request: 'continue', kind: 'physical', status: 'resolved', response_id: 'empty_p',
    action_effects: {} }], narrative: [{ id: 'empty_p', action_id: 'empty',
    text: 'The cup moves.' }], events: [{ id: 'empty_e', type: 'interaction',
    action_id: 'empty', passage_id: 'empty_p', actor_id: 'player',
    status: 'completed' }] }, reload.world, reload.session);
assert(!emptySuccess.ok, 'a continue interaction cannot prove a physical move');
const unprovedMove = executeLinkedActions({ actions: [{ action_id: 'claimed',
    request: 'move the cup', kind: 'physical', status: 'resolved',
    response_id: 'claimed_p', action_effects: {} }],
    narrative: [{ id: 'claimed_p', action_id: 'claimed', text: 'It moves.' }],
    events: [{ id: 'claimed_e', type: 'interaction', action_id: 'claimed',
        passage_id: 'claimed_p', actor_id: 'player', status: 'completed' }] },
reload.world, reload.session, { requiredItemEffects: [{ request: 'move the cup',
    type: 'item_transfer' }] });
assert(!unprovedMove.ok, 'a typed transfer intent needs a changed item effect');
for (const [request, type] of [
    ['move the cup', 'item_transfer'],
    ['open the latch', 'interactable_transition'],
    ['put on the coat', 'outfit_set']
]) {
    const claimed = executeLinkedActions({ actions: [{ action_id: 'claimed_action',
        request, kind: 'physical', status: 'resolved', response_id: 'claimed_passage',
        action_effects: {} }], narrative: [{ id: 'claimed_passage',
        action_id: 'claimed_action', text: 'The action succeeds.' }],
    events: [{ id: 'claimed_event', action_id: 'claimed_action',
        passage_id: 'claimed_passage', type: 'activity', actor_id: 'player',
        status: 'completed', activity: request }] }, reload.world, reload.session,
    { requiredActionEffects: [{ request, type }] });
    assert(!claimed.ok, `${type} cannot be replaced by an activity event`);
    assert(claimed.errors?.some(error => ['unverified_item_effect',
        'unverified_action_effect'].includes(error.reason)), JSON.stringify(claimed.errors));
}
const failedChain = executeLinkedActions({ actions: [{ action_id: 'first',
    request: 'move item', kind: 'physical', status: 'resolved',
    action_effects: { item_transfer: [{ actor_id: 'player', item_id: 'cup',
        from_id: 'kitchen', to_id: 'kitchen', anchor_id: 'missing' }] } },
    { action_id: 'later', request: 'then take it', kind: 'physical',
        status: 'resolved', depends_on: [{ action_id: 'first', outcome: 'succeeded' }],
        action_effects: { item_transfer: [{ actor_id: 'player', item_id: 'cup',
            from_id: 'kitchen', to_id: 'player' }] } }],
    narrative: [], events: [] }, reload.world, reload.session);
assert.equal(failedChain.outcomes.get('first'), 'blocked');
assert.equal(failedChain.outcomes.get('later'), 'skipped');
assert.equal(reload.session.entityStates.cup.quantity, 2);

result = run(reload, 'remote_take', 'player', { actor_id: 'player', item_id: moved.id,
    from_id: 'lounge', to_id: 'player' });
assert.equal(result.outcomes.get('remote_take'), 'blocked');
assert.equal(reload.session.entityStates[moved.id].anchorId, 'shelf');
const disabled = structuredClone(reload);
disabled.world.gameRules.modules.inventory = false;
result = run(disabled, 'disabled', 'elif', { actor_id: 'elif', item_id: moved.id,
    from_id: 'lounge', to_id: 'elif' });
assert.equal(result.ok, true, JSON.stringify(result.errors));
assert.equal(result.working.prepare().session.entityStates.elif.inventory[0].id, moved.id);
console.log('PASS spatial item identity, DE/EN intent, NPC transfer and travel, reload, reachability, legacy inventory flag');
