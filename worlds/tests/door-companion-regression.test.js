const test = require('node:test');
const assert = require('node:assert/strict');
const intent = require('../resolved-intent');
const { createWorkingState } = require('../working-state');
const { createWorldEffectRegistry } = require('../linked-world-actions');
require('../scene-draft');
require('../app/turn/resolved-intent-drafts');
const { simpleRequest } = require('../scene-draft');

const world = { id: 'door_companion_regression', outputLanguage: 'de',
    locations: [
        { id: 'foyer', name: 'Foyer', exits: [
            { targetLocationId: 'round', doorId: 'round_door', physicalDoor: true },
            { targetLocationId: 'study', doorId: 'door', physicalDoor: true }] },
        { id: 'round', name: 'Round Room', exits: [
            { targetLocationId: 'foyer', doorId: 'round_door', physicalDoor: true }] },
        { id: 'study', name: 'Study', exits: [
            { targetLocationId: 'foyer', doorId: 'door', physicalDoor: true }] }
    ], entities: [{ id: 'mara', name: 'Mara', type: 'npc', startLocation: 'foyer' }] };
const session = () => ({ id: 'door_companion_session', playerLocation: 'foyer',
    inventory: [], unlockedExits: { round_door: 'closed', door: 'closed' },
    entityStates: { mara: { location: 'foyer' } }, locationStates: {},
    worldClock: { absoluteMinutes: 0, turnCount: 0, bonusTimeMinutes: 0 } });
const drafts = globalThis.HordeWorldResolvedIntentDrafts.create({
    worldForSession: value => value, safeJsonClone: structuredClone,
    getLocationRef: (value, id) => value.locations.find(place => place.id === id),
    resolveWorldExitTarget: (value, exit) => value.locations.find(place =>
        place.id === exit.targetLocationId),
    worldOutputLanguage: value => value.outputLanguage,
    sessionNpcs: () => [], getWorldTimeData: () => ({ currentTotalMinutes: 0 }),
    findWorldTravelPath: () => null
});

test('A try infinitive remains one covered action; a following clause does not', () => {
    assert.equal(simpleRequest('Ich versuche, Linda durch die Tür in den Round Room zu schieben.'), true);
    assert.equal(simpleRequest('Ich versuche, Linda zu schieben, und gehe dann weiter.'), false);
    assert.equal(simpleRequest('Ich versuche, Linda bleibt hier, und ich gehe zu ihr.'), false);
    assert.equal(simpleRequest('I take the key, then open the door.'), false);
});

for (const [input, operation, state] of [
    ['Du öffnest die Tür zum Round Room.', 'open', 'open'],
    ['You open the door to the Round Room.', 'open', 'open'],
    ['Du schließt die Tür zum Round Room.', 'close', 'closed'],
    ['You close the door to the Round Room.', 'close', 'closed']
]) test(`Named exit binds the correct door: ${input}`, () => {
    const raw = { protocol: 'resolved_intent_v1', steps: [{ source_quote: input,
        kind: 'interaction', operation, target_id: 'door' }] };
    const references = [{ id: 'door' }, { id: 'round_door' }];
    const checked = intent.validate(raw, { input, references,
        currentLocationId: 'foyer' });
    assert.equal(checked.ok, true, JSON.stringify(checked.errors));
    const prepared = drafts.buildWorldResolvedIntentDraft(world, session(), input,
        checked.intent, true);
    assert.ok(prepared);
    const action = prepared.draft.actions[0];
    assert.equal(action.effects.interactable_transition[0].target_id, 'round_door');
    assert.equal(action.effects.interactable_transition[0].to_state, state);
    assert.equal(action.response[0].events[0].target_id, 'round_door');
    assert.equal(action.response[0].events.some(event => event.type === 'movement'), false);
});

test('Confirmed NPC reply creates a persistent follow operation before travel', () => {
    const input = 'Mara, come with me. We enter the Round Room.';
    const model = { actions: [{ kind: 'speech', status: 'answered',
        response: [{ text: 'Mara says “I will follow you.”' }] }] };
    const compiled = { actions: [{ kind: 'speech', effects: {},
        response: [{ text: 'You ask Mara.' }] },
    { kind: 'travel', effects: { actor_move: [{ actor_id: 'player',
        to_location_id: 'round' }] }, response: [{ text: 'You enter.' }] }] };
    const result = drafts.worldComposeNpcTravelDraft(model, { steps: [{
        kind: 'speech', social_purpose: 'action_request', target_ids: ['mara'],
        utterance: 'Mara, come with me.' }] }, compiled, world, session());
    assert.ok(result);
    assert.deepEqual(result.draft.reactions[0].effects.npc_follow,
        [{ actor_id: 'mara', following: true }]);
    assert.equal(result.draft.reactions[0].events[0].action, 'join');
    assert.deepEqual(result.draft.actions[1].effects.actor_move[0].companion_ids,
        ['mara']);
    assert.equal(compiled.actions[0].effects.npc_follow, undefined);
});

test('A refusal leaves the NPC behind and never starts following', () => {
    const model = { actions: [{ kind: 'speech', status: 'answered',
        response: [{ text: 'Mara says “No, I will stay here.”' }] }] };
    const compiled = { actions: [{ kind: 'speech', effects: {},
        response: [{ text: 'You ask Mara.' }] },
    { kind: 'travel', effects: { actor_move: [{ actor_id: 'player',
        to_location_id: 'round' }] }, response: [{ text: 'You enter.' }] }] };
    const result = drafts.worldComposeNpcTravelDraft(model, { steps: [{
        kind: 'speech', social_purpose: 'action_request', target_ids: ['mara'],
        utterance: 'Mara, come with me.' }] }, compiled, world, session());
    assert.ok(result);
    assert.equal(result.draft.reactions[0].effects?.npc_follow, undefined);
    assert.equal(result.draft.actions[1].effects.actor_move[0].companion_ids,
        undefined);
});

test('A question containing a follow verb is not consent', () => {
    const model = { actions: [{ kind: 'speech', status: 'answered',
        response: [{ text: 'Mara asks “Where should I follow you?”' }] }] };
    const compiled = { actions: [{ kind: 'speech', effects: {},
        response: [{ text: 'You ask Mara.' }] },
    { kind: 'travel', effects: { actor_move: [{ actor_id: 'player',
        to_location_id: 'round' }] }, response: [{ text: 'You enter.' }] }] };
    assert.equal(drafts.worldComposeNpcTravelDraft(model, { steps: [{
        kind: 'speech', social_purpose: 'action_request', target_ids: ['mara'],
        utterance: 'Mara, come with me.' }] }, compiled, world, session()), null);
});

test('A proposed companion move without consent or confirmed transport leaves both locations unchanged', () => {
    const working = createWorkingState(world, session());
    const registry = createWorldEffectRegistry();
    assert.throws(() => registry.run([{ type: 'actor_move', payload: {
        actor_id: 'player', to_location_id: 'round', companion_ids: ['mara']
    } }], working, { canMove: () => ({ ok: true }) }),
    /companion_consent_or_transport_unconfirmed/);
    const unchanged = working.prepare().session;
    assert.equal(unchanged.playerLocation, 'foyer');
    assert.equal(unchanged.entityStates.mara.location, 'foyer');
    assert.equal(unchanged.unlockedExits.round_door, 'closed');
});

test('A witnessed voluntary agreement moves the follower through an open door', () => {
    const start = session();
    start.unlockedExits.round_door = true;
    const working = createWorkingState(world, start);
    const registry = createWorldEffectRegistry();
    registry.run([{ type: 'npc_follow', payload: {
        actor_id: 'mara', following: true
    } }], working, {
        actionPassages: [{ id: 'reply', text: 'Mara says "I will follow you."' }],
        actionEvents: [{ type: 'escort', status: 'completed', actor_id: 'mara',
            target_id: 'player', action: 'join', passage_id: 'reply' }],
        actionSpeech: [{ speaker: 'mara', statement: 'I will follow you.' }]
    });
    assert.equal(working.prepare().session.entityStates.mara.followingPlayer, true);
    registry.run([{ type: 'actor_move', payload: {
        actor_id: 'player', to_location_id: 'round', companion_ids: ['mara']
    } }], working, { canMove: () => ({ ok: true, doorId: 'round_door',
        autoOpen: false }) });
    const committed = working.prepare().session;
    assert.equal(committed.playerLocation, 'round');
    assert.equal(committed.entityStates.mara.location, 'round');
    assert.equal(committed.entityStates.mara.followingPlayer, true);
    assert.equal(committed.unlockedExits.round_door, true);
    assert.equal(start.entityStates.mara.location, 'foyer');
});

test('A confirmed prisoner transport moves both actors without a follow state', () => {
    const start = session();
    start.unlockedExits.round_door = true;
    const working = createWorkingState(world, start);
    createWorldEffectRegistry().run([{ type: 'actor_move', payload: {
        actor_id: 'player', to_location_id: 'round', companion_ids: ['mara']
    } }], working, { forcedTravelNpcId: 'mara',
        canMove: () => ({ ok: true, doorId: 'round_door', autoOpen: false }) });
    const committed = working.prepare().session;
    assert.equal(committed.playerLocation, 'round');
    assert.equal(committed.entityStates.mara.location, 'round');
    assert.notEqual(committed.entityStates.mara.followingPlayer, true);
    assert.equal(committed.unlockedExits.round_door, true);
});

test('Explicit open, passage, and close preserve their order and the shared door state', () => {
    const keyedWorld = structuredClone(world);
    keyedWorld.locations[0].exits[0].requiredItem = 'Bronze key';
    keyedWorld.locations[1].exits[0].requiredItem = 'Bronze key';
    const start = session();
    start.inventory = ['Bronze key'];
    start.unlockedExits.round_door = 'locked';
    const working = createWorkingState(keyedWorld, start);
    const registry = createWorldEffectRegistry();
    registry.run([{ type: 'interactable_transition', payload: {
        target_id: 'round_door', to_state: 'open', actor_id: 'player'
    } }], working, {});
    assert.equal(working.prepare().session.unlockedExits.round_door, true);
    registry.run([{ type: 'actor_move', payload: {
        actor_id: 'player', to_location_id: 'round'
    } }], working, { canMove: () => ({ ok: true, doorId: 'round_door',
        autoOpen: false, doorAuthoredInitiallyLocked: true }),
    turnStartUnlockedExits: { round_door: 'locked' } });
    assert.equal(working.prepare().session.playerLocation, 'round');
    assert.equal(working.prepare().session.unlockedExits.round_door, true);
    registry.run([{ type: 'interactable_transition', payload: {
        target_id: 'round_door', to_state: 'closed', actor_id: 'player'
    } }], working, {});
    const end = working.prepare().session;
    assert.equal(end.playerLocation, 'round');
    assert.equal(end.unlockedExits.round_door, 'closed');
    assert.equal(start.playerLocation, 'foyer');
    assert.equal(start.unlockedExits.round_door, 'locked');
});

test('Confirmed transport cannot cross a locked edge', () => {
    const start = session();
    start.unlockedExits.round_door = 'locked';
    const working = createWorkingState(world, start);
    assert.throws(() => createWorldEffectRegistry().run([{
        type: 'actor_move', payload: { actor_id: 'player',
            to_location_id: 'round', companion_ids: ['mara'] }
    }], working, { forcedTravelNpcId: 'mara',
        canMove: () => ({ ok: false, reason: 'door_locked' }) }), /door_locked/);
    const unchanged = working.prepare().session;
    assert.equal(unchanged.playerLocation, 'foyer');
    assert.equal(unchanged.entityStates.mara.location, 'foyer');
    assert.equal(unchanged.unlockedExits.round_door, 'locked');
});

test('A model effect cannot operate the other local door when the destination is named', () => {
    const working = createWorkingState(world, session());
    assert.throws(() => createWorldEffectRegistry().run([{
        type: 'interactable_transition', payload: {
            target_id: 'door', to_state: 'open', actor_id: 'player'
        }
    }], working, { actionRequest: 'Open the door to the Round Room.' }),
    /door_target_mismatch/);
    assert.equal(working.prepare().session.unlockedExits.door, 'closed');
    assert.equal(working.prepare().session.unlockedExits.round_door, 'closed');
});
