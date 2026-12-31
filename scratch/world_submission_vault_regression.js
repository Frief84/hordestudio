'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();
const lore = require('../assets/worlds/world-lore');
const { executeLinkedActions, parseAuthoredSceneItem, previewAuthoredSceneItems,
    countItemStock } =
    require('../worlds/linked-world-actions');

// Regression fixture (anonymized, test branch only). The private original
// world is never read by this test. Override with HORDE_SUBMISSION_WORLD_EXPORT.
const source = process.env.HORDE_SUBMISSION_WORLD_EXPORT ||
    path.join(__dirname, '..', 'worlds', 'tests', 'fixtures', 'world_engine_regression_fixture.horde_world');
if (!fs.existsSync(source)) {
    console.log('SKIP regression fixture not available; set HORDE_SUBMISSION_WORLD_EXPORT');
    process.exit(0);
}
const original = JSON.parse(fs.readFileSync(source, 'utf8'));
const room = original.locations.find(location => location.id === 'fixture_loc_01');
assert(room);
assert.deepEqual(parseAuthoredSceneItem('Wooden table with three pairs of handcuffs'),
    { name: 'pair of handcuffs', quantity: 3 });
const newSession = (world, id) => ({ id, playerLocation: room.id, inventory: [],
    entityStates: {}, sceneItemSeeds: {}, history: [], turnEvents: [], turnCount: 1 });
const takePlan = (itemId, quantity, eventLabels) => ({
    actions: [{ action_id: 'take', request: 'Take handcuffs', kind: 'physical',
        status: 'resolved', response_id: 'take_p', action_effects: {
            item_transfer: [{ actor_id: 'player', item_id: itemId,
                from_id: room.id, to_id: 'player', quantity }] } }],
    narrative: [{ id: 'take_p', action_id: 'take', text: 'Taken.' }],
    events: eventLabels.map((label, index) => ({ id: `take_e_${index}`,
        action_id: 'take', passage_id: 'take_p', type: 'inventory',
        status: 'completed', actor_id: 'player', action: 'take', item: label }))
});
const stockSession = newSession(original, 'submission_stock_test');
const preview = previewAuthoredSceneItems(original, stockSession, room.id);
assert(preview);
const stock = preview.world.entities.find(entity => entity.sceneOrigin === room.id
    && entity.name === 'pair of handcuffs');
assert(stock, 'the room claim must become a canonical item before intent resolution');
assert.equal(preview.session.entityStates[stock.id].quantity, 3);
assert.equal(stock.startLocation, room.id);
const stockTake = executeLinkedActions(takePlan(stock.id, 1, [stock.name, stock.id]),
    original, stockSession, { requireEffectWitnesses: true });
assert(stockTake.ok, JSON.stringify(stockTake.errors));
assert.equal(stockTake.outcomes.get('take'), 'succeeded');
assert.equal(stockTake.confirmedEffects.filter(effect => effect.type === 'item_transfer').length, 1);
const stockAfter = stockTake.working.prepare();
assert.equal(stockAfter.session.entityStates[stock.id].quantity, 2);
assert.equal(countItemStock(stockAfter.world, stockAfter.session, room.id,
    stock.id).quantity, 2);
assert.equal(stockAfter.session.inventory.reduce((sum, item) => sum + Number(item.quantity || 1), 0), 1);
assert.equal(stockAfter.world.entities.filter(entity => entity.contextualOrigin
    && /handcuffs/i.test(entity.name)).length, 0);
const currentLore = lore.context(stockAfter.world, { locationId: room.id,
    session: stockAfter.session });
const contents = currentLore.places.find(place => place.id === room.id)?.contents || [];
assert(contents.includes(stock.name));
assert(!contents.some(entry => /three pairs of handcuffs/i.test(entry)));
const takeRest = executeLinkedActions(takePlan(stock.id, 2, [stock.name]),
    stockAfter.world, stockAfter.session, { requireEffectWitnesses: true });
assert(takeRest.ok, JSON.stringify(takeRest.errors));
assert.equal(countItemStock(takeRest.working.prepare().world,
    takeRest.working.prepare().session, room.id, stock.id).quantity, 0);
assert(!lore.context(takeRest.working.prepare().world, { locationId: room.id,
    session: takeRest.working.prepare().session }).places
    .find(place => place.id === room.id).contents.includes(stock.name));

if (process.env.HORDE_FIXTURE_BROWSER !== '1') {
    console.log('SKIP browser authoring section; set HORDE_FIXTURE_BROWSER=1 to run it');
    process.exit(0);
}
(async () => {
    const root = path.resolve(__dirname, '..');
    const browser = await chromium.launch(launchOptions);
    try {
        const page = await browser.newPage();
        await page.route('**/*', async route => {
            const url = new URL(route.request().url());
            if (url.hostname !== 'submission-vault.test') return route.abort();
            if (url.pathname === '/worlds/bind-turn') {
                const result = spawnSync(process.execPath,
                    [path.join(root, 'worlds/turn-binding-worker.js')], {
                        input: route.request().postData(), encoding: 'utf8' });
                return route.fulfill({ status: result.status === 0 ? 200 : 500,
                    contentType: 'application/json', body: result.stdout
                        || JSON.stringify({ error: String(result.error || result.stderr || 'binding failed') }) });
            }
            const file = path.resolve(root, decodeURIComponent(url.pathname.slice(1) || 'index.html'));
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file))
                return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ contentType: { '.html': 'text/html',
                '.js': 'text/javascript', '.css': 'text/css' }[path.extname(file)]
                || 'application/octet-stream', body: fs.readFileSync(file) });
        });
        await page.goto('https://submission-vault.test/');
        const authored = await page.evaluate(sourceWorld => {
            const world = structuredClone(sourceWorld);
            world.id = 'submission_vault_isolated_item_tab';
            state.editingWorld = world;
            state.activeWorldId = world.id;
            state.worlds = [world];
            state.worldInstances[world.id] = { activeSessionId: 'item_tab_test',
                sessions: [{ id: 'item_tab_test', entityStates: {}, inventory: [] }] };
            normalizeAuthoredWorld(world);
            document.getElementById('add-item-btn').onclick = addWorldItem;
            document.getElementById('add-item-btn').click();
            const item = world.entities.at(-1);
            const card = document.getElementById('world-record-body');
            const edit = (selector, value) => {
                const control = card.querySelector(selector);
                if (!control) throw new Error(`Missing Items editor control: ${selector}`);
                control.value = value;
                control.dispatchEvent(new Event('change', { bubbles: true }));
                control.dispatchEvent(new Event('input', { bubbles: true }));
            };
            edit('.ent-name', 'LW15 Canonical Amber Token 1208');
            edit('.ent-desc', 'An amber token engraved with the unique number 1208.');
            edit('.ent-quantity', '2');
            edit('.ent-loc', 'fixture_loc_01');
            const quantityControl = card.querySelector('.ent-quantity').value;
            const initialized = { entityStates: {} };
            seedAuthoredItemStates(world, initialized);
            const initialState = initialized.entityStates[item.id];
            world.outputLanguage = 'de';
            const clarification = buildWorldResolvedIntentFailureDraft(
                'Ich nehme die beiden Schlüssel.', world, true,
                'ambiguous_intent_item', { steps: [{ source_quote:
                    'Ich nehme die beiden Schlüssel.', item_id: 'Schlüssel' }] });
            openWorldRecordInspector('location', 'fixture_loc_01', 'overview', 'locations');
            const roomContentsVisible = document.getElementById('world-record-body')
                .querySelector('.loc-items')?.value.includes('three pairs of handcuffs');
            world.entities.push({ id: 'ctx_isolated_test', name: 'Session token',
                type: 'item', sessionOrigin: 'item_tab_test', contextualOrigin: {
                    concept: 'session token' } });
            state.worldInstances[world.id].sessions[0].entityStates.ctx_isolated_test = {
                location: '', quantity: 1 };
            openWorldRecordInspector('entity', 'ctx_isolated_test', 'placement', 'items');
            const runtimePlacement = document.getElementById('world-record-body')
                .textContent.includes('Current session placement')
                && !document.getElementById('world-record-body').querySelector('.ent-loc');
            world.entities.pop();
            delete state.worldInstances[world.id].sessions[0].entityStates.ctx_isolated_test;
            const exported = structuredClone(world);
            exported._format = 'horde-world';
            exported._version = 2;
            const imported = validateWorldData(JSON.parse(JSON.stringify(exported)));
            normalizeAuthoredWorld(imported);
            const importKeepsItem = imported.entities.some(entry => entry.id === item.id
                && entry.startLocation === 'fixture_loc_01' && entry.quantity === 2);
            if (world.locations.find(location => location.id === 'fixture_loc_01')
                .description.includes('Amber Token')) throw new Error('test item leaked into room prose');
            return { world, itemId: item.id,
                quantityControl,
                initialState,
                clarification: clarification.draft.actions[0].response[0].text,
                roomContentsVisible, runtimePlacement, importKeepsItem };
        }, original);
        assert.equal(authored.quantityControl, '2');
        assert.deepEqual(authored.initialState, { location: room.id, quantity: 2 });
        assert.match(authored.clarification, /Welches meinst du\?/);
        assert.equal(authored.roomContentsVisible, true);
        assert.equal(authored.runtimePlacement, true);
        assert.equal(authored.importKeepsItem, true);
        const item = authored.world.entities.find(entity => entity.id === authored.itemId);
        assert.equal(item.name, 'LW15 Canonical Amber Token 1208');
        assert.equal(item.startLocation, room.id);
        assert.equal(item.quantity, 2);
        assert.match(item.description, /unique number 1208/);
        const session = newSession(authored.world, 'item_tab_test');
        session.entityStates[item.id] = authored.initialState;
        const observed = authored.world.entities.filter(entity => entity.type === 'item'
            && entity.startLocation === room.id && entity.id === item.id);
        assert.equal(observed.length, 1);
        const detailPacket = lore.context(authored.world, { locationId: room.id,
            query: 'Inspect LW15 Canonical Amber Token 1208', session });
        assert(detailPacket.narrator.some(fact => fact.text === item.description));
        const result = executeLinkedActions(takePlan(item.id, 1, [item.name]),
            authored.world, session, { requireEffectWitnesses: true });
        assert(result.ok, JSON.stringify(result.errors));
        const after = JSON.parse(JSON.stringify(result.working.prepare()));
        assert.equal(after.session.entityStates[item.id].quantity, 1);
        assert.equal(countItemStock(after.world, after.session, room.id,
            item.id).quantity, 1);
        assert.equal(after.session.inventory.length, 1);
        const carriedId = after.session.inventory[0].id;
        assert.equal(carriedId, after.world.entities.find(entity =>
            entity.splitFromId === item.id)?.id || item.id);
        assert.equal(after.world.entities.filter(entity => entity.contextualOrigin
            && entity.name === item.name).length, 0);
        const exported = JSON.stringify(after);
        const imported = JSON.parse(exported);
        assert.equal(imported.world.entities.find(entity => entity.id === item.id).description,
            item.description);
        assert.equal(imported.session.entityStates[item.id].quantity, 1);
        const drop = executeLinkedActions({ actions: [{ action_id: 'drop',
            request: 'Put the token down', kind: 'physical', status: 'resolved',
            response_id: 'drop_p', action_effects: { item_transfer: [{
                actor_id: 'player', item_id: carriedId, from_id: 'player',
                to_id: room.id, quantity: 1 }] } }],
        narrative: [{ id: 'drop_p', action_id: 'drop', text: 'Put down.' }],
        events: [{ id: 'drop_e', action_id: 'drop', passage_id: 'drop_p',
            type: 'inventory', status: 'completed', actor_id: 'player',
            action: 'drop', item: carriedId }] }, imported.world, imported.session,
        { requireEffectWitnesses: true });
        assert(drop.ok, JSON.stringify(drop.errors));
        const dropped = JSON.parse(JSON.stringify(drop.working.prepare()));
        assert.equal(dropped.session.inventory.length, 0);
        assert.equal(dropped.session.entityStates[carriedId].location, room.id);
        const again = executeLinkedActions(takePlan(carriedId, 1, [carriedId]),
            dropped.world, dropped.session, { requireEffectWitnesses: true });
        assert(again.ok, JSON.stringify(again.errors));
        assert.equal(again.working.prepare().session.inventory[0].id, carriedId);
        console.log('PASS regression fixture: legacy quantity, one transfer for two receipt events, Items-tab authoring, canonical ID, JSON roundtrip');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
