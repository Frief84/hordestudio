'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const shape = require('../infrastructure/transfer/shape-validation');
const plain = value => value !== null && typeof value === 'object'
    && !Array.isArray(value);
const editor = require('../worlds/app/editor/definition').create({
    requirePlainObject: (value, label) => shape.requirePlainObject(value, label, plain),
    requireString: shape.requireString,
    requireSafeId: shape.requireSafeId,
    requireArray: shape.requireArray,
    validateLorebook: (value, label) => shape.validateLorebook(value, label, plain),
    safeJsonClone: value => JSON.parse(JSON.stringify(value)),
    WORLD_MEDIA_ASSET_LIMIT: 2000,
    WORLD_MEDIA_ASSET_BYTES_LIMIT: 2000000,
    WORLD_RULE_PROFILES: {}, WORLD_RULE_MODULE_KEYS: []
});
for (const name of ['npc-activity-world.json', 'npc-activity-needs-world.json',
    'npc-activity-multineed-world.json', 'npc-activity-multineed-world-v3.json',
    'npc-activity-delayed-door-world.json']) {
    const world = JSON.parse(fs.readFileSync(path.join(__dirname,
        '../worlds/tests/fixtures', name), 'utf8'));
    assert.equal(editor.validateWorldData(world, name).id, world.id);
    assert.equal(world.entities.filter(entity => entity.type === 'npc').length,
        name === 'npc-activity-delayed-door-world.json' ? 5 : 4);
    if (name.endsWith('v3.json')) assert.deepEqual(new Set(world.locations.flatMap(place =>
        (place.exits || []).map(exit => exit.lockState).filter(Boolean))),
    new Set(['open', 'closed', 'locked']));
}
console.log('PASS NPC activity worlds use World Studio import format');
