'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '..');
const liveModel = String(process.env.HORDE_DIALOGUE_LIVE_MODEL || '').trim();

(async () => {
    const browser = await chromium.launch(launchOptions);
    try {
        const context = await browser.newContext();
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (liveModel && url.pathname === '/ollama-proxy') return (async () => {
                try {
                    console.log(`Gemma request: ${route.request().postDataJSON()?.response_format?.json_schema?.name || 'scene'}`);
                    const response = await fetch('http://127.0.0.1:11434/v1/chat/completions', {
                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                        body: route.request().postData(), signal: AbortSignal.timeout(240000) });
                    console.log(`Gemma response: HTTP ${response.status}`);
                    return route.fulfill({ status: response.status,
                        contentType: response.headers.get('content-type') || 'application/json',
                        body: await response.text() });
                } catch (error) {
                    console.log(`Gemma request failed: ${error?.message || error}`);
                    return route.fulfill({ status: 504, contentType: 'application/json',
                        body: JSON.stringify({ error: String(error?.message || error) }) });
                }
            })();
            if (url.pathname === '/worlds/bind-turn') {
                const headers = { 'access-control-allow-origin': '*',
                    'access-control-allow-methods': 'POST, OPTIONS',
                    'access-control-allow-headers': 'content-type' };
                if (route.request().method() === 'OPTIONS')
                    return route.fulfill({ status: 204, headers });
                const result = spawnSync(process.execPath,
                    [path.join(root, 'worlds/turn-binding-worker.js')],
                    { input: route.request().postData(), encoding: 'utf8' });
                return route.fulfill({ status: 200, contentType: 'application/json',
                    headers, body: result.stdout || JSON.stringify({ error: String(result.error) }) });
            }
            if (url.hostname !== 'dialogue-turn.test') return route.abort();
            const file = path.resolve(root, decodeURIComponent(url.pathname.slice(1) || 'index.html'));
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file))
                return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ contentType: { '.html': 'text/html', '.js': 'text/javascript',
                '.css': 'text/css' }[path.extname(file)] || 'application/octet-stream',
                body: fs.readFileSync(file) });
        });
        const page = await context.newPage();
        if (liveModel) page.on('console', message => {
            if (/^Live |^Horde Engine: model emitted/.test(message.text()))
                console.log(`Browser: ${message.text()}`);
        });
        await page.goto('https://dialogue-turn.test/');
        await page.waitForFunction(() => typeof executeWorldTurn === 'function'
            && typeof companionAgencyTimer !== 'undefined');
        const result = await page.evaluate(async liveConfig => {
            const { model: liveModel, mode: liveMode,
                language: liveLanguage } = liveConfig;
            clearInterval(companionAgencyTimer); clearInterval(companionAlwaysOnTimer);
            state.apiKey = 'fixture';
            state.globalSettings.apiProvider = 'local';
            state.globalSettings.localBaseUrl = 'http://127.0.0.1:1234/v1';
            localStorage.setItem('horde_world_debug_enabled_v1', 'true');
            let world = { id: 'dialogue_turn_fixture', name: 'Dialogue turn fixture',
                outputLanguage: liveModel && liveLanguage === 'en' ? 'en' : 'de',
                model: liveModel || 'fixture/model', contextSize: 65536,
                maxTokens: 2048, dmPrompt: '', intro: '', startLocationId: 'kitchen',
                gameRules: { modules: { livingWorld: true, schedules: true } },
                locations: [
                    { id: 'kitchen', name: 'Küche', description: 'Ein Tisch steht hier.',
                        exits: [{ targetLocationId: 'garden', travelTime: 5 }] },
                    { id: 'garden', name: 'Garten', description: 'Ein Apfelbaum steht hier. Ein kleiner Holzkeil liegt am Baum. Ein Tonbecher steht auf der Bank. A glass jar rests on the bench. A small stone lies nearby. Ein Gartenschlauch ist an einem Wasserhahn angeschlossen. Am Schlauchanschluss befindet sich ein Riss. Wasser tritt aus.',
                        exits: [{ targetLocationId: 'kitchen', travelTime: 5 },
                            { targetLocationId: 'shed', travelTime: 2 }] },
                    { id: 'shed', name: 'Schuppen',
                        description: 'Hinter dem Apfelbaum; Kisten stehen unter der Werkbank.',
                        exits: [{ targetLocationId: 'garden', travelTime: 2 }] }
                ], entities: [
                    { id: 'elif', name: 'Elif Demir', type: 'npc', startLocation: 'kitchen',
                        persona: 'Gärtnerin. Sie beschriftet Pflanzen für Mara.' },
                    { id: 'mara', name: 'Mara', type: 'npc', startLocation: 'kitchen' },
                    { id: 'jonas', name: 'Jonas', type: 'npc', startLocation: 'kitchen' },
                    { id: 'npc_jonas', name: 'Jonas Weber', type: 'npc',
                        startLocation: 'garden', persona: 'Repariert einen beschädigten Gartenschlauch. Der Anschluss ist gerissen. Im Schuppen hinter dem Apfelbaum stehen Kisten unter der Werkbank mit möglichen Dichtungen.' }
                ], kernel: { enabled: true, memoryMode: 'ledger', sceneDrafts: true,
                    serverBindings: true, sceneDraftProtocol: 'scene_draft_v3' },
                hudConfig: { startTimeHours: 8, startTimeMinutes: 0, timeStep: 5,
                    enableSchedules: false } };
            state.worlds = [world];
            state.worldInstances = { [world.id]: { sessions: [], activeSessionId: null } };
            state.activeWorldId = world.id;
            let session = prepareCurrentWorldSession();
            session.setupComplete = true;
            session.playerLocation = 'kitchen';
            for (const npc of world.entities) session.entityStates[npc.id] = {
                location: npc.startLocation };
            switchView('worldPlay'); renderWorldPlayState();
            const queue = [];
            const calls = [];
            const requests = [];
            let liveTurn = false;
            const realFetch = window.fetch;
            window.fetch = async (url, options = {}) => {
                if (!String(url).includes('/chat/completions')) return realFetch(url, options);
                const body = JSON.parse(options.body || '{}');
                const kind = body.response_format?.json_schema?.name === 'contextual_object_resolution_v1'
                    ? 'object' : body.response_format?.json_schema?.name === 'resolved_intent_v1'
                    || body.messages?.[0]?.content?.startsWith('Return one JSON object matching this schema:')
                    ? 'intent' : body.stream ? 'scene' : 'repair';
                calls.push(kind);
                requests.push(body);
                if (liveModel && liveTurn) {
                    console.log(`Live ${kind} started`);
                    const response = await realFetch('https://dialogue-turn.test/ollama-proxy', {
                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(body), signal: options.signal });
                    console.log(`Live ${kind} HTTP ${response.status}`);
                    return response;
                }
                const next = queue.shift();
                if (!next || next.kind !== kind) throw new Error(`Missing ${kind} fixture`);
                if (liveModel && next.live) {
                    console.log(`Live ${kind} started`);
                    const response = await realFetch('https://dialogue-turn.test/ollama-proxy', {
                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(body), signal: options.signal });
                    console.log(`Live ${kind} HTTP ${response.status}`);
                    return response;
                }
                if (next.timeout) return new Promise(() => {});
                const content = next.raw !== undefined
                    ? next.raw : JSON.stringify(next.value);
                if (body.stream) return new Response(`data: ${JSON.stringify({ choices: [{
                    delta: { content }, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n`,
                    { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
                return new Response(JSON.stringify({ choices: [{ message: { content } }] }),
                    { status: 200, headers: { 'Content-Type': 'application/json' } });
            };
            const intent = (input, steps) => ({ protocol: 'resolved_intent_v1',
                steps: steps || [{ source_quote: input, kind: 'question',
                    target_ids: ['elif'], utterance: input }] });
            const draft = (input, npcId, words, extra = {}) => ({
                protocol: 'scene_draft_v3', actions: [{ request: input, kind: 'question',
                    status: 'answered', effects: [], response: [{
                        text: `${npcId === 'elif' ? 'Elif' : npcId === 'npc_jonas' ? 'Jonas' : npcId} sagt: „${words}“`,
                        speech: [{ speaker: npcId, listeners: ['player'], quote: words }]
                    }] }], ...extra });
            const turn = async (input, proposal, scene, repairs = [], useModel = false,
                objectAssessment = null) => {
                queue.length = 0;
                const objectAssessments = objectAssessment
                    ? Array.isArray(objectAssessment) ? objectAssessment
                        : [objectAssessment] : [];
                queue.push({ kind: 'intent', value: proposal, live: useModel },
                    ...objectAssessments.map(value => ({ kind: 'object',
                        value, raw: value?.raw, live: value === 'live' })),
                    { kind: 'scene', value: scene, live: useModel },
                    ...repairs.map(value => ({ kind: 'repair', value })),
                    ...(useModel ? [{ kind: 'repair', live: true },
                        { kind: 'repair', live: true }] : []));
                const version = session.worldStateVersion || 0;
                const history = session.history.length;
                const start = calls.length;
                document.getElementById('world-user-input').value = input;
                liveTurn = useModel;
                await executeWorldTurn();
                liveTurn = false;
                world = state.worlds.find(item => item.id === 'dialogue_turn_fixture');
                session = getCurrentWorldSession();
                return { delta: (session.worldStateVersion || 0) - version,
                    history: session.history.length - history,
                    input: document.getElementById('world-user-input').value,
                    text: session.history.at(-1)?.text || '',
                    receipt: session.worldTurnReceipts.at(-1)?.receipt || null,
                    objectDecision: session.history.at(-1)?.callAudit?.objectResolution || null,
                    resolvedIntent: session.history.at(-1)?.actionOutcomes
                        ?.find(item => item.intent)?.intent || null,
                    bindingRepairs: session.lastTurnAudit?.binding?.repairs || [],
                    error: document.getElementById('world-turn-error')?.classList.contains('hidden')
                        ? '' : document.getElementById('world-turn-error-text')?.textContent || '',
                    diagnostic: session.worldCallDiagnostics?.at(-1) || null,
                    calls: calls.slice(start), queued: queue.map(item => item.kind),
                    beforeVersion: version, afterVersion: session.worldStateVersion || 0,
                    failures: worldDebugEntries(world, session)[0]?.failures || [],
                    debugActivities: worldDebugEntries(world, session)[0]?.activities || [],
                    playerLocation: session.playerLocation,
                    contextualObjects: world.entities.filter(item => item.contextualOrigin)
                        .map(item => ({ id: item.id, name: item.name,
                            state: session.entityStates[item.id] || {} })),
                    inventory: structuredClone(session.inventory || []),
                    sceneHasActivity: JSON.stringify(requests.slice(start)
                        .find(body => body.stream)?.messages || []).includes('am Küchentisch sitzend'),
                    sceneHasKitchen: JSON.stringify(requests.slice(start)
                        .find(body => body.stream)?.messages || []).includes('Location: Küche'),
                    sceneHasClosedFaucet: (() => {
                        const prompt = JSON.stringify(requests.slice(start)
                            .find(body => body.stream)?.messages || []);
                        const name = world.entities.find(entity =>
                            entity.contextualOrigin
                            && entity.type === 'interactable')?.name || '';
                        return !!name && prompt.includes(name) && prompt.includes('closed');
                    })(),
                    sceneHasHoseDamage: JSON.stringify(requests.slice(start)
                        .find(body => body.stream)?.messages || []).includes('Riss') };
            };
            const q = '„Elif, was hast du heute mit deinen Pflanzenschildern vor?“';
            if (liveModel) {
                session.playerLocation = 'garden';
                session.entityStates.npc_jonas.currentActivity =
                    'untersucht einen beschädigten Gartenschlauch';
                const waterInput = liveLanguage === 'en'
                    ? 'I close the water tap completely.'
                    : 'Ich drehe den Wasserhahn vollständig zu.';
                if (liveMode === 'object' || liveMode === 'assessment') {
                    const liveWater = await turn(waterInput, intent(waterInput, [{
                        source_quote: waterInput, kind: 'interaction',
                        target_id: liveLanguage === 'en' ? 'water tap' : 'Wasserhahn',
                        operation: 'close' }]),
                        null, [], false, 'live');
                    if (liveMode === 'assessment') return { liveWater };
                    const objectId = liveWater.contextualObjects[0]?.id;
                    const inspectInput = liveLanguage === 'en'
                        ? 'I inspect the water tap again.'
                        : 'Ich betrachte den Wasserhahn erneut.';
                    const liveInspect = objectId ? await turn(inspectInput,
                        intent(inspectInput, [{ source_quote: inspectInput,
                            kind: 'observation', target_id: objectId }]),
                        null, [], true) : null;
                    const hoseInput = liveLanguage === 'en'
                        ? 'I inspect the damaged hose connection again.'
                        : 'Ich betrachte den beschädigten Schlauchanschluss erneut.';
                    const liveHose = await turn(hoseInput,
                        intent(hoseInput, [{ source_quote: hoseInput,
                            kind: 'observation' }]), null, [], true);
                    return { liveWater, liveInspect, liveHose };
                }
                const liveIntent = input => intent(input, [{ source_quote: input,
                    kind: 'question', target_ids: ['npc_jonas'],
                    utterance: input.match(/„([^“”]+)“|"([^"]+)"/u)?.[1]
                        || input.match(/„([^“”]+)“|"([^"]+)"/u)?.[2] || input }]);
                const greeting = liveLanguage === 'en'
                    ? 'I ask Jonas: "Hello Jonas! What is wrong with the garden hose?"'
                    : 'Ich frage Jonas: „Hallo Jonas! Was ist denn mit dem Gartenschlauch los?“';
                const liveGreeting = await turn(greeting, liveIntent(greeting),
                    draft(greeting, 'npc_jonas', liveLanguage === 'en'
                        ? 'The connection is torn. The seal may be damaged.'
                        : 'Der Anschluss ist gerissen. Vielleicht ist die Dichtung defekt.'));
                const help = liveLanguage === 'en'
                    ? 'I inspect the damaged hose connection and ask Jonas: "Can I help with the repair?"'
                    : 'Ich schaue mir den beschädigten Schlauchanschluss genauer an und frage Jonas: „Kann ich dir bei der Reparatur helfen?“';
                const liveHelp = await turn(help, liveIntent(help),
                    draft(help, 'npc_jonas', liveLanguage === 'en'
                        ? 'Yes. Look in the shed behind the apple tree for a suitable seal.'
                        : 'Ja, bitte. Such im Schuppen hinter dem Apfelbaum in den Kisten unter der Werkbank nach einer passenden Dichtung.'));
                const input = liveLanguage === 'en'
                    ? 'I ask Jonas: "Where exactly is the shed, and what should I look for in the boxes?"'
                    : 'Ich frage Jonas: „Wo genau befindet sich der Schuppen, und wonach soll ich in den Kisten suchen?“';
                const liveJonas = await turn(input, liveIntent(input), null, [], true);
                if (liveMode === 'dialogue') return { liveGreeting, liveHelp, liveJonas };
                const liveWater = await turn(waterInput, intent(waterInput, [{
                    source_quote: waterInput, kind: 'interaction',
                    target_id: 'Wasserhahn', operation: 'close' }]),
                    null, [], false, 'live');
                return { liveGreeting, liveHelp, liveJonas, liveWater };
            }
            localStorage.setItem(WORLD_DEBUG_ENABLED_KEY, 'true');
            const single = await turn(q, intent(q), draft(q, 'elif',
                'Ich möchte heute die Schilder für Mara fertigstellen.'));
            localStorage.setItem(WORLD_DEBUG_ENABLED_KEY, 'false');
            const elifCompoundInput = 'Ich begrüße Elif und frage sie: „Hallo Elif! Für wen kochst du den Tee? Hast du heute noch etwas vor?“';
            const elifCompound = await turn(elifCompoundInput,
                intent(elifCompoundInput, [{ source_quote: elifCompoundInput,
                    kind: 'question', target_ids: ['elif'],
                    utterance: 'Hallo Elif! Für wen kochst du den Tee? Hast du heute noch etwas vor?' }]),
                draft(elifCompoundInput, 'elif',
                    'Für uns beide. Danach stelle ich die Pflanzenschilder für Mara fertig.'));
            const extraStatus = await turn(q, intent(q), {
                ...draft(q, 'elif', 'Ich kümmere mich weiter um die Schilder.'),
                status: 'active' });
            const echo = { protocol: 'scene_draft_v3', actions: [{ request: q,
                kind: 'question', status: 'answered', effects: [], response: [{
                    text: `Du sagst: ${q}`, speech: [{ speaker: 'player',
                        listeners: ['elif'], quote: q.slice(1, -1) }] }] }] };
            const echoed = await turn(q, intent(q), echo, [echo, echo]);
            const silent = { protocol: 'scene_draft_v3', actions: [{ request: q,
                kind: 'question', status: 'resolved', effects: [], response: [{
                    text: 'Elif blickt auf die Pflanzenschilder und zögert; sie antwortet nicht.'
                }] }] };
            const silence = await turn(q, intent(q), silent);
            const combined = 'Ich wende mich Elif zu, lächle und sage: „Hallo Elif! Was führt dich in die Küche?“';
            const gesture = await turn(combined, intent(combined, [
                { source_quote: 'Ich wende mich Elif zu, lächle', kind: 'gesture' },
                { source_quote: 'und sage: „Hallo Elif! Was führt dich in die Küche?“',
                    kind: 'question', target_ids: ['elif'],
                    utterance: 'Hallo Elif! Was führt dich in die Küche?' }
            ]), { protocol: 'scene_draft_v3', actions: [{ request: combined,
                kind: 'question', status: 'answered', effects: [], response: [{
                    text: 'Du lächelst Elif zu. Elif sagt: „Ich hole die Schilder für Mara.“',
                    speech: [{ speaker: 'elif', listeners: ['player'],
                        quote: 'Ich hole die Schilder für Mara.' }] }] }] });
            const observationInput = 'Ich schaue durch die Hintertür in den Garten. Dann frage ich Elif: „Was hast du heute mit deinen Pflanzenschildern vor?“';
            const observation = await turn(observationInput, intent(observationInput, [
                { source_quote: 'Ich schaue durch die Hintertür in den Garten.',
                    kind: 'observation' },
                { source_quote: 'Dann frage ich Elif: „Was hast du heute mit deinen Pflanzenschildern vor?“',
                    kind: 'question', target_ids: ['elif'],
                    utterance: 'Was hast du heute mit deinen Pflanzenschildern vor?' }
            ]), { protocol: 'scene_draft_v3', actions: [
                { request: 'Ich schaue durch die Hintertür in den Garten.',
                    kind: 'observation', status: 'resolved', effects: [],
                    response: [{ text: 'Durch die Hintertür ist der Apfelbaum im Garten zu sehen.' }] },
                { request: 'Dann frage ich Elif: „Was hast du heute mit deinen Pflanzenschildern vor?“',
                    kind: 'question', status: 'answered', effects: [],
                    response: [{ text: 'Elif sagt: „Ich beschrifte die neuen Setzlinge für Mara.“',
                        speech: [{ speaker: 'elif', listeners: ['player'],
                            quote: 'Ich beschrifte die neuen Setzlinge für Mara.' }] }] }
            ] });
            const shared = '„Mara und Jonas, was habt ihr draußen gemacht?“';
            const together = await turn(shared, intent(shared, [
                { source_quote: shared, kind: 'question', target_ids: ['mara'],
                    utterance: 'Mara und Jonas, was habt ihr draußen gemacht?' },
                { source_quote: shared, kind: 'question', target_ids: ['jonas'],
                    utterance: 'Mara und Jonas, was habt ihr draußen gemacht?' }
            ]), { protocol: 'scene_draft_v3', actions: [{ request: shared,
                kind: 'question', status: 'answered', effects: [], response: [{
                    text: 'Mara sagt: „Wir haben gejätet.“ Jonas ergänzt: „Und gegossen.“',
                    speech: [{ speaker: 'mara', listeners: ['player', 'jonas'],
                        quote: 'Wir haben gejätet.' },
                    { speaker: 'jonas', listeners: ['player', 'mara'],
                        quote: 'Und gegossen.' }] }] }] });
            session.playerLocation = 'garden';
            session.entityStates.npc_jonas.currentActivity =
                'untersucht einen beschädigten Gartenschlauch';
            const jonasIntent = input => intent(input, [{ source_quote: input,
                kind: 'question', target_ids: ['npc_jonas'], utterance: input.match(/„([^“”]+)“/u)?.[1] || input }]);
            const jonasDraft = (input, words, speaker = 'npc_jonas') => ({
                protocol: 'scene_draft_v3', actions: [{ request: input,
                    kind: 'question', status: 'answered', effects: [], response: [{
                        text: `Jonas sagt: „${words}“`,
                        speech: [{ speaker, listeners: ['player'], quote: words }]
                    }] }] });
            const firstQuestion = 'Ich frage Jonas: „Was ist mit dem Gartenschlauch los?“';
            const firstJonas = await turn(firstQuestion, jonasIntent(firstQuestion),
                jonasDraft(firstQuestion, 'Der Anschluss ist gerissen. Im Schuppen liegt vielleicht eine passende Dichtung.'));
            const placeQuestion = 'Ich frage Jonas: „Wo genau befindet sich der Schuppen?“';
            const placeJonas = await turn(placeQuestion, jonasIntent(placeQuestion),
                jonasDraft(placeQuestion, 'Der Schuppen steht hinter dem Apfelbaum.'));
            const itemQuestion = 'Ich frage Jonas: „Wonach soll ich in den Kisten suchen?“';
            const itemJonas = await turn(itemQuestion, jonasIntent(itemQuestion),
                jonasDraft(itemQuestion, 'Such nach einer passenden Dichtung für den Schlauchanschluss.'));
            const multiQuestion = 'Ich frage Jonas: „Wo genau befindet sich der Schuppen, und wonach soll ich in den Kisten suchen?“';
            const multiJonas = await turn(multiQuestion, jonasIntent(multiQuestion),
                jonasDraft(multiQuestion, 'Er steht hinter dem Apfelbaum. In den Kisten unter der Werkbank suchst du eine passende Dichtung.'));
            const maraInput = 'Ich frage Jonas: „Hast du Mara heute gesehen? Ich dachte, sie wäre im Garten, aber bisher konnte ich sie nirgends entdecken.“';
            const maraQuestion = await turn(maraInput, jonasIntent(maraInput),
                jonasDraft(maraInput, 'Ich habe Mara vorhin im Garten gesehen, weiß aber nicht, wo sie jetzt ist.'));
            const mappedJonas = await turn(placeQuestion, jonasIntent(placeQuestion),
                jonasDraft(placeQuestion, 'Hinter dem Apfelbaum.', 'Jonas Weber'));
            const proseJonas = await turn(itemQuestion, jonasIntent(itemQuestion), {
                protocol: 'scene_draft_v3', actions: [{ request: itemQuestion,
                    kind: 'question', status: 'answered', effects: [], response: [{
                        text: 'Jonas deutet auf die Kisten. „Such nach einer passenden Dichtung.“'
                    }] }] });
            const splitProseJonas = await turn(multiQuestion, jonasIntent(multiQuestion), {
                protocol: 'scene_draft_v3', actions: [{ request: multiQuestion,
                    kind: 'question', status: 'answered', effects: [], response: [{
                        text: 'Jonas zeigt hinter den Apfelbaum. „Dort steht der Schuppen“, antwortet er. „Such in den Kisten nach einer Dichtung.“'
                    }] }] });
            const gesturedQuotedJonas = await turn(multiQuestion,
                jonasIntent(multiQuestion), { protocol: 'scene_draft_v3', actions: [{
                    request: multiQuestion, kind: 'question', status: 'resolved',
                    effects: [], response: [{ text:
                        'Du sagst: „Wo genau befindet sich der Schuppen, und wonach soll ich in den Kisten suchen?“ Jonas blickt zum Apfelbaum. „Dahinter steht er“, erklärt er. „Such unter der Werkbank nach einer Dichtung.“' }] }] },
                [jonasDraft(multiQuestion,
                    'Er steht hinter dem Apfelbaum. Such unter der Werkbank nach einer Dichtung.'),
                jonasDraft(multiQuestion,
                    'Er steht hinter dem Apfelbaum. Such unter der Werkbank nach einer Dichtung.')]);
            const wrongAttribution = jonasDraft(itemQuestion, 'Die passende Dichtung.', 'ghost');
            const repairedJonas = await turn(itemQuestion, jonasIntent(itemQuestion),
                wrongAttribution, [jonasDraft(itemQuestion, 'Die passende Dichtung.'),
                    jonasDraft(itemQuestion, 'Die passende Dichtung.')]);
            const absentJonas = { protocol: 'scene_draft_v3', actions: [{
                request: multiQuestion, kind: 'question', status: 'answered', effects: [],
                response: [{ text: 'Du sagst: „Wo genau befindet sich der Schuppen, und wonach soll ich in den Kisten suchen?“',
                    speech: [{ speaker: 'player', listeners: ['npc_jonas'],
                        quote: 'Wo genau befindet sich der Schuppen, und wonach soll ich in den Kisten suchen?' }] }] }] };
            const missingJonas = await turn(multiQuestion, jonasIntent(multiQuestion),
                absentJonas, [absentJonas, { replies: [{ npc_id: 'npc_jonas',
                    quote: 'Der Schuppen steht hinter dem Apfelbaum. Such in den Kisten unter der Werkbank nach einer Dichtung.' }] }]);
            const waterInput = 'Ich drehe den Wasserhahn vollständig zu.';
            const waterAssessment = { source_quote: waterInput, name: 'Wasserhahn',
                concept_key: 'water supply control', classification: 'established',
                kind: 'interactable', place_fit: 'strong', technology_level: 2,
                supernatural: false, special: false, operation: 'manipulate',
                desired_state: 'closed', evidence_id: 'author_location_garden',
                evidence_quote: 'Ein Gartenschlauch ist an einem Wasserhahn angeschlossen.',
                evidence_relation: 'direct', evidence_term: 'Wasserhahn',
                rule_id: '', existing_id: '',
                response: 'Du drehst den Wasserhahn zu. Das Wasser aus dem beschädigten Schlauch hört auf zu spritzen; der Riss bleibt.' };
            const water = await turn(waterInput, intent(waterInput, [{
                source_quote: waterInput, kind: 'interaction', target_id: 'wasserhahn',
                operation: 'close' }]), null, [], false, waterAssessment);
            const contextualId = water.contextualObjects[0]?.id;
            const inspectInput = 'Ich beobachte den Wasserhahn und den beschädigten Schlauchanschluss.';
            const waterFollowup = contextualId ? await turn(inspectInput,
                intent(inspectInput, [{ source_quote: inspectInput,
                    kind: 'observation', target_id: contextualId }]), null) : null;
            const hoseInput = 'Ich betrachte den beschädigten Schlauchanschluss erneut.';
            const hoseObservation = await turn(hoseInput,
                intent(hoseInput, [{ source_quote: hoseInput,
                    kind: 'observation' }]), null, [], false, {
                    source_quote: hoseInput, name: 'Schlauchanschluss',
                    concept_key: 'hose connection', classification: 'established',
                    kind: 'interactable', place_fit: 'strong', technology_level: 2,
                    supernatural: false, special: false, operation: 'observe',
                    desired_state: '', evidence_id: 'author_location_garden',
                    evidence_quote: 'Am Schlauchanschluss befindet sich ein Riss.',
                    evidence_relation: 'direct', evidence_term: 'Schlauchanschluss',
                    rule_id: '', existing_id: '',
                    response: 'Am Schlauchanschluss bleibt der Riss sichtbar. Der Wasserhahn ist geschlossen; es spritzt kein Wasser mehr.' });
            const reopenInput = 'Ich öffne den Wasserhahn wieder.';
            const reopen = contextualId ? await turn(reopenInput, intent(reopenInput, [{
                source_quote: reopenInput, kind: 'interaction', target_id: contextualId,
                operation: 'open' }]), null) : null;
            const wedgeInput = 'Ich hebe den kleinen Holzkeil auf.';
            const wedgeAssessment = { source_quote: wedgeInput,
                name: 'Holzkeil', concept_key: 'wooden wedge',
                classification: 'established', kind: 'item', place_fit: 'strong',
                technology_level: 0, supernatural: false, special: false,
                operation: 'take', desired_state: '',
                evidence_id: 'author_location_garden',
                evidence_quote: 'Ein kleiner Holzkeil liegt am Baum.',
                evidence_relation: 'direct', evidence_term: 'Holzkeil',
                rule_id: '', existing_id: '',
                response: 'Du hebst den Holzkeil auf und hältst ihn in der Hand.' };
            const wedge = await turn(wedgeInput, intent(wedgeInput, [{
                source_quote: wedgeInput, kind: 'transfer',
                item_id: 'Holzkeil', operation: 'take' }]),
                null, [], false, wedgeAssessment);
            const jarInput = 'I look at the bench and take the glass jar if it is there.';
            const jar = await turn(jarInput, intent(jarInput, [
                { source_quote: 'I look at the bench', kind: 'observation' },
                { source_quote: 'and take the glass jar if it is there.',
                    kind: 'transfer', item_id: 'glass jar', operation: 'take' }
            ]), null, [], false, {
                source_quote: 'and take the glass jar if it is there.',
                name: 'glass jar', concept_key: 'glass jar',
                classification: 'established', kind: 'item', place_fit: 'strong',
                technology_level: 1, supernatural: false, special: false,
                operation: 'take', desired_state: '',
                evidence_id: 'author_location_garden',
                evidence_quote: 'A glass jar rests on the bench.',
                evidence_relation: 'direct', evidence_term: 'glass jar',
                rule_id: '', existing_id: '', response: 'You take the glass jar.'
            });
            const originalRules = structuredClone(world.gameRules);
            world.gameRules.modules.inventory = false;
            normalizeWorldGameRules(world);
            const stoneInput = 'I inspect the bench and take the small stone if one is present.';
            const disabledStone = await turn(stoneInput, intent(stoneInput, [
                { source_quote: 'I inspect the bench', kind: 'observation' },
                { source_quote: 'and take the small stone if one is present.',
                    kind: 'transfer', item_id: 'small stone', operation: 'take' }
            ]), null, [], false, {
                source_quote: 'and take the small stone if one is present.',
                name: 'small stone', concept_key: 'small stone',
                classification: 'established', kind: 'item', place_fit: 'strong',
                technology_level: 0, supernatural: false, special: false,
                operation: 'take', desired_state: '',
                evidence_id: 'author_location_garden',
                evidence_quote: 'A small stone lies nearby.',
                evidence_relation: 'direct', evidence_term: 'small stone',
                rule_id: '', existing_id: '', response: 'You take the small stone.'
            });
            world.gameRules = originalRules;
            const wedgeId = wedge.contextualObjects.find(item =>
                item.name === 'Holzkeil')?.id;
            const dropInput = 'Ich lege den Holzkeil auf den Boden.';
            const wedgeDrop = wedgeId ? await turn(dropInput, intent(dropInput, [{
                source_quote: dropInput, kind: 'transfer',
                item_id: wedgeId, operation: 'drop' }]), null) : null;
            const cupInput = 'Ich schlage eine Kerbe in den Tonbecher.';
            const cupAssessment = { source_quote: cupInput,
                name: 'Tonbecher', concept_key: 'clay cup',
                classification: 'established', kind: 'item', place_fit: 'strong',
                technology_level: 0, supernatural: false, special: false,
                operation: 'manipulate', desired_state: 'notched',
                evidence_id: 'author_location_garden',
                evidence_quote: 'Ein Tonbecher steht auf der Bank.',
                evidence_relation: 'direct', evidence_term: 'Tonbecher',
                rule_id: '', existing_id: '',
                response: 'Der Tonbecher bekommt eine sichtbare Kerbe.' };
            const cup = await turn(cupInput, intent(cupInput, [{
                source_quote: cupInput, kind: 'interaction',
                target_id: 'Tonbecher', operation: 'interact' }]),
                null, [], false, cupAssessment);
            session.playerLocation = 'kitchen';
            session.playerActivity = 'am Küchentisch sitzend';
            session.turnEvents ||= [];
            session.turnEvents.push({ type: 'activity', actor_id: 'player',
                status: 'completed', committed: true, turn: session.turnCount,
                activity: 'setzt sich an den Küchentisch' });
            const continuity = await turn(q, intent(q), draft(q, 'elif',
                'Ich habe die Schilder für Mara vor mir liegen.'));
            const contradictory = await turn(q, intent(q), draft(q, 'elif',
                'Setz dich erst mal hin, ich bringe uns gleich zwei Tassen aus der Küche.'),
            [draft(q, 'elif', 'Du sitzt schon am Tisch; ich hole uns zwei Tassen.')]);
            const tea = '„Ja, bitte, eine Tasse für mich.“';
            const invalidSpeech = draft(tea, 'elif', 'Ich stelle dir eine Tasse hin.');
            invalidSpeech.actions[0].response[0].speech.push({ speaker: 'ghost',
                listeners: ['player'], quote: 'Ich bin auch hier.' });
            invalidSpeech.actions[0].response[0].text += ' „Ich bin auch hier.“';
            const repairedSpeech = await turn(tea, intent(tea), invalidSpeech,
                [draft(tea, 'elif', 'Ich stelle dir eine Tasse hin.')]);
            session.npcScheduleOverrides ||= {};
            session.npcScheduleOverrides.elif = [
                { time: '08:00', locationId: 'garden', activity: 'Pflanzen pflegen' }];
            session.entityStates.elif.location = 'kitchen';
            const addressed = await turn(q, intent(q), draft(q, 'elif',
                'Ich gehe gleich hinaus, aber zuerst höre ich dir zu.'));
            const heldAtTurn = session.entityStates.elif.location;
            session.turnCount = Math.max(session.turnCount + 1,
                (session.entityStates.elif.pinnedUntilTurn || 0) + 1);
            syncNPCSchedules(world, session);
            const departureState = { location: session.entityStates.elif.location,
                journey: session.entityStates.elif.journey || null,
                pin: session.entityStates.elif.pinnedUntilTurn,
                override: session.npcScheduleOverrides?.elif || null,
                turn: session.turnCount,
                time: getWorldTimeData(world, session).currentTotalMinutes };
            const nextDeparture = !!session.entityStates.elif.journey
                || session.entityStates.elif.location === 'garden';
            delete session.npcScheduleOverrides.elif;
            const now = getWorldTimeData(world, session).currentTotalMinutes;
            session.entityStates.elif = { location: null, journey: {
                originId: 'garden', destinationId: 'kitchen',
                path: ['garden', 'kitchen'], legTravelMinutes: [5], progressIndex: 0,
                segmentStartMinute: now, departureMinute: now, arrivalMinute: now + 5,
                activity: 'Schilder holen' } };
            session.npcScheduleOverrides.elif = [
                { time: '08:00', locationId: 'garden', activity: 'Pflanzen pflegen' }];
            const arrival = await turn(q, intent(q), draft(q, 'elif',
                'Jetzt bin ich da und kann dir antworten.'));
            queue.length = 0;
            queue.push({ kind: 'intent', timeout: true });
            const oldTimeout = state.globalSettings.localGenerationTimeoutSeconds;
            state.globalSettings.localGenerationTimeoutSeconds = 0.03;
            const beforeTimeout = { version: session.worldStateVersion,
                history: session.history.length };
            const timeoutCallStart = calls.length;
            document.getElementById('world-user-input').value = q;
            await executeWorldTurn();
            session = getCurrentWorldSession();
            state.globalSettings.localGenerationTimeoutSeconds = oldTimeout;
            const timedOut = { version: session.worldStateVersion,
                history: session.history.length,
                input: document.getElementById('world-user-input').value,
                call: session.worldCallDiagnostics.at(-1)?.calls?.at(-1)?.outcome,
                calls: calls.slice(timeoutCallStart),
                error: document.getElementById('world-turn-error-text')?.textContent || '' };
            const elifEndLocation = session.entityStates.elif.location;
            const elifEndJourney = session.entityStates.elif.journey || null;
            world.outputLanguage = 'en';
            session.playerLocation = 'garden';
            const englishQuestionInput = 'I ask Jonas: "Where is Mara now?"';
            const englishQuestion = await turn(englishQuestionInput,
                intent(englishQuestionInput, [{ source_quote: englishQuestionInput,
                    kind: 'question', target_ids: ['npc_jonas'],
                    utterance: 'Where is Mara now?' }]), {
                    protocol: 'scene_draft_v3', actions: [{
                        request: englishQuestionInput, kind: 'question',
                        status: 'answered', effects: [], response: [{
                            text: 'Jonas says: "I saw Mara in the garden earlier, but I do not know where she is now."',
                            speech: [{ speaker: 'npc_jonas', listeners: ['player'],
                                quote: 'I saw Mara in the garden earlier, but I do not know where she is now.' }]
                        }] }]
                });
            const englishJarInput = 'I pick up the glass jar.';
            const englishJar = await turn(englishJarInput,
                intent(englishJarInput, [{ source_quote: englishJarInput,
                    kind: 'transfer', operation: 'take', item_id: 'glass jar' }]),
                null, [], false, { source_quote: englishJarInput,
                    name: 'glass jar', concept_key: 'glass jar',
                    classification: 'established', kind: 'item', place_fit: 'strong',
                    technology_level: 2, supernatural: false, special: false,
                    operation: 'take', desired_state: '',
                    evidence_id: 'author_location_garden',
                    evidence_quote: 'A glass jar rests on the bench.',
                    evidence_relation: 'direct', evidence_term: 'glass jar',
                    rule_id: '', existing_id: '',
                    response: 'You pick up the glass jar.' });
            const englishStoneInput = 'I pick up the small stone.';
            const englishStone = await turn(englishStoneInput,
                intent(englishStoneInput, [{ source_quote: englishStoneInput,
                    kind: 'transfer', operation: 'take', item_id: 'small stone' }]),
                null, [], false, [{ raw: '{broken' }, {
                    source_quote: englishStoneInput, name: 'small stone',
                    concept_key: 'small stone', classification: 'established',
                    kind: 'item', place_fit: 'strong', technology_level: 0,
                    supernatural: false, special: false, operation: 'take',
                    desired_state: '', evidence_id: 'author_location_garden',
                    evidence_quote: 'A small stone lies nearby.',
                    evidence_relation: 'direct', evidence_term: 'small stone',
                    rule_id: '', existing_id: '',
                    response: 'You pick up the small stone.' }]);
            const brokenObjectInput = 'I search for a plain wooden spoon.';
            const brokenObject = await turn(brokenObjectInput,
                intent(brokenObjectInput, [{ source_quote: brokenObjectInput,
                    kind: 'observation', target_id: 'wooden spoon' }]),
                null, [], false, [{ raw: '{broken' }, { raw: '{still broken' }]);
            const englishImpossibleInput = 'I look for a chronal sphere.';
            const englishImpossible = await turn(englishImpossibleInput,
                intent(englishImpossibleInput, [{ source_quote: englishImpossibleInput,
                    kind: 'observation', target_id: 'chronal sphere' }]),
                null, [], false, { source_quote: englishImpossibleInput,
                    name: 'chronal sphere', concept_key: 'chronal sphere',
                    classification: 'incompatible', kind: 'item', place_fit: 'poor',
                    technology_level: 5, supernatural: false, special: true,
                    operation: 'search', desired_state: '',
                    evidence_id: '', evidence_quote: '', evidence_relation: 'none',
                    evidence_term: '', rule_id: '', existing_id: '',
                    response: '' });
            return { single, elifCompound, extraStatus, echoed, silence, gesture, observation, together,
                firstJonas, placeJonas, itemJonas, multiJonas, mappedJonas, proseJonas,
                splitProseJonas, gesturedQuotedJonas, maraQuestion, water,
                waterFollowup, hoseObservation,
                reopen, wedge, jar, disabledStone, wedgeDrop, cup,
                repairedJonas, missingJonas,
                continuity, contradictory, addressed,
                repairedSpeech, heldAtTurn, nextDeparture, departureState, arrival,
                beforeTimeout, timedOut, englishQuestion, englishJar,
                englishStone, brokenObject,
                englishImpossible,
                contextualIsolation: worldForSession(world, { id: 'other_timeline' })
                    .entities.every(entity => !entity.contextualOrigin),
                elifLocation: elifEndLocation,
                elifJourney: elifEndJourney };
        }, { model: liveModel,
            mode: String(process.env.HORDE_DIALOGUE_LIVE_MODE || ''),
            language: String(process.env.HORDE_DIALOGUE_LIVE_LANGUAGE || 'de') });
        if (liveModel) {
            const mode = String(process.env.HORDE_DIALOGUE_LIVE_MODE || 'full');
            if (mode !== 'object' && mode !== 'assessment') {
                assert.equal(result.liveGreeting.delta, 1, JSON.stringify(result.liveGreeting));
                assert.equal(result.liveHelp.delta, 1, JSON.stringify(result.liveHelp));
                assert.equal(result.liveJonas.delta, 1, JSON.stringify(result.liveJonas));
                assert(result.liveJonas.receipt?.speech_attributions?.some(item =>
                    item.speaker === 'npc_jonas'), JSON.stringify(result.liveJonas));
            }
            if (mode !== 'dialogue') {
                assert.equal(result.liveWater.delta, 1, JSON.stringify(result.liveWater));
                assert.equal(result.liveWater.contextualObjects.length, 1,
                    JSON.stringify(result.liveWater));
                assert.equal(result.liveWater.contextualObjects[0].state.interactableState,
                    'closed', JSON.stringify(result.liveWater));
            }
            if (mode === 'object') {
                assert.equal(result.liveInspect?.delta, 1,
                    JSON.stringify(result.liveInspect));
                assert.equal(result.liveInspect.contextualObjects[0].state.interactableState,
                    'closed', JSON.stringify(result.liveInspect));
                assert(result.liveInspect.text.includes(process.env.HORDE_DIALOGUE_LIVE_LANGUAGE === 'en'
                    ? 'closed' : 'geschlossen'),
                    JSON.stringify(result.liveInspect));
                assert.equal(result.liveHose?.delta, 1, JSON.stringify(result.liveHose));
                assert.equal(result.liveHose.contextualObjects.length, 1,
                    JSON.stringify(result.liveHose));
                assert.equal(result.liveHose.objectDecision?.status, 'established',
                    JSON.stringify(result.liveHose));
                assert(result.liveHose.text.includes(process.env.HORDE_DIALOGUE_LIVE_LANGUAGE === 'en'
                    ? 'crack' : 'Riss'), JSON.stringify(result.liveHose));
                assert.equal(result.liveHose.text,
                    result.liveHose.receipt?.action_resolution?.outcome,
                    JSON.stringify(result.liveHose));
                console.log(`Live object result: ${result.liveWater.text}`);
                console.log(`Live follow-up intent: ${JSON.stringify(result.liveInspect.resolvedIntent)}`);
                console.log(`Live follow-up: ${result.liveInspect.text}`);
                console.log(`Live hose observation: ${result.liveHose.text}`);
                console.log(`Live hose assessment: ${JSON.stringify(result.liveHose.objectDecision)}`);
            }
            if (mode === 'assessment')
                console.log(`Live assessment: ${JSON.stringify(result.liveWater.objectDecision)}`);
            console.log(`PASS live ${mode} (${liveModel})`);
            console.log('Closing live browser context');
            await context.close();
            console.log('Closed live browser context');
            return;
        }
        assert.equal(result.single.delta, 1, JSON.stringify(result.single));
        assert(result.single.receipt?.speech_attributions?.some(item =>
            item.speaker === 'elif'), JSON.stringify(result.single.receipt));
        assert(result.single.debugActivities.some(item => item.kind === 'confirmed_dialogue'
            && item.data.speakerId === 'elif'
            && item.data.spokenText === 'Ich möchte heute die Schilder für Mara fertigstellen.'
            && item.data.spokenTextStatus === 'available'),
        'enabled Debug records the actual confirmed NPC words');
        assert(result.single.text.includes('Schilder für Mara'));
        assert.equal(result.elifCompound.delta, 1, JSON.stringify(result.elifCompound));
        assert(result.elifCompound.text.includes('Für uns beide')
            && result.elifCompound.text.includes('Danach'));
        assert.equal(result.extraStatus.delta, 1, JSON.stringify(result.extraStatus));
        assert.equal(result.maraQuestion.delta, 1, JSON.stringify(result.maraQuestion));
        assert(result.maraQuestion.text.includes('weiß aber nicht'));
        assert.equal(result.echoed.delta, 1, JSON.stringify(result.echoed));
        assert.equal(result.echoed.history, 2);
        assert(result.echoed.text.includes('antwortet nicht'));
        assert(!result.echoed.receipt.speech_attributions.some(item => item.speaker === 'elif'));
        assert.equal(result.silence.delta, 1, JSON.stringify(result.silence));
        assert(result.silence.text.includes('antwortet nicht'));
        assert.equal(result.gesture.delta, 1, JSON.stringify(result.gesture));
        assert.equal((result.gesture.text.match(/lächelst/gu) || []).length, 1);
        assert.equal(result.observation.delta, 1, JSON.stringify(result.observation));
        assert(result.observation.text.includes('Apfelbaum')
            && result.observation.receipt.speech_attributions.some(item =>
                item.speaker === 'elif'));
        assert.equal(result.together.delta, 1, JSON.stringify(result.together));
        assert.deepEqual(new Set(result.together.receipt.speech_attributions
            .filter(item => item.speaker !== 'player').map(item => item.speaker)),
        new Set(['mara', 'jonas']));
        for (const key of ['firstJonas', 'placeJonas', 'itemJonas', 'multiJonas',
            'mappedJonas', 'proseJonas', 'splitProseJonas',
            'gesturedQuotedJonas', 'repairedJonas']) {
            const turn = result[key];
            assert.equal(turn.delta, 1, `${key}: ${JSON.stringify(turn)}`);
            const speech = turn.receipt?.speech_attributions?.find(item =>
                item.speaker === 'npc_jonas' && item.listeners.includes('player'));
            assert(speech && turn.receipt.passages.some(passage =>
                passage.id === speech.passage_id && passage.action_id === speech.action_id
                && passage.text.includes(speech.statement)), `${key}: ${JSON.stringify(turn)}`);
            assert(turn.receipt.action_results.some(result => result.action_id === speech.action_id
                && result.outcome === 'succeeded'), `${key}: ${JSON.stringify(turn)}`);
            assert(turn.receipt.events.some(event => event.actor_id === 'npc_jonas'
                && event.action_id === speech.action_id), `${key}: ${JSON.stringify(turn)}`);
        }
        assert(result.multiJonas.text.includes('Apfelbaum')
            && result.multiJonas.text.includes('Dichtung'));
        assert(result.mappedJonas.bindingRepairs.some(repair =>
            repair.type === 'known_reference_id'), JSON.stringify(result.mappedJonas));
        assert(result.proseJonas.bindingRepairs.some(repair =>
            repair.type === 'attribute_unambiguous_npc_quote'), JSON.stringify(result.proseJonas));
        assert.equal(result.splitProseJonas.receipt.speech_attributions.filter(item =>
            item.speaker === 'npc_jonas').length, 2);
        assert(result.repairedJonas.calls.includes('repair'));
        assert.equal(result.missingJonas.delta, 1, JSON.stringify(result.missingJonas));
        assert.equal(result.missingJonas.history, 2);
        assert.equal(result.missingJonas.error, '');
        assert(result.missingJonas.text.includes('Schuppen steht hinter dem Apfelbaum'),
            JSON.stringify(result.missingJonas));
        assert(result.missingJonas.receipt.speech_attributions.some(item =>
            item.speaker === 'npc_jonas' && item.listeners.includes('player')));
        assert.equal(result.water.delta, 1, JSON.stringify(result.water));
        assert.equal(result.water.error, '');
        assert.equal(result.water.contextualObjects.filter(item => item.name === 'Wasserhahn').length, 1);
        assert.equal(result.water.contextualObjects.find(item => item.name === 'Wasserhahn').state.interactableState, 'closed');
        assert(result.water.text.includes('Wasser') && result.water.text.includes('Riss'));
        assert.equal(result.waterFollowup?.delta, 1, JSON.stringify(result.waterFollowup));
        assert.equal(result.waterFollowup.contextualObjects.find(item =>
            item.name === 'Wasserhahn')?.state.interactableState, 'closed');
        assert(result.waterFollowup.text.includes('geschlossen')
            && result.waterFollowup.text.includes('Riss'),
            JSON.stringify(result.waterFollowup));
        assert(!result.waterFollowup.calls.includes('scene'),
            JSON.stringify(result.waterFollowup));
        assert(result.hoseObservation.calls.includes('object')
            && result.hoseObservation.text.includes('Riss')
            && result.hoseObservation.text.includes('kein Wasser mehr')
            && result.hoseObservation.contextualObjects.length === 1,
            JSON.stringify(result.hoseObservation));
        assert.equal(result.reopen?.delta, 1, JSON.stringify(result.reopen));
        assert.equal(result.reopen.contextualObjects.filter(item => item.name === 'Wasserhahn').length, 1);
        assert.equal(result.reopen.contextualObjects.find(item => item.name === 'Wasserhahn').state.interactableState, 'open');
        assert.equal(result.wedge.delta, 1, JSON.stringify(result.wedge));
        assert(result.wedge.inventory.some(item => item.name === 'Holzkeil'),
            JSON.stringify(result.wedge));
        assert.equal(result.jar.delta, 1, JSON.stringify(result.jar));
        assert.deepEqual(result.jar.receipt?.action_results?.map(item => item.outcome),
            ['succeeded', 'succeeded'], JSON.stringify(result.jar));
        assert(result.jar.inventory.some(item => item.name === 'glass jar'),
            JSON.stringify(result.jar));
        assert.equal(result.disabledStone.delta, 1, JSON.stringify({
            error: result.disabledStone.error, diagnostic: result.disabledStone.diagnostic,
            calls: result.disabledStone.calls, queued: result.disabledStone.queued }));
        assert.deepEqual(result.disabledStone.receipt?.action_results?.map(item => item.outcome),
            ['succeeded', 'blocked'], JSON.stringify(result.disabledStone));
        assert(!result.disabledStone.inventory.some(item => item.name === 'small stone'));
        assert(!result.disabledStone.contextualObjects.some(item => item.name === 'small stone'));
        assert.equal(result.wedgeDrop?.delta, 1, JSON.stringify(result.wedgeDrop));
        assert.equal(result.wedgeDrop.contextualObjects.find(item =>
            item.name === 'Holzkeil')?.state.location, 'garden');
        assert.equal(result.cup.delta, 1, JSON.stringify(result.cup));
        assert.equal(result.cup.contextualObjects.find(item =>
            item.name === 'Tonbecher')?.state.interactableState, 'notched');
        assert.equal(result.contextualIsolation, true);
        assert.equal(result.continuity.delta, 1, JSON.stringify(result.continuity));
        assert(result.continuity.sceneHasActivity && result.continuity.sceneHasKitchen);
        assert.equal(result.contradictory.delta, 1, JSON.stringify(result.contradictory));
        assert(result.contradictory.calls.includes('repair'));
        assert(!result.contradictory.text.includes('Setz dich erst mal hin'));
        assert.equal(result.repairedSpeech.delta, 1, JSON.stringify(result.repairedSpeech));
        assert(result.repairedSpeech.calls.includes('repair'));
        assert(!result.repairedSpeech.receipt.speech_attributions.some(item =>
            item.speaker === 'ghost'));
        assert.equal(result.addressed.delta, 1, JSON.stringify(result.addressed));
        assert.equal(result.heldAtTurn, 'kitchen');
        assert.equal(result.nextDeparture, true, JSON.stringify(result.departureState));
        assert.equal(result.arrival.delta, 1, JSON.stringify(result.arrival));
        assert.equal(result.elifLocation, 'kitchen');
        assert.equal(result.elifJourney, null);
        assert.equal(result.timedOut.version, result.beforeTimeout.version);
        assert.equal(result.timedOut.history, result.beforeTimeout.history);
        assert.equal(result.timedOut.input, '„Elif, was hast du heute mit deinen Pflanzenschildern vor?“');
        assert.equal(result.timedOut.call, 'timeout');
        assert.deepEqual(result.timedOut.calls, ['intent']);
        assert.equal(result.englishQuestion.delta, 1, JSON.stringify(result.englishQuestion));
        assert(result.englishQuestion.text.includes('I saw Mara')
            && result.englishQuestion.receipt.speech_attributions.some(item =>
                item.speaker === 'npc_jonas'));
        assert.equal(result.englishJar.delta, 1, JSON.stringify(result.englishJar));
        assert(result.englishJar.inventory.some(item => item.name === 'glass jar'));
        assert.equal(result.englishStone.delta, 1, JSON.stringify(result.englishStone));
        assert(result.englishStone.inventory.some(item => item.name === 'small stone'));
        assert.equal(result.englishStone.calls.filter(kind => kind === 'object').length, 2);
        assert.equal(result.brokenObject.delta, 1, JSON.stringify(result.brokenObject));
        assert.equal(result.brokenObject.receipt.confirmed_effects.length, 0);
        assert.equal(result.brokenObject.objectDecision?.status, 'model_error');
        assert(result.brokenObject.text.startsWith('You '),
            JSON.stringify(result.brokenObject));
        assert.equal(result.englishImpossible.delta, 1,
            JSON.stringify(result.englishImpossible));
        assert(result.englishImpossible.text.includes('You look for chronal sphere'),
            JSON.stringify(result.englishImpossible));
        assert.equal(result.englishImpossible.receipt.confirmed_effects.length, 0);
        console.log('PASS bilingual linked turns: dialogue, object state, receipt repair, NPC movement, timeout and persistence');
        await context.close();
    } finally {
        if (liveModel) console.log('Closing live browser');
        await browser.close();
        if (liveModel) console.log('Closed live browser');
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
