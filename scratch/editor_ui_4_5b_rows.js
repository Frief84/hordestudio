const fs = require('fs');

const csv = fs.readFileSync('docs/architecture/app-modularization/FUNCTION_INVENTORY.csv', 'utf8').split('\n');

// Parse an "app.js:6705-6721" or "app.js:6705" origin into [start, end]
function rangeOf(origin) {
  const m = String(origin).match(/app\.js:(\d+)(?:-(\d+))?/);
  if (!m) return null;
  return [parseInt(m[1], 10), parseInt(m[2] || m[1], 10)];
}

// Rows whose origin position falls inside the relocated slice (old app.js 6705-7184)
console.log('=== rows with origin inside app.js:6705-7184 ===');
for (let i = 1; i < csv.length; i++) {
  const cols = csv[i].split(',');
  if (cols.length < 18) continue;
  const r = rangeOf(cols[17]);
  if (!r) continue;
  if (r[0] >= 6705 && r[1] <= 7184) {
    console.log((i + 1) + ' | ' + cols[0] + ' | pos=' + cols[1] + ' | status=' + cols[16] + ' | origin=' + cols[17] + ' | mod=' + cols[18]);
  }
}

console.log('\n=== rows with position in app.js 6341-6480 (wrapper block, current) ===');
for (let i = 1; i < csv.length; i++) {
  const cols = csv[i].split(',');
  if (cols.length < 2) continue;
  const m = String(cols[1]).match(/^app\.js:(\d+)(?:-(\d+))?/);
  if (!m) continue;
  const a = parseInt(m[1], 10), b = parseInt(m[2] || m[1], 10);
  if (a >= 6341 && b <= 6480) {
    console.log((i + 1) + ' | ' + cols[0] + ' | pos=' + cols[1] + ' | status=' + cols[16] + ' | origin=' + cols[17] + ' | mod=' + cols[18]);
  }
}
