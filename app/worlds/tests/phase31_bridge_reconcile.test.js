'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../app/persistence.js');
const copy = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));

function bridge() {
    const definitions = new Map(), timelines = new Map(), deletedTimelines = new Map();
    let revision = 0, online = true;
    const response = value => ({ json: async () => copy(value) });
    return {
        definitions, timelines, deletedTimelines,
        set online(value) { online = value; }, get online() { return online; },
        async request(path, options = {}) {
            if (!online) throw new Error('Bridge offline');
            const body = options.body ? JSON.parse(options.body) : {};
            if (path === 'catalog') return response({ worlds: [...definitions.values()],
                deletedTimelines: [...deletedTimelines.values()],
                timelines: [...timelines.values()].map(({ world, timeline, revision }) => ({
                    worldId: world.id, timelineId: timeline.id, revision })) });
            if (path.startsWith('load?')) {
                const query = new URLSearchParams(path.slice(5));
                const entry = timelines.get(`${query.get('worldId')}\0${query.get('timelineId')}`);
                if (!entry) throw new Error('Missing timeline');
                return response({ world: entry.world, timeline: entry.timeline });
            }
            if (path === 'save-definition') {
                const current = definitions.get(body.world.id);
                if ((current?.revision || null) !== (body.expectedRevision || null))
                    throw new Error('Living World changed in another browser.');
                const next = `r${++revision}`;
                definitions.set(body.world.id, { worldId: body.world.id, world: copy(body.world), revision: next });
                return response({ revision: next });
            }
            if (path === 'save') {
                const key = `${body.world.id}\0${body.timeline.id}`;
                if ((timelines.get(key)?.revision || null) !== (body.expectedRevision || null))
                    throw new Error('Living World timeline changed in another browser.');
                const next = `r${++revision}`;
                timelines.set(key, { world: copy(body.world), timeline: copy(body.timeline), revision: next });
                return response({ revision: next });
            }
            if (path === 'delete-world') {
                const current = definitions.get(body.worldId);
                if ((current?.revision || null) !== (body.expectedRevision || null))
                    throw new Error('Living World changed in another browser.');
                const next = `r${++revision}`;
                definitions.set(body.worldId, { worldId: body.worldId, revision: next, deleted: true });
                for (const key of timelines.keys()) if (key.startsWith(`${body.worldId}\0`)) timelines.delete(key);
                return response({ revision: next, deleted: true });
            }
            if (path === 'delete-timeline') {
                const key = `${body.worldId}\0${body.timelineId}`;
                if ((timelines.get(key)?.revision || null) !== (body.expectedRevision || null))
                    throw new Error('Living World timeline changed in another browser.');
                const record = { worldId: body.worldId, timelineId: body.timelineId,
                    revision: `r${++revision}`, deleted: true };
                timelines.delete(key);
                deletedTimelines.set(key, record);
                return response(record);
            }
            throw new Error(`Unknown bridge route: ${path}`);
        }
    };
}

function profile(shared, world = null, timeline = null) {
    const records = new Map();
    const state = { worlds: world ? [copy(world)] : [], worldInstances: world && timeline
        ? { [world.id]: { activeSessionId: timeline.id, sessions: [copy(timeline)] } } : {},
        activeWorldId: world?.id || null };
    const notices = [];
    const ports = { state, HordeDB: { get: async key => copy(records.get(key)),
        set: async (key, value) => { records.set(key, copy(value)); } },
        safeJsonClone: copy, worldPersistenceManifest: copy,
        livingWorldFileWorld: copy,
        livingWorldFileServiceAvailable: async () => shared.online,
        livingWorldFileRequest: (...args) => shared.request(...args),
        livingWorldFileWrites: new Map(), showToast: message => notices.push(message),
        saveState: async () => {}, worldMediaDirty: false };
    const api = globalThis.HordeWorldPersistence.create(ports);
    ports.writeLivingWorldFile = (...args) => api.writeLivingWorldFile(...args);
    return { state, records, notices, api };
}

test('two isolated profiles exchange Worlds and timeline changes through one bridge', async () => {
    const shared = bridge();
    const world = { id: 'phase31_world', name: 'Common World', mediaAssets: [] };
    const timeline = { id: 'first', name: 'First', history: [], turnCount: 1 };
    const a = profile(shared, world, timeline), b = profile(shared);
    await a.api.reconcileLivingWorldBridge();
    await b.api.reconcileLivingWorldBridge();
    assert.equal(b.state.worlds[0].name, world.name);
    assert.equal(b.state.worldInstances[world.id].sessions[0].turnCount, 1);
    a.state.worldInstances[world.id].sessions[0].turnCount = 2;
    await a.api.writeLivingWorldFile(a.state.worlds[0], a.state.worldInstances[world.id].sessions[0], { required: true });
    await b.api.reconcileLivingWorldBridge();
    assert.equal(b.state.worldInstances[world.id].sessions[0].turnCount, 2);
});

test('timeline deletion reaches another profile and blocks stale revival', async () => {
    const shared = bridge();
    const world = { id: 'phase31_world', name: 'Common World', mediaAssets: [] };
    const timeline = { id: 'first', name: 'First', history: [], turnCount: 1 };
    const a = profile(shared, world, timeline), b = profile(shared);
    await a.api.reconcileLivingWorldBridge();
    await b.api.reconcileLivingWorldBridge();
    await a.api.deleteLivingWorldBridgeTimeline(a.state.worlds[0], timeline);
    a.state.worldInstances[world.id].sessions = [];
    await b.api.reconcileLivingWorldBridge();
    assert.deepEqual(b.state.worldInstances[world.id].sessions, []);
    await assert.rejects(() => b.api.writeLivingWorldFile(b.state.worlds[0], timeline,
        { required: true }), /timeline changed in another browser/);
});

test('offline edits become a separate conflict copy; deletion cannot be resurrected', async () => {
    const shared = bridge();
    const world = { id: 'phase31_world', name: 'Common World', mediaAssets: [] };
    const timeline = { id: 'first', name: 'First', history: [], turnCount: 1 };
    const a = profile(shared, world, timeline), b = profile(shared);
    await a.api.reconcileLivingWorldBridge();
    await b.api.reconcileLivingWorldBridge();
    shared.online = false;
    b.state.worldInstances[world.id].sessions[0].turnCount = 7;
    assert.equal(await b.api.reconcileLivingWorldBridge(), false);
    shared.online = true;
    a.state.worldInstances[world.id].sessions[0].turnCount = 3;
    await a.api.writeLivingWorldFile(a.state.worlds[0], a.state.worldInstances[world.id].sessions[0], { required: true });
    await b.api.reconcileLivingWorldBridge();
    assert.equal(b.state.worldInstances[world.id].sessions[0].turnCount, 3);
    assert.ok(b.state.worlds.some(item => item.id !== world.id
        && b.state.worldInstances[item.id].sessions[0].turnCount === 7));
    await a.api.deleteLivingWorldBridgeWorld(a.state.worlds[0]);
    a.state.worlds = [];
    delete a.state.worldInstances[world.id];
    await b.api.reconcileLivingWorldBridge();
    assert.ok(!b.state.worlds.some(item => item.id === world.id));
    assert.equal(shared.definitions.get(world.id).deleted, true);
});
