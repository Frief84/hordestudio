'use strict';
const assert = require('node:assert/strict');
const intent = require('../../worlds/resolved-intent');
const { playerRequestCoverage } = require('../../worlds/scene-draft');

const sourceCases = [
    ['Ich sehe Mara an. Ich beobachte ihre Reaktion.',
        ['Ich sehe Mara an.', 'Ich beobachte ihre Reaktion.']],
    ['Ich gehe zur Tür. Ich gehe zum Tisch. Ich gehe zum Fenster.',
        ['Ich gehe zur Tür.', 'Ich gehe zum Tisch.', 'Ich gehe zum Fenster.']],
    ['Ich winke. Ich winke. Ich winke.',
        ['Ich winke.', 'Ich winke.', 'Ich winke.']],
    ['Ich winke Mara zu. „Mara, ich sehe den defekten Schlauch und ich werde Jonas fragen, ob er ihn heute repariert.“',
        ['Ich winke Mara zu.', '„Mara, ich sehe den defekten Schlauch und ich werde Jonas fragen, ob er ihn heute repariert.“']],
    ['„Mara, ich habe die Tasse gefunden.“ Ich stelle sie auf den Tisch.',
        ['„Mara, ich habe die Tasse gefunden.“', 'Ich stelle sie auf den Tisch.']],
    ['Ich nehme die Axt. Ich gehe in den Garten. Ich sehe Mara an. Ich lege die Axt ab.',
        ['Ich nehme die Axt.', 'Ich gehe in den Garten.', 'Ich sehe Mara an.', 'Ich lege die Axt ab.']],
    ['Wenn die Truhe offen ist, nehme ich die Tasse; andernfalls frage ich Mara und warte.',
        ['Wenn die Truhe offen ist,', 'nehme ich die Tasse;', 'andernfalls frage ich Mara', 'und warte.']],
    ['Ich sage Mara, dass ich den Schlauch gesehen habe, den Schlauch geprüft habe und den Schlauch nach der Reparatur wieder prüfen werde.',
        ['Ich sage Mara, dass ich den Schlauch gesehen habe,', 'den Schlauch geprüft habe', 'und den Schlauch nach der Reparatur wieder prüfen werde.']],
    ['Ich sehe Mara an. Dann spreche ich mit Mara.',
        ['Ich sehe Mara an.', 'Dann spreche ich mit Mara.']]
];
for (const [input, quotes] of sourceCases) {
    const steps = quotes.map(source_quote => ({ source_quote, kind: 'context' }));
    const checked = intent.validate({ protocol: 'resolved_intent_v1', steps }, { input });
    assert(checked.ok, JSON.stringify(checked.errors));
    assert(playerRequestCoverage(input, quotes.map(request => ({ request }))).ok, input);
    const normalized = intent.normalizeProposal({ protocol: 'resolved_intent_v1', steps }, { input });
    assert(intent.validate(normalized, { input }).ok, `normalized: ${input}`);
}
const full = 'Ich sehe Mara an. Ich nehme die Axt. Ich gehe in den Garten.';
assert(!playerRequestCoverage(full, [{ request: 'Ich sehe Mara an.' },
    { request: 'Ich gehe in den Garten.' }]).ok);
assert(!intent.validate({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: 'Ich sehe Mara an.', kind: 'context' },
    { source_quote: 'Mara an. Ich nehme die Axt.', kind: 'context' }
] }, { input: full }).ok);
assert(!intent.validate({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: 'Ich gehe in den Garten.', kind: 'context' },
    { source_quote: 'Ich sehe Mara an.', kind: 'context' }
] }, { input: full }).ok);

const references = [
    { id: 'npc_mara', type: 'npc', name: 'Mara Seidel', aliases: ['Die Gärtnerin'], locationId: 'loc_garten' },
    { id: 'npc_jonas', type: 'npc', name: 'Jonas Weber', locationId: 'loc_kueche' },
    { id: 'npc_elif', type: 'npc', name: 'Elif Demir', locationId: 'loc_wohnzimmer' },
    { id: 'loc_garten', type: 'location', name: 'Garten' }
];
function checkNpc(input, fields, refs = references) {
    return intent.validate({ protocol: 'resolved_intent_v1', steps: [{
        source_quote: input, kind: 'question', utterance: input, ...fields
    }] }, { input, references: refs });
}
for (const value of ['npc_mara', 'Mara', 'mArA', 'Die Gärtnerin']) {
    const result = checkNpc('Ich frage Mara nach der Axt.', { recipient_id: value });
    assert(result.ok, `${value}: ${JSON.stringify(result.errors)}`);
    assert.equal(result.intent.steps[0].recipient_id, 'npc_mara');
}
assert.equal(checkNpc('Ich frage Jonas.', { recipient_id: 'Jonas' }).intent.steps[0].recipient_id, 'npc_jonas');
assert.equal(checkNpc('Ich frage Elif.', { recipient_id: 'Elif' }).intent.steps[0].recipient_id, 'npc_elif');
assert(!checkNpc('Ich frage Mara.', { recipient_id: 'person_mara' }).ok);
assert(!checkNpc('Ich frage Mara.', { recipient_id: 'Marta' }).ok);
assert(!checkNpc('Ich frage Mara.', { recipient_id: 'loc_garten' }).ok);
assert.equal(checkNpc('Ich frage Mara.', { recipient_id: 'Mara' }, [...references,
    { id: 'npc_mara2', type: 'npc', name: 'Mara' }]).errors[0].reason, 'ambiguous_intent_recipient');
const similar = checkNpc('Ich frage Mara.', { recipient_id: 'Mara' }, [...references,
    { id: 'npc_marta', type: 'npc', name: 'Marta' }]);
assert(similar.ok);
assert.equal(similar.intent.steps[0].recipient_id, 'npc_mara');
const multi = checkNpc('Ich frage Mara und Jonas.', { target_ids: ['Mara', 'npc_jonas'] });
assert(multi.ok);
assert.deepEqual(multi.intent.steps[0].target_ids, ['npc_mara', 'npc_jonas']);
const input = 'Ich sehe Mara an. Ich frage Jonas nach der Axt.';
const parts = ['Ich sehe Mara an.', 'Ich frage Jonas nach der Axt.'];
const normalized = intent.normalizeProposal({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: parts[0], kind: 'observation', target_id: 'Mara' },
    { source_quote: parts[1], kind: 'question', recipient_id: 'Jonas', utterance: parts[1] }
] }, { input, references });
const checked = intent.validate(normalized, { input, references });
assert(checked.ok, JSON.stringify(checked.errors));
assert.deepEqual(checked.intent.steps.map(step => step.target_id || step.recipient_id),
    ['npc_mara', 'npc_jonas']);
assert(playerRequestCoverage(input, checked.intent.steps.map(step => ({ request: step.source_quote }))).ok);
const axe = { id: 'item_axt', type: 'item', name: 'Axt', aliases: ['Beil'] };
const use = { kind: 'other', source_quote: 'Ich benutze die Axt am Apfelbaum.' };
assert.equal(intent.itemUseReachFailure(use, [axe], () => ({ ownerId: 'player' }), 'loc_garten'), null);
assert.equal(intent.itemUseReachFailure(use, [axe], () => ({ ownerId: '', locationId: 'loc_garten' }), 'loc_garten'), null);
assert.equal(intent.itemUseReachFailure(use, [axe], () => ({ ownerId: '', locationId: 'loc_garten' }), 'loc_kueche').reason,
    'item_use_out_of_reach');
assert.equal(intent.itemUseReachFailure(use, [axe], () => ({ ownerId: 'npc_mara' }), 'loc_garten').reason,
    'item_use_out_of_reach');
assert.equal(intent.itemUseReachFailure({ kind: 'other', source_quote: 'Ich nutze die Axt am Apfelbaum.' },
    [axe], () => ({ ownerId: 'npc_mara' }), 'loc_garten').reason, 'item_use_out_of_reach');
assert.equal(intent.itemUseReachFailure({ kind: 'other', source_quote: 'Ich benutze die Axtl.' },
    [axe], () => ({ ownerId: 'npc_mara' }), 'loc_garten'), null);
console.log(`P1 regression: ${sourceCases.length} coverage sequences, omission/overlap/order and NPC reference cases passed`);
