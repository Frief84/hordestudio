const fs = require('fs');

// 1) Find rows with status=extracted (col 17, index 16) to learn the convention
const csv = fs.readFileSync('docs/architecture/app-modularization/FUNCTION_INVENTORY.csv', 'utf8').split('\n');
console.log('=== status=extracted rows (first 12) ===');
let n = 0;
for (let i = 1; i < csv.length && n < 12; i++) {
  const cols = csv[i].split(',');
  if (cols.length >= 17 && cols[16] === 'extracted') {
    console.log((i + 1) + ': ' + csv[i]);
    n++;
  }
}

// 2) Find chat/presets module rows
console.log('\n=== rows with Implemented module containing chat/ ===');
n = 0;
for (let i = 1; i < csv.length && n < 20; i++) {
  const cols = csv[i].split(',');
  if (cols.length >= 19 && cols[18] && cols[18].includes('chat/')) {
    console.log((i + 1) + ' | name=' + cols[0] + ' | status=' + cols[16] + ' | origin=' + cols[17] + ' | mod=' + cols[18] + ' | callers=' + cols[19] + ' | test=' + cols[20]);
    n++;
  }
}

// 3) Corrected fnmap (sync + async)
const src = fs.readFileSync('chat/characters/editor-ui.js', 'utf8').split('\n');
const fns = [];
src.forEach((l, i) => {
  let m = l.match(/^function (\w+)\(/);
  if (!m) m = l.match(/^async function (\w+)\(/);
  if (m) fns.push([i + 1, m[1]]);
});
console.log('\n=== corrected fnmap ===');
for (let i = 0; i < fns.length; i++) {
  const end = (i + 1 < fns.length) ? fns[i + 1][0] - 1 : src.length;
  console.log(fns[i][1] + ' ' + fns[i][0] + '-' + end);
}
console.log('total lines', src.length);
