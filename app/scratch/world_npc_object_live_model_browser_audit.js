'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '..');
const model = process.env.HORDE_CONTEXTUAL_MODEL || 'gemma4:31b-it-q4_K_M';

(async () => {
    const browser = await chromium.launch(launchOptions);
    const pending = new Set();
    let context;
    try {
        context = await browser.newContext();
        let modelCalls = 0;
        await context.route('**/*', async route => {
            const url = new URL(route.request().url());
            if (url.hostname === '127.0.0.1' && url.port === '11434') {
                modelCalls++;
                const controller = new AbortController();
                pending.add(controller);
                const timeout = setTimeout(() => controller.abort(), 90000);
                try {
                    const response = await fetch(route.request().url(), {
                        method: route.request().method(),
                        headers: { 'Content-Type': 'application/json' },
                        body: route.request().postData(),
                        signal: controller.signal
                    });
                    return route.fulfill({ status: response.status,
                        headers: { 'Access-Control-Allow-Origin': '*',
                            'Content-Type': 'application/json' },
                        body: await response.text() });
                } catch (error) {
                    return route.fulfill({ status: 502,
                        body: JSON.stringify({ error: { message: String(error) } }) });
                } finally {
                    clearTimeout(timeout);
                    pending.delete(controller);
                }
            }
            if (url.hostname !== 'npc-live.test') return route.abort();
            const file = path.resolve(root, '.' + (url.pathname === '/'
                ? '/index.html' : decodeURIComponent(url.pathname)));
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file))
                return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ contentType: { '.html': 'text/html',
                '.js': 'text/javascript', '.css': 'text/css' }[path.extname(file)]
                || 'application/octet-stream', body: fs.readFileSync(file) });
        });
        const page = await context.newPage();
        page.on('pageerror', error => console.error('PAGE ERROR', error.message));
        console.log('Opening fixture');
        await page.goto('https://npc-live.test/', { waitUntil: 'domcontentloaded', timeout: 30000 });
        console.log('Waiting for app');
        await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined'
            && !!companionAgencyTimer, null, { timeout: 30000 });
        console.log('App ready');
        const results = [];
        for (const [language, goal, description, objectName] of [
            ['en', 'Take the brass cup.', 'A brass cup rests on the workbench.', 'brass cup'],
            ['de', 'Nimm die Messingtasse.', 'Eine Messingtasse steht auf der Werkbank.', 'Messingtasse']
        ].filter(entry => !process.env.HORDE_LIVE_CASE || entry[0] === process.env.HORDE_LIVE_CASE)) {
            console.log(`Running ${language} model case`);
            const result = await page.evaluate(async ({ language, goal,
                description, objectName, model }) => {
                clearInterval(companionAgencyTimer);
                clearInterval(companionAlwaysOnTimer);
                state.globalSettings.apiProvider = 'local';
                state.globalSettings.localBaseUrl = 'http://127.0.0.1:11434/v1';
                const npc = { id: 'maker', type: 'npc', name: 'Maker',
                    startLocation: 'atelier', persona: 'Practical craftsperson.', goal };
                const world = { id: `npc_live_${language}`, name: 'A workshop',
                    description: 'An ordinary modern workshop.',
                    startLocationId: 'atelier', worldAgent: { enabled: true,
                        intervalTurns: 8, model },
                    hudConfig: { timeStep: 5 },
                    gameRules: { modules: { livingWorld: true, inventory: false } },
                    locations: [{ id: 'atelier', name: 'Atelier', description }],
                    entities: [npc, { id: 'bench', type: 'interactable',
                        name: 'workbench', locationId: 'atelier',
                        properties: { reachable: true } }] };
                state.worlds = [world];
                state.worldInstances = { [world.id]: { sessions: [], activeSessionId: null } };
                state.activeWorldId = world.id;
                const sess = prepareCurrentWorldSession();
                sess.setupComplete = true;
                sess.turnCount = 8;
                sess.entityStates.maker = { ...sess.entityStates.maker,
                    location: 'atelier', inventory: [], goal, goalStatus: 'active' };
                normalizeLivingWorldState(world, sess);
                const digest = buildWorldAgentDigest(world, sess);
                const evidence = HordeNpcGoalActions.npcObjectEvidence(npc,
                    worldForSession(world, sess), sess);
                const agent = await runWorldAgent(world, sess);
                const proposal = structuredClone(sess.entityStates.maker.goalActionProposal);
                const before = world.entities.filter(item => item.name === objectName).length;
                const reloaded = structuredClone(sess);
                state.worldInstances[world.id].sessions = [reloaded];
                state.worldInstances[world.id].activeSessionId = reloaded.id;
                reloaded.turnCount = 9;
                runLivingWorldTick(world, reloaded);
                const after = world.entities.filter(item => item.name === objectName);
                const pickup = { after: after.map(item => item.id),
                    inventory: structuredClone(reloaded.entityStates.maker.inventory),
                    events: (reloaded.turnEvents || []).filter(event =>
                        event.actor_id === 'maker').map(event => event.type) };
                let moved = null;
                if (language === 'en' && pickup.after.length === 1) {
                    const moveGoal = 'Place the brass cup on the workbench.';
                    world.entities.find(item => item.id === npc.id).goal = moveGoal;
                    reloaded.entityStates.maker.goal = moveGoal;
                    reloaded.entityStates.maker.goalStatus = 'active';
                    reloaded.entityStates.maker.goalActionProposal = null;
                    reloaded.entityStates.maker.goalActionProgress = null;
                    reloaded.entityStates.maker.goalBlockedReason = '';
                    reloaded.turnCount = 16;
                    const moveAgent = await runWorldAgent(world, reloaded);
                    const moveProposal = structuredClone(
                        reloaded.entityStates.maker.goalActionProposal);
                    reloaded.turnCount = 17;
                    runLivingWorldTick(world, reloaded);
                    moved = { agent: moveAgent, proposal: moveProposal,
                        benchType: world.entities.find(item =>
                            item.id === 'bench')?.type,
                        inventory: structuredClone(reloaded.entityStates.maker.inventory),
                        itemState: structuredClone(reloaded.entityStates[pickup.after[0]]),
                        blocked: reloaded.entityStates.maker.goalBlockedReason,
                        events: (reloaded.turnEvents || []).filter(event =>
                            event.actor_id === 'maker').map(event => event.type),
                        count: world.entities.filter(item => item.id === pickup.after[0]).length };
                }
                return { language, evidence, digestHasEvidence:
                    digest.includes('object_evidence'), agent, proposal,
                    before, ...pickup, moved,
                    status: reloaded.entityStates.maker.goalStatus,
                    blocked: reloaded.entityStates.maker.goalBlockedReason };
            }, { language, goal, description, objectName, model });
            results.push(result);
            console.log(JSON.stringify(result));
        }
        console.log('Model calls', modelCalls);
        assert.equal(modelCalls, process.env.HORDE_LIVE_CASE ? 2 : 3);
        for (const result of results) {
            assert(result.digestHasEvidence);
            assert.equal(result.evidence.length, 1);
            assert.equal(result.before, 0);
            assert.equal(result.proposal?.effect?.type, 'item_transfer');
            assert.equal(result.after.length, 1);
            assert(result.inventory.some(item => item.id === result.after[0]));
            assert.deepEqual(result.events.slice(-2), ['discovery', 'inventory']);
        }
        assert.equal(results[0].moved?.proposal?.effect?.type, 'item_transfer');
        assert.equal(results[0].moved?.benchType, 'interactable');
        assert.equal(results[0].moved?.count, 1);
        assert.equal(results[0].moved?.itemState?.location, 'atelier');
        assert.equal(results[0].moved?.itemState?.anchorId, 'bench');
        assert.deepEqual(results[0].moved?.inventory, []);
        const extras = await page.evaluate(async model => {
            const runCase = async ({ id, goal, description, rules }) => {
                const npc = { id: 'maker', type: 'npc', name: 'Maker',
                    startLocation: 'atelier', persona: 'Practical craftsperson.', goal };
                const world = { id, name: 'A workshop',
                    description: 'An ordinary modern workshop.',
                    startLocationId: 'atelier', worldAgent: { enabled: true,
                        intervalTurns: 8, model },
                    hudConfig: { timeStep: 5 },
                    gameRules: { modules: { livingWorld: true, inventory: false },
                        ...rules },
                    locations: [{ id: 'atelier', name: 'Atelier', description }],
                    entities: [npc] };
                state.worlds = [world];
                state.worldInstances = { [world.id]: { sessions: [], activeSessionId: null } };
                state.activeWorldId = world.id;
                const sess = prepareCurrentWorldSession();
                sess.setupComplete = true;
                sess.turnCount = 8;
                sess.entityStates.maker = { ...sess.entityStates.maker,
                    location: 'atelier', inventory: [], goal, goalStatus: 'active' };
                normalizeLivingWorldState(world, sess);
                const digest = buildWorldAgentDigest(world, sess);
                const agent = await runWorldAgent(world, sess);
                const proposal = structuredClone(sess.entityStates.maker.goalActionProposal);
                const reloaded = structuredClone(sess);
                state.worldInstances[world.id].sessions = [reloaded];
                state.worldInstances[world.id].activeSessionId = reloaded.id;
                reloaded.turnCount = 9;
                runLivingWorldTick(world, reloaded);
                const created = world.entities.filter(item => item.id !== npc.id);
                return { digestHasEvidence: digest.includes('object_evidence'),
                    agent, proposal, created: created.map(item => ({
                        id: item.id, name: item.name, type: item.type })),
                    states: Object.fromEntries(created.map(item => [item.id,
                        reloaded.entityStates[item.id]])),
                    decisions: structuredClone(reloaded.discoveryDecisions || {}),
                    events: (reloaded.turnEvents || []).filter(event =>
                        event.actor_id === npc.id).map(event => event.type),
                    blocked: reloaded.entityStates.maker.goalBlockedReason };
            };
            const used = await runCase({ id: 'npc_live_use',
                goal: 'Turn on the wall switch.',
                description: 'A wall switch is mounted beside the doorway.' });
            const discovered = await runCase({ id: 'npc_live_discovery',
                goal: 'Find a hammer.',
                description: 'An ordinary workshop with benches and tools.',
                rules: { universalChecks: { enabled: true,
                    rules: [HordeDynamicObjectDiscovery.defaultRule(1)] } } });
            return { used, discovered };
        }, model);
        console.log('Extra model cases', JSON.stringify(extras));
        assert.equal(extras.used.proposal?.effect?.type, 'interactable_transition');
        assert.equal(extras.used.created.length, 1);
        assert.equal(extras.used.states[extras.used.created[0].id]?.interactableState, 'on');
        assert.deepEqual(extras.used.events.slice(-2), ['discovery', 'environment']);
        assert.equal(extras.discovered.proposal?.effect?.type, 'item_introduce');
        assert.equal(extras.discovered.created.length, 1);
        assert.match(extras.discovered.created[0].name, /^(?:a )?hammer$/i);
        assert(Object.values(extras.discovered.decisions).some(item => item.success === true));
        assert.deepEqual(extras.discovered.events.slice(-1), ['discovery']);
        console.log('PASS real World Agent: German/English contextual NPC pickup and reload');
    } finally {
        console.log('Closing browser');
        for (const controller of pending) controller.abort();
        await context?.unrouteAll({ behavior: 'ignoreErrors' });
        console.log('Routes removed');
        await Promise.race([browser.close(), new Promise(resolve =>
            setTimeout(resolve, 5000))]);
        console.log('Browser closed');
    }
})().then(() => process.exit(0), error => {
    console.error(error); process.exit(1);
});
