'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const zlib = require('node:zlib');

const app = fs.readFileSync(require('node:path').join(__dirname, '..', 'app.js'), 'utf8');
const source = app.slice(app.indexOf('const WORLD_SNAPSHOT_CHECKPOINT_INTERVAL = 25;'),
    app.indexOf('function ensureWorldRerollBaseSnapshot('));
assert(source.startsWith('const WORLD_SNAPSHOT_CHECKPOINT_INTERVAL'));
const context = {
    console,
    pendingWorldSnapshotBackups: new Map(),
    safeJsonClone: value => JSON.parse(JSON.stringify(value)),
    worldPersistenceManifest: world => JSON.parse(JSON.stringify(world)),
    isPlainObject: value => value !== null && typeof value === 'object' && !Array.isArray(value),
    worldWitnessedRelationshipEventsForMessage: () => [],
    worldRelationshipEvidenceLabels: () => [],
    worldVisibleTurnChanges: () => []
};
vm.createContext(context);
vm.runInContext(`${source}\nthis.codec = { compactWorldHistorySnapshots, materializeWorldTurnSnapshot, worldSnapshotDiff, worldSnapshotApply };`, context);
const turns = process.argv.slice(2).map(Number);
function readBaseline(turn) {
    const source = require('node:path').join(__dirname,
        `living_worlds_core_consistency_20261113/live_long_200_retry/full_session_checkpoint_${turn}.json`);
    const compressed = require('node:path').join(__dirname,
        `living_worlds_snapshot_20261113/baseline_session_${turn}.json.gz`);
    return JSON.parse(fs.existsSync(source) ? fs.readFileSync(source, 'utf8')
        : zlib.gunzipSync(fs.readFileSync(compressed)).toString('utf8'));
}
for (const turn of turns.length ? turns : [20, 50, 100, 200]) {
    const session = readBaseline(turn);
    session.snapshotCodecVersion = 6; // New-session path; legacy migration is tested separately.
    const dm = session.history.filter(message => message.role === 'dm');
    const originalSnapshots = dm.map(message => message.turnSnapshot);
    const before = JSON.stringify(session);
    const start = performance.now();
    const count = context.codec.compactWorldHistorySnapshots({ id: 'fixture', entities: [], locations: [] }, session, { keepRecent: 2 });
    const durationMs = Math.round(performance.now() - start);
    const after = JSON.stringify(session);
    if (process.env.SNAPSHOT_WRITE_COMPACT === '1') {
        const output = require('node:path').join(__dirname, 'living_worlds_snapshot_20261113');
        fs.mkdirSync(output, { recursive: true });
        fs.writeFileSync(require('node:path').join(output, `compact_session_${turn}.json`), after);
    }
    for (let index = 0; index < dm.length; index++) {
        const restored = context.codec.materializeWorldTurnSnapshot(session, dm[index].turnSnapshot);
        assert.equal(context.codec.worldSnapshotDiff(restored, originalSnapshots[index]), null,
            `Turn ${index + 1} must reconstruct exactly`);
    }
    assert.equal(context.codec.compactWorldHistorySnapshots({ id: 'fixture', entities: [], locations: [] }, session, { keepRecent: 2 }), 0,
        'Optimization must be idempotent');
    assert.equal(session.history.length, turn * 2);
    assert.equal(context.pendingWorldSnapshotBackups.size, 0);
    if (turn === 200) {
        const otherTimeline = JSON.parse(after);
        otherTimeline.id = 'independent_branch';
        session.history.length = 0; // Simulate removing the first timeline.
        const otherDm = otherTimeline.history.filter(message => message.role === 'dm');
        assert.equal(context.codec.worldSnapshotDiff(
            context.codec.materializeWorldTurnSnapshot(otherTimeline, otherDm[150].turnSnapshot),
            originalSnapshots[150]), null, 'Another timeline must own all of its checkpoint references');
    }
    console.log(JSON.stringify({ turn, changedScenes: count, beforeBytes: Buffer.byteLength(before),
        afterBytes: Buffer.byteLength(after), reductionPct: Math.round((1 - after.length / before.length) * 1000) / 10,
        beforeGzipBytes: zlib.gzipSync(before).length, afterGzipBytes: zlib.gzipSync(after).length,
        fullCheckpoints: dm.filter(message => message.turnSnapshot?.schema === 5).length,
        deltas: dm.filter(message => message.turnSnapshot?.schema === 6).length, durationMs }));
}

const legacy = readBaseline(20);
const legacyWorld = { id: 'legacy_fixture', entities: [], locations: [] };
const legacyBefore = JSON.stringify(legacy);
context.codec.compactWorldHistorySnapshots(legacyWorld, legacy, { keepRecent: 2 });
assert.equal(legacy.snapshotCodecVersion, 6);
assert.equal(context.pendingWorldSnapshotBackups.size, 1);
const backup = context.pendingWorldSnapshotBackups.values().next().value;
assert.equal(JSON.stringify(backup.session), legacyBefore,
    'Legacy backup must capture every original post and pre-turn snapshot before deletion');
const candidate = readBaseline(20);
const canonical = readBaseline(20);
canonical.id = candidate.id;
candidate.history.push({ id: 'pending_user', role: 'user', text: 'Uncommitted action' });
context.codec.compactWorldHistorySnapshots({ id: 'candidate_fixture', entities: [], locations: [] },
    candidate, { keepRecent: 2, backupSession: canonical });
const preparedBackup = context.pendingWorldSnapshotBackups.get(`worldSnapshotBackup:candidate_fixture:${candidate.id}`);
assert.equal(JSON.stringify(preparedBackup.session), JSON.stringify(canonical),
    'A prepared turn must back up the last committed timeline, not its uncommitted candidate');
const broken = { schema: 6, baseId: 'missing', patch: { t: 'set', v: {} } };
assert.throws(() => context.codec.materializeWorldTurnSnapshot(legacy, broken), /missing/);
console.log('PASS exact rewind reconstruction, bounded checkpoint chain, idempotence, backup staging and damaged-chain handling');
