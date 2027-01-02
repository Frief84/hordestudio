/** Fresh-profile bundled archive and receipt gate. No productive World data. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'worlds/bundled/manifest.json'), 'utf8'));
const files = [...manifest.starter, ...manifest.included];
const ids = files.map(file => JSON.parse(fs.readFileSync(path.join(root, 'worlds/bundled', file), 'utf8')).id);

(async () => {
    const browser = await chromium.launch(launchOptions);
    try {
        const context = await browser.newContext();
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.hostname !== 'wp03-world-loader.test') return route.abort();
            const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
                return route.fulfill({ status: 404, body: '' });
            const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(file)] || 'application/octet-stream';
            return route.fulfill({ contentType: mime, body: fs.readFileSync(file) });
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const open = async minimum => {
            await page.goto('https://wp03-world-loader.test/');
            await page.waitForFunction(min => typeof state !== 'undefined' && state.worlds.length >= min && !saveStateInFlight,
                minimum);
        };
        await open(ids.length);
        const first = await page.evaluate(() => ({ ids: state.worlds.map(w => w.id), names: state.worlds.map(w => w.name),
            receipts: state.globalSettings.includedWorldReceipts }));
        for (const id of ids) assert(first.ids.includes(id), `missing archive ${id}`);
        assert.equal(new Set(first.ids).size, first.ids.length);
        const edited = ids[0], removed = ids.at(-1);
        await page.evaluate(async ({ edited, removed }) => {
            state.worlds.find(w => w.id === edited).name = 'User-edited archive';
            state.worlds = state.worlds.filter(w => w.id !== removed);
            await saveState();
        }, { edited, removed });
        await open(ids.length - 1);
        const second = await page.evaluate(({ edited, removed }) => ({
            editedName: state.worlds.find(w => w.id === edited)?.name,
            removedPresent: state.worlds.some(w => w.id === removed),
            count: state.worlds.length
        }), { edited, removed });
        assert.equal(second.editedName, 'User-edited archive');
        assert.equal(second.removedPresent, false);
        assert.equal(second.count, ids.length - 1);
        assert.deepEqual(errors, []);
        console.log('PASS eight public World archives load; user edit and deleted included World survive reload.');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
