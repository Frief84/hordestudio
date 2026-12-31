const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validateWorld } = require('./validateWorld.js');
const { previewAuthoredSceneItems, countItemStock } =
    require('../linked-world-actions.js');

const fixturePath = path.join(__dirname, 'fixtures', 'world_engine_regression_fixture.horde_world');
const world = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));

test('regression fixture imports through the production world validator', () => {
    const validated = validateWorld(world, 'world_engine_regression_fixture.horde_world');
    assert.equal(validated.id, 'world_engine_regression_fixture');
    assert.equal(validated.name, 'World Engine Regression Fixture');
});

test('regression fixture preserves the private world structure without private identities', () => {
    assert.equal(world.locations.length, 11);
    assert.equal(world.entities.filter(entity => entity.type === 'npc').length, 4);
    assert.equal(world.entities.filter(entity => entity.type === 'item').length, 28);
    assert.deepEqual(world.mediaAssets, []);
    assert.ok(!JSON.stringify(world).includes('$livMedia'));
    for (const npc of world.entities.filter(entity => entity.type === 'npc')) {
        assert.ok(!npc.visuals?.portraitAssetId, `${npc.id} must not carry a portrait`);
        assert.match(npc.description, /(\d{2})-year-old|\b\d{2},/, `${npc.id} must state an adult age`);
    }
});

test('regression fixture regenerates the pair-of-handcuffs stock from the antechamber claim', () => {
    const room = world.locations.find(location => location.id === 'fixture_loc_01');
    assert.ok(room);
    const session = { id: 'fixture_test', playerLocation: room.id, inventory: [],
        entityStates: {}, sceneItemSeeds: {}, history: [], turnEvents: [], turnCount: 1 };
    const preview = previewAuthoredSceneItems(world, session, room.id);
    assert.ok(preview);
    const stock = preview.world.entities.find(entity => entity.sceneOrigin === room.id
        && entity.name === 'pair of handcuffs');
    assert.ok(stock);
    assert.equal(preview.session.entityStates[stock.id].quantity, 3);
    assert.equal(stock.startLocation, room.id);
    assert.equal(countItemStock(preview.world, preview.session, room.id, stock.id).quantity, 3);
});
