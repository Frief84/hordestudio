'use strict';
const assert = require('node:assert/strict');
const intent = require('../worlds/resolved-intent');
const { playerRequestCoverage } = require('../worlds/scene-draft');
const binding = require('../worlds/turn-binding');
const scene = require('../worlds/scene-draft');
const linked = require('../worlds/linked-world-actions');
const { functionSource } = require('./app_source');
const vm = require('node:vm');
const references = ['player', 'kitchen', 'hall', 'garden', 'east_gallery', 'npc_mara', 'door_hall', 'brass_key']
    .map(id => ({ id, ...(id === 'brass_key' ? { type: 'item', name: 'brass key' } : {}) }));
const missingDependency = intent.validate({protocol:'resolved_intent_v1',steps:[
    {source_quote:'Try to enter the east gallery; ',kind:'travel',destination_id:'east_gallery'},
    {source_quote:'if that succeeds, take the brass key.',kind:'transfer',operation:'take',item_id:'brass_key',depends_on:[]}
]},{input:'Try to enter the east gallery; if that succeeds, take the brass key.',references});
assert(!missingDependency.ok && missingDependency.errors.some(e=>e.reason==='conditional_dependency_required'));

const sharedQuestion = '„Mara und Jonas, was habt ihr draußen gemacht?“';
const sharedPeople = [{ id: 'npc_mara', name: 'Mara' },
    { id: 'npc_jonas', name: 'Jonas' }];
const splitSharedQuestion = intent.normalizeProposal({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: sharedQuestion, kind: 'question', target_ids: ['npc_mara'],
        utterance: 'Mara und Jonas, was habt ihr draußen gemacht?' },
    { source_quote: sharedQuestion, kind: 'question', target_ids: ['npc_jonas'],
        utterance: 'Mara und Jonas, was habt ihr draußen gemacht?' }
] }, { input: sharedQuestion, people: sharedPeople });
assert.equal(splitSharedQuestion.steps.length, 1);
assert.deepEqual(splitSharedQuestion.steps[0].target_ids, ['npc_mara', 'npc_jonas']);
assert(playerRequestCoverage(sharedQuestion, splitSharedQuestion.steps.map(step =>
    ({ request: step.source_quote }))).ok);
assert(intent.validate(splitSharedQuestion, { input: sharedQuestion,
    references: sharedPeople }).ok);
const firstNameInput = '„Elif, was hast du heute vor?“';
const inferredFirstName = intent.normalizeProposal({ protocol: 'resolved_intent_v1',
    steps: [{ source_quote: firstNameInput, kind: 'question', target_ids: [],
        utterance: 'Elif, was hast du heute vor?' }] }, { input: firstNameInput,
    references: [{ id: 'npc_elif', name: 'Elif Demir', type: 'npc' }] });
assert.deepEqual(inferredFirstName.steps[0].target_ids, ['npc_elif']);
assert(intent.validate(inferredFirstName, { input: firstNameInput,
    references: [{ id: 'npc_elif', name: 'Elif Demir', type: 'npc' }] }).ok);
const ambiguousFirstName = intent.normalizeProposal({ protocol: 'resolved_intent_v1',
    steps: [{ source_quote: firstNameInput, kind: 'question', target_ids: [],
        utterance: 'Elif, was hast du heute vor?' }] }, { input: firstNameInput,
    references: [{ id: 'npc_elif_1', name: 'Elif Demir', type: 'npc' },
        { id: 'npc_elif_2', name: 'Elif Kaya', type: 'npc' }] });
assert.deepEqual(ambiguousFirstName.steps[0].target_ids, [],
    'An ambiguous first name must not silently bind an NPC');
for (const input of ['Setz dich.', 'Sofort!', 'Auf den Stuhl!', 'Nein, auf den anderen.']) {
    const continued = intent.normalizeProposal({ protocol: 'resolved_intent_v1', steps: [
        { source_quote: input, kind: 'activity', activity: input }] }, {
        input, activeAddresseeIds: ['npc_mara'],
        references: [{ id: 'npc_mara', name: 'Mara', type: 'npc' },
            { id: 'npc_jonas', name: 'Jonas', type: 'npc' }] });
    assert.equal(continued.steps[0].kind, 'speech', input);
    assert.deepEqual(continued.steps[0].target_ids, ['npc_mara'], input);
    assert.equal(continued.steps[0].actor_id, undefined, input);
}
const continuedSelfAction = intent.normalizeProposal({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: 'Ich setze mich.', kind: 'activity', activity: 'sitting' }] }, {
    input: 'Ich setze mich.', activeAddresseeIds: ['npc_mara'] });
assert.equal(continuedSelfAction.steps[0].kind, 'activity');
const mistakenPlayerImperative = intent.normalizeProposal({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: 'Sit down.', kind: 'activity', actor_id: 'player',
        activity: 'Sit down.' }] }, {
    input: 'Sit down.', activeAddresseeIds: ['npc_mara'],
    references: [{ id: 'npc_mara', name: 'Mara', type: 'npc' }] });
assert.equal(mistakenPlayerImperative.steps[0].kind, 'speech');
assert.deepEqual(mistakenPlayerImperative.steps[0].target_ids, ['npc_mara']);
const changedAddressee = intent.normalizeProposal({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: 'Jonas, setz dich.', kind: 'activity', activity: 'sitting' }] }, {
    input: 'Jonas, setz dich.', activeAddresseeIds: ['npc_mara'],
    references: [{ id: 'npc_mara', name: 'Mara', type: 'npc' },
        { id: 'npc_jonas', name: 'Jonas', type: 'npc' }] });
assert.deepEqual(changedAddressee.steps[0].target_ids, ['npc_jonas']);
const multipleAddressees = intent.normalizeProposal({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: 'Sofort!', kind: 'activity', activity: 'hurry' }] }, {
    input: 'Sofort!', activeAddresseeIds: ['npc_mara', 'npc_jonas'] });
assert.equal(multipleAddressees.steps[0].kind, 'activity');
const renamedNpc = intent.normalizeProposal({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: 'Lina, setz dich.', kind: 'activity', activity: 'sitting' }] }, {
    input: 'Lina, setz dich.', references: [{ id: 'npc_fairchild',
        name: 'Linda Fairchild', aliases: ['Lina'], type: 'npc' }] });
assert.deepEqual(renamedNpc.steps[0].target_ids, ['npc_fairchild']);
const noInventedAlias = intent.normalizeProposal({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: 'Lina, setz dich.', kind: 'activity', activity: 'sitting' }] }, {
    input: 'Lina, setz dich.', references: [{ id: 'npc_fairchild',
        name: 'Linda Fairchild', type: 'npc' }] });
assert.equal(noInventedAlias.steps[0].kind, 'activity');
const aboutElif = '„Mara, was macht Elif heute?“';
const addressedMara = intent.normalizeProposal({ protocol: 'resolved_intent_v1',
    steps: [{ source_quote: aboutElif, kind: 'question', target_ids: [],
        utterance: 'Mara, was macht Elif heute?' }] }, { input: aboutElif,
    references: [{ id: 'npc_mara', name: 'Mara', type: 'npc' },
        { id: 'npc_elif', name: 'Elif Demir', type: 'npc' }] });
assert.deepEqual(addressedMara.steps[0].target_ids, ['npc_mara'],
    'Mentioning an NPC as the topic must not address that NPC');
const repeatedQuestion = `${sharedQuestion} ${sharedQuestion}`;
const repeated = intent.normalizeProposal({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: sharedQuestion, kind: 'question', target_ids: ['npc_mara'],
        utterance: 'Mara und Jonas, was habt ihr draußen gemacht?' },
    { source_quote: sharedQuestion, kind: 'question', target_ids: ['npc_jonas'],
        utterance: 'Mara und Jonas, was habt ihr draußen gemacht?' }
] }, { input: repeatedQuestion, people: sharedPeople });
assert.equal(repeated.steps.length, 2, 'two actual utterances must not be collapsed');
assert(playerRequestCoverage(repeatedQuestion, repeated.steps.map(step =>
    ({ request: step.source_quote }))).ok);
const twoQuestions = '„Elif, wo sind wir?“ Dann frage ich Mara und Jonas: „Was habt ihr draußen gemacht?“';
const distinctQuestions = intent.normalizeProposal({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: '„Elif, wo sind wir?“', kind: 'question', target_ids: ['npc_elif'],
        utterance: 'Elif, wo sind wir?' },
    { source_quote: 'Dann frage ich Mara und Jonas: „Was habt ihr draußen gemacht?“',
        kind: 'question', target_ids: ['npc_mara', 'npc_jonas'],
        utterance: 'Was habt ihr draußen gemacht?' }
] }, { input: twoQuestions, people: [...sharedPeople,
    { id: 'npc_elif', name: 'Elif' }] });
assert.equal(distinctQuestions.steps.length, 2);
assert(playerRequestCoverage(twoQuestions, distinctQuestions.steps.map(step =>
    ({ request: step.source_quote }))).ok);
assert(intent.validate(distinctQuestions, { input: twoQuestions,
    references: [...sharedPeople, { id: 'npc_elif', name: 'Elif' }] }).ok);
assert(!playerRequestCoverage(twoQuestions, distinctQuestions.steps.slice(1).map(step =>
    ({ request: step.source_quote }))).ok, 'omitted first question must still fail coverage');
for (const scenario of [
    { input: 'Ich schaue durch die Hintertür in den Garten und sage zu Elif: „Meinst du, ein Essen im Garten ist heute eine gute Idee?“',
        steps: [
            { source_quote: 'Ich schaue durch die Hintertür in den Garten', kind: 'observation' },
            { source_quote: 'und sage zu Elif: „Meinst du, ein Essen im Garten ist heute eine gute Idee?“',
                kind: 'question', target_ids: ['npc_elif'],
                utterance: 'Meinst du, ein Essen im Garten ist heute eine gute Idee?' }
        ] },
    { input: 'Ich sage zu Elif: „Mach dir erst deinen Tee.“ Ich setze mich an den Küchentisch.',
        steps: [
            { source_quote: 'Ich sage zu Elif: „Mach dir erst deinen Tee.“',
                kind: 'speech', target_ids: ['npc_elif'], utterance: 'Mach dir erst deinen Tee.' },
            { source_quote: 'Ich setze mich an den Küchentisch.', kind: 'activity',
                activity: 'setze mich an den Küchentisch' }
        ] }
]) {
    const normalized = intent.normalizeProposal({ protocol: 'resolved_intent_v1',
        steps: scenario.steps }, { input: scenario.input });
    assert.equal(normalized.steps.length, 2);
    assert(playerRequestCoverage(scenario.input, normalized.steps.map(step =>
        ({ request: step.source_quote }))).ok);
    assert(intent.validate(normalized, { input: scenario.input,
        references: [{ id: 'npc_elif', name: 'Elif', type: 'npc' }] }).ok);
}

const cases = [
    { input: 'Pick up the brass key, pass through the hall door, and tell Mara “I am here.”',
        steps: [
            { source_quote: 'Pick up the brass key', kind: 'transfer', operation: 'take', item_id: 'brass_key' },
            { source_quote: 'pass through the hall door', kind: 'travel', destination_id: 'hall' },
            { source_quote: 'and tell Mara “I am here.”', kind: 'speech', utterance: 'I am here.' }
        ] },
    { input: 'Geh in den Garten, warte 10 Minuten und grüße Mara.',
        steps: [
            { source_quote: 'Geh in den Garten', kind: 'travel', destination_id: 'garden' },
            { source_quote: 'warte 10 Minuten', kind: 'wait', minutes: 10 },
            { source_quote: 'und grüße Mara', kind: 'speech', utterance: 'grüße Mara' }
        ] },
    { input: 'I am already in the hall; ask Mara about the storm.',
        steps: [
            { source_quote: 'I am already in the hall; ', kind: 'context' },
            { source_quote: 'ask Mara about the storm', kind: 'question', utterance: 'ask Mara about the storm' }
        ] }
];
for (const item of cases) {
    const checked = intent.validate({ protocol: 'resolved_intent_v1', steps: item.steps },
        { input: item.input, references });
    assert(checked.ok, JSON.stringify(checked.errors));
    assert(playerRequestCoverage(item.input,
        checked.intent.steps.map(step => ({ request: step.source_quote }))).ok);
}
assert.equal(intent.validate({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: 'go to the lost place', kind: 'travel', destination_id: 'missing' }
] }, { input: 'go to the lost place', references }).ok, false);
assert.equal(intent.validate({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: 'take the lost item', kind: 'transfer', operation: 'take', item_id: 'lost_item' }
] }, { input: 'take the lost item', references }).ok, false);
assert.equal(intent.validate({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: 'go to the hall', kind: 'travel' }
] }, { input: 'go to the hall', references }).ok, false);
assert.equal(intent.validate({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: 'ask Mara', kind: 'question' }
] }, { input: 'ask Mara', references }).ok, false);
assert.equal(intent.validate({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: 'take the key', kind: 'transfer', operation: 'take', item_id: 'brass key' }
] }, { input: 'take the key', references: [...references,
    { id: 'rusty_key', name: 'brass key', type: 'item' }] }).errors[0].reason,
    'ambiguous_intent_item');
const noisySpeech = intent.normalizeProposal({ protocol: 'resolved_intent_v1', steps: [{
    source_quote: `tell Mara, 'I made it.'`, kind: 'speech',
    utterance: `I made it. 'I made it.' 'I made it.'`
}] }, { people: [{ id: 'npc_mara', name: 'Mara' }] });
assert.equal(noisySpeech.steps[0].utterance, 'I made it.');
assert.deepEqual(noisySpeech.steps[0].target_ids, ['npc_mara']);
assert(intent.validate(noisySpeech, { input: noisySpeech.steps[0].source_quote,
    references }).ok);
const noisyQuotedQuestion = intent.normalizeProposal({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: 'enter the sealed door', kind: 'travel', destination_id: 'door_hall' },
    { source_quote: '"Have you seen the map?"', kind: 'speech', target_ids: ['npc_mara'],
        utterance: 'Have you seen the map?\n\nHave you seen the map?' }
] }, { input: 'Try to enter the sealed door, then ask Mara, "Have you seen the map?"', references });
assert.equal(noisyQuotedQuestion.steps[1].kind, 'question');
assert.equal(noisyQuotedQuestion.steps[1].source_quote, 'ask Mara, "Have you seen the map?"');
assert.equal(noisyQuotedQuestion.steps[1].utterance, 'Have you seen the map?');
const splitSpeechCue = intent.normalizeProposal({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: 'Take the brass key', kind: 'transfer', operation: 'take', item_id: 'brass_key' },
    { source_quote: 'pass through the iron gate', kind: 'travel', destination_id: 'door_hall' },
    { source_quote: 'then tell Mara', kind: 'context', utterance: 'I made it.' },
    { source_quote: '"I made it."', kind: 'speech', target_ids: ['npc_mara'], utterance: 'I made it.' }
] }, { input: 'Take the brass key, pass through the iron gate, then tell Mara "I made it."',
    references, people: [{ id: 'npc_mara', name: 'Mara' }] });
assert.equal(splitSpeechCue.steps.length, 3);
assert.equal(splitSpeechCue.steps[2].source_quote, 'tell Mara "I made it."');
assert(intent.validate(splitSpeechCue, { input: 'Take the brass key, pass through the iron gate, then tell Mara "I made it."',
    references }).ok);
const appearance = { protocol: 'resolved_intent_v1', steps: [
    { source_quote: 'I put on the red cloak', kind: 'appearance', outfit: 'red cloak' },
    { source_quote: 'then sit by the fire.', kind: 'activity', activity: 'sit by the fire' }
] };
assert(intent.validate(appearance, { input: 'I put on the red cloak, then sit by the fire.',
    references }).ok);
assert(!intent.validate({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: 'I put on a coat.', kind: 'appearance', outfit: 'silver armor' }
] }, { input: 'I put on a coat.', references }).ok);
const recoveredAppearance = intent.normalizeProposal({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: 'I put on the silver armor', kind: 'other' }
] }, { input: 'I put on the silver armor', references });
assert.equal(recoveredAppearance.steps[0].kind, 'appearance');
assert.equal(recoveredAppearance.steps[0].outfit, 'silver armor');
const conditional = intent.normalizeProposal({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: 'Try to enter the sealed east gallery', kind: 'travel',
        destination_id: 'east_gallery' },
    { source_quote: 'if that succeeds', kind: 'context' },
    { source_quote: 'take the brass key', kind: 'transfer', operation: 'take',
        item_id: 'brass_key', depends_on: [{ step_index: 0, outcome: 'succeeded' }] }
] }, { input: 'Try to enter the sealed east gallery; if that succeeds, take the brass key.', references });
assert(intent.validate(conditional, { input: 'Try to enter the sealed east gallery; if that succeeds, take the brass key.',
    references }).ok);
assert(!intent.validate({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: 'Wave', kind: 'gesture', depends_on: [{ step_index: 0, outcome: 'succeeded' }] }
] }, { input: 'Wave', references }).ok);
const recoveredSpeechSpan = intent.normalizeProposal({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: 'tell Mara', kind: 'speech', target_ids: ['npc_mara'], utterance: 'I am here.' }
] }, { input: 'Take key, tell Mara "I am here."', references });
assert.equal(recoveredSpeechSpan.steps[0].source_quote, 'tell Mara "I am here.');
assert(intent.validate(recoveredSpeechSpan, { input: 'Take key, tell Mara "I am here."',
    references }).ok);
const noisyFare = intent.normalizeProposal({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: 'Take the ferry', kind: 'transfer',
        operation: 'consume', item_id: 'coins', quantity: 3 },
    { source_quote: 'Take the ferry', kind: 'travel', destination_id: 'market' }
] }, { input: 'Take the ferry to the market.', references: [...references,
    { id: 'market', name: 'Market' }] });
assert.equal(noisyFare.steps.length, 1);
assert.equal(noisyFare.steps[0].kind, 'travel');
assert.equal(noisyFare.steps[0].source_quote, 'Take the ferry to the market.');
assert(intent.validate(noisyFare, { input: noisyFare.steps[0].source_quote,
    references: [...references, { id: 'market', name: 'Market' }] }).ok);
assert.equal(intent.validate({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: 'say hello', kind: 'speech', utterance: 'say goodbye' }
] }, { input: 'say hello', references }).ok, false);
assert.equal(intent.validate({ protocol: 'resolved_intent_v1', steps: [
    { source_quote: 'and speak', kind: 'speech', utterance: 'speak' },
    { source_quote: 'first move', kind: 'travel', destination_id: 'hall' }
] }, { input: 'first move and speak', references }).ok, false);

const failureBuilder = vm.runInNewContext(`(${functionSource('buildWorldResolvedIntentFailureDraft')})`, {
    worldOutputLanguage: () => 'de'
});
const sourceSteps = vm.runInNewContext(`(${functionSource('worldFallbackSourceSteps')})`);
const fixture = JSON.parse(require('./world-chair-c-engine-2026-11-01-r5.json')[0]
    .bindingResponses[0].request);
const failedInput = 'Take the north road, then ask Mara about the bell.';
const fallback = failureBuilder(failedInput, {}, true);
assert.equal(fallback.safeFallback, true);
assert.equal(Object.keys(fallback.draft.actions[0].effects).length, 0);
assert.equal(fallback.draft.actions[0].response[0].events, undefined);
assert.match(fallback.draft.actions[0].response[0].text, /keine bestätigte Auswirkung/u);
const boundFallback = binding.bind(fallback.draft, { ...fixture.context,
    input: failedInput, turnId: 'resolved_intent_fail_closed', playerName: '',
    prepareCertainEffects: true }, fixture.canonical);
assert(boundFallback.ok, JSON.stringify(boundFallback.errors));
const compiledFallback = scene.compile(boundFallback.draft, { input: failedInput,
    location: fixture.context.playerLocation, playerStart: fixture.context.playerLocation,
    present: fixture.context.presentCharacterIds || [],
    locations: fixture.context.references.filter(ref => ref.type === 'location').map(ref => ref.name),
    now: fixture.context.now, linkedRequired: true, contract: fixture.canonical });
assert(compiledFallback.ok, JSON.stringify(compiledFallback.errors));
const fallbackLocation = fixture.context.playerLocation;
const fallbackWorld = { id: 'resolved_intent_fallback_fixture', locations: [
    { id: fallbackLocation, name: fallbackLocation, exits: [] }], entities: [] };
const fallbackSession = { id: 'resolved_intent_fallback_fixture', playerLocation: fallbackLocation,
    turnCount: 0, inventory: [], entityStates: {}, locationStates: {},
    worldClock: { absoluteMinutes: 0, turnCount: 0, bonusTimeMinutes: 0 } };
const beforeFallbackSession = JSON.parse(JSON.stringify(fallbackSession));
const executedFallback = linked.executeLinkedActions(compiledFallback.linkedPlan,
    fallbackWorld, fallbackSession, { worldActionIds: boundFallback.binding.worldActionIds });
assert(executedFallback.ok, JSON.stringify(executedFallback.errors));
assert.equal([...executedFallback.outcomes.values()][0], 'unresolved');
assert.deepEqual(fallbackSession, beforeFallbackSession);
const unboundFallback = failureBuilder(failedInput, {}, false);
const compiledUnboundFallback = scene.compile(unboundFallback.draft, { input: failedInput,
    location: fixture.context.playerLocation, playerStart: fixture.context.playerLocation,
    present: fixture.context.presentCharacterIds || [],
    locations: fixture.context.references.filter(ref => ref.type === 'location').map(ref => ref.name),
    now: fixture.context.now, linkedRequired: true, contract: fixture.canonical });
assert(compiledUnboundFallback.ok, JSON.stringify(compiledUnboundFallback.errors));

const compoundFailureBuilder = vm.runInNewContext(
    `(${functionSource('buildWorldResolvedIntentFailureDraft')})`, {
        worldOutputLanguage: () => 'de', worldFallbackSourceSteps: sourceSteps
    });
const compoundFallback = compoundFailureBuilder(failedInput, {}, true,
    new Error('unknown_intent_item'), { steps: [
        { source_quote: 'Take the north road', kind: 'travel' },
        { source_quote: 'ask Mara about the bell.', kind: 'question' }
    ] });
assert.equal(compoundFallback.draft.actions.length, 2);
assert.equal(compoundFallback.draft.actions.map(action => action.request).join(''), failedInput);
assert(compoundFallback.draft.actions.every(action => !Object.keys(action.effects).length));
const boundCompoundFallback = binding.bind(compoundFallback.draft, { ...fixture.context,
    input: failedInput, turnId: 'resolved_intent_compound_fallback', playerName: '',
    prepareCertainEffects: true }, fixture.canonical);
assert(boundCompoundFallback.ok, JSON.stringify(boundCompoundFallback.errors));
const compiledCompoundFallback = scene.compile(boundCompoundFallback.draft, { input: failedInput,
    location: fixture.context.playerLocation, playerStart: fixture.context.playerLocation,
    present: fixture.context.presentCharacterIds || [],
    locations: fixture.context.references.filter(ref => ref.type === 'location').map(ref => ref.name),
    now: fixture.context.now, linkedRequired: true, contract: fixture.canonical });
assert(compiledCompoundFallback.ok, JSON.stringify(compiledCompoundFallback.errors));

const addressedAction = 'Linda, setz dich.';
const addressedReferences = [{ id: 'npc_linda', name: 'Linda Fairchild', type: 'npc' },
    { id: 'npc_lina', name: 'Lina Fairchild', type: 'npc' }];
for (const kind of ['appearance', 'activity']) {
    const proposal = { protocol: 'resolved_intent_v1', steps: [{
        source_quote: addressedAction, kind,
        ...(kind === 'appearance' ? { outfit: 'dich' } : { activity: addressedAction }),
        actor_id: 'player' }] };
    const normalized = intent.normalizeProposal(proposal, { input: addressedAction,
        references: addressedReferences });
    assert.equal(normalized.steps[0].kind, 'speech');
    assert.deepEqual(normalized.steps[0].target_ids, ['npc_linda']);
    assert.equal(normalized.steps[0].social_purpose, 'action_request');
    assert(intent.validate(normalized, { input: addressedAction,
        references: addressedReferences }).ok);
}
const npcAction = intent.validate({ protocol: 'resolved_intent_v1', steps: [{
    source_quote: 'Linda setzt sich.', kind: 'activity', actor_id: 'npc_linda',
    activity: 'setzt sich' }] }, { input: 'Linda setzt sich.',
    references: addressedReferences });
assert.equal(npcAction.ok, false);
assert(npcAction.errors.some(error => error.reason === 'unconfirmed_npc_actor'));
const selfAction = intent.validate({ protocol: 'resolved_intent_v1', steps: [{
    source_quote: 'Ich setze mich.', kind: 'activity', actor_id: 'player',
    activity: 'setze mich' }] }, { input: 'Ich setze mich.',
    references: addressedReferences });
assert(selfAction.ok);

console.log(`PASS ResolvedIntent contract across ${cases.length} language/compound variants and invalid-reference guards`);
