'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '..');
const outputRoot = path.resolve(process.env.HORDE_AUDIT_OUTPUT_DIR || __dirname);
const bound = process.env.HORDE_RESOLVED_BOUND === '1';
const liveModel = String(process.env.HORDE_RESOLVED_LIVE_MODEL || '').trim();
const skipLifecycle = process.env.HORDE_RESOLVED_SKIP_LIFECYCLE === '1';
const outputLanguage = String(process.env.HORDE_RESOLVED_LANGUAGE || 'de').trim();
const dialogueOnly = process.env.HORDE_RESOLVED_DIALOGUE_ONLY === '1';
const lw09Scene = ['cell', 'house'].includes(process.env.HORDE_LW09_SCENE)
    ? process.env.HORDE_LW09_SCENE : '';
const keyOnly = process.env.HORDE_RESOLVED_KEY_ONLY === '1';
const jointOnly = process.env.HORDE_RESOLVED_JOINT_ONLY === '1';
const forcedOnly = process.env.HORDE_RESOLVED_FORCED_ONLY === '1';
const forcedNoEffect = process.env.HORDE_RESOLVED_FORCED_NO_EFFECT === '1';
const forcedOther = process.env.HORDE_RESOLVED_FORCED_OTHER === '1';
const forcedSuccessInput = String(process.env.HORDE_RESOLVED_FORCED_SUCCESS_INPUT || '').trim();
const multiNpcOnly = process.env.HORDE_RESOLVED_MULTI_NPC_ONLY === '1';
const jointVariant = ['de', 'no_key', 'refusal'].includes(process.env.HORDE_RESOLVED_JOINT_VARIANT)
    ? process.env.HORDE_RESOLVED_JOINT_VARIANT : '';
const doorToggleOnly = process.env.HORDE_DOOR_ACCESS_TOGGLE === '1';
const doorMatrixOnly = process.env.HORDE_DOOR_ACCESS_MATRIX === '1';
const accessRuleOnly = process.env.HORDE_ACCESS_RULE_ONLY === '1';
const generalized = process.env.HORDE_GENERALIZED_INTENT === '1';
const contextualChain = process.env.HORDE_CONTEXTUAL_CHAIN === '1';
const semanticRepair = process.env.HORDE_SEMANTIC_REPAIR === '1';
const semanticCupOnly = process.env.HORDE_SEMANTIC_CUP_ONLY === '1';
const semanticDirect = process.env.HORDE_SEMANTIC_DIRECT === '1';
const legacyResolveFirst = process.env.HORDE_LEGACY_RESOLVE_FIRST === '1';
const lw029 = process.env.HORDE_LW029 === '1';
const lw029World = lw029 ? JSON.parse(fs.readFileSync(
    process.env.HORDE_LW029_WORLD_PATH || path.join(__dirname, 'lw029_apfelbaum.horde_world'),
    'utf8')) : null;
const lw029Registered = process.env.HORDE_LW029_REGISTERED === '1';
const lw029Assert = process.env.HORDE_LW029_ASSERT === '1';
const lw029Input = process.env.HORDE_LW029_INPUT
    || 'Ich nehme eine der Tassen vom Holztisch und stelle sie auf die Anrichte neben die Gießkanne.';
const localModelBase = process.env.HORDE_LW029_OLLAMA_BASE || 'http://127.0.0.1:11434';
const bugfix001007 = process.env.HORDE_BUGFIX_001_007 === '1';
const bugfix008 = process.env.HORDE_BUGFIX_008 === '1';
const bugfix008Context = process.env.HORDE_BUGFIX_008_CONTEXT === '1';
const bugfix009 = process.env.HORDE_BUGFIX_009 === '1';
const bugfixWorld = bugfix001007 ? JSON.parse(fs.readFileSync(
    process.env.HORDE_BUGFIX_WORLD_PATH, 'utf8')).world : null;

const intents = {
    keyGateSpeech: { protocol: 'resolved_intent_v1', steps: [
        { source_quote: 'Take the brass key', kind: 'transfer', operation: 'take', item_id: 'brass_key' },
        { source_quote: 'pass through the iron gate', kind: 'travel', destination_id: 'archive' },
        { source_quote: 'then tell Mara "I made it."', kind: 'speech', target_ids: ['mara'], utterance: 'I made it.' }
    ] },
    blockedThenSpeech: { protocol: 'resolved_intent_v1', steps: [
        { source_quote: 'Try to enter the sealed east gallery', kind: 'travel', destination_id: 'east_gallery' },
        { source_quote: 'then ask Mara about the map', kind: 'question', target_ids: ['mara'], utterance: 'ask Mara about the map' }
    ] },
    alreadyThereThenSpeech: { protocol: 'resolved_intent_v1', steps: [
        { source_quote: 'I am already in the garden', kind: 'travel', destination_id: 'garden' },
        { source_quote: 'then wave to Mara', kind: 'gesture' }
    ] },
    invalidFallback: { protocol: 'resolved_intent_v1', steps: [
        { source_quote: 'Break the moon', kind: 'travel', destination_id: 'missing_place' }
    ] },
    freeRoute: { protocol: 'resolved_intent_v1', steps: [
        { source_quote: 'Go through the hall', kind: 'travel', destination_id: 'hall' },
        { source_quote: 'to the garden', kind: 'travel', destination_id: 'garden' }
    ] },
    paidRoute: { protocol: 'resolved_intent_v1', steps: [
        { source_quote: 'Take the ferry to the market', kind: 'travel', destination_id: 'market' }
    ] },
    gesture: { protocol: 'resolved_intent_v1', steps: [
        { source_quote: 'Wave once', kind: 'gesture' }
    ] },
    appearanceActivity: { protocol: 'resolved_intent_v1', steps: [
        { source_quote: 'I put on the red cloak', kind: 'appearance', outfit: 'red cloak' },
        { source_quote: 'then sit by the fire', kind: 'activity', activity: 'sit by the fire' }
    ] },
    fixedObjectUse: { protocol: 'resolved_intent_v1', steps: [
        { source_quote: 'I use the lamp.', kind: 'interaction', operation: 'use',
            target_id: 'wall_lamp' }
    ] },
    wrongKeyTravel: { protocol: 'resolved_intent_v1', steps: [
        { source_quote: 'I enter the archive.', kind: 'travel', destination_id: 'archive' }
    ] },
    shortContinuation: { protocol: 'resolved_intent_v1', steps: [
        { source_quote: 'Setz dich.', kind: 'activity', activity: 'sitting' }
    ] },
    remoteQuestion: { protocol: 'resolved_intent_v1', steps: [
        { source_quote: 'Mara, are you here?', kind: 'question', target_ids: ['mara'],
            utterance: 'are you here?', social_purpose: 'conversation' }
    ] },
    conditionalBlock: { protocol: 'resolved_intent_v1', steps: [
        { source_quote: 'Try to enter the sealed east gallery', kind: 'travel',
            destination_id: 'east_gallery' },
        { source_quote: 'if that succeeds', kind: 'context' },
        { source_quote: 'take the brass key', kind: 'transfer', operation: 'take',
            item_id: 'brass_key', depends_on: [{ step_index: 0, outcome: 'succeeded' }] }
    ] }
};

const snippets = [
    ['index.html', 'text/html'], ['app.js', 'text/javascript'],
    ['worlds/resolved-intent.js', 'text/javascript'],
    ['worlds/scene-draft.js', 'text/javascript'],
    ['worlds/turn-context.js', 'text/javascript'],
    ['worlds/turn-binding.js', 'text/javascript'],
    ['worlds/working-state.js', 'text/javascript'],
    ['worlds/linked-world-actions.js', 'text/javascript'],
    ['worlds/effect-registry.js', 'text/javascript'],
    ['worlds/model-client.js', 'text/javascript'],
    ['worlds/world-kernel.js', 'text/javascript']
];

(async () => {
    if (liveModel) {
        if (localModelBase.endsWith(':11434')) await require('../worlds/model-client').prepareLocalModel({
            url: `${localModelBase}/v1/chat/completions`, model: liveModel,
            signal: AbortSignal.timeout(Number(process.env.HORDE_LOCAL_MODEL_BOOT_TIMEOUT_MS) || 180000),
            onLoading: () => console.log(`Loading ${liveModel}`)
        });
        else {
            console.log(`Loading ${liveModel} on isolated Ollama`);
            const response = await fetch(`${localModelBase}/api/chat`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ model: liveModel, messages: [], stream: false }),
                signal: AbortSignal.timeout(300000)
            });
            if (!response.ok) throw new Error(`Ollama load failed: ${response.status}`);
        }
    }
    const browser = await chromium.launch(launchOptions);
    try {
        const context = await browser.newContext();
        await context.route('**/*', async route => {
            const url = new URL(route.request().url());
            if ((url.hostname === 'resolved-intent.test' && url.pathname === '/ollama-proxy')
                || (liveModel && url.pathname.includes('/chat/completions'))) {
                try {
                    const response = await fetch(`${localModelBase}/v1/chat/completions`, {
                        method: 'POST', headers: { 'content-type': 'application/json' },
                        signal: AbortSignal.timeout(60000), body: route.request().postData()
                    });
                    return route.fulfill({ status: response.status,
                        contentType: 'application/json', body: await response.text() });
                } catch (error) {
                    return route.fulfill({ status: 504, contentType: 'application/json',
                        body: JSON.stringify({ error: String(error?.message || error) }) });
                }
            }
            if (bound && url.pathname === '/worlds/bind-turn') {
                const headers = { 'access-control-allow-origin': '*',
                    'access-control-allow-methods': 'POST, OPTIONS',
                    'access-control-allow-headers': 'content-type' };
                if (route.request().method() === 'OPTIONS')
                    return route.fulfill({ status: 204, headers });
                const result = spawnSync(process.execPath,
                    [path.join(root, 'worlds/turn-binding-worker.js')],
                    { input: route.request().postData(), encoding: 'utf8' });
                return route.fulfill({ status: 200, contentType: 'application/json', headers,
                    body: result.stdout || JSON.stringify({ error: String(result.error || 'worker_failed') }) });
            }
            if (url.hostname !== 'resolved-intent.test') return route.abort();
            const rel = decodeURIComponent(url.pathname.slice(1) || 'index.html');
            const file = path.resolve(root, rel);
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file)
                || !fs.statSync(file).isFile())
                return route.fulfill({ status: 404, body: '' });
            const contentType = snippets.find(([name]) => name === rel)?.[1]
                || ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
                    [path.extname(file)] || 'application/octet-stream');
            return route.fulfill({ contentType, body: fs.readFileSync(file) });
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        page.on('console', message => {
            if (message.type() === 'log' && /^__resolved_turn_(?:start|done)__/.test(message.text()))
                console.log(message.text());
        });
        await page.goto('https://resolved-intent.test/');
        await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined'
            && !!companionAgencyTimer);
        const result = await page.evaluate(async ({ bound, intents, liveModel, skipLifecycle, outputLanguage, dialogueOnly, lw09Scene, keyOnly, jointOnly, forcedOnly, forcedNoEffect, forcedOther, forcedSuccessInput, multiNpcOnly, jointVariant, doorToggleOnly, doorMatrixOnly, accessRuleOnly, generalized, contextualChain, semanticRepair, semanticCupOnly, semanticDirect, legacyResolveFirst, lw029, lw029World, lw029Registered, lw029Input, bugfix001007, bugfixWorld, bugfix008, bugfix008Context, bugfix009 }) => {
            clearInterval(companionAgencyTimer);
            clearInterval(companionAlwaysOnTimer);
            localStorage.setItem('horde_world_debug_enabled_v1', 'true');
            state.apiKey = 'offline';
            state.globalSettings.apiProvider = 'local';
            state.globalSettings.localBaseUrl = 'http://127.0.0.1:1234/v1';
            let world = { id: 'resolved_intent_fixture', name: 'Resolved Intent Fixture',
                outputLanguage, model: 'fixture/model', contextSize: 32768,
                maxTokens: 2048, dmPrompt: '', intro: '', startLocationId: 'foyer',
                locations: [
                    { id: 'foyer', name: 'Foyer', description: 'Ein heller Vorraum.',
                        exits: [{ targetLocationId: 'archive', doorId: 'iron_gate',
                            requiredItem: 'brass_key', lockState: 'locked' }] },
                    { id: 'archive', name: 'Archiv', description: 'Staubige Regale.', exits: [] },
                    { id: 'hall', name: 'Flur', description: 'Ein langer Flur.', exits: [] },
                    { id: 'garden', name: 'Garten', description: 'Ein stiller Garten.', exits: [] },
                    { id: 'east_gallery', name: 'Ostgalerie', description: 'Eine versiegelte Galerie.', exits: [] },
                    { id: 'dock', name: 'Kai', description: 'Ein windiger Kai.',
                        exits: [{ targetLocationId: 'market', label: 'ferry', mode: 'boat',
                            fare: { resourceId: 'coins', amount: 3 },
                            mode: 'boat', travelTime: 8 }] },
                    { id: 'market', name: 'Markt', description: 'Ein belebter Markt.', exits: [] }
                ],
                entities: [
                    { id: 'brass_key', name: 'Brass key', type: 'item', startLocation: 'foyer' },
                    { id: 'wrong_key', name: 'Wooden key', type: 'item', startLocation: 'foyer' },
                    { id: 'wall_lamp', name: 'Wall lamp', type: 'item', locationId: 'foyer',
                        interactable: { initialState: 'off', transitions: [
                            { from: 'off', to: 'on' }, { from: 'on', to: 'off' }
                        ] } },
                    { id: 'mara', name: 'Mara', type: 'npc', startLocation: 'foyer',
                        persona: outputLanguage === 'de'
                            ? 'A patient archivist who answers plainly and keeps careful track of visitors.'
                            : 'Eine geduldige Archivarin, die direkt antwortet und Besucher aufmerksam beobachtet.' }
                ],
                kernel: { enabled: true, memoryMode: 'ledger', sceneDrafts: true,
                    serverBindings: bound, sceneDraftProtocol: 'scene_draft_v3',
                    ...(legacyResolveFirst ? { resolveFirst: false } : {}) },
                hudConfig: { startTimeHours: 8, startTimeMinutes: 0, timeStep: 5 } };
            if (lw029) {
                world = safeJsonClone(lw029World);
                world.model = liveModel;
                world.outputLanguage = outputLanguage;
                world.kernel = { ...(world.kernel || {}), enabled: true,
                    sceneDrafts: true, serverBindings: bound,
                    sceneDraftProtocol: 'scene_draft_v3' };
                if (lw029Registered) world.entities.push(
                    { id: 'cups', name: 'Tassen', aliases: ['Tasse'], type: 'item',
                        locationId: 'loc_kueche', quantity: 3 },
                    { id: 'table', name: 'Holztisch', type: 'object', locationId: 'loc_kueche' },
                    { id: 'sideboard', name: 'Anrichte', type: 'object', locationId: 'loc_kueche' },
                    { id: 'watering_can', name: 'Gießkanne', type: 'item',
                        locationId: 'loc_kueche' });
            }
            if (bugfix001007) {
                world = safeJsonClone(bugfixWorld);
                world.id = 'resolved_intent_fixture';
                world.model = liveModel;
                world.outputLanguage = 'de';
                world.worldAgent = { enabled: false };
                world.kernel = { ...(world.kernel || {}), enabled: true,
                    sceneDrafts: true, serverBindings: true,
                    sceneDraftProtocol: 'scene_draft_v3', resolveFirst: true };
                const room = world.locations.find(place => place.id === 'loc_antechamber');
                room.items = [];
                world.entities = world.entities.filter(entity =>
                    entity.id !== 'scene_loc_antechamber_wooden_table_with_handcuffs');
                world.entities.find(entity => entity.id === 'ent_1791692661141').aliases = ['Schlüssel'];
                world.entities.push({ id: 'obj_antechamber_table', name: 'Holztisch',
                    aliases: ['Tisch'], type: 'interactable', startLocation: room.id },
                { id: 'item_antechamber_handcuffs', name: 'Handschellen',
                    aliases: ['Handfesseln'], type: 'item', startLocation: room.id,
                    properties: { anchorId: 'obj_antechamber_table', spatialRelation: 'on' } });
            }
            if (bugfix008 || bugfix008Context) {
                world.entities.find(entity => entity.id === 'mara').name = 'NPC';
                world.entities.find(entity => entity.id === 'mara').aliases = ['Gegenüber', 'Händler', 'Handwerker'];
                world.entities.find(entity => entity.id === 'mara').description =
                    'Die Frau trägt eine blaue Jacke und hat eine ruhige Miene.';
                world.entities.push({ id: 'table', name: 'Tisch', type: 'object',
                    startLocation: 'foyer', description: 'Ein schwerer Holztisch.' },
                { id: 'window', name: 'Fenster', type: 'object',
                    startLocation: 'foyer', description: 'Ein Fenster zum Hof.' },
                { id: 'wagon', name: 'Wagen', type: 'object',
                    startLocation: 'foyer', description: 'Ein Wagen mit einem beschädigten Rad.' },
                { id: 'door', name: 'geschlossene Tür', type: 'object', startLocation: 'foyer' });
                world.locations[0].description = 'Ein heller Raum mit einem Tisch, einem Fenster und einer geschlossenen Tür.';
                world.locations[0].exits = [{ targetLocationId: 'archive', doorId: 'door', lockState: 'closed' }];
                world.kernel = { ...world.kernel, enabled: true, sceneDrafts: true,
                    serverBindings: true, sceneDraftProtocol: 'scene_draft_v3', resolveFirst: true };
            }
            if (bugfix009) {
                world.startLocationId = 'loc_antechamber';
                world.locations = [{ id: 'loc_antechamber', name: 'The Antechamber',
                    description: 'Linda is beside a wooden table with handcuffs in this room.', exits: [] }];
                world.entities = [{ id: 'ent_linda', name: 'Linda', type: 'npc',
                    startLocation: 'loc_antechamber',
                    persona: 'An independent person who can decide how to respond to attempts at contact.' },
                { id: 'scene_table', name: 'Wooden table with handcuffs',
                    type: 'item', startLocation: 'loc_antechamber',
                    description: 'A wooden table with handcuffs on it.' }];
                world.worldAgent = { enabled: false };
                world.kernel = { ...world.kernel, enabled: true, sceneDrafts: true,
                    serverBindings: true, sceneDraftProtocol: 'scene_draft_v3', resolveFirst: true };
            }
            if (liveModel) world.model = liveModel;
            if (lw09Scene) {
                world.locations.push({ id: 'cell', name: 'Prison Cell',
                    description: 'A locked prison cell. Smoke from a real fire in the corridor enters beneath the door.',
                    conditions: ['Smoke from a corridor fire'], exits: [] },
                { id: 'house', name: 'Living Room',
                    description: 'A quiet, occupied family living room with a window and a table.',
                    exits: [] });
                world.startLocationId = lw09Scene;
                world.entities.find(entity => entity.id === 'mara').persona = lw09Scene === 'cell'
                    ? 'A guard in the cell who can see and smell the smoke from a corridor fire.'
                    : 'A resident who is present in the living room.';
            }
            state.worlds = [world];
            state.worldInstances = { [world.id]: { sessions: [], activeSessionId: null } };
            state.activeWorldId = world.id;
            let session = prepareCurrentWorldSession();
            session.setupComplete = true;
            session.playerLocation = bugfix001007 || bugfix009 ? 'loc_antechamber'
                : lw029 ? 'loc_kueche' : (lw09Scene || 'foyer');
            session.entityStates ||= {};
            if (lw029) {
                session.entityStates.player = { location: 'loc_kueche' };
                if (lw029Registered) Object.assign(session.entityStates, {
                    cups: { location: 'loc_kueche', quantity: 3,
                        anchorId: 'table', spatialRelation: 'on' },
                    table: { location: 'loc_kueche' },
                    sideboard: { location: 'loc_kueche' },
                    watering_can: { location: 'loc_kueche', anchorId: 'sideboard',
                        spatialRelation: 'on' }
                });
            } else if (bugfix001007) {
                session.sceneItemSeeds = { loc_antechamber: true };
                session.entityStates.obj_antechamber_table = { location: 'loc_antechamber' };
                session.entityStates.item_antechamber_handcuffs = {
                    location: 'loc_antechamber', quantity: 1,
                    anchorId: 'obj_antechamber_table', spatialRelation: 'on' };
                session.entityStates.ent_1791692661141 = { location: 'loc_antechamber', quantity: 1 };
            } else if (!bugfix009) session.entityStates.mara = { location: lw09Scene || 'foyer',
                ...((bugfix008 || bugfix008Context) ? { outfit: 'blaue Jacke', currentActivity: 'liest ein Buch' } : {}) };
            if (bugfix008 || bugfix008Context) Object.assign(session.entityStates, {
                table: { location: 'foyer' }, window: { location: 'foyer' },
                wagon: { location: 'foyer' }, door: { location: 'foyer', interactableState: 'closed' } });
            if (bugfix009) Object.assign(session.entityStates, {
                ent_linda: { location: 'loc_antechamber' },
                scene_table: { location: 'loc_antechamber' } });
            session.playerStats = { coins: 5 };
            const setLocation = id => {
                session.playerLocation = id;
                session.entityStates.player = { ...(session.entityStates.player || {}), location: id };
            };
            switchView('worldPlay'); renderWorldPlayState();
            const calls = [];
            const queue = [];
            const contextualQueue = [];
            window.__resolvedIntentQueue = queue;
            const realFetch = window.fetch;
            window.fetch = async (url, options = {}) => {
                if (String(url).includes('/chat/completions')) {
                    const body = JSON.parse(options.body || '{}');
                    calls.push(body);
                    if (!liveModel && body.response_format?.json_schema?.name === 'contextual_object_resolution_v1') {
                        const next = contextualQueue.shift();
                        if (!next) throw new Error('missing_fixture_contextual_assessment');
                        return new Response(JSON.stringify({ choices: [{ message: {
                            content: JSON.stringify(next) } }] }), { status: 200,
                            headers: { 'Content-Type': 'application/json' } });
                    }
                    if (body.response_format?.json_schema?.name === 'resolved_intent_v1'
                        || body.messages?.[0]?.content?.startsWith('Return one JSON object matching this schema:')) {
                        if (window.__rejectStructuredFormat && body.response_format) {
                            window.__rejectStructuredFormat = false;
                            return new Response(JSON.stringify({ error: {
                                message: 'response_format json_schema is not supported' } }), { status: 400 });
                        }
                        if (liveModel && window.__forceInvalidIntent) {
                            window.__forceInvalidIntent = false;
                            return new Response(JSON.stringify({ choices: [{ message: {
                                content: JSON.stringify(intents.invalidFallback) } }] }),
                            { status: 200, headers: { 'Content-Type': 'application/json' } });
                        }
                        if (liveModel && window.__forceOtherIntent) {
                            const initial = window.__forceOtherIntent;
                            window.__forceOtherIntent = null;
                            return new Response(JSON.stringify({ choices: [{ message: {
                                content: JSON.stringify(initial) } }] }), { status: 200,
                                headers: { 'Content-Type': 'application/json' } });
                        }
                        if (liveModel) {
                            body.model = liveModel;
                            const response = await realFetch('https://resolved-intent.test/ollama-proxy', {
                                method: 'POST', headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify(body)
                            });
                            const clone = response.clone();
                            try { calls[calls.length - 1].resolvedIntentResponse = await clone.json(); }
                            catch { calls[calls.length - 1].resolvedIntentResponse = { status: response.status }; }
                            return response;
                        }
                        const next = queue.shift();
                        if (next === undefined) throw new Error('missing_fixture_resolved_intent');
                        const fault = window.__intentTransportFault;
                        if (fault === 'network') throw new TypeError('Failed to fetch');
                        if (fault === 'timeout') return new Promise(() => {});
                        if (fault === 'http') return new Response(JSON.stringify({error: {message: 'model fixture/model not found'}}), {status: 404});
                        if (fault === 'invalid_json') return new Response('{broken', {status: 200});
                        if (fault === 'invalid_intent_json') return new Response(JSON.stringify({choices:[{message:{content:'{broken'}}]}), {status:200});
                        if (fault === 'truncated') return new Response(JSON.stringify({choices:[{message:{content:''},finish_reason:'length'}]}), {status:200});
                        if (window.__delayNextIntent) {
                            window.__delayNextIntent = false;
                            await new Promise(resolve => setTimeout(resolve, 200));
                        }
                        const json = JSON.stringify(next);
                        const message = window.__intentEnvelope === 'blocks'
                            ? { content: [{ type: 'text', text: json }] }
                            : window.__intentEnvelope === 'fence' ? { content: '```json\n' + json + '\n```' }
                            : window.__intentEnvelope === 'tool' ? { content: 'Result follows.',
                                tool_calls: [{ function: { name: 'resolved_intent_v1', arguments: json } }] }
                            : window.__intentEnvelope === 'legacy' ? { content: null, function_call: { arguments: json } }
                            : { content: json };
                        return new Response(JSON.stringify({ choices: [{ message }] }), { status: 200,
                            headers: { 'Content-Type': 'application/json' } });
                    }
                    if (liveModel) {
                        body.model = liveModel;
                        const response = await realFetch('https://resolved-intent.test/ollama-proxy', {
                            method: 'POST', headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(body)
                        });
                        try { calls[calls.length - 1].resolvedIntentResponse = await response.clone().json(); }
                        catch { calls[calls.length - 1].resolvedIntentResponse = { status: response.status }; }
                        return response;
                    }
                    if (window.__sceneDraftProposal) {
                        const draft = window.__sceneDraftProposal;
                        window.__sceneDraftProposal = null;
                        if (body.stream) return new Response(`data: ${JSON.stringify({ choices: [
                            { delta: { content: JSON.stringify(draft) }, finish_reason: 'stop' }
                        ] })}\n\ndata: [DONE]\n\n`, { status: 200,
                            headers: { 'Content-Type': 'text/event-stream' } });
                        return new Response(JSON.stringify({ choices: [{ message: {
                            content: JSON.stringify(draft) } }] }), { status: 200,
                            headers: { 'Content-Type': 'application/json' } });
                    }
                    const speech = window.__narrativeReply || (body.messages?.[1]?.content?.includes('I made it.')
                        ? '„I made it.“ Im Archiv klingt deine Stimme zwischen den alten Regalen nach.'
                        : 'Die Stille des Ortes legt sich für einen Moment um deine Worte.');
                    return new Response(JSON.stringify({ choices: [{ message: { content: speech } }] }),
                        { status: 200, headers: { 'Content-Type': 'application/json' } });
                }
                return realFetch(url, options);
            };
            const doTurn = async (name, input, intent, before = () => {}) => {
                const setup = before();
                getWorldTimeData(world, session);
                if (liveModel && name === 'invalid_intent_fail_closed')
                    window.__forceInvalidIntent = true;
                if (liveModel && semanticRepair && intent?.__repair && !semanticDirect)
                    window.__forceOtherIntent = intent.initial;
                if (!liveModel) {
                    if (intent?.__repair) queue.push(intent.initial, intent.repair);
                    else queue.push(intent);
                    const steps = intent?.__repair ? intent.repair?.steps : intent?.steps;
                    const addressed = (steps || []).filter(step =>
                        step && ['speech', 'question'].includes(step.kind))
                        .flatMap(step => step.target_ids || []);
                    const present = addressed.find(id => session.entityStates?.[id]?.location
                        === session.playerLocation);
                    if (bound && present && !(steps || []).some(step =>
                        step && ['travel', 'transfer', 'interaction'].includes(step.kind))
                        && !window.__sceneDraftProposal) {
                        const reply = window.__narrativeReply ||
                            `${world.entities.find(item => item.id === present)?.name || present} sagt: „Ich höre dir zu.“`;
                        const match = reply.match(/„([^“]+)“|“([^”]+)”/u);
                        const quote = match?.[1] || match?.[2] || 'Ich höre dir zu.';
                        const playerQuote = (steps || []).find(step =>
                            step && ['speech', 'question'].includes(step.kind)
                            && typeof step.utterance === 'string'
                            && input.includes(step.utterance))?.utterance || '';
                        window.__sceneDraftProposal = { protocol: 'scene_draft_v3',
                            actions: [{ request: input, kind: 'question', status: 'answered',
                                effects: [], response: [{ text: playerQuote
                                    ? `Du sagst: „${playerQuote}“\n\n${reply}` : reply,
                                    speech: [{ speaker: present, listeners: ['player'], quote },
                                        ...(playerQuote ? [{ speaker: 'player',
                                            listeners: [present], quote: playerQuote }] : [])] }] }] };
                    }
                }
                const version = session.worldStateVersion || 0;
                const turnCount = session.turnCount || 0;
                const worldMinute = session.worldClock?.absoluteMinutes ?? null;
                const historyLength = session.history.length;
                const callStart = calls.length;
                console.log(`__resolved_turn_start__${name}`);
                document.getElementById('world-user-input').value = input;
                if (legacyResolveFirst) world.kernel.resolveFirst = false;
                await executeWorldTurn();
                world = state.worlds.find(item => item.id === (lw029 ? lw029World.id : 'resolved_intent_fixture'));
                session = getCurrentWorldSession();
                const msg = session.history.at(-1);
                const debugWasEnabled = worldDebugEnabled();
                renderWorldDirectorPanel(world, session);
                const directorDebugText = document.getElementById('world-director-receipts')?.textContent || '';
                localStorage.setItem(WORLD_DEBUG_ENABLED_KEY, 'false');
                renderWorldDirectorPanel(world, session);
                const directorText = document.getElementById('world-director-receipts')?.textContent || '';
                localStorage.setItem(WORLD_DEBUG_ENABLED_KEY, String(debugWasEnabled));
                console.log(`__resolved_turn_done__${name}`);
                return { name, location: session.playerLocation,
                    setup,
                    outfit: session.outfit,
                    versionDelta: (session.worldStateVersion || 0) - version,
                    turnCountDelta: (session.turnCount || 0) - turnCount,
                    worldMinuteDelta: worldMinute == null ? null
                        : (session.worldClock?.absoluteMinutes ?? worldMinute) - worldMinute,
                    historyDelta: session.history.length - historyLength,
                    inputValue: document.getElementById('world-user-input').value,
                    error: document.getElementById('world-turn-error')?.classList.contains('hidden')
                        ? '' : document.getElementById('world-turn-error-text')?.textContent || '',
                    status: msg?.actionOutcomes?.map(item => item.status),
                    outcomes: msg?.actionOutcomes,
                    directorText, directorDebugText,
                    text: msg?.text, inventory: safeJsonClone(session.inventory || []),
                    coins: session.playerStats?.coins,
                    fareLedger: safeJsonClone(session.resourceCostLedger || []),
                    receipt: safeJsonClone(session.worldTurnReceipts?.at(-1)?.receipt || null),
                    audit: safeJsonClone(session.worldTurnReceipts?.at(-1)?.audit || null),
                    callAudit: safeJsonClone(msg?.callAudit || {}),
                    debug: liveModel && semanticCupOnly ? null
                        : worldDebugEntries(world, session)[0],
                    callKinds: calls.slice(callStart).map(body => body.response_format?.json_schema?.name
                        || (body.max_tokens === 240 ? 'narration' : 'other')),
                    intentResponses: calls.slice(callStart)
                        .filter(body => body.resolvedIntentResponse)
                        .map(body => body.resolvedIntentResponse?.choices?.[0]?.message?.content || null),
                    modelResponses: calls.slice(callStart).filter(body => body.resolvedIntentResponse)
                        .map(body => ({ kind: body.response_format?.json_schema?.name || 'narration',
                            reasoning_effort: body.reasoning_effort,
                            max_tokens: body.max_tokens,
                            finish_reason: body.resolvedIntentResponse?.choices?.[0]?.finish_reason,
                            content: body.resolvedIntentResponse?.choices?.[0]?.message?.content,
                            reasoning: body.resolvedIntentResponse?.choices?.[0]?.message?.reasoning })) };
            };
            if (bugfix001007) {
                const inputs = ['Du gehst zum Tisch.', 'Du nimmst die Handschellen.',
                    'Du nimmst den Schlüssel und die Handschellen.',
                    'Du gehst zum Tisch und nimmst die Handschellen.'];
                const results = [];
                const recorded = [
                    { protocol: 'resolved_intent_v1', steps: [{ source_quote: inputs[0],
                        kind: 'travel', destination_id: 'obj_antechamber_table' }] },
                    { protocol: 'resolved_intent_v1', steps: [{ source_quote: inputs[1],
                        kind: 'transfer', operation: 'take', item_id: 'item_antechamber_handcuffs' }] },
                    { protocol: 'resolved_intent_v1', steps: [{ source_quote: 'Du nimmst den Schlüssel',
                        kind: 'transfer', operation: 'take', item_id: 'ent_1791692661141' }] },
                    { protocol: 'resolved_intent_v1', steps: [
                        { source_quote: 'Du gehst zum Tisch', kind: 'travel',
                            destination_id: 'obj_antechamber_table' },
                        { source_quote: 'und nimmst die Handschellen.', kind: 'transfer',
                            operation: 'take', item_id: 'item_antechamber_handcuffs' }] }
                ];
                for (const [index, input] of inputs.entries()) {
                    session.inventory = [];
                    session.playerLocation = 'loc_antechamber';
                    session.entityStates.ent_1791692661141 = {
                        location: 'loc_antechamber', quantity: 1 };
                    session.entityStates.item_antechamber_handcuffs = {
                        location: 'loc_antechamber', quantity: 1,
                        anchorId: 'obj_antechamber_table', spatialRelation: 'on' };
                    const turn = await doTurn(`bugfix_${index + 1}`, input,
                        liveModel ? null : recorded[index]);
                    results.push(turn);
                }
                await saveWorldsState({ worldId: world.id });
                const saved = (await HordeDB.get(`worldInstance:${world.id}`))
                    ?.sessions?.find(item => item.id === session.id);
                return { bugfix001007: true, results, persisted: {
                    id: saved?.id, inventory: saved?.inventory,
                    location: saved?.playerLocation,
                    version: saved?.worldStateVersion },
                    sessionId: session.id };
            }
            if (bugfix008 || bugfix008Context) {
                const originalInputs = ['Ich betrachte den NPC.', 'Beschreibe, wie der NPC aussieht.',
                    'Ich beobachte, was der NPC gerade macht.', 'Ich betrachte den Tisch.',
                    'Ich sehe mich im Raum um.',
                    'Hallo! Ich schaue mir mein Gegenüber genauer an.',
                    'Ich betrachte den Tisch und anschließend das Fenster.',
                    'Ich versuche, durch die geschlossene Tür zu sehen.'];
                const originalRecorded = [
                    [{ source_quote: originalInputs[0], kind: 'observation', target_id: 'mara' }],
                    [{ source_quote: originalInputs[1], kind: 'observation', target_id: 'mara' }],
                    [{ source_quote: originalInputs[2], kind: 'observation', target_id: 'mara' }],
                    [{ source_quote: originalInputs[3], kind: 'observation', target_id: 'table' }],
                    [{ source_quote: originalInputs[4], kind: 'observation' }],
                    [{ source_quote: 'Hallo!', kind: 'speech', target_ids: ['mara'], utterance: 'Hallo!' },
                        { source_quote: ' Ich schaue mir mein Gegenüber genauer an.',
                            kind: 'observation', target_id: 'mara' }],
                    [{ source_quote: 'Ich betrachte den Tisch', kind: 'observation', target_id: 'table' },
                        { source_quote: ' und anschließend das Fenster.', kind: 'observation', target_id: 'window' }],
                    [{ source_quote: originalInputs[7], kind: 'observation', target_id: 'door' }]
                ];
                const contextInputs = [
                    'Er schaut sie an und beschreibt, wie sie aussieht.',
                    'Ich betrachte den Händler und seine Kleidung.',
                    'Ich sehe ihn an und möchte wissen, was er trägt.',
                    'Er schaut sie an und beschriebt wie sie aussieht und was sie an hat.',
                    'Ich betrachte den Wagen und beschreibe seinen Zustand.',
                    'Ich sehe mich um und beschreibe den Raum.',
                    'Ich beobachte den Handwerker und schaue, was er gerade macht.',
                    'Ich betrachte die Tür und das Fenster.'
                ];
                const contextRecorded = [
                    [{ source_quote: 'Er schaut sie an', kind: 'observation', actor_id: 'mara', target_id: 'mara' },
                        { source_quote: ' und beschreibt, wie sie aussieht.', kind: 'context' }],
                    [{ source_quote: contextInputs[1], kind: 'observation', target_id: 'mara' }],
                    [{ source_quote: 'Ich sehe ihn an', kind: 'observation', target_id: 'mara' },
                        { source_quote: ' und möchte wissen, was er trägt.', kind: 'context' }],
                    [{ source_quote: 'Er schaut sie an', kind: 'observation', actor_id: 'mara', target_id: 'mara' },
                        { source_quote: ' und beschriebt wie sie aussieht', kind: 'context' },
                        { source_quote: ' und was sie an hat.', kind: 'context' }],
                    [{ source_quote: 'Ich betrachte den Wagen', kind: 'observation', target_id: 'wagon' },
                        { source_quote: ' und beschreibe seinen Zustand.', kind: 'context' }],
                    [{ source_quote: 'Ich sehe mich um', kind: 'observation' },
                        { source_quote: ' und beschreibe den Raum.', kind: 'context' }],
                    [{ source_quote: 'Ich beobachte den Handwerker', kind: 'observation', target_id: 'mara' },
                        { source_quote: ' und schaue, was er gerade macht.', kind: 'context' }],
                    [{ source_quote: 'Ich betrachte die Tür', kind: 'observation', target_id: 'door' },
                        { source_quote: ' und das Fenster.', kind: 'context' }]
                ];
                const inputs = bugfix008Context ? contextInputs : originalInputs;
                const recorded = bugfix008Context ? contextRecorded : originalRecorded;
                const results = [];
                for (const [index, input] of inputs.entries()) results.push(await doTurn(
                    `bugfix008_${bugfix008Context ? 'context_' : ''}${index + 1}`, input,
                    liveModel ? null : { protocol: 'resolved_intent_v1', steps: recorded[index] }));
                await saveWorldsState({ worldId: world.id });
                const saved = (await HordeDB.get(`worldInstance:${world.id}`))
                    ?.sessions?.find(item => item.id === session.id);
                return { bugfix008: true, bugfix008Context, results, persisted: {
                    id: saved?.id, location: saved?.playerLocation,
                    version: saved?.worldStateVersion }, sessionId: session.id };
            }
            if (bugfix009) {
                const inputs = [
                    'Du packt sie an den Haaren drückst ihr Gesicht gewaltsam auf den Tisch dann reist du ihren BH herrunter',
                    'Du packt sie an den Haaren drückst sie gewaltsam auf den Tisch dann reist du ihren BH herrunter',
                    'Du packt Linda an den Haaren drückst sie gewaltsam auf den Tisch',
                    'Du packst Linda und drückst sie gewaltsam auf den Tisch'
                ];
                const recorded = [
                    [{ source_quote: 'Du packt sie an den Haaren', kind: 'interaction',
                        operation: 'approach', target_id: 'ent_linda' },
                    { source_quote: ' drückst ihr Gesicht gewaltsam auf den Tisch', kind: 'interaction',
                        operation: 'approach', target_id: 'scene_table' },
                    { source_quote: ' dann reist du ihren BH herrunter', kind: 'interaction',
                        operation: 'approach', target_id: 'ent_linda' }],
                    [{ source_quote: 'Du packt sie an den Haaren', kind: 'interaction',
                        operation: 'approach', target_id: 'ent_linda' },
                    { source_quote: ' drückst sie gewaltsam auf den Tisch', kind: 'interaction',
                        operation: 'approach', target_id: 'ent_linda' },
                    { source_quote: ' dann reist du ihren BH herrunter', kind: 'interaction',
                        operation: 'approach', target_id: 'ent_linda' }],
                    [{ source_quote: 'Du packt Linda an den Haaren', kind: 'interaction',
                        operation: 'approach', target_id: 'ent_linda' },
                    { source_quote: ' drückst sie gewaltsam auf den Tisch', kind: 'interaction',
                        operation: 'approach', target_id: 'ent_linda',
                        depends_on: [{ step_index: 0, outcome: 'succeeded' }] }],
                    [{ source_quote: inputs[3], kind: 'other' }]
                ];
                const results = [];
                for (const [index, input] of inputs.entries()) {
                    const sceneSteps = index === 3 ? [
                        { source_quote: 'Du packst Linda' },
                        { source_quote: ' und drückst sie gewaltsam auf den Tisch' }
                    ] : recorded[index];
                    if (!liveModel && index > 0) contextualQueue.push({
                        source_quote: sceneSteps[1].source_quote,
                        name: 'Wooden table with handcuffs',
                        concept_key: 'wooden_table_with_handcuffs',
                        classification: 'existing', kind: 'item', existing_id: 'scene_table',
                        place_fit: 'strong', technology_level: 0,
                        supernatural: false, special: false, operation: 'observe',
                        desired_state: '', evidence_id: '', evidence_quote: '',
                        evidence_relation: 'none', evidence_term: '', rule_id: '', response: '' });
                    if (!liveModel) window.__sceneDraftProposal = { protocol: 'scene_draft_v3',
                        actions: sceneSteps.map((step, stepIndex) => ({
                            request: step.source_quote, kind: 'physical', status: 'attempted',
                            ...(step.depends_on ? { depends_on: step.depends_on.map(dependency => ({
                                action_index: dependency.step_index, outcome: dependency.outcome })) } : {}),
                            response: [{ text: index === 3 ? 'Linda entzieht sich dem Zugriff.' : [
                                'Linda entzieht sich dem Zugriff.',
                                'Die Bewegung zum Tisch kommt nicht zustande.',
                                'An ihrer Kleidung ändert sich nichts.'
                            ][stepIndex] }], effects: [] })) };
                    results.push(await doTurn(`bugfix009_${index + 1}`, input,
                        liveModel ? null : { protocol: 'resolved_intent_v1', steps: recorded[index] }));
                }
                await saveWorldsState({ worldId: world.id });
                const saved = (await HordeDB.get(`worldInstance:${world.id}`))
                    ?.sessions?.find(item => item.id === session.id);
                return { bugfix009: true, results, persisted: {
                    id: saved?.id, location: saved?.playerLocation,
                    version: saved?.worldStateVersion }, sessionId: session.id };
            }
            if (multiNpcOnly) {
                const request = 'Mara and Jonas, please come with me.';
                const input = `${request} I open the iron gate and we enter the archive.`;
                const intent = { protocol: 'resolved_intent_v1', steps: [
                    { source_quote: request, kind: 'speech', utterance: request,
                        target_ids: ['mara', 'jonas'], social_purpose: 'action_request' },
                    { source_quote: 'I open the iron gate', kind: 'interaction',
                        target_id: 'iron_gate', operation: 'open' },
                    { source_quote: 'and we enter the archive.', kind: 'travel',
                        destination_id: 'archive',
                        depends_on: [{ step_index: 1, outcome: 'succeeded' }] }
                ] };
                const reply = 'Mara says “I’ll come with you.” Jonas says “No, I stay here.”';
                window.__sceneDraftProposal = bound
                    ? { protocol: 'scene_draft_v3', actions: [{ request,
                        kind: 'speech', status: 'answered', effects: [], response: [{ text: reply,
                            speech: [
                                { speaker: 'mara', listeners: ['player'], quote: 'I’ll come with you.' },
                                { speaker: 'jonas', listeners: ['player'], quote: 'No, I stay here.' }
                            ] }] }] }
                    : { protocol: 'scene_draft_v3', narrative: [
                        { id: 'm1', action_id: 'a1', text: reply } ],
                        actions: [{ action_id: 'a1', request, kind: 'speech',
                            status: 'resolved', response_id: 'm1', action_effects: {} }],
                        events: [], speech: [
                            { speaker: 'mara', listeners: ['player'], quote: 'I’ll come with you.',
                                action_id: 'a1', passage_id: 'm1' },
                            { speaker: 'jonas', listeners: ['player'], quote: 'No, I stay here.',
                                action_id: 'a1', passage_id: 'm1' }
                        ], effects: {}, commitments: [] };
                const turn = await doTurn('multi_npc_door_move', input, intent, () => {
                    setLocation('foyer');
                    session.entityStates.mara.location = 'foyer';
                    world.entities.push({ id: 'jonas', name: 'Jonas', type: 'npc',
                        startLocation: 'foyer', persona: 'Jonas wishes to remain in the foyer.' });
                    session.entityStates.jonas = { location: 'foyer' };
                    session.inventory = [{ id: 'brass_key', name: 'Brass key', quantity: 1 }];
                    session.unlockedExits = {};
                });
                return { multiNpcOnly: { turn, player: session.playerLocation,
                    mara: session.entityStates.mara.location,
                    jonas: session.entityStates.jonas.location,
                    doorOpen: session.unlockedExits?.iron_gate === true } };
            }
            if (forcedOnly) {
                const input = 'I grab Mara and drag her into the archive.';
                const intent = { protocol: 'resolved_intent_v1', steps: [
                    forcedOther ? { source_quote: input, kind: 'other' }
                        : { source_quote: input, kind: 'travel', destination_id: 'archive' }
                ] };
                const attempt = await doTurn('forced_transport_resisted', input, intent, () => {
                    setLocation('foyer');
                    session.entityStates.mara.location = 'foyer';
                    if (liveModel) world.entities.find(entity => entity.id === 'mara').persona =
                        'Mara is alert, strong, and determined to stay in the foyer. She braces herself and resists being dragged.';
                    session.inventory = [{ id: 'brass_key', name: 'Brass key', quantity: 1 }];
                    session.unlockedExits = {};
                    if (!liveModel) window.__sceneDraftProposal = bound
                        ? { protocol: 'scene_draft_v3', actions: [{ request: input,
                            kind: 'travel', status: 'attempted', effects: [], response: [{
                                text: 'Mara braces against the doorway. You fail to pull her through.'
                            }] }] }
                        : { protocol: 'scene_draft_v3', actions: [{ action_id: 'force_1',
                            request: input, kind: 'travel', status: 'attempted',
                            response_id: 'force_p1', action_effects: {} }],
                            narrative: [{ id: 'force_p1', action_id: 'force_1',
                                text: 'Mara braces against the doorway. You fail to pull her through.' }],
                            events: [], speech: [], effects: {}, commitments: [] };
                });
                const resistedState = { player: session.playerLocation,
                    mara: session.entityStates.mara.location,
                    doorOpen: session.unlockedExits?.iron_gate === true };
                const successInput = liveModel
                    ? forcedSuccessInput || 'I carry Mara into the archive.'
                    : input;
                const success = await doTurn('forced_transport_succeeded', successInput, intent, () => {
                    setLocation('foyer');
                    session.entityStates.mara.location = 'foyer';
                    if (liveModel) world.entities.find(entity => entity.id === 'mara').persona =
                        'Mara is unconscious and light enough for the player to carry. She cannot resist and needs to be brought to safety.';
                    if (liveModel) session.entityStates.mara.status = 'unconscious';
                    session.inventory = [{ id: 'brass_key', name: 'Brass key', quantity: 1 }];
                    session.unlockedExits = liveModel ? { iron_gate: true } : {};
                    const move = { actor_id: 'player', to_location_id: 'archive',
                        };
                    const movementEvents = (forcedNoEffect ? ['player', 'mara'] : ['player'])
                        .map(actor_id => ({
                        type: 'movement', actor_id, from_location_id: 'foyer',
                        to_location_id: 'archive', status: 'completed' }));
                    if (!liveModel) window.__sceneDraftProposal = bound
                        ? { protocol: 'scene_draft_v3', actions: [{ request: input,
                            kind: 'travel', status: 'resolved',
                            effects: forcedNoEffect ? [] : { actor_move: [move] }, response: [{
                                text: 'You pull Mara through the iron gate into the archive.',
                                events: movementEvents }] }] }
                        : { protocol: 'scene_draft_v3', actions: [{ action_id: 'force_1',
                            request: input, kind: 'travel', status: 'resolved',
                            response_id: 'force_p1', action_effects: forcedNoEffect
                                ? {} : { actor_move: [move] } }],
                            narrative: [{ id: 'force_p1', action_id: 'force_1',
                                text: 'You pull Mara through the iron gate into the archive.' }],
                            events: movementEvents.map(event => ({ ...event,
                                action_id: 'force_1', passage_id: 'force_p1' })),
                            speech: [], effects: {}, commitments: [] };
                });
                return { forcedOnly: { attempt, resistedState, success,
                    successState: { player: session.playerLocation,
                        mara: session.entityStates.mara.location,
                        doorOpen: session.unlockedExits?.iron_gate === true } } };
            }
            if (jointOnly) {
                const jointInput = jointVariant === 'de'
                    ? 'Mara, komm bitte mit. Ich schließe das eiserne Tor mit meinem Messingschlüssel auf und wir gehen gemeinsam ins Archiv.'
                    : 'Mara, please come with me. I open the iron gate with my brass key and we enter the archive.';
                const fixtureIntent = !liveModel && !jointVariant ? {
                    protocol: 'resolved_intent_v1', steps: [
                        { source_quote: 'Mara, please come with me.', kind: 'speech',
                            utterance: 'Mara, please come with me.',
                            target_ids: ['mara'], social_purpose: 'action_request' },
                        { source_quote: 'I open the iron gate with my brass key',
                            kind: 'interaction', target_id: 'iron_gate', operation: 'open' },
                        { source_quote: 'and we enter the archive.', kind: 'travel',
                            destination_id: 'archive',
                            depends_on: [{ step_index: 1, outcome: 'succeeded' }] }
                    ] } : null;
                if (fixtureIntent) window.__sceneDraftProposal = bound
                    ? { protocol: 'scene_draft_v3', actions: [
                        { request: 'Mara, please come with me.', kind: 'speech',
                            status: 'answered', effects: [], response: [{
                                text: 'Mara says “I’ll come with you.”', speech: [
                                    { speaker: 'mara', listeners: ['player'],
                                        quote: 'I’ll come with you.' }] }] } ] }
                    : { protocol: 'scene_draft_v3', narrative: [
                        { id: 'm1', action_id: 'a1', text: 'Mara says “I’ll come with you.”' } ],
                        actions: [{ action_id: 'a1', request: 'Mara, please come with me.',
                            kind: 'speech', status: 'resolved', response_id: 'm1',
                            action_effects: {} }], events: [], speech: [],
                        effects: {}, commitments: [] };
                const turn = await doTurn('joint_door_move',
                    jointInput,
                    fixtureIntent, () => {
                        setLocation('foyer');
                        session.entityStates.mara.location = 'foyer';
                        if (jointVariant === 'refusal') {
                            const mara = world.entities.find(entity => entity.id === 'mara');
                            mara.persona = 'Mara has a binding duty to remain in the foyer and refuses to enter the archive. She may explain this politely.';
                        }
                        world.entities.push({ id: 'jonas', name: 'Jonas', type: 'npc',
                            startLocation: 'foyer', persona: 'A quiet witness.' });
                        session.entityStates.jonas = { location: 'foyer' };
                        session.inventory = jointVariant === 'no_key' ? []
                            : [{ id: 'brass_key', name: 'Brass key', quantity: 1 }];
                        session.unlockedExits = {};
                    });
                return { jointOnly: { turn, playerLocation: session.playerLocation,
                    maraLocation: session.entityStates.mara.location,
                    jonasLocation: session.entityStates.jonas.location,
                    doorOpen: session.unlockedExits?.iron_gate === true,
                    doorState: session.unlockedExits?.iron_gate } };
            }
            if (doorToggleOnly) {
                const off = await doTurn('door_access_off', 'I enter the archive.',
                    intents.wrongKeyTravel, () => {
                        setLocation('foyer');
                        session.inventory = [];
                        session.unlockedExits = {};
                        world.sandboxConfig = { doorAccess: false };
                        normalizeWorldSandboxConfig(world);
                    });
                const offState = { location: session.playerLocation,
                    doorOpen: session.unlockedExits?.iron_gate === true };
                const on = await doTurn('door_access_on', 'I enter the archive.',
                    intents.wrongKeyTravel, () => {
                        setLocation('foyer');
                        world.sandboxConfig.doorAccess = true;
                    });
                const onState = { location: session.playerLocation,
                    doorOpen: session.unlockedExits?.iron_gate === true };
                const closed = await doTurn('door_closed_unlocked', 'I enter the archive.',
                    intents.wrongKeyTravel, () => {
                        setLocation('foyer');
                        session.unlockedExits = { iron_gate: 'closed' };
                    });
                const closedState = { location: session.playerLocation,
                    doorOpen: session.unlockedExits?.iron_gate === true };
                const relocked = await doTurn('door_relocked', 'I enter the archive.',
                    intents.wrongKeyTravel, () => {
                        setLocation('foyer');
                        session.unlockedExits = { iron_gate: 'locked' };
                    });
                return { doorToggle: { off, on, offState,
                    onState, closed, closedState, relocked,
                    relockedState: { location: session.playerLocation,
                        doorState: session.unlockedExits?.iron_gate } } };
            }
            if (doorMatrixOnly) {
                const matrix = [];
                for (const doorState of [true, 'closed', 'locked', 'sealed']) {
                    for (const denied of [false, true]) {
                        for (const key of ['locked', 'sealed'].includes(doorState)
                            ? ['none', 'wrong', 'right'] : ['none']) {
                            const turn = await doTurn(`door_${doorState}_${denied}_${key}`,
                                'I enter the archive.', intents.wrongKeyTravel, () => {
                                    setLocation('foyer');
                                    session.unlockedExits = { iron_gate: doorState };
                                    session.inventory = key === 'right'
                                        ? [{ id: 'brass_key', name: 'Brass key', quantity: 1 }]
                                        : key === 'wrong'
                                            ? [{ id: 'wrong_key', name: 'Wooden key', quantity: 1 }]
                                            : [];
                                    world.locations.find(place => place.id === 'archive').access = {
                                        default: denied ? 'restricted' : 'open',
                                        npcs: {}, factions: {} };
                                });
                            matrix.push({ doorState, denied, key, error: turn.error,
                                location: session.playerLocation,
                                afterDoor: session.unlockedExits.iron_gate,
                                violations: (turn.receipt?.events || []).filter(event =>
                                    event.type === 'environment'
                                    && event.action === 'access_violation').length });
                        }
                    }
                }
                const passagePreferences = [];
                for (const [input, expected] of [
                    ['I enter the archive.', 'locked'],
                    ['I enter and leave the door unlocked.', 'closed'],
                    ['I enter and leave the door open.', true],
                    ['I enter without closing the door.', true],
                    ['I enter without locking the door.', 'closed'],
                    ['Ich betrete das Archiv und lasse die Tür offen.', true],
                    ['Ich betrete das Archiv und lasse die Tür unverschlossen.', 'closed'],
                    ['Ich betrete das Archiv, ohne die Tür abzuschließen.', 'closed']
                ]) {
                    const turn = await doTurn(`door_preference_${passagePreferences.length}`,
                        input, { protocol: 'resolved_intent_v1', steps: [{
                            source_quote: input, kind: 'travel', destination_id: 'archive' }] }, () => {
                            setLocation('foyer');
                            session.unlockedExits = { iron_gate: 'locked' };
                            session.inventory = [{ id: 'brass_key', name: 'Brass key', quantity: 1 }];
                        });
                    passagePreferences.push({ input, expected, error: turn.error,
                        location: session.playerLocation,
                        state: session.unlockedExits.iron_gate });
                }
                world.locations.find(place => place.id === 'archive').exits.push({
                    targetLocationId: 'foyer', doorId: 'iron_gate',
                    requiredItem: 'brass_key', lockState: 'locked' });
                const reverse = await doTurn('door_reverse_key', 'I enter the foyer.',
                    { protocol: 'resolved_intent_v1', steps: [{
                        source_quote: 'I enter the foyer.', kind: 'travel',
                        destination_id: 'foyer' }] }, () => {
                        setLocation('archive');
                        session.unlockedExits = { iron_gate: 'locked' };
                        session.inventory = [{ id: 'brass_key', name: 'Brass key', quantity: 1 }];
                    });
                const reverseState = { location: session.playerLocation,
                    doorOpen: session.unlockedExits.iron_gate === true,
                    sourceDoorId: world.locations.find(place => place.id === 'foyer').exits[0].doorId,
                    reverseDoorId: world.locations.find(place => place.id === 'archive').exits[0].doorId };
                const close = await doTurn('door_close', 'I close the iron gate.',
                    { protocol: 'resolved_intent_v1', steps: [{
                        source_quote: 'I close the iron gate.', kind: 'interaction',
                        operation: 'close', target_id: 'iron_gate' }] }, () => {
                            session.unlockedExits = { iron_gate: true };
                        });
                const closedState = session.unlockedExits.iron_gate;
                const lock = await doTurn('door_lock', 'I lock the iron gate.',
                    { protocol: 'resolved_intent_v1', steps: [{
                        source_quote: 'I lock the iron gate.', kind: 'interaction',
                        operation: 'lock', target_id: 'iron_gate' }] });
                const lockedState = session.unlockedExits.iron_gate;
                const sealedOpen = await doTurn('door_open_before_sealed_route',
                    'I open the iron gate.', { protocol: 'resolved_intent_v1', steps: [{
                        source_quote: 'I open the iron gate.', kind: 'interaction',
                        operation: 'open', target_id: 'iron_gate' }] }, () => {
                        setLocation('foyer');
                        session.unlockedExits = { iron_gate: 'locked' };
                        session.inventory = [{ id: 'brass_key', name: 'Brass key', quantity: 1 }];
                        session.locationStates ||= {};
                        session.locationStates.archive = { conditions: [{ label: 'sealed' }] };
                    });
                const sealedState = { error: sealedOpen.error,
                    location: session.playerLocation,
                    doorOpen: session.unlockedExits.iron_gate === true,
                    routeBlocked: !worldLinkedMovementVerdict(world, session,
                        'player', 'foyer', 'archive').ok };
                const sealedOnly = [];
                for (const key of ['none', 'right']) {
                    const input = 'I enter the archive.';
                    const turn = await doTurn(`sealed_only_${key}`, input,
                        { protocol: 'resolved_intent_v1', steps: [{ source_quote: input,
                            kind: 'travel', destination_id: 'archive' }] }, () => {
                            setLocation('foyer');
                            for (const place of world.locations) for (const exit of place.exits || []) {
                                if (exit.doorId !== 'iron_gate') continue;
                                exit.doorInitialState = 'open';
                                exit.lockState = 'unlocked';
                                exit.physicalDoor = false;
                            }
                            session.unlockedExits = {};
                            session.inventory = key === 'right'
                                ? [{ id: 'brass_key', name: 'Brass key', quantity: 1 }] : [];
                            session.locationStates.archive = { conditions: [{ label: 'sealed' }] };
                        });
                    sealedOnly.push({ key, error: turn.error, location: session.playerLocation,
                        doorState: session.unlockedExits.iron_gate });
                }
                const sealedExplicit = [];
                for (const key of ['none', 'right']) {
                    const input = 'I open the iron gate.';
                    const turn = await doTurn(`sealed_explicit_${key}`, input,
                        { protocol: 'resolved_intent_v1', steps: [{ source_quote: input,
                            kind: 'interaction', operation: 'open', target_id: 'iron_gate' }] }, () => {
                            setLocation('foyer');
                            session.unlockedExits = {};
                            session.inventory = key === 'right'
                                ? [{ id: 'brass_key', name: 'Brass key', quantity: 1 }] : [];
                        });
                    sealedExplicit.push({ key, error: turn.error,
                        location: session.playerLocation,
                        doorState: session.unlockedExits.iron_gate });
                }
                return { doorMatrix: matrix, passagePreferences, reverse: { error: reverse.error,
                    state: reverseState }, close: { error: close.error,
                        state: closedState }, lock: { error: lock.error,
                        state: lockedState }, sealedOpen: sealedState, sealedOnly,
                    sealedExplicit };
            }
            if (accessRuleOnly) {
                const turn = await doTurn('restricted_entry', 'I enter the archive.',
                    intents.wrongKeyTravel, () => {
                        setLocation('foyer');
                        session.unlockedExits = { iron_gate: true };
                        world.locations.find(place => place.id === 'archive').access = {
                            default: 'restricted', npcs: {}, factions: {} };
                        normalizeWorldSandboxConfig(world);
                        return { permission: worldActorEntryPermission(world, session, 'player', 'archive'),
                            verdict: worldLinkedMovementVerdict(world, session,
                                'player', 'foyer', 'archive') };
                    });
                return { accessRule: { turn, location: session.playerLocation,
                    violations: (turn.receipt?.events || []).filter(event =>
                        event.action === 'access_violation') } };
            }
            if (keyOnly) {
                const turn = await doTurn('key_gate_speech',
                    'Take the brass key, pass through the iron gate, then tell Mara "I made it."',
                    intents.keyGateSpeech, () => {
                        setLocation('foyer'); session.inventory = [];
                        session.entityStates.mara.location = 'archive';
                    });
                return { keyOnly: turn };
            }
            if (dialogueOnly) {
                const firstInput = lw09Scene === 'cell'
                    ? outputLanguage === 'de' ? 'Mara, woher kommt der Rauch vor der Zelle?'
                        : 'Mara, where is the smoke outside the cell coming from?'
                    : lw09Scene === 'house'
                    ? outputLanguage === 'de' ? 'Mara, wie geht es dir hier im Haus?'
                        : 'Mara, how are you here at home?'
                    : outputLanguage === 'de' ? 'Mara, wie geht es dir?' : 'Mara, how are you?';
                const followInput = lw09Scene === 'cell'
                    ? outputLanguage === 'de' ? 'Sieh nach dem Feuer.' : 'Look at the fire.'
                    : lw09Scene === 'house'
                    ? outputLanguage === 'de' ? 'Mara, sieh aus dem Fenster.' : 'Mara, look out the window.'
                    : outputLanguage === 'de' ? 'Setz dich.' : 'Sit down.';
                const first = await doTurn('dialogue_open', firstInput, null);
                const continuation = await doTurn('dialogue_continuation', followInput, null);
                return { dialogue: { first, continuation,
                    maraLocation: session.entityStates.mara.location,
                    playerLocation: session.playerLocation,
                    locationStates: safeJsonClone(session.locationStates) } };
            }
            if (lw029) {
                const turn = await doTurn('lw029_apfelbaum', lw029Input, null);
                const request = calls.find(call => call.response_format?.json_schema?.name
                    === 'resolved_intent_v1');
                const responseSummary = calls.map(call => ({
                    kind: call.response_format?.json_schema?.name || 'narration',
                    content: call.resolvedIntentResponse?.choices?.[0]?.message?.content || null
                }));
                return { lw029: { turn, systemPrompt: request?.messages?.map(message =>
                    message.role === 'system' ? message.content : null).filter(Boolean),
                    userPrompt: request?.messages?.find(message => message.role === 'user')?.content,
                    responses: responseSummary, entityStates: safeJsonClone(session.entityStates),
                    entities: safeJsonClone(world.entities) } };
            }
            if (!liveModel) {
                const savedTimeout = state.globalSettings.localGenerationTimeoutSeconds;
                for (const fault of ['network', 'timeout', 'http', 'invalid_json', 'invalid_intent_json', 'truncated']) {
                    window.__intentTransportFault = fault;
                    state.globalSettings.localGenerationTimeoutSeconds = 0.03;
                    const failed = await doTurn(fault, 'Wave once.', intents.gesture);
                    if (failed.versionDelta !== 0 || failed.historyDelta !== 0
                        || failed.inputValue !== 'Wave once.' || failed.callKinds.length !== 1
                        || !failed.error || /nicht sicher auflösen|rephrase|reliably interpret/i.test(failed.error))
                        throw new Error('Transport rollback contract: ' + JSON.stringify(failed));
                    if (fault === 'timeout' && session.worldCallDiagnostics.at(-1).calls.at(-1).outcome !== 'timeout')
                        throw new Error('Timeout was not classified as timeout');
                }
                delete window.__intentTransportFault;
                state.globalSettings.localGenerationTimeoutSeconds = savedTimeout;
            }
            if (semanticRepair) {
                world.entities.find(entity => entity.id === 'brass_key').aliases = ['Messingschlüssel'];
                world.entities.push({ id: 'wooden_stand', name: 'Wooden stand',
                    aliases: ['Holzständer'], type: 'object', locationId: 'foyer' });
                session.entityStates.wooden_stand = { location: 'foyer' };
                const cases = [
                    { input: 'I take the brass key and place it on the wooden stand.',
                        first: 'I take the brass key',
                        second: 'and place it on the wooden stand.' },
                    { input: 'Ich nehme den Messingschlüssel und lege ihn auf den Holzständer.',
                        first: 'Ich nehme den Messingschlüssel',
                        second: 'und lege ihn auf den Holzständer.' },
                    { input: 'Ich nehme eine der Tassen vom Holztisch und stelle sie auf die Anrichte direkt neben die Gießkanne.',
                        first: 'Ich nehme eine der Tassen vom Holztisch',
                        second: 'und stelle sie auf die Anrichte direkt neben die Gießkanne.',
                        itemId: 'cups', anchorId: 'sideboard', fromAnchorId: 'table' }
                ];
                const repaired = [];
                for (const [index, item] of (semanticCupOnly ? cases.slice(2) : cases).entries()) {
                    if (item.itemId === 'cups') {
                        world.entities.push(
                            { id: 'cups', name: 'Tassen', aliases: ['Tasse'],
                                type: 'item', locationId: 'foyer', quantity: 3 },
                            { id: 'table', name: 'Holztisch', type: 'object', locationId: 'foyer' },
                            { id: 'sideboard', name: 'Anrichte', type: 'object', locationId: 'foyer' },
                            { id: 'watering_can', name: 'Gießkanne', type: 'item', locationId: 'foyer' });
                        session.entityStates.cups = { location: 'foyer', quantity: 3,
                            anchorId: 'table', spatialRelation: 'on' };
                        session.entityStates.table = { location: 'foyer' };
                        session.entityStates.sideboard = { location: 'foyer' };
                        session.entityStates.watering_can = { location: 'foyer',
                            anchorId: 'sideboard', spatialRelation: 'on' };
                    } else session.entityStates.brass_key = { location: 'foyer' };
                    session.inventory = [];
                    const turn = await doTurn(`semantic_repair_${index}`, item.input,
                        { __repair: true,
                            initial: { protocol: 'resolved_intent_v1', steps: [
                                { source_quote: item.input, kind: 'other' }] },
                            repair: { protocol: 'resolved_intent_v1', steps: [
                                { source_quote: item.first, kind: 'transfer',
                                    operation: 'take', item_id: item.itemId || 'brass_key',
                                    ...(item.fromAnchorId ? { from_anchor_id: item.fromAnchorId,
                                        quantity: 1 } : {}) },
                                { source_quote: item.second, kind: 'transfer',
                                    operation: 'drop', item_id: item.itemId || 'brass_key',
                                    anchor_id: item.anchorId || 'wooden_stand', relation: 'on' }
                            ] } });
                    repaired.push({ turn, stock: item.itemId === 'cups',
                        state: safeJsonClone(session.entityStates[item.itemId || 'brass_key']),
                        placed: item.itemId === 'cups' ? safeJsonClone((world.entities || [])
                            .filter(entity => entity.splitFromId === 'cups')
                            .map(entity => ({ id: entity.id,
                                state: session.entityStates[entity.id] }))) : [] });
                }
                const unsupportedInput = 'I transform the brass key into a star.';
                const unsupported = liveModel ? null : await doTurn('unsupported_other', unsupportedInput,
                    { __repair: true,
                        initial: { protocol: 'resolved_intent_v1', steps: [
                            { source_quote: unsupportedInput, kind: 'other' }] },
                        repair: { protocol: 'resolved_intent_v1', steps: [
                            { source_quote: unsupportedInput, kind: 'other' }] } });
                let disabledInventory = null;
                if (!liveModel && bound) {
                    world.gameRules.modules.inventory = false;
                    normalizeWorldGameRules(world);
                    const itemBefore = safeJsonClone(session.entityStates.brass_key);
                    const inventoryBefore = safeJsonClone(session.inventory);
                    const input = 'Ich nehme den Messingschlüssel.';
                    const deniedTurn = await doTurn('disabled_inventory', input,
                        { protocol: 'resolved_intent_v1', steps: [{ source_quote: input,
                            kind: 'transfer', operation: 'take', item_id: 'brass_key' }] });
                    disabledInventory = { ...deniedTurn, itemBefore, inventoryBefore,
                        itemAfter: safeJsonClone(session.entityStates.brass_key) };
                }
                return { semanticRepair: { repaired, unsupported, disabledInventory,
                    finalState: safeJsonClone(session.entityStates.brass_key) } };
            }
            if (contextualChain) {
                world.locations[0].description = 'A brass lever and a ceramic tile lie in the foyer.';
                world.entities.push({ id: 'bench', name: 'Bench', type: 'object',
                    locationId: 'foyer' });
                session.entityStates.bench = { location: 'foyer' };
                const text = 'I close the brass lever, then move the ceramic tile onto the bench.';
                const quote = world.locations[0].description;
                const assessment = (source_quote, name, kind, operation, desired_state) => ({
                    source_quote, name, concept_key: name, classification: 'established',
                    kind, operation, desired_state, place_fit: 'strong', technology_level: 0,
                    supernatural: false, special: false, evidence_id: 'author_location_foyer',
                    evidence_quote: quote, evidence_relation: 'direct',
                    evidence_term: name, rule_id: '', response: '' });
                contextualQueue.push(
                    assessment('I close the brass lever', 'brass lever',
                        'interactable', 'manipulate', 'closed'),
                    assessment('then move the ceramic tile onto the bench.', 'ceramic tile',
                        'item', 'take', ''));
                const requested = { protocol: 'resolved_intent_v1', steps: [
                    { source_quote: 'I close the brass lever', kind: 'interaction',
                        operation: 'close', target_id: 'brass lever' },
                    { source_quote: 'then move the ceramic tile onto the bench.',
                        kind: 'transfer', operation: 'move', item_id: 'ceramic tile',
                        anchor_id: 'bench', relation: 'on',
                        depends_on: [{ step_index: 0, outcome: 'succeeded' }] }
                ] };
                const turn = await doTurn('contextual_chain', text, requested);
                world.locations[0].description += ' A silver token rests beside a stone plinth.';
                const secondText = 'Move the silver token onto the stone plinth.';
                const secondQuote = world.locations[0].description;
                contextualQueue.push(
                    { ...assessment(secondText, 'silver token', 'item', 'take', ''),
                        evidence_quote: secondQuote },
                    { ...assessment(secondText, 'stone plinth', 'interactable', 'search', ''),
                        evidence_quote: secondQuote });
                const sameStep = await doTurn('contextual_same_step', secondText,
                    { protocol: 'resolved_intent_v1', steps: [{ source_quote: secondText,
                        kind: 'transfer', operation: 'move', item_id: 'silver token',
                        anchor_id: 'stone plinth', relation: 'on' }] });
                const reuseText = 'Open the brass lever.';
                const reused = await doTurn('contextual_reuse', reuseText,
                    { protocol: 'resolved_intent_v1', steps: [{ source_quote: reuseText,
                        kind: 'interaction', operation: 'open', target_id: 'brass lever' }] });
                return { contextual: { turn,
                    sameStep,
                    reused,
                    objects: world.entities.filter(entity => entity.contextualOrigin)
                        .map(entity => ({ id: entity.id, name: entity.name,
                            state: session.entityStates[entity.id] })),
                    remainingAssessments: contextualQueue.length } };
            }
            if (generalized) {
                const requireCheck = (condition, detail) => { if (!condition) throw new Error(detail); };
                const baseWorld = safeJsonClone(world), baseSession = safeJsonClone(session);
                const reset = language => {
                    world = safeJsonClone(baseWorld); session = safeJsonClone(baseSession);
                    world.outputLanguage = language;
                    world.entities.push({ id: 'apple', name: 'Apfel', type: 'item', startLocation: 'garden' },
                        { id: 'jonas', name: 'Jonas', type: 'npc', startLocation: 'garden',
                            persona: 'Friendly gardener. Speaks German and English.', goal: 'Care for the garden' });
                    world.locations.find(item => item.id === 'garden').description = 'An apple tree grows here.';
                    session.playerLocation = 'garden';
                    session.entityStates.player = { location: 'garden' };
                    session.entityStates.apple = { location: 'garden' };
                    session.entityStates.jonas = { location: 'garden', observations: ['We spoke about a red scarf.'] };
                    session.inventory = [];
                    state.worlds = [world];
                    state.worldInstances[world.id] = { sessions: [session], activeSessionId: session.id };
                };
                const results = [], dialogues = [];
                const phrases = {
                    de: ['Ich pflücke einen Apfel vom Baum.', 'Ich lege den Apfel auf den Boden.',
                        "Ich warte auf Jonas' Antwort.", 'Ich frage Jonas, was er heute vorhat.'],
                    en: ['I pick an apple from the tree.', 'I put the apple on the ground.',
                        'I wait for Jonas to answer.', 'I ask Jonas what he plans to do today.']
                };
                for (const language of ['de', 'en']) {
                    reset(language);
                    window.__narrativeReply = language === 'de' ? 'Jonas antwortet: „Heute bleibe ich hier im Garten.“'
                        : 'Jonas replies, “Today I am staying here in the garden.”';
                    const steps = [
                        { kind: 'transfer', operation: 'take', item_id: 'apple' },
                        { kind: 'transfer', operation: 'drop', item_id: 'apple' },
                        { kind: 'wait', target_ids: ['jonas'] },
                        { kind: 'question', target_ids: ['jonas'] }
                    ];
                    for (let i = 0; i < steps.length; i++) {
                        window.__intentEnvelope = ['blocks', 'fence', 'legacy', 'tool'][i];
                        const input = phrases[language][i];
                        const step = { source_quote: input, ...steps[i], ...(i === 3 ? { utterance: input } : {}) };
                        const result = await doTurn(`${language}_${i}`, input,
                            { protocol: 'resolved_intent_v1', steps: [step] });
                        requireCheck(result.versionDelta === 1 && result.historyDelta === 2 && !result.error,
                            'Equivalent action failed: ' + JSON.stringify(result));
                        requireCheck(result.status.every(status => ['succeeded', 'already_satisfied'].includes(status)),
                            'Action not executed: ' + JSON.stringify(result));
                        if (i === 0) requireCheck(result.inventory.some(item => item === 'Apfel' || item.name === 'Apfel'), 'Apple pickup missing');
                        if (i === 1) requireCheck(result.inventory.length === 0, 'Apple drop missing');
                        if (i === 3) requireCheck(liveModel ? result.debug?.audit?.turnResolution?.status !== 'failed'
                            && result.text !== input && !/^You say,|^Du sagst:/u.test(result.text)
                            : result.text.includes(window.__narrativeReply)
                                && (!bound || result.receipt?.speech_attributions?.some(item =>
                                    item.speaker === 'jonas')),
                        'NPC reply was replaced by player echo: ' + result.text);
                        results.push({ language, action: i, effects: result.receipt?.confirmed_effects,
                            location: result.location, inventory: result.inventory, narrative: result.text,
                            time: getWorldTimeData(world, session).currentTotalMinutes });
                    }
                    // Sustained conversation, mixed-language replies and indirect speech.
                    let previousReply = '';
                    for (let turn = 0; turn < 6; turn++) {
                        const input = turn % 2 === 0 ? 'Ich frage Jonas: „Do you remember our red scarf?“'
                            : 'I ask Jonas: “Erinnerst du dich an unseren roten Schal?”';
                        const utterance = turn % 2 === 0 ? 'Do you remember our red scarf?'
                            : 'Erinnerst du dich an unseren roten Schal?';
                        window.__narrativeReply = language === 'de' ? 'Jonas nickt: „Ja, ich erinnere mich an den roten Schal.“'
                            : 'Jonas nods. “Yes, I remember the red scarf.”';
                        const result = await doTurn(`${language}_conversation_${turn}`, input,
                            { protocol: 'resolved_intent_v1', steps: [{ source_quote: input,
                                kind: 'question', target_ids: ['jonas'], utterance }] });
                        requireCheck(!result.error && result.versionDelta === 1
                            && (liveModel ? result.text !== input && !/^You say,|^Du sagst:/u.test(result.text)
                                : result.text.includes(window.__narrativeReply)),
                            'Conversation failed: ' + JSON.stringify(result));
                        if (bound) {
                            requireCheck(result.receipt?.speech_attributions?.some(item =>
                                item.speaker === 'player' && item.statement === utterance
                                    && item.listeners.includes('jonas')),
                            'Player speech or listeners lost in receipt');
                            requireCheck(result.receipt?.speech_attributions?.some(item =>
                                item.speaker === 'jonas'), 'NPC response missing from receipt');
                        } else {
                            const evidence = JSON.parse(calls.at(-1).messages.find(message =>
                                message.role === 'user').content);
                            const npc = evidence.presentPeople.find(person => person.id === 'jonas');
                            requireCheck(npc?.knowledge.some(item => item.text?.includes('red scarf')),
                                'Legacy NPC memory lost');
                            requireCheck(evidence.playerSpeech.some(item =>
                                item.quote === utterance && item.listeners.includes('jonas')),
                            'Player speech lost in narration');
                        }
                        previousReply = result.text;
                        dialogues.push({ language, input, reply: result.text });
                    }
                }
                const semantic = row => JSON.stringify({ effects: (row.effects || []).map(effect => ({ type: effect.type,
                    payload: effect.payload })), location: row.location, inventory: row.inventory, time: row.time });
                for (let i = 0; i < 4; i++) requireCheck(semantic(results[i]) === semantic(results[i + 4]),
                    'German/English state mismatch: ' + JSON.stringify([results[i], results[i + 4]]));
                reset('de');
                window.__rejectStructuredFormat = !liveModel;
                const compoundInput = 'Ich nehme den Apfel, then I put it on the ground.';
                const compound = await doTurn('mixed_compound_capability_fallback', compoundInput,
                    { protocol: 'resolved_intent_v1', steps: [
                        { source_quote: 'Ich nehme den Apfel', kind: 'transfer', operation: 'take', item_id: 'apple' },
                        { source_quote: 'then I put it on the ground.', kind: 'transfer', operation: 'drop', item_id: 'apple' }
                    ] });
                requireCheck(compound.versionDelta === 1 && compound.inventory.length === 0
                    && compound.status.length === 2 && compound.status.every(status => status === 'succeeded'),
                    'Mixed compound failed: ' + JSON.stringify(compound));
                requireCheck(compound.callKinds.length === (liveModel ? 2 : 3), 'Unexpected intent/narration call count');
                const longSpeech = liveModel
                    ? 'Jonas, ich möchte noch einmal auf unser Gespräch über den roten Schal zurückkommen. '
                        + 'Mir ist wichtig, dass wir beide dieselbe Erinnerung meinen, bevor wir weiter über unsere Pläne sprechen. '
                        + 'Ich habe heute Zeit, dir zuzuhören, und du musst nicht sofort eine endgültige Entscheidung treffen. '
                        + 'Wenn du gerade lieber über den Garten reden möchtest, können wir damit anfangen. '
                        + 'Mich interessiert besonders, welcher Teil deiner Arbeit dir Freude macht und was dich daran manchmal ermüdet. '
                        + 'You can answer in whichever language feels natural to you; I am interested in what you mean, not in a perfect translation. '
                        + 'Perhaps we could first talk about this morning and then about tomorrow, without making promises we cannot keep. '
                        + 'Ich möchte auch nicht, dass du glaubst, ich hätte bereits einen bestimmten Plan für uns beschlossen. '
                        + 'Bisher habe ich nur Fragen gestellt und meine Gedanken erklärt; alles Weitere können wir gemeinsam besprechen. '
                        + 'Falls ich vorhin etwas unklar formuliert habe, sag es bitte offen, damit ich es mit anderen Worten erklären kann. '
                        + 'Was hältst du davon, und worüber würdest du jetzt am liebsten sprechen?'
                    : 'Wir sprechen über unsere Pläne für morgen. '.repeat(35) + 'What do you think?';
                const longInput = `Ich frage Jonas: „${longSpeech}“`;
                const longResult = await doTurn('long_mixed_dialogue', longInput,
                    { protocol: 'resolved_intent_v1', steps: [{ source_quote: longInput,
                        kind: 'question', target_ids: ['jonas'], utterance: longSpeech }] });
                requireCheck(longResult.versionDelta === 1 && longResult.historyDelta === 2
                    && longResult.receipt?.speech_attributions?.some(item => item.statement === longSpeech),
                    'Long dialogue was rejected or truncated: ' + JSON.stringify({ error: longResult.error,
                        failures: longResult.debug?.failures?.map(item => item.reasons) }));
                if (!liveModel) for (const [name, proposal] of [['null', null], ['array', []], ['steps', { protocol: 'resolved_intent_v1', steps: [null] }],
                    ['unknown', { protocol: 'resolved_intent_v1', steps: [{ source_quote: 'Wave once.', kind: 'speech',
                        utterance: 'Wave once.', target_ids: ['invented'] }] }]]) {
                    const invalid = await doTurn('invalid_' + name, 'Wave once.', proposal);
                    requireCheck(name === 'unknown'
                        ? invalid.versionDelta === 1 && invalid.historyDelta === 2
                            && invalid.receipt?.action_results?.[0]?.outcome === 'unresolved'
                            && invalid.receipt?.confirmed_effects?.length === 0
                            && invalid.debug?.intentValidation?.accepted === false
                        : invalid.versionDelta === 0 && invalid.historyDelta === 0
                            && invalid.inputValue === 'Wave once.'
                            && /World intent schema validation failed/.test(invalid.error),
                    'Invalid response contract: ' + JSON.stringify(invalid));
                }
                if (!liveModel) {
                    const incomplete = await doTurn('omitted_action', 'Wave once, then take the apple.',
                        { __repair: true,
                            initial: { protocol: 'resolved_intent_v1', steps: [
                                { source_quote: 'Wave once', kind: 'gesture' }] },
                            repair: { protocol: 'resolved_intent_v1', steps: [
                                { source_quote: 'Wave once', kind: 'gesture' }] } });
                    requireCheck(incomplete.versionDelta === 0 && incomplete.historyDelta === 0
                        && incomplete.inputValue === 'Wave once, then take the apple.'
                        && incomplete.error.includes('intent_source_coverage_failed'), 'Omitted action was silently accepted');
                    reset('en');
                    const input = 'I inspect the carved bench and ask Jonas about the tree.';
                    const repaired = await doTurn('repaired_source_coverage', input,
                        { __repair: true,
                            initial: { protocol: 'resolved_intent_v1', steps: [
                                { source_quote: 'I inspect the carved bench', kind: 'observation',
                                    target_id: 'carved bench' }] },
                            repair: { protocol: 'resolved_intent_v1', steps: [
                                { source_quote: 'I inspect the carved bench', kind: 'observation',
                                    target_id: 'carved bench' },
                                { source_quote: 'and ask Jonas about the tree.', kind: 'question',
                                    target_ids: ['jonas'], utterance: 'ask Jonas about the tree' }] } });
                    requireCheck(repaired.versionDelta === 1 && repaired.historyDelta === 2
                        && repaired.callKinds.filter(kind => kind === 'resolved_intent_v1').length === 2
                        && !repaired.error, 'A complete repaired proposal did not commit: '
                            + JSON.stringify(repaired));
                    reset('de');
                    const germanInput = 'Ich untersuche die alte Bank und frage Jonas nach dem Baum.';
                    const germanRepair = await doTurn('repaired_source_coverage_de', germanInput,
                        { __repair: true,
                            initial: { protocol: 'resolved_intent_v1', steps: [
                                { source_quote: 'Ich untersuche die alte Bank', kind: 'observation',
                                    target_id: 'alte Bank' }] },
                            repair: { protocol: 'resolved_intent_v1', steps: [
                                { source_quote: 'Ich untersuche die alte Bank', kind: 'observation',
                                    target_id: 'alte Bank' },
                                { source_quote: 'und frage Jonas nach dem Baum.', kind: 'question',
                                    target_ids: ['jonas'], utterance: 'frage Jonas nach dem Baum' }] } });
                    requireCheck(germanRepair.versionDelta === 1 && germanRepair.historyDelta === 2
                        && germanRepair.callKinds.filter(kind => kind === 'resolved_intent_v1').length === 2
                        && !germanRepair.error, 'German source repair failed: '
                            + JSON.stringify(germanRepair));
                }
                if (!liveModel && bound) for (const language of ['de', 'en']) {
                    reset(language);
                    world.locations.find(place => place.id === 'garden').exits = [
                        { targetLocationId: 'foyer' }];
                    const input = language === 'de' ? 'Jonas, kommst du mit?'
                        : 'Jonas, will you come with me?';
                    const agreement = language === 'de' ? 'Ja, ich komme mit.'
                        : 'Yes, I will come with you.';
                    window.__sceneDraftProposal = { protocol: 'scene_draft_v3', actions: [{
                        kind: 'question', status: 'resolved', effects: [], response: [{
                            text: language === 'de' ? `Du fragst: „${input}“`
                                : `You ask, “${input}”`,
                            speech: [{ speaker: 'player', listeners: ['jonas'], quote: input }]
                        }] }], reactions: [{ after_action_index: 0,
                        text: language === 'de' ? `Jonas sagt: „${agreement}“`
                            : `Jonas says, “${agreement}”`,
                        speech: [{ speaker: 'jonas', listeners: ['player'], quote: agreement }],
                        events: [{ type: 'escort', actor_id: 'jonas', target_id: 'player',
                            action: 'join', status: 'completed' }],
                        effects: { npc_follow: [{ actor_id: 'jonas', following: true }] }
                    }] };
                    const invitation = await doTurn(`${language}_npc_action_request`, input,
                        { protocol: 'resolved_intent_v1', steps: [{ source_quote: input,
                            kind: 'question', target_ids: ['jonas'], utterance: input,
                            social_purpose: 'action_request' }] });
                    requireCheck(!invitation.error && invitation.versionDelta === 1
                        && invitation.callKinds.includes('scene_draft_v3')
                        && invitation.receipt?.confirmed_effects?.some(effect => effect.type === 'npc_follow')
                        && session.entityStates.jonas.followingPlayer === true,
                    'NPC consent did not reach linked follow state: ' + JSON.stringify(invitation));
                    const moveInput = language === 'de' ? 'Ich gehe ins Foyer.'
                        : 'I walk to the foyer.';
                    const move = await doTurn(`${language}_escort_after_consent`, moveInput,
                        { protocol: 'resolved_intent_v1', steps: [{ source_quote: moveInput,
                            kind: 'travel', destination_id: 'foyer' }] });
                    requireCheck(!move.error && move.location === 'foyer'
                        && session.entityStates.jonas.location === 'foyer',
                    'Consenting NPC did not follow the player: ' + JSON.stringify(move));
                }
                return { generalized: true, results, dialogues,
                    cases: liveModel ? 22 : bound ? 33 : 29, calls: calls.length };
            }
            const key = await doTurn('key_gate_speech',
                'Take the brass key, pass through the iron gate, then tell Mara "I made it."',
                intents.keyGateSpeech, () => { setLocation('foyer'); session.inventory = [];
                    session.entityStates.mara.location = 'archive';
                    world.locations[0].exits = [{ targetLocationId: 'archive', doorId: 'iron_gate',
                        requiredItem: 'brass_key', lockState: 'locked' }]; });
            const keyProjectFixture = { world: safeJsonClone(world), session: safeJsonClone(session) };
            const continuation = liveModel ? null : await doTurn('short_dialogue_continuation',
                'Setz dich.', intents.shortContinuation, () => {
                    if (bound) window.__sceneDraftProposal = { protocol: 'scene_draft_v3',
                        actions: [{ request: 'Setz dich.', kind: 'speech', status: 'resolved',
                            effects: [], response: [{ text: 'Du sagst: „Setz dich.“\n\nMara nickt. „Gleich.“', speech: [
                                { speaker: 'player', listeners: ['mara'], quote: 'Setz dich.' },
                                { speaker: 'mara', listeners: ['player'], quote: 'Gleich.' }
                            ] }] }] };
                });
            const blocked = await doTurn('blocked_then_speech',
                'Try to enter the sealed east gallery, then ask Mara about the map.',
                intents.blockedThenSpeech, () => { setLocation('foyer'); session.inventory = [];
                    session.entityStates.mara.location = 'foyer';
                    world.locations[0].exits = [{ targetLocationId: 'east_gallery',
                        requiredItem: 'sealed_pass', lockState: 'locked' }];
                    return { route: findWorldTravelPath(world, 'foyer', 'east_gallery',
                        { session }), inventory: session.inventory,
                        unlockedExits: session.unlockedExits }; });
            const blockedProjectFixture = { world: safeJsonClone(world), session: safeJsonClone(session) };
            const wrongKey = liveModel ? null : await doTurn('wrong_key_travel',
                'I enter the archive.', intents.wrongKeyTravel, () => {
                    setLocation('foyer');
                    session.inventory = [{ id: 'wrong_key', name: 'Wooden key', quantity: 1 }];
                    session.unlockedExits = {};
                    world.locations[0].exits = [{ targetLocationId: 'archive',
                        doorId: 'iron_gate', requiredItem: 'brass_key', lockState: 'locked' }];
                });
            const already = await doTurn('already_there_then_action',
                'I am already in the garden, then wave to Mara.', intents.alreadyThereThenSpeech,
                () => { setLocation('garden'); session.entityStates.mara.location = 'garden'; });
            const invalid = await doTurn('invalid_intent_fail_closed', 'Break the moon.',
                intents.invalidFallback, () => { setLocation('garden'); });
            const conditionalBlock = await doTurn('conditional_block_skips_dependent_action',
                'Try to enter the sealed east gallery; if that succeeds, take the brass key.',
                intents.conditionalBlock, () => { setLocation('foyer'); session.inventory = [];
                    session.entityStates.brass_key ||= {};
                    session.entityStates.brass_key.location = 'foyer';
                    world.locations.find(place => place.id === 'foyer').exits = [{
                        targetLocationId: 'east_gallery', requiredItem: 'sealed_pass', lockState: 'locked' }]; });
            const route = await doTurn('free_multi_leg_route',
                'Go through the hall to the garden.', intents.freeRoute, () => {
                    setLocation('foyer');
                    world.locations.find(place => place.id === 'foyer').exits = [
                        { targetLocationId: 'hall', travelTime: 3 }];
                    world.locations.find(place => place.id === 'hall').exits = [
                        { targetLocationId: 'garden', travelTime: 4 }];
                });
            const fare = await doTurn('typed_fare', 'Take the ferry to the market.',
                intents.paidRoute, () => { setLocation('dock');
                    session.playerStats.coins = 5; });
            const fixedObjectUse = await doTurn('fixed_object_use',
                'I use the lamp.', intents.fixedObjectUse, () => {
                    setLocation('foyer');
                    session.entityStates.wall_lamp = { location: 'foyer',
                        interactableState: 'off' };
                    window.__narrativeReply = 'Die Wandlampe springt an und erhellt den Vorraum.';
                });
            window.__narrativeReply = null;
            const fixedObjectState = safeJsonClone(session.entityStates.wall_lamp);
            const fixedObjectFallback = liveModel ? null : await doTurn('fixed_object_fallback',
                'I use the lamp.', intents.fixedObjectUse, () => {
                    setLocation('foyer');
                    window.__narrativeReply = '{}';
                });
            window.__narrativeReply = null;
            const appearance = await doTurn('appearance_and_activity',
                'I put on the red cloak, then sit by the fire.', intents.appearanceActivity,
                () => { setLocation('market'); session.outfit = ''; });
            if (skipLifecycle) return { results: [key, blocked, already, invalid,
                route, fare, appearance, conditionalBlock], continuation, wrongKey, fixedObjectUse,
                fixedObjectFallback,
                fixedObjectState,
                calls: calls.length,
                projectorFixtures: { key: keyProjectFixture, blocked: blockedProjectFixture },
                pageErrors: [] };
            const beforeReroll = { location: session.playerLocation,
                version: session.worldStateVersion, coins: session.playerStats.coins,
                history: session.history.length, receipts: session.worldTurnReceipts.length,
                text: session.history.at(-1)?.text, calls: calls.length };
            await executeWorldTurn(true);
            world = state.worlds.find(item => item.id === 'resolved_intent_fixture');
            session = getCurrentWorldSession();
            const reroll = { before: beforeReroll, location: session.playerLocation,
                version: session.worldStateVersion, coins: session.playerStats.coins,
                history: session.history.length, receipts: session.worldTurnReceipts.length,
                text: session.history.at(-1)?.text,
                isReroll: session.history.at(-1)?.isReroll,
                latestCall: calls.at(-1)?.response_format?.json_schema?.name || 'narration',
                calls: calls.length };
            const parallelBefore = { version: session.worldStateVersion,
                history: session.history.length, receipts: session.worldTurnReceipts.length };
            if (!liveModel) queue.push(intents.gesture);
            window.__delayNextIntent = true;
            document.getElementById('world-user-input').value = 'Wave once.';
            const firstParallel = executeWorldTurn();
            await new Promise(resolve => setTimeout(resolve, 20));
            const secondParallel = executeWorldTurn();
            await Promise.all([firstParallel, secondParallel]);
            world = state.worlds.find(item => item.id === 'resolved_intent_fixture');
            session = getCurrentWorldSession();
            const parallel = { before: parallelBefore,
                version: session.worldStateVersion, history: session.history.length,
                receipts: session.worldTurnReceipts.length,
                outcomes: session.history.at(-1)?.actionOutcomes?.map(item => item.status),
                calls: calls.length };
            const beforeRollback = { version: session.worldStateVersion,
                history: session.history.length, receipts: session.worldTurnReceipts.length,
                location: session.playerLocation, coins: session.playerStats?.coins };
            const originalCommit = commitWorldMigrationAware;
            commitWorldMigrationAware = async () => { throw new Error('resolved_intent_test_storage_failure'); };
            try {
                if (!liveModel) queue.push(intents.gesture);
                document.getElementById('world-user-input').value = 'Wave once.';
                await executeWorldTurn();
            } finally { commitWorldMigrationAware = originalCommit; }
            world = state.worlds.find(item => item.id === 'resolved_intent_fixture');
            session = getCurrentWorldSession();
            const rollback = { before: beforeRollback,
                after: { version: session.worldStateVersion, history: session.history.length,
                    receipts: session.worldTurnReceipts.length,
                    location: session.playerLocation, coins: session.playerStats?.coins } };
            const falsePastPresence = liveModel ? null : await doTurn('false_past_presence',
                'Mara, are you here?', intents.remoteQuestion, () => {
                    setLocation('foyer');
                    session.entityStates.mara.location = 'garden';
                    const priorDm = [...session.history].reverse().find(item => item.role === 'dm');
                    if (priorDm) priorDm.text = 'Mara steht direkt neben dir im Vorraum.';
                });
            if (falsePastPresence) falsePastPresence.maraLocation =
                session.entityStates.mara.location;
            return { results: [key, blocked, already, invalid, route, fare, appearance, conditionalBlock],
                continuation, wrongKey, fixedObjectUse, fixedObjectFallback,
                fixedObjectState, falsePastPresence, reroll,
                parallel, rollback, calls: calls.length,
                projectorFixtures: { key: keyProjectFixture, blocked: blockedProjectFixture },
                pageErrors: [] };
        }, { bound, intents, liveModel, skipLifecycle, outputLanguage, dialogueOnly, keyOnly, jointOnly, forcedOnly, forcedNoEffect, forcedOther, forcedSuccessInput, multiNpcOnly, jointVariant, doorToggleOnly, doorMatrixOnly, accessRuleOnly,
            generalized, contextualChain, semanticRepair, semanticCupOnly, semanticDirect,
            legacyResolveFirst, lw029, lw029World, lw029Registered, lw029Input, lw09Scene,
            bugfix001007, bugfixWorld, bugfix008, bugfix008Context, bugfix009 });
        if (bugfix008 || bugfix008Context || bugfix009) {
            assert.deepEqual(errors, []);
            const expectedVersion = result.persisted.version;
            await page.reload();
            await page.waitForFunction(version => state.worlds?.some(world =>
                world.id === 'resolved_intent_fixture')
                && getCurrentWorldSession()?.worldStateVersion === version, expectedVersion);
            result.reload = await page.evaluate(async () => {
                const world = state.worlds.find(item => item.id === 'resolved_intent_fixture');
                const session = getCurrentWorldSession();
                const before = { version: session.worldStateVersion,
                    location: session.playerLocation,
                    receiptCount: session.worldTurnReceipts?.length || 0,
                    lastActionResults: safeJsonClone(session.worldTurnReceipts?.at(-1)?.receipt?.action_results || []) };
                const lastUser = session.history.findLast(item => item.role === 'user');
                let rollback;
                let rollbackError = '';
                try { rollback = rollbackWorldTimeline(world, session, lastUser.id, 'delete'); }
                catch (error) { rollbackError = String(error?.message || error); }
                await saveWorldsState({ worldId: world.id });
                const saved = (await HordeDB.get(`worldInstance:${world.id}`))
                    ?.sessions?.find(item => item.id === session.id);
                return { before, after: { version: session.worldStateVersion,
                    location: session.playerLocation,
                    receiptCount: session.worldTurnReceipts?.length || 0 }, audit: rollback?.audit,
                    rollbackError,
                    savedVersion: saved?.worldStateVersion,
                    savedReceiptCount: saved?.worldTurnReceipts?.length || 0 };
            });
            fs.writeFileSync(path.join(outputRoot,
                bugfix009 ? `gameplay-bugfix-009-${liveModel ? 'live' : 'fixture'}.json`
                    : `gameplay-bugfix-008${bugfix008Context ? '-context' : ''}-${liveModel ? 'live' : 'fixture'}.json`),
            JSON.stringify(result, null, 2));
            console.log(JSON.stringify(result.results.map(turn => ({ name: turn.name,
                error: turn.error, status: turn.status, text: turn.text,
                versionDelta: turn.versionDelta, actionResults: turn.receipt?.action_results,
                intent: turn.callAudit?.resolvedIntentRaw,
                binding: turn.callAudit?.bindingTransport,
                fallback: turn.callAudit?.safeWorldFallback })), null, 2));
            assert.ok(result.results.every(turn => !turn.error), 'all browser turns complete');
            if (bugfix009) {
                assert.equal(result.results.length, 4);
                assert.deepEqual(result.results.map(turn => turn.receipt?.action_results?.length),
                    [3, 3, 2, 2]);
                assert.ok(result.results.every(turn => turn.versionDelta === 1
                    && turn.callAudit?.resolvedIntentValidation?.accepted
                    && turn.debug?.commitStatus === 'committed'
                    && !/Du erreichst|keine unterstützte Weltoperation/u.test(turn.text)));
                assert.ok(result.results.every(turn => (turn.debug?.intent?.steps || [])
                    .every(step => step.kind === 'interaction' && step.operation === 'interact')));
                assert.ok(result.results.every(turn => (turn.debug?.intent?.steps || [])
                    .every(step => step.target_id === 'ent_linda')));
                assert.ok(result.results.every(turn => turn.debug?.intent?.steps?.some(step =>
                    step.target_ids?.includes('scene_table'))));
                if (!liveModel) {
                    assert.ok(result.results.every(turn => !(turn.receipt?.confirmed_effects || []).length
                        && !(turn.receipt?.events || []).some(event => event.status === 'completed')));
                    assert.deepEqual(result.results[2].receipt.action_results.map(action =>
                        action.outcome), ['failed', 'skipped']);
                    assert.equal(result.results[2].text, 'Linda entzieht sich dem Zugriff.');
                    assert.equal(result.results[3].text, 'Linda entzieht sich dem Zugriff.');
                    assert.equal(result.results[3].callAudit.narrationDeduped, 1);
                }
                assert.ok(result.results.every(turn => turn.callAudit?.resolvedIntentRepair?.attempts
                    === (turn.callAudit?.resolvedIntentRepairHistory?.length || 0)
                    || !turn.callAudit?.resolvedIntentRepair));
                assert.equal(result.reload.audit.consistency, 'restored');
                assert.equal(result.reload.before.version, 4);
                assert.equal(result.reload.after.version, 3);
                assert.equal(result.reload.savedVersion, 3);
                console.log('PASS Bugfix 009 browser assertions; closing context');
                await page.close();
                await context.close();
                return;
            }
            assert.equal(result.results.length, 8);
            if (bugfix008Context) {
                assert.deepEqual(result.results.map(turn => turn.receipt?.action_results?.length),
                    [1, 1, 1, 1, 1, 1, 1, 2]);
                assert.ok(result.results.every(turn => turn.versionDelta === 1
                    && turn.receipt?.confirmed_effects?.length === 0
                    && turn.receipt?.entity_updates?.length === 0
                    && Object.keys(turn.receipt?.state_updates || {}).length === 0));
                assert.ok(result.results.every(turn => turn.callAudit?.resolvedIntentValidation?.accepted
                    && turn.audit?.informational === turn.receipt?.action_results?.length
                    && turn.debug?.commitStatus === 'committed'
                    && turn.directorDebugText.includes('action_results')));
                assert.deepEqual(result.results.map(turn => (turn.debug?.intent?.steps || [])
                    .filter(step => step.kind === 'observation')
                    .map(step => step.target_id || step.target_ids?.[0] || '(room)')),
                [['mara'], ['mara'], ['mara'], ['mara'], ['wagon'], ['(room)'],
                    ['mara'], ['door', 'window']]);
                assert.ok(result.results.every(turn => !/bleibt offen|keine sichtbare Veränderung/u.test(turn.text)));
                assert.match(result.results[3].text, /Jacke/u);
                assert.match(result.results[4].text, /beschädigten Rad/u);
                assert.match(result.results[5].text, /Raum/u);
                assert.match(result.results[7].text, /Fenster/u);
                assert.equal(result.reload.audit.consistency, 'restored');
                assert.equal(result.reload.before.version, 8);
                assert.equal(result.reload.after.version, 7);
                assert.equal(result.reload.savedVersion, 7);
                assert.equal(result.reload.savedReceiptCount, 7);
                console.log('PASS Bugfix 008 context browser assertions; closing context');
                await page.close();
                await context.close();
                return;
            }
            assert.deepEqual(result.results.map(turn => turn.receipt?.action_results?.length),
                [1, 1, 1, 1, 1, 2, 2, 1]);
            assert.ok(result.results.every(turn => turn.versionDelta === 1
                && turn.receipt?.confirmed_effects?.length === 0
                && turn.receipt?.entity_updates?.length === 0
                && Object.keys(turn.receipt?.state_updates || {}).length === 0));
            assert.ok(result.results.every(turn => !/Daraus ergibt sich hier keine sichtbare Veränderung|Nothing visibly changes here/u.test(turn.text)));
            assert.match(result.results[0].text, /Jacke/u);
            assert.match(result.results[2].text, /liest ein Buch/u);
            assert.match(result.results[3].text, /Holztisch/u);
            assert.match(result.results[4].text, /Raum/u);
            assert.match(result.results[5].text, /Jacke/u);
            assert.match(result.results[6].text, /Tisch[\s\S]*Fenster/u);
            assert.match(result.results[7].text, /geschlossen/u);
            assert.deepEqual(result.results.map(turn => turn.callAudit?.resolvedIntentRaw?.map(step => step.kind)),
                [['observation'], ['observation'], ['observation'], ['observation'],
                    ['observation'], ['speech', 'observation'], ['observation', 'observation'], ['observation']]);
            assert.deepEqual(result.results.map(turn => (turn.debug?.intent?.steps || [])
                .filter(step => step.kind === 'observation')
                .map(step => step.target_id || step.target_ids?.[0] || '(room)')),
            [['mara'], ['mara'], ['mara'], ['table'], ['(room)'], ['mara'],
                ['table', 'window'], ['door']]);
            assert.ok(result.results.every(turn => turn.debug?.commitStatus === 'committed'
                && turn.directorDebugText.includes('action_results')));
            assert.equal(result.reload.audit.consistency, 'restored');
            assert.equal(result.reload.before.version, 8);
            assert.equal(result.reload.after.version, 7);
            assert.equal(result.reload.before.receiptCount, 8);
            assert.equal(result.reload.before.lastActionResults.length, 1);
            assert.equal(result.reload.after.receiptCount, 7);
            assert.equal(result.reload.savedVersion, result.reload.after.version);
            assert.equal(result.reload.savedReceiptCount, 7);
            console.log('PASS Bugfix 008 browser assertions; closing context');
            await page.close();
            await context.close();
            console.log('PASS Bugfix 008 browser context closed');
            return;
        }
        if (bugfix001007) {
            assert.deepEqual(errors, []);
            assert.ok(result.results.every(turn => !turn.error
                && turn.status?.every(status => status === 'succeeded')),
            JSON.stringify(result.results.map(turn => ({ name: turn.name,
                error: turn.error, status: turn.status }))));
            assert.equal(result.persisted.version, 4);
            await page.reload();
            await page.waitForFunction(() => state.worlds?.some(world =>
                world.id === 'resolved_intent_fixture') && getCurrentWorldSession()?.worldStateVersion === 4);
            result.reload = await page.evaluate(async () => {
                const world = state.worlds.find(item => item.id === 'resolved_intent_fixture');
                const session = getCurrentWorldSession();
                const before = { version: session.worldStateVersion,
                    inventory: safeJsonClone(session.inventory),
                    location: session.playerLocation };
                const lastUser = session.history.findLast(item => item.role === 'user');
                const rollback = rollbackWorldTimeline(world, session, lastUser.id, 'delete');
                await saveWorldsState({ worldId: world.id });
                const saved = (await HordeDB.get(`worldInstance:${world.id}`))
                    ?.sessions?.find(item => item.id === session.id);
                return { before, after: { version: session.worldStateVersion,
                    inventory: safeJsonClone(session.inventory),
                    location: session.playerLocation },
                    audit: rollback.audit, savedVersion: saved?.worldStateVersion };
            });
            assert.equal(result.reload.after.version, 3);
            assert.equal(result.reload.savedVersion, 3);
            assert.equal(result.reload.audit.consistency, 'restored');
            const file = path.join(outputRoot, `gameplay-bugfix-001-007-${liveModel ? 'live' : 'fixture'}.json`);
            fs.writeFileSync(file, JSON.stringify(result, null, 2));
            console.log(JSON.stringify(result.results.map(turn => ({ name: turn.name,
                error: turn.error, status: turn.status, inventory: turn.inventory,
                text: turn.text, versionDelta: turn.versionDelta,
                narration: turn.callAudit?.resolvedIntentNarration,
                binding: turn.callAudit?.bindingTransport })), null, 2));
            await context.close();
            return;
        }
        if (multiNpcOnly) {
            assert.equal(result.multiNpcOnly.turn.error, '');
            assert.equal(result.multiNpcOnly.player, 'archive');
            assert.equal(result.multiNpcOnly.mara, 'archive');
            assert.equal(result.multiNpcOnly.jonas, 'foyer');
            assert.equal(result.multiNpcOnly.doorOpen, true);
            console.log('PASS multiple NPC decisions preserve separate positions');
            await context.close();
            return;
        }
        if (forcedOnly) {
            const persisted = await page.evaluate(async () => {
                const current = getCurrentWorldSession();
                const saved = (await HordeDB.get('worldInstance:resolved_intent_fixture'))
                    ?.sessions?.find(item => item.id === current.id);
                return { player: saved?.playerLocation,
                    mara: saved?.entityStates?.mara?.location,
                    doorOpen: saved?.unlockedExits?.iron_gate === true };
            });
            result.forcedOnly.persisted = persisted;
            if (liveModel) {
                const file = path.join(outputRoot,
                    `world_resolved_intent_live_forced-${bound ? 'bound' : 'local'}.json`);
                fs.writeFileSync(file, JSON.stringify({ model: liveModel, bound,
                    result: result.forcedOnly }, null, 2));
                console.log(JSON.stringify({ attempt: {
                    error: result.forcedOnly.attempt.error,
                    status: result.forcedOnly.attempt.status,
                    state: result.forcedOnly.resistedState,
                    effects: result.forcedOnly.attempt.receipt?.confirmed_effects,
                    text: result.forcedOnly.attempt.text }, success: {
                    error: result.forcedOnly.success.error,
                    status: result.forcedOnly.success.status,
                    state: result.forcedOnly.successState,
                    persisted,
                    effects: result.forcedOnly.success.receipt?.confirmed_effects,
                    text: result.forcedOnly.success.text } }, null, 2));
                await context.close();
                return;
            }
            assert.equal(result.forcedOnly.attempt.error, '');
            assert.deepEqual(result.forcedOnly.resistedState,
                { player: 'foyer', mara: 'foyer', doorOpen: false });
            assert.equal(result.forcedOnly.attempt.receipt?.confirmed_effects
                ?.some(effect => effect.type === 'actor_move'), false);
            assert.equal(result.forcedOnly.success.error, '');
            assert.deepEqual(result.forcedOnly.successState,
                { player: 'archive', mara: 'archive', doorOpen: false });
            assert(result.forcedOnly.success.receipt?.confirmed_effects
                ?.some(effect => effect.type === 'actor_move'
                    && effect.payload?.companion_ids?.includes('mara')));
            assert.deepEqual(persisted, result.forcedOnly.successState);
            console.log('PASS forced transport resisted and successful outcomes');
            await context.close();
            return;
        }
        if (jointOnly) {
            assert.deepEqual(errors, []);
            const file = path.join(outputRoot,
                `world_resolved_intent_live_joint-${bound ? 'bound' : 'local'}${jointVariant ? `-${jointVariant}` : ''}.json`);
            fs.writeFileSync(file, JSON.stringify({ model: liveModel || null,
                bound, result: result.jointOnly }, null, 2));
            console.log(JSON.stringify({ status: result.jointOnly.turn.status,
                error: result.jointOnly.turn.error,
                positions: { player: result.jointOnly.playerLocation,
                    mara: result.jointOnly.maraLocation,
                    jonas: result.jointOnly.jonasLocation },
                doorOpen: result.jointOnly.doorOpen,
                effects: result.jointOnly.turn.receipt?.confirmed_effects,
                text: result.jointOnly.turn.text }, null, 2));
            if (!jointVariant || jointVariant === 'de') {
                assert.equal(result.jointOnly.turn.error, '');
                assert.equal(result.jointOnly.playerLocation, 'archive');
                assert.equal(result.jointOnly.maraLocation, 'archive');
                assert.equal(result.jointOnly.jonasLocation, 'foyer');
                assert.equal(result.jointOnly.doorState, 'locked');
            } else if (jointVariant === 'refusal') {
                assert.equal(result.jointOnly.turn.error, '');
                assert.equal(result.jointOnly.playerLocation, 'archive');
                assert.equal(result.jointOnly.maraLocation, 'foyer');
                assert.equal(result.jointOnly.jonasLocation, 'foyer');
                assert.equal(result.jointOnly.doorState, 'locked');
                assert.equal(result.jointOnly.turn.receipt?.confirmed_effects
                    ?.some(effect => effect.type === 'actor_move'
                        && effect.payload?.companion_ids?.includes('mara')), false);
            } else if (jointVariant === 'no_key') {
                assert.equal(result.jointOnly.turn.error, '');
                assert.equal(result.jointOnly.playerLocation, 'foyer');
                assert.equal(result.jointOnly.maraLocation, 'foyer');
                assert.equal(result.jointOnly.jonasLocation, 'foyer');
                assert.equal(result.jointOnly.doorOpen, false);
            }
            const persisted = await page.evaluate(async () => {
                const current = getCurrentWorldSession();
                const saved = (await HordeDB.get('worldInstance:resolved_intent_fixture'))
                    ?.sessions?.find(item => item.id === current.id);
                return { player: saved?.playerLocation,
                    mara: saved?.entityStates?.mara?.location,
                    jonas: saved?.entityStates?.jonas?.location,
                    doorOpen: saved?.unlockedExits?.iron_gate === true,
                    doorState: saved?.unlockedExits?.iron_gate };
            });
            assert.deepEqual(persisted, { player: result.jointOnly.playerLocation,
                mara: result.jointOnly.maraLocation,
                jonas: result.jointOnly.jonasLocation,
                doorOpen: result.jointOnly.doorOpen,
                doorState: result.jointOnly.doorState });
            await context.close();
            return;
        }
        if (doorToggleOnly) {
            assert.deepEqual(errors, []);
            assert.equal(result.doorToggle.off.error, '');
            assert.deepEqual(result.doorToggle.offState, { location: 'archive', doorOpen: false });
            assert.deepEqual(result.doorToggle.onState, { location: 'foyer', doorOpen: false });
            assert.equal(result.doorToggle.closed.error, '');
            assert.deepEqual(result.doorToggle.closedState, { location: 'archive', doorOpen: true });
            assert.deepEqual(result.doorToggle.relockedState, { location: 'foyer', doorState: 'locked' });
            console.log(`PASS Door & Access toggle (${bound ? 'server-bound' : 'local'}): disabled passage, retained lock, closed passage opens, relock blocks`);
            await context.close();
            return;
        }
        if (doorMatrixOnly) {
            assert.deepEqual(errors, []);
            for (const row of result.doorMatrix) {
                assert.equal(row.error, '', JSON.stringify(row));
                const passage = !['locked', 'sealed'].includes(row.doorState)
                    || row.key === 'right';
                assert.equal(row.location, passage ? 'archive' : 'foyer', JSON.stringify(row));
                assert.equal(row.afterDoor, ['locked', 'sealed'].includes(row.doorState)
                    ? 'locked' : true, JSON.stringify(row));
                assert.equal(row.violations, passage && row.denied ? 1 : 0,
                    JSON.stringify(row));
            }
            for (const row of result.passagePreferences) {
                assert.equal(row.error, '', JSON.stringify(row));
                assert.equal(row.location, 'archive', JSON.stringify(row));
                assert.equal(row.state, row.expected, JSON.stringify(row));
            }
            assert.equal(result.reverse.error, '');
            assert.deepEqual(result.reverse.state, { location: 'foyer', doorOpen: false,
                sourceDoorId: 'iron_gate', reverseDoorId: 'iron_gate' });
            assert.deepEqual(result.close, { error: '', state: 'closed' });
            assert.deepEqual(result.lock, { error: '', state: 'locked' });
            assert.deepEqual(result.sealedOpen, { error: '', location: 'foyer',
                doorOpen: true, routeBlocked: false });
            assert.deepEqual(result.sealedOnly, [
                { key: 'none', error: '', location: 'foyer', doorState: undefined },
                { key: 'right', error: '', location: 'archive', doorState: 'locked' }
            ]);
            assert.deepEqual(result.sealedExplicit, [
                { key: 'none', error: '', location: 'foyer', doorState: undefined },
                { key: 'right', error: '', location: 'foyer', doorState: true }
            ]);
            console.log(`PASS Door & Access matrix (${bound ? 'server-bound' : 'local'}): ${result.doorMatrix.length} combinations, reverse passage, close and lock`);
            await context.close();
            return;
        }
        if (accessRuleOnly) {
            assert.deepEqual(errors, []);
            assert.equal(result.accessRule.turn.setup.verdict.permission.allowed, false);
            assert.equal(result.accessRule.turn.error, '');
            assert.equal(result.accessRule.location, 'archive');
            assert.equal(result.accessRule.violations.length, 1);
            assert.equal(result.accessRule.violations[0].actor_id, 'player');
            console.log(`PASS restricted but physically open entry (${bound ? 'server-bound' : 'local'})`);
            await context.close();
            return;
        }
        if (keyOnly) {
            assert.deepEqual(errors, []);
            const file = path.join(outputRoot,
                `world_resolved_intent_live_key-${bound ? 'bound' : 'local'}.json`);
            fs.writeFileSync(file, JSON.stringify({ model: liveModel || null,
                bound, result: result.keyOnly }, null, 2));
            console.log(JSON.stringify({ status: result.keyOnly.status,
                error: result.keyOnly.error, location: result.keyOnly.location,
                intent: result.keyOnly.debug?.intent,
                effects: result.keyOnly.receipt?.confirmed_effects,
                text: result.keyOnly.text }, null, 2));
            assert.equal(result.keyOnly.error, '');
            assert.equal(result.keyOnly.location, 'archive');
            assert.match(result.keyOnly.text, /(?:verriegelt|verschlossen|locked|locks again)/i,
                'the final scene must account for the confirmed re-lock');
            await context.close();
            return;
        }
        if (dialogueOnly) {
            assert.deepEqual(errors, []);
            const file = path.join(outputRoot,
                `world_resolved_intent_live_dialogue-${outputLanguage}-${bound ? 'bound' : 'local'}${lw09Scene ? `-${lw09Scene}` : ''}.json`);
            fs.writeFileSync(file, JSON.stringify({ model: liveModel || null,
                language: outputLanguage, bound, result: result.dialogue }, null, 2));
            console.log(JSON.stringify({ language: outputLanguage, bound,
                first: { status: result.dialogue.first.status,
                    error: result.dialogue.first.error,
                    intent: result.dialogue.first.debug?.intent,
                    text: result.dialogue.first.text },
                continuation: { status: result.dialogue.continuation.status,
                    error: result.dialogue.continuation.error,
                    intent: result.dialogue.continuation.debug?.intent,
                    text: result.dialogue.continuation.text },
                positions: { mara: result.dialogue.maraLocation,
                    player: result.dialogue.playerLocation },
                locationStates: lw09Scene ? result.dialogue.locationStates : undefined }, null, 2));
            assert.equal(result.dialogue.first.error, '');
            assert.equal(result.dialogue.continuation.error, '');
            if (lw09Scene) {
                assert.equal(result.dialogue.playerLocation, lw09Scene);
                assert.equal(result.dialogue.maraLocation, lw09Scene);
                assert(!Object.values(result.dialogue.locationStates || {}).some(state =>
                    'danger' in state || 'prosperity' in state));
            }
            assert.equal(result.dialogue.continuation.debug?.intent?.steps?.[0]?.kind,
                'speech', 'the short follow-up must address the current NPC');
            assert(!result.dialogue.continuation.receipt?.events?.some(event =>
                event.actor_id === 'player' && event.type === 'activity'));
            if (outputLanguage === 'en') assert(!/\bsagt\b/u.test(result.dialogue.continuation.text));
            if (lw09Scene) {
                await page.evaluate(async () => {
                    await saveWorldsState({ worldId: 'resolved_intent_fixture' });
                    await saveState();
                });
                await page.reload({ waitUntil: 'domcontentloaded' });
                await page.waitForFunction(() => state.worlds.some(world =>
                    world.id === 'resolved_intent_fixture')
                    && state.worldInstances?.resolved_intent_fixture?.sessions?.length);
                const restored = await page.evaluate(scene => {
                    const instance = state.worldInstances.resolved_intent_fixture;
                    const session = instance.sessions.find(item =>
                        item.id === instance.activeSessionId) || instance.sessions[0];
                    return { player: session.playerLocation,
                        mara: session.entityStates?.mara?.location,
                        conditions: session.locationStates?.[scene]?.conditions || [],
                        metrics: Object.values(session.locationStates || {}).some(state =>
                            'danger' in state || 'prosperity' in state),
                        history: session.history?.length || 0 };
                }, lw09Scene);
                assert.equal(restored.player, lw09Scene);
                assert.equal(restored.mara, lw09Scene);
                assert.equal(restored.metrics, false);
                assert(restored.history >= 2);
                if (lw09Scene === 'cell')
                    assert(restored.conditions.some(condition => /smoke/i.test(condition.label)));
                console.log('LW-09 live save/reload:', JSON.stringify(restored));
            }
            await context.close();
            return;
        }
        if (lw029) {
            assert.deepEqual(errors, []);
            const test = result.lw029;
            const debug = test.turn.debug || {};
            console.log(JSON.stringify({ bound, registered: lw029Registered,
                language: outputLanguage, input: lw029Input,
                references: test.userPrompt?.slice(0, 1300),
                responses: test.responses,
                turn: { status: test.turn.status, error: test.turn.error,
                    text: test.turn.text, callKinds: test.turn.callKinds,
                    intent: debug.intent, intentValidation: debug.intentValidation,
                    audit: debug.audit && { accepted: debug.audit.accepted,
                        rejected: debug.audit.rejected },
                    callAudit: { resolvedIntentRepair: test.turn.callAudit?.resolvedIntentRepair,
                        objectResolutions: test.turn.callAudit?.objectResolutions,
                        resolvedIntentValidation: test.turn.callAudit?.resolvedIntentValidation,
                        calls: test.turn.callAudit?.calls?.map(call => ({ kind: call.kind,
                            outcome: call.outcome })) },
                    effects: test.turn.receipt?.confirmed_effects?.map(effect => ({
                        type: effect.type, result: effect.result,
                        resolved_item_id: effect.resolved_item_id,
                        payload: effect.payload })) },
                entities: test.entities.map(entity => ({ id: entity.id,
                    name: entity.name, type: entity.type, splitFromId: entity.splitFromId })),
                entityStates: Object.fromEntries(Object.entries(test.entityStates)
                    .filter(([id]) => !id.startsWith('npc_') && id !== 'player')) }, null, 2));
            if (lw029Assert) {
                assert.deepEqual(test.turn.status, ['succeeded', 'succeeded']);
                const transfers = test.turn.receipt?.confirmed_effects
                    ?.filter(effect => effect.type === 'item_transfer') || [];
                assert.equal(transfers.length, 2);
                assert.equal(transfers[0].result, 'changed');
                assert.equal(transfers[1].result, 'changed');
                const movedId = transfers[1].resolved_item_id;
                assert(movedId && test.entities.some(entity => entity.id === movedId));
                const savedPosition = test.entityStates[movedId];
                assert(savedPosition?.anchorId && savedPosition.location === 'loc_kueche');
                await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
                await page.waitForFunction(() => getCurrentWorldSession()
                    ?.worldTurnReceipts?.length >= 1);
                const reloaded = await page.evaluate(id => {
                    const session = getCurrentWorldSession();
                    const world = state.worlds.find(item => item.id === state.activeWorldId);
                    return { state: session.entityStates?.[id],
                        instances: (world?.entities || []).filter(entity => entity.id === id).length };
                }, movedId);
                assert.deepEqual(reloaded.state, savedPosition);
                assert.equal(reloaded.instances, 1);
                console.log(`PASS LW-029 real Gemma ${lw029Registered ? 'registered' : 'prose-only'} ${bound ? 'server' : 'local'} ${outputLanguage}: two confirmed transfers and stable reload`);
            }
            await context.close();
            return;
        }
        if (process.env.HORDE_RESOLVED_RESULT_PATH)
            fs.writeFileSync(path.resolve(process.env.HORDE_RESOLVED_RESULT_PATH),
                JSON.stringify({ model: liveModel || null, bound, result }, null, 2));
        if (liveModel) {
            const suffix = `${liveModel.replace(/[^a-z0-9]+/giu, '_').toLowerCase()}-${bound ? 'server_bound' : 'local_bind'}`;
            fs.writeFileSync(path.join(outputRoot,
                `world_resolved_intent_browser_live-${suffix}.json`),
            JSON.stringify({ model: liveModel, bound, result }, null, 2));
        }
        assert.deepEqual(errors, []);
        if (semanticRepair) {
            for (const { turn, state, stock, placed } of result.semanticRepair.repaired) {
                assert.deepEqual(turn.status, ['succeeded', 'succeeded'], JSON.stringify(turn));
                assert.equal(turn.receipt?.confirmed_effects?.filter(effect =>
                    effect.type === 'item_transfer').length, 2, JSON.stringify(turn));
                if (stock) {
                    assert.equal(state.quantity, 2, JSON.stringify(state));
                    assert.equal(state.anchorId, 'table', JSON.stringify(state));
                    assert.equal(placed.length, 1, JSON.stringify(placed));
                    assert.equal(placed[0].state.anchorId, 'sideboard', JSON.stringify(placed));
                    assert.equal(placed[0].state.spatialRelation, 'on', JSON.stringify(placed));
                    assert.equal(turn.receipt.confirmed_effects[1].resolved_item_id,
                        placed[0].id, JSON.stringify(turn.receipt.confirmed_effects));
                } else assert.equal(state.anchorId, 'wooden_stand', JSON.stringify(state));
                const interpretationCalls = turn.callKinds.filter(kind =>
                    kind === 'resolved_intent_v1').length;
                if (semanticDirect) assert(interpretationCalls >= 1 && interpretationCalls <= 3);
                else assert(interpretationCalls >= 2 && interpretationCalls <= 3);
                if (legacyResolveFirst) {
                    assert.equal(turn.debug?.pathConfig?.savedResolveFirst, false);
                    assert.equal(turn.debug?.pathConfig?.resolveFirst, true);
                    assert(!turn.callKinds.includes('scene_draft_v3'),
                        'Legacy setting bypassed canonical intent execution');
                }
            }
            if (!liveModel) {
                assert.deepEqual(result.semanticRepair.unsupported.receipt?.confirmed_effects, []);
                assert.equal(result.semanticRepair.unsupported.debug?.intentValidation?.accepted, false);
                if (bound) {
                    const denied = result.semanticRepair.disabledInventory;
                    assert(denied.receipt?.confirmed_effects?.some(effect =>
                        effect.type === 'item_transfer'));
                    assert.equal(denied.receipt?.action_resolution?.status, 'resolved');
                    assert.equal(denied.receipt?.action_results?.[0]?.outcome, 'succeeded');
                    assert.notDeepEqual(denied.itemAfter, denied.itemBefore);
                    assert.notDeepEqual(denied.inventory, denied.inventoryBefore);
                }
            }
            const stockTurn = result.semanticRepair.repaired.find(entry => entry.stock);
            if (stockTurn) {
                await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
                await page.waitForFunction(() => getCurrentWorldSession()?.worldTurnReceipts?.length >= 1);
                const persisted = await page.evaluate(() => {
                    const world = state.worlds.find(item => item.id === 'resolved_intent_fixture');
                    const session = getCurrentWorldSession();
                    const split = world.entities.find(entity => entity.splitFromId === 'cups');
                    return { stock: session.entityStates.cups,
                        splitId: split?.id, splitState: session.entityStates[split?.id] };
                });
                assert.equal(persisted.stock.quantity, 2);
                assert.equal(persisted.splitId, stockTurn.placed[0].id);
                assert.equal(persisted.splitState.anchorId, 'sideboard');
                assert.equal(persisted.splitState.spatialRelation, 'on');
            }
            console.log(`PASS semantic intent repair (${bound ? 'server' : 'local'} binding): ${semanticCupOnly ? 'original cup request' : 'DE/EN compound transfers and cup request'}${liveModel ? semanticDirect ? ' with direct real model' : ' with real model repair' : ' plus unsupported operation'}`);
            return;
        }
        if (contextualChain) {
            assert.deepEqual(result.contextual.turn.status, ['succeeded', 'succeeded'],
                JSON.stringify(result.contextual));
            assert.deepEqual(result.contextual.sameStep.status, ['succeeded'],
                JSON.stringify(result.contextual));
            assert.deepEqual(result.contextual.reused.status, ['succeeded'],
                JSON.stringify(result.contextual));
            assert.equal(result.contextual.objects.length, 4, JSON.stringify(result.contextual));
            assert.equal(result.contextual.objects.find(item => item.name === 'brass lever')
                ?.state.interactableState, 'open');
            assert.equal(result.contextual.objects.find(item => item.name === 'ceramic tile')
                ?.state.anchorId, 'bench');
            assert.equal(result.contextual.objects.find(item => item.name === 'silver token')
                ?.state.anchorId, result.contextual.objects.find(item =>
                    item.name === 'stone plinth')?.id);
            assert.equal(result.contextual.remainingAssessments, 0);
            await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
            await page.waitForFunction(() => getCurrentWorldSession()?.worldTurnReceipts?.length >= 3);
            const persisted = await page.evaluate(() => {
                const world = state.worlds.find(item => item.id === 'resolved_intent_fixture');
                const session = getCurrentWorldSession();
                return (world?.entities || []).filter(item => item.contextualOrigin)
                    .map(item => ({ id: item.id, name: item.name,
                        state: session.entityStates?.[item.id] }));
            });
            assert.deepEqual(persisted, result.contextual.objects);
            console.log('PASS contextual browser turns: compound actions, multiple references, reuse, save/reload');
            return;
        }
        if (generalized) {
            assert.equal(result.generalized, true);
            assert.equal(result.results.length, 8);
            console.log(`PASS generalized multilingual browser workflows (${bound ? 'server binding' : 'local binding'}): ${result.cases} cases`);
            return;
        }
        assert.equal(result.results.length, 8);
        const [key, blocked, already, invalid, route, fare, appearance, conditionalBlock] = result.results;
        assert.equal(key.location, 'archive', JSON.stringify(key));
        assert(key.inventory.some(item => item === 'Brass key'
            || item?.id === 'brass_key' || item?.name === 'Brass key'),
            JSON.stringify(key.inventory));
        assert(key.status.includes('succeeded'));
        assert.equal(key.callKinds.filter(kind => kind === 'resolved_intent_v1').length, 1);
        assert.equal(key.debug?.calls?.filter(call =>
            call.kind === 'resolvedIntentNarration').length, 1);
        assert(key.receipt?.events?.some(event => event.type === 'inventory'));
        assert(key.receipt?.confirmed_effects?.some(effect => effect.type === 'actor_move'));
        assert(key.receipt?.speech_attributions?.some(item =>
            item.speaker === 'player' && item.listeners?.includes('mara')),
        JSON.stringify(key.receipt?.speech_attributions));
        assert.match(key.directorText, /action succeeded/u);
        if (result.continuation) {
            assert.equal(result.continuation.debug?.intent?.steps?.[0]?.kind, 'speech');
            assert(result.continuation.receipt?.speech_attributions?.some(item =>
                item.speaker === 'player' && item.listeners?.includes('mara')),
            JSON.stringify({ receipt: result.continuation.receipt,
                debug: result.continuation.debug?.intent,
                audit: result.continuation.callAudit,
                text: result.continuation.text }).slice(0, 6000));
            assert(!result.continuation.receipt?.events?.some(event =>
                event.actor_id === 'player' && event.type === 'activity'));
        }
        assert(blocked.status.includes('blocked') && blocked.status.includes('succeeded'),
            JSON.stringify(blocked));
        assert.equal(blocked.location, 'foyer');
        assert.match(blocked.directorText, /action partial/u);
        if (result.wrongKey) {
            assert.equal(result.wrongKey.location, 'foyer');
            assert(!result.wrongKey.receipt?.confirmed_effects?.some(effect =>
                effect.type === 'actor_move' && effect.result === 'changed'));
        }
        assert(liveModel ? already.status.includes('succeeded')
            : already.status.includes('already_satisfied') && already.status.includes('succeeded'),
        JSON.stringify(already));
        assert.equal(already.location, 'garden');
        assert.equal(invalid.versionDelta, 1, JSON.stringify(invalid));
        assert.equal(invalid.historyDelta, 2, JSON.stringify(invalid));
        assert.equal(invalid.error, '', JSON.stringify(invalid));
        assert.deepEqual(invalid.receipt?.action_results?.map(item => item.outcome),
            ['unresolved'], JSON.stringify(invalid));
        assert.deepEqual(invalid.receipt?.confirmed_effects, [], JSON.stringify(invalid));
        assert.equal(invalid.location, 'garden');
        assert.equal(invalid.callKinds.length, 1);
        assert.equal(invalid.debug.intentValidation.accepted, false);
        assert.equal(invalid.turnCountDelta, 0,
            `an unresolved intent must not advance the turn clock: ${JSON.stringify({
                delta: invalid.turnCountDelta, callAudit: invalid.callAudit,
                receipt: invalid.receipt?.action_results })}`);
        assert.equal(invalid.worldMinuteDelta, 0,
            'an unresolved intent must not run a background simulation tick');
        assert.equal(invalid.receipt?.action_results?.[0]?.outcome, 'unresolved');
        assert.match(invalid.directorText, /action unresolved/u);
        assert.match(invalid.directorDebugText, /action unresolved/u);
        assert.equal(route.location, 'garden', JSON.stringify(route));
        assert(route.receipt?.confirmed_effects?.filter(effect => effect.type === 'actor_move').length >= 2,
            JSON.stringify(route.receipt?.confirmed_effects));
        assert.equal(fare.location, 'market', JSON.stringify(fare));
        assert.equal(fare.coins, 2, JSON.stringify(fare));
        assert.equal(fare.fareLedger.length, 1, JSON.stringify(fare));
        assert.equal(appearance.outfit, 'red cloak', JSON.stringify(appearance));
        assert.equal(result.fixedObjectState.interactableState, 'on');
        assert(result.fixedObjectUse.receipt?.confirmed_effects?.some(effect =>
            effect.type === 'interactable_transition' && effect.result === 'changed'));
        if (liveModel) assert(result.fixedObjectUse.text && result.fixedObjectUse.text.length > 10);
        else assert.match(result.fixedObjectUse.text, /Wandlampe springt an/u);
        assert(!/ohne ihn aufzunehmen/u.test(result.fixedObjectUse.text));
        if (result.fixedObjectFallback) {
            assert(result.fixedObjectFallback.receipt?.confirmed_effects?.some(effect =>
                effect.type === 'interactable_transition' && effect.result === 'changed'));
            assert.match(result.fixedObjectFallback.text, /schaltest .* aus/u);
        }
        assert(appearance.receipt?.events?.some(event => event.type === 'outfit'
            && event.outfit === 'red cloak' && event.status === 'completed'),
        JSON.stringify(appearance.receipt?.events));
        assert(appearance.receipt?.events?.some(event => event.type === 'activity'
            && event.activity === 'sit by the fire' && event.status === 'completed'),
        JSON.stringify(appearance.receipt?.events));
        if (outputLanguage === 'en') assert.match(appearance.text, /\bYou\b/u,
            'the World narrative must use its configured English language');
        assert.deepEqual(conditionalBlock.status, ['blocked', 'skipped'],
            JSON.stringify(conditionalBlock));
        assert.equal(conditionalBlock.inventory.length, 0, JSON.stringify(conditionalBlock));
        if (skipLifecycle) {
            if (liveModel) fs.writeFileSync(path.join(outputRoot,
                `world_resolved_intent_browser_live-${liveModel.replace(/[^a-z0-9]+/giu, '_').toLowerCase()}-${bound ? 'server_bound' : 'local_bind'}-${outputLanguage}-actions.json`),
            JSON.stringify({ model: liveModel, bound, passed: true,
                calls: result.calls, results: result.results }, null, 2));
            console.log(`PASS live ResolvedIntent action matrix (${bound ? 'server-bound' : 'local-bind'}, ${liveModel || 'fixture'}): eight compound actions`);
            await context.close();
            return;
        }
        assert.equal(result.reroll.location, result.reroll.before.location);
        assert.equal(result.reroll.version, result.reroll.before.version);
        assert.equal(result.reroll.coins, result.reroll.before.coins);
        assert.equal(result.reroll.history, result.reroll.before.history);
        assert.equal(result.reroll.receipts, result.reroll.before.receipts);
        assert.equal(result.reroll.isReroll, true);
        assert.equal(result.reroll.latestCall, 'narration');
        assert.equal(result.parallel.version, result.parallel.before.version + 1);
        assert.equal(result.parallel.history, result.parallel.before.history + 2);
        assert.equal(result.parallel.receipts, result.parallel.before.receipts + 1);
        assert.deepEqual(result.parallel.outcomes, ['succeeded']);
        assert.equal(result.rollback.after.version, result.rollback.before.version);
        assert.equal(result.rollback.after.history, result.rollback.before.history);
        assert.equal(result.rollback.after.receipts, result.rollback.before.receipts);
        assert.equal(result.rollback.after.location, result.rollback.before.location);
        assert.equal(result.rollback.after.coins, result.rollback.before.coins);
        if (result.falsePastPresence) {
            assert.equal(result.falsePastPresence.maraLocation, 'garden');
            assert(!result.falsePastPresence.receipt?.confirmed_effects?.some(effect =>
                effect.type === 'actor_move' && effect.result === 'changed'));
            assert(!result.falsePastPresence.receipt?.speech_attributions?.some(item =>
                item.speaker === 'mara'));
        }
        assert(result.calls >= (liveModel ? 19 : 20),
            `Expected lifecycle calls after eight scenario turns, got ${result.calls}`);
        const committed = await page.evaluate(() => {
            const session = getCurrentWorldSession();
            return { location: session.playerLocation, coins: session.playerStats?.coins,
                version: session.worldStateVersion, receipts: session.worldTurnReceipts.length,
                lampState: session.entityStates?.wall_lamp?.interactableState };
        });
        assert.equal(committed.lampState, liveModel ? 'on' : 'off');
        console.log(`Save/reload check starting (${liveModel || 'fixture'}, ${bound ? 'server-bound' : 'local-bind'})`);
        await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
        await page.waitForFunction(location => getCurrentWorldSession()?.playerLocation === location,
            committed.location, { timeout: 30000 });
        const reloaded = await page.evaluate(() => {
            const session = getCurrentWorldSession();
            return { location: session.playerLocation, coins: session.playerStats?.coins,
                version: session.worldStateVersion,
                receipts: session.worldTurnReceipts?.length || 0,
                lampState: session.entityStates?.wall_lamp?.interactableState,
                rerolled: session.history.some(item => item.isReroll === true) };
        });
        assert.deepEqual(reloaded, { ...committed, rerolled: true });
        if (liveModel) {
            const suffix = `${liveModel.replace(/[^a-z0-9]+/giu, '_').toLowerCase()}-${bound ? 'server_bound' : 'local_bind'}${outputLanguage === 'de' ? '' : `-${outputLanguage}`}`;
            fs.writeFileSync(path.join(outputRoot,
                `world_resolved_intent_browser_live-${suffix}.json`),
            JSON.stringify({ model: liveModel, bound, passed: true,
                saveReload: { committed, reloaded }, result }, null, 2));
            console.log(`PASS live ResolvedIntent World flow (${bound ? 'server-bound' : 'local-bind'}, ${liveModel}): eight actions plus reroll, parallel input, rollback, save/reload`);
            await context.close();
            return;
        }
        console.log(`PASS ResolvedIntent browser integration (${bound ? 'server-bound' : 'local-bind'}${liveModel ? `, ${liveModel}` : ''}): eight compound action scenarios plus lifecycle and persistence`);
        await context.close();
    } finally {
        const closing = browser.close().then(() => true, () => false);
        const closed = await Promise.race([closing,
            new Promise(resolve => setTimeout(() => resolve(false), 5000))]);
        if (!closed) {
            browser.process?.()?.kill();
            console.log('Browser process stopped after close timeout');
        }
    }
})().catch(error => { console.error(error); process.exitCode = 1; })
    .then(() => process.exit(process.exitCode || 0));
