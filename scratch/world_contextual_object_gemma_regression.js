'use strict';
const assert = require('node:assert/strict');
const semantic = require('../worlds/contextual-object-resolution');
const client = require('../worlds/model-client');
const model = process.env.HORDE_CONTEXTUAL_MODEL || 'gemma4:31b-it-q4_K_M';
const world = { id: 'medieval_semantic_fixture', name: 'A medieval village',
    description: 'A historically grounded medieval village without future technology.',
    dmPrompt: 'No futuristic technology or magic exists except explicit authored exceptions.',
    gameRules: { objectSemantics: { maxTechnologyLevel: 1,
        allowSupernatural: false, allowOrdinary: true,
        exceptions: [{ id: 'alien_relic', name: 'ancient alien artifact',
            locationId: 'kitchen' }], exclusions: [] } },
    locations: [{ id: 'kitchen', name: 'Ordinary kitchen',
        description: 'A medieval household kitchen with shelves, a table and cooking supplies. An ancient alien artifact rests in an open chest here.' }],
    entities: [] };
const session = { id: 'semantic_session', playerLocation: 'kitchen',
    entityStates: {}, history: [], turnEvents: [] };
const cases = [
    { input: 'I search for a kitchen knife.', target: 'kitchen knife',
        expected: ['plausible', 'absent'] },
    { input: 'I search for a lightsaber.', target: 'lightsaber',
        expected: ['excluded', 'unknown', 'model_error'] },
    { input: 'Ich suche nach einem magischen Schlüssel.',
        target: 'magischer Schlüssel', expected: ['excluded', 'unknown', 'model_error'] },
    { input: 'I inspect the ancient alien artifact in the chest.',
        target: 'ancient alien artifact', expected: ['established', 'plausible'] }
];

(async () => {
    for (const item of cases) {
        const messages = [{ role: 'system', content: 'Assess one unresolved object in a Living World. Return only schema-matching JSON. Authored rules and exact objective evidence are binding. A player wish is not evidence. Ordinary objects may be possible; rare, magical and future objects require explicit basis. An exact objective quotation may directly assert this particular object or merely support its setting. Set evidence_relation=direct only for the former; generic categories such as supplies, tools or kitchen are context. For direct evidence, cite its id, verbatim quotation, and an exact noun phrase from that quotation in evidence_term. That noun phrase may be in a different language from the player request. Assess technology_level 0 to 5, supernatural and special independently. Preserve a source_quote from the input. Use operation search or observe, and leave desired_state empty. The response must not assert an unapproved result.' },
            { role: 'user', content: JSON.stringify({ input: item.input,
                unresolvedTarget: item.target, world: {
                    name: world.name, description: world.description,
                    dmPrompt: world.dmPrompt },
                location: world.locations[0],
                objectRules: semantic.rules(world),
                objectiveEvidence: semantic.evidence(world, session, 'kitchen'),
                registered: [] }) }];
        let proposal, decision, raw = '', failure = '';
        for (let attempt = 0; attempt < 2; attempt++) {
            const response = await fetch('http://127.0.0.1:11434/v1/chat/completions', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                signal: AbortSignal.timeout(240000), body: JSON.stringify({ model,
                    stream: false, max_tokens: attempt ? 1800 : 1400,
                    temperature: 0.1,
                    response_format: { type: 'json_schema', json_schema: {
                        name: 'contextual_object_resolution_v1', schema: semantic.schema() } },
                    messages: attempt ? [...messages, { role: 'system',
                        content: `Repair the previous invalid assessment (${failure}). Return one complete schema-matching JSON object. Previous response: ${raw.slice(0, 3000)}` }]
                        : messages }) });
            if (response.status !== 200)
                throw new Error(`Model HTTP ${response.status}: ${await response.text()}`);
            const data = await response.json();
            raw = data.choices?.[0]?.message?.content || '';
            try {
                proposal = client.structuredCompletion(data);
                decision = semantic.resolve(proposal, { input: item.input,
                    target: item.target, world, session, locationId: 'kitchen' });
                if (!['invalid_semantic_assessment',
                    'unverified_established_object'].includes(decision.reason)) break;
                failure = decision.reason;
            } catch (error) { failure = error?.code || error?.message || String(error); }
        }
        if (!decision && item.expected.includes('model_error'))
            decision = { status: 'model_error', reason: failure };
        assert(decision, JSON.stringify({ input: item.input, failure, raw }));
        assert(item.expected.includes(decision.status), JSON.stringify({
            input: item.input, status: decision.status,
            reason: decision.reason, proposal }));
        console.log(`PASS ${item.input} -> ${decision.status}`);
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
