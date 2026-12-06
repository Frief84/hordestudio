'use strict';
const assert = require('node:assert/strict');
const intent = require('../worlds/resolved-intent');
const scene = require('../worlds/scene-draft');
const baseline = require('./living_worlds_gameplay_audit_20261112/world_baseline.json');

const references = [
    ...baseline.locations.map(place => ({ ...place, type: 'location' })),
    ...baseline.npcs.map(person => ({ ...person, type: 'npc' }))
];
const coverage = input => scene.playerRequestCoverage(input,
    intent.recoverDialogue(input, references)?.steps.map(step => ({ request: step.source_quote })) || []);

for (const [input, targets] of [
    ['Ich begrüße Elif und frage sie: „Hallo Elif! Für wen kochst du den Tee? Hast du heute noch etwas vor?“', ['npc_elif']],
    ['Ich frage Jonas: „Wo genau befindet sich der Schuppen, und wonach soll ich in den Kisten suchen?“', ['npc_jonas']],
    ['Ich frage Jonas: „Hast du Mara heute gesehen? Ich dachte, sie wäre im Garten, aber bisher konnte ich sie nirgends entdecken.“', ['npc_jonas']],
    ['Ich frage Jonas: „Wann hast du Mara zuletzt gesehen, und hat sie dir selbst gesagt, dass sie zum Schuppen gehen wollte?“', ['npc_jonas']],
    ['„Mara und Jonas, was habt ihr draußen gemacht?“', ['npc_mara', 'npc_jonas']]
]) {
    const recovered = intent.recoverDialogue(input, references);
    assert(recovered, input);
    assert.equal(recovered.steps.length, 1);
    assert.deepEqual(new Set(recovered.steps[0].target_ids), new Set(targets));
    assert(coverage(input).ok, input);
    assert(intent.validate(recovered, { input, references,
        currentLocationId: 'loc_kueche' }).ok, input);
}
assert.equal(intent.recoverDialogue(
    'Ich betrete die Küche, begrüße Elif und frage sie nach ihren Plänen.', references), null);

const travel = 'Ich gehe in den Schuppen.';
const mapped = intent.validate({ protocol: 'resolved_intent_v1', steps: [{
    source_quote: travel, kind: 'travel', destination_id: 'Schuppen'
}] }, { input: travel, references, currentLocationId: 'loc_garten' });
assert(mapped.ok, JSON.stringify(mapped.errors));
assert.equal(mapped.intent.steps[0].destination_id, 'loc_schuppen');
const entrance = 'Ich suche den Eingang des Schuppens und gehe hinein.';
const mappedEntrance = intent.validate({ protocol: 'resolved_intent_v1', steps: [{
    source_quote: entrance, kind: 'travel', destination_id: 'Eingang des Schuppens'
}] }, { input: entrance, references, currentLocationId: 'loc_garten' });
assert(mappedEntrance.ok, JSON.stringify(mappedEntrance.errors));
assert.equal(mappedEntrance.intent.steps[0].destination_id, 'loc_schuppen');

const faucet = 'Ich drehe den Wasserhahn am Schlauchanschluss vollständig zu.';
const unregistered = intent.validate({ protocol: 'resolved_intent_v1', steps: [{
    source_quote: faucet, kind: 'interaction', operation: 'close', target_id: 'wasserhahn'
}] }, { input: faucet, references, currentLocationId: 'loc_garten' });
assert(!unregistered.ok);
assert(unregistered.errors.some(error => error.reason === 'unknown_intent_target'));
assert.equal(baseline.interactables.length, 0);
assert.equal(baseline.items.length, 0);

console.log('PASS living-world intent: complete dialogue source, group and third-party targeting, mapped shed, unregistered faucet');
