const assert = require('node:assert/strict');
const { create } = require('../ui/story-summary.js');

const session = { id: 'session-one', messages: [
    { id: 'm1', role: 'user', content: 'Hello' },
    { id: 'm2', role: 'assistant', content: 'Hi' }
] };
const state = { view: 'chat', activeCharId: 'char-one', activePersonaId: 'wrong-global',
    characters: [{ id: 'char-one', name: 'Character', model: 'test-model' }], globalSettings: {} };
let confirm, inserted;
const originalFetch = global.fetch;
global.fetch = async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: 'Summary' } }] }) });
(async () => {
    try {
        const summary = create({ state, getSessionForOwner: () => session,
            chatPersona: () => ({ id: 'session-persona' }),
            showToast: () => {}, showConfirmModal: (_title, _body, action) => { confirm = action; },
            apiBase: () => 'https://test.invalid', authHeaders: () => ({}),
            summaryToMemoryRecords: text => [{ text }], ensureChatContinuity: () => ({ id: 'continuity-one' }),
            upsertContinuityMemoryRecords: (_continuity, _records, options) => { inserted = options; return []; },
            saveState: async () => {} });
        await summary.summarizeStory();
        assert.equal(typeof confirm, 'function');
        await confirm();
        assert.equal(inserted.personaId, 'session-persona');
        assert.equal(inserted.sourceSessionId, 'session-one');
        console.log('Passed summary ownership by session persona.');
    } finally { global.fetch = originalFetch; }
})().catch(error => { console.error(error); process.exitCode = 1; });
