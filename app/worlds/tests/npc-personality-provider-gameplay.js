'use strict';
const assert = require('node:assert/strict');
const client = require('../model-client');
require('../npc-personality');
const goals = require('../npc-goal-actions');

(async () => {
    const model = process.env.HORDE_TEST_MODEL || 'qwen2.5:14b-instruct-q4_K_M';
    const npc = { id: 'aster', type: 'npc', name: 'Aster',
        goal: 'Take the copper key', persona: 'Values keeping the copper key safe.' };
    const world = { id: 'provider_personality_gameplay',
        settings: { npcPersonality: { enabled: true } },
        entities: [npc, { id: 'key', type: 'item', name: 'Copper key', locationId: 'room' }],
        locations: [{ id: 'room', name: 'Room', exits: [{ targetLocationId: 'garden' }] },
            { id: 'garden', name: 'Garden', exits: [] }] };
    const session = { id: 'provider_timeline', turnCount: 1, playerLocation: 'garden',
        inventory: [], unlockedExits: {}, locationStates: {}, npcRelationships: {},
        entityStates: { aster: { location: 'room', inventory: [], goal: npc.goal,
            goalStatus: 'active' }, key: { location: 'room' } },
        worldClock: { absoluteMinutes: 100 }, placeDiscoveries: { aster: ['garden'] } };
    goals.selectNpcGoal(npc, world, session, 1);
    const options = goals.npcGoalOptions(npc, world, session).filter(option =>
        option.effect.type === 'item_transfer' && option.targetId === 'key'
        || option.effect.type === 'actor_move' && option.targetId === 'garden');
    assert.equal(options.length, 2);
    const modelStarted = performance.now();
    const reply = await client.json({ url: 'http://127.0.0.1:11434/v1/chat/completions',
        timeoutMs: 300000, init: { method: 'POST', headers: { 'Content-Type': 'application/json' } },
        body: { model, stream: false, temperature: 0,
            response_format: { type: 'json_object' }, messages: [
                { role: 'system', content: 'Choose one currently available NPC action for the stated goal. Return only JSON with an integer optionIndex.' },
                { role: 'user', content: JSON.stringify({ persona: npc.persona,
                    goal: session.entityStates.aster.goal,
                    motivation: session.entityStates.aster.goalSelection?.candidates?.[0]?.factors?.motivation,
                    options: options.map((option, optionIndex) => ({ optionIndex,
                        label: option.label, effect: option.effect })) }) }
            ] } });
    const modelMs = performance.now() - modelStarted;
    const content = reply.data?.choices?.[0]?.message?.content;
    assert.equal(typeof content, 'string', JSON.stringify(reply.data?.error || reply.data));
    const decision = JSON.parse(content);
    assert.equal(decision.optionIndex, options.findIndex(option => option.targetId === 'key'),
        `Provider chose an action unrelated to the NPC goal: ${content}`);
    const selected = options[decision.optionIndex];
    assert.equal(goals.acceptNpcGoalProposal(npc, { npc_id: npc.id, goal: npc.goal,
        label: selected.label, effect: selected.effect }, world, session), true);
    const step = goals.decideNpcGoalStep(npc, world, session);
    assert.equal(step.effect.payload.item_id, 'key');
    const result = goals.executeNpcGoalStep(npc, step, world, session,
        { simulationMinute: 100 });
    assert.equal(result.ok, true, result.reason);
    assert.equal(result.candidate.session.entityStates.aster.inventory.some(item =>
        (typeof item === 'string' ? item : item.id) === 'key'), true);
    console.log(JSON.stringify({ provider: 'Ollama', model, modelMs, chosen: selected.label,
        effect: step.effect.type, confirmedEvent: result.event.id,
        inventory: result.candidate.session.entityStates.aster.inventory }));
})().catch(error => { console.error(error); process.exitCode = 1; });
