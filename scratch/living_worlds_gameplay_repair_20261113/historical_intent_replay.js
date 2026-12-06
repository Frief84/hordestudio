'use strict';
const fs = require('node:fs');
const path = require('node:path');
const intent = require('../../worlds/resolved-intent');
const { playerRequestCoverage } = require('../../worlds/scene-draft');
const source = path.resolve(__dirname, '../living_worlds_gameplay_audit_20261112');
const world = JSON.parse(fs.readFileSync('C:/Users/Frieder/Downloads/Haus_am_Apfelbaum.horde_world', 'utf8'));
const turns = fs.readFileSync(path.join(source, 'turns.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
const traces = fs.readFileSync(path.join(source, 'model_traces.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
const rows = [];
for (const turn of turns) {
    const trace = traces.find(row => row.testId === turn.id)?.trace?.[0];
    let proposal = null, refs = null, parseError = '';
    try {
        proposal = JSON.parse(JSON.parse(trace.response).choices?.[0]?.message?.content);
        const content = trace.request.messages.find(message => message.content?.startsWith('WORLD REFERENCES'))?.content;
        refs = JSON.parse(content.slice(content.indexOf('\n') + 1,
            content.indexOf('\n\nPLAYER MESSAGE')));
    } catch (error) { parseError = String(error); }
    let normalized = null, checked = null, coverage = null;
    if (proposal) {
        const known = [...world.entities, ...world.locations,
            ...(refs?.items || []).map(item => ({ ...item, type: 'item' })),
            ...(refs?.currentLocation?.exits || []).filter(exit => exit.doorId)
                .map(exit => ({ id: exit.doorId })),
            ...Object.keys(turn.pre?.entityStates || {}).map(id => ({ id }))];
        normalized = intent.normalizeProposal(proposal, { input: turn.input,
            people: refs?.currentLocation?.people || [], references: known });
        coverage = playerRequestCoverage(turn.input,
            normalized.steps.map(step => ({ request: step?.source_quote })));
        checked = intent.validate(normalized, { input: turn.input, references: known });
    }
    rows.push({ testId: turn.id, input: turn.input, priorError: turn.error,
        priorStatus: turn.status, parseError, rawModelResponse: trace?.response || null,
        proposal, normalized, coverage, validation: checked ? {
            ok: checked.ok, errors: checked.errors, canonical: checked.intent?.steps || null
        } : null });
}
const output = path.join(__dirname, 'historical_intent_replay.jsonl');
fs.writeFileSync(output, rows.map(row => JSON.stringify(row)).join('\n') + '\n');
const summary = { total: rows.length,
    parsed: rows.filter(row => row.proposal).length,
    coverageAccepted: rows.filter(row => row.coverage?.ok).length,
    semanticAccepted: rows.filter(row => row.validation?.ok).length,
    changed: rows.filter(row => row.priorError?.includes('unknown_intent_recipient')
        || row.priorError?.includes('intent_source_coverage_failed')).map(row => ({
        testId: row.testId, priorError: row.priorError,
        coverage: row.coverage, validation: row.validation?.errors || [],
        canonical: row.validation?.canonical || null
    })) };
fs.writeFileSync(path.join(__dirname, 'historical_intent_replay_summary.json'),
    JSON.stringify(summary, null, 2));
console.log(JSON.stringify({ total: summary.total, parsed: summary.parsed,
    coverageAccepted: summary.coverageAccepted,
    semanticAccepted: summary.semanticAccepted,
    changed: summary.changed.map(row => ({ testId: row.testId,
        coverage: row.coverage.ok, errors: row.validation.map(error => error.reason) }))
}, null, 2));
