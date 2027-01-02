const test = require('node:test');
const assert = require('node:assert/strict');
const intent = require('../resolved-intent');
const scene = require('../scene-draft');
const binding = require('../turn-binding');
const linked = require('../linked-world-actions');
require('../app/turn/resolved-intent-drafts');

const canonical = JSON.parse(require('../../scratch/world-chair-c-engine-2026-11-01-r5.json')[0]
    .bindingResponses[0].request).canonical;
const world = { id: 'physical_intent_fixture', outputLanguage: 'de',
    locations: [{ id: 'room', name: 'Raum', exits: [] }],
    entities: [{ id: 'linda', name: 'Linda', type: 'npc', startLocation: 'room' },
        { id: 'table', name: 'Wooden table with handcuffs', aliases: ['Tisch'],
            type: 'object', startLocation: 'room' }] };
const refs = [...world.entities, ...world.locations.map(place => ({ ...place, type: 'location' }))];
const session = () => ({ id: 'physical_intent_session', playerLocation: 'room',
    inventory: [], locationStates: {}, entityStates: {
        linda: { location: 'room' }, table: { location: 'room' } },
    worldClock: { absoluteMinutes: 0, turnCount: 0, bonusTimeMinutes: 0 } });
const drafts = globalThis.HordeWorldResolvedIntentDrafts.create({
    worldForSession: value => value,
    getLocationRef: (value, id) => value.locations.find(place => place.id === id),
    safeJsonClone: structuredClone, worldOutputLanguage: value => value.outputLanguage,
    sessionNpcs: () => [], getWorldTimeData: () => ({ currentTotalMinutes: 0 }),
    findWorldTravelPath: () => null
});

const cases = [
    ['Du packt sie an den Haaren drückst ihr Gesicht gewaltsam auf den Tisch dann reist du ihren BH herrunter',
        [{ source_quote: 'Du packt sie an den Haaren', kind: 'interaction', operation: 'approach', target_id: 'linda' },
            { source_quote: ' drückst ihr Gesicht gewaltsam auf den Tisch', kind: 'interaction', operation: 'approach', target_id: 'table' },
            { source_quote: ' dann reist du ihren BH herrunter', kind: 'interaction', operation: 'approach', target_id: 'linda' }], 3],
    ['Du packt sie an den Haaren drückst sie gewaltsam auf den Tisch dann reist du ihren BH herrunter',
        [{ source_quote: 'Du packt sie an den Haaren', kind: 'interaction', operation: 'approach', target_id: 'linda' },
            { source_quote: ' drückst sie gewaltsam auf den Tisch', kind: 'interaction', operation: 'approach', target_id: 'linda' },
            { source_quote: ' dann reist du ihren BH herrunter', kind: 'interaction', operation: 'approach', target_id: 'linda' }], 3],
    ['Du packt Linda an den Haaren drückst sie gewaltsam auf den Tisch',
        [{ source_quote: 'Du packt Linda an den Haaren', kind: 'interaction', operation: 'approach', target_id: 'linda' },
            { source_quote: ' drückst sie gewaltsam auf den Tisch', kind: 'interaction', operation: 'approach', target_id: 'linda',
                depends_on: [{ step_index: 0, outcome: 'succeeded' }] }], 2],
    ['Du packst Linda und drückst sie gewaltsam auf den Tisch',
        [{ source_quote: 'Du packst Linda und drückst sie gewaltsam auf den Tisch', kind: 'other' }], 2]
];

test('Four reported physical intents keep their actions and involved entities', () => {
    for (const [input, raw, count] of cases) {
        const proposal = intent.normalizeProposal({ protocol: 'resolved_intent_v1', steps: raw },
            { input, references: refs });
        assert.equal(proposal.steps.length, count, input);
        assert.ok(proposal.steps.every(step => step.kind === 'interaction'
            && step.operation === 'interact'), input);
        assert.ok(proposal.steps.every(step => step.target_id), input);
        assert.ok(proposal.steps.some(step => step.target_ids?.includes('table')
            || step.target_id === 'table'), input);
        const checked = intent.validate(proposal, { input, references: refs,
            currentLocationId: 'room' });
        assert.equal(checked.ok, true, `${input}: ${JSON.stringify(checked.errors)}`);
        const prepared = drafts.buildWorldResolvedIntentDraft(world, session(), input,
            checked.intent, true);
        assert.ok(prepared, input);
        assert.equal(prepared.draft.actions.length, count, input);
        assert.ok(prepared.draft.actions.every(action => action.status === 'attempted'
            && Object.keys(action.effects || {}).length === 0
            && !action.response[0].events?.some(event => event.status === 'completed')), input);
    }
});

test('Reachability is not contact, and a dependent attempt cannot inherit success', () => {
    const [input, raw] = cases[2];
    const normalized = intent.normalizeProposal({ protocol: 'resolved_intent_v1', steps: raw },
        { input, references: refs });
    const checked = intent.validate(normalized, { input, references: refs,
        currentLocationId: 'room' });
    assert.equal(checked.ok, true);
    const prepared = drafts.buildWorldResolvedIntentDraft(world, session(), input,
        checked.intent, true);
    const bound = binding.bind(prepared.draft, { input, turnId: 'turn_physical_intent',
        references: refs, playerLocation: 'room', playerName: '', now: 0,
        prepareCertainEffects: true }, canonical);
    assert.equal(bound.ok, true, JSON.stringify(bound.errors));
    const compiled = scene.compile(bound.draft, { input, location: 'room', playerStart: 'room',
        present: ['linda'], locations: ['room'], now: 0,
        linkedRequired: true, contract: canonical });
    assert.equal(compiled.ok, true, JSON.stringify(compiled.errors));
    const result = linked.executeLinkedActions(compiled.linkedPlan, world, session(), {
        worldActionIds: bound.binding.worldActionIds, requireEffectWitnesses: true });
    assert.equal(result.ok, true, JSON.stringify(result.errors));
    assert.equal(result.outcomes.get(bound.draft.actions[0].action_id), 'failed');
    assert.equal(result.outcomes.get(bound.draft.actions[1].action_id), 'skipped');
    assert.equal(result.confirmedEffects.length, 0);
    assert.equal(result.verifiedEvents.filter(event => event.status === 'completed').length, 0);
    result.working.rollback();
});

test('A genuine approach still resolves only proximity', () => {
    const input = 'Du gehst zum Tisch.';
    const normalized = intent.normalizeProposal({ protocol: 'resolved_intent_v1', steps: [
        { source_quote: input, kind: 'interaction', operation: 'approach', target_id: 'table' }
    ] }, { input, references: refs });
    assert.equal(normalized.steps[0].operation, 'approach');
});

test('Generic contact chains retain actor, patient, and a second object', () => {
    const genericRefs = [
        { id: 'artisan', name: 'Mechanic', aliases: ['Handwerker'], type: 'npc' },
        { id: 'bench', name: 'Workbench', aliases: ['Werkbank'], type: 'item' }
    ];
    for (const [input, raw] of [
        ['I grab the mechanic and push him against the workbench',
            [{ source_quote: 'I grab the mechanic and push him against the workbench',
                kind: 'other' }]],
        ['Ich packe den Handwerker und drücke ihn auf die Werkbank.',
            [{ source_quote: 'Ich packe den Handwerker und drücke ihn auf die Werkbank.',
                kind: 'other' }]],
        ['I grab the mechanic', [{ source_quote: 'I grab the mechanic',
            kind: 'interaction', operation: 'approach', target_id: 'artisan' }]]
    ]) {
        const proposal = intent.normalizeProposal({ protocol: 'resolved_intent_v1', steps: raw },
            { input, references: genericRefs });
        assert.ok(proposal.steps.every(step => step.kind === 'interaction'
            && step.operation === 'interact' && step.target_id === 'artisan'), input);
        if (proposal.steps.length > 1) assert.ok(proposal.steps[1].target_ids.includes('bench'), input);
        assert.ok(proposal.steps.every(step => !step.actor_id || step.actor_id === 'player'), input);
        const checked = intent.validate(proposal, { input, references: genericRefs,
            currentLocationId: 'room' });
        assert.equal(checked.ok, true, `${input}: ${JSON.stringify(checked.errors)}`);
    }
});

test('A remote entity cannot turn an attempted contact into a completed event', () => {
    const input = 'I grab Linda';
    const remote = session();
    remote.entityStates.linda.location = 'elsewhere';
    const checked = intent.validate(intent.normalizeProposal({ protocol: 'resolved_intent_v1',
        steps: [{ source_quote: input, kind: 'interaction', operation: 'approach',
            target_id: 'linda' }] }, { input, references: refs }),
    { input, references: refs, currentLocationId: 'room' });
    assert.equal(checked.ok, true);
    const prepared = drafts.buildWorldResolvedIntentDraft(world, remote, input,
        checked.intent, true);
    assert.ok(prepared.draft.actions.every(action => action.status !== 'succeeded'
        && !action.response[0].events?.some(event => event.status === 'completed')));
});
