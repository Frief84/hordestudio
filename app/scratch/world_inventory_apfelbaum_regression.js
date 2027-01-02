'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const semantic = require('../worlds/contextual-object-resolution');
const { executeLinkedActions } = require('../worlds/linked-world-actions');

const source = process.env.HORDE_APPLE_WORLD_EXPORT
    || path.join(process.env.USERPROFILE || '', 'Downloads', 'Haus_am_Apfelbaum.horde_world');
if (!fs.existsSync(source)) {
    console.log('SKIP Apfelbaum export not available; set HORDE_APPLE_WORLD_EXPORT');
    process.exit(0);
}
const world = JSON.parse(fs.readFileSync(source, 'utf8'));
const place = world.locations.find(item => item.id === 'loc_kueche');
assert(place?.description.includes('Tassen'));
const session = { id: 'apfelbaum_isolated_inventory_test',
    playerLocation: place.id, inventory: [], turnCount: 1,
    entityStates: {}, sceneItemSeeds: {}, history: [], turnEvents: [] };
const input = 'Ich nehme eine Tasse.';
const assessment = { source_quote: input, name: 'Tasse', concept_key: 'cup',
    classification: 'established', kind: 'item', operation: 'take',
    place_fit: 'strong', technology_level: 0, supernatural: false,
    special: false, desired_state: '', evidence_id: `author_location_${place.id}`,
    evidence_quote: place.description, evidence_relation: 'direct',
    evidence_term: 'Tassen', rule_id: '', response: '' };
const decision = semantic.resolve(assessment, { input, target: 'Tasse', world,
    session, locationId: place.id });
assert.equal(decision.status, 'established');
const id = decision.objectId;
const action = (actionId, request, effects, events) => ({
    actions: [{ action_id: actionId, kind: 'physical', status: 'resolved',
        request, response_id: `${actionId}_passage`, action_effects: effects }],
    events: events.map((event, index) => ({ id: `${actionId}_event_${index}`,
        action_id: actionId, passage_id: `${actionId}_passage`,
        status: 'completed', actor_id: 'player', ...event })),
    narrative: [{ id: `${actionId}_passage`, action_id: actionId,
        text: request }] });
const take = executeLinkedActions(action('take', input, {
    contextual_object_introduce: [{ id, name: 'Tasse', location_id: place.id,
        actor_id: 'player', kind: 'item', state_family: 'none' }],
    item_transfer: [{ actor_id: 'player', item_id: id,
        from_id: place.id, to_id: 'player' }]
}, [{ type: 'discovery', target_id: id, item: 'Tasse' },
    { type: 'inventory', action: 'take', item: 'Tasse' }]),
world, session, { contextualObjectAuthorizations: new Map([[id, {
    proposal: assessment, input, target: 'Tasse', locationId: place.id }]]),
    requireEffectWitnesses: true });
assert(take.ok, JSON.stringify(take.errors));
const held = structuredClone(take.working.prepare());
assert.equal(held.session.inventory[0].id, id);
assert.equal(held.world.entities.filter(item => item.id === id).length, 1);
const drop = executeLinkedActions(action('drop', 'Ich stelle die Tasse ab.', {
    item_transfer: [{ actor_id: 'player', item_id: id,
        from_id: 'player', to_id: place.id }]
}, [{ type: 'inventory', action: 'drop', item: 'Tasse' }]),
held.world, held.session, { requireEffectWitnesses: true });
assert(drop.ok, JSON.stringify(drop.errors));
const reloaded = JSON.parse(JSON.stringify(drop.working.prepare()));
assert.equal(reloaded.session.inventory.length, 0);
assert.equal(reloaded.session.entityStates[id].location, place.id);
assert.equal(reloaded.world.entities.filter(item => item.id === id).length, 1);
assert.equal(semantic.resolve(assessment, { input, target: 'Tasse',
    world: reloaded.world, session: reloaded.session,
    locationId: place.id }).objectId, id);
console.log('PASS isolated Apfelbaum cup: prose evidence, legacy disabled inventory, pickup, drop, reload, stable ID');
