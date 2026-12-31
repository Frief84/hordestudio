'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { executeLinkedActions } = require('../../worlds/linked-world-actions');
const root = path.resolve(__dirname, '../..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const source = app.slice(app.indexOf('function normalizePlayerRulesState('),
    app.indexOf('function worldEquipmentModifiers('));
const context = vm.createContext({
    isPlainObject: value => !!value && typeof value === 'object' && !Array.isArray(value),
    normalizeWorldGameRules: () => ({ itemCatalog: [], equipmentSlots: [],
        modules: { health: false }, vitalStatId: '', zeroHpMode: 'fail_forward' })
});
context.window = context;
vm.runInContext(fs.readFileSync(path.join(root, 'worlds/rpg-mechanics.js'), 'utf8'), context);
vm.runInContext(source, context);
const world = JSON.parse(fs.readFileSync(path.join(__dirname,
    'Haus_am_Apfelbaum_Gameplay_Object_Test.horde_world'), 'utf8'));
function normalize(itemState, inventory = ['Axt'], npcInventory = []) {
    const session = { id: 'inventory_identity', playerLocation: 'loc_garten',
        inventory, entityStates: { item_axt: itemState,
            npc_mara: { location: 'loc_garten', inventory: npcInventory } } };
    context.normalizePlayerRulesState(world, session);
    return session;
}
const held = normalize({ quantity: 0, location: '' });
assert.equal(held.inventory[0].id, 'item_axt');
const drop = executeLinkedActions({ actions: [{ action_id: 'drop', kind: 'physical',
    status: 'resolved', request: 'Ich lege die Axt ab.', action_effects: {
        item_transfer: [{ item_id: 'item_axt', from_id: 'player', to_id: 'loc_garten' }]
    } }], events: [], narrative: [] }, world, held);
assert.equal(drop.outcomes.get('drop'), 'succeeded', JSON.stringify(drop.errors));
assert.equal(drop.working.getEntity('item_axt').state.location, 'loc_garten');
assert.equal(drop.working.getSession('inventory').length, 0);
const stillLoose = normalize({ quantity: 1, location: 'loc_schuppen' });
assert.notEqual(stillLoose.inventory[0].id, 'item_axt');
const npcHeld = normalize({ quantity: 0, location: '' }, ['Axt'], ['Axt']);
assert.notEqual(npcHeld.inventory[0].id, 'item_axt');
const duplicated = structuredClone(world);
duplicated.entities.push({ id: 'item_axt_2', type: 'item', name: 'Axt',
    startLocation: 'loc_schuppen' });
const ambiguous = { id: 'ambiguous', inventory: ['Axt'], entityStates: {
    item_axt: { quantity: 0, location: '' },
    item_axt_2: { quantity: 0, location: '' }
} };
context.normalizePlayerRulesState(duplicated, ambiguous);
assert(!['item_axt', 'item_axt_2'].includes(ambiguous.inventory[0].id));
const alreadyCanonical = normalize({ quantity: 0, location: '' },
    [{ id: 'item_axt', name: 'Axt', quantity: 1 }]);
assert.equal(alreadyCanonical.inventory[0].id, 'item_axt');
console.log('PASS registered item identity survives normalization and drop; ambiguous, loose and NPC-held stock stays unclaimed');
