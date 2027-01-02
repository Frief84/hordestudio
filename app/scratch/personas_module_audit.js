'use strict';
const assert = require('node:assert/strict');
const personas = require('../chat/personas/personas.js');
const { create } = personas;

const fields = new Map();
const field = id => {
    if (!fields.has(id)) fields.set(id, {
        value: '', dataset: {}, style: {}, innerHTML: '', children: [],
        classList: { add() {}, remove() {} }
    });
    return fields.get(id);
};
const document = { getElementById: field, activeElement: null };
const state = { personas: [], activePersonaId: null };
const api = create({ state, document, saveState: async () => {}, showToast: () => {},
    normalizeUploadedImage: async () => '', showConfirmModal: () => {},
    cssColor: value => value, cssUrl: value => value, escapeHTML: value => value });
assert.equal(personas.normalizePersona({ name: 'Direct' }).name, 'Direct');
assert.equal(personas.personaPromptText({ name: 'Direct' }), 'Name: Direct');

const normalized = api.normalizePersona({ id: 'alice', name: 'Alice', age: 24,
    pronouns: 'she/her', appearance: 'Tall', publicIdentity: 'Scholar', reputation: 'Reliable',
    text: 'Reads old maps', color: '#aabbcc', avatar: 'asset://alice', custom: true });
assert.equal(normalized.id, 'alice');
assert.equal(normalized.age, '24');
assert.equal(normalized.color, '#AABBCC');
assert.equal(normalized.avatar, 'asset://alice');
assert.equal(normalized.custom, true);
assert.equal(api.normalizePersona({ color: 'invalid' }).color, '#4A90E2');
assert.equal(api.normalizePersona({ name: 'x'.repeat(150) }).name.length, 120);
assert.equal(api.personaPromptText(normalized),
    'Name: Alice\nAge: 24\nPronouns: she/her\nVisible appearance: Tall\nPublic identity: Scholar\nReputation and what others may have heard: Reliable\nAdditional roleplay notes: Reads old maps');
assert.equal(api.personaPromptText(null), '');

state.personas.push(normalized);state.activePersonaId = normalized.id;
api.selectPersona('alice');
assert.equal(field('persona-edit-pane').dataset.id, 'alice');
assert.equal(field('persona-name').value, 'Alice');
assert.equal(field('persona-age').value, '24');
assert.equal(field('persona-color').value, '#AABBCC');
assert.match(field('persona-preview').innerHTML, /asset:\/\/alice/);
console.log('PASS Persona normalization, prompt content, record compatibility and selection');
