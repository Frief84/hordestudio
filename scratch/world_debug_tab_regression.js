'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '..');

(async () => {
    const browser = await chromium.launch(launchOptions);
    try {
        const context = await browser.newContext();
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.hostname !== 'world-debug.test') return route.abort();
            const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404 });
            return route.fulfill({ contentType: { '.html': 'text/html', '.js': 'text/javascript',
                '.css': 'text/css' }[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto('https://world-debug.test/');
        await page.waitForFunction(() => typeof worldTurnDebugRows === 'function'
            && typeof companionAgencyTimer !== 'undefined'
            && !!document.querySelector('[data-world-status-tab="debug"]')?.onclick);
        const result = await page.evaluate(() => {
            clearInterval(companionAgencyTimer); clearInterval(companionAlwaysOnTimer);
            const world = { id: 'debug_fixture', name: 'Debug Fixture', startLocationId: 'home',
                locations: [{ id: 'home', name: 'Home', exits: [] }],
                entities: [{ id: 'npc_elif', type: 'npc', name: 'Elif', startLocation: 'home' }],
                hudConfig: { startTimeHours: 8, stats: [], showClock: true } };
            const receiptId = 'turn_fixture_9';
            const session = { id: 'session_fixture', name: 'Fixture', playerLocation: 'home',
                turnCount: 9, worldStateVersion: 9, entityStates: { npc_elif: { location: 'home',
                    status: 'alive', goal: 'Finish the signs' } }, inventory: [], quests: [], turnEvents: [],
                history: [
                    { id: 'u9', role: 'user', text: 'Ich frage Elif: Wen hast du gesprochen?', location: 'home' },
                    { id: 'd9', role: 'dm', text: 'Elif blickt auf und antwortet dir.',
                        debugTurnId: receiptId, debugAttemptId: 'attempt_saved',
                        debugRetryOfAttemptId: 'attempt_failed',
                        worldAudit: { turn: 9, version: 9, accepted: 1, rejected: 0 },
                        callAudit: { calls: [{ kind: 'main', model: 'fixture-model', status: 200,
                            durationMs: 120, attemptId: 'attempt_saved' },
                        { kind: 'receiptRepair', model: 'fixture-model', status: 200,
                            durationMs: 50, attemptId: 'attempt_saved' }] },
                        stateSource: 'tool_call', location: 'home' }
                ],
                worldTurnReceipts: [{ turn: 8, receipt: { turn_id: 'turn_legacy_8', events: [] },
                    audit: { turn: 8, accepted: 0, rejected: [], timestamp: 1 } },
                { turn: 9, receipt: { turn_id: receiptId,
                    events: [{ id: 'evt_wsess_1795427225804_9_2', type: 'observation' }] },
                    audit: { turn: 9, accepted: 1, rejected: [], timestamp: Date.now(),
                        turnResolution: { status: 'repaired', turnId: receiptId } } }],
                worldCallDiagnostics: [{ at: new Date().toISOString(), status: 'failed',
                    reason: 'receipt rejected', errorCode: 'RECEIPT_INVALID', diagnosticId: 'diag_failed',
                    attemptId: 'attempt_failed', retryOfAttemptId: null,
                    turnId: 'turn_failed', worldTurn: 9, input: 'Ich frage Elif: Wen hast du gesprochen?',
                    calls: [{ kind: 'main', model: 'fixture-model', outcome: 'http_error', status: 500 }] }] };
            state.worlds = [world]; state.activeWorldId = world.id;
            state.worldInstances = { [world.id]: { activeSessionId: session.id, sessions: [session] } };
            document.getElementById('modal-overlay')?.classList.add('hidden');
            switchView('worldPlay'); renderWorldPlayState();
            const rows = worldTurnDebugRows(world, session);
            const dialogueIntent = { steps: [{ kind: 'question', target_ids: ['npc_elif'], utterance: 'Wen hast du gesprochen?' }] };
            const claimed = { actions: [{ kind: 'question', status: 'resolved',
                response: [{ text: 'Elif blickt auf und antwortet dir.' }] }] };
            const silence = { actions: [{ kind: 'question', status: 'resolved',
                response: [{ text: 'Elif blickt auf und antwortet nicht.' }] }] };
            const claimedError = worldNpcDialogueEvidence(claimed, dialogueIntent, [{ id: 'npc_elif', name: 'Elif' }]);
            const silenceError = worldNpcDialogueEvidence(silence, dialogueIntent, [{ id: 'npc_elif', name: 'Elif' }]);
            setWorldStatusTab('debug');
            const panel = document.querySelector('.world-status-col');
            const debugVisible = panel.dataset.tab === 'debug'
                && document.querySelector('[data-world-status-tab="debug"]').getAttribute('aria-pressed') === 'true';
            const hasFailed = document.getElementById('world-turn-debug-list').textContent.includes('Failed attempt');
            const hasReceipt = document.getElementById('world-turn-debug-detail').textContent.includes('turn_fixture_9');
            document.getElementById('world-turn-debug-filter').value = 'failed';
            document.getElementById('world-turn-debug-filter').dispatchEvent(new Event('change'));
            const filteredCount = document.querySelectorAll('#world-turn-debug-list button').length;
            const filterWorks = filteredCount === 1;
            document.getElementById('world-turn-debug-filter').value = 'all';
            document.getElementById('world-turn-debug-filter').dispatchEvent(new Event('change'));
            const query = document.getElementById('world-turn-debug-search');
            query.value = 'RECEIPT_INVALID'; query.dispatchEvent(new Event('input'));
            const searchWorks = document.querySelectorAll('#world-turn-debug-list button').length === 1;
            query.value = ''; query.dispatchEvent(new Event('input'));
            const link = document.querySelector('[data-world-message-id="d9"] .world-message-debug-link');
            link?.click();
            const linked = panel.dataset.tab === 'debug' && worldDebugSelectedTurnKey === 'saved:turn_fixture_9';
            applyMultiplayerSnapshot({}, { worldName: 'Shared', hud: {}, history: [] }, 'world');
            setWorldStatusTab('debug');
            const guestSafe = panel.dataset.tab === 'now'
                && getComputedStyle(document.querySelector('[data-world-status-tab="debug"]')).display === 'none'
                && document.getElementById('world-turn-debug-list').textContent === '';
            return { rows: rows.map(row => ({ kind: row.kind, turnId: row.turnId,
                attemptId: row.attemptId, retryOfAttemptId: row.retryOfAttemptId,
                calls: row.calls.length, input: row.input })),
                claimedError, silenceError,
                finalClaimDetected: worldNarrativeClaimsEmptyAnswer('Elif blickt auf und antwortet dir.', dialogueIntent),
                debugVisible, hasFailed, hasReceipt, filterWorks, searchWorks, linked, guestSafe };
        });
        assert.deepEqual(result.rows.map(row => row.kind).sort(), ['committed', 'committed', 'failed']);
        assert.equal(result.rows.find(row => row.kind === 'committed').calls, 2);
        assert.equal(result.rows.find(row => row.turnId === 'turn_fixture_9').retryOfAttemptId, 'attempt_failed');
        assert.equal(result.rows.find(row => row.turnId === 'turn_legacy_8').input, null);
        assert.equal(result.rows.find(row => row.kind === 'failed').attemptId, 'attempt_failed');
        assert.equal(result.rows.find(row => row.kind === 'committed').input, 'Ich frage Elif: Wen hast du gesprochen?');
        assert.equal(result.claimedError[0]?.reason, 'missing_npc_reaction');
        assert.deepEqual(result.silenceError, []);
        for (const key of ['finalClaimDetected', 'debugVisible', 'hasFailed', 'hasReceipt',
            'filterWorks', 'searchWorks', 'linked', 'guestSafe']) assert.equal(result[key], true, key);
        assert.deepEqual(errors, [], 'browser runtime errors');
        console.log('World Debug tab regression passed');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
