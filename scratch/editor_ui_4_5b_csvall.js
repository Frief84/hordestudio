const fs = require('fs');
const csv = fs.readFileSync('docs/architecture/app-modularization/FUNCTION_INVENTORY.csv', 'utf8').split('\n');
const names = ['setupStudioTabs','setupStudioLogic','updateTokenCount','fetchModelData','fetchModelSettings','fetchRoomModelSettings','getModelInfoElements','populateModelInfoCard','updateReasoningVisibility','normalizeChatCreatorCapabilities','loadChatCreatorCapabilityControls','chatCreatorCapabilityValuesFromControls','readChatCreatorCapabilityControls','updateChatCreatorCapabilityStatus','createNewCharacter','editCharacter','autoSaveStudioChanges','loadStudioData','renderLoreList','editLore','deleteLore','addLoreEntry','addMemoryBlock','renderMemoryList','toggleEditMemory','deleteMemory','dismissFallbackBanner','saveStudioCharacter','setupPresetImport','setupPresetEditor','renderPresetEditor','mapTavernDataToNexus'];
console.log('=== ALL rows by name (name | position | status | origin | module) ===');
for (const n of names) {
  csv.forEach((l, i) => {
    if (l.startsWith(n + ',')) {
      const c = l.split(',');
      console.log((i + 1) + ' | ' + c[0] + ' | ' + c[1] + ' | status=' + c[16] + ' | origin=' + c[17] + ' | mod=' + c[18]);
    }
  });
}
console.log('=== rows 705-840 names+positions+status+origin ===');
for (let i = 704; i < 840 && i < csv.length; i++) {
  const c = csv[i].split(',');
  console.log((i + 1) + ' | ' + c[0] + ' | ' + c[1] + ' | status=' + c[16] + ' | origin=' + c[17]);
}
console.log('=== adapter rows 624-631 raw ===');
for (let i = 624; i < 631 && i < csv.length; i++) {
  console.log((i + 1) + ': ' + csv[i]);
}
console.log('=== header row 1 raw ===');
console.log(csv[0]);
