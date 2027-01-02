const test = require('node:test');
const assert = require('node:assert/strict');
const intent = require('../resolved-intent');
const scene = require('../scene-draft');
const binding = require('../turn-binding');
const linked = require('../linked-world-actions');
require('../app/turn/resolved-intent-drafts');

const canonical = JSON.parse(require('../../scratch/world-chair-c-engine-2026-11-01-r5.json')[0]
    .bindingResponses[0].request).canonical;
const world = () => ({ id: 'bugfix_fixture', name: 'Bugfix Fixture', outputLanguage: 'de',
    locations: [{ id: 'room', name: 'Raum', description: 'Ein Tisch steht im Raum.', items: [], exits: [] },
        { id: 'store', name: 'Lager', exits: [] }],
    entities: [{ id: 'table', name: 'Holztisch', aliases: ['Tisch'], type: 'interactable', startLocation: 'room' },
        { id: 'key', name: 'Schlüssel', type: 'item', startLocation: 'room' },
        { id: 'cuffs', name: 'Handschellen', aliases: ['Handfesseln'], type: 'item', startLocation: 'room',
            properties: { anchorId: 'table', spatialRelation: 'on' } },
        { id: 'remote_cuffs', name: 'Lagerfesseln', type: 'item', startLocation: 'store' }] });
const session = () => ({ id: 'bugfix_session', playerLocation: 'room', turnCount: 0,
    worldStateVersion: 0, inventory: [], locationStates: {}, sceneItemSeeds: { room: true },
    entityStates: { table: { location: 'room' }, key: { location: 'room', quantity: 1 },
        cuffs: { location: 'room', quantity: 1, anchorId: 'table', spatialRelation: 'on' },
        remote_cuffs: { location: 'store', quantity: 1 } },
    worldClock: { absoluteMinutes: 0, turnCount: 0, bonusTimeMinutes: 0 } });
const ports = { worldForSession: value => value,
    getLocationRef: (value, id) => value.locations.find(place => place.id === id),
    safeJsonClone: structuredClone, worldOutputLanguage: () => 'de', sessionNpcs: () => [],
    getWorldTimeData: () => ({ currentTotalMinutes: 0 }),
    findWorldTravelPath: () => null };
const drafts = globalThis.HordeWorldResolvedIntentDrafts.create(ports);
function prepare(input, raw, w = world(), s = session()) {
    const refs = [...w.locations.map(place => ({ ...place, type: 'location' })),
        ...w.entities.map(entity => ({ ...entity,
            locationId: s.entityStates[entity.id]?.location || entity.startLocation }))];
    let proposal = intent.normalizeProposal(raw, { input, references: refs });
    proposal = intent.splitCoordinatedTransfers(proposal, refs);
    proposal = intent.bindLocalApproaches(proposal, refs, s.playerLocation);
    const checked = intent.validate(proposal, { input, references: refs,
        currentLocationId: s.playerLocation });
    assert.equal(checked.ok, true, JSON.stringify(checked.errors));
    const draft = drafts.buildWorldResolvedIntentDraft(w, s, input, checked.intent, true);
    assert.ok(draft, 'the validated intent must compile');
    const bound = binding.bind(draft.draft, { input, turnId: 'turn_bugfix_fixture',
        references: refs.map(entry => ({ ...entry, reachable: true })),
        playerLocation: s.playerLocation, playerName: '', now: 0,
        prepareCertainEffects: true }, canonical);
    assert.equal(bound.ok, true, JSON.stringify(bound.errors));
    const compiled = scene.compile(bound.draft, { input, location: s.playerLocation,
        playerStart: s.playerLocation, present: [], locations: w.locations.map(place => place.name),
        now: 0, linkedRequired: true, contract: canonical });
    assert.equal(compiled.ok, true, JSON.stringify(compiled.errors));
    return { checked, draft, bound, compiled, w, s };
}
function execute(prepared) {
    const result = linked.executeLinkedActions(prepared.compiled.linkedPlan,
        prepared.w, prepared.s, { worldActionIds: prepared.bound.binding.worldActionIds,
            requireEffectWitnesses: true });
    assert.equal(result.ok, true, JSON.stringify(result.errors));
    return result;
}

test('Intent and binding: recorded local travel, coordinated items, and invalid destination', () => {
    const recorded = { protocol: 'resolved_intent_v1', steps: [{ source_quote: 'du gehst zum tisch',
        kind: 'travel', destination_id: 'table' }] };
    const approach = prepare('du gehst zum tisch', recorded);
    assert.equal(approach.checked.intent.steps[0].operation, 'approach');
    assert.equal(approach.bound.draft.actions[0].kind, 'physical');
    const input = 'Du nimmst den Schlüssel und die Handschellen.';
    const two = prepare(input, { protocol: 'resolved_intent_v1', steps: [{ source_quote: input,
        kind: 'transfer', item_id: 'key' }] });
    assert.deepEqual(two.checked.intent.steps.map(step => step.item_id), ['key', 'cuffs']);
    assert.ok(two.checked.intent.steps.every(step => step.operation === 'take'));
    const partial = intent.splitCoordinatedTransfers({ protocol: 'resolved_intent_v1',
        steps: [{ source_quote: 'Du nimmst den Schlüssel', kind: 'transfer',
            item_id: 'key', operation: 'take' }] }, world().entities, input);
    assert.deepEqual(partial.steps.map(step => step.item_id), ['key', 'cuffs']);
    const also = 'Du nimmst die Handfesseln an dich und auch den Schlüssel.';
    const coordinated = intent.splitCoordinatedTransfers(intent.normalizeProposal({
        protocol: 'resolved_intent_v1', steps: [{ source_quote: also,
            kind: 'transfer', item_id: 'cuffs' }] }, { input: also, references: world().entities }),
    world().entities, also);
    assert.deepEqual(coordinated.steps.map(step => step.item_id), ['cuffs', 'key']);
    assert.ok(coordinated.steps.every(step => step.operation === 'take'));
    const invalid = intent.validate({ protocol: 'resolved_intent_v1', steps: [{
        source_quote: 'go to store', kind: 'travel', destination_id: 'cuffs' }] },
    { input: 'go to store', references: [...world().entities, ...world().locations.map(place => ({ ...place, type: 'location' }))] });
    assert.equal(invalid.ok, false);
});

test('Entity and spatial: local approach and anchored item are reachable; remote stock is blocked', () => {
    const approach = execute(prepare('du gehst zum tisch', {
        protocol: 'resolved_intent_v1', steps: [{ source_quote: 'du gehst zum tisch',
            kind: 'travel', destination_id: 'table' }] }));
    assert.equal(approach.working.prepare().session.playerLocation, 'room');
    const local = execute(prepare('Du nimmst die Handschellen.', {
        protocol: 'resolved_intent_v1', steps: [{ source_quote: 'Du nimmst die Handschellen.',
            kind: 'transfer', item_id: 'cuffs', operation: 'take' }] }));
    assert.equal(local.working.prepare().session.inventory[0].id, 'cuffs');
    const remote = execute(prepare('Du nimmst die Lagerfesseln.', {
        protocol: 'resolved_intent_v1', steps: [{ source_quote: 'Du nimmst die Lagerfesseln.',
            kind: 'transfer', item_id: 'remote_cuffs', operation: 'take' }] }));
    assert.equal([...remote.outcomes.values()][0], 'blocked');
    assert.equal(remote.working.prepare().session.inventory.length, 0);
});

test('Commit and persistence: detached candidate, rollback, retry, and rewind snapshot', () => {
    const input = 'Du nimmst den Schlüssel.';
    const prepared = prepare(input, { protocol: 'resolved_intent_v1', steps: [{
        source_quote: input, kind: 'transfer', item_id: 'key', operation: 'take' }] });
    const original = structuredClone(prepared.s);
    const first = execute(prepared);
    assert.deepEqual(prepared.s, original);
    assert.equal(first.working.prepare().session.inventory[0].id, 'key');
    first.working.rollback();
    assert.deepEqual(prepared.s, original);
    const retry = execute(prepared);
    const committed = retry.working.prepare().session;
    assert.equal(committed.inventory[0].id, 'key');
    assert.deepEqual(original.inventory, []);
    assert.equal(structuredClone(original).worldStateVersion, 0);
});

test('Narration and audit: confirmed effects and block reasons are preserved', () => {
    const input = 'Du nimmst den Schlüssel und die Handschellen.';
    const result = execute(prepare(input, { protocol: 'resolved_intent_v1', steps: [{
        source_quote: input, kind: 'transfer', item_id: 'key' }] }));
    assert.equal(result.confirmedEffects.filter(effect => effect.type === 'item_transfer'
        && effect.result === 'changed').length, 2);
    assert.ok([...result.outcomes.values()].every(value => value === 'succeeded'));
    const blocked = execute(prepare('Du nimmst die Lagerfesseln.', {
        protocol: 'resolved_intent_v1', steps: [{ source_quote: 'Du nimmst die Lagerfesseln.',
            kind: 'transfer', item_id: 'remote_cuffs', operation: 'take' }] }));
    assert.ok([...blocked.blockedReasons.values()].includes('item_out_of_reach'),
        JSON.stringify([...blocked.blockedReasons]));
});
