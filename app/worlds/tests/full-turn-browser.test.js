'use strict';
/**
 * Phase 3 regression: one complete Linked-World turn end-to-end in a real
 * browser, with the model endpoint mocked at the in-page fetch layer.
 *
 * Proves the module-initialization fixes keep a full turn working:
 *  - every classic script in index.html loads (zero pageerror, the
 *    WORLD_MODULES_MISSING gate in app/turn/controller.js passes)
 *  - the single npc-personality.js tag plus the world-time / npc-needs /
 *    npc-health / npc-personality order is live: the turn runs with no
 *    missing-global fallout
 *  - a minimal travel intent resolves against the world's own locations and
 *    the turn completes (turnCount and history advance, no turn error)
 *
 * No live model is contacted: the /chat/completions fetch is intercepted
 * in-page and answered from an in-memory queue. The resolved-intent call is
 * detected by its response_format.json_schema name (or the schema-prompt
 * fallback) and answered with the queued intent; the follow-up narration
 * call is answered with a fixed readable passage. This mirrors the proven
 * scratch/world_resolved_intent_browser_audit.js setup (fixture world with a
 * foyer -> archive exit, local-provider credentials, getWorldTimeData priming).
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('../../scratch/browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '../..');
const HOST = 'full-turn.test';
const NARRATION = "The heavy oak door swings open on iron hinges, and the archive's long shelves of weathered tomes stretch into the lamplight. Dust drifts slowly through the thin beams.";
const TRAVEL_INTENT = {
    protocol: 'resolved_intent_v1',
    steps: [
        { source_quote: 'I enter the archive.', kind: 'travel', destination_id: 'archive' }
    ]
};
const USER_COMMAND = 'I enter the archive.';

(async () => {
    const browser = await chromium.launch(launchOptions);
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    try {
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.hostname !== HOST) return route.abort();
            const target = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
            if (!target.startsWith(root + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
                return route.fulfill({ status: 404, body: '' });
            }
            return route.fulfill({ status: 200, body: fs.readFileSync(target) });
        });

        const page = await context.newPage();
        page.setDefaultTimeout(20000);
        const pageErrors = [];
        page.on('pageerror', error => pageErrors.push(String(error && error.message || error)));

        await page.goto(`https://${HOST}/`, { waitUntil: 'domcontentloaded' });
        // Top-level `let` bindings in classic scripts (companionAgencyTimer, state)
        // live in the global lexical scope, not on `window` — reference them as
        // bare identifiers, like the other passing browser tests.
        await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined'
            && !!companionAgencyTimer, {}, { timeout: 20000 });
        await page.evaluate(() => {
            if (companionAgencyTimer) clearInterval(companionAgencyTimer);
            if (typeof companionAlwaysOnTimer !== 'undefined' && companionAlwaysOnTimer)
                clearInterval(companionAlwaysOnTimer);
            if (typeof worldDirectorRefreshTimer !== 'undefined' && worldDirectorRefreshTimer)
                clearInterval(worldDirectorRefreshTimer);
            const overlay = document.querySelector('#modal-overlay');
            if (overlay) overlay.style.display = 'none';
        });
        // Ensure every global the turn pipeline and the setup below rely on has
        // loaded (classic scripts in index.html run synchronously at parse time).
        await page.waitForFunction(() => Boolean(
            typeof state !== 'undefined' && state
            && typeof prepareCurrentWorldSession === 'function'
            && typeof switchView === 'function'
            && typeof renderWorldPlayState === 'function'
            && typeof getWorldTimeData === 'function'
            && typeof getCurrentWorldSession === 'function'
            && typeof executeWorldTurn === 'function'
        ), {}, { timeout: 20000 });

        // Boot a minimal fixture world (foyer -> archive) and enter world-play,
        // then prime world time and install the in-page fetch mock.
        await page.evaluate(({ intent, narrative }) => {
            const world = {
                id: 'full_turn_fixture',
                name: 'Full-Turn Fixture',
                outputLanguage: 'en',
                model: 'gpt-4o',
                contextSize: 32768,
                maxTokens: 2048,
                dmPrompt: '',
                intro: '',
                startLocationId: 'foyer',
                locations: [
                    { id: 'foyer', name: 'Foyer', description: 'A bright antechamber.',
                      exits: [{ targetLocationId: 'archive' }] },
                    { id: 'archive', name: 'Archive', description: 'Dusty shelves of old tomes.', exits: [] }
                ],
                entities: [],
                kernel: { enabled: true, memoryMode: 'ledger', sceneDrafts: true,
                    serverBindings: false, sceneDraftProtocol: 'scene_draft_v3' },
                hudConfig: { startTimeHours: 8, startTimeMinutes: 0, timeStep: 5 }
            };
            state.worlds = [world];
            state.worldInstances = { [world.id]: { sessions: [], activeSessionId: null } };
            state.activeWorldId = world.id;
            const session = prepareCurrentWorldSession();
            session.setupComplete = true;
            session.playerLocation = 'foyer';
            session.entityStates = {};
            session.playerStats = { coins: 5 };
            switchView('worldPlay');
            renderWorldPlayState();
            // Local-provider credentials make hasApiCredentials() true (no key
            // required) and point apiBase() at a host the fetch mock intercepts.
            state.apiKey = 'offline';
            state.globalSettings.apiProvider = 'local';
            state.globalSettings.localBaseUrl = 'http://127.0.0.1:1234/v1';
            getWorldTimeData(world, session);

            // In-page fetch mock: answer the resolved-intent call from the
            // queued intent, and the narration call with a fixed passage.
            window.__fullTurnIntentQueue = [intent];
            window.__fullTurnNarrative = narrative;
            window.__fullTurnCalls = [];
            const nativeFetch = window.fetch.bind(window);
            window.fetch = async (url, options = {}) => {
                if (String(url).includes('/chat/completions')) {
                    const body = JSON.parse(options.body || '{}');
                    window.__fullTurnCalls.push(body);
                    const isIntent = body.response_format?.json_schema?.name === 'resolved_intent_v1'
                        || String(body.messages?.[0]?.content || '').startsWith('Return one JSON object matching this schema:');
                    if (isIntent) {
                        const next = window.__fullTurnIntentQueue.shift();
                        return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(next) } }] }),
                            { status: 200, headers: { 'Content-Type': 'application/json' } });
                    }
                    return new Response(JSON.stringify({ choices: [{ message: { content: window.__fullTurnNarrative } }] }),
                        { status: 200, headers: { 'Content-Type': 'application/json' } });
                }
                return nativeFetch(url, options);
            };
        }, { intent: TRAVEL_INTENT, narrative: NARRATION });

        const pre = await page.evaluate(() => {
            const session = getCurrentWorldSession();
            return {
                turn: session.turnCount || 0,
                history: session.history.length,
                version: (state.worlds[0].worldStateVersion || 0)
            };
        });
        const pageErrorsBeforeTurn = pageErrors.length;
        await page.evaluate((command) => {
            document.getElementById('world-user-input').value = command;
        }, USER_COMMAND);
        await page.evaluate(() => executeWorldTurn());

        const result = await page.evaluate(() => {
            const session = getCurrentWorldSession();
            const world = state.worlds[0];
            return {
                calls: window.__fullTurnCalls.length,
                turn: session.turnCount || 0,
                history: session.history.length,
                version: (world.worldStateVersion || 0),
                location: session.playerLocation,
                errorText: (document.getElementById('world-turn-error-text')?.textContent || '').trim(),
                lastText: (session.history.at(-1)?.text || '').trim()
            };
        });

        assert.ok(result.turn > pre.turn, `turnCount advanced (before ${pre.turn}, after ${result.turn})`);
        assert.ok(result.history > pre.history, `history grew (before ${pre.history}, after ${result.history})`);
        assert.equal(result.errorText, '', `no world-turn error (got: "${result.errorText}")`);
        assert.ok(result.calls >= 1, `at least one mocked model call was made (got ${result.calls})`);
        assert.ok(result.lastText.length > 0, 'the turn recorded a narration entry');
        assert.equal(pageErrors.length, pageErrorsBeforeTurn,
            `no pageerror during the turn (saw: ${JSON.stringify(pageErrors.slice(pageErrorsBeforeTurn))})`);
        console.log('full-turn-browser: turn completed —', JSON.stringify({
            calls: result.calls,
            turn: result.turn,
            history: result.history,
            versionDelta: result.version - pre.version,
            location: result.location,
            narration: result.lastText.slice(0, 80)
        }));
    } finally {
        await context.close().catch(() => {});
        await browser.close().catch(() => {});
    }
})().then(() => {
    console.log('full-turn-browser: 1 pass');
    process.exitCode = 0;
}).catch(error => {
    console.error(error);
    process.exitCode = 1;
});
