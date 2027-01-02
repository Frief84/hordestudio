/* Phase 4.5b verification: for each candidate port symbol, show the exact
   lines inside the two ranges where it appears (with app.js line numbers),
   plus any app.js declaration lines, so a human can confirm whether it is a
   real free reference or a local parameter the analyzer missed. */
'use strict';
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const lines = src.split(/\r?\n/);

const ranges = [[6341, 7270], [13299, 13458]];
const inRange = i => ranges.some(([a, b]) => i >= a && i <= b); // 1-based

const candidates = [
    'state', 'saveState', 'switchView', 'showToast', 'escapeHTML',
    'normalizeChatHudConfig', 'normalizeUploadedImage', 'validatePresetData',
    'validateCharacterData', 'optimizeImage', 'getAllPresets', 'isPresetPromptEnabled',
    'mapTavernDataToNexus', 'isPlainObject', 'getCachedEmbedding',
    // additional candidates from the noisy analyzer output:
    'exportNexus', 'importNexus', 'getEmbedding', 'HordeVectorMemory',
    'setupVectorMemoryViewerEvents', 'renderChatHudEditor', 'updateContextSliderUI',
    'configureContextSliderForModel', 'summarizeStory', 'saveWorld', 'openRoomStudio',
    'showConfirmModal', 'getOpenRouterModels', 'normalizeChatMemoryRecord',
    'updatePresetCompatibilityHint', 'chatTurnInProgress', 'generationController',
    'imageProvider', 'openRouterModels', 'chatModelInputModalities',
    'modelOutputModalities', 'getOpenRouterModels',
];

const word = name => new RegExp('(?<![\\w$.?])' + name + '(?![\\w$])');

for (const name of candidates) {
    const rx = word(name);
    const inRangeHits = [];
    const outHits = [];
    for (let i = 0; i < lines.length; i++) {
        if (rx.test(lines[i])) {
            (inRange(i + 1) ? inRangeHits : outHits).push(i + 1);
        }
    }
    console.log('\n=== ' + name + ' ===');
    if (inRangeHits.length) console.log('  in-range lines : ' + inRangeHits.join(', '));
    else console.log('  in-range lines : (none)');
    // Show declaration-ish lines outside ranges
    const declRx = new RegExp('(?<![\\w$])' + name + '\\s*[=:(]');
    const decls = outHits.filter(l => declRx.test(lines[l - 1])).slice(0, 8);
    console.log('  likely defs   : ' + (decls.join(', ') || '(none in first 8)') +
        '  [all out-of-range hits: ' + outHits.slice(0, 12).join(',') + (outHits.length > 12 ? '...' : '') + ']');
    // Show up to 4 in-range hit lines for context
    for (const l of inRangeHits.slice(0, 4)) {
        console.log('  > ' + l + ': ' + lines[l - 1].trim().slice(0, 160));
    }
}
