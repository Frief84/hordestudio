const test = require('node:test');
const assert = require('node:assert/strict');
const goals = require('../npc-goal-actions');
require('../world-time.js');
require('../npc-needs.js');
require('../npc-personality.js');

function fixture(loneliness = 80) {
    const world = {
        id: 'social_test', settings: { npcNeedsEnabled: true, npcPersonality: { enabled: true } },
        gameRules: { modules: {} }, socialRules: { enabled: true },
        locations: [
            { id: 'room_a', name: 'Hall' },
            { id: 'room_b', name: 'Bedroom', parentLocationId: 'home' },
            { id: 'home', name: 'Home' }
        ],
        entities: [
            { id: 'a', type: 'npc', name: 'Ada', goal: 'Get through the day', homeLocation: 'home', needProfile: { enabled: true } },
            { id: 'b', type: 'npc', name: 'Ben', goal: 'Get through the day', needProfile: { enabled: true } }
        ]
    };
    const state = (loneliness, fatigue) => ({
        location: 'room_a', goalStatus: 'active', needs: { social: loneliness, rest: fatigue },
        needState: { causes: {
            sustenance: { hunger: 10, thirst: 10 }, rest: { fatigue, physicalExhaustion: 10, mentalExhaustion: 10 },
            comfort: { cold: 10, heat: 10, hygiene: 10, bodilyNeeds: 10, pain: 10 },
            safety: { environmentalDanger: 10, threats: 10, insecurity: 10 },
            social: { loneliness, lackOfAffection: 10, lackOfBelonging: 10, lackOfPrivacy: 10 },
            engagement: { boredom: 10, lackOfStimulation: 10, unfulfilledInterests: 10 } },
            lastMinute: 0, lastDelta: {}, lastCause: 'initialized', influences: [] }
    });
    const session = {
        id: 's1', turnCount: 1, playerLocation: 'room_a', playerId: 'player',
        entityStates: { a: state(loneliness, 10), b: state(loneliness, 10) },
        npcRelationships: {}, lastNpcSimulationMinute: 0,
        worldClock: { absoluteMinutes: 0, turnCount: 1, bonusTimeMinutes: 0 }, turnEvents: []
    };
    return { world, session, a: world.entities[0], b: world.entities[1] };
}

test('social life is disabled without socialRules.enabled', () => {
    const { world, session, a, b } = fixture();
    world.socialRules = undefined;
    assert.equal(goals.socialEnabled(world), false);
    assert.deepEqual(goals.advanceSocialLife(world, session, 10, [a, b]), { advanced: false, disabled: true });
    assert.equal(session.entityStates.a.socialLife, undefined);
});

test('exchange writes bounded memories, ties and autoManaged bonds only', () => {
    const { world, session } = fixture();
    session.npcRelationships['a|b'] = { score: 80, label: 'mother', reason: 'authored' };
    goals.recordSocialExchange(world, session, 10, 'a', 'b', 'helped',
        { score: 4, actor: [6, 1], peer: [2, 0] }, true);
    // Authored bond must not be overwritten (same rule as relationship drift).
    assert.equal(session.npcRelationships['a|b'].score, 80);
    assert.equal(session.npcRelationships['a|b'].label, 'mother');
    assert.equal(session.entityStates.a.socialLife.memories[0].kind, 'helped');
    assert.equal(session.entityStates.a.socialLife.ties[0].opinion, 6);
    assert.equal(session.entityStates.a.socialLife.ties[0].owes, 1);
    assert.equal(session.entityStates.b.socialLife.ties[0].opinion, 2);
    // Needs relief goes through the committed-proof owner.
    assert.equal(session.entityStates.a.needState.causes.social.loneliness, 68);
    // Personality emotion goes through emotionDelta with a committed proof.
    assert.ok(session.entityStates.a.personalityState.emotions.gratitude.intensity > 0);
});

test('meetings plan then complete in later steps without a second clock', () => {
    const { world, session, a, b } = fixture(40);
    assert.equal(goals.advanceSocialLife(world, session, 10, [a, b]).advanced, true);
    const planA = session.entityStates.a.socialLife.plan;
    assert.ok(planA && ['await_help', 'support'].includes(planA.type), JSON.stringify(planA));
    const memoriesBefore = session.entityStates.a.socialLife.memories.length;
    // Same minute again (cursor not yet advanced) must be a stale no-op.
    assert.deepEqual(goals.advanceSocialLife(world, session, 10, [a, b]), { advanced: false, stale: true });
    assert.equal(session.entityStates.a.socialLife.memories.length, memoriesBefore);
    session.lastNpcSimulationMinute = 10;
    session.worldClock.absoluteMinutes = 20;
    assert.equal(goals.advanceSocialLife(world, session, 20, [a, b]).advanced, true);
    assert.ok(['helped', 'returned'].includes(session.entityStates.a.socialLife.memories.at(-1).kind));
    assert.equal(session.entityStates.a.socialLife.plan, undefined);
    assert.ok(session.entityStates.a.needState.causes.social.loneliness < 40);
});

test('social goals project into the goal pool and complete via the exchange proof', () => {
    const { world, session, a } = fixture();
    goals.projectSocialGoals(a, world, session, 1);
    const entry = session.entityStates.a.goalPool.find(item => item.goal === 'Seek company');
    assert.ok(entry);
    assert.equal(entry.type, 'social');
    assert.equal(entry.completion.type, 'need_at_most');
    goals.recordSocialExchange(world, session, 10, 'a', 'b', 'helped',
        { score: 4, actor: [6, 1], peer: [2, 0] }, true);
    session.entityStates.a.goal = 'Seek company';
    session.entityStates.a.goalId = entry.id;
    session.entityStates.a.goalType = 'social';
    session.entityStates.a.goalStatus = 'active';
    session.entityStates.a.goalCompletion = entry.completion;
    session.entityStates.a.needState.causes.social.loneliness = 40;
    goals.resolveSocialGoals(world, session, [a], 10);
    assert.equal(session.entityStates.a.goalStatus, 'completed');
    assert.equal(session.entityStates.a.goalCompletionProof.eventId, session.entityStates.a.socialLife.lastExchangeId);
});

test('resident routine inference and validation use the home rooms only', () => {
    const { world, session, a } = fixture();
    const routine = goals.residentRoutine(world, session, a);
    assert.ok(routine);
    assert.equal(routine.breaks[0].locationId, 'room_b');
    goals.projectRoutineGoals(a, world, session, 1);
    session.entityStates.a.needState.causes.rest.fatigue = 85;
    goals.projectRoutineGoals(a, world, session, 1);
    assert.ok(session.entityStates.a.goalPool.some(item => item.goal === 'Rest at Bedroom'));
    world.actionRules = { residents: { a: { homeId: 'room_a', breaks: [
        { need: 'rest', threshold: 70, minutes: 60, locationId: 'room_b', activity: 'sleeping' }] } } };
    assert.doesNotThrow(() => goals.validateResidentRoutines(world));
    world.actionRules.residents.a.breaks[0].locationId = 'nowhere';
    assert.throws(() => goals.validateResidentRoutines(world), /destination/);
});

test('social notes are read-only and describe only witnessed kinds', () => {
    const { world, session } = fixture();
    goals.recordSocialExchange(world, session, 10, 'a', 'b', 'refused',
        { score: -1, actor: [-4], peer: [0] }, false);
    const notes = goals.socialNotes(world, session, 'a', id => (id === 'b' ? 'Ben' : id));
    assert.ok(notes.some(line => line.includes('turned me down')));
});
