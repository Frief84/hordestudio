'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('../../scratch/browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '../..');

const definitions = new Map(), timelines = new Map();
let revision = 0, online = true;
const clone = value => JSON.parse(JSON.stringify(value));
const reply = (route, value, status = 200) => route.fulfill({ status,
    contentType: 'application/json', body: JSON.stringify(value) });

async function serve(route) {
    const url = new URL(route.request().url());
    if (url.hostname !== 'phase31.test') return route.abort();
    if (url.pathname.startsWith('/living-worlds/')) {
        if (!online) return reply(route, { error: 'Bridge offline' }, 503);
        const body = route.request().postDataJSON?.() || {};
        if (url.pathname === '/living-worlds/list')
            return reply(route, { timelines: [...timelines.values()].map(item => ({
                worldId: item.world.id, timelineId: item.timeline.id,
                revision: item.revision })) });
        if (url.pathname === '/living-worlds/catalog')
            return reply(route, { worlds: [...definitions.values()].map(clone),
                timelines: [...timelines.values()].map(item => ({
                    worldId: item.world.id, timelineId: item.timeline.id,
                    revision: item.revision })) });
        if (url.pathname === '/living-worlds/load') {
            const item = timelines.get(`${url.searchParams.get('worldId')}\0${url.searchParams.get('timelineId')}`);
            return item ? reply(route, { world: item.world, timeline: item.timeline })
                : reply(route, { error: 'Missing timeline' }, 404);
        }
        if (url.pathname === '/living-worlds/save-definition') {
            const current = definitions.get(body.world.id);
            if ((current?.revision || null) !== (body.expectedRevision || null))
                return reply(route, { error: 'Living World changed in another browser.' }, 409);
            const next = `r${++revision}`;
            definitions.set(body.world.id, { worldId: body.world.id, world: clone(body.world), revision: next });
            return reply(route, { revision: next });
        }
        if (url.pathname === '/living-worlds/save') {
            const key = `${body.world.id}\0${body.timeline.id}`;
            if ((timelines.get(key)?.revision || null) !== (body.expectedRevision || null))
                return reply(route, { error: 'Living World timeline changed in another browser.' }, 409);
            const next = `r${++revision}`;
            timelines.set(key, { world: clone(body.world), timeline: clone(body.timeline), revision: next });
            return reply(route, { revision: next });
        }
        if (url.pathname === '/living-worlds/delete-world') {
            const current = definitions.get(body.worldId);
            if ((current?.revision || null) !== (body.expectedRevision || null))
                return reply(route, { error: 'Living World changed in another browser.' }, 409);
            const next = `r${++revision}`;
            definitions.set(body.worldId, { worldId: body.worldId, revision: next, deleted: true });
            for (const key of timelines.keys()) if (key.startsWith(`${body.worldId}\0`)) timelines.delete(key);
            return reply(route, { revision: next, deleted: true });
        }
        return reply(route, { error: 'Unknown route' }, 404);
    }
    const target = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
    if (!target.startsWith(root + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile())
        return route.fulfill({ status: 404, body: '' });
    const contentType = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(target)] || 'application/octet-stream';
    return route.fulfill({ contentType, body: fs.readFileSync(target) });
}

(async () => {
    const browser = await chromium.launch(launchOptions);
    try {
        const a = await browser.newContext(), b = await browser.newContext();
        await a.route('**/*', serve);
        await b.route('**/*', serve);
        const pageA = await a.newPage(), pageB = await b.newPage();
        const errors = [];
        pageA.on('pageerror', error => errors.push(`A: ${error.message}`));
        pageB.on('pageerror', error => errors.push(`B: ${error.message}`));
        await pageA.goto('https://phase31.test/');
        await pageA.waitForFunction(() => window.__hordeStartup?.loadStateMs > 0, { timeout: 30000 });
        await pageA.evaluate(async () => {
            const world = { id: 'phase31_browser_world', name: 'Shared Browser World',
                description: 'Bridge acceptance fixture', locations: [], entities: [], mediaAssets: [] };
            const timeline = { id: 'phase31_timeline', name: 'Shared timeline', history: [], turnCount: 1 };
            state.worlds.push(world);
            state.worldInstances[world.id] = { activeSessionId: timeline.id, sessions: [timeline] };
            state.worlds.push({ id: 'phase31_definition_only', name: 'Imported Definition',
                description: 'No timeline yet', locations: [], entities: [], mediaAssets: [] });
            await saveState({ allWorldInstances: true });
            await writeLivingWorldFile(world, timeline, { required: true });
            await saveLivingWorldDefinition(state.worlds.find(item =>
                item.id === 'phase31_definition_only'), { required: true });
        });
        await pageB.goto('https://phase31.test/');
        await pageB.waitForFunction(() => window.__hordeStartup?.loadStateMs > 0, { timeout: 30000 });
        const read = page => page.evaluate(() => ({
            world: state.worlds.find(item => item.id === 'phase31_browser_world')?.name,
            turn: state.worldInstances.phase31_browser_world?.sessions?.[0]?.turnCount,
            copies: state.worlds.filter(item => item.name?.includes('local conflict copy')).length
        }));
        assert.deepEqual(await read(pageB), { world: 'Shared Browser World', turn: 1, copies: 0 });
        assert.equal(await pageB.evaluate(() => state.worlds.find(item =>
            item.id === 'phase31_definition_only')?.name), 'Imported Definition');
        await pageA.evaluate(async () => {
            state.worldInstances.phase31_browser_world.sessions[0].turnCount = 2;
            await saveWorldsState({ worldId: 'phase31_browser_world' });
        });
        await pageB.evaluate(() => reconcileLivingWorldBridge());
        assert.equal((await read(pageB)).turn, 2);
        online = false;
        await pageB.evaluate(async () => {
            state.worldInstances.phase31_browser_world.sessions[0].turnCount = 7;
            await saveWorldsState({ worldId: 'phase31_browser_world' });
        });
        online = true;
        await pageA.evaluate(async () => {
            state.worldInstances.phase31_browser_world.sessions[0].turnCount = 3;
            await saveWorldsState({ worldId: 'phase31_browser_world' });
        });
        await pageB.evaluate(() => reconcileLivingWorldBridge());
        assert.equal((await read(pageB)).turn, 3);
        assert.ok((await read(pageB)).copies > 0);
        await pageA.evaluate(async () => {
            const world = state.worlds.find(item => item.id === 'phase31_browser_world');
            await deleteLivingWorldBridgeWorld(world);
            state.worlds = state.worlds.filter(item => item.id !== world.id);
            delete state.worldInstances[world.id];
            await saveState({ allWorldInstances: true, replaceWorldLibrary: true });
        });
        await pageB.evaluate(() => reconcileLivingWorldBridge());
        assert.equal((await read(pageB)).world, undefined);
        assert.equal(definitions.get('phase31_browser_world').deleted, true);
        assert.deepEqual(errors, []);
        console.log('PASS isolated browser profiles: create, timeline update, offline conflict, tombstone');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
