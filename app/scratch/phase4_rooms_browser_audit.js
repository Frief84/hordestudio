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
        await page.evaluate(() => {
            clearInterval(companionAgencyTimer);clearInterval(companionAlwaysOnTimer);
            hideGlobalSettings();
            state.characters = [
                { id: 'alice', name: 'Alice', model: 'local/model-one', tags: [] },
                { id: 'beau', name: 'Beau', model: 'local/model-one', tags: [] }
            ];
            state.rooms = [];state.activeRoomId = null;state.activeCharId = null;
            switchView('library');
            document.querySelector('#library-view .tab[data-tab="rooms"]').click();
            document.getElementById('create-new-room-btn').click();
        });
        assert.equal(await page.locator('#room-studio-overlay').isVisible(), true);
        await page.locator('#room-name').fill('Circle');
        await page.locator('#room-scenario').fill('A quiet library.');
        await page.evaluate(() => document.querySelectorAll('.room-char-checkbox input').forEach(input => { input.checked = true; input.dispatchEvent(new Event('change', { bubbles: true })); }));
        await page.locator('#save-room-btn').click();
        await page.locator('#room-grid').getByText('Circle', { exact: true }).waitFor();
        assert.equal(await page.evaluate(() => state.rooms.length), 1);
        assert.equal(await page.evaluate(() => state.rooms[0].characterIds.length), 2);
        assert.match(await page.locator('#room-grid').textContent(), /Circle/);
        await page.reload();
        await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined' && !!companionAgencyTimer);
        await page.evaluate(() => {
            clearInterval(companionAgencyTimer);clearInterval(companionAlwaysOnTimer);
            hideGlobalSettings();switchView('library');
            document.querySelector('#library-view .tab[data-tab="rooms"]').click();
        });
        assert.equal(await page.evaluate(() => state.rooms.length), 1, 'saved room must restore after reload');
        assert.match(await page.locator('#room-grid').textContent(), /Circle/);
        await page.locator('#room-grid .enter-room-btn').click();
        assert.equal(await page.evaluate(() => state.activeRoomId === state.rooms[0].id && state.activeCharId === null), true);
        await page.evaluate(() => { switchView('library');document.querySelector('#library-view .tab[data-tab="rooms"]').click(); });
        await page.locator('#room-grid .edit-room-bottom-btn').click();
        assert.equal(await page.locator('#room-name').inputValue(), 'Circle');
        await page.evaluate(() => { chatTurnInProgress = true; });
        await page.locator('#delete-room-btn').click();
        await page.locator('#confirm-ok-btn').click();
        assert.equal(await page.evaluate(() => state.rooms.length), 1, 'busy Chat turn must retain room');
        await page.evaluate(() => { chatTurnInProgress = false; });
        await page.locator('#delete-room-btn').click();
        await page.locator('#confirm-ok-btn').click();
        assert.equal(await page.evaluate(() => state.rooms.length), 0);
        assert.deepEqual(errors, []);
        console.log('PASS Group Chat room creation, participants, save/reload, play, edit, busy guard and confirmed delete');
    } finally {
        server.kill();
        if (browser) await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
