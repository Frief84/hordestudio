'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '..');

(async () => {
    const browser = await chromium.launch(launchOptions);
    try {
        const page = await browser.newPage();
        await page.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.hostname !== 'object-rules.test') return route.abort();
            const file = path.resolve(root,
                decodeURIComponent(url.pathname.slice(1) || 'index.html'));
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file))
                return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ contentType: {
                '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css'
            }[path.extname(file)] || 'application/octet-stream',
            body: fs.readFileSync(file) });
        });
        await page.goto('https://object-rules.test/');
        const result = await page.evaluate(() => {
            const world = { id: 'rules_fixture', name: 'Rules fixture',
                locations: [], entities: [], hudConfig: { stats: [] },
                gameRules: { modules: { livingWorld: true } } };
            normalizeWorldGameRules(world);
            const legacyUnchanged = !Object.hasOwn(world.gameRules, 'objectSemantics');
            loadWorldGameRuleControls(world);
            document.getElementById('w-object-technology-level').value = '1';
            document.getElementById('w-object-allow-supernatural').checked = false;
            document.getElementById('w-object-rules-json').value = JSON.stringify({
                exceptions: [{ id: 'old_relic', name: 'Old relic',
                    locationId: 'chest_room' }],
                exclusions: [{ id: 'forbidden_item', name: 'Forbidden item' }] });
            const saved = saveWorldGameRuleControls(world);
            const first = structuredClone(world.gameRules.objectSemantics);
            normalizeWorldGameRules(world);
            const preserved = JSON.stringify(world.gameRules.objectSemantics)
                === JSON.stringify(first);
            document.getElementById('w-object-rules-json').value =
                '{"exceptions":[{"id":"bad"}]}';
            const rejected = saveWorldGameRuleControls(world) === false;
            return { legacyUnchanged, saved, first, preserved, rejected };
        });
        assert.equal(result.legacyUnchanged, true);
        assert.equal(result.saved, true);
        assert.equal(result.first.maxTechnologyLevel, 1);
        assert.equal(result.first.allowSupernatural, false);
        assert.equal(result.first.exceptions[0].locationId, 'chest_room');
        assert.equal(result.preserved, true);
        assert.equal(result.rejected, true);
        console.log('PASS object rule editor: optional legacy field, author settings, normalization, invalid input rejection');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
