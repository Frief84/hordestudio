/** Verify one-time legacy snapshot backup and exact restore through IndexedDB. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();

const root = path.resolve(__dirname, '..');
const packed = fs.readFileSync(path.join(__dirname,
    'living_worlds_snapshot_20261113/baseline_session_20.json.gz'));
const session = JSON.parse(zlib.gunzipSync(packed));
const world = JSON.parse(fs.readFileSync(path.join(__dirname,
    'living_worlds_gameplay_repair_20261113/Haus_am_Apfelbaum_Gameplay_Object_Test.horde_world')));

(async () => {
    const browser = await chromium.launch(launchOptions);
    try {
        const context = await browser.newContext();
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.hostname !== 'snapshot-migrate.test') return route.abort();
            const target = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
            if (!target.startsWith(root + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile())
                return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ contentType: { '.html': 'text/html', '.js': 'text/javascript',
                '.css': 'text/css' }[path.extname(target)] || 'application/octet-stream', body: fs.readFileSync(target) });
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto('https://snapshot-migrate.test/');
        await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined' && !!companionAgencyTimer,
            null, { timeout: 30000 });
        await page.evaluate(() => { clearInterval(companionAgencyTimer); clearInterval(companionAlwaysOnTimer); });
        await page.waitForFunction(() => !saveStateInFlight && !worldSaveInFlight && !virtualHumanSaveInFlight,
            null, { timeout: 30000 });
        const outcome = await page.evaluate(async ({ world, session }) => {
            world.id = 'snapshot_legacy_migration_fixture';
            session.id = 'snapshot_legacy_timeline';
            delete session.snapshotCodecVersion;
            const pre = JSON.stringify(session);
            state.worlds.push(world);
            state.worldInstances[world.id] = { activeSessionId: session.id, sessions: [session] };
            state.activeWorldId = world.id;
            await saveWorldsState();
            const count = compactWorldHistorySnapshots(world, session, { keepRecent: 2 });
            await saveWorldsState();
            const backup = await HordeDB.get(`worldSnapshotBackup:${world.id}:${session.id}`);
            const stored = await HordeDB.get(`worldInstance:${world.id}`);
            const dm = stored.sessions[0].history.filter(message => message.role === 'dm');
            const restored = materializeWorldTurnSnapshot(stored.sessions[0], dm[10].turnSnapshot);
            const raw = await new Promise(resolve => {
                const tx = HordeDB.db.transaction('state', 'readonly');
                const req = tx.objectStore('state').get(`worldSnapshotBackup:${world.id}:${session.id}`);
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => resolve(null);
            });
            return { count, preMatchesBackup: JSON.stringify(backup?.session) === pre,
                backupWorldId: backup?.world?.id,
                storedCodec: stored.sessions[0].snapshotCodecVersion,
                storedDeltas: dm.filter(message => message.turnSnapshot?.schema === 6).length,
                checkpointTurn: restored.session.turnCount,
                backupBlobBytes: raw?.blob?.size || 0,
                backupFormat: backup?.format };
        }, { world, session });
        assert.equal(outcome.count, 18);
        assert.equal(outcome.preMatchesBackup, true);
        assert.equal(outcome.backupWorldId, 'snapshot_legacy_migration_fixture');
        assert.equal(outcome.storedCodec, 6);
        assert.equal(outcome.storedDeltas, 17);
        assert(outcome.backupBlobBytes > 0);
        assert.equal(outcome.backupFormat, 'world-session-before-snapshot-v6');
        await page.reload();
        await page.waitForFunction(() => state.worldInstances?.snapshot_legacy_migration_fixture
            ?.sessions?.[0]?.snapshotCodecVersion === 6, null, { timeout: 30000 });
        const reload = await page.evaluate(async () => {
            const session = state.worldInstances.snapshot_legacy_migration_fixture.sessions[0];
            const dm = session.history.filter(message => message.role === 'dm');
            const backup = await HordeDB.get(`worldSnapshotBackup:snapshot_legacy_migration_fixture:${session.id}`);
            return { history: session.history.length,
                checkpointTurn: materializeWorldTurnSnapshot(session, dm[10].turnSnapshot).session.turnCount,
                backupPresent: !!backup?.session };
        });
        assert.equal(reload.history, 40);
        assert.equal(reload.checkpointTurn, outcome.checkpointTurn);
        assert.equal(reload.backupPresent, true);
        const downloadEvent = page.waitForEvent('download');
        await page.evaluate(() => {
            state.activeWorldId = 'snapshot_legacy_migration_fixture';
            switchView('worldPlay');
            renderWorldPlayState();
        });
        await page.waitForFunction(() => !document.getElementById('world-download-snapshot-backup').hidden);
        await page.evaluate(() => document.getElementById('world-download-snapshot-backup').click());
        const download = await downloadEvent;
        assert(download.suggestedFilename().endsWith('_before_snapshot_optimization.horde_campaign'));
        const stream = await download.createReadStream();
        let downloadedBytes = 0;
        for await (const chunk of stream) downloadedBytes += chunk.length;
        assert(downloadedBytes > 0);
        const chooser = page.waitForEvent('filechooser');
        await page.evaluate(() => document.getElementById('import-world-btn').click());
        await (await chooser).setFiles(await download.path());
        await page.waitForFunction(() => state.worlds.some(world =>
            world.id.startsWith('world_') && state.worldInstances?.[world.id]?.sessions
                ?.some(session => session.id === 'snapshot_legacy_timeline'
                    && session.history?.length === 40)), null, { timeout: 30000 });
        const recovered = await page.evaluate(() => {
            const world = state.worlds.find(world => world.id.startsWith('world_')
                && state.worldInstances?.[world.id]?.sessions
                    ?.some(session => session.id === 'snapshot_legacy_timeline'));
            const session = state.worldInstances[world.id].sessions[0];
            const dm = session.history.filter(message => message.role === 'dm');
            return { history: session.history.length,
                full: dm.filter(message => message.turnSnapshot?.schema === 5).length,
                oldPost: dm.filter(message => message.versionSnapshots?.length).length };
        });
        assert.deepEqual(recovered, { history: 40, full: 20, oldPost: 20 });
        await page.evaluate(async () => {
            const worldId = 'snapshot_legacy_migration_fixture';
            const instance = state.worldInstances[worldId];
            instance.sessions.push({ id: 'backup_gc_alternate', name: 'Alternate', history: [],
                snapshotCodecVersion: 6 });
            instance.activeSessionId = 'snapshot_legacy_timeline';
            state.activeWorldId = worldId;
            await saveWorldsState();
            renderWorldPlayState();
            document.getElementById('world-del-session-btn').click();
            document.getElementById('confirm-ok-btn').click();
        });
        await page.waitForFunction(async () => {
            const key = 'worldSnapshotBackup:snapshot_legacy_migration_fixture:snapshot_legacy_timeline';
            return (await HordeDB.get(key)) == null
                && state.worldInstances.snapshot_legacy_migration_fixture.sessions.length === 1;
        }, null, { timeout: 30000 });
        assert.deepEqual(errors, []);
        console.log(JSON.stringify({ status: 'PASS', outcome, reload, downloadedBytes,
            recovered, deletedTimelineBackupCollected: true }));
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
