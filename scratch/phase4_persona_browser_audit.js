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
            state.personas = [normalizePersona({ id: 'phase4-player', name: 'Player', text: 'Original notes.', color: '#4A90E2' })];
            state.activePersonaId = 'phase4-player';
            document.getElementById('persona-edit-pane').dataset.id = '';
            document.getElementById('personas-modal-btn').click();
        });
        assert.equal(await page.locator('#personas-modal-overlay').isVisible(), true);
        assert.equal(await page.locator('#persona-name').inputValue(), 'Player');
        await page.locator('#persona-name').fill('Updated Player');
        await page.locator('#persona-name').blur();
        await page.locator('#save-persona-btn').click();
        assert.equal(await page.evaluate(() => state.personas[0].name), 'Updated Player');
        await page.locator('#add-persona-btn').click();
        assert.equal(await page.evaluate(() => state.personas.length), 2);
        await page.locator('#set-active-persona-btn').click();
        assert.equal(await page.evaluate(() => state.activePersonaId === document.getElementById('persona-edit-pane').dataset.id), true);
        await page.locator('#delete-persona-btn').click();
        assert.equal(await page.locator('#confirm-modal-overlay').isVisible(), true);
        await page.locator('#confirm-ok-btn').click();
        assert.equal(await page.evaluate(() => state.personas.length), 1);
        assert.deepEqual(errors, []);
        console.log('PASS Persona modal, edit, save, create, activate and confirmed delete in isolated Browser state');
    } finally {
        server.kill();
        if (browser) await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
