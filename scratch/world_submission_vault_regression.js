'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();
const lore = require('../assets/worlds/world-lore');
const { executeLinkedActions, parseAuthoredSceneItem, previewAuthoredSceneItems,
    countItemStock } =
    require('../worlds/linked-world-actions');

const source = process.env.HORDE_SUBMISSION_WORLD_EXPORT ||
    path.join(process.env.USERPROFILE || '', 'Downloads', 'The_Submission_Vault (2).horde_world');
if (!fs.existsSync(source)) {
    console.log('SKIP Submission Vault export not available; set HORDE_SUBMISSION_WORLD_EXPORT');
    process.exit(0);
}
const original = JSON.parse(fs.readFileSync(source, 'utf8'));
const liveModel = String(process.env.HORDE_SUBMISSION_LIVE_MODEL || '').trim();
const modelBase = process.env.HORDE_SUBMISSION_OLLAMA_BASE || 'http://127.0.0.1:11434';
const room = original.locations.find(location => location.id === 'loc_antechamber');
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

(async () => {
    const root = path.resolve(__dirname, '..');
    const browser = await chromium.launch(launchOptions);
    try {
        const page = await browser.newPage();
        const timelineFiles = ['ac9df26e316d303cf8dd09097e44549d1fe98f5d045e11e041aa916a0326dd69.liv_world',
            '9542814c405dc546c47efeec9a25a4c9e8b1e1dc1598906f9a77fe2ecb254623.liv_world'];
        const timelines = timelineFiles.map(file => path.join(root, 'worlds', file))
            .filter(file => fs.existsSync(file)).map(file => JSON.parse(fs.readFileSync(file, 'utf8')));
        const hydratedTimelines = timelines.map(copy => {
            const media = new Map((copy.media || []).map(entry => {
                const bytes = fs.readFileSync(path.join(root, 'worlds', entry.path));
                assert.equal(bytes.length, entry.bytes);
                assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), entry.sha256);
                return [entry.path, `data:${entry.mime};base64,${bytes.toString('base64')}`];
            }));
            const hydrate = value => Array.isArray(value) ? value.map(hydrate)
                : value && typeof value === 'object' && '$livMedia' in value
                    ? media.get(value.$livMedia)
                    : value && typeof value === 'object'
                        ? Object.fromEntries(Object.entries(value).map(([key, child]) => [key, hydrate(child)]))
                        : value;
            return { world: hydrate(copy.world), timeline: hydrate(copy.timeline) };
        });
        await page.route('**/*', async route => {
            const url = new URL(route.request().url());
            if (liveModel && url.pathname.includes('/chat/completions')) {
                try {
                    const response = await fetch(`${modelBase}/v1/chat/completions`, {
                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                        body: route.request().postData(), signal: AbortSignal.timeout(180000) });
                    return route.fulfill({ status: response.status, contentType: 'application/json',
                        body: await response.text() });
                } catch (error) {
                    return route.fulfill({ status: 504, contentType: 'application/json',
                        body: JSON.stringify({ error: String(error.message || error) }) });
                }
            }
            if (url.hostname !== 'submission-vault.test') return route.abort();
            if (url.pathname === '/worlds/bind-turn') {
                const result = spawnSync(process.execPath,
                    [path.join(root, 'worlds/turn-binding-worker.js')], {
                        input: route.request().postData(), encoding: 'utf8' });
                return route.fulfill({ status: result.status === 0 ? 200 : 500,
                    contentType: 'application/json', body: result.stdout
                        || JSON.stringify({ error: String(result.error || result.stderr || 'binding failed') }) });
            }
            if (url.pathname === '/living-worlds/list') return route.fulfill({ contentType: 'application/json',
                body: JSON.stringify({ timelines: timelines.map(copy => ({ worldId: copy.worldId,
                    timelineId: copy.timelineId, worldName: copy.world.name,
                    timelineName: copy.timeline.name })) }) });
            if (url.pathname === '/living-worlds/load') {
                const index = timelines.findIndex(item => item.worldId === url.searchParams.get('worldId')
                    && item.timelineId === url.searchParams.get('timelineId'));
                const copy = hydratedTimelines[index];
                return route.fulfill({ status: copy ? 200 : 404, contentType: 'application/json',
                    body: JSON.stringify(copy || { error: 'Missing isolated timeline' }) });
            }
            if (url.pathname === '/living-worlds/save') return route.fulfill({ contentType: 'application/json',
                body: JSON.stringify({ ok: true }) });
            const file = path.resolve(root, decodeURIComponent(url.pathname.slice(1) || 'index.html'));
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file))
                return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ contentType: { '.html': 'text/html',
                '.js': 'text/javascript', '.css': 'text/css' }[path.extname(file)]
                || 'application/octet-stream', body: fs.readFileSync(file) });
        });
        await page.goto('https://submission-vault.test/');
        if (timelines.length === 2) {
            const passage = await page.evaluate(copies => copies.map(copy => {
                const world = structuredClone(copy.world), session = structuredClone(copy.timeline);
                ensureWorldDoorIds(world, session);
                session.playerLocation = 'loc_antechamber';
                const ascent = world.locations.find(location => location.id === 'loc_staircase');
                const exit = world.locations.find(location => location.id === 'loc_antechamber')
                    .exits.find(entry => entry.targetLocationId === ascent.id);
                const before = worldExitRequirement(session, exit, 'loc_antechamber', '', world);
                const blocked = worldLocationTravelBlock(session, ascent.id);
                const result = movePlayerAlongWorldPath(world, session, ascent);
                return { hasKey: session.inventory.some(item => item.name === 'Cell key'),
                    allowed: before.ok, sealedBlock: !!blocked, moved: result.moved,
                    location: session.playerLocation,
                    doorState: session.unlockedExits?.[exit.doorId], doorId: exit.doorId,
                    reverseDoorId: ascent.exits.find(entry => entry.targetLocationId === 'loc_antechamber')?.doorId };
            }), timelines);
            const keyed = passage.find(item => item.hasKey), unkeyed = passage.find(item => !item.hasKey);
            assert(keyed && unkeyed);
            assert.equal(keyed.allowed, true);
            assert.equal(keyed.sealedBlock, false);
            assert.equal(keyed.moved, true);
            assert.equal(keyed.location, 'loc_staircase');
            assert.equal(keyed.doorState, 'locked');
            assert.equal(keyed.doorId, keyed.reverseDoorId);
            assert.equal(unkeyed.allowed, false);
            assert.equal(unkeyed.moved, false);
            assert.equal(unkeyed.doorState, undefined);
            console.log('PASS Submission Vault timeline copies: keyed sealed passage re-locks; missing key blocks');
        }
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
            edit('.ent-loc', 'loc_antechamber');
            const quantityControl = card.querySelector('.ent-quantity').value;
            const initialized = { entityStates: {} };
            seedAuthoredItemStates(world, initialized);
            const initialState = initialized.entityStates[item.id];
            world.outputLanguage = 'de';
            const clarification = buildWorldResolvedIntentFailureDraft(
                'Ich nehme die beiden Schlüssel.', world, true,
                'ambiguous_intent_item', { steps: [{ source_quote:
                    'Ich nehme die beiden Schlüssel.', item_id: 'Schlüssel' }] });
            openWorldRecordInspector('location', 'loc_antechamber', 'overview', 'locations');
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
                && entry.startLocation === 'loc_antechamber' && entry.quantity === 2);
            if (world.locations.find(location => location.id === 'loc_antechamber')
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
        console.log('PASS Submission Vault: legacy quantity, one transfer for two receipt events, Items-tab authoring, canonical ID, JSON roundtrip');
        if (timelines.length === 2) {
            await page.reload();
            let selected = 0;
            page.on('dialog', dialog => dialog.accept(dialog.type() === 'prompt'
                ? String(++selected) : undefined));
            for (const copy of timelines) {
                await page.evaluate(() => loadLivingWorldFile());
                await page.waitForFunction(timelineId => Object.values(state.worldInstances || {})
                    .some(instance => instance.sessions?.some(session => session.id === timelineId)),
                copy.timelineId, { timeout: 30000 });
            }
            const imported = await page.evaluate(() => Object.entries(state.worldInstances || {})
                .flatMap(([worldId, instance]) => (instance.sessions || [])
                    .filter(session => ['wsess_1796762683014', 'wsess_1796756769394'].includes(session.id))
                    .map(session => ({ worldId, timelineId: session.id,
                        history: session.history.length, inventory: session.inventory,
                        doorStates: session.unlockedExits }))));
            assert.equal(imported.length, 2);
            assert.equal(new Set(imported.map(item => item.worldId)).size, 2,
                'each imported timeline must have an independent browser World');
            for (const copy of timelines) {
                const found = imported.find(item => item.timelineId === copy.timelineId);
                assert(found);
                assert.equal(found.history, copy.timeline.history.length);
                assert.deepEqual(found.inventory, copy.timeline.inventory);
            }
            await page.reload();
            await page.waitForFunction(ids => ids.every(id => Object.values(state.worldInstances || {})
                .some(instance => instance.sessions?.some(session => session.id === id))),
            timelines.map(copy => copy.timelineId), { timeout: 30000 });
            console.log('PASS Submission Vault: browser Load .liv_world, isolated copies and reload');
            if (liveModel) {
                const live = await page.evaluate(async ({ ids, model }) => {
                    clearInterval(companionAgencyTimer);
                    clearInterval(companionAlwaysOnTimer);
                    state.apiKey = 'offline';
                    state.globalSettings.apiProvider = 'local';
                    state.globalSettings.localBaseUrl = 'http://127.0.0.1:1234/v1';
                    const turns = [];
                    for (const [timelineId, inputs] of ids) {
                        const [worldId, instance] = Object.entries(state.worldInstances)
                            .find(([, candidate]) => candidate.sessions?.some(session => session.id === timelineId));
                        const world = state.worlds.find(item => item.id === worldId);
                        world.model = model;
                        world.kernel.serverBindings = true;
                        state.activeWorldId = worldId;
                        instance.activeSessionId = timelineId;
                        switchView('worldPlay');
                        renderWorldPlayState();
                        for (const input of inputs) {
                            const before = getCurrentWorldSession();
                            const previous = { location: before.playerLocation,
                                receipts: before.worldTurnReceipts?.length || 0 };
                            document.getElementById('world-user-input').value = input;
                            await executeWorldTurn();
                            const after = getCurrentWorldSession();
                            turns.push({ timelineId, input, previous,
                                location: after.playerLocation,
                                receipts: after.worldTurnReceipts?.length || 0,
                                lastReceipt: after.worldTurnReceipts?.at(-1)?.receipt,
                                reply: after.history.at(-1)?.text,
                                inventory: after.inventory,
                                unlockedExits: after.unlockedExits });
                        }
                    }
                    return turns;
                }, { ids: [
                    ['wsess_1796762683014', ['I enter the Cell Corridor.', 'I enter the Round Room.']],
                    ['wsess_1796756769394', ['I enter the Cell Corridor.']]
                ], model: liveModel });
                for (const turn of live) console.log('SUBMISSION_LIVE', JSON.stringify({
                    timelineId: turn.timelineId, input: turn.input, previous: turn.previous,
                    location: turn.location, receipts: turn.receipts,
                    effects: turn.lastReceipt?.confirmed_effects?.map(effect => effect.type),
                    reply: turn.reply }));
                assert.equal(live.length, 3);
                assert.equal(live[1].location, 'loc_round_room');
                assert(live[1].inventory.some(item => item.name === 'Cell key'));
                assert.equal(live[2].location, 'loc_round_room');
                await page.reload();
                const persisted = await page.evaluate(ids => ids.map(id => {
                    const instance = Object.values(state.worldInstances)
                        .find(item => item.sessions?.some(session => session.id === id));
                    const session = instance.sessions.find(item => item.id === id);
                    return { id, location: session.playerLocation,
                        receipts: session.worldTurnReceipts?.length || 0 };
                }), timelines.map(copy => copy.timelineId));
                assert.equal(persisted[0].location, 'loc_round_room');
                assert.equal(persisted[1].location, 'loc_round_room');
                console.log('PASS Submission Vault: imported Gemma follow-up turns and reload');
            }
        }
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
