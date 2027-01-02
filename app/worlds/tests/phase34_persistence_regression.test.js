'use strict';
// Node regression harness for worlds/app/persistence.js (Phase 3.4 BUG-01/02).
// Two persistence instances share one mock bridge = two isolated browsers.
// No browser, no productive data.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
require('../app/persistence.js');
const { create } = globalThis.HordeWorldPersistence;

globalThis.isPlainObject = value => !!value && typeof value === 'object' && !Array.isArray(value)
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const sha = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');

function makeBridge() {
    const definitions = new Map(), timelines = new Map();
    let counter = 0, online = true, delayMs = 0;
    const stats = { requests: {}, loads: 0, saves: 0, definitionSaves: 0, deletes: 0 };
    const hit = path => { stats.requests[path] = (stats.requests[path] || 0) + 1; };
    const reply = (status, body) => ({ status, ok: status === 200, json: async () => body });
    const conflict = () => reply(409, { error: 'Living World timeline changed in another browser.' });
    const fetch = async (path, options = {}) => {
        if (!online) throw new Error('fetch failed: bridge offline');
        if (delayMs) await new Promise(r => setTimeout(r, delayMs));
        const url = new URL(path, 'http://bridge.test');
        hit(url.pathname);
        const body = options.body ? JSON.parse(options.body) : {};
        if (url.pathname === '/living-worlds/list')
            return reply(200, { timelines: [...timelines.values()].map(item => ({
                worldId: item.world.id, timelineId: item.timeline.id, revision: item.revision,
                updatedAt: item.updatedAt })) });
        if (url.pathname === '/living-worlds/catalog')
            return reply(200, {
                worlds: [...definitions.values()].map(item => ({ worldId: item.world.id, world: item.world,
                    revision: item.revision, deleted: !!item.deleted })),
                timelines: [...timelines.values()].map(item => ({ worldId: item.world.id,
                    timelineId: item.timeline.id, revision: item.revision, updatedAt: item.updatedAt })) });
        if (url.pathname === '/living-worlds/load') {
            stats.loads++;
            const item = timelines.get(`${url.searchParams.get('worldId')}\0${url.searchParams.get('timelineId')}`);
            return item ? reply(200, { world: item.world, timeline: item.timeline }) : reply(404, { error: 'Missing' });
        }
        if (url.pathname === '/living-worlds/save') {
            stats.saves++;
            const key = `${body.world.id}\0${body.timeline.id}`;
            if ((timelines.get(key)?.revision ?? null) !== (body.expectedRevision ?? null)) return conflict();
            const revision = `r${++counter}`;
            timelines.set(key, { world: body.world, timeline: body.timeline, revision, updatedAt: new Date().toISOString() });
            return reply(200, { revision });
        }
        if (url.pathname === '/living-worlds/save-definition') {
            stats.definitionSaves++;
            const current = definitions.get(body.world.id);
            if ((current?.revision ?? null) !== (body.expectedRevision ?? null))
                return reply(409, { error: 'Living World changed in another browser.' });
            const revision = sha(body.world);
            definitions.set(body.world.id, { world: body.world, revision });
            return reply(200, { revision });
        }
        if (url.pathname === '/living-worlds/delete-world') {
            stats.deletes++;
            const current = definitions.get(body.worldId);
            if ((current?.revision ?? null) !== (body.expectedRevision ?? null))
                return reply(409, { error: 'Living World changed in another browser.' });
            const revision = `r${++counter}`;
            definitions.set(body.worldId, { world: null, revision, deleted: true });
            for (const key of [...timelines.keys()]) if (key.startsWith(`${body.worldId}\0`)) timelines.delete(key);
            return reply(200, { revision, deleted: true });
        }
        return reply(404, { error: 'Unknown route' });
    };
    return { fetch, definitions, timelines, stats,
        setOnline(value) { online = value; }, setDelay(ms) { delayMs = ms; },
        bridgeTurn(worldId, timelineId) { return timelines.get(`${worldId}\0${timelineId}`)?.timeline?.turnCount; },
        resetStats() { for (const k of Object.keys(stats.requests)) delete stats.requests[k]; stats.loads = stats.saves = stats.definitionSaves = stats.deletes = 0; } };
}

function makeBrowser(bridge, label) {
    const store = new Map();
    const db = {
        async get(key) { return store.has(key) ? JSON.parse(JSON.stringify(store.get(key))) : undefined; },
        async set(key, value) { store.set(key, JSON.parse(JSON.stringify(value))); },
        async setMultiple(map) { for (const [k, v] of Object.entries(map)) store.set(k, v === null ? undefined : JSON.parse(JSON.stringify(v))); }
    };
    const vars = { livingWorldFileService: false, livingWorldFileCheckedAt: 0, livingWorldFileWarningAt: 0,
        worldMediaDirty: false, worldMigrationDeferred: false, worldMigrationNoticeShown: false,
        worldTurnPersistenceFence: null, worldSaveInFlight: null, worldSaveQueued: false,
        worldSaveRequestedIds: new Set(), worldSaveActiveRequested: false, saveStateInFlight: null,
        lastPersistedWorldManifests: [], persistedWorldInstanceIds: null, pendingWorldSnapshotBackups: new Map(),
        worldBridgePreexistingWorldIds: [] };
    const state = { worlds: [], worldInstances: {}, activeWorldId: null, worldRecoverySnapshots: {},
        worldBridgePreexistingWorldIds: vars.worldBridgePreexistingWorldIds };
    const ports = {
        HordeDB: db, state,
        safeJsonClone: value => JSON.parse(JSON.stringify(value)),
        showToast() {}, cssColor: v => v,
        get WORLD_SCHEMA_VERSION() { return 4; }, get WORLD_MEDIA_ASSET_LIMIT() { return 100; },
        getExitTargetName: () => '', ensureWorldDoorIds() {},
        worldSchemaVersion: world => world.schemaVersion || 0,
        get livingWorldFileService() { return vars.livingWorldFileService; },
        set livingWorldFileService(v) { vars.livingWorldFileService = v; },
        get livingWorldFileCheckedAt() { return vars.livingWorldFileCheckedAt; },
        set livingWorldFileCheckedAt(v) { vars.livingWorldFileCheckedAt = v; },
        get livingWorldFileWarningAt() { return vars.livingWorldFileWarningAt; },
        set livingWorldFileWarningAt(v) { vars.livingWorldFileWarningAt = v; },
        get worldMediaDirty() { return vars.worldMediaDirty; },
        set worldMediaDirty(v) { vars.worldMediaDirty = v; },
        get worldMigrationDeferred() { return vars.worldMigrationDeferred; },
        set worldMigrationDeferred(v) { vars.worldMigrationDeferred = v; },
        get worldMigrationNoticeShown() { return vars.worldMigrationNoticeShown; },
        set worldMigrationNoticeShown(v) { vars.worldMigrationNoticeShown = v; },
        get worldTurnPersistenceFence() { return vars.worldTurnPersistenceFence; },
        set worldTurnPersistenceFence(v) { vars.worldTurnPersistenceFence = v; },
        get worldSaveInFlight() { return vars.worldSaveInFlight; },
        set worldSaveInFlight(v) { vars.worldSaveInFlight = v; },
        get worldSaveQueued() { return vars.worldSaveQueued; },
        set worldSaveQueued(v) { vars.worldSaveQueued = v; },
        get worldSaveRequestedIds() { return vars.worldSaveRequestedIds; },
        set worldSaveRequestedIds(v) { vars.worldSaveRequestedIds = v; },
        get worldSaveActiveRequested() { return vars.worldSaveActiveRequested; },
        set worldSaveActiveRequested(v) { vars.worldSaveActiveRequested = v; },
        get saveStateInFlight() { return vars.saveStateInFlight; },
        set saveStateInFlight(v) { vars.saveStateInFlight = v; },
        get lastPersistedWorldManifests() { return vars.lastPersistedWorldManifests; },
        set lastPersistedWorldManifests(v) { vars.lastPersistedWorldManifests = v; },
        get persistedWorldInstanceIds() { return vars.persistedWorldInstanceIds; },
        set persistedWorldInstanceIds(v) { vars.persistedWorldInstanceIds = v; },
        get pendingWorldSnapshotBackups() { return vars.pendingWorldSnapshotBackups; },
        async saveState() {},
        // Delegates wired after create(), mirroring composition/runtime.js.
        livingWorldFileServiceAvailable: null, livingWorldFileRequest: null, livingWorldFileWorld: null,
        livingWorldFileWrites: new Map(), persistWorldStateSnapshot: null, saveStateInFlightUnused: null,
        worldPersistenceManifest: null, commitWorldMigrationAware: null, worldRecordsForPersistence: null,
        writeLivingWorldFile: null, saveLivingWorldDefinition: null,
    };
    const instance = create(ports);
    ports.livingWorldFileServiceAvailable = instance.livingWorldFileServiceAvailable;
    ports.livingWorldFileRequest = instance.livingWorldFileRequest;
    ports.livingWorldFileWorld = instance.livingWorldFileWorld;
    ports.persistWorldStateSnapshot = instance.persistWorldStateSnapshot;
    ports.worldPersistenceManifest = instance.worldPersistenceManifest;
    ports.commitWorldMigrationAware = instance.commitWorldMigrationAware;
    ports.worldRecordsForPersistence = instance.worldRecordsForPersistence;
    ports.writeLivingWorldFile = instance.writeLivingWorldFile;
    ports.saveLivingWorldDefinition = instance.saveLivingWorldDefinition;
    globalThis.fetch = bridge.fetch;
    return { ...instance, state, db, vars, label };
}

async function seed(browser, id, turn = 1) {
    browser.state.worlds.push({ id, name: `World ${id}`, description: 'd', locations: [], entities: [], mediaAssets: [] });
    browser.state.worldInstances[id] = { activeSessionId: `${id}_timeline`,
        sessions: [{ id: `${id}_timeline`, name: 't', history: [], turnCount: turn }] };
    browser.state.activeWorldId = id;
    await browser.writeLivingWorldFile(browser.state.worlds.at(-1), browser.state.worldInstances[id].sessions[0], { required: true });
}
const setTurn = (browser, id, turn) => { browser.state.worldInstances[id].sessions[0].turnCount = turn; };

(async () => {
    // 1. Regular save through saveWorldsState.
    {
        const bridge = makeBridge(), a = makeBrowser(bridge, 'A');
        await seed(a, 'w1');
        setTurn(a, 'w1', 2); await a.saveWorldsState({ worldId: 'w1' });
        assert.equal(bridge.bridgeTurn('w1', 'w1_timeline'), 2, 'regular save must reach bridge');
        console.log('PASS regular saveWorldsState');
    }
    // 2. Concurrent saves.
    {
        const bridge = makeBridge(), a = makeBrowser(bridge, 'A');
        await seed(a, 'w2');
        setTurn(a, 'w2', 2);
        await Promise.all([a.saveWorldsState({ worldId: 'w2' }), a.saveWorldsState({ worldId: 'w2' })]);
        assert.equal(bridge.bridgeTurn('w2', 'w2_timeline'), 2, 'concurrent saves must reach bridge');
        console.log('PASS concurrent saves');
    }
    // 3. Save during an in-flight save (bridge delayed).
    {
        const bridge = makeBridge(), a = makeBrowser(bridge, 'A');
        await seed(a, 'w3');
        bridge.setDelay(150);
        setTurn(a, 'w3', 2);
        const first = a.saveWorldsState({ worldId: 'w3' });
        setTurn(a, 'w3', 3);
        const second = a.saveWorldsState({ worldId: 'w3' });
        await Promise.all([first, second]); bridge.setDelay(0);
        assert.equal(bridge.bridgeTurn('w3', 'w3_timeline'), 3, 'save during in-flight save must not be lost');
        console.log('PASS save during in-flight save');
    }
    // 4. Save immediately after reconcile (second browser synced, first saves stale).
    {
        const bridge = makeBridge(), a = makeBrowser(bridge, 'A'), b = makeBrowser(bridge, 'B');
        await seed(a, 'w4');
        await b.reconcileLivingWorldBridge();
        assert.equal(b.state.worldInstances.w4?.sessions?.[0]?.turnCount, 1);
        setTurn(b, 'w4', 3); await b.saveWorldsState({ worldId: 'w4' });
        assert.equal(bridge.bridgeTurn('w4', 'w4_timeline'), 3);
        setTurn(a, 'w4', 4);
        await assert.rejects(a.saveWorldsState({ worldId: 'w4' }), /changed in another browser|Living World/i,
            'stale save must fail loudly, not silently succeed');
        assert.equal(bridge.bridgeTurn('w4', 'w4_timeline'), 3, 'stale save must not overwrite newer bridge state');
        console.log('PASS stale save after reconcile fails loudly');
    }
    // 5. Bridge temporarily unreachable: local state retained, save fails loudly.
    {
        const bridge = makeBridge(), a = makeBrowser(bridge, 'A');
        await seed(a, 'w5');
        bridge.setOnline(false);
        setTurn(a, 'w5', 2);
        await assert.rejects(a.saveWorldsState({ worldId: 'w5' }));
        assert.equal(a.state.worldInstances.w5.sessions[0].turnCount, 2, 'local change retained while offline');
        assert.equal(bridge.bridgeTurn('w5', 'w5_timeline'), 1, 'bridge untouched while offline');
        bridge.setOnline(true);
        await a.saveWorldsState({ worldId: 'w5' });
        assert.equal(bridge.bridgeTurn('w5', 'w5_timeline'), 2, 'retry after recovery reaches bridge');
        console.log('PASS offline retention and recovery');
    }
    // 6. Repeated reconcile without changes: no redundant file loads.
    {
        const bridge = makeBridge(), a = makeBrowser(bridge, 'A');
        await seed(a, 'w6');
        const b = makeBrowser(bridge, 'B');
        await b.reconcileLivingWorldBridge();
        bridge.resetStats();
        await b.reconcileLivingWorldBridge();
        assert.equal(bridge.stats.loads, 0, `unchanged reconcile must not reload files (loads=${bridge.stats.loads})`);
        assert.equal(bridge.stats.saves, 0, 'unchanged reconcile must not write');
        console.log('PASS repeated reconcile is a no-op');
    }
    // 7. Faulty unrelated local world must not block sync of a good world.
    {
        const bridge = makeBridge(), a = makeBrowser(bridge, 'A'), b = makeBrowser(bridge, 'B');
        await seed(a, 'good');
        await seed(a, 'faulty');
        await b.reconcileLivingWorldBridge();
        // B holds a local-only copy of 'faulty' whose definition revision is
        // already stale centrally; A advances it, so B's upload must conflict.
        setTurn(a, 'faulty', 9); await a.saveWorldsState({ worldId: 'faulty' });
        setTurn(a, 'good', 5); await a.saveWorldsState({ worldId: 'good' });
        await b.reconcileLivingWorldBridge(); // must not throw
        assert.equal(b.state.worldInstances.good?.sessions?.[0]?.turnCount, 5, 'good world still syncs');
        console.log('PASS reconcile error isolation');
    }
    // 8. Simultaneous changes: conflict copy preserved, central version adopted.
    {
        const bridge = makeBridge(), a = makeBrowser(bridge, 'A'), b = makeBrowser(bridge, 'B');
        await seed(a, 'w8');
        await b.reconcileLivingWorldBridge();
        setTurn(b, 'w8', 7); // local-only change
        setTurn(a, 'w8', 4); await a.saveWorldsState({ worldId: 'w8' });
        await b.reconcileLivingWorldBridge();
        assert.equal(b.state.worldInstances.w8.sessions[0].turnCount, 4, 'central version adopted');
        const copy = b.state.worlds.find(w => w.name?.includes('(local conflict copy)'));
        assert.ok(copy, 'conflict copy exists');
        assert.equal(b.state.worldInstances[copy.id].sessions[0].turnCount, 7, 'conflict copy retains local timeline');
        console.log('PASS conflict copy preservation');
    }
    // 9. Scale: first reconcile loads, second reconcile is a no-op.
    for (const count of [10, 50, 150, 500]) {
        const bridge = makeBridge(), a = makeBrowser(bridge, 'A');
        for (let i = 0; i < count; i++) await seed(a, `scale${count}_${i}`);
        const b = makeBrowser(bridge, 'B');
        const t0 = Date.now(); await b.reconcileLivingWorldBridge();
        const firstMs = Date.now() - t0, firstLoads = bridge.stats.loads;
        bridge.resetStats();
        const t1 = Date.now(); await b.reconcileLivingWorldBridge();
        console.log(`  scale ${count}: first ${firstMs}ms loads=${firstLoads}, second ${Date.now() - t1}ms loads=${bridge.stats.loads} saves=${bridge.stats.saves}`);
        assert.equal(bridge.stats.loads, 0, `scale ${count}: second reconcile must load 0 files`);
        assert.equal(bridge.stats.saves, 0, `scale ${count}: second reconcile must write 0 files`);
        assert.equal(b.state.worlds.length, count, `scale ${count}: all worlds present`);
    }
    console.log('ALL PASS');
})().catch(error => { console.error(error); process.exitCode = 1; });
