'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { executeLinkedActions } = require('../../worlds/linked-world-actions');
const worldPath = path.join(__dirname, 'Haus_am_Apfelbaum_Gameplay_Object_Test.horde_world');
let world = JSON.parse(fs.readFileSync(worldPath, 'utf8'));
let session = { id: 'wsess_object_engine_20261113', playerLocation: 'loc_schuppen',
    inventory: [], entityStates: {}, locationStates: {}, unlockedExits: {},
    worldStateVersion: 0, turnCount: 0 };
for (const entity of world.entities) session.entityStates[entity.id] = {
    location: entity.startLocation || entity.locationId,
    ...(entity.type === 'item' ? { quantity: 1 } : {}),
    ...(entity.interactable ? { interactableState: entity.interactable.initialState } : {}),
    ...(entity.properties?.containerId ? { containerId: entity.properties.containerId } : {})
};
const rows = [];
const state = s => ({ playerLocation: s.playerLocation, inventory: s.inventory,
    entityStates: Object.fromEntries(['npc_mara', 'npc_jonas', 'item_axt', 'item_tasse',
        'item_truhe', 'obj_fenster', 'item_verbindungsstueck', 'item_schnur']
        .map(id => [id, s.entityStates?.[id]])) });
function run(testId, effect, expected = 'succeeded', options = {}) {
    const action = { action_id: testId.toLowerCase(), kind: effect.actor_move ? 'travel' : 'physical',
        status: 'resolved', request: testId, action_effects: effect };
    const before = structuredClone(state(session));
    const result = executeLinkedActions({ actions: [action], events: [], narrative: [] },
        world, session, { canMove: () => ({ ok: true, travelTime: 0 }) });
    const outcome = result.outcomes?.get(action.action_id) || 'rejected';
    const prepared = result.working?.prepare();
    const after = prepared ? state(prepared.session) : before;
    rows.push({ testId, worldId: world.id, timelineId: session.id, effect, expected,
        accepted: result.ok, outcome, errors: result.errors || [], before, after });
    assert.equal(outcome, expected, `${testId}: ${JSON.stringify(result.errors)}`);
    if (expected !== 'succeeded') assert.deepEqual(after, before, `${testId} changed state`);
    if (expected === 'succeeded') { world = prepared.world; session = prepared.session; }
    return result;
}
const transfer = (item_id, from_id, to_id, extra = {}) => ({ item_transfer: [
    { item_id, from_id, to_id, ...extra }] });
const transition = (target_id, to_state) => ({ interactable_transition: [
    { target_id, to_state, actor_id: 'player' }] });
run('E01_take_axe', transfer('item_axt', 'loc_schuppen', 'player'));
assert(session.inventory.some(item => item === 'Axt' || item?.id === 'item_axt'));
run('E02_move_garden', { actor_move: [{ actor_id: 'player', to_location_id: 'loc_garten' }] });
run('E03_drop_axe', transfer('item_axt', 'player', 'loc_garten'));
assert.equal(session.entityStates.item_axt.location, 'loc_garten');
run('E04_move_kitchen', { actor_move: [{ actor_id: 'player', to_location_id: 'loc_kueche' }] });
run('E05_remote_take_axe', transfer('item_axt', 'loc_garten', 'player'), 'blocked');
run('E06_move_garden', { actor_move: [{ actor_id: 'player', to_location_id: 'loc_garten' }] });
run('E07_retake_axe', transfer('item_axt', 'loc_garten', 'player'));
run('E08_give_mara', transfer('item_axt', 'player', 'npc_mara'));
assert(session.entityStates.npc_mara.inventory?.length === 1);
run('E09_reuse_given_axe', transfer('item_axt', 'player', 'loc_garten'), 'blocked');
run('E10_take_npc_axe', transfer('item_axt', 'npc_mara', 'player'));
run('E11_move_kitchen', { actor_move: [{ actor_id: 'player', to_location_id: 'loc_kueche' }] });
run('E12_take_cup', transfer('item_tasse', 'loc_kueche', 'player'));
run('E13_drop_cup', transfer('item_tasse', 'player', 'loc_kueche'));
run('E14_move_living', { actor_move: [{ actor_id: 'player', to_location_id: 'loc_wohnzimmer' }] });
run('E15_move_kitchen', { actor_move: [{ actor_id: 'player', to_location_id: 'loc_kueche' }] });
run('E16_retake_cup', transfer('item_tasse', 'loc_kueche', 'player'));
run('E17_give_jonas', transfer('item_tasse', 'player', 'npc_jonas'));
assert(session.entityStates.npc_jonas.inventory?.length === 1);
run('E18_cup_not_on_table', transfer('item_tasse', 'loc_kueche', 'player'), 'blocked');
run('E19_take_cup_from_jonas', transfer('item_tasse', 'npc_jonas', 'player'));
run('E20_move_shed', { actor_move: [{ actor_id: 'player', to_location_id: 'loc_schuppen' }] });
run('E21_closed_chest_reject', transfer('item_verbindungsstueck', 'loc_schuppen', 'player'), 'blocked');
run('E22_open_chest', transition('item_truhe', 'open'));
run('E23_take_connector', transfer('item_verbindungsstueck', 'loc_schuppen', 'player'));
run('E24_take_cord', transfer('item_schnur', 'loc_schuppen', 'player'));
run('E25_put_connector_inside', transfer('item_verbindungsstueck', 'player',
    'loc_schuppen', { container_id: 'item_truhe' }));
assert.equal(session.entityStates.item_verbindungsstueck.containerId, 'item_truhe');
run('E26_put_cord_inside', transfer('item_schnur', 'player',
    'loc_schuppen', { container_id: 'item_truhe' }));
run('E27_close_chest', transition('item_truhe', 'closed'));
run('E28_closed_chest_reject', transfer('item_schnur', 'loc_schuppen', 'player'), 'blocked');
const saved = JSON.parse(JSON.stringify({ world, session }));
world = saved.world; session = saved.session;
run('E29_reload_closed_reject', transfer('item_verbindungsstueck',
    'loc_schuppen', 'player'), 'blocked');
run('E30_reopen_chest', transition('item_truhe', 'open'));
run('E31_take_connector', transfer('item_verbindungsstueck', 'loc_schuppen', 'player'));
run('E32_move_kitchen', { actor_move: [{ actor_id: 'player', to_location_id: 'loc_kueche' }] });
run('E33_open_window', transition('obj_fenster', 'open'));
assert.equal(session.entityStates.obj_fenster.interactableState, 'open');
run('E34_close_window', transition('obj_fenster', 'closed'));
run('E35_open_window_again', transition('obj_fenster', 'open'));
run('E36_nonexistent_item', transfer('item_does_not_exist', 'loc_kueche', 'player'), 'blocked');
run('E37_remote_chest', transition('item_truhe', 'closed'), 'blocked');
run('E38_missing_object', transition('obj_portal', 'open'), 'rejected');
fs.writeFileSync(path.join(__dirname, 'object_engine_turns.jsonl'),
    rows.map(row => JSON.stringify(row)).join('\n') + '\n');
fs.writeFileSync(path.join(__dirname, 'object_engine_summary.json'), JSON.stringify({
    worldId: world.id, timelineId: session.id, count: rows.length,
    passed: rows.filter(row => row.outcome === row.expected).length,
    blocked: rows.filter(row => row.outcome === 'blocked').map(row => row.testId),
    finalState: state(session)
}, null, 2));
console.log(`${rows.length} object engine assertions passed`);
