'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const intent = require('../worlds/resolved-intent');
const source = fs.readFileSync(require('node:path').join(__dirname, '..', 'app.js'), 'utf8');
const section = source.slice(source.indexOf('function worldPersistenceManifest('),
    source.indexOf('async function verifyWorldPersisted('));
const context = vm.createContext({ TextDecoder, safeJsonClone: value => JSON.parse(JSON.stringify(value)),
    worldSchemaVersion: world => world.schemaVersion || 0, WORLD_SCHEMA_VERSION: 4,
    ensureWorldDoorIds: world => { world.locations[0].exits[0] = {
        text: world.locations[0].exits[0], doorId: 'generated-door' }; } });
vm.runInContext(section, context);
const legacy = { locations: [{ exits: ['back to Smith House'] }], mediaAssets: [] };
const manifest = context.worldPersistenceManifest(legacy);
assert.equal(legacy.locations[0].exits[0], 'back to Smith House');
assert.equal(manifest.locations[0].exits[0], 'back to Smith House');
const current = { ...legacy, schemaVersion: 4 };
const currentManifest = context.worldPersistenceManifest(current);
assert.equal(current.locations[0].exits[0], 'back to Smith House');
assert.equal(currentManifest.locations[0].exits[0].doorId, 'generated-door');
const generated = { locations: Array.from({ length: 5 }, (_, n) => ({ id: `place_${n}` })),
    entities: Array.from({ length: 5 }, (_, n) => ({ id: `npc_${n}`, type: 'npc',
        locationId: `place_${n}` })) };
const normalized = context.normalizeBuilderEntityLocations(generated);
assert.deepEqual(Array.from(normalized.entities, item => item.startLocation),
    generated.locations.map(item => item.id));
assert.equal(generated.entities[0].startLocation, undefined);
assert.throws(() => context.normalizeBuilderEntityLocations({ ...generated,
    entities: [{ type: 'npc', name: 'bad', locationId: 'missing' }] }), /unknown startLocation/);
const events = ['{"choices":[{"delta":{"content":"A"}}]}',
    '{"choices":[{"delta":{"content":"é\\nB"}}]}'];
const wire = new TextEncoder().encode(events.map(event => `data: ${event}\r\n\r\n`).join('')
    + 'data: [DONE]\r\n\r\n');
for (let split = 1; split < wire.length; split++) {
    const received = [];
    const parser = context.createBuilderSseParser(value => received.push(JSON.parse(value)
        .choices[0].delta.content));
    parser.write(wire.slice(0, split));
    parser.write(wire.slice(split));
    parser.finish();
    assert.deepEqual(received, ['A', 'é\nB'], `split at ${split}`);
    assert.equal(parser.finished, true);
}
console.log('PASS manifest isolation, five NPC positions, invalid reference, SSE at every byte split');
const transfer = item_id => ({ protocol: 'resolved_intent_v1', steps: [{
    source_quote: 'Nimm das Beil', kind: 'transfer', operation: 'take', item_id }] });
const itemReferences = [{ id: 'axe_1', type: 'item', name: 'Axt', aliases: ['Beil'] }];
const byAlias = intent.validate(transfer('Beil'), { input: 'Nimm das Beil', references: itemReferences });
assert.equal(byAlias.ok, true);
assert.equal(byAlias.intent.steps[0].item_id, 'axe_1');
const ambiguous = intent.validate(transfer('Beil'), { input: 'Nimm das Beil',
    references: [...itemReferences, { id: 'axe_2', type: 'item', name: 'Zweite Axt', aliases: ['Beil'] }] });
assert.equal(ambiguous.ok, false);
assert.equal(ambiguous.errors[0].reason, 'ambiguous_intent_item');
console.log('PASS explicit item alias resolves to ID; ambiguous alias rejects');
