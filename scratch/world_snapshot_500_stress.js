/** Synthetic storage stress based on the real 200-turn object-world fixture. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const source = app.slice(app.indexOf('const WORLD_SNAPSHOT_CHECKPOINT_INTERVAL = 25;'),
    app.indexOf('function ensureWorldRerollBaseSnapshot('));
const context = {
    console, pendingWorldSnapshotBackups: new Map(),
    safeJsonClone: value => JSON.parse(JSON.stringify(value)),
    isPlainObject: value => value !== null && typeof value === 'object' && !Array.isArray(value),
    worldWitnessedRelationshipEventsForMessage: () => [],
    worldRelationshipEvidenceLabels: () => [],
    worldVisibleTurnChanges: () => []
};
vm.createContext(context);
vm.runInContext(`${source}\nthis.codec = { compactWorldHistorySnapshots, materializeWorldTurnSnapshot, worldSnapshotDiff };`, context);
const packed = fs.readFileSync(path.join(__dirname,
    'living_worlds_snapshot_20261113/baseline_session_200.json.gz'));
const session = JSON.parse(zlib.gunzipSync(packed));
session.snapshotCodecVersion = 6;
let current = structuredClone(session.history.filter(message => message.role === 'dm').at(-1).versionSnapshots[0]);
for (let turn = 201; turn <= 500; turn++) {
    const before = structuredClone(current);
    current = structuredClone(before);
    current.session.turnCount = turn;
    current.session.worldStateVersion = turn;
    current.session.entityStates.npc_mara.observations.push({
        id: `snapshot_stress_${turn}`, text: `Mara still owns the axe at turn ${turn}.`,
        sourceType: 'witnessed', turn
    });
    session.history.push({ id: `stress_user_${turn}`, role: 'user', text: `Continue ${turn}` }, {
        id: `stress_dm_${turn}`, role: 'dm', text: `Scene ${turn}`,
        versions: [`Scene ${turn}`], currentVersion: 0,
        turnSnapshot: before, versionSnapshots: [current]
    });
}
const beforeBytes = Buffer.byteLength(JSON.stringify(session));
const originals = session.history.filter(message => message.role === 'dm')
    .map(message => message.turnSnapshot);
const start = performance.now();
const compacted = context.codec.compactWorldHistorySnapshots({ id: 'stress_world', entities: [], locations: [] },
    session, { keepRecent: 2 });
const compactMs = Math.round(performance.now() - start);
const afterBytes = Buffer.byteLength(JSON.stringify(session));
const dm = session.history.filter(message => message.role === 'dm');
assert.equal(dm.length, 500);
assert.equal(compacted, 498);
assert.equal(session.history.length, 1000);
for (let index = 0; index < dm.length; index++) {
    const restored = context.codec.materializeWorldTurnSnapshot(session, dm[index].turnSnapshot);
    assert.equal(context.codec.worldSnapshotDiff(restored, originals[index]), null,
        `Turn ${index + 1} must restore exactly`);
}
assert.equal(context.codec.compactWorldHistorySnapshots({ id: 'stress_world', entities: [], locations: [] },
    session, { keepRecent: 2 }), 0);
console.log(JSON.stringify({ status: 'PASS', turns: 500, historyEntries: session.history.length,
    fullCheckpoints: dm.filter(message => message.turnSnapshot.schema === 5).length,
    deltas: dm.filter(message => message.turnSnapshot.schema === 6).length,
    beforeBytes, afterBytes, reductionPct: Math.round(1000 * (1 - afterBytes / beforeBytes)) / 10,
    compactMs }));
