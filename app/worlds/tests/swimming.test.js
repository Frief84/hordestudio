const test = require('node:test');
const assert = require('node:assert/strict');
require('../app/travel.js');
require('../world-time.js');
require('../npc-needs.js');
require('../npc-goal-actions.js');
const travel = globalThis.HordeWorldTravel.create({
    worldForSession: (world) => world,
    resolveWorldExitTarget: (world, exit) => world.locations.find(place => place.id === exit.targetLocationId) || null,
    worldLocationTravelBlock: () => false,
    worldActorEntryPermission: () => ({ allowed: true }),
    worldExitRequirement: () => ({ ok: true }),
    getWorldTimeData: (world, session) => globalThis.HordeWorldTime.getWorldTimeData(world, session)
});
const goals = globalThis.HordeNpcGoalActions;
const swimming = globalThis.HordeSwimming;

function fixture() {
    const world = {
        id: 'swim_test', settings: { npcNeedsEnabled: true },
        actionRules: { water: { tides: true, depth: true, stamina: true, clothes: true, npc: true } },
        hudConfig: { startTimeHours: 8 },
        locations: [
            { id: 'bank', name: 'Bank', exits: [{ targetLocationId: 'sea', mode: 'swim', travelTime: 5 }] },
            { id: 'sea', name: 'Sea', mapWater: 'Sea', waterDepth: 'deep' }
        ],
        entities: [{ id: 'a', type: 'npc', name: 'Ada', swimsForLeisure: true, needProfile: { enabled: true } }]
    };
    const session = { id: 's1', turnCount: 1, playerLocation: 'bank', entityStates: {
        a: { location: 'bank', goalStatus: 'active',
            needState: { causes: {
                sustenance: { hunger: 10, thirst: 10 }, rest: { fatigue: 10, physicalExhaustion: 10, mentalExhaustion: 10 },
                comfort: { cold: 10, heat: 10, hygiene: 10, bodilyNeeds: 10, pain: 10 },
                safety: { environmentalDanger: 10, threats: 10, insecurity: 10 },
                social: { loneliness: 10, lackOfAffection: 10, lackOfBelonging: 10, lackOfPrivacy: 10 },
                engagement: { boredom: 10, lackOfStimulation: 10, unfulfilledInterests: 10 } },
                lastMinute: 0, lastDelta: {}, lastCause: 'initialized', influences: [] } } },
        worldClock: { absoluteMinutes: 500, turnCount: 1, bonusTimeMinutes: 0 } };
    return { world, session, a: world.entities[0] };
}

test('tide and depth conditions are pure clock functions; exertion integrates across phases', () => {
    const { world } = fixture();
    const sea = world.locations[1];
    assert.equal(swimming.conditions(world, sea, 0).tide, 'Low tide');
    assert.equal(swimming.conditions(world, sea, 180).strong, true);
    assert.equal(swimming.conditions(world, sea, 0).deep, true);
    // 90 min shallow-rate phase boundary at 180: 90*rate(0) + 10*rate(180).
    const exertion = swimming.exertion(world, sea, 90, 190);
    assert.equal(exertion, 90 * swimming.conditions(world, sea, 90).rate
        + 10 * swimming.conditions(world, sea, 180).rate);
    assert.match(swimming.report(world, { id: 's', playerLocation: 'sea', worldClock: { absoluteMinutes: 0, turnCount: 1, bonusTimeMinutes: 0 } }, sea), /Deep water/);
});

test('player water entry tracks only wet state, never an energy register', () => {
    const { world, session } = fixture();
    swimming.transfer(world, session, world.locations[0], world.locations[1]);
    assert.equal(session.playerSwim.inside, 'sea');
    assert.equal(session.playerSwim.energy, undefined);
    assert.ok(session.playerSwim.wetUntil > session.playerSwim.at);
});

test('NPC exertion goes through Needs and canSwim reads exhaustion', () => {
    const { world, session, a } = fixture();
    session.entityStates.a.location = 'sea';
    goals.applySwimExertionForStep(world, session, 550, [a]);
    assert.equal(session.entityStates.a.needState.causes.rest.physicalExhaustion, 10);
    goals.applySwimExertionForStep(world, session, 560, [a]);
    assert.ok(session.entityStates.a.needState.causes.rest.physicalExhaustion > 10);
    assert.equal(swimming.canSwim(world, session, world.locations[1], 40, a), false);
    session.entityStates.a.needState.causes.rest.physicalExhaustion = 95;
    assert.equal(swimming.canSwim(world, session, world.locations[1], 10, a), false);
});

test('leisure swimming projects a goal instead of a swimPlan or journey bypass', () => {
    const { world, session, a } = fixture();
    goals.projectSwimGoals(a, world, session, 1);
    const entry = session.entityStates.a.goalPool?.find(item => item.goal === 'Swim at Sea');
    assert.ok(entry);
    assert.equal(entry.completion.type, 'actor_location');
    assert.equal(session.entityStates.a.swimPlan, undefined);
});
