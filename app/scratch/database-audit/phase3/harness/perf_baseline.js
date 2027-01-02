'use strict';
// Phase-3 PRE-migration JS baseline: real safeJsonClone + TurnContext.
// Records results/perf_js.json for post-migration comparison on the same
// machine. Correctness is asserted here too (clone deep-equal, recall type).
// Run: node scratch/database-audit/phase3/harness/perf_baseline.js
const fs = require('fs');
const path = require('path');
const APP = path.resolve(__dirname, '..', '..', '..', '..');
const OUT = path.join(__dirname, '..', 'results', 'perf_js.json');
const { safeJsonClone } = require(path.join(APP, 'infrastructure/utilities/value-shapes.js'));
const TurnContext = require(path.join(APP, 'worlds/turn-context.js'));
const TEXT = 'The market bell rings and Mara buys bread while rain falls on the cobbles. ';

function timed(fn, reps) {
  const ts = [];
  for (let r = 0; r < reps; r++) { const t0 = performance.now(); fn(); ts.push(performance.now() - t0); }
  ts.sort((a, b) => a - b);
  return { reps, median_ms: +ts[Math.floor(ts.length / 2)].toFixed(3), min_ms: +ts[0].toFixed(3),
           all_ms: ts.map(x => +x.toFixed(3)) };
}
function makeWorld(n) {
  let s = 42; const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  return { id: 'synthetic', npcs: Array.from({ length: n }, (_, i) => ({
    id: 'npc_' + String(i).padStart(6, '0'), name: 'NPC ' + i, location: 'loc_' + (i % 20),
    observations: Array.from({ length: 10 }, (_, j) => ({ at: j, text: TEXT + `(${i}:${j})` })),
    relationships: Object.fromEntries(Array.from({ length: 4 }, () => [`npc_${String(Math.floor(rnd() * n)).padStart(6, '0')}`, { score: 0 }])),
  })), history: Array.from({ length: 500 }, (_, i) => ({ role: 'player', text: TEXT + i })) };
}
function makeHistory(n) {
  return Array.from({ length: n }, (_, i) => ({
    id: 'm' + i, role: i % 2 ? 'dm' : 'user', location: 'loc_' + (i % 5), text: TEXT + `Turn ${i}.`,
    sceneMemory: { receiptId: 'r' + i, turn: i, location: 'loc_' + (i % 5),
      records: [{ kind: 'fact', text: `Mara bought bread at turn ${i}.` }, { kind: 'observation', text: `Rain at turn ${i}.` }] },
  }));
}

const out = { meta: { node: process.version, note: 'Pre-migration baseline, real modules, synthetic data.' },
              safeJsonClone: {}, turnContext: {}, correctness: {} };
for (const n of [1000, 10000]) {
  const world = makeWorld(n);
  const clone = safeJsonClone(world);
  out.correctness[`clone_deep_equal_${n}`] = JSON.stringify(clone) === JSON.stringify(world);
  out.safeJsonClone[n] = { bytes: Buffer.byteLength(JSON.stringify(world)),
                           safeJsonClone: timed(() => safeJsonClone(world), n >= 10000 ? 3 : 5) };
  console.log(`clone N=${n}: ${out.safeJsonClone[n].safeJsonClone.median_ms}ms deep_equal=${out.correctness[`clone_deep_equal_${n}`]}`);
}
for (const n of [5000, 20000]) {
  const history = makeHistory(n);
  const text = m => m.text;
  out.turnContext[n] = {
    recall: timed(() => TurnContext.recall(history, 'Mara bread market', 'loc_0', 4500), 5),
    history_budget: timed(() => TurnContext.history({ start: n - 1, budget: 4000, history, text, location: 'loc_0',
      locations: Array.from({ length: 5 }, (_, i) => ({ id: 'loc_' + i, name: 'Loc ' + i })) }), 5),
  };
  // recall() returns up to 8 JSON-encoded records, one per line (turn-context.js:356).
  out.correctness[`recall_returns_record_${n}`] = (() => {
    try {
      const firstLine = TurnContext.recall(history, 'Mara bread', 'loc_0', 4500).split('\n')[0];
      const parsed = JSON.parse(firstLine);
      return typeof parsed.receiptId === 'string' && Array.isArray(parsed.records);
    } catch { return false; }
  })();
  console.log(`recall N=${n}: ${out.turnContext[n].recall.median_ms}ms`);
}
out.status = Object.values(out.correctness).every(Boolean) ? 'PASS' : 'FAIL';
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
console.log('WROTE', OUT);
process.exit(Object.values(out.correctness).every(Boolean) ? 0 : 1);
