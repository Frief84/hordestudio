'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const goals = require('../npc-goal-actions');
require('../npc-personality');
globalThis.isPlainObject = value => value !== null && typeof value === 'object'
    && !Array.isArray(value);
require('../app/history');

const make = () => {
    const npc = { id: 'npc', type: 'npc', name: 'Aster',
        goal: 'Take the Copper key and go to Garden',
        longTermGoals: ['Keep the Garden safe'], goalAutonomy: 'high' };
    const world = { id: 'goal_hierarchy_test', entities: [npc,
        { id: 'key', type: 'item', name: 'Copper key', locationId: 'room' }],
    locations: [{ id: 'room', name: 'Room', exits: [{ targetLocationId: 'garden' }] },
        { id: 'garden', name: 'Garden', exits: [] }] };
    const session = { id: 'timeline_a', turnCount: 1, playerLocation: 'garden',
        inventory: [], unlockedExits: {}, locationStates: {}, npcRelationships: {},
        entityStates: { npc: { location: 'room', inventory: [], goal: npc.goal,
            goalStatus: 'active', goalAutonomy: 'high' }, key: { location: 'room' } },
        worldClock: { absoluteMinutes: 100 }, placeDiscoveries: { npc: ['garden'] } };
    return { npc, world, session };
};

test('multiple authored long-term goals survive selection without Personality enabled', () => {
    const { npc, world, session } = make();
    goals.selectNpcGoal(npc, world, session, 1);
    assert.ok(session.entityStates.npc.goalSelection.candidates.some(entry =>
        entry.goal === 'Keep the Garden safe'));
});

test('editor deadline reaches the primary goal and expires it', () => {
    const { npc, world, session } = make();
    npc.goalDeadlineTurn = 1;
    goals.selectNpcGoal(npc, world, session, 2);
    const primary = Object.values(session.entityStates.npc.goalStates)
        .find(entry => entry.goal === npc.goal);
    assert.equal(primary.goalStatus, 'failed');
});

test('autonomy levels change which situational goals compete', () => {
    const { npc, world, session } = make();
    npc.goalPool = [{ id: 'reaction', goal: 'Go to Garden now', priority: 65,
        reactionRuleId: 'alarm' }];
    const state = session.entityStates.npc;
    state.goalAutonomy = 'low';
    goals.selectNpcGoal(npc, world, session, 1);
    assert.ok(!state.goalSelection.candidates.some(entry => entry.goalId === 'reaction'));
    state.goalAutonomy = 'medium';
    goals.selectNpcGoal(npc, world, session, 2);
    assert.ok(state.goalSelection.candidates.some(entry => entry.goalId === 'reaction'));
    state.goalAutonomy = 'high';
    goals.selectNpcGoal(npc, world, session, 3);
    assert.equal(state.goalSelection.candidates.find(entry =>
        entry.goalId === 'reaction').factors.autonomyBoost, 12);
    state.goalAutonomy = 'paused';
    assert.equal(goals.selectNpcGoal(npc, world, session, 4), null);
});

test('difficulty changes risk ranking without Personality', () => {
    const { npc, world, session } = make();
    npc.goal = '';
    npc.longTermGoals = [];
    npc.goalPool = [
        { id: 'risky', goal: 'Take Copper key', priority: 80, difficulty: 100 },
        { id: 'safe', goal: 'Go to Garden', priority: 60, difficulty: 0 }
    ];
    const state = session.entityStates.npc;
    state.goal = '';
    session.turnEvents = [{ id: 'danger', type: 'threat', target_id: 'key', committed: true }];
    state.observations = [{ id: 'seen', eventId: 'danger', sourceType: 'witnessed',
        kind: 'danger', confidence: 1, text: 'Danger near Copper key' }];
    goals.selectNpcGoal(npc, world, session, 2, { knowsPlace: () => true });
    assert.equal(state.goalSelection.candidates.find(entry =>
        entry.goalId === 'risky').factors.riskWeight, 1);
    assert.equal(state.goalSelection.candidates[0].goalId, 'safe');
});

test('editing the active action plan keeps its goal ID and restarts its next step', () => {
    const { npc, world, session } = make();
    npc.longTermGoals = [];
    npc.goalPriority = 100;
    npc.goalActionSteps = [{ label: 'Visit the Garden', effect: { type: 'actor_move',
        payload: { actor_id: npc.id, to_location_id: 'garden' } } }];
    const state = session.entityStates.npc;
    goals.selectNpcGoal(npc, world, session, 1);
    const id = state.goalId;
    state.goalActionIndex = 1;
    npc.goalActionSteps = [{ label: 'Visit the Room', effect: { type: 'actor_move',
        payload: { actor_id: npc.id, to_location_id: 'room' } } }];
    goals.selectNpcGoal(npc, world, session, 2);
    assert.equal(state.goalId, id);
    assert.equal(state.goalActionIndex, 0);
    assert.equal(state.goalChangeReason, 'editor action plan changed');
});

test('individual skills affect selection and block an unavailable plan step', () => {
    const { npc, world, session } = make();
    npc.goal = '';
    session.entityStates.npc.goal = '';
    npc.skills = ['gardening'];
    npc.longTermGoals = [
        { id: 'skilled', goal: 'Go to Garden', priority: 65,
            requiredSkills: ['gardening'] },
        { id: 'unskilled', goal: 'Go to Garden and inspect', priority: 90,
            requiredSkills: ['locksmithing'] }
    ];
    goals.selectNpcGoal(npc, world, session, 1);
    const state = session.entityStates.npc;
    assert.equal(state.goalId, 'skilled');
    assert.deepEqual(state.goalSelection.candidates.find(row =>
        row.goalId === 'unskilled').factors.missingSkills, ['locksmithing']);
    state.goal = 'Go to Garden and inspect';
    state.goalId = 'unskilled';
    state.goalStatus = 'active';
    assert.equal(goals.decideNpcGoalStep(npc, world, session), null);
    assert.equal(goals.inspectNpcGoalStep(npc, { effect: { type: 'actor_move',
        payload: { to_location_id: 'garden' } } }, world, session, 1).reason,
    'missing_skills');
    npc.skills.push('locksmithing');
    assert.notEqual(goals.decideNpcGoalStep(npc, world, session), null);
});

test('known danger and individual risk weight change goal ranking', () => {
    const { npc, world, session } = make();
    npc.goal = '';
    npc.longTermGoals = [];
    npc.personalitySettings = { enabled: true, weights: { risk: 2 } };
    npc.goalPool = [
        { id: 'risky', goal: 'Take Copper key', priority: 80, difficulty: 80 },
        { id: 'safe', goal: 'Go to Garden', priority: 60, difficulty: 20 }
    ];
    session.entityStates.npc.goal = '';
    goals.selectNpcGoal(npc, world, session, 1, { knowsPlace: () => true });
    assert.equal(session.entityStates.npc.goalId, 'risky');
    session.turnEvents = [{ id: 'danger_at_key', type: 'threat',
        target_id: 'key', committed: true }];
    session.entityStates.npc.observations = [{ id: 'seen_danger',
        eventId: 'danger_at_key', sourceType: 'witnessed',
        evidenceMode: 'direct', kind: 'danger', confidence: 1,
        text: 'Danger near Copper key' }];
    goals.selectNpcGoal(npc, world, session, 2, { knowsPlace: () => true });
    const candidates = session.entityStates.npc.goalSelection.candidates;
    assert.ok(candidates.find(row => row.goalId === 'risky').factors.riskPenalty > 0);
    assert.equal(candidates[0].goalId, 'safe');
});

test('authored long-term subgoals use stable persistent IDs and ordered dependencies', () => {
    const { npc, world, session } = make();
    npc.goal = '';
    session.entityStates.npc.goal = '';
    npc.longTermGoals = [{ id: 'goal_garden_project', goal: 'Complete garden project',
        priority: 70, subgoals: [
            { goal: 'Take Copper key', priority: 90,
                completion: { type: 'inventory_contains', itemId: 'key' } },
            { goal: 'Go to Garden', priority: 90, dependsOn: [0],
                completion: { type: 'actor_location', locationId: 'garden' } }] }];
    goals.selectNpcGoal(npc, world, session, 1);
    const state = session.entityStates.npc;
    assert.equal(state.goalPool.length, 2);
    assert.equal(state.goalPool[0].parentId, 'goal_garden_project');
    assert.deepEqual(state.goalPool[1].dependsOn, [state.goalPool[0].id]);
    const ids = state.goalPool.map(entry => entry.id);
    goals.selectNpcGoal(npc, world, session, 2);
    assert.deepEqual(state.goalPool.map(entry => entry.id), ids);
    const restored = structuredClone(session);
    goals.selectNpcGoal(npc, world, restored, 3);
    assert.deepEqual(restored.entityStates.npc.goalPool.map(entry => entry.id), ids);
});

test('confirmed nested children complete each ancestor without a second action', () => {
    const state = { goalParentId: 'middle', goalPool: [
        { id: 'middle', parentId: 'root' },
        { id: 'leaf', parentId: 'middle' }], goalStates: {
        root: { goalId: 'root', goalStatus: 'active' },
        middle: { goalId: 'middle', goalParentId: 'root', goalStatus: 'active' },
        leaf: { goalId: 'leaf', goalParentId: 'middle', goalStatus: 'completed',
            goalCompletionProof: { eventId: 'confirmed_leaf' } } } };
    assert.equal(goals.completeParentFromConfirmedChildren(state, 5, 'confirmed_leaf'), true);
    assert.equal(state.goalStates.middle.goalStatus, 'completed');
    assert.equal(state.goalStates.root.goalStatus, 'completed');
    assert.deepEqual(state.goalStates.root.goalCompletionProof.childEventIds,
        ['confirmed_leaf']);
});

test('route search does not reveal an unknown room or its item location', () => {
    const { npc, world, session } = make();
    npc.goal = 'Take Copper key';
    session.entityStates.npc.goal = npc.goal;
    session.entityStates.key.location = 'garden';
    world.entities.find(item => item.id === 'key').locationId = 'garden';
    session.placeDiscoveries.npc = [];
    assert.equal(goals.decideNpcGoalStep(npc, world, session), null);
    session.placeDiscoveries.npc = ['garden'];
    assert.equal(goals.decideNpcGoalStep(npc, world, session)?.effect.type,
        'actor_move');
});

test('a blocked resource action yields an available alternative', () => {
    const { npc, world, session } = make();
    npc.goal = '';
    world.entities.push({ id: 'fruit_a', type: 'item', name: 'Fruit A',
        locationId: 'room', properties: { needEffects: [
            { need: 'sustenance', cause: 'hunger', delta: -20 }] } },
    { id: 'fruit_b', type: 'item', name: 'Fruit B',
        locationId: 'room', properties: { needEffects: [
            { need: 'sustenance', cause: 'hunger', delta: -20 }] } });
    Object.assign(session.entityStates.npc, { goal: 'Restore sustenance',
        goalId: 'need_goal', goalStatus: 'active', goalPool: [{
            id: 'need_goal', goal: 'Restore sustenance',
            resource: { need: 'sustenance', cause: 'hunger' } }] });
    const first = goals.decideNpcGoalStep(npc, world, session);
    assert.equal(first.effect.payload.item_id, 'fruit_a');
    session.entityStates.npc.goalActionProgress = { goalId: 'need_goal',
        status: 'blocked', effect: first.effect,
        key: goals.goalStepKey(npc, first, world, session) };
    session.entityStates.npc.goalStatus = 'blocked';
    const alternative = goals.decideNpcGoalStep(npc, world, session);
    assert.equal(alternative.effect.payload.item_id, 'fruit_b');
});

test('identical descriptions retain distinct stable goal IDs and snapshots', () => {
    const { npc, world, session } = make();
    npc.goalPool = [{ goal: 'Visit Garden', priority: 90 },
        { goal: 'Visit Garden', priority: 80 }];
    goals.selectNpcGoal(npc, world, session, 1);
    const state = session.entityStates.npc;
    const duplicates = state.goalSelection.candidates.filter(item =>
        item.goal === 'Visit Garden');
    assert.equal(duplicates.length, 2);
    assert.notEqual(duplicates[0].goalId, duplicates[1].goalId);
    assert.equal(state.goalId, duplicates[0].goalId);
    state.goalStatus = 'completed';
    state.goalCompletionProof = { eventId: 'confirmed_one' };
    goals.rememberNpcGoal(state);
    assert.equal(goals.selectNpcGoal(npc, world, session, 2).id, duplicates[1].goalId);
    assert.equal(state.goal, 'Visit Garden');
    assert.equal(state.goalId, duplicates[1].goalId);
    assert.equal(state.goalStates[duplicates[0].goalId].goalStatus, 'completed');
    assert.notEqual(state.goalStates[duplicates[1].goalId].goalStatus, 'completed');
    const restored = structuredClone(session);
    goals.selectNpcGoal(npc, world, restored, 3);
    assert.deepEqual(restored.entityStates.npc.goalSelection.candidates
        .filter(item => item.goal === 'Visit Garden').map(item => item.goalId),
    [duplicates[1].goalId]);
});

test('plan dependencies are bounded and enter the existing goal pool', () => {
    const { npc, world, session } = make();
    goals.selectNpcGoal(npc, world, session, 1);
    const proposal = { npc_id: npc.id, goal: npc.goal, plan: [
        { goal: 'Take Copper key' },
        { goal: 'Go to Garden', depends_on: [0] }] };
    assert.equal(goals.acceptNpcGoalProposal(npc, proposal, world, session), true);
    assert.equal(session.entityStates.npc.goalPool.length, 2);
    assert.equal(session.entityStates.npc.goalPool[1].dependsOn.length, 1);
    assert.equal(goals.acceptNpcGoalProposal(npc, proposal, world, session), false);
    const cyclic = { ...proposal, plan: [
        { goal: 'Open the door', depends_on: [1] },
        { goal: 'Find the hall', depends_on: [0] }] };
    assert.equal(goals.acceptNpcGoalProposal(npc, cyclic, world, session), false);
    assert.equal(goals.selectNpcGoal(npc, world, session, 2).goal, 'Take Copper key');
});

test('a blocked unfinished child permits a bounded replacement plan', () => {
    const { npc, world, session } = make();
    goals.selectNpcGoal(npc, world, session, 1);
    assert.equal(goals.acceptNpcGoalProposal(npc, { npc_id: npc.id,
        goal: npc.goal, plan: [{ goal: 'Take Copper key' },
            { goal: 'Go to Garden', depends_on: [0] }] }, world, session), true);
    goals.selectNpcGoal(npc, world, session, 2);
    const state = session.entityStates.npc;
    state.goalStatus = 'blocked';
    goals.rememberNpcGoal(state);
    assert.equal(goals.selectNpcGoal(npc, world, session, 3).goal, npc.goal);
    const replacement = { npc_id: npc.id, goal: npc.goal, revise: true,
        plan: [{ goal: 'Pick up Copper key' },
            { goal: 'Reach Garden', depends_on: [0] }] };
    assert.equal(goals.acceptNpcGoalProposal(npc, replacement, world, session), true);
    assert.equal(state.goalPool.length, 2);
    assert.equal(state.goalPool[0].goal, 'Pick up Copper key');
    assert.equal(state.goalStates[state.goalPool[0].id]?.goalStatus, undefined);
    assert.ok(Object.values(state.goalStates).some(item => item.goal === 'Take Copper key'
        && item.goalStatus === 'abandoned'));
});

test('plan revision retains completed children and replaces only the blocked suffix', () => {
    const { npc, world, session } = make();
    goals.selectNpcGoal(npc, world, session, 1);
    assert.equal(goals.acceptNpcGoalProposal(npc, { npc_id: npc.id,
        goal: npc.goal, plan: [{ goal: 'Take Copper key' },
            { goal: 'Go to Garden', depends_on: [0] }] }, world, session), true);
    const state = session.entityStates.npc;
    const [first, second] = state.goalPool;
    goals.selectNpcGoal(npc, world, session, 2);
    state.goalStatus = 'completed';
    state.goalCompletionProof = { eventId: 'key_event' };
    goals.rememberNpcGoal(state);
    goals.selectNpcGoal(npc, world, session, 3);
    state.goalStatus = 'blocked';
    goals.rememberNpcGoal(state);
    assert.equal(goals.selectNpcGoal(npc, world, session, 4).goal, npc.goal);
    assert.equal(goals.acceptNpcGoalProposal(npc, { npc_id: npc.id,
        goal: npc.goal, revise: true, plan: [
            { goal: 'Go to Garden by another route' }] }, world, session), true);
    assert.equal(state.goalPool.length, 2);
    assert.equal(state.goalPool[0].id, first.id);
    assert.notEqual(state.goalPool[1].id, second.id);
    assert.equal(state.goalStates[first.id].goalStatus, 'completed');
    assert.equal(state.goalStates[second.id].goalStatus, 'abandoned');
});

test('hierarchy depth and runtime pool bounds reject growth', () => {
    const { npc, world, session } = make();
    goals.selectNpcGoal(npc, world, session, 1);
    const proposal = { npc_id: npc.id, goal: npc.goal,
        plan: Array.from({ length: 6 }, (_, index) => ({
            goal: `Investigate clue ${index}`, depends_on: [] })) };
    assert.equal(goals.acceptNpcGoalProposal(npc, proposal, world, session), false);
    session.entityStates.npc.goalPool = Array.from({ length: 20 }, (_, index) =>
        ({ goal: `Other task ${index}` }));
    assert.equal(goals.acceptNpcGoalProposal(npc, { ...proposal,
        plan: [{ goal: 'Take Copper key' }] }, world, session), false);
    session.entityStates.npc.goalPool = [];
    session.entityStates.npc.goalPlanDepth = 4;
    session.entityStates.npc.goalStates[session.entityStates.npc.goalId].goalPlanDepth = 4;
    assert.equal(goals.acceptNpcGoalProposal(npc, { ...proposal,
        plan: [{ goal: 'Take Copper key' }] }, world, session), false);
});

test('confirmed linked effect supplies an inventory completion proof', () => {
    const { npc, world, session } = make();
    session.entityStates.npc.goal = 'Take Copper key';
    const step = goals.npcGoalOptions(npc, world, session)
        .find(option => option.effect.type === 'item_transfer'
            && option.effect.payload.to_id === npc.id);
    assert.equal(step.effect.type, 'item_transfer');
    const result = goals.executeNpcGoalStep(npc, step, world, session,
        { simulationMinute: 100 });
    assert.equal(result.ok, true, result.reason);
    const proof = goals.goalCompletionProof(npc, step, result.candidate.world,
        result.candidate.session, result.event);
    assert.equal(proof?.eventId, result.event.id);
    assert.equal(proof.condition.type, 'inventory_contains');
    assert.equal(session.entityStates.npc.inventory.length, 0,
        'uncommitted candidate must not mutate the source timeline');
});

test('one effect cannot complete a compound goal', () => {
    const { npc, world, session } = make();
    const step = goals.npcGoalOptions(npc, world, session)
        .find(option => option.effect.type === 'item_transfer'
            && option.effect.payload.to_id === npc.id);
    const result = goals.executeNpcGoalStep(npc, step, world, session,
        { simulationMinute: 100 });
    assert.equal(result.ok, true);
    assert.equal(goals.goalCompletionProof(npc, step, result.candidate.world,
        result.candidate.session, result.event), null);
});

test('a prose beat needs a matching confirmed effect and resulting state', () => {
    const { npc, world, session } = make();
    session.entityStates.npc.goalSteps = ['took the Copper key', 'went to Garden'];
    session.entityStates.npc.goal = 'Take Copper key';
    const step = goals.decideNpcGoalStep(npc, world, session);
    const result = goals.executeNpcGoalStep(npc, step, world, session,
        { simulationMinute: 100 });
    assert.equal(goals.confirmNpcGoalBeat(npc, step, world, session,
        result.event), null, 'uncommitted source state has no proof');
    Object.assign(session, result.candidate.session);
    const proof = goals.confirmNpcGoalBeat(npc, step, world, session, result.event);
    assert.equal(proof?.index, 0);
    assert.equal(proof?.eventId, result.event.id);
    assert.equal(session.entityStates.npc.goalStepIndex, 1);
    assert.equal(goals.confirmNpcGoalBeat(npc, step, world, session, result.event), null);
});

test('ordered subgoals complete their parent only after confirmed changes', () => {
    const { npc, world, session } = make();
    goals.selectNpcGoal(npc, world, session, 1);
    assert.equal(goals.acceptNpcGoalProposal(npc, { npc_id: npc.id,
        goal: npc.goal, plan: [{ goal: 'Take Copper key' },
            { goal: 'Go to Garden', depends_on: [0] }] }, world, session), true);
    assert.equal(goals.selectNpcGoal(npc, world, session, 2).goal, 'Take Copper key');
    let step = goals.decideNpcGoalStep(npc, world, session);
    let result = goals.executeNpcGoalStep(npc, step, world, session,
        { simulationMinute: 100 });
    assert.equal(result.ok, true, result.reason);
    Object.assign(session, result.candidate.session);
    session.entityStates.npc.goalCompletionProof = goals.goalCompletionProof(npc,
        step, world, session, result.event);
    assert.ok(session.entityStates.npc.goalCompletionProof);
    session.entityStates.npc.goalStatus = 'completed';
    goals.rememberNpcGoal(session.entityStates.npc);
    assert.equal(goals.completeParentFromConfirmedChildren(session.entityStates.npc,
        2, result.event.id), false);
    assert.equal(goals.selectNpcGoal(npc, world, session, 3).goal, 'Go to Garden');
    step = goals.decideNpcGoalStep(npc, world, session);
    assert.equal(step.effect.type, 'actor_move');
    result = goals.executeNpcGoalStep(npc, step, world, session,
        { simulationMinute: 105 });
    assert.equal(result.ok, true, result.reason);
    Object.assign(session, result.candidate.session);
    session.entityStates.npc.goalCompletionProof = goals.goalCompletionProof(npc,
        step, world, session, result.event);
    assert.ok(session.entityStates.npc.goalCompletionProof);
    session.entityStates.npc.goalStatus = 'completed';
    goals.rememberNpcGoal(session.entityStates.npc);
    assert.equal(goals.completeParentFromConfirmedChildren(session.entityStates.npc,
        3, result.event.id), true);
    const parent = Object.values(session.entityStates.npc.goalStates)
        .find(item => item.goal === npc.goal);
    assert.equal(parent.goalStatus, 'completed');
    assert.equal(session.entityStates.npc.location, 'garden');
    assert.equal(parent.goalCompletionProof.childEventIds.length, 2);
});

test('timeline snapshot restores plans and leaves another timeline isolated', () => {
    const { npc, world, session } = make();
    const other = structuredClone(session);
    other.id = 'timeline_b';
    goals.selectNpcGoal(npc, world, session, 1);
    assert.equal(goals.acceptNpcGoalProposal(npc, { npc_id: npc.id,
        goal: npc.goal, plan: [{ goal: 'Take Copper key' },
            { goal: 'Go to Garden', depends_on: [0] }] }, world, session), true);
    const history = globalThis.HordeWorldHistory.create({
        safeJsonClone: structuredClone,
        materializeWorldTurnSnapshot: (_sess, snapshot) => snapshot,
        bumpMemoryEpoch: () => {}, bumpWorldEpoch: () => {} });
    const snapshot = history.captureWorldTurnState(world, session);
    session.entityStates.npc.goalPool = [];
    session.entityStates.npc.goalStates = {};
    assert.equal(history.restoreWorldTurnState(world, session, snapshot, { strict: true }), true);
    assert.equal(session.entityStates.npc.goalPool.length, 2);
    assert.equal(session.entityStates.npc.goalPool[1].dependsOn.length, 1);
    assert.equal(other.entityStates.npc.goalPool, undefined);
    assert.equal(world.entities[0].goal, npc.goal,
        'runtime plan must not replace the authored NPC definition');
});

test('recurring pool goal reopens only after its configured interval', () => {
    const { npc, world, session } = make();
    npc.goalPool = [{ goal: 'Visit Garden', recurring: true,
        recurrenceAfterTurns: 3, priority: 90 }];
    session.entityStates.npc.goalStates = {
        'Visit Garden': { goal: 'Visit Garden', goalStatus: 'completed',
            goalResolvedTurn: 2, goalProgress: 100,
            goalCompletionProof: { eventId: 'earlier_event' } }
    };
    goals.selectNpcGoal(npc, world, session, 4);
    assert.equal(Object.values(session.entityStates.npc.goalStates)
        .find(item => item.goal === 'Visit Garden').goalStatus, 'completed');
    goals.selectNpcGoal(npc, world, session, 5);
    assert.equal(session.entityStates.npc.goal, 'Visit Garden');
    assert.equal(session.entityStates.npc.goalStatus, 'active');
    assert.equal(session.entityStates.npc.goalCompletionProof, null);
    assert.equal(session.entityStates.npc.goalRecurrenceCount, 1);
});
