'use strict';
const assert = require('node:assert/strict');
const intent = require('../../worlds/resolved-intent');
const references = [
    { id: 'item_verbindungsstueck', type: 'item', name: 'Verbindungsstück' },
    { id: 'item_truhe', type: 'item', name: 'Truhe', interactable: {
        initialState: 'open', transitions: [] } }
];
const input = 'Ich lege das Verbindungsstück in die Truhe.';
const raw = { protocol: 'resolved_intent_v1', steps: [{ source_quote: input,
    kind: 'transfer', item_id: 'item_verbindungsstueck', operation: 'give',
    recipient_id: 'item_truhe' }] };
const normalized = intent.normalizeProposal(raw, { input, references });
assert.equal(normalized.steps[0].operation, 'drop');
assert.equal(normalized.steps[0].recipient_id, undefined);
assert.equal(normalized.steps[0].container_id, 'item_truhe');
const checked = intent.validate(normalized, { input, references });
assert(checked.ok, JSON.stringify(checked.errors));
assert.equal(checked.intent.steps[0].container_id, 'item_truhe');
const byName = intent.validate({ protocol: 'resolved_intent_v1', steps: [{
    source_quote: input, kind: 'transfer', item_id: 'item_verbindungsstueck',
    operation: 'drop', container_id: 'Truhe'
}] }, { input, references });
assert(byName.ok);
assert.equal(byName.intent.steps[0].container_id, 'item_truhe');
const duplicate = intent.validate({ protocol: 'resolved_intent_v1', steps: [{
    source_quote: input, kind: 'transfer', item_id: 'item_verbindungsstueck',
    operation: 'drop', container_id: 'Truhe'
}] }, { input, references: [...references,
    { id: 'item_truhe_2', type: 'item', name: 'Truhe', interactable: { initialState: 'open' } }] });
assert.equal(duplicate.errors[0].reason, 'ambiguous_intent_container');
const missing = intent.validate({ protocol: 'resolved_intent_v1', steps: [{
    source_quote: input, kind: 'transfer', item_id: 'item_verbindungsstueck',
    operation: 'drop', container_id: 'item_missing'
}] }, { input, references });
assert.equal(missing.errors[0].reason, 'unknown_intent_container');
const invalidGive = intent.validate(raw, { input, references });
assert.equal(invalidGive.errors[0].reason, 'unknown_intent_recipient');
const schema = intent.schema();
const branches = schema.properties.steps.items.anyOf.filter(branch =>
    branch.properties.kind.const === 'transfer');
assert(branches.find(branch => branch.properties.operation.const === 'drop')
    .properties.container_id);
assert(!branches.find(branch => branch.properties.operation.const === 'give')
    .properties.container_id);
console.log('PASS container drop intent, safe give-to-container repair, ambiguous/unknown rejection');
