'use strict';
// Find all references in app.js (outside the two extracted ranges) to the 26
// top-level functions being moved to chat/characters/editor-ui.js.
const fs = require('fs');
const lines = fs.readFileSync(__dirname + '/../app.js', 'utf8').split(/\r?\n/);
const names = [
    'setupStudioTabs', 'setupStudioLogic', 'updateTokenCount', 'fetchModelData',
    'fetchModelSettings', 'fetchRoomModelSettings', 'getModelInfoElements',
    'populateModelInfoCard', 'updateReasoningVisibility', 'normalizeChatCreatorCapabilities',
    'loadChatCreatorCapabilityControls', 'chatCreatorCapabilityValuesFromControls',
    'readChatCreatorCapabilityControls', 'updateChatCreatorCapabilityStatus',
    'createNewCharacter', 'editCharacter', 'autoSaveStudioChanges', 'loadStudioData',
    'renderLoreList', 'addLoreEntry', 'addMemoryBlock', 'renderMemoryList',
    'saveStudioCharacter', 'setupPresetImport', 'setupPresetEditor', 'renderPresetEditor'
];
const inRange = n => (n >= 6341 && n <= 7270) || (n >= 13299 && n <= 13458);
const rx = new RegExp('\\b(' + names.join('|') + ')\\b');
for (let i = 0; i < lines.length; i++) {
    const n = i + 1;
    if (inRange(n)) continue;
    const m = lines[i].match(rx);
    if (m) console.log(n + ': ' + lines[i].trim().slice(0, 140));
}
