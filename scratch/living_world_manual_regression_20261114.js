'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { functionSource } = require('./app_source');
const intent = require('../worlds/resolved-intent');

const failures = [];
async function check(name, run) {
    try { await run(); console.log(`PASS ${name}`); }
    catch (error) { failures.push(name); console.error(`FAIL ${name}: ${error.message}`); }
}

(async () => {
    for (const language of ['de', 'en']) await check(`${language} World summary reads the selected timeline and canonical state`, async () => {
        const world = { id: 'world_sample', name: 'Garden House', model: 'test-model',
            locations: [{ id: 'loc_garden', name: 'Garden' }],
            entities: [{ id: 'npc_ada', type: 'npc', name: 'Ada', startLocation: 'loc_garden' }] };
        const session = { id: 'timeline_b', playerLocation: 'loc_garden',
            entityStates: { npc_ada: { location: 'loc_garden' } },
            quests: [{ title: 'Find the note', status: 'active' }],
            history: [{ role: 'user', text: 'Ich suche nach dem Brief.' },
                { role: 'dm', text: 'Ada zeigt auf die Bank.' }] };
        let shown;
        const context = vm.createContext({
            state: { view: 'worldPlay', activeWorldId: world.id, worlds: [world],
                globalSettings: { defaultModel: 'test-model' } },
            getCurrentWorldSession: () => session,
            showToast: () => {}, worldOutputLanguage: () => language,
            sessionNpcs: () => world.entities,
            fetch: () => { throw new Error('World summary must not use a model to establish facts'); },
            showConfirmModal: (_title, value) => { shown = value; }
        });
        vm.runInContext(`${functionSource('buildWorldSummary')}; ${functionSource('summarizeStory')}; globalThis.run = summarizeStory`, context);
        await context.run();
        assert(shown.includes('Ada zeigt auf die Bank.'));
        assert(shown.includes('Garden'));
        assert(shown.includes('Find the note'));
        assert(shown.includes('Ada: Garden'));
        assert(!shown.includes('undefined'));
        assert(shown.startsWith(language === 'de' ? 'Bisheriger Verlauf' : 'Story so far'));
    });

    for (const [language, input, target] of [
        ['de', 'Ich untersuche die geschnitzte Bank.', 'geschnitzte Bank'],
        ['en', 'I inspect the carved bench.', 'carved bench']
    ]) await check(`${language} free observation stays effect-free`, () => {
        const proposed = { protocol: 'resolved_intent_v1', steps: [{
            kind: 'observation', source_quote: input, target_id: target }] };
        const normalized = intent.normalizeProposal(proposed, { input,
            references: [{ id: 'loc_garden', type: 'location', name: 'Garden' }] });
        const result = intent.validate(normalized, { input,
            references: [{ id: 'loc_garden', type: 'location', name: 'Garden' }] });
        assert(result.ok, JSON.stringify(result.errors));
        assert.equal(result.intent.steps[0].kind, 'observation');
        assert.equal(result.intent.steps[0].target_id, undefined);
    });

    await check('Unregistered physical changes still fail semantic validation', () => {
        const input = 'Open the carved bench.';
        const result = intent.validate({ protocol: 'resolved_intent_v1', steps: [{
            kind: 'interaction', operation: 'open', target_id: 'carved_bench',
            source_quote: input }] }, { input, references: [] });
        assert(!result.ok);
        assert(result.errors.some(error => error.reason === 'unknown_intent_target'));
    });
    await check('Malformed observation targets still fail semantic validation', () => {
        const input = 'Inspect the room.';
        const result = intent.validate({ protocol: 'resolved_intent_v1', steps: [{
            kind: 'observation', target_id: null, source_quote: input
        }] }, { input, references: [] });
        assert(!result.ok);
    });

    for (const language of ['de', 'en']) await check(`${language} NPC movements follow witnessed state changes`, () => {
        const world = { locations: [{ id: 'hall', name: 'Hall' },
            { id: 'yard', name: 'Yard' }], entities: [{ id: 'npc_ada',
            name: 'Ada', type: 'npc' }] };
        const context = vm.createContext({ worldOutputLanguage: () => language,
            sessionNpcs: () => world.entities });
        vm.runInContext(`${functionSource('worldNpcMovementNarration')}; globalThis.run = worldNpcMovementNarration`, context);
        const before = { playerLocation: 'hall', entityStates: {
            npc_ada: { location: 'hall' } } };
        const moving = { playerLocation: 'hall', entityStates: {
            npc_ada: { location: null, journey: { originId: 'hall',
                destinationId: 'yard', path: ['hall', 'yard'], progressIndex: 0 } } } };
        const arrived = { playerLocation: 'yard', entityStates: {
            npc_ada: { location: 'yard' } } };
        const departure = context.run(world, before, moving);
        assert.equal(departure.length, 1);
        assert(departure[0].text.includes('Ada'));
        assert.equal(departure[0].kind, 'departure');
        const arrival = context.run(world, moving, arrived);
        assert.equal(arrival.length, 1);
        assert.equal(arrival[0].kind, 'arrival');
        assert.equal(context.run(world, { ...before, playerLocation: 'yard' }, moving).length, 0);
        const bounced = { playerLocation: 'hall', entityStates: { npc_ada: {
            location: null, journey: { originId: 'yard', destinationId: 'hall',
                path: ['yard', 'hall'], progressIndex: 0 } } } };
        const bounceNotes = context.run(world, before, bounced);
        assert.equal(bounceNotes.length, 1);
        assert.equal(bounceNotes[0].kind, 'departure');
        assert(!bounceNotes[0].text.includes('toward “Hall”'));
    });

    await check('NPC arrival stays available for the next player turn', () => {
        const world = { locations: [{ id: 'hall', name: 'Hall' },
            { id: 'yard', name: 'Yard' }] };
        const npc = { id: 'npc_ada', name: 'Ada' };
        const sess = { turnCount: 5, playerLocation: 'hall', entityStates: {
            npc_ada: { location: null, journey: { originId: 'yard',
                destinationId: 'hall', path: ['yard', 'hall'],
                legTravelMinutes: [1], progressIndex: 0, segmentStartMinute: 9,
                activity: 'visiting' } } } };
        const context = vm.createContext({
            worldForSession: value => value,
            getLocationRef: (value, id) => value.locations.find(place => place.id === id),
            worldNpcJourneyEdge: () => true, isNpcActive: () => true,
            queueEngineEvent: () => {}, HordeWorldLore: { rememberPlace: () => {} }
        });
        vm.runInContext(`${functionSource('advanceNpcJourney')}; globalThis.run = advanceNpcJourney`, context);
        assert.equal(context.run(world, sess, npc, 10), true);
        assert.equal(sess.entityStates.npc_ada.location, 'hall');
        assert.equal(sess.entityStates.npc_ada.pinnedUntilTurn, 7);
    });

    await check('Present NPC evidence carries canonical visibility and reachability', () => {
        const world = { entities: [{ id: 'npc_ada', type: 'npc', name: 'Ada' },
            { id: 'npc_ben', type: 'npc', name: 'Ben' }] };
        const session = { playerLocation: 'hall', history: [], entityStates: {
            npc_ada: { location: 'hall', observations: [] },
            npc_ben: { location: 'hall', hidden: true, reachable: false, observations: [] }
        } };
        const context = vm.createContext({ sessionNpcs: () => world.entities,
            selectWorldNpcKnowledge: () => [] });
        vm.runInContext(`${functionSource('worldResolvedIntentPeople')}; globalThis.run = worldResolvedIntentPeople`, context);
        const people = context.run(world, session, session, 'Look around.');
        assert.equal(people.length, 2);
        assert.equal(people[0].visible, true);
        assert.equal(people[0].reachable, true);
        assert.equal(people[1].visible, false);
        assert.equal(people[1].reachable, false);
    });

    if (failures.length) process.exitCode = 1;
})();
