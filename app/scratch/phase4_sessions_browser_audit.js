'use strict';
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();

(async () => {
    const server = spawn('python3', ['scratch/vh2_browser_server.py'], { stdio: ['ignore', 'pipe', 'pipe'] });
    let browser;
    try {
        const port = await new Promise((resolve, reject) => {
            server.stdout.once('data', data => resolve(Number(String(data).trim())));
            server.stderr.on('data', data => process.stderr.write(data));
            server.once('exit', code => reject(Error(`Fixture server exited ${code}`)));
        });
        const base = `http://127.0.0.1:${port}`;
        browser = await chromium.launch(launchOptions);
        const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
        await page.goto(`${base}/index.html`);
        await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined' && !!companionAgencyTimer);
        await page.evaluate(async () => {
            clearInterval(companionAgencyTimer); clearInterval(companionAlwaysOnTimer);
            hideGlobalSettings();
            state.characters = [{ id: 'phase4-char', name: 'Session Fixture', model: 'local/model', intro: '' }];
            state.rooms = []; state.activeCharId = 'phase4-char'; state.activeRoomId = null;
            state.chats = {}; state.activeSessionId = {};
            await saveState();
            switchView('chat'); renderChat();
        });
        assert.equal(await page.locator('#session-select option').count(), 1);
        await page.locator('#new-session-btn').click();
        await page.waitForFunction(() => state.chats['phase4-char']?.length === 2
            && document.querySelectorAll('#session-select option').length === 2);
        assert.equal(await page.locator('#session-select option').count(), 2);
        await page.evaluate(() => { window.prompt = () => '  Renamed Session  '; });
        await page.locator('#rename-session-btn').click();
        await page.waitForFunction(() => state.chats['phase4-char'][1].name === 'Renamed Session');
        assert.match(await page.locator('#session-select').textContent(), /Renamed Session/);
        await page.waitForFunction(async () => {
            const chats = await HordeDB.get('chats');
            return chats?.['phase4-char']?.length === 2
                && chats['phase4-char'][1].name === 'Renamed Session';
        });
        await page.reload();
        await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined' && !!companionAgencyTimer);
        await page.evaluate(() => { clearInterval(companionAgencyTimer); clearInterval(companionAlwaysOnTimer); hideGlobalSettings(); });
        assert.equal(await page.evaluate(() => state.chats['phase4-char']?.length), 2);
        assert.equal(await page.evaluate(() => state.chats['phase4-char'][1].name), 'Renamed Session');
        await page.evaluate(() => { state.activeCharId = 'phase4-char'; state.activeRoomId = null; switchView('chat'); renderChat(); });
        await page.locator('#session-select').selectOption({ index: 0 });
        assert.equal(await page.evaluate(() => state.activeSessionId['phase4-char'] === state.chats['phase4-char'][0].id), true);
        await page.evaluate(() => { chatTurnInProgress = true; });
        await page.locator('#clear-history-btn').click();
        await page.locator('#confirm-ok-btn').click();
        assert.equal(await page.evaluate(() => state.chats['phase4-char'].length), 2);
        await page.evaluate(() => { chatTurnInProgress = false; });
        await page.locator('#clear-history-btn').click();
        await page.locator('#confirm-ok-btn').click();
        await page.waitForFunction(() => state.chats['phase4-char']?.length === 1);
        assert.equal(await page.evaluate(() => state.chats['phase4-char'][0].name), 'Renamed Session');
        assert.deepEqual(errors, []);
        console.log('PASS Chat session create, rename, reload, selection and guarded history deletion');
    } finally {
        server.kill();
        if (browser) await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
