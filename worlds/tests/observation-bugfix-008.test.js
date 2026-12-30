const test = require('node:test');
const assert = require('node:assert/strict');
const intent = require('../resolved-intent');
const scene = require('../scene-draft');
const binding = require('../turn-binding');
const linked = require('../linked-world-actions');
require('../app/turn/resolved-intent-drafts');

const canonical = JSON.parse(require('../../scratch/world-chair-c-engine-2026-11-01-r5.json')[0]
    .bindingResponses[0].request).canonical;
const world = { id: 'observation_fixture', outputLanguage: 'de',
    locations: [{ id: 'room', name: 'Raum', description: 'Ein heller Raum mit einem Tisch und einem Fenster.',
        exits: [{ targetLocationId: 'hall', doorId: 'door', label: 'Tür', lockState: 'closed' }] },
    { id: 'hall', name: 'Flur', description: 'Ein schmaler Flur.', exits: [] }],
    entities: [{ id: 'npc', name: 'Mara', aliases: ['Händler', 'Handwerker'], type: 'npc', startLocation: 'room',
        description: 'Mara trägt eine blaue Jacke und hat eine ruhige Miene.' },
    { id: 'table', name: 'Tisch', type: 'object', startLocation: 'room',
        description: 'Der Tisch ist aus Holz.' },
    { id: 'window', name: 'Fenster', type: 'object', startLocation: 'room',
        description: 'Das Fenster zeigt zum Hof.' },
    { id: 'wagon', name: 'Wagen', type: 'object', startLocation: 'room',
        description: 'Der Wagen hat ein beschädigtes Rad.' }] };
const session = () => ({ id: 'observation_session', playerLocation: 'room', turnCount: 0,
    worldStateVersion: 0, inventory: [], locationStates: {},
    entityStates: { npc: { location: 'room', currentActivity: 'liest ein Buch',
        outfit: 'blaue Jacke' }, table: { location: 'room' }, window: { location: 'room' },
        wagon: { location: 'room' } },
    worldClock: { absoluteMinutes: 0, turnCount: 0, bonusTimeMinutes: 0 } });
const drafts = globalThis.HordeWorldResolvedIntentDrafts.create({
    worldForSession: value => value,
    getLocationRef: (value, id) => value.locations.find(place => place.id === id),
    safeJsonClone: structuredClone, worldOutputLanguage: value => value.outputLanguage,
    sessionNpcs: () => [], getWorldTimeData: () => ({ currentTotalMinutes: 0 }),
    findWorldTravelPath: () => null
});
const cases = [
    ['Ich betrachte den NPC.', [{ kind: 'observation', target_id: 'npc' }]],
    ['Beschreibe, wie der NPC aussieht.', [{ kind: 'observation', target_id: 'npc' }]],
    ['Ich beobachte, was der NPC gerade macht.', [{ kind: 'observation', target_id: 'npc' }]],
    ['Ich betrachte den Tisch.', [{ kind: 'observation', target_id: 'table' }]],
    ['Ich sehe mich im Raum um.', [{ kind: 'observation' }]],
    ['Hallo! Ich schaue mir mein Gegenüber genauer an.', [
        { kind: 'speech', utterance: 'Hallo!', target_ids: ['npc'], source_quote: 'Hallo!' },
        { kind: 'observation', target_id: 'npc', source_quote: ' Ich schaue mir mein Gegenüber genauer an.' }]],
    ['Ich betrachte den Tisch und anschließend das Fenster.', [
        { kind: 'observation', target_id: 'table', source_quote: 'Ich betrachte den Tisch' },
        { kind: 'observation', target_id: 'window', source_quote: ' und anschließend das Fenster.' }]],
    ['Ich versuche, durch die geschlossene Tür zu sehen.', [
        { kind: 'observation', target_id: 'door' }]]
];

test('Eight observation inputs retain targets, all steps, and effect-free receipts', () => {
    for (const [input, requested] of cases) {
        const steps = requested.map(step => ({ source_quote: input, ...step }));
        const refs = [...world.entities, ...world.locations.map(place => ({ ...place, type: 'location' })),
            { id: 'door', name: 'Tür' }];
        const checked = intent.validate({ protocol: 'resolved_intent_v1', steps }, {
            input, references: refs, currentLocationId: 'room' });
        assert.equal(checked.ok, true, `${input}: ${JSON.stringify(checked.errors)}`);
        const prepared = drafts.buildWorldResolvedIntentDraft(world, session(), input,
            checked.intent, true);
        assert.ok(prepared, input);
        assert.equal(prepared.draft.actions.length, requested.length, input);
        const bound = binding.bind(prepared.draft, { input, turnId: 'turn_observation_fixture',
            references: refs, playerLocation: 'room', playerName: '', now: 0,
            prepareCertainEffects: true,
            singleRequest: requested.length === 1 && requested[0].kind === 'observation' }, canonical);
        assert.equal(bound.ok, true, `${input}: ${JSON.stringify(bound.errors)}`);
        const compiled = scene.compile(bound.draft, { input, location: 'room', playerStart: 'room',
            present: ['npc'], locations: ['room', 'hall'], now: 0,
            linkedRequired: true, contract: canonical });
        assert.equal(compiled.ok, true, `${input}: ${JSON.stringify(compiled.errors)}`);
        const result = linked.executeLinkedActions(compiled.linkedPlan, world, session(), {
            worldActionIds: bound.binding.worldActionIds, requireEffectWitnesses: true });
        assert.equal(result.ok, true, `${input}: ${JSON.stringify(result.errors)}`);
        assert.equal(result.confirmedEffects.length, 0, input);
        assert.equal(result.working.prepare().session.playerLocation, 'room', input);
        assert.ok(!result.narrative.includes('Daraus ergibt sich'), input);
        if (input.includes('geschlossene Tür')) {
            assert.equal(result.outcomes.get(bound.draft.actions[0].action_id), 'failed');
            assert.match(result.narrative, /geschlossen/);
        } else assert.ok([...result.outcomes.values()].every(value => value === 'succeeded'), input);
        result.working.rollback();
    }
});

test('NPC answer evidence is scoped to the addressed action; observation needs no reaction', () => {
    const intentSteps = { steps: [
        { kind: 'speech', source_quote: 'Hallo!', target_ids: ['npc'] },
        { kind: 'observation', source_quote: ' Ich schaue mir Mara an.', target_id: 'npc' }] };
    const silent = { actions: [{ request: 'Hallo!', kind: 'speech', status: 'resolved',
        response: [{ text: 'Du grüßt Mara.' }] },
    { request: ' Ich schaue mir Mara an.', kind: 'observation', status: 'resolved',
        response: [{ text: 'Mara trägt eine blaue Jacke.' }] }] };
    assert.deepEqual(drafts.worldNpcDialogueEvidence(silent, intentSteps, [{ id: 'npc', name: 'Mara' }]), []);
    const claimed = structuredClone(silent);
    claimed.actions[0].response[0].text = 'Mara antwortet dir.';
    assert.equal(drafts.worldNpcDialogueEvidence(claimed, intentSteps,
        [{ id: 'npc', name: 'Mara' }])[0].reason, 'missing_npc_reaction');
    claimed.actions[0].response[0] = { text: 'Mara sagt: „Hallo.“',
        speech: [{ speaker: 'npc', quote: 'Hallo.', listeners: ['player'] }] };
    assert.deepEqual(drafts.worldNpcDialogueEvidence(claimed, intentSteps,
        [{ id: 'npc', name: 'Mara' }]), []);
    claimed.actions[0].response = [{ text: 'Du grüßt Mara.' }];
    claimed.reactions = [{ after_action_index: 0, text: 'Mara sagt: „Hallo.“',
        speech: [{ speaker: 'npc', quote: 'Hallo.', listeners: ['player'] }] }];
    assert.deepEqual(drafts.worldNpcDialogueEvidence(claimed, intentSteps,
        [{ id: 'npc', name: 'Mara' }]), []);
    const spaced = structuredClone(intentSteps);
    spaced.steps[0].source_quote = ' Hallo!';
    const unproved = structuredClone(silent);
    unproved.actions[0].response[0].text = 'Mara antwortet dir.';
    assert.equal(drafts.worldNpcDialogueEvidence(unproved, spaced,
        [{ id: 'npc', name: 'Mara' }])[0].reason, 'missing_npc_reaction');
});

test('Observation hides remote, invisible, and private NPC details', () => {
    const distant = session();
    distant.entityStates.npc.location = 'hall';
    const remote = drafts.worldObservationResult(world, distant, 'room', {
        source_quote: 'Ich betrachte den NPC.', target_id: 'npc' });
    assert.equal(remote.status, 'attempted');
    assert.doesNotMatch(remote.text, /Jacke|Buch/u);
    const invisible = session();
    invisible.entityStates.npc.visible = false;
    const hidden = drafts.worldObservationResult(world, invisible, 'room', {
        source_quote: 'Ich betrachte den NPC.', target_id: 'npc' });
    assert.equal(hidden.status, 'attempted');
    assert.doesNotMatch(hidden.text, /Jacke|Buch/u);
    const privateActivity = session();
    privateActivity.entityStates.npc.activityPrivate = true;
    const visible = drafts.worldObservationResult(world, privateActivity, 'room', {
        source_quote: 'Ich beobachte den NPC.', target_id: 'npc' });
    assert.equal(visible.status, 'resolved');
    assert.doesNotMatch(visible.text, /Buch/u);
});

test('Observation obstruction uses the world output language', () => {
    for (const [language, phrase] of [['fr', 'porte est fermée'],
        ['es', 'puerta está cerrada'], ['en', 'door is closed']]) {
        const localized = { ...world, outputLanguage: language };
        const result = drafts.worldObservationResult(localized, session(), 'room', {
            source_quote: 'look through the door', target_id: 'door' });
        assert.equal(result.status, 'attempted');
        assert.match(result.text, new RegExp(phrase, 'u'));
    }
});

test('Descriptive clauses retain the observer, target, and all requested information', () => {
    const matrix = [
        ['Er schaut sie an und beschreibt, wie sie aussieht.',
            [{ source_quote: 'Er schaut sie an', kind: 'observation', actor_id: 'npc', target_id: 'npc' },
                { source_quote: ' und beschreibt, wie sie aussieht.', kind: 'context' }], ['npc']],
        ['Ich betrachte den Händler und seine Kleidung.',
            [{ kind: 'observation', target_id: 'npc' }], ['npc']],
        ['Ich sehe ihn an und möchte wissen, was er trägt.',
            [{ source_quote: 'Ich sehe ihn an', kind: 'observation', target_id: 'npc' },
                { source_quote: ' und möchte wissen, was er trägt.', kind: 'context' }], ['npc']],
        ['Er schaut sie an und beschriebt wie sie aussieht und was sie an hat.',
            [{ source_quote: 'Er schaut sie an', kind: 'observation', actor_id: 'npc', target_id: 'npc' },
                { source_quote: ' und beschriebt wie sie aussieht', kind: 'context' },
                { source_quote: ' und was sie an hat.', kind: 'context' }], ['npc']],
        ['Ich betrachte den Wagen und beschreibe seinen Zustand.',
            [{ source_quote: 'Ich betrachte den Wagen', kind: 'observation', target_id: 'wagon' },
                { source_quote: ' und beschreibe seinen Zustand.', kind: 'context' }], ['wagon']],
        ['Ich sehe mich um und beschreibe den Raum.',
            [{ source_quote: 'Ich sehe mich um', kind: 'observation' },
                { source_quote: ' und beschreibe den Raum.', kind: 'context' }], ['room']],
        ['Ich beobachte den Handwerker und schaue, was er gerade macht.',
            [{ source_quote: 'Ich beobachte den Handwerker', kind: 'observation', target_id: 'npc' },
                { source_quote: ' und schaue, was er gerade macht.', kind: 'context' }], ['npc']],
        ['Ich betrachte die Tür und das Fenster.',
            [{ source_quote: 'Ich betrachte die Tür', kind: 'observation', target_id: 'door' },
                { source_quote: ' und das Fenster.', kind: 'context' }], ['door', 'window']]
    ];
    const refs = [...world.entities, ...world.locations.map(place => ({ ...place, type: 'location' })),
        { id: 'door', name: 'Tür' }];
    for (const [input, raw, targets] of matrix) {
        const proposal = { protocol: 'resolved_intent_v1', steps: raw.map(step => ({
            source_quote: input, ...step })) };
        const normalized = intent.normalizeProposal(proposal, { input, references: refs });
        assert.deepEqual(normalized.steps.map(step => step.kind), targets.map(() => 'observation'), input);
        assert.deepEqual(normalized.steps.map(step => step.target_id), targets, input);
        assert.ok(normalized.steps.every(step => step.actor_id === 'player'), input);
        const checked = intent.validate(normalized, { input, references: refs,
            currentLocationId: 'room' });
        assert.equal(checked.ok, true, `${input}: ${JSON.stringify(checked.errors)}`);
        const prepared = drafts.buildWorldResolvedIntentDraft(world, session(), input,
            checked.intent, true);
        assert.ok(prepared, input);
        assert.equal(prepared.draft.actions.length, targets.length, input);
        const bound = binding.bind(prepared.draft, { input,
            turnId: 'turn_observation_context', references: refs, playerLocation: 'room',
            playerName: '', now: 0, prepareCertainEffects: true,
            singleRequest: targets.length === 1 }, canonical);
        assert.equal(bound.ok, true, `${input}: ${JSON.stringify(bound.errors)}`);
        const compiled = scene.compile(bound.draft, { input, location: 'room', playerStart: 'room',
            present: ['npc'], locations: ['room', 'hall'], now: 0,
            linkedRequired: true, contract: canonical });
        assert.equal(compiled.ok, true, `${input}: ${JSON.stringify(compiled.errors)}`);
        const result = linked.executeLinkedActions(compiled.linkedPlan, world, session(), {
            worldActionIds: bound.binding.worldActionIds, requireEffectWitnesses: true });
        assert.equal(result.ok, true, input);
        assert.equal(result.confirmedEffects.length, 0, input);
        assert.ok([...result.outcomes.values()].every(value => value === 'succeeded'), input);
        assert.doesNotMatch(result.narrative, /bleibt offen|keine sichtbare Veränderung/u, input);
        result.working.rollback();
    }
});

test('Factual context is not promoted into an observation', () => {
    for (const context of [' und es regnet.', ' und der Raum ist dunkel.']) {
        const input = `Ich betrachte den Tisch${context}`;
        const normalized = intent.normalizeProposal({ protocol: 'resolved_intent_v1', steps: [
            { source_quote: 'Ich betrachte den Tisch', kind: 'observation', target_id: 'table' },
            { source_quote: context, kind: 'context' }] },
        { input, references: [...world.entities, ...world.locations] });
        assert.deepEqual(normalized.steps.map(step => step.kind), ['observation', 'context']);
    }
});

test('An observation can bind several registered objects without effects', () => {
    const input = 'Ich betrachte die Tür und das Fenster.';
    const checked = intent.validate({ protocol: 'resolved_intent_v1', steps: [
        { source_quote: input, kind: 'observation', actor_id: 'player',
            target_ids: ['door', 'window'] }] }, { input,
        references: [...world.entities, { id: 'door', name: 'Tür', type: 'object' }] });
    assert.equal(checked.ok, true, JSON.stringify(checked.errors));
    assert.deepEqual(checked.intent.steps[0].target_ids, ['door', 'window']);
    const observed = drafts.worldObservationResult(world, session(), 'room', checked.intent.steps[0]);
    assert.equal(observed.status, 'resolved');
    assert.match(observed.text, /Tür[\s\S]*Fenster/u);
});
