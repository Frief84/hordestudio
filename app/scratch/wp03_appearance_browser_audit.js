/** Isolated appearance check with the real app and synthetic browser storage. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '..');

(async () => {
    const browser = await chromium.launch(launchOptions);
    try {
        const context = await browser.newContext();
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.hostname !== 'wp03-appearance.test') return route.abort();
            const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status:404, body:'{}' });
            return route.fulfill({ contentType: {'.html':'text/html','.js':'text/javascript','.css':'text/css'}[path.extname(file)] || 'application/octet-stream', body:fs.readFileSync(file) });
        });
        const page = await context.newPage();
        const errors = []; page.on('pageerror', error => errors.push(error.message));
        await page.goto('https://wp03-appearance.test/');
        await page.waitForFunction(() => typeof state !== 'undefined' && state.theme
            && document.documentElement.dataset.design && typeof setupCustomizeModal === 'function');
        const before = await page.evaluate(() => ({ theme:JSON.stringify(state.theme), worlds:JSON.stringify(state.worldInstances),
            chats:JSON.stringify(state.chats), design:document.documentElement.dataset.design,
            disabled:document.getElementById('immersive-appearance-style').disabled }));
        assert.equal(before.design, 'classic');
        assert.equal(before.disabled, true);
        await page.evaluate(() => document.getElementById('modal-overlay').classList.add('hidden'));
        await page.click('#customize-modal-btn');
        await page.check('input[name=design-mode][value=immersive]');
        await page.check('input[name=theme-mode][value=light]');
        assert.equal(await page.evaluate(() => state.theme.designMode), 'classic');
        assert.equal(await page.evaluate(() => document.getElementById('immersive-appearance-style').disabled), false);
        await page.click('#cancel-customize-btn');
        assert.equal(await page.evaluate(() => JSON.stringify(state.theme)), before.theme);
        assert.equal(await page.evaluate(() => document.getElementById('immersive-appearance-style').disabled), true);
        await page.click('#customize-modal-btn');
        await page.check('input[name=design-mode][value=immersive]');
        await page.check('input[name=theme-mode][value=light]');
        await page.click('#save-customize-btn');
        await page.waitForFunction(() => document.getElementById('customize-modal-overlay').classList.contains('hidden'));
        assert.deepEqual(await page.evaluate(() => [state.theme.designMode,state.theme.mode,document.documentElement.dataset.design,document.documentElement.dataset.palette]),
            ['immersive','light','immersive','light']);
        assert.deepEqual(await page.evaluate(() => [JSON.stringify(state.worldInstances),JSON.stringify(state.chats)]),[before.worlds,before.chats]);
        await page.reload();
        await page.waitForFunction(() => document.documentElement.dataset.design === 'immersive');
        assert.deepEqual(await page.evaluate(() => [state.theme.designMode,state.theme.mode]),['immersive','light']);
        await page.evaluate(() => document.getElementById('modal-overlay').classList.add('hidden'));
        await page.click('#customize-modal-btn');
        assert.equal(await page.locator('#customize-modal-overlay [role=dialog][aria-modal=true]').count(), 1);
        await page.check('input[name=theme-mode][value=dark]');
        assert.equal(await page.evaluate(() => document.documentElement.dataset.palette), 'dark');
        await page.check('input[name=theme-mode][value=system]');
        await page.emulateMedia({ colorScheme:'light' });
        assert.equal(await page.evaluate(() => document.documentElement.dataset.palette), 'light');
        await page.emulateMedia({ colorScheme:'dark' });
        await page.waitForFunction(() => document.documentElement.dataset.palette === 'dark');
        assert.equal(await page.evaluate(() => document.documentElement.dataset.palette), 'dark');
        await page.check('input[name=theme-mode][value=custom]');
        assert.equal(await page.evaluate(() => document.documentElement.dataset.palette), 'custom');
        await page.locator('#save-customize-btn').focus();
        await page.keyboard.press('Tab');
        assert.equal(await page.evaluate(() => document.activeElement?.id), 'close-customize-btn');
        await page.keyboard.press('Shift+Tab');
        assert.equal(await page.evaluate(() => document.activeElement?.id), 'save-customize-btn');
        await page.keyboard.press('Escape');
        assert.equal(await page.evaluate(() => document.activeElement?.id), 'customize-modal-btn');
        assert.equal(await page.evaluate(() => document.documentElement.dataset.palette), 'light');
        await page.setViewportSize({ width: 360, height: 640 });
        // Collapsed mobile sidebar hides non-short settings buttons by design;
        // Appearance is reached via the expanded navigation.
        assert(await page.locator('#customize-modal-btn').isHidden());
        assert(await page.locator('#more-navigation').isVisible());
        await page.click('#more-navigation');
        assert(await page.locator('#customize-modal-btn').isVisible());
        await page.click('#customize-modal-btn');
        assert(await page.locator('#customize-modal-overlay .modal').evaluate(node => node.getBoundingClientRect().width <= innerWidth));
        await page.click('#cancel-customize-btn');
        await page.screenshot({path:path.join(__dirname,'wp03-immersive-light.png')});
        const oldColour = '#713a8e';
        await page.evaluate(async colour => {
            state.theme.appRed = colour;
            delete state.theme.mode;
            delete state.theme.designMode;
            await saveState();
        }, oldColour);
        await page.reload();
        await page.waitForFunction(() => state.theme.mode === 'custom' && state.theme.designMode === 'classic'
            && document.documentElement.dataset.design === 'classic');
        assert.deepEqual(await page.evaluate(() => [state.theme.appRed, document.documentElement.dataset.design,
            document.documentElement.dataset.palette]), [oldColour, 'classic', 'custom']);
        assert.deepEqual(errors, []);
        console.log('PASS Classic default, Immersive persistence, all palettes, focus, mobile dialog and legacy theme migration');
        await context.close();
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
