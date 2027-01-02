'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('../../scratch/browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '../..');

(async () => {
    const browser = await chromium.launch(launchOptions);
    try {
        const context = await browser.newContext();
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.hostname !== 'scene-controls.test') return route.abort();
            const relative = decodeURIComponent(url.pathname.slice(1) || 'index.html');
            const file = path.resolve(root, relative);
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file)
                || !fs.statSync(file).isFile()) return route.fulfill({ status: 404, body: '' });
            const mime = { '.html': 'text/html', '.js': 'text/javascript',
                '.css': 'text/css', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream';
            return route.fulfill({ contentType: mime, body: fs.readFileSync(file) });
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto('https://scene-controls.test/');
        await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined'
            && !!companionAgencyTimer && !!globalThis.HordeWorldSceneControls);
        const result = await page.evaluate(async () => {
            clearInterval(companionAgencyTimer);
            clearInterval(companionAlwaysOnTimer);
            const world = { id: 'scene_controls_fixture', name: 'Room fixture',
                model: 'offline', contextSize: 32768, maxTokens: 512, dmPrompt: '', intro: '',
                startLocationId: 'room', locations: [{ id: 'room', name: 'Room',
                    description: 'A plain room.', exits: [{ targetLocationId: 'hall',
                        text: 'north door to Hall', doorId: 'door_fixture',
                        doorInitialState: 'closed' }] },
                    { id: 'hall', name: 'Hall', description: 'A hall.', exits: [] }],
                entities: [
                    { id: 'cup', type: 'item', name: 'Cup', locationId: 'room', quantity: 1 },
                    { id: 'box', type: 'object', name: 'Box', locationId: 'room',
                        interactable: { initialState: 'closed', transitions: [
                            { from: 'closed', to: 'open' }, { from: 'open', to: 'closed' }
                        ] } },
                    { id: 'coin', type: 'item', name: 'Coin', locationId: 'room',
                        properties: { containerId: 'box' } },
                    { id: 'table', type: 'interactable', name: 'Table', locationId: 'room' },
                    { id: 'mara', type: 'npc', name: 'Mara', locationId: 'room',
                        dialogueTopics: [{ topic: 'your name', reply: 'I am Mara.' }] }
                ],
                kernel: { enabled: true, memoryMode: 'ledger', sceneDrafts: true,
                    sceneDraftProtocol: 'scene_draft_v3', serverBindings: false,
                    resolveFirst: true },
                gameRules: { modules: { inventory: true } },
                hudConfig: { startTimeHours: 8, startTimeMinutes: 0, timeStep: 5 } };
            state.worlds = [world];
            state.worldInstances = { [world.id]: { sessions: [], activeSessionId: null } };
            state.activeWorldId = world.id;
            const session = prepareCurrentWorldSession();
            session.setupComplete = true;
            session.playerLocation = 'room';
            session.entityStates ||= {};
            session.entityStates.player = { location: 'room' };
            session.entityStates.box = { location: 'room', interactableState: 'closed' };
            session.entityStates.cup = { location: 'room', quantity: 1 };
            session.entityStates.coin = { location: 'room', quantity: 1, containerId: 'box' };
            session.entityStates.mara = { location: 'room' };
            switchView('worldPlay');
            renderWorldPlayState();
            const initial = [...document.querySelectorAll('#world-room-actions-list button')]
                .map(button => button.textContent);
            const beforeVersion = session.worldStateVersion;
            let modelCalls = 0;
            const fetchBefore = window.fetch;
            window.fetch = (...args) => {
                if (String(args[0]).includes('/chat/completions')) {
                    modelCalls++;
                    throw new Error('Scene control requested a model');
                }
                return fetchBefore(...args);
            };
            const keysFor = async keys => {
                const current = getCurrentWorldSession();
                await executeWorldTurn({ type: 'world_scene_actions',
                    worldId: world.id, sessionId: current.id, locationId: 'room', keys });
                return getCurrentWorldSession();
            };
            // One multi-step turn: open the container, then take its contents.
            const afterSequence = await keysFor(['transition:box:open', 'take:coin']);
            const coinHeld = afterSequence.inventory?.some(entry =>
                (typeof entry === 'string' ? entry : entry?.id) === 'coin');
            // Placement of the held item on a visible anchor, same pipeline.
            const afterPlace = await keysFor(['place:coin:on:table']);
            // Physical door control through the same transaction.
            const afterDoor = await keysFor(['door:door_fixture:open']);
            // NPC topic question, bound without a model interpretation call.
            const afterTopic = await keysFor(['ask:mara:your name']);
            const after = afterTopic;
            return { initial, modelCalls, beforeVersion,
                version: after.worldStateVersion,
                box: after.entityStates.box?.interactableState,
                receipts: after.worldTurnReceipts?.length || 0,
                last: after.history?.at(-1)?.text || '',
                coinHeld, coinAnchor: afterPlace.entityStates.coin?.anchorId,
                door: afterDoor.unlockedExits?.door_fixture,
                topicHistory: after.history?.filter(message => message.role === 'user').length || 0 };
        });
        assert.deepEqual(errors, [], 'Browser script errors');
        assert(result.initial.some(label => label.includes('Cup')));
        assert(!result.initial.some(label => label.includes('Coin')));
        assert(result.initial.some(label => label.includes('Mara')), 'NPC topic must be offered');
        assert(result.initial.some(label => label.includes('door')), 'Physical door must be offered');
        assert.equal(result.modelCalls, 0, 'A bound room action should not need interpretation');
        assert.equal(result.box, 'open', JSON.stringify(result));
        assert(result.coinHeld, 'Sequence open-then-take must hold the coin');
        assert.equal(result.coinAnchor, 'table', JSON.stringify(result));
        assert.equal(result.door, true, 'Door control must commit through the turn');
        assert(result.topicHistory >= 4, 'All four bound turns must commit history');
        assert(result.receipts > 0, JSON.stringify(result));
        assert(result.version > result.beforeVersion, JSON.stringify(result));
        console.log('scene controls browser: PASS');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
