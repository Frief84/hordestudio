'use strict';
const fs = require('node:fs');
const path = require('node:path');

const localRoot = __dirname;
const earlierRoot = path.resolve(__dirname, '../living_worlds_gameplay_repair_20261113');
const folders = [
    ...fs.readdirSync(localRoot).filter(name => /^live_/.test(name)).map(name => path.join(localRoot, name)),
    ...fs.readdirSync(earlierRoot).filter(name => /^live_.*(corefix|recheck)$/.test(name))
        .map(name => path.join(earlierRoot, name))
].filter(folder => fs.existsSync(path.join(folder, 'turns.jsonl')));

const output = [];
function diagnosis(row) {
    const code = String(row.errorCode || row.error || '');
    if (code.includes('source_coverage')) return {
        file: 'app.js', function: 'interpretResolvedIntent',
        cause: 'The model omitted a source action; source coverage rejected the turn.' };
    if (code.includes('unsupported_or_unbound')) return {
        file: 'app.js', function: 'buildWorldResolvedIntentDraft',
        cause: 'The requested table-surface relation has no supported typed effect.' };
    if (code.includes('item_use_out_of_reach')) return {
        file: 'worlds/resolved-intent.js', function: 'itemUseReachFailure',
        cause: 'The named item was not in player reach at the requested action.' };
    if (code.includes('simultaneous_location_conflict')
        || code.includes('untyped_physical_interaction')
        || code.includes('unknown_intent_item')) return {
        file: 'worlds/resolved-intent.js', function: 'validate',
        cause: 'Semantic validation rejected a conflicting or unbound model proposal.' };
    if (code.includes('context is too small')) return {
        file: 'app.js', function: 'interpretResolvedIntent',
        cause: 'The configured model context cannot fit even the bounded current-turn prompt.' };
    return { file: 'worlds/linked-world-actions.js', function: 'executeLinkedActions',
        cause: 'The execution guard blocked the action in the current Working State; '
            + 'inspect the linked narrative and state diff for the exact condition.' };
}
for (const folder of folders) {
    const rows = fs.readFileSync(path.join(folder, 'turns.jsonl'), 'utf8')
        .trim().split(/\r?\n/).filter(Boolean).map(JSON.parse);
    for (const row of rows) {
        const blockedActions = (row.executedActions || []).filter(action => action.outcome !== 'succeeded');
        if (!row.error && !row.errorCode && !blockedActions.length && !(row.savedMismatch || []).length) continue;
        output.push({
            testId: row.testId,
            run: path.basename(folder),
            input: row.input,
            model: row.model,
            modelConfiguration: row.modelConfiguration,
            modelContext: row.modelContext,
            rawModelResponse: row.rawModelResponse,
            structuredIntent: row.structuredIntent,
            validation: row.validation,
            plannedActions: row.validation?.audit?.binding || null,
            executedActions: row.executedActions,
            receiptSummary: row.validation?.audit?.turnResolution || null,
            blockedActions,
            stateBefore: row.fullFailureState?.before || row.pre,
            stateAfter: row.fullFailureState?.after || row.post,
            stateChanges: row.stateChanges,
            narrative: row.narrative,
            savedState: row.fullFailureState?.saved || row.saved,
            savedMismatch: row.savedMismatch,
            error: row.error,
            errorCode: row.errorCode,
            callAudit: row.callAudit,
            reproduction: row.reproduction,
            traceFile: path.join(folder, 'model_traces.jsonl'),
            diagnosis: diagnosis(row),
            expectedGuard: !row.error && !row.errorCode && !row.savedMismatch?.length
        });
    }
}
const interruptedRun = path.join(localRoot, 'live_long_200', 'turns.jsonl');
if (fs.existsSync(interruptedRun)) {
    const prior = JSON.parse(fs.readFileSync(interruptedRun, 'utf8').trim().split(/\r?\n/).at(-1));
    if (prior.testId === 'L089') output.push({
        testId: 'L090', run: 'live_long_200',
        input: 'Ich kehre in die Küche zurück.',
        modelContext: null, rawModelResponse: null, structuredIntent: null,
        validation: null, plannedActions: null, executedActions: null,
        receiptSummary: null, stateBefore: prior.post, stateAfter: null,
        narrative: null, savedState: prior.saved, savedMismatch: null,
        error: 'REQUEST_FAILED /v1/chat/completions net::ERR_ABORTED; route.fulfill: Route is already handled!',
        errorCode: 'audit_harness_route_after_abort',
        reproduction: { priorTurns: 89, input: 'Ich kehre in die Küche zurück.',
            harness: 'long_session_audit.js before the canceled-route fix' },
        diagnosis: { file: 'scratch/living_worlds_core_consistency_20261113/long_session_audit.js',
            function: 'page.route chat-completion handler',
            cause: 'The test harness tried to fulfill a canceled browser route and exited before recording L090. '
                + 'The complete fresh 200-turn rerun passed.' },
        expectedGuard: false
    });
}
output.push({
    testId: 'Q201_full_import', run: 'live_late_memory_after_200',
    input: 'Wem gehören die Axt und die Tasse jetzt?',
    modelContext: null, rawModelResponse: null, structuredIntent: null,
    validation: null, plannedActions: null, executedActions: null,
    receiptSummary: null, stateBefore: null, stateAfter: null,
    narrative: null, savedState: null, savedMismatch: null,
    error: 'page.evaluate: Target page, context or browser has been closed',
    errorCode: 'audit_full_checkpoint_import_failed',
    reproduction: { checkpoint: 'live_long_200_retry/full_session_checkpoint_200.json',
        checkpointBytes: 154470791, input: 'Wem gehören die Axt und die Tasse jetzt?' },
    diagnosis: { file: 'scratch/living_worlds_core_consistency_20261113/long_session_audit.js',
        function: 'setup page.evaluate',
        cause: 'A fresh Playwright browser closed while setting up the 154 MB formatted checkpoint. '
            + 'An audit-only copy without UI rewind snapshots resumed successfully.' },
    expectedGuard: false
});
fs.writeFileSync(path.join(localRoot, 'failure_records.jsonl'),
    output.map(row => JSON.stringify(row)).join('\n') + (output.length ? '\n' : ''));
console.log(`Recorded ${output.length} rejected or blocked live turns from ${folders.length} runs.`);
