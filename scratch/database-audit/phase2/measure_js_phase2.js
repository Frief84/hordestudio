'use strict';
// Phase-2 JS measurements loading REAL app modules (no app code changed):
//   infrastructure/utilities/value-shapes.js  -> safeJsonClone
//   worlds/turn-context.js                    -> history(), recall()
//   worlds/app/npc-simulation.js              -> runLivingWorldTick()
// Synthetic worlds only. Ports for npc-simulation are stubs; the parts
// measured (tick body, relationship drift, vitals no-op path) are real.
// buildNpcLocationIndex / stableWorldRoll / relationshipKey are faithful
// re-implementations of worlds/app/society.js:1603, :877, :1731 (cap 12
// from worlds/app/defaults.js:231 is respected by keeping <=12/room).
// HordeNpc* globals are absent, so tickNpcVitals takes its no-op path and
// goal/conversation execution is skipped (HordeNpcGoalActions absent).
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const OUT = path.join(__dirname, 'results', 'js_phase2.json');

const { safeJsonClone } = require(path.join(ROOT, 'infrastructure/utilities/value-shapes.js'));
const TurnContext = require(path.join(ROOT, 'worlds/turn-context.js'));
require(path.join(ROOT, 'worlds/app/npc-simulation.js'));
const NpcSim = globalThis.HordeWorldNpcSimulation.create({
  normalizeWorldGameRules: () => ({ modules: { livingWorld: true, relationships: true, commerce: false } }),
  normalizeLivingWorldState: () => {},
  getWorldTimeData: () => ({ currentTotalMinutes: 600 }),
  sessionNpcs: (world, sess) => (world.entities || []).filter(e => e.type === 'npc'),
  buildNpcLocationIndex: (world, sess) => {
    const index = new Map();
    for (const npc of (world.entities || []).filter(e => e.type === 'npc')) {
      const st = sess.entityStates?.[npc.id];
      if (!st?.location || !st.active) continue;
      if (!index.has(st.location)) index.set(st.location, []);
      index.get(st.location).push(npc.id);
    }
    // Faithful cap (society.js:1612-1617, LIVING_ROOM_CAP=12, defaults.js:231).
    // The real code uses a rotating window; first-12 is equivalent for cost.
    for (const [loc, group] of index) if (group.length > 12) index.set(loc, group.slice(0, 12));
    return index;
  },
  addWorldNews: () => {},
  stableWorldRoll: (seed) => {
    let hash = 2166136261;
    const text = String(seed || '');
    for (let i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 16777619); }
    hash += hash << 13; hash ^= hash >>> 7; hash += hash << 3; hash ^= hash >>> 17; hash += hash << 5;
    return (hash >>> 0) / 4294967296;
  },
  relationshipKey: (a, b) => [String(a || ''), String(b || '')].sort().join('|'),
  isNpcActive: (st) => !!st?.active,
  runSocietySimulationTick: () => ({ changed: 0, conflicts: 0 }),
  spreadWorldKnowledge: () => 0,
  advanceWorldConsequences: () => 0,
});
globalThis.livingClamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function timed(label, fn, reps) {
  const ts = [];
  for (let r = 0; r < reps; r++) { const t0 = performance.now(); fn(); ts.push(performance.now() - t0); }
  ts.sort((a, b) => a - b);
  return { label, reps, median_ms: +ts[Math.floor(ts.length / 2)].toFixed(3),
           min_ms: +ts[0].toFixed(3), all_ms: ts.map(x => +x.toFixed(3)) };
}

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

function makeHistory(n) {
  const history = [];
  for (let i = 0; i < n; i++) {
    const dm = i % 2 === 1;
    history.push({
      id: 'm' + i, role: dm ? 'dm' : 'user', location: 'loc_' + (i % 5),
      text: TEXT + `Turn ${i}. Mara speaks about bread, rain and the market.`,
      sceneMemory: { receiptId: 'r' + i, turn: i, location: 'loc_' + (i % 5),
        records: [{ kind: 'fact', text: `Mara bought bread at turn ${i} near the market bell.` },
                  { kind: 'observation', text: `Rain fell on the cobbles at turn ${i}.` }] },
    });
  }
  return history;
}

function makeTickWorld(npcCount, rooms) {
  const entities = [], entityStates = {};
  for (let i = 0; i < npcCount; i++) {
    const id = 'npc_' + String(i).padStart(6, '0');
    entities.push({ id, type: 'npc', name: 'NPC ' + i });
    entityStates[id] = { active: true, location: 'room_' + (i % rooms), goal: '', observations: [] };
  }
  const world = { id: 'synthetic-tick', entities,
                  locations: Array.from({ length: rooms }, (_, r) => ({ id: 'room_' + r, name: 'Room ' + r, exits: [] })) };
  const sess = { id: 'sess_1', turnCount: 7, playerLocation: 'player_room',
                 entityStates, npcRelationships: {}, locationStates: {},
                 livingWorldActivity: {}, scheduledEvents: [], factions: [],
                 economy: { markets: {} }, turnEvents: [], lastLivingWorldTick: 0,
                 lastLivingWorldMinute: 0, lastNpcSimulationMinute: 0, worldClock: { absoluteMinutes: 0 } };
  return { world, sess };
}

const out = { meta: { node: process.version, note:
  'Real modules loaded; npc-simulation ports stubbed (see header). Synthetic data only.' },
  safeJsonClone: {}, turnContext: {}, npcTick: {} };

for (const n of [10, 100, 1000, 10000]) {
  const world = makeWorld(n);
  const reps = n >= 10000 ? 3 : 5;
  out.safeJsonClone[n] = {
    bytes: Buffer.byteLength(JSON.stringify(world)),
    safeJsonClone: timed(`safeJsonClone N=${n}`, () => safeJsonClone(world), reps),
    json_clone: timed(`JSON clone N=${n}`, () => JSON.parse(JSON.stringify(world)), reps),
    structuredClone: timed(`structuredClone N=${n}`, () => structuredClone(world), reps),
  };
  console.log(`N=${n} safeJsonClone=${out.safeJsonClone[n].safeJsonClone.median_ms}ms json=${out.safeJsonClone[n].json_clone.median_ms}ms structured=${out.safeJsonClone[n].structuredClone.median_ms}ms`);
}

for (const n of [100, 1000, 5000, 20000]) {
  const history = makeHistory(n);
  const text = m => m.text;
  out.turnContext[`history_${n}`] = {
    budget_mode: timed(`history budget N=${n}`, () => TurnContext.history(
      { start: n - 1, budget: 4000, history, text, location: 'loc_0',
        locations: Array.from({ length: 5 }, (_, i) => ({ id: 'loc_' + i, name: 'Loc ' + i })) }), 5),
    maxTurns_mode: timed(`history maxTurns N=${n}`, () => TurnContext.history(
      { start: n - 1, maxTurns: 20, budget: 4000, history, text, location: 'loc_0',
        locations: Array.from({ length: 5 }, (_, i) => ({ id: 'loc_' + i, name: 'Loc ' + i })) }), 5),
    recall: timed(`recall N=${n}`, () => TurnContext.recall(
      history, 'Mara bread market', 'loc_0', 4500), 5),
  };
  console.log(`history N=${n} budget=${out.turnContext[`history_${n}`].budget_mode.median_ms}ms maxTurns=${out.turnContext[`history_${n}`].maxTurns_mode.median_ms}ms recall=${out.turnContext[`history_${n}`].recall.median_ms}ms`);
}

for (const [npcCount, rooms] of [[10, 2], [100, 10], [1000, 100], [5000, 500], [200, 1], [1000, 1]]) {
  const reps = npcCount >= 5000 ? 3 : 5;
  const r = timed(`runLivingWorldTick ${npcCount}`, () => {
    const { world, sess } = makeTickWorld(npcCount, rooms);
    NpcSim.runLivingWorldTick(world, sess);
  }, reps);
  // Also run once to capture the return value / relationship count.
  const probe = makeTickWorld(npcCount, rooms);
  const res = NpcSim.runLivingWorldTick(probe.world, probe.sess);
  out.npcTick[`${npcCount}_npcs_${rooms}_rooms`] = { ...r, sample_result: res,
    pairs_per_room: Math.floor(npcCount / rooms) * (Math.floor(npcCount / rooms) - 1) / 2 };
  console.log(`tick ${npcCount} npcs / ${rooms} rooms: ${r.median_ms}ms relationships=${res.relationships}`);
}

fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
console.log('WROTE', OUT);
