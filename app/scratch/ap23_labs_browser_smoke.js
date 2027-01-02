// AP26 browser smoke for the AP23 Labs UI: TinyBrain 3 radio is present,
// selectable, shows the not-distributed panel, and cannot be enabled.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '..');

(async () => {
    const browser = await chromium.launch(launchOptions);
    try {
        const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.hostname !== 'ap23-labs.test') return route.abort();
            const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
                return route.fulfill({ status: 404, body: '' });
            const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream';
            return route.fulfill({ contentType: mime, body: fs.readFileSync(file) });
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto('https://ap23-labs.test/');
        await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined' && !!companionAgencyTimer, null, { timeout: 30000 });
        await page.evaluate(() => { clearInterval(companionAgencyTimer); clearInterval(companionAlwaysOnTimer); hideGlobalSettings(); });
        await page.click('#labs-modal-btn');
        await page.waitForSelector('#labs-overlay:not(.hidden)', { timeout: 10000 });
        const radio = page.locator('input[name="labs-runtime"][value="tinybrain3"]');
        assert.equal(await radio.count(), 1);
        await radio.check();
        assert.equal(await page.locator('#labs-tinybrain3-setup:not(.hidden)').count(), 1);
        assert.match(await page.locator('#labs-tinybrain3-status').textContent(), /Local-only use/);
        // Verification against the route-mock (no bridge, no model) must fail
        // gracefully and leave the runtime unverified; enabling stays blocked.
        await page.click('#labs-tinybrain3-verify-btn');
        await page.waitForFunction(() => document.getElementById('labs-tinybrain3-status').textContent.includes('Verification failed'), null, { timeout: 20000 });
        assert.equal(await page.locator('#labs-tinybrain3-state').textContent(), 'Not verified');
        await page.check('#labs-enabled');
        assert.match(await page.locator('#labs-status-label').textContent(), /TinyBrain 3 local model not verified/);
        // Enabling must be blocked with a toast, not persisted.
        await page.click('#labs-save-btn');
        await page.waitForTimeout(600);
        assert.match(await page.locator('#labs-overlay').evaluate(el => el.classList.contains('hidden') ? 'closed' : 'open'), /open/);
        assert.equal(await page.evaluate(() => window.HordeLabs.currentConfig().enabled), false);
        assert.deepEqual(errors, []);
        console.log('PASS AP23 Labs browser smoke: TinyBrain 3 selectable, not-distributed panel, enable blocked');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
