'use strict';
const fs = require('node:fs');
const path = require('node:path');
const intent = require('../../worlds/resolved-intent');
const { playerRequestCoverage } = require('../../worlds/scene-draft');
const prior = path.resolve(__dirname, '../living_worlds_gameplay_audit_20261112');
const world = JSON.parse(fs.readFileSync('C:/Users/Frieder/Downloads/Haus_am_Apfelbaum.horde_world', 'utf8'));
const turns = fs.readFileSync(path.join(prior, 'turns.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
const traces = fs.readFileSync(path.join(prior, 'model_traces.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
const failed = turns.filter(turn => String(turn.error).includes('unknown_intent_recipient'));
const rows = [];
for (const turn of failed) {
    const trace = traces.find(row => row.testId === turn.id)?.trace?.[0];
    const raw = JSON.parse(trace.response).choices?.[0]?.message?.content;
    const proposal = JSON.parse(raw);
    const normalized = intent.normalizeProposal(proposal, {
        input: turn.input, people: world.entities.filter(entity => entity.type === 'npc'),
        references: [...world.entities, ...world.locations]
    });
    const coverage = playerRequestCoverage(turn.input,
        normalized.steps.map(step => ({ request: step.source_quote })));
    const checked = intent.validate(normalized, { input: turn.input,
        references: [...world.entities, ...world.locations] });
    rows.push({ testId: turn.id, input: turn.input,
        rawReferences: proposal.steps.map(step => ({ recipient_id: step.recipient_id,
            target_id: step.target_id, target_ids: step.target_ids })),
        coverage, validation: { ok: checked.ok, errors: checked.errors },
        canonical: checked.intent?.steps.map(step => ({ recipient_id: step.recipient_id,
            target_id: step.target_id, target_ids: step.target_ids })) || null });
}
fs.writeFileSync(path.join(__dirname, 'npc_raw_replay.json'), JSON.stringify(rows, null, 2));
console.log(JSON.stringify(rows.map(({ testId, rawReferences, coverage, validation }) => ({
    testId, rawReferences, coverage: coverage.ok, valid: validation.ok,
    errors: validation.errors.map(error => error.reason)
})), null, 2));
