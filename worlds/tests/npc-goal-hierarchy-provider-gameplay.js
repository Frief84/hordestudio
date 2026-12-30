'use strict';
const assert = require('node:assert/strict');
const client = require('../model-client');
require('../npc-personality');
const goals = require('../npc-goal-actions');

(async () => {
    const model = process.env.HORDE_TEST_MODEL || 'qwen2.5:14b-instruct-q4_K_M';
    const npc = { id: 'aster', type: 'npc', name: 'Aster',
        goal: 'Get the Copper key and then reach Garden',
        persona: 'Practical, patient, keeps promises.' };
    const world = { id: 'provider_hierarchy_gameplay', entities: [npc,
        { id: 'key', type: 'item', name: 'Copper key', locationId: 'room' }],
    locations: [{ id: 'room', name: 'Room', exits: [{ targetLocationId: 'garden' }] },
        { id: 'garden', name: 'Garden', exits: [] }] };
    const session = { id: 'isolated_provider_timeline', turnCount: 1,
        playerLocation: 'garden', inventory: [], unlockedExits: {},
        locationStates: {}, npcRelationships: {},
        entityStates: { aster: { location: 'room', inventory: [], goal: npc.goal,
            goalStatus: 'active' }, key: { location: 'room' } },
        worldClock: { absoluteMinutes: 100 }, placeDiscoveries: { aster: ['garden'] } };
    goals.selectNpcGoal(npc, world, session, 1);
    const options = goals.npcGoalOptions(npc, world, session)
        .filter(option => ['item_transfer', 'actor_move'].includes(option.effect.type))
        .map(option => ({ label: option.label, effect: option.effect }));
    const started = performance.now();
    const request = async feedback => client.json({ url: 'http://127.0.0.1:11434/v1/chat/completions',
        timeoutMs: 300000, init: { method: 'POST',
            headers: { 'Content-Type': 'application/json' } },
        body: { model, stream: false, temperature: 0,
            response_format: { type: 'json_object' }, messages: [
                { role: 'system', content: 'You plan an NPC goal using only the supplied local actions and the NPC goal. Return JSON only: {"plan":[{"goal":"short imperative goal naming an available target","depends_on":[]},{"goal":"short imperative goal naming an available target","depends_on":[0]}]}. Do not claim actions happened.' },
                { role: 'user', content: JSON.stringify({ persona: npc.persona,
                    goal: npc.goal, location: 'Room', knownLocations: ['Garden'],
                    options, feedback }) }
            ] } });
    let plan, content, accepted = false, attempts = 0;
    while (!accepted && attempts < 3) {
        const response = await request(attempts ?
            'The preceding plan was rejected because a subgoal depended on itself or a later step. For step index 0 use []; for step index 1 use [0]. Keep the same grounded targets.' : '');
        content = response.data?.choices?.[0]?.message?.content;
        assert.equal(typeof content, 'string', JSON.stringify(response.data?.error || response.data));
        plan = JSON.parse(content).plan;
        assert.equal(Array.isArray(plan), true, content);
        accepted = goals.acceptNpcGoalProposal(npc, { npc_id: npc.id,
            goal: npc.goal, plan }, world, session);
        attempts++;
    }
    assert.equal(accepted, true, content);
    const selected = goals.selectNpcGoal(npc, world, session, 2);
    assert.notEqual(selected.goal, npc.goal, 'NPC should pursue its own first subgoal');
    const step = goals.decideNpcGoalStep(npc, world, session);
    assert.ok(step, `No grounded step for ${selected.goal}: ${content}`);
    const result = goals.executeNpcGoalStep(npc, step, world, session,
        { simulationMinute: 100 });
    assert.equal(result.ok, true, result.reason);
    assert.ok(result.event?.id);
    console.log(JSON.stringify({ provider: 'Ollama', model,
        modelMs: Math.round(performance.now() - started), attempts, plan,
        selected: selected.goal, action: step.effect,
        confirmedEvent: result.event.id,
        worldChange: result.candidate.session.entityStates.aster.location !== 'room'
            || result.candidate.session.entityStates.aster.inventory.length > 0 }));
})().catch(error => { console.error(error); process.exitCode = 1; });
