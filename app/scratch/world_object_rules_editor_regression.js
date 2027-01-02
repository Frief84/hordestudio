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
            const oldWorld = { id: 'legacy_inventory', name: 'Legacy inventory',
                locations: [], entities: [], hudConfig: { stats: [], showInventory: false },
                gameRules: { modules: { inventory: false, commerce: false,
                    equipment: false }, dynamicObjectDiscovery: { enabled: false,
                    allowAmbientObjects: false, allowUncertainDiscoveries: false } } };
            normalizeWorldGameRules(oldWorld);
            const legacyInventory = oldWorld.gameRules.modules.inventory;
            const legacyDiscovery = oldWorld.gameRules.dynamicObjectDiscovery.enabled;
            const inventoryVisible = oldWorld.hudConfig.showInventory;
            const otherModulesPreserved = oldWorld.gameRules.modules.commerce === false
                && oldWorld.gameRules.modules.equipment === false;
            const noInventorySwitch = !document.querySelector(
                '#w-rules-modules-grid [data-rule-module="inventory"]');
            const noDiscoverySwitch = !document.getElementById(
                'w-dynamic-object-discovery-enabled');
            oldWorld.entities.push({ id: 'ctx_test', name: 'Test object',
                type: 'item', sessionOrigin: 'ui_test', sceneOrigin: 'room' });
            state.activeWorldId = oldWorld.id;
            state.worldInstances[oldWorld.id] = { activeSessionId: 'ui_test',
                sessions: [{ id: 'ui_test', entityStates: { ctx_test: {
                    location: '', quantity: 0 } },
                inventory: [{ id: 'ctx_test', name: 'Test object', quantity: 1 }] }] };
            const heldPlacement = worldStudioItemPlacement(oldWorld,
                oldWorld.entities[0]);
            state.worldInstances[oldWorld.id].sessions[0].inventory = [];
            state.worldInstances[oldWorld.id].sessions[0].entityStates.ctx_test.location = 'room';
            const droppedPlacement = worldStudioItemPlacement(oldWorld,
                oldWorld.entities[0]);
            oldWorld.entities.push({ id: 'latch', name: 'Latch',
                type: 'interactable', locationId: 'room' });
            oldWorld.groups = [];
            oldWorld.factions = [];
            normalizeAuthoredWorld(oldWorld);
            const interactablePreserved = oldWorld.entities.find(item =>
                item.id === 'latch')?.type === 'interactable';
            const directory = document.createElement('div');
            renderWorldEntityDirectory(oldWorld, directory, 'items');
            const interactableVisible = directory.textContent.includes('Latch')
                && directory.textContent.includes('Test object');
            document.getElementById('w-object-rules-json').value =
                '{"exceptions":[{"id":"bad"}]}';
            const rejected = saveWorldGameRuleControls(world) === false;
            return { legacyUnchanged, saved, first, preserved, rejected,
                legacyInventory, legacyDiscovery, inventoryVisible,
                otherModulesPreserved, noInventorySwitch, noDiscoverySwitch,
                heldPlacement, droppedPlacement, interactableVisible,
                interactablePreserved };
        });
        assert.equal(result.legacyUnchanged, true);
        assert.equal(result.saved, true);
        assert.equal(result.first.maxTechnologyLevel, 1);
        assert.equal(result.first.allowSupernatural, false);
        assert.equal(result.first.exceptions[0].locationId, 'chest_room');
        assert.equal(result.preserved, true);
        assert.equal(result.rejected, true);
        for (const key of ['legacyInventory', 'legacyDiscovery',
            'inventoryVisible', 'otherModulesPreserved', 'noInventorySwitch',
            'noDiscoverySwitch']) assert.equal(result[key], true, key);
        assert.equal(result.heldPlacement, 'Held by player');
        assert.equal(result.droppedPlacement, 'room');
        assert.equal(result.interactableVisible, true);
        assert.equal(result.interactablePreserved, true);
        console.log('PASS object rule editor: optional legacy field, author settings, normalization, invalid input rejection');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
