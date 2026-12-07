'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const semantic = require('../worlds/contextual-object-resolution');
const intentApi = require('../worlds/resolved-intent');
const { executeLinkedActions } = require('../worlds/linked-world-actions');

const source = fs.readFileSync(require('node:path').join(__dirname, '../app.js'), 'utf8');
const start = source.indexOf('function buildWorldResolvedIntentDraft(');
const end = source.indexOf('function worldResolvedIntentPeople(', start);
assert(start >= 0 && end > start);
const compile = vm.runInNewContext(`${source.slice(start, end)}; buildWorldResolvedIntentDraft`, {
    worldForSession: world => world,
    getLocationRef: (world, id) => world.locations.find(location => location.id === id),
    safeJsonClone: structuredClone,
    HordeResolvedIntent: intentApi,
    HordeWorldSceneDraft: { playerRequestCoverage: () => ({ ok: true }) },
    worldOutputLanguage: () => 'en'
});

const world = { id: 'chain_fixture', gameRules: { modules: { inventory: true } },
    locations: [{ id: 'workroom', name: 'Workroom',
        description: 'A brass lever and a ceramic tile lie in the workroom.' }],
    entities: [{ id: 'bench', name: 'Bench', type: 'object', locationId: 'workroom' },
        { id: 'worker', name: 'Worker', type: 'npc' }] };
const session = { id: 'chain_session', playerLocation: 'workroom', inventory: [],
    entityStates: { bench: { location: 'workroom' },
        worker: { location: 'workroom', inventory: [] } },
    history: [], turnEvents: [], sceneItemSeeds: {} };
const input = 'I close the brass lever, then move the ceramic tile onto the bench.';
const assessments = [
    { source_quote: 'I close the brass lever', name: 'brass lever',
        concept_key: 'brass lever', kind: 'interactable', operation: 'manipulate',
        desired_state: 'closed', evidence_term: 'brass lever' },
    { source_quote: 'then move the ceramic tile onto the bench.', name: 'ceramic tile',
        concept_key: 'ceramic tile', kind: 'item', operation: 'take',
        desired_state: '', evidence_term: 'ceramic tile' }
].map(item => ({ ...item, classification: 'established', place_fit: 'strong',
    technology_level: 0, supernatural: false, special: false,
    evidence_id: 'author_location_workroom',
    evidence_quote: world.locations[0].description, evidence_relation: 'direct',
    rule_id: '', response: '' }));
const decisions = assessments.map(proposal => semantic.resolve(proposal, {
    input, target: proposal.name, world, session, locationId: 'workroom' }));
assert(decisions.every(decision => decision.status === 'established'));
const rawIntent = { protocol: 'resolved_intent_v1', steps: [
    { source_quote: 'I close the brass lever', kind: 'interaction',
        operation: 'close', target_id: decisions[0].objectId },
    { source_quote: 'then move the ceramic tile onto the bench.', kind: 'transfer',
        operation: 'move', item_id: decisions[1].objectId, anchor_id: 'bench',
        relation: 'on', depends_on: [{ step_index: 0, outcome: 'succeeded' }] }
] };
const introductions = new Map(decisions.map((decision, index) => [index,
    { decision, locationId: 'workroom', field: index ? 'item_id' : 'target_id' }]));
const compiled = compile(world, session, input, rawIntent, false, introductions);
assert(compiled, 'ordered intent compiles with provisional object identities');
assert.deepEqual(JSON.parse(JSON.stringify(compiled.draft.actions.map(action =>
    Object.keys(action.action_effects).sort()))),
    [['contextual_object_introduce', 'interactable_transition'],
        ['contextual_object_introduce', 'item_transfer']]);
const authorizations = new Map(decisions.map((decision, index) => [decision.objectId,
    { proposal: assessments[index], input, target: assessments[index].name,
        locationId: 'workroom' }]));
const run = (draft, state = { world, session }, options = {}) =>
    executeLinkedActions(draft, state.world, state.session, {
        contextualObjectAuthorizations: authorizations,
        requireEffectWitnesses: true, worldModules: { inventory: true }, ...options });
const result = run(compiled.draft);
assert(result.ok, JSON.stringify(result.errors));
assert.equal(result.outcomes.get('ri_0'), 'succeeded');
assert.equal(result.outcomes.get('ri_1'), 'succeeded');
const saved = structuredClone(result.working.prepare());
assert.equal(saved.session.entityStates[decisions[0].objectId].interactableState, 'closed');
assert.equal(saved.session.entityStates[decisions[1].objectId].anchorId, 'bench');
assert.equal(saved.world.entities.filter(entity => decisions.some(decision =>
    entity.id === decision.objectId)).length, 2);
for (const [index, proposal] of assessments.entries()) {
    const reused = semantic.resolve({ ...proposal, classification: 'existing',
        existing_id: decisions[index].objectId }, {
        input, target: proposal.name, world: saved.world,
        session: saved.session, locationId: 'workroom' });
    assert.equal(reused.objectId, decisions[index].objectId);
}
const moved = structuredClone(saved);
moved.session.entityStates[decisions[1].objectId].location = '';
assert.equal(semantic.resolve(assessments[1], { input,
    target: 'ceramic tile', world: moved.world, session: moved.session,
    locationId: 'workroom' }).objectId, decisions[1].objectId,
'authored position must not resurrect a moved contextual object');
const movedAuthored = structuredClone(world);
movedAuthored.entities.push({ id: 'authored_token', name: 'Tin token',
    type: 'item', locationId: 'workroom' });
const movedSession = structuredClone(session);
movedSession.entityStates.authored_token = { location: '', quantity: 1 };
const movedProposal = { ...assessments[1], source_quote: 'Take the tin token.',
    name: 'Tin token', concept_key: 'tin token', evidence_term: 'Tin token' };
assert.equal(semantic.resolve(movedProposal, { input: movedProposal.source_quote,
    target: 'Tin token', world: movedAuthored, session: movedSession,
    locationId: 'workroom' }).objectId, 'authored_token');
const blockedDraft = structuredClone(compiled.draft);
blockedDraft.actions[0].action_effects.interactable_transition[0].to_state = 'locked';
const blocked = run(blockedDraft);
assert.equal(blocked.outcomes.get('ri_0'), 'blocked');
assert.notEqual(blocked.outcomes.get('ri_1'), 'succeeded');
assert.equal(blocked.working.prepare().world.entities.length, world.entities.length);
const noInventoryWorld = structuredClone(world);
noInventoryWorld.gameRules.modules.inventory = false;
const oldSceneWorld = structuredClone(world);
oldSceneWorld.locations[0].items = ['ceramic tile'];
oldSceneWorld.entities.push({ id: 'moved_tile', name: 'ceramic tile',
    type: 'item', locationId: 'workroom', sceneOrigin: 'workroom',
    sessionOrigin: session.id });
const oldSceneSession = structuredClone(session);
oldSceneSession.entityStates.moved_tile = { location: '', quantity: 0 };
const reseed = executeLinkedActions({ actions: [], events: [], narrative: [] },
    oldSceneWorld, oldSceneSession);
assert(reseed.ok);
assert.equal(reseed.working.prepare().world.entities.filter(item =>
    item.name === 'ceramic tile').length, 1,
'authored scene text must not reseed a moved or exhausted instance');
const stationaryPlan = { actions: [structuredClone(compiled.draft.actions[0])],
    narrative: [structuredClone(compiled.draft.narrative[0])],
    events: compiled.draft.events.filter(event => event.action_id === 'ri_0') };
const stationary = executeLinkedActions(stationaryPlan, noInventoryWorld,
    structuredClone(session), { contextualObjectAuthorizations: authorizations,
        requireEffectWitnesses: true,
        worldModules: noInventoryWorld.gameRules.modules });
assert(stationary.ok, JSON.stringify(stationary.errors));
assert.equal(stationary.outcomes.get('ri_0'), 'succeeded');

const sharedWorld = structuredClone(world);
sharedWorld.entities = sharedWorld.entities.filter(entity => entity.id !== 'bench');
sharedWorld.locations[0].description = 'A ceramic tile lies beside a wooden stand.';
const sharedSession = structuredClone(session);
delete sharedSession.entityStates.bench;
const sharedInput = 'Move the ceramic tile onto the wooden stand.';
const sharedProposals = ['ceramic tile', 'wooden stand'].map((name, index) => ({
    ...assessments[index ? 0 : 1], source_quote: sharedInput, name,
    concept_key: name, kind: index ? 'interactable' : 'item',
    operation: index ? 'search' : 'take', desired_state: '',
    evidence_quote: sharedWorld.locations[0].description, evidence_term: name
}));
const sharedDecisions = sharedProposals.map(proposal => semantic.resolve(proposal, {
    input: sharedInput, target: proposal.name, world: sharedWorld,
    session: sharedSession, locationId: 'workroom' }));
assert(sharedDecisions.every(decision => decision.status === 'established'));
const sharedIntent = { protocol: 'resolved_intent_v1', steps: [{ source_quote: sharedInput,
    kind: 'transfer', operation: 'move', item_id: sharedDecisions[0].objectId,
    anchor_id: sharedDecisions[1].objectId, relation: 'on' }] };
const sharedIntroductions = new Map([[0, sharedDecisions.map((decision, index) => ({
    decision, locationId: 'workroom', field: index ? 'anchor_id' : 'item_id' }))]]);
const sharedCompiled = compile(sharedWorld, sharedSession, sharedInput,
    sharedIntent, false, sharedIntroductions);
assert(sharedCompiled);
const sharedAuth = new Map(sharedDecisions.map((decision, index) => [decision.objectId,
    { proposal: sharedProposals[index], input: sharedInput,
        target: sharedProposals[index].name, locationId: 'workroom' }]));
const sharedResult = executeLinkedActions(sharedCompiled.draft, sharedWorld,
    sharedSession, { contextualObjectAuthorizations: sharedAuth,
        requireEffectWitnesses: true, worldModules: { inventory: true } });
assert(sharedResult.ok, JSON.stringify(sharedResult.errors));
assert.equal(sharedResult.outcomes.get('ri_0'), 'succeeded');
assert.equal(sharedResult.working.prepare().session.entityStates[
    sharedDecisions[0].objectId].anchorId, sharedDecisions[1].objectId);
const partialShared = executeLinkedActions(sharedCompiled.draft, sharedWorld,
    sharedSession, { contextualObjectAuthorizations: sharedAuth,
        requireEffectWitnesses: true, allowPartialRecovery: true,
        worldModules: { inventory: true } });
assert.equal(partialShared.outcomes.get('ri_0'), 'succeeded',
    JSON.stringify(partialShared.errors));

const npcWorld = structuredClone(world);
npcWorld.locations[0].description = 'A tin badge rests on the floor.';
const npcSession = structuredClone(session);
const npcInput = 'Worker picks up the tin badge.';
const npcProposal = { ...assessments[1], source_quote: npcInput,
    name: 'tin badge', concept_key: 'tin badge', operation: 'take',
    evidence_quote: npcWorld.locations[0].description, evidence_term: 'tin badge' };
const npcDecision = semantic.resolve(npcProposal, { input: npcInput,
    target: 'tin badge', world: npcWorld, session: npcSession,
    locationId: 'workroom' });
assert.equal(npcDecision.status, 'established');
const npcPlan = { actions: [{ action_id: 'npc_pickup', kind: 'physical',
    request: npcInput, status: 'resolved', response_id: 'npc_response',
    action_effects: { contextual_object_introduce: [{ id: npcDecision.objectId,
        name: 'tin badge', location_id: 'workroom', actor_id: 'worker',
        kind: 'item', state_family: 'none' }], item_transfer: [{
        item_id: npcDecision.objectId, actor_id: 'worker',
        from_id: 'workroom', to_id: 'worker' }] } }],
    narrative: [{ id: 'npc_response', action_id: 'npc_pickup', text: npcInput }],
    events: [{ id: 'npc_discovery', action_id: 'npc_pickup', passage_id: 'npc_response',
        type: 'discovery', status: 'completed', actor_id: 'worker',
        target_id: npcDecision.objectId, item: 'tin badge' },
    { id: 'npc_transfer', action_id: 'npc_pickup', passage_id: 'npc_response',
        type: 'inventory', status: 'completed', actor_id: 'worker',
        item: 'tin badge', action: 'take' }] };
const npcResult = executeLinkedActions(npcPlan, npcWorld, npcSession, {
    contextualObjectAuthorizations: new Map([[npcDecision.objectId, {
        proposal: npcProposal, input: npcInput, target: 'tin badge',
        locationId: 'workroom' }]]), requireEffectWitnesses: true,
    worldModules: { inventory: true } });
assert(npcResult.ok, JSON.stringify(npcResult.errors));
assert.equal(npcResult.outcomes.get('npc_pickup'), 'succeeded');
assert(npcResult.working.prepare().session.entityStates.worker.inventory.some(entry =>
    entry.id === npcDecision.objectId));
console.log('PASS contextual chains: multiple references, player and NPC, module gate, dependency, identity, reload, rollback');
