/** Linked V3 browser regression: no language-specific precommit, partial failure, durable reload. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '..');
const language = process.env.HORDE_CHAIN_LANGUAGE === 'en' ? 'en' : 'de';
(async () => {
    const browser = await chromium.launch(launchOptions);
    try {
        const context = await browser.newContext();
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.hostname !== 'linked-chain.test') return route.abort();
            const file = path.resolve(root, '.' + (url.pathname === '/'
                ? '/index.html' : decodeURIComponent(url.pathname)));
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file)
                || !fs.statSync(file).isFile()) return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ contentType: { '.html': 'text/html', '.js': 'text/javascript',
                '.css': 'text/css' }[path.extname(file)] || 'application/octet-stream',
                body: fs.readFileSync(file) });
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto('https://linked-chain.test/');
        await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined' && !!companionAgencyTimer);
        const result = await page.evaluate(async language => {
            clearInterval(companionAgencyTimer);
            clearInterval(companionAlwaysOnTimer);
            state.apiKey = 'offline';
            state.globalSettings.apiProvider = 'local';
            state.globalSettings.localBaseUrl = 'http://127.0.0.1:1234/v1';
            const world = { id: 'chain_fixture', name: 'Archive', model: 'fixture/model',
                outputLanguage: language,
                contextSize: 32768, maxTokens: 2048, dmPrompt: 'Stay concise.', intro: '',
                startLocationId: 'foyer', locations: [
                    { id: 'foyer', name: 'Foyer', exits: [{ targetLocationId: 'archive',
                        doorId: 'archive_gate', requiredItem: 'Bronze key', lockState: 'locked' }] },
                    { id: 'archive', name: 'Archive', exits: [{ targetLocationId: 'foyer',
                        doorId: 'archive_gate', requiredItem: 'Bronze key', lockState: 'locked' }] },
                    { id: 'vault', name: 'Vault', exits: [] }
                ], entities: [
                    { id: 'key_1', name: 'Bronze key', type: 'item', startLocation: 'foyer' },
                    { id: 'key_2', name: 'Vault key', type: 'item', startLocation: 'foyer' },
                    { id: 'guide_1', name: 'Guide', type: 'npc', startLocation: 'foyer' }
                ], kernel: { enabled: true, memoryMode: 'ledger', sceneDrafts: true, serverBindings: false,
                    sceneDraftProtocol: 'scene_draft_v3' },
                gameRules: { dice: { resolution: 'player' } },
                hudConfig: { startTimeHours: 8, startTimeMinutes: 0, timeStep: 5 } };
            state.worlds = [world];
            state.worldInstances = { [world.id]: { sessions: [], activeSessionId: null } };
            state.activeWorldId = world.id;
            const sess = prepareCurrentWorldSession();
            sess.setupComplete = true;
            sess.entityStates.key_1 = { location: 'foyer' };
            sess.entityStates.key_2 = { location: 'foyer' };
            sess.entityStates.guide_1 = { location: 'foyer', followingPlayer: true };
            switchView('worldPlay'); renderWorldPlayState();
            for (const name of ['extractUserMovementTarget', 'worldDraggedCompanionIntent',
                'worldPlayerWithCompanionIntent', 'detectPlayerOutfitIntent',
                'applyPlayerOutfitIntent', 'applyUserDirectedMovement']) {
                window[name] = () => { throw new Error(`legacy_parser_invoked:${name}`); };
            }
            const draft = { protocol: 'scene_draft_v3', narrative: [
                { id: 'p1', action_id: 'take_key', text: 'You pick up the Bronze key.' },
                { id: 'p2', action_id: 'open_gate', text: 'The archive gate opens.' },
                { id: 'p3', action_id: 'enter_room', text: 'You and the guide enter the Archive.' }
            ], actions: [
                { action_id: 'take_key', request: 'I pick up the Bronze key',
                    kind: 'physical', status: 'resolved', response_id: 'p1',
                    action_effects: { item_transfer: [{ item_id: 'key_1',
                        from_id: 'foyer', to_id: 'player' }] } },
                { action_id: 'open_gate', request: 'open the archive gate',
                    kind: 'physical', status: 'resolved', response_id: 'p2',
                    depends_on: [{ action_id: 'take_key', outcome: 'succeeded' }],
                    action_effects: { interactable_transition: [{ target_id: 'archive_gate',
                        to_state: 'open' }] } },
                { action_id: 'enter_room', request: 'enter the Archive',
                    kind: 'travel', status: 'resolved', response_id: 'p3',
                    depends_on: [{ action_id: 'open_gate', outcome: 'succeeded' }],
                    action_effects: { actor_move: [{ actor_id: 'player',
                        to_location_id: 'archive', companion_ids: ['guide_1'] }] } }
            ], events: [
                { type: 'inventory', actor_id: 'player', status: 'completed', action: 'take',
                    item: 'Bronze key', action_id: 'take_key', passage_id: 'p1' },
                { type: 'movement', actor_id: 'player', status: 'completed',
                    from_location_id: 'foyer', to_location_id: 'archive',
                    action_id: 'enter_room', passage_id: 'p3' },
                { type: 'movement', actor_id: 'guide_1', status: 'completed',
                    from_location_id: 'foyer', to_location_id: 'archive',
                    action_id: 'enter_room', passage_id: 'p3' }
            ], effects: {}, speech: [], commitments: [] };
            const partialDraft = { protocol: 'scene_draft_v3', narrative: [
                { id: 'p1', action_id: 'wear', text: 'You put on the blue coat.' },
                { id: 'p2', action_id: 'vault', text: 'The vault is unreachable from here.' }
            ], actions: [
                { action_id: 'wear', request: 'I put on my coat', kind: 'physical',
                    status: 'resolved', response_id: 'p1', action_effects: {
                        outfit_set: [{ actor_id: 'player', outfit: 'blue coat' }] } },
                { action_id: 'vault', request: 'enter the vault', kind: 'travel',
                    status: 'blocked', response_id: 'p2', depends_on: [
                        { action_id: 'wear', outcome: 'succeeded' } ], action_effects: {
                        actor_move: [{ actor_id: 'player', to_location_id: 'vault' }] } }
            ], events: [], effects: {}, speech: [], commitments: [] };
            const checkDraft = { protocol: 'scene_draft_v3', narrative: [
                { id: 'p1', action_id: 'inspect', text: 'You begin inspecting the seal and await the check.' }
            ], actions: [{ action_id: 'inspect', kind: 'physical', status: 'pending_check',
                response_id: 'p1', action_effects: { checks: [{ label: 'Inspect seal',
                    difficulty: 10, on_success: {}, on_failure: {} }] } }],
            events: [], effects: {}, speech: [], commitments: [] };
            const intents = [
                { protocol: 'resolved_intent_v1', steps: [
                    { source_quote: 'I pick up the Bronze key', kind: 'transfer', operation: 'take', item_id: 'key_1' },
                    { source_quote: 'open the archive gate', kind: 'interaction', operation: 'open', target_id: 'archive_gate' },
                    { source_quote: 'and enter the Archive.', kind: 'travel', destination_id: 'archive' }
                ] },
                { protocol: 'resolved_intent_v1', steps: [
                    { source_quote: 'I put on the blue coat', kind: 'appearance', outfit: 'blue coat' },
                    { source_quote: 'and pick up the Vault key.', kind: 'transfer', operation: 'take', item_id: 'key_2' }
                ] },
                '{broken',
                { protocol: 'resolved_intent_v1', steps: [
                    { source_quote: 'I inspect the seal.', kind: 'observation' }
                ] }
            ];
            const realFetch = window.fetch;
            let calls = 0;
            let intentCalls = 0;
            window.fetch = async (url, options = {}) => {
                if (!String(url).includes('/chat/completions')) return realFetch(url, options);
                calls++;
                const body = JSON.parse(options.body || '{}');
                const intentRequest = body.response_format?.json_schema?.name === 'resolved_intent_v1'
                    || body.messages?.[0]?.content?.startsWith('Return one JSON object matching this schema:');
                if (intentRequest) {
                    intentCalls++;
                    const next = intents.shift();
                    if (next === undefined) throw new Error('unexpected_intent_request');
                    return new Response(JSON.stringify({ choices: [{ message: {
                        content: typeof next === 'string' ? next : JSON.stringify(next) } }] }),
                        { status: 200, headers: { 'Content-Type': 'application/json' } });
                }
                return new Response(JSON.stringify({ choices: [{ message: {
                    content: 'The scene settles after the confirmed action.' } }] }),
                    { status: 200, headers: { 'Content-Type': 'application/json' } });
            };
            document.getElementById('world-user-input').value =
                'I pick up the Bronze key, open the archive gate and enter the Archive.';
            await executeWorldTurn();
            const active = () => getCurrentWorldSession();
            const firstAudit = structuredClone(active().lastTurnAudit);
            const firstFailure = structuredClone(active().worldCallDiagnostics?.at(-1) || null);
            const firstState = { location: active().playerLocation, guide: active().entityStates.guide_1?.location,
                inventory: structuredClone(active().inventory), gate: active().unlockedExits?.archive_gate };
            document.getElementById('world-user-input').value =
                'I put on the blue coat and pick up the Vault key.';
            await executeWorldTurn();
            const secondAudit = structuredClone(active().lastTurnAudit);
            const secondDiagnostic = structuredClone(active().worldCallDiagnostics?.at(-1) || null);
            const secondState = { location: active().playerLocation, outfit: active().outfit };
            const versionBeforeInvalid = active().worldStateVersion;
            const historyBeforeInvalid = active().history.length;
            document.getElementById('world-user-input').value = 'I inspect the seal.';
            await executeWorldTurn();
            const invalid = { diagnostic: structuredClone(active().worldCallDiagnostics?.at(-1) || null),
                version: active().worldStateVersion, history: active().history.length,
                location: active().playerLocation,
                text: active().history.at(-1)?.text || '',
                receipt: structuredClone(active().worldTurnReceipts.at(-1)?.receipt || null),
                intentReason: active().history.at(-1)?.callAudit
                    ?.resolvedIntentValidation?.reason || '' };
            document.getElementById('world-user-input').value = 'I inspect the seal.';
            await executeWorldTurn();
            const recovered = structuredClone(active().lastTurnAudit);
            window.fetch = realFetch;
            const saved = (await HordeDB.get(`worldInstance:${world.id}`))?.sessions
                ?.find(item => item.id === active().id);
            return { calls, intentCalls, firstState, secondState, versionBeforeInvalid, historyBeforeInvalid,
                invalid, recovered, location: active().playerLocation, guide: active().entityStates.guide_1?.location,
                inventory: active().inventory, gate: active().unlockedExits?.archive_gate,
                savedLocation: saved?.playerLocation, savedGuide: saved?.entityStates?.guide_1?.location,
                savedInventory: saved?.inventory, savedGate: saved?.unlockedExits?.archive_gate,
                firstAudit, firstFailure, secondAudit, secondDiagnostic, audit: active().lastTurnAudit,
                outfit: active().outfit, savedOutfit: saved?.outfit,
                savedVersion: saved?.worldStateVersion,
                history: active().history.map(item => item.text) };
        }, language);
        assert.deepEqual(errors, [], JSON.stringify(errors));
        assert.equal(result.firstFailure, null, JSON.stringify(result.firstFailure));
        assert.equal(result.intentCalls, 4, JSON.stringify(result));
        assert.equal(result.location, 'archive', JSON.stringify(result));
        assert.equal(result.guide, 'archive', JSON.stringify(result));
        assert.equal(result.firstState.location, 'archive', JSON.stringify(result));
        assert.equal(result.firstState.guide, 'archive', JSON.stringify(result));
        assert.equal(result.firstState.gate, true, JSON.stringify(result));
        assert(result.firstState.inventory.some(item => item.id === 'key_1'), JSON.stringify(result));
        assert.equal(result.savedLocation, 'archive', JSON.stringify(result));
        assert.equal(result.savedGuide, 'archive', JSON.stringify(result));
        assert.equal(result.gate, true, JSON.stringify(result));
        assert.equal(result.savedGate, true, JSON.stringify(result));
        assert(result.inventory.some(item => /bronze key/i.test(item?.name || String(item))), JSON.stringify(result));
        assert(result.savedInventory.some(item => /bronze key/i.test(item?.name || String(item))), JSON.stringify(result));
        assert.deepEqual(result.firstAudit?.actions?.map(item => item.outcome),
            ['succeeded', 'succeeded', 'succeeded'], JSON.stringify(result));
        assert.deepEqual(result.secondAudit?.actions?.map(item => item.outcome),
            ['succeeded', 'blocked'], JSON.stringify(result));
        assert.equal(result.secondState.location, 'archive', JSON.stringify(result));
        assert.equal(result.secondState.outfit, 'blue coat', JSON.stringify(result));
        assert.equal(result.invalid.diagnostic, null, JSON.stringify(result.invalid));
        assert.equal(result.invalid.intentReason, 'WORLD_INTENT_INVALID_JSON',
            JSON.stringify(result.invalid));
        assert(result.invalid.text.includes(language === 'de'
            ? 'in der Welt verändert sich nichts' : 'nothing in the world changes'),
            JSON.stringify(result.invalid));
        assert.equal(result.invalid.receipt?.action_resolution?.status,
            'needs_clarification', JSON.stringify(result.invalid));
        assert.equal(result.invalid.receipt?.confirmed_effects?.length, 0,
            JSON.stringify(result.invalid));
        assert.equal(result.invalid.version, result.versionBeforeInvalid + 1, JSON.stringify(result));
        assert.equal(result.invalid.history, result.historyBeforeInvalid + 2, JSON.stringify(result));
        assert.equal(result.invalid.location, 'archive', JSON.stringify(result));
        assert(result.recovered?.turnResolution?.status, JSON.stringify(result));
        assert.equal(result.outfit, 'blue coat', JSON.stringify(result));
        assert.equal(result.savedOutfit, 'blue coat', JSON.stringify(result));
        assert.equal(result.savedVersion, result.recovered.world_state_version, JSON.stringify(result));
        console.log(`PASS linked chain (${language}), partial failure, invalid JSON safe turn, retry and durable save`);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
