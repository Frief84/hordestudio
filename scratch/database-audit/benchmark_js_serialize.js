// Synthetic JS serialisation proxy for the Python SQLite benchmark.
// No app code is loaded; data shape mirrors benchmark_storage.py
// (10 observations + 4 relationships per NPC, 500 history messages).
'use strict';
const TEXT = 'The market bell rings and Mara buys bread while rain falls on the cobbles. ';
function makeWorld(n, seed = 42) {
  let s = seed; const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const npcs = [];
  for (let i = 0; i < n; i++) npcs.push({
    id: 'npc_' + String(i).padStart(6, '0'), name: 'NPC ' + i, location: 'loc_' + (i % 20),
    mood: Math.floor(rnd() * 21) - 10, goal: 'find work',
    observations: Array.from({ length: 10 }, (_, j) => ({ at: j, text: TEXT + `(${i}:${j})`, actor: 'npc_' + String(Math.floor(rnd() * n)).padStart(6, '0') })),
    relationships: Object.fromEntries(Array.from({ length: 4 }, () => [`npc_${String(Math.floor(rnd() * n)).padStart(6, '0')}`, { score: Math.floor(rnd() * 11) - 5, label: 'acquaintance' }]))
  });
  return { id: 'synthetic', npcs, history: Array.from({ length: 500 }, (_, i) => ({ role: 'player', text: TEXT + i })) };
}
function timed(label, fn, reps) {
  const ts = []; for (let r = 0; r < reps; r++) { const t0 = performance.now(); fn(); ts.push(performance.now() - t0); }
  ts.sort((a, b) => a - b);
  console.log(`${label}: median=${ts[Math.floor(ts.length / 2)].toFixed(3)} ms min=${ts[0].toFixed(3)} ms reps=${reps} all=${ts.map(x => x.toFixed(3)).join(',')}`);
  return ts[Math.floor(ts.length / 2)];
}
const out = { meta: { node: process.version, note: 'Synthetic only; mirrors benchmark_storage.py shape' }, results: {} };
for (const n of [10, 100, 1000, 10000]) {
  const world = makeWorld(n); const reps = n >= 10000 ? 3 : 5; const r = {};
  const raw = JSON.stringify(world);
  r.bytes = Buffer.byteLength(raw);
  r.json_stringify_ms = timed(`N=${n} JSON.stringify`, () => JSON.stringify(world), reps);
  r.json_parse_ms = timed(`N=${n} JSON.parse`, () => JSON.parse(raw), Math.max(2, Math.floor(reps / 2)));
  r.json_clone_via_stringify_parse_ms = timed(`N=${n} clone via stringify+parse`, () => JSON.parse(JSON.stringify(world)), Math.max(2, Math.floor(reps / 2)));
  if (typeof structuredClone === 'function') r.structuredClone_ms = timed(`N=${n} structuredClone`, () => structuredClone(world), Math.max(2, Math.floor(reps / 2)));
  out.results[n] = r;
}
require('fs').writeFileSync('scratch/database-audit/results/js_serialize.json', JSON.stringify(out, null, 2));
console.log('WROTE scratch/database-audit/results/js_serialize.json');
