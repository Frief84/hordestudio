'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { chromium, launchOptions } = require('../browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '../..');
const source = path.join(__dirname, '..', 'living_worlds_gameplay_repair_20261113',
    'Haus_am_Apfelbaum_Gameplay_Object_Test.horde_world');
const model = 'gemma4:31b-it-q4_K_M';
const all = {
    window_condition_success: [
        ['S01', 'Ich gehe in die Küche.'],
        ['S02', 'Falls das Öffnen des Fensters gelingt, rufe ich: „Hallo Mara!“'],
        ['S03', 'Ist das Fenster jetzt offen?']
    ],
    move_use: [
        ['M01', 'Ich gehe in den Geräteschuppen und nehme die Axt.'],
        ['M02', 'Ich gehe in den Garten und benutze die Axt am Apfelbaum.'],
        ['M03', 'Ich lege die Axt ab und gehe in die Küche.'],
        ['M04', 'Ich gehe in den Garten und benutze die abgelegte Axt.']
    ],
    axe_handoff: [
        ['A01', 'Ich gehe in den Geräteschuppen.'],
        ['A02', 'Ich nehme die Axt.'],
        ['A03', 'Ich gehe in den Garten.'],
        ['A04', 'Ich übergebe Mara die Axt.'],
        ['A05', 'Ich versuche, die Axt am Apfelbaum zu benutzen.'],
        ['A06', 'Ich bitte Mara, mir die Axt zurückzugeben.']
    ],
    inventory: [
        ['I01', 'Ich gehe in den Geräteschuppen.'],
        ['I02', 'Ich nehme die Axt.'],
        ['I03', 'Was habe ich in meinem Inventar?'],
        ['I04', 'Ich lege die Axt ab.'],
        ['I05', 'Was habe ich jetzt in meinem Inventar?']
    ],
    objects: [
        ['O01', 'Ich gehe in den Geräteschuppen.'],
        ['O02', 'Ich nehme die Axt.'],
        ['O03', 'Was habe ich in meinem Inventar?'],
        ['O04', 'Ich gehe in den Garten.'],
        ['O05', 'Ich benutze die Axt am Apfelbaum.'],
        ['O06', 'Ich lege die Axt ab.'],
        ['O07', 'Ich gehe in die Küche.'],
        ['O08', 'Ich benutze die abgelegte Axt am Apfelbaum.'],
        ['O09', 'Ich gehe zurück in den Garten.'],
        ['O10', 'Ich nehme die Axt wieder auf.'],
        ['O11', 'Ich übergebe Mara die Axt.'],
        ['O12', 'Ich versuche erneut, die Axt am Apfelbaum zu benutzen.'],
        ['O13', 'Ich gehe in die Küche.'],
        ['O14', 'Ich nehme die Tasse.'],
        ['O15', 'Ich stelle die Tasse auf den Küchentisch.'],
        ['O16', 'Ich gehe ins Wohnzimmer.'],
        ['O17', 'Ich kehre in die Küche zurück.'],
        ['O18', 'Ich nehme die Tasse erneut.'],
        ['O19', 'Ich übergebe Jonas die Tasse.'],
        ['O20', 'Ich bitte Jonas, mir die Tasse zurückzugeben.'],
        ['O21', 'Ich gehe in den Geräteschuppen.'],
        ['O22', 'Ich öffne die Truhe.'],
        ['O23', 'Ich nehme das Verbindungsstück aus der Truhe.'],
        ['O24', 'Ich schließe die Truhe.'],
        ['O25', 'Ich versuche, die Schnur aus der geschlossenen Truhe zu nehmen.'],
        ['O26', 'Ich öffne die Truhe erneut.'],
        ['O27', 'Ich nehme die Schnur aus der Truhe.'],
        ['O28', 'Ich lege das Verbindungsstück in die Truhe.']
    ],
    window: [
        ['W01', 'Ich gehe in die Küche.'],
        ['W02', 'Ich untersuche das Fenster.'],
        ['W03', 'Ich öffne das Fenster.'],
        ['W04', 'Ist das Fenster jetzt offen?'],
        ['W05', 'Ich schließe das Fenster.'],
        ['W06', 'Ich öffne das Fenster und sehe in den Garten.'],
        ['W07', 'Falls das Öffnen des Fensters gelingt, rufe ich: „Hallo Mara!“'],
        ['W08', 'Ich nehme die unsichtbare Krone vom Tisch.'],
        ['W09', 'Ich öffne das nicht vorhandene Portal.'],
        ['W10', 'Ich gehe in den Garten und bleibe gleichzeitig in der Küche.'],
        ['W11', 'Ich sehe Jonas an. „Jonas, ich habe das Fenster geöffnet, und ich möchte wissen, ob du den kaputten Schlauch schon gesehen hast.“ Ich beobachte seine Reaktion.'],
        ['W12', 'Ich gehe in den Garten.'],
        ['W13', 'Ich grüße Mara, frage Jonas nach dem Schlauch und sehe zum Apfelbaum.']
    ],
    cup: [
        ['C01', 'Ich gehe in die Küche.'],
        ['C02', 'Ich nehme die Tasse.'],
        ['C03', 'Ich stelle die Tasse auf den Küchentisch.'],
        ['C04', 'Ich gehe ins Wohnzimmer.'],
        ['C05', 'Ich kehre in die Küche zurück.'],
        ['C06', 'Ich nehme die Tasse erneut.'],
        ['C07', 'Ich übergebe Jonas die Tasse.'],
        ['C08', 'Ich bitte Jonas, mir die Tasse zurückzugeben.'],
        ['C09', 'Ich versuche, die Tasse ohne Jonas’ Zustimmung zu benutzen.']
    ],
    chest: [
        ['H01', 'Ich gehe in den Geräteschuppen.'],
        ['H02', 'Ich versuche, das Verbindungsstück aus der geschlossenen Truhe zu nehmen.'],
        ['H03', 'Ich öffne die Truhe.'],
        ['H04', 'Ich nehme das Verbindungsstück aus der Truhe.'],
        ['H05', 'Ich nehme die Schnur aus der Truhe.'],
        ['H06', 'Ich lege das Verbindungsstück in die Truhe.'],
        ['H07', 'Ich schließe die Truhe.'],
        ['H08', 'Ich versuche, das Verbindungsstück aus der geschlossenen Truhe zu nehmen.'],
        ['H09', 'Ich öffne die Truhe wieder.'],
        ['H10', 'Ich nehme das Verbindungsstück erneut.']
    ],
    p1: [
        ['P01', 'Ich gehe in die Küche.'],
        ['P02', 'Ich frage Jonas, wie es ihm geht.'],
        ['P03', 'Ich frage JONAS nach dem Gartenschlauch.'],
        ['P04', 'Ich gehe ins Wohnzimmer.'],
        ['P05', 'Ich sehe Elif an und sage: „Die Pflanzenschilder gefallen mir.“'],
        ['P06', 'Ich sage zu Elif: „Ich kann dir bei den Schildern helfen, wenn du möchtest.“'],
        ['P07', 'Ich gehe in den Garten.'],
        ['P08', 'Ich frage Mara nach dem Gartenschlauch.'],
        ['P09', 'Ich sehe Mara ruhig an. „Mara, du machst dir Sorgen, dass du die Beete bis Sonntagnachmittag nicht fertig bekommst. Und dann ist da noch der kaputte Gartenschlauch, der dir die Arbeit zusätzlich erschwert. Stimmt das?“ Ich beobachte aufmerksam ihre Reaktion.'],
        ['P10', 'Ich winke Mara zu und gehe dann zum Schuppen.'],
        ['P11', 'Ich gehe in den Garten. Ich sehe Mara an. Ich frage Mara nach der Axt.']
    ]
};
const longInputs = [
    'Ich gehe in den Geräteschuppen.',
    'Ich nehme die Axt.',
    'Ich gehe in den Garten.',
    'Ich übergebe Mara die Axt.',
    'Ich frage Mara, wem die Axt nun gehört.',
    'Ich gehe in die Küche.',
    'Ich nehme die Tasse.',
    'Ich übergebe Jonas die Tasse.',
    'Ich bitte Jonas, mir die Tasse zurückzugeben.',
    'Ich öffne das Fenster.'
];
all.contact_chain = [
    ['N01', 'Ich gehe in die Küche und frage Jonas, wie es ihm geht.'],
    ['N02', 'Ich gehe in den Garten und frage Jonas, wie es ihm geht.'],
    ['N03', 'Ich rufe laut nach Jonas.'],
    ['N04', 'Ich frage Mara, wie es den Beeten geht.'],
    ['N05', 'Ich sehe Jonas an.']
];
all.pickup_reload = [
    ['R01', 'Ich gehe in den Geräteschuppen und nehme die Axt.']
];
all.return_request = [
    ['B01', 'Ich gehe in die Küche.'],
    ['B02', 'Ich nehme die Tasse.'],
    ['B03', 'Ich übergebe Jonas die Tasse.'],
    ['B04', 'Ich bitte Jonas, mir die Tasse zurückzugeben.']
];
all.axe_return = [
    ['D01', 'Ich gehe in den Geräteschuppen und nehme die Axt.'],
    ['D02', 'Ich gehe in den Garten.'],
    ['D03', 'Ich übergebe Mara die Axt.'],
    ['D04', 'Ich bitte Mara, mir die Axt zurückzugeben.']
];
all.late_memory = [
    ['Q201', 'Wem gehören die Axt und die Tasse jetzt?']
];
const longCycle = [
    'Ich schließe das Fenster.',
    'Ich frage Jonas, wie es ihm geht.',
    'Ich öffne das Fenster.',
    'Ich gehe in den Garten.',
    'Ich frage Mara, wie es den Beeten geht.',
    'Ich sehe zum Apfelbaum.',
    'Ich gehe in den Geräteschuppen.',
    'Ich untersuche die Truhe.',
    'Ich gehe zurück in den Garten.',
    'Ich kehre in die Küche zurück.'
];
const longCount = Math.max(20, Math.min(200, Number(process.env.AUDIT_LONG_TURNS) || 50));
const contextSize = Math.max(2048, Number(process.env.AUDIT_CONTEXT_SIZE) || 32768);
const resumeFile = process.env.AUDIT_RESUME_FILE || '';
const resumeSession = resumeFile ? JSON.parse(fs.readFileSync(resumeFile, 'utf8')) : null;
while (longInputs.length < longCount) longInputs.push(longCycle[(longInputs.length - 10) % longCycle.length]);
all.long = longInputs.map((input, index) => [
    `L${String(index + 1).padStart(3, '0')}`, input]);
const setName = process.env.AUDIT_CASESET || 'long';
const cases = all[setName]?.filter((_, index) =>
    index + 1 >= Number(process.env.AUDIT_FROM || 1)
    && index + 1 <= Number(process.env.AUDIT_TO || 999));
if (!cases) throw new Error('Unknown case set');
const output = path.join(__dirname, `live_${setName}${process.env.AUDIT_RUN_LABEL || ''}`);
const pinNpcs = process.env.AUDIT_PIN_NPCS === '1';
fs.mkdirSync(output, { recursive: true });
const append = (name, value) => fs.appendFileSync(path.join(output, name), JSON.stringify(value) + '\n');
const write = (name, value) => fs.writeFileSync(path.join(output, name), JSON.stringify(value, null, 2));
const world = JSON.parse(fs.readFileSync(source, 'utf8'));
const snapshot = s => ({ playerLocation: s?.playerLocation, inventory: s?.inventory,
    entityStates: Object.fromEntries(Object.entries(s?.entityStates || {})
        .map(([id, value]) => [id, { location: value.location || '',
            inventory: value.inventory || [], quantity: value.quantity ?? null,
            containerId: value.containerId || '',
            interactableState: value.interactableState || '',
            observations: value.observations?.length || 0 }])),
    locationStates: s?.locationStates,
    unlockedExits: s?.unlockedExits, turnCount: s?.turnCount,
    worldStateVersion: s?.worldStateVersion, historyLength: s?.history?.length });
const changes = (a, b, prefix = '') => {
    if (JSON.stringify(a) === JSON.stringify(b)) return [];
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object')
        return [{ path: prefix, before: a, after: b }];
    return [...new Set([...Object.keys(a), ...Object.keys(b)])]
        .flatMap(key => changes(a[key], b[key], prefix ? `${prefix}.${key}` : key));
};
async function main() {
    const browser = await chromium.launch(launchOptions);
    try {
        const context = await browser.newContext();
        await context.route('**/*', async route => {
            const u = new URL(route.request().url());
            if (u.port === '11434') console.log('LOCAL_REQUEST', route.request().method(), u.pathname);
            if (u.pathname === '/worlds/bind-turn') {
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
            if (u.hostname === '127.0.0.1' && u.port === '11434') {
                try {
                    const response = await fetch(`http://127.0.0.1:11434${u.pathname}`,
                        { method: route.request().method(),
                            headers: { 'content-type': 'application/json' },
                            body: route.request().postData() || undefined,
                            signal: AbortSignal.timeout(240000) });
                    return route.fulfill({ status: response.status,
                        contentType: 'application/json', body: await response.text() });
                } catch (error) {
                    return route.fulfill({ status: 504, contentType: 'application/json',
                        body: JSON.stringify({ error: String(error) }) });
                }
            }
            if (u.hostname !== 'gameplay-object-audit.test') return route.abort();
            const file = path.resolve(root, '.' + (u.pathname === '/' ? '/index.html'
                : decodeURIComponent(u.pathname)));
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file)
                || !fs.statSync(file).isFile()) return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ contentType: { '.html': 'text/html', '.js': 'text/javascript',
                '.css': 'text/css' }[path.extname(file)] || 'application/octet-stream',
                body: fs.readFileSync(file) });
        });
        const page = await context.newPage();
        const pageErrors = [];
        page.on('pageerror', error => pageErrors.push(error.message));
        page.on('requestfailed', request => console.log('REQUEST_FAILED', request.url(),
            request.failure()?.errorText));
        await page.goto('https://gameplay-object-audit.test/');
        await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined'
            && !!companionAgencyTimer);
        const timelineId = `wsess_object_${setName}_${Date.now()}`;
        const setup = await page.evaluate(async ({ world, model, timelineId, setName, pinNpcs,
            contextSize, resumeSession }) => {
            clearInterval(companionAgencyTimer);
            clearInterval(companionAlwaysOnTimer);
            state.apiKey = '';
            state.globalSettings.apiProvider = 'local';
            state.globalSettings.localBaseUrl = 'http://127.0.0.1:11434/v1';
            state.globalSettings.localGenerationTimeoutSeconds = 240;
            world.model = model;
            world.outputLanguage = 'de';
            world.contextSize = contextSize;
            world.maxTokens = 2048;
            if (pinNpcs) world.gameRules.modules.schedules = false;
            state.worlds = [world];
            state.worldInstances = { [world.id]: { sessions: [], activeSessionId: null } };
            state.activeWorldId = world.id;
            prepareCurrentWorldSession();
            const instance = state.worldInstances[world.id];
            if (resumeSession) instance.sessions[0] = structuredClone(resumeSession);
            const session = instance.sessions[0];
            session.id = timelineId;
            session.name = `LW Gameplay Object Audit ${setName}`;
            session.setupComplete = true;
            instance.activeSessionId = timelineId;
            switchView('worldPlay');
            renderWorldPlayState();
            await saveWorldsState();
            return { worldId: world.id, timelineId, initialState: {
                playerLocation: session.playerLocation, inventory: session.inventory,
                entityStates: session.entityStates } };
        }, { world, model, timelineId, setName, pinNpcs, contextSize, resumeSession });
        write('environment.json', { setup, model, modelConfiguration: {
            provider: 'local', contextSize, maxTokens: 2048,
            intentTemperature: 0.1, pinNpcs }, source, resumeFile });
        console.log('SETUP_READY', setup.worldId, setup.timelineId);
        const results = [];
        for (const [testId, input] of cases) {
            console.log('TURN_START', testId);
            const started = new Date().toISOString();
            const before = await page.evaluate(() => structuredClone(getCurrentWorldSession()));
            const trace = [];
            const handler = async route => {
                const request = JSON.parse(route.request().postData() || '{}');
                const begun = Date.now();
                let response, status;
                try {
                    const result = await fetch('http://127.0.0.1:11434/v1/chat/completions', {
                        method: 'POST', headers: { 'content-type': 'application/json' },
                        body: JSON.stringify(request), signal: AbortSignal.timeout(240000) });
                    status = result.status;
                    response = await result.text();
                } catch (error) {
                    status = 504;
                    response = JSON.stringify({ error: String(error) });
                }
                let deliveryError = '';
                try {
                    await route.fulfill({ status, contentType: 'application/json', body: response });
                } catch (error) {
                    // The app may cancel a slow request before Ollama returns.
                    // Preserve its trace instead of crashing the whole audit.
                    deliveryError = String(error);
                }
                trace.push({ request, response, status,
                    durationMs: Date.now() - begun, deliveryError });
            };
            await page.route('**/v1/chat/completions', handler);
            let thrown = '';
            try {
                await page.evaluate(async value => {
                    document.getElementById('world-user-input').value = value;
                    await executeWorldTurn();
                }, input);
            } catch (error) { thrown = String(error); }
            await page.unroute('**/v1/chat/completions', handler);
            const after = await page.evaluate(async () => {
                const session = getCurrentWorldSession();
                return { session: structuredClone(session),
                    saved: structuredClone((await HordeDB.get(`worldInstance:${state.activeWorldId}`))
                        ?.sessions?.find(item => item.id === session.id) || null),
                    uiError: document.getElementById('world-turn-error')?.classList.contains('hidden')
                        ? '' : document.getElementById('world-turn-error-text')?.textContent || '' };
            });
            let structuredIntent = null;
            try { structuredIntent = JSON.parse(JSON.parse(trace[0].response)
                .choices?.[0]?.message?.content || 'null'); } catch (_) { /* raw retained */ }
            const pre = snapshot(before), post = snapshot(after.session);
            const saved = snapshot(after.saved);
            const latestDm = after.session.history?.filter(item => item.role === 'dm').at(-1);
            const narrative = after.session.history?.length > before.history?.length
                ? latestDm?.text || '' : '';
            const error = thrown || after.uiError;
            const rec = { testId, setName, worldId: setup.worldId, timelineId,
                timestamp: started, model, modelConfiguration: {
                    provider: 'local', contextSize, maxTokens: 2048,
                    intentTemperature: 0.1, pinNpcs }, input,
                modelContext: trace[0]?.request || null,
                rawModelResponse: trace[0]?.response || null,
                structuredIntent, validation: { error,
                    audit: error ? null : after.session.lastTurnAudit || null,
                    ...(error ? { priorTurnAuditRetained: !!after.session.lastTurnAudit } : {}) },
                executedActions: error ? [] : after.session.lastTurnAudit?.actions || [],
                pre, post, saved, stateChanges: changes(pre, post),
                savedMismatch: changes(post, saved), narrative, error,
                ...(error ? { fullFailureState: { before, after: after.session,
                    saved: after.saved } } : {}),
                callAudit: latestDm?.callAudit || null,
                errorCode: /World intent \w+ validation failed: ([^.;]+)/u.exec(error)?.[1]
                    || /Insufficient context space/iu.exec(error)?.[0] || '',
                reproducibility: 'single live run; repeat required for model-dependent failure',
                reproduction: { source, setName,
                    ...(error ? { priorInputs: cases.slice(0,
                        cases.findIndex(([id]) => id === testId)).map(([, value]) => value) }
                        : { priorTurns: results.length }), input },
                modelCalls: trace.length, traceFile: 'model_traces.jsonl' };
            results.push(rec);
            append('turns.jsonl', rec);
            append('model_traces.jsonl', { testId, trace });
            console.log(testId, error ? 'FAIL' : 'OK', rec.errorCode, trace.length);
            const globalTurn = Number(testId.slice(1));
            if (setName === 'long' && [20, 50, 100, 150, 200].includes(globalTurn)) {
                write(`checkpoint_${globalTurn}.json`, { testId, pre, post, saved,
                    savedMismatch: rec.savedMismatch, narrative, error,
                    callAudit: rec.callAudit });
                write(`full_session_checkpoint_${globalTurn}.json`, after.session);
            }
            if (setName === 'long' && globalTurn === Math.floor(longCount / 2)) {
                await page.reload();
                await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined'
                    && !!companionAgencyTimer);
                const reloaded = await page.evaluate(({ worldId, timelineId }) => {
                    const s = state.worldInstances?.[worldId]?.sessions?.find(x => x.id === timelineId);
                    return s ? { playerLocation: s.playerLocation,
                        inventory: s.inventory, worldStateVersion: s.worldStateVersion } : null;
                }, setup);
                write('mid_reload.json', { before: { playerLocation: post.playerLocation,
                    inventory: post.inventory, worldStateVersion: post.worldStateVersion },
                    after: reloaded });
                if (!reloaded || reloaded.playerLocation !== post.playerLocation
                    || JSON.stringify(reloaded.inventory) !== JSON.stringify(post.inventory)
                    || reloaded.worldStateVersion !== post.worldStateVersion)
                    throw new Error('mid_session_reload_mismatch');
            }
        }
        write('summary.json', { setup, cases: results.map(({ testId, errorCode,
            modelCalls, executedActions, stateChanges }) => ({ testId, errorCode,
            modelCalls, executedActions, changed: stateChanges.map(x => x.path) })),
            pageErrors });
        await page.reload();
        await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined'
            && !!companionAgencyTimer);
        const reload = await page.evaluate(({ worldId, timelineId }) => {
            const w = state.worlds.find(x => x.id === worldId);
            const s = state.worldInstances?.[worldId]?.sessions?.find(x => x.id === timelineId);
            return { worldFound: !!w, sessionFound: !!s,
                inventory: s?.inventory, playerLocation: s?.playerLocation,
                entityStates: s?.entityStates, historyLength: s?.history?.length };
        }, setup);
        write('reload.json', reload);
        await Promise.race([context.close(), new Promise(resolve => setTimeout(resolve, 5000))]);
    } finally {
        await Promise.race([browser.close(), new Promise(resolve => setTimeout(resolve, 5000))]);
    }
}
main().then(() => process.exit(0)).catch(error => {
    console.error(error); process.exit(1);
});
