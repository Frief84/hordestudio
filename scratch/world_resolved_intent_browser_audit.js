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
            signal: AbortSignal.timeout(180000), onLoading: () => console.log(`Loading ${liveModel}`)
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
        const result = await page.evaluate(async ({ bound, intents, liveModel, skipLifecycle, outputLanguage, generalized, contextualChain, semanticRepair, semanticCupOnly, semanticDirect, legacyResolveFirst, lw029, lw029World, lw029Registered, lw029Input }) => {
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
                    { id: 'mara', name: 'Mara', type: 'npc', startLocation: 'foyer' }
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
            state.worlds = [world];
            state.worldInstances = { [world.id]: { sessions: [], activeSessionId: null } };
            state.activeWorldId = world.id;
            let session = prepareCurrentWorldSession();
            session.setupComplete = true;
            session.playerLocation = lw029 ? 'loc_kueche' : 'foyer';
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
            } else session.entityStates.mara = { location: 'foyer' };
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
                const historyLength = session.history.length;
                const callStart = calls.length;
                console.log(`__resolved_turn_start__${name}`);
                document.getElementById('world-user-input').value = input;
                if (legacyResolveFirst) world.kernel.resolveFirst = false;
                await executeWorldTurn();
                world = state.worlds.find(item => item.id === (lw029 ? lw029World.id : 'resolved_intent_fixture'));
                session = getCurrentWorldSession();
                const msg = session.history.at(-1);
                console.log(`__resolved_turn_done__${name}`);
                return { name, location: session.playerLocation,
                    setup,
                    outfit: session.outfit,
                    versionDelta: (session.worldStateVersion || 0) - version,
                    historyDelta: session.history.length - historyLength,
                    inputValue: document.getElementById('world-user-input').value,
                    error: document.getElementById('world-turn-error')?.classList.contains('hidden')
                        ? '' : document.getElementById('world-turn-error-text')?.textContent || '',
                    status: msg?.actionOutcomes?.map(item => item.status),
                    outcomes: msg?.actionOutcomes,
                    text: msg?.text, inventory: safeJsonClone(session.inventory || []),
                    coins: session.playerStats?.coins,
                    fareLedger: safeJsonClone(session.resourceCostLedger || []),
                    receipt: safeJsonClone(session.worldTurnReceipts?.at(-1)?.receipt || null),
                    callAudit: safeJsonClone(msg?.callAudit || {}),
                    debug: liveModel && semanticCupOnly ? null
                        : worldDebugEntries(world, session)[0],
                    callKinds: calls.slice(callStart).map(body => body.response_format?.json_schema?.name
                        || (body.max_tokens === 240 ? 'narration' : 'other')),
                    intentResponses: calls.slice(callStart)
                        .filter(body => body.resolvedIntentResponse)
                        .map(body => body.resolvedIntentResponse?.choices?.[0]?.message?.content || null) };
            };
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
            const appearance = await doTurn('appearance_and_activity',
                'I put on the red cloak, then sit by the fire.', intents.appearanceActivity,
                () => { setLocation('market'); session.outfit = ''; });
            if (skipLifecycle) return { results: [key, blocked, already, invalid,
                route, fare, appearance, conditionalBlock], calls: calls.length,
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
            return { results: [key, blocked, already, invalid, route, fare, appearance, conditionalBlock], reroll,
                parallel, rollback, calls: calls.length,
                projectorFixtures: { key: keyProjectFixture, blocked: blockedProjectFixture },
                pageErrors: [] };
        }, { bound, intents, liveModel, skipLifecycle, outputLanguage,
            generalized, contextualChain, semanticRepair, semanticCupOnly, semanticDirect,
            legacyResolveFirst, lw029, lw029World, lw029Registered, lw029Input });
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
        assert(blocked.status.includes('blocked') && blocked.status.includes('succeeded'),
            JSON.stringify(blocked));
        assert.equal(blocked.location, 'foyer');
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
        assert.equal(route.location, 'garden', JSON.stringify(route));
        assert(route.receipt?.confirmed_effects?.filter(effect => effect.type === 'actor_move').length >= 2,
            JSON.stringify(route.receipt?.confirmed_effects));
        assert.equal(fare.location, 'market', JSON.stringify(fare));
        assert.equal(fare.coins, 2, JSON.stringify(fare));
        assert.equal(fare.fareLedger.length, 1, JSON.stringify(fare));
        assert.equal(appearance.outfit, 'red cloak', JSON.stringify(appearance));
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
        assert(result.calls >= (liveModel ? 19 : 20),
            `Expected lifecycle calls after eight scenario turns, got ${result.calls}`);
        const committed = await page.evaluate(() => {
            const session = getCurrentWorldSession();
            return { location: session.playerLocation, coins: session.playerStats?.coins,
                version: session.worldStateVersion, receipts: session.worldTurnReceipts.length };
        });
        console.log(`Save/reload check starting (${liveModel || 'fixture'}, ${bound ? 'server-bound' : 'local-bind'})`);
        await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
        await page.waitForFunction(() => getCurrentWorldSession()?.playerLocation === 'market',
            null, { timeout: 30000 });
        const reloaded = await page.evaluate(() => {
            const session = getCurrentWorldSession();
            return { location: session.playerLocation, coins: session.playerStats?.coins,
                version: session.worldStateVersion,
                receipts: session.worldTurnReceipts?.length || 0,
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
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
