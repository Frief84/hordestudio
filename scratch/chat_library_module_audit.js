'use strict';
const assert = require('node:assert/strict');
const { create } = require('../chat/library/library-ui.js');

const elements = new Map();
const element = id => {
    if (!elements.has(id)) elements.set(id, {
        textContent: '', children: [], _innerHTML: '',
        get innerHTML() { return this._innerHTML; },
        set innerHTML(value) { this._innerHTML = value; this.children = []; },
        appendChild(child) { this.children.push(child); }
    });
    return elements.get(id);
};
const document = {
    getElementById: element,
    createElement() {
        return {
            className: '', innerHTML: '', handlers: {},
            querySelector(selector) {
                return this.handlers[selector] ||= {};
            }
        };
    }
};
const characters = [
    { id: 'b', name: 'Beta', tags: ['story'], model: 'local/model-b', lastUsedAt: 1 },
    { id: 'a', name: 'Alpha', tags: ['story', 'quiet'], model: 'local/model-a', lastUsedAt: 2 },
    { id: 'c', name: 'Gamma', tags: ['quiet'], model: 'local/model-c', lastUsedAt: 3 }
];
const state = { characters, rooms: [{ id: 'room' }], libFilter: { search: '', activeTag: null, sort: 'name-asc' }, activeCharId: null, activeRoomId: 'room' };
let saves = 0, view = '', edited = '';
const api = create({
    state, charGrid: element('character-grid'), document,
    saveState: async () => { saves++; },
    switchView: value => { view = value; },
    editCharacter: value => { edited = value; },
    escapeHTML: value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;'),
    cssUrl: value => value,
    displayInitials: value => value[0],
    normalizeChatCreatorCapabilities: () => ({})
});

const cards = () => element('character-grid').children;
api.renderLibrary();
assert.deepEqual(cards().map(card => card.innerHTML.match(/char-card-name">([^<]+)/)[1]), ['Alpha', 'Beta', 'Gamma']);
assert.equal(element('library-character-count').textContent, 3);
assert.equal(element('library-room-count').textContent, 1);
assert.match(cards()[0].innerHTML, /char-card-play/);
assert.match(cards()[0].innerHTML, /Text only/);
cards()[0].handlers['.char-card-play'].onclick({ stopPropagation() {} });
assert.equal(state.activeCharId, 'a');
assert.equal(state.activeRoomId, null);
assert.equal(view, 'chat');
cards()[0].handlers['.char-card-edit'].onclick({ stopPropagation() {} });
assert.equal(edited, 'a');
assert.equal(view, 'studio');
api.setupLibraryFilters();
const search = element('lib-search');
search.value = 'gam';
search.oninput();
assert.equal(cards().length, 1);
assert.match(cards()[0].innerHTML, /Gamma/);
search.value = '';
search.oninput();
element('lib-sort').value = 'recent';
element('lib-sort').onchange();
assert.deepEqual(cards().map(card => card.innerHTML.match(/char-card-name">([^<]+)/)[1]), ['Alpha', 'Gamma', 'Beta']);
state.libFilter.activeTag = 'story';
api.renderLibrary();
assert.equal(cards().length, 2);
cards()[0].handlers['.char-card-fav-btn'].onclick({ stopPropagation() {} }).then(() => {
    assert.equal(saves, 2);
    assert.equal(characters[1].isFavorite, true);
    assert.match(cards()[0].innerHTML, /char-card-fav-btn active/);
    console.log('PASS Chat library rendering, filters, sorting, selection and favorite persistence');
}).catch(error => { console.error(error); process.exitCode = 1; });
