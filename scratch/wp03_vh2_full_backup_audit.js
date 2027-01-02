'use strict';
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();
const Archive = require('../infrastructure/transfer/large-archive.js');
globalThis.HordeHumanPackage = require('../virtual_humans/human-package.js');
globalThis.FileReader = class {
    readAsDataURL(blob) {
        blob.arrayBuffer().then(bytes => {
            this.result = `data:${blob.type};base64,${Buffer.from(bytes).toString('base64')}`;
            this.onload?.();
        }, error => { this.error = error; this.onerror?.(); });
    }
};

(async () => {
    const server = spawn('python3', ['scratch/vh2_browser_server.py'], { stdio: ['ignore', 'pipe', 'pipe'] });
    let browser, browserServer, recoveryServer;
    const file = 'scratch/wp03-vh2-full-backup.hordebackup';
    try {
        const port = await new Promise((resolve, reject) => {
            server.stdout.once('data', data => resolve(Number(String(data).trim())));
            server.once('exit', code => reject(Error(`Fixture exited ${code}`)));
            server.stderr.on('data', data => process.stderr.write(data));
        });
        const base = `http://127.0.0.1:${port}`;
        browserServer = await chromium.launchServer(launchOptions);
        browser = await chromium.connect(browserServer.wsEndpoint());
        const page = await browser.newPage();
        page.on('pageerror', error => console.error('Browser error:', error.message));
        await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
        await page.goto(base + '/index.html');
        await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined' && !!companionAgencyTimer);
        await page.evaluate(base => {
            clearInterval(companionAgencyTimer);
            clearInterval(companionAlwaysOnTimer);
            mcpBridgeBase = () => base;
            state.globalSettings.localBaseUrl = base + '/test';
            state.globalSettings.apiProvider = 'local';
            state.globalSettings.defaultModel = 'browser-fixture';
            const companion = normalizeCompanion({ id: 'backup-audit', name: 'Backup Audit', age: 28,
                textProvider: 'local', model: 'browser-fixture', locationMode: 'custom', timezoneOffsetMinutes: 0,
                personality: 'Quiet and curious', lifeProfile: { initializedAt: 1788764400000,
                    places: [{ id: 'home', label: 'Home', kind: 'home' }], weeklySchedule: [],
                    sleepPolicy: { enabled: false } } });
            state.companions = [companion];
            state.activeCompanionId = companion.id;
            ensureCompanionTimelineStore(companion.id);
            hideGlobalSettings();
            switchView('companionChat');
            renderCompanionThread();
            vhOpenWorkspace('overview');
        }, base);
        await page.locator('[data-start-persistent]').click();
        await page.waitForFunction(() => getActiveCompanionTimeline('backup-audit')?.vh2?.running === true);
        await page.evaluate(() => { showGlobalSettings(); activateSettingsSection('data'); });
        assert(await page.locator('#backup-all-btn').isVisible());
        const [download] = await Promise.all([
            page.waitForEvent('download', { timeout: 60000 }).catch(async error => {
                const state = await page.evaluate(() => ({ label: document.getElementById('backup-all-btn')?.textContent,
                    disabled: document.getElementById('backup-all-btn')?.disabled,
                    toast: document.querySelector('#toast-container .toast:last-child')?.textContent }));
                throw Error(`Backup stalled: ${JSON.stringify(state)}; ${error.message}`);
            }),
            page.locator('#backup-all-btn').click()
        ]);
        await download.saveAs(file);
        const data = await Archive.unpack(new Blob([fs.readFileSync(file)]), 'full-backup');
        assert.equal(data._format, 'horde-studio-backup');
        assert.equal(data.vh2Checkpoints.length, 1);
        assert.equal(Buffer.from(await data.vh2Checkpoints[0].data.arrayBuffer()).subarray(0, 2).toString(), 'PK');
        recoveryServer = spawn('python3', ['scratch/vh2_browser_server.py'], { stdio: ['ignore', 'pipe', 'pipe'] });
        const recoveryPort = await new Promise((resolve, reject) => {
            recoveryServer.stdout.once('data', data => resolve(Number(String(data).trim())));
            recoveryServer.once('exit', code => reject(Error(`Recovery fixture exited ${code}`)));
            recoveryServer.stderr.on('data', data => process.stderr.write(data));
        });
        const recoveryBase = `http://127.0.0.1:${recoveryPort}`;
        const recovery = await browser.newPage();
        recovery.on('pageerror', error => console.error('Recovery browser error:', error.message));
        await recovery.route('**/*', route => route.request().url().startsWith(recoveryBase) ? route.continue() : route.abort());
        await recovery.goto(recoveryBase + '/index.html');
        await recovery.waitForFunction(() => typeof companionAgencyTimer !== 'undefined' && !!companionAgencyTimer);
        await recovery.evaluate(base => {
            clearInterval(companionAgencyTimer);
            clearInterval(companionAlwaysOnTimer);
            mcpBridgeBase = () => base;
            showGlobalSettings();
            activateSettingsSection('data');
        }, recoveryBase);
        await recovery.locator('#restore-all-input').setInputFiles(file);
        await recovery.locator('#confirm-modal-overlay:not(.hidden)').waitFor();
        assert.equal(await recovery.locator('#confirm-title').textContent(), 'Restore Backup');
        await recovery.locator('#confirm-ok-btn').click();
        await recovery.waitForFunction(() => state.companions.some(companion => companion.id === 'backup-audit'), null, { timeout: 60000 });
        const restoredWorld = await recovery.evaluate(() => state.companionTimelines['backup-audit'].sessions.find(t => t.vh2?.worldId)?.vh2?.worldId);
        assert.equal(restoredWorld, data.vh2Checkpoints[0].worldId);
        const projection = await (await fetch(recoveryBase + '/vh2/projection?worldId=' + encodeURIComponent(restoredWorld))).json();
        assert.equal(projection.worldId, restoredWorld);
        console.log('PASS VH2 full backup download, archive contents, and restore into a separate fixture');
    } finally {
        fs.rmSync(file, { force: true });
        await browser?.close().catch(() => {});
        await browserServer?.close().catch(() => {});
        server.kill();
        recoveryServer?.kill();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
