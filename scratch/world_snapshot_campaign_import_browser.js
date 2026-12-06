/** Import an optimized 200-turn campaign through the real file picker. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();

const root = path.resolve(__dirname, '..');
const audit = path.join(__dirname, 'living_worlds_snapshot_20261113');
const session = JSON.parse(fs.readFileSync(path.join(audit, 'compact_session_200.json'), 'utf8'));
const world = JSON.parse(fs.readFileSync(path.join(__dirname,
    'living_worlds_gameplay_repair_20261113/Haus_am_Apfelbaum_Gameplay_Object_Test.horde_world'), 'utf8'));
const file = path.join(audit, 'import_200_temp.horde_campaign');
fs.writeFileSync(file, JSON.stringify({ _format: 'horde-world-campaign', _version: 1,
    world, instance: { activeSessionId: session.id, sessions: [session] } }));

(async () => {
    const browser = await chromium.launch(launchOptions);
    try {
        const context = await browser.newContext();
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.hostname !== 'snapshot-import.test') return route.abort();
            const target = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
            if (!target.startsWith(root + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile())
                return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ contentType: { '.html': 'text/html', '.js': 'text/javascript',
                '.css': 'text/css' }[path.extname(target)] || 'application/octet-stream',
                body: fs.readFileSync(target) });
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto('https://snapshot-import.test/');
        await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined' && !!companionAgencyTimer,
            null, { timeout: 30000 });
        await page.evaluate(() => { clearInterval(companionAgencyTimer); clearInterval(companionAlwaysOnTimer); });
        await page.waitForFunction(() =>
            ['bundledHumans', 'vectorMemory', 'companionAgency', 'alwaysOn']
                .every(name => typeof window.__hordeStartup?.background?.[name] === 'number')
            && !saveStateInFlight && !worldSaveInFlight && !virtualHumanSaveInFlight,
            null, { timeout: 30000 });
        const importStart = performance.now();
        const chooser = page.waitForEvent('filechooser');
        await page.evaluate(() => document.getElementById('import-world-btn').click());
        await (await chooser).setFiles(file);
        await page.waitForFunction(sessionId => state.worlds.some(world =>
            state.worldInstances?.[world.id]?.sessions?.some(item => item.id === sessionId
                && item.history?.length === 400)),
            session.id, { timeout: 60000 });
        await page.waitForFunction(() => !saveStateInFlight && !worldSaveInFlight,
            null, { timeout: 60000 });
        let durableShard = 0;
        for (let attempt = 0; attempt < 80 && !durableShard; attempt++) {
            durableShard = await page.evaluate(async sessionId => {
                const world = state.worlds.find(world => state.worldInstances?.[world.id]?.sessions
                    ?.some(item => item.id === sessionId && item.history?.length === 400));
                if (!world) return 0;
                const raw = await new Promise(resolve => {
                    const tx = HordeDB.db.transaction('state', 'readonly');
                    const req = tx.objectStore('state').get(`worldInstance:${world.id}`);
                    req.onsuccess = () => resolve(req.result);
                    req.onerror = () => resolve(null);
                });
                return raw?.blob?.size || 0;
            }, session.id);
            if (!durableShard) await page.waitForTimeout(250);
        }
        assert(durableShard > 0, 'Imported campaign was not committed to its World shard');
        const importMs = Math.round(performance.now() - importStart);
        const imported = await page.evaluate(async sessionId => {
            const world = state.worlds.find(world => state.worldInstances?.[world.id]?.sessions
                ?.some(item => item.id === sessionId && item.history?.length === 400));
            const session = state.worldInstances[world.id].sessions.find(item => item.id === sessionId);
            const dm = session.history.filter(message => message.role === 'dm');
            const checkpoint = materializeWorldTurnSnapshot(session, dm[50].turnSnapshot);
            const copy = structuredClone(session);
            const worldCopy = structuredClone(world);
            const restored = restoreWorldTurnState(worldCopy, copy, dm[50].turnSnapshot);
            const raw = await new Promise((resolve, reject) => {
                const tx = HordeDB.db.transaction('state', 'readonly');
                const req = tx.objectStore('state').get(`worldInstance:${world.id}`);
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
            });
            return { worldId: world.id, sessionId: session.id, history: session.history.length,
                version: session.worldStateVersion, inventory: session.inventory,
                npcMara: session.entityStates?.npc_mara?.inventory,
                npcJonas: session.entityStates?.npc_jonas?.inventory,
                checkpointVersion: checkpoint.session.worldStateVersion,
                restored, restoredVersion: copy.worldStateVersion,
                deltas: dm.filter(message => message.turnSnapshot?.schema === 6).length,
                shardBlobBytes: raw?.blob?.size || null,
                rawKeys: raw && Object.keys(raw).slice(0, 6),
                shardType: raw?.$hordeWorldShard || null,
                storageUsageBytes: (await navigator.storage.estimate()).usage };
        }, session.id);
        assert.equal(imported.history, 400);
        assert.equal(imported.version, 200);
        assert.equal(imported.restored, true);
        assert.equal(imported.restoredVersion, imported.checkpointVersion);
        assert(imported.deltas >= 180);
        if (!(imported.shardBlobBytes > 0 && imported.shardBlobBytes < 2_000_000))
            console.error('Import shard diagnostic:', JSON.stringify(imported));
        assert(imported.shardBlobBytes > 0 && imported.shardBlobBytes < 2_000_000);
        const reloadStart = performance.now();
        await page.reload();
        await page.waitForFunction(id => state.worldInstances?.[id]?.sessions?.[0]?.history?.length === 400,
            imported.worldId, { timeout: 60000 });
        const reloaded = await page.evaluate(async id => {
            const session = state.worldInstances[id].sessions[0];
            const dm = session.history.filter(message => message.role === 'dm');
            return { version: session.worldStateVersion, inventory: session.inventory,
                npcMara: session.entityStates?.npc_mara?.inventory,
                npcJonas: session.entityStates?.npc_jonas?.inventory,
                checkpointVersion: materializeWorldTurnSnapshot(session, dm[50].turnSnapshot).session.worldStateVersion };
        }, imported.worldId);
        assert.equal(reloaded.version, imported.version);
        assert.deepEqual(reloaded.inventory, imported.inventory);
        assert.deepEqual(reloaded.npcMara, imported.npcMara);
        assert.deepEqual(reloaded.npcJonas, imported.npcJonas);
        assert.equal(reloaded.checkpointVersion, imported.checkpointVersion);
        const reloadMs = Math.round(performance.now() - reloadStart);
        const rewound = await page.evaluate(async worldId => {
            const world = state.worlds.find(item => item.id === worldId);
            const session = state.worldInstances[worldId].sessions[0];
            const dm = session.history.filter(message => message.role === 'dm');
            const index = session.history.indexOf(dm[50]) - 1;
            if (!restoreWorldTurnState(world, session, dm[50].turnSnapshot))
                throw new Error('Old checkpoint could not restore');
            session.history.splice(index);
            await saveWorldsState({ worldId });
            const saved = (await HordeDB.get(`worldInstance:${worldId}`)).sessions[0];
            return { version: session.worldStateVersion, history: session.history.length,
                inventory: session.inventory,
                savedVersion: saved.worldStateVersion, savedHistory: saved.history.length };
        }, imported.worldId);
        assert.equal(rewound.version, 50);
        assert.equal(rewound.history, 100);
        assert.equal(rewound.savedVersion, 50);
        assert.equal(rewound.savedHistory, 100);
        await page.reload();
        await page.waitForFunction(id => state.worldInstances?.[id]?.sessions?.[0]?.history?.length === 100,
            imported.worldId, { timeout: 60000 });
        const rewoundReload = await page.evaluate(id => {
            const session = state.worldInstances[id].sessions[0];
            const dm = session.history.filter(message => message.role === 'dm');
            return { version: session.worldStateVersion, history: session.history.length,
                inventory: session.inventory,
                olderVersion: materializeWorldTurnSnapshot(session, dm[30].turnSnapshot).session.worldStateVersion };
        }, imported.worldId);
        assert.equal(rewoundReload.version, 50);
        assert.equal(rewoundReload.history, 100);
        assert.deepEqual(rewoundReload.inventory, rewound.inventory);
        assert.equal(rewoundReload.olderVersion, 30);
        assert.deepEqual(errors, []);
        console.log(JSON.stringify({ status: 'PASS', imported, importMs,
            reloadMs, reloadMatched: true,
            rewound, rewoundReload }));
    } finally {
        await browser.close();
        fs.unlinkSync(file);
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
