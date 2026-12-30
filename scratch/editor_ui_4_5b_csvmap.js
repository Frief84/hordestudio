const fs = require('fs');
const csv = fs.readFileSync('docs/architecture/app-modularization/FUNCTION_INVENTORY.csv', 'utf8').split('\n');
const names = ['setupStudioTabs','setupStudioLogic','updateTokenCount','fetchModelData','fetchModelSettings','fetchRoomModelSettings','getModelInfoElements','populateModelInfoCard','updateReasoningVisibility','normalizeChatCreatorCapabilities','loadChatCreatorCapabilityControls','chatCreatorCapabilityValuesFromControls','readChatCreatorCapabilityControls','updateChatCreatorCapabilityStatus','createNewCharacter','editCharacter','autoSaveStudioChanges','loadStudioData','renderLoreList','editLore','renderMemoryList','dismissFallbackBanner','setupPresetImport','setupPresetEditor','renderPresetEditor','mapTavernDataToNexus'];
console.log('=== rows by name ===');
for (const n of names) {
  csv.forEach((l, i) => { if (l.startsWith(n + ',')) console.log((i + 1) + ': ' + l.slice(0, 150)); });
}
console.log('=== rows 700-780 ===');
for (let i = 699; i < 780 && i < csv.length; i++) console.log((i + 1) + ': ' + csv[i].slice(0, 150));
console.log('=== rows 1505-1540 ===');
for (let i = 1504; i < 1540 && i < csv.length; i++) console.log((i + 1) + ': ' + csv[i].slice(0, 150));
console.log('=== rows 8155-8170 ===');
for (let i = 8154; i < 8170 && i < csv.length; i++) console.log((i + 1) + ': ' + csv[i].slice(0, 150));
