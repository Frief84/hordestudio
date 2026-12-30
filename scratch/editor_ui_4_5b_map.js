// Map every slice row (origin app.js range) to its editor-ui.js line range.
// The move was verbatim, so the origin block text should appear contiguously in the new file.
const fs = require('fs');
const { execSync } = require('child_process');
const dir = __dirname + '/..';
const origin = execSync('git show HEAD:app.js', { cwd: dir, maxBuffer: 1e9 }).toString().split(/\r?\n/);
const neu = fs.readFileSync(dir + '/chat/characters/editor-ui.js', 'utf8').split(/\r?\n/);

const slice = fs.readFileSync(dir + '/scratch/editor_ui_4_5b_slice.txt', 'utf8').split('\n').filter(Boolean).map(l => {
  const parts = l.split(' | ');
  const m = parts[4].match(/origin=app\.js:(\d+)-(\d+)/);
  return { row: +parts[0], name: parts[1], s: +m[1], e: +m[2] };
});

function findBlock(block) {
  const out = [];
  for (let i = 0; i + block.length <= neu.length; i++) {
    let ok = true;
    for (let k = 0; k < block.length; k++) {
      if (neu[i + k] !== block[k]) { ok = false; break; }
    }
    if (ok) out.push(i + 1);
  }
  return out;
}

for (const r of slice) {
  const block = origin.slice(r.s - 1, r.e);
  let found = findBlock(block);
  let status;
  if (found.length) {
    status = found.map(x => x + '-' + (x + block.length - 1)).join(' ; ');
  } else {
    // Fallback: match first line only
    const first = block[0];
    const idxs = [];
    for (let i = 0; i < neu.length; i++) if (neu[i] === first) idxs.push(i + 1);
    status = 'FULL-BLOCK NOT FOUND (len ' + block.length + '); first-line hits: ' + (idxs.join(',') || 'none') + ' :: ' + JSON.stringify(first).slice(0, 80);
  }
  console.log(r.row + ' | ' + r.name + ' | origin=' + r.s + '-' + r.e + ' => ' + status);
}
