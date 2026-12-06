'use strict';
const assert = require('node:assert/strict');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();

(async () => {
    const browser = await chromium.launch(launchOptions);
    try {
        const page = await browser.newPage();
        const response = await page.goto('http://127.0.0.1:43127/',
            { waitUntil: 'domcontentloaded' });
        assert.equal(response.status(), 200);
        await page.waitForFunction(() => !!window.HordeContextualObjectResolution
            && !!window.HordeLinkedWorldActions, null, { timeout: 10000 });
        const result = await page.evaluate(() => ({
            contextual: typeof HordeContextualObjectResolution.resolve,
            linked: typeof HordeLinkedWorldActions,
            script: !!document.querySelector(
                'script[src^="worlds/contextual-object-resolution.js"]')
        }));
        assert.deepEqual(result, { contextual: 'function', linked: 'object',
            script: true });
        console.log('PASS local Horde Studio page loads contextual World module');
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
