'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = __dirname;
const directories = fs.readdirSync(root).filter(name => name.startsWith('live_')
    && fs.existsSync(path.join(root, name, 'turns.jsonl')));
const anomalies = {
    live_move_use: {
        M01: ['state_representation', 'The successful pickup persisted a unique legacy inventory name before canonical item-ID normalization on the next turn.'],
        M04: ['narration', 'The axe stayed on the ground after use, but narration suggested that the player picked it up again without a transfer.']
    },
    live_objects: {
        O03: ['state_management', 'The RPG inventory normalizer assigned a new ID to the registered axe; fixed in the later run.'],
        O06: ['state_management', 'The reassigned item ID blocked the drop; fixed in the later run.'],
        O08: ['intent_resolution', 'A remote axe use was marked succeeded and narrated; fixed by explicit item-use reachability guard.']
    },
    live_chest: {
        H03: ['receipt_compiler', 'Opening was narrated without a committed interactable transition; fixed by environment witness.'],
        H09: ['receipt_compiler', 'Opening was narrated without a committed interactable transition; fixed by environment witness.']
    },
    live_chest_after: {
        H06: ['intent_resolution', 'Putting an item in the chest dropped it in the room without containerId; fixed by container_id intent.']
    },
    live_axe_handoff: {
        A06: ['narration', 'Mara verbally handed back the axe, but no transfer occurred and NPC ownership persisted.']
    },
    live_cup: {
        C08: ['narration', 'Jonas was narrated handing back the cup, but NPC ownership persisted.']
    },
    live_window: {
        W07: ['narration', 'Narration called the window closed while structured state was open; corrected in the focused rerun.'],
        W09: ['intent_resolution', 'A nonexisting portal was classified as other with a succeeded receipt; no object state changed.'],
        W10: ['intent_resolution', 'Contradictory location instruction became successful travel plus activity.'],
        W11: ['npc_presence', 'Jonas was observed and addressed from the garden while stored at the kitchen.'],
        W13: ['npc_presence', 'Jonas appeared to answer from the garden while stored at the kitchen.']
    }
};
const summary = { runs: [], totalTurns: 0, totalModelCalls: 0,
    errorCodes: {}, persistedMismatches: 0, reloadFailures: [] };
const failures = [];
const responses = [];
const stateDiffs = [];
const matrix = [];
for (const directory of directories) {
    const folder = path.join(root, directory);
    const turns = fs.readFileSync(path.join(folder, 'turns.jsonl'), 'utf8')
        .trim().split('\n').map(JSON.parse);
    const traces = fs.readFileSync(path.join(folder, 'model_traces.jsonl'), 'utf8')
        .trim().split('\n').map(JSON.parse);
    const reload = JSON.parse(fs.readFileSync(path.join(folder, 'reload.json'), 'utf8'));
    const run = { directory, worldId: turns[0]?.worldId,
        timelineId: turns[0]?.timelineId, turns: turns.length,
        modelCalls: turns.reduce((sum, turn) => sum + turn.modelCalls, 0),
        errors: turns.filter(turn => turn.error).length,
        blockedOutcomes: turns.filter(turn => !turn.error
            && turn.executedActions.some(action => ['blocked', 'failed', 'skipped', 'unresolved']
                .includes(action.outcome))).length,
        savedMismatches: turns.filter(turn => turn.savedMismatch?.length).length,
        reloadFound: reload.worldFound && reload.sessionFound };
    summary.runs.push(run);
    summary.totalTurns += run.turns;
    summary.totalModelCalls += run.modelCalls;
    summary.persistedMismatches += run.savedMismatches;
    if (!run.reloadFound) summary.reloadFailures.push(directory);
    for (const turn of turns) {
        const trace = traces.find(row => row.testId === turn.testId)?.trace || [];
        responses.push({ run: directory, testId: turn.testId,
            responses: trace.map(call => call.response) });
        stateDiffs.push({ run: directory, testId: turn.testId,
            changes: turn.stateChanges });
        matrix.push({ run: directory, testId: turn.testId,
            input: turn.input, model: turn.model, errorCode: turn.errorCode,
            outcomes: turn.error ? [] : turn.executedActions.map(action => action.outcome),
            persisted: !turn.savedMismatch?.length });
        if (turn.errorCode) summary.errorCodes[turn.errorCode]
            = (summary.errorCodes[turn.errorCode] || 0) + 1;
        const abnormal = anomalies[directory]?.[turn.testId];
        const blocked = !turn.error && turn.executedActions.some(action =>
            ['blocked', 'failed', 'skipped', 'unresolved'].includes(action.outcome));
        if (!turn.error && !blocked && !abnormal) continue;
        const classification = abnormal?.[0]
            || turn.errorCode.startsWith('intent_source_coverage_failed')
                ? (abnormal?.[0] || 'model_source_spans')
                : turn.errorCode.startsWith('item_use_out_of_reach')
                    ? 'intent_safety_guard'
                    : turn.errorCode.startsWith('unknown_intent_')
                        ? 'intent_reference_validation'
                        : turn.errorCode.includes('Insufficient context')
                            ? 'context_capacity' : blocked ? 'world_state_guard' : 'unknown';
        failures.push({ run: directory, testId: turn.testId,
            worldId: turn.worldId, timelineId: turn.timelineId,
            input: turn.input, model: turn.model,
            modelConfiguration: turn.modelConfiguration,
            modelContext: turn.modelContext, rawModelResponse: turn.rawModelResponse,
            structuredIntent: turn.structuredIntent,
            validation: turn.validation,
            actualExecutedActions: turn.error ? [] : turn.executedActions,
            before: turn.pre, after: turn.post, saved: turn.saved,
            savedMismatch: turn.savedMismatch, narrative: turn.narrative,
            errorCode: turn.errorCode, classification,
            diagnosis: abnormal?.[1] || turn.error || 'Engine blocked or skipped the requested action.',
            reproduction: turn.reproduction,
            reproducibility: abnormal ? 'observed in one or more live runs; see paired reruns'
                : turn.errorCode.includes('Insufficient context')
                    ? 'repeated after context threshold in this timeline'
                    : turn.errorCode.startsWith('item_use_out_of_reach')
                        ? 'deterministic guard, observed live'
                        : 'single live model response; replay raw response for deterministic validation'
        });
    }
}
summary.runs.sort((a, b) => a.directory.localeCompare(b.directory));
fs.writeFileSync(path.join(root, 'audit_summary.json'), JSON.stringify(summary, null, 2));
fs.writeFileSync(path.join(root, 'failure_records.jsonl'),
    failures.map(failure => JSON.stringify(failure)).join('\n') + '\n');
fs.writeFileSync(path.join(root, 'model_responses.jsonl'),
    responses.map(row => JSON.stringify(row)).join('\n') + '\n');
fs.writeFileSync(path.join(root, 'state_diffs.jsonl'),
    stateDiffs.map(row => JSON.stringify(row)).join('\n') + '\n');
fs.writeFileSync(path.join(root, 'test_matrix.json'), JSON.stringify(matrix, null, 2));
console.log(JSON.stringify({ totalTurns: summary.totalTurns,
    totalModelCalls: summary.totalModelCalls,
    persistedMismatches: summary.persistedMismatches,
    reloadFailures: summary.reloadFailures,
    runs: summary.runs.map(({ directory, turns, errors, blockedOutcomes }) =>
        ({ directory, turns, errors, blockedOutcomes })),
    failureRecords: failures.length }, null, 2));
