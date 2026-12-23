'use strict';
const assert = require('node:assert/strict');
const sessions = require('../chat/application/sessions.js');

async function run() {
    let timestamp = 2000000000000;
    Date.now = () => ++timestamp;
    const calls = [];
    const state = {
        activeCharId: 'char-a', activeRoomId: null,
        activeSessionId: {}, chats: { 'char-a': [{ role: 'user', content: 'legacy' }] },
        characters: [{ id: 'char-a', intro: 'Hello', alternateGreetings: ['Hello', 'Hi'] }]
    };
    let counter = 0;
    const ports = {
        state,
        document: { getElementById: () => ({ value: 'continue' }) },
        CHAT_MEMORY_VERSION: 3,
        getSessionForOwner: id => state.chats[id].find(s => s.id === state.activeSessionId[id]),
        continuityIdFor: () => `continuity-${++counter}`,
        ensureChatContinuity: (session, id) => {
            session.continuityId ||= `continuity-${++counter}`;
            return { id: session.continuityId, ownerId: id };
        },
        cloneChatContinuity: () => ({ id: `fork-${++counter}` }),
        ensureChatMessageIds: session => session.messages.forEach((m, i) => { m.id ||= `message-${i}`; }),
        newChatMemoryId: () => `message-${++counter}`,
        saveState: async () => calls.push('save'),
        renderChat: () => calls.push('render'),
        showToast: value => calls.push(value),
        prompt: () => '  Renamed  '
    };
    const api = sessions.create(ports);
    const legacy = api.getCurrentSession();
    assert.equal(legacy.messages[0].content, 'legacy');
    assert.equal(legacy.name, 'Default Session');
    assert.equal(state.activeSessionId['char-a'], legacy.id);
    assert.equal(legacy.messages[0].id, 'message-0');
    await api.createNewSession('continue');
    let current = api.getCurrentSession();
    assert.equal(current.continuityId, legacy.continuityId);
    assert.equal(current.messages[0].content, 'Hello');
    assert.deepEqual(current.messages[0].versions, ['Hello', 'Hi']);
    assert.deepEqual(calls.slice(0, 3), ['save', 'render', 'New session started · shared continuity']);
    await api.renameCurrentSession();
    assert.equal(current.name, 'Renamed');
    assert.deepEqual(calls.slice(3, 5), ['save', 'render']);
    await api.createNewSession('fork');
    current = api.getCurrentSession();
    assert.match(current.continuityId, /^fork-/);
    await api.createNewSession('fresh');
    current = api.getCurrentSession();
    assert.match(current.continuityId, /^continuity-/);
    assert.equal(current.memoryVersion, 3);
    state.activeCharId = null;
    state.activeRoomId = 'room-a';
    state.chats['room-a'] = [];
    await api.createNewSession('fresh');
    assert.deepEqual(api.getCurrentSession().messages, []);
    console.log('PASS Chat session legacy recovery, continuity modes, greeting, rename, save/render order and room creation');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
