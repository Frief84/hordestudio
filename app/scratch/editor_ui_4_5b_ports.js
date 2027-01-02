/* Phase 4.5b: determine which app.js globals the two extracted ranges use.
   A candidate symbol needs a port if it is DEFINED somewhere in app.js
   outside the two ranges (i.e. it is an app-level global). Symbols only
   used locally within the ranges are internal and need no port. */
'use strict';
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/../app.js', 'utf8');
const lines = src.split(/\r?\n/);
const ranges = [[6340, 7270], [13298, 13458]];
const inRange = i => ranges.some(([a, b]) => i >= a && i <= b);

const candidates = [
    'state', 'saveState', 'switchView', 'showToast', 'escapeHTML',
    'normalizeChatHudConfig', 'normalizeUploadedImage', 'validatePresetData',
    'mapTavernDataToNexus', 'validateCharacterData', 'optimizeImage',
    'getAllPresets', 'isPresetPromptEnabled', 'isPlainObject',
    'getCachedEmbedding', 'getEmbedding', 'dismissFallbackBanner',
    'isFallbackActive', 'toggleEditMemory', 'editLore', 'deleteLore',
    'deleteMemory', 'presetOverridesFor', 'presetOverrides',
    'activePresetId', 'systemPresets', 'studioMode', 'activeCharId',
    'activeRoomId', 'embeddingNamespace', 'normalizeChatMemoryRecord',
    'summarizeStory', 'saveWorld', 'importNexus', 'exportNexus',
    'HordeVectorMemory', 'setupVectorMemoryViewerEvents', 'showConfirmModal',
    'getOpenRouterModels', 'openRouterModels', 'chatModelInputModalities',
    'modelOutputModalities', 'chatTurnInProgress',
    'configureContextSliderForModel', 'updateContextSliderUI',
    'renderChatHudEditor', 'updatePresetCompatibilityHint',
    'generationController',
];

for (const id of candidates) {
    const useRe = new RegExp('(^|[^A-Za-z0-9_$])' + id + '([^A-Za-z0-9_$]|$)');
    const defRe = new RegExp(
        '(^|[^A-Za-z0-9_$])(function\\s+' + id + '\\s*[(=])|' +
        '(^|[^A-Za-z0-9_$])(const|let|var)\\s+' + id + '\\s*=|' +
        '(^|[^A-Za-z0-9_$])' + id + '\\s*[:=]\\s*(async\\s*)?(function|\\()');
    const defs = [];
    lines.forEach((l, i) => {
        if (inRange(i - 1)) return;
        if (defRe.test(l)) defs.push(i + 1);
    });
    // usage anywhere in app.js (outside range)
    const uses = [];
    lines.forEach((l, i) => {
        if (inRange(i - 1)) return;
        if (useRe.test(l)) uses.push(i + 1);
    });
    const tag = defs.length ? 'PORT ' : (uses.length ? 'USES ' : 'none');
    console.log(tag, id.padEnd(34), 'defs@' + (defs.slice(0, 6).join(',') || '-'),
        ' uses@' + (uses.slice(0, 6).join(',') || '-'));
}
