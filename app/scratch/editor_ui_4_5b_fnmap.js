const fs = require('fs');
const src = fs.readFileSync('chat/characters/editor-ui.js', 'utf8').split('\n');
const fns = [];
src.forEach((l, i) => { const m = l.match(/^function (\w+)\(/); if (m) fns.push([i + 1, m[1]]); });
for (let i = 0; i < fns.length; i++) {
  const end = (i + 1 < fns.length) ? fns[i + 1][0] - 1 : src.length;
  console.log(fns[i][1] + ' ' + fns[i][0] + '-' + end);
}
console.log('total lines', src.length);
