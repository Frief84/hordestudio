'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '..');

(async () => {
    const browser = await chromium.launch(launchOptions);
    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.hostname !== 'session-zero.test') return route.abort();
            const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
                return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ contentType: { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css' }[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
        });
        await page.goto('https://session-zero.test/');
        await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined' && !!companionAgencyTimer);
        await page.evaluate(() => { clearInterval(companionAgencyTimer); clearInterval(companionAlwaysOnTimer); });
        const result = await page.evaluate(async () => {
            createNewWorld();
            const world = state.editingWorld;
            world.locations = [{ id: 'loc_home', name: 'Home', exits: [] }, { id: 'loc_square', name: 'Square', exits: [] }];
            world.startLocationId = 'loc_square';
            world.groups = [{ id: 'family', name: 'Family', type: 'household', homeLocationId: 'loc_home' }];
            world.factions = [{ id: 'guild', name: 'Guild', reputation: 0 }];
            world.entities = [
                { id: 'ada', name: 'Ada', type: 'npc', playable: true, persona: 'Practical and kind.',
                    startLocation: 'loc_home', homeLocation: 'loc_home', groupIds: ['family'], householdId: 'family',
                    factionId: 'guild', factionReputation: 20, legalStatus: 'citizen',
                    inventory: ['Key'], skills: ['Tracking'], goal: 'Find the map', schedule: [{ time: '10:00', locationId: 'loc_square', activity: 'Shop' }] },
                { id: 'ben', name: 'Ben', type: 'npc', playable: true, homeLocation: 'loc_home', persona: 'Reserved.' },
                { id: 'cy', name: 'Cy', type: 'npc', startLocation: 'loc_square', persona: 'Curious.' }
            ];
            world.relationships = [{ a: 'ada', b: 'cy', label: 'sibling', score: 60 }];
            world.startingLives = [{ id: 'life', name: 'Traveler', role: 'Traveler', startLocationId: 'loc_square',
                homeLocationId: '', inventory: ['Bag'], skills: [], perks: [], flaws: [], privileges: [], obligations: [],
                holdings: [], groupIds: [], startingRelationships: [], statOverrides: {} }];
            normalizeAuthoredWorld(world);
            const authored = () => JSON.stringify({ entities: world.entities, relationships: world.relationships,
                locations: world.locations, startingLives: world.startingLives });
            const template = authored();
            state.worlds = [world]; state.activeWorldId = world.id; state.personas = [{ id: 'mine', name: 'My Persona', text: 'Explorer' }];
            const session = { id: 's1', name: 'Timeline' };
            state.worldInstances[world.id] = { sessions: [session], activeSessionId: session.id };
            resetWorldTimeline(world, session);
            const beforeCount = world.entities.length;
            const oldSave = saveWorldsState;
            const oldLifeInitializer = initializeTimelineLife;
            saveWorldsState = async () => {};
            initializeTimelineLife = async () => { throw Error('Unexpected life enrichment model path'); };
            openSessionZero(() => {});
            const options = [...document.querySelector('#sz-persona-select').options].map(option => option.value);
            document.querySelector('#sz-persona-select').value = 'world:ada';
            document.querySelector('#sz-persona-select').dispatchEvent(new Event('change'));
            document.querySelector('#sz-begin-btn').click();
            await new Promise(resolve => setTimeout(resolve, 30));
            saveWorldsState = oldSave;
            initializeTimelineLife = oldLifeInitializer;
            const output = {
                worldId: world.id,
                options, playerEntityId: session.playerEntityId, personaId: session.personaId,
                location: session.playerLocation, inventory: session.inventory, name: session.playerIdentity.personaName,
                relationship: session.entityStates.cy.relationshipToPlayer,
                factionReputation: session.factions.find(item => item.id === 'guild')?.reputation,
                legalStatus: session.legalStanding.guild?.status,
                npcIds: sessionNpcs(world, session).map(person => person.id),
                count: world.entities.length, beforeCount, templateUnchanged: authored() === template,
                snapshotId: session.setupSnapshot?.playerEntityId,
                enrichment: session.lifeSeed,
                priority: (() => {
                    const crowd = Array.from({ length: 18 }, (_, index) => ({
                        id: `crowd_${index}`, type: 'npc', name: `Crowd ${index}`,
                        simulationDepth: 'background', isMajor: index === 17
                    }));
                    crowd[17].simulationDepth = 'core';
                    const coreIncluded = selectForegroundNpcs(world, session, crowd, '', 16)
                        .some(person => person.id === 'crowd_17');
                    crowd[17].isMajor = false;
                    const background = selectForegroundNpcs(world, session, crowd, '', 16)
                        .map(person => person.id);
                    crowd.forEach(person => { person.simulationDepth = 'recurring'; });
                    const recurring = selectForegroundNpcs(world, session, crowd, '', 16)
                        .map(person => person.id);
                    return { coreIncluded, standardEqual: JSON.stringify(background) === JSON.stringify(recurring) };
                })()
            };
            return output;
        });
        assert.deepEqual(result.options, ['world:ada', 'world:ben', 'persona:mine', 'life']);
        assert.equal(result.playerEntityId, 'ada');
        assert.equal(result.snapshotId, 'ada');
        assert.equal(result.personaId, '');
        assert.equal(result.location, 'loc_home');
        assert.deepEqual(result.inventory, ['Key']);
        assert.equal(result.name, 'Ada');
        assert.equal(result.relationship, 'sibling');
        assert.equal(result.factionReputation, 20);
        assert.equal(result.legalStatus, 'citizen');
        assert.deepEqual(result.npcIds, ['ben', 'cy']);
        assert.equal(result.count, result.beforeCount);
        assert(result.templateUnchanged);
        assert.equal(result.enrichment, null);
        assert(result.priority.coreIncluded && result.priority.standardEqual);
        const preferencesOnly = await page.evaluate(async () => {
            const session = getCurrentWorldSession();
            const oldSave = saveWorldsState;
            saveWorldsState = async () => {};
            const before = JSON.stringify({ playerEntityId: session.playerEntityId,
                inventory: session.inventory, playerIdentity: session.playerIdentity,
                setupSnapshot: session.setupSnapshot });
            openSessionZero(null);
            document.getElementById('sz-tone').value = 'Grim & serious';
            document.getElementById('sz-tone').dispatchEvent(new Event('change'));
            const summaryUpdated = document.getElementById('sz-session-summary').textContent.includes('Tone: Grim & serious');
            document.getElementById('sz-begin-btn').click();
            await new Promise(resolve => setTimeout(resolve, 30));
            saveWorldsState = oldSave;
            return { unchanged: before === JSON.stringify({ playerEntityId: session.playerEntityId,
                inventory: session.inventory, playerIdentity: session.playerIdentity,
                setupSnapshot: session.setupSnapshot }), tone: session.storyPrefs.tone,
                summaryUpdated };
        });
        assert(preferencesOnly.unchanged);
        assert.equal(preferencesOnly.tone, 'Grim & serious');
        assert(preferencesOnly.summaryUpdated);
        const dialogAccessible = await page.evaluate(() => {
            openSessionZero(null);
            document.getElementById('sz-persona-select').focus();
            const dialog = document.querySelector('.session-zero-modal');
            return dialog.getAttribute('role') === 'dialog'
                && dialog.getAttribute('aria-modal') === 'true'
                && dialog.getAttribute('aria-labelledby') === 'session-zero-title';
        });
        assert(dialogAccessible);
        await page.keyboard.press('Escape');
        assert(await page.locator('#world-session-zero-overlay').evaluate(node => node.classList.contains('hidden')));
        const [worldExport] = await Promise.all([
            page.waitForEvent('download'),
            page.locator('#export-world-btn').evaluate(button => button.click())
        ]);
        const worldFile = await worldExport.path();
        const exportedWorld = JSON.parse(fs.readFileSync(worldFile, 'utf8'));
        assert.deepEqual(exportedWorld.entities.filter(person => person.playable).map(person => person.id), ['ada', 'ben']);
        const [chooser] = await Promise.all([
            page.waitForEvent('filechooser'),
            page.locator('#import-world-btn').evaluate(button => button.click())
        ]);
        await chooser.setFiles(worldFile);
        await page.waitForFunction(() => state.worlds.length === 2);
        await page.locator('#toast-container .toast.success').filter({ hasText: 'Imported "New World"' }).waitFor();
        const importedPlayable = await page.evaluate(() => state.worlds[1].entities
            .filter(person => person.playable).map(person => person.id));
        assert.deepEqual(importedPlayable, ['ada', 'ben']);
        const otherSources = await page.evaluate(async () => {
            const world = state.worlds[0];
            const originalSave = saveWorldsState;
            const originalInitializer = initializeTimelineLife;
            saveWorldsState = async () => {};
            initializeTimelineLife = async () => { throw Error('Unexpected life enrichment model path'); };
            const start = async (id, value, dropEquipment = false) => {
                const session = { id, name: id };
                state.worldInstances[world.id].sessions.push(session);
                state.worldInstances[world.id].activeSessionId = id;
                resetWorldTimeline(world, session);
                openSessionZero(() => {});
                const select = document.querySelector('#sz-persona-select');
                const options = [...select.options].map(option => option.value);
                select.value = value;
                select.dispatchEvent(new Event('change'));
                if (dropEquipment) document.querySelector('#sz-equipment-list input').click();
                const noEmptyFields = ['sz-skill-section', 'sz-trait-section']
                    .every(field => document.getElementById(field).hidden);
                const summary = document.getElementById('sz-session-summary').textContent;
                document.querySelector('#sz-begin-btn').click();
                await new Promise(resolve => setTimeout(resolve, 30));
                return { options, name: session.playerIdentity.personaName, playerEntityId: session.playerEntityId,
                    personaId: session.personaId, location: session.playerLocation,
                    inventory: session.inventory, role: session.playerIdentity.role,
                    npcIds: sessionNpcs(world, session).map(person => person.id),
                    noEmptyFields, lifeSeed: session.lifeSeed, summary };
            };
            const persona = await start('s2', 'persona:mine');
            const life = await start('s3', 'life');
            const lifeWithoutEquipment = await start('s7', 'life', true);
            const homeOnlyPerson = await start('s6', 'world:ben');
            world.entities.find(person => person.id === 'ben').playable = false;
            const singlePlayable = await start('s5', 'world:ada');
            world.entities.find(person => person.id === 'ben').playable = true;
            const exported = worldPersistenceManifest(world);
            const imported = safeJsonClone(exported);
            imported.mediaAssets = [];
            normalizeAuthoredWorld(imported);
            const portablePlayable = imported.entities.filter(person => person.playable).map(person => person.id);
            world.entities.forEach(person => { delete person.playable; });
            normalizeWorldDirectoryData(world);
            const legacyStart = await start('s4', 'life');
            const legacyPlayable = world.entities.some(person => person.playable);
            const manifestPlayable = worldPersistenceManifest(world).entities.some(person => person.playable);
            saveWorldsState = originalSave;
            initializeTimelineLife = originalInitializer;
            return { persona, life, lifeWithoutEquipment, homeOnlyPerson, singlePlayable, legacyStart,
                portablePlayable, legacyPlayable, manifestPlayable };
        });
        assert.equal(otherSources.persona.name, 'My Persona');
        assert.equal(otherSources.persona.personaId, 'mine');
        assert.equal(otherSources.persona.playerEntityId, '');
        assert.equal(otherSources.persona.location, 'loc_square');
        assert.deepEqual(otherSources.persona.inventory, []);
        assert.deepEqual(otherSources.persona.npcIds, ['ada', 'ben', 'cy']);
        assert.equal(otherSources.life.role, 'Traveler');
        assert.equal(otherSources.life.location, 'loc_square');
        assert.deepEqual(otherSources.life.inventory, ['Bag']);
        assert(otherSources.life.summary.includes('1 possessions'));
        assert.deepEqual(otherSources.lifeWithoutEquipment.inventory, []);
        assert(otherSources.lifeWithoutEquipment.summary.includes('No starting equipment'));
        assert.equal(otherSources.life.personaId, '');
        assert(otherSources.life.noEmptyFields);
        assert.equal(otherSources.life.lifeSeed, null);
        assert.equal(otherSources.homeOnlyPerson.location, 'loc_home');
        assert.deepEqual(otherSources.homeOnlyPerson.npcIds, ['ada', 'cy']);
        assert.deepEqual(otherSources.singlePlayable.options, ['world:ada', 'persona:mine', 'life']);
        assert.deepEqual(otherSources.legacyStart.options, ['persona:mine', 'life']);
        assert.deepEqual(otherSources.portablePlayable, ['ada', 'ben']);
        assert.equal(otherSources.legacyPlayable, false);
        assert.equal(otherSources.manifestPlayable, false);
        await page.evaluate(async id => { await saveWorldsState({ worldId: id }); }, result.worldId);
        await page.reload();
        await page.waitForFunction(id => state.worlds?.some(world => world.id === id)
            && state.worldInstances?.[id]?.sessions?.some(session => session.id === 's1'), result.worldId);
        const reloaded = await page.evaluate(id => {
            const world = state.worlds.find(item => item.id === id);
            const session = state.worldInstances[world.id]?.sessions?.find(item => item.id === 's1');
            if (!session) return { debug: { worldId: world.id, activeWorldId: state.activeWorldId,
                worldIds: state.worlds.map(item => item.id),
                instanceKeys: Object.keys(state.worldInstances || {}),
                sessionIds: state.worldInstances[world.id]?.sessions?.map(item => item.id) } };
            const tickSession = safeJsonClone(session);
            const beforePlayerState = JSON.stringify(tickSession.entityStates.ada);
            runLivingWorldTick(world, tickSession);
            return { playerEntityId: session?.playerEntityId, inventory: session?.inventory,
                relationship: session?.entityStates?.cy?.relationshipToPlayer,
                autonomousPlayerStateUnchanged: JSON.stringify(tickSession.entityStates.ada) === beforePlayerState,
                runtimeNpcIds: sessionNpcs(worldForSession(world, session), session).map(person => person.id) };
        }, result.worldId);
        assert(!reloaded.debug, JSON.stringify(reloaded.debug));
        assert.equal(reloaded.playerEntityId, 'ada');
        assert.deepEqual(reloaded.inventory, ['Key']);
        assert.equal(reloaded.relationship, 'sibling');
        assert(reloaded.autonomousPlayerStateUnchanged);
        assert.deepEqual(reloaded.runtimeNpcIds, ['ben', 'cy']);
        const requestAudit = await page.evaluate(async id => {
            const world = state.worlds.find(item => item.id === id);
            state.activeWorldId = world.id;
            state.worldInstances[world.id].activeSessionId = 's1';
            const originalStream = HordeWorldModelClient.stream;
            const originalProvider = state.globalSettings.apiProvider;
            const originalModel = world.model;
            let captured = null;
            state.worldInstances[world.id].sessions.find(item => item.id === 's1').storyPrefs = {
                tone: 'Grim & serious', focus: 'Relationships & drama', pacing: 'Steady', notes: 'Honor the map'
            };
            state.globalSettings.apiProvider = 'openrouter';
            world.model = 'audit-model';
            HordeWorldModelClient.stream = async request => {
                captured = request.body;
                throw Error('Captured model request for audit');
            };
            try { await executeWorldTurn('init'); } catch {}
            HordeWorldModelClient.stream = originalStream;
            state.globalSettings.apiProvider = originalProvider;
            world.model = originalModel;
            const prompt = captured?.messages?.map(message => message.content || '').join('\n') || '';
            return { captured: !!captured, player: prompt.includes('PLAYER-CONTROLLED WORLD PERSON: ada'),
                persona: prompt.includes('Name: Ada'), relationship: prompt.includes('Cy: sibling'),
                npcPerspective: prompt.includes('[NPC PERSPECTIVE: Ada]'),
                preferences: ['Tone: Grim & serious', 'Story focus: Relationships & drama',
                    'Pacing: Steady', 'Player notes: Honor the map'].every(value => prompt.includes(value)) };
        }, result.worldId);
        assert(requestAudit.captured, 'the opening turn must reach an actual model request');
        assert(requestAudit.player && requestAudit.persona && requestAudit.relationship && requestAudit.preferences);
        assert.equal(requestAudit.npcPerspective, false);
        const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg==';
        await page.evaluate(({ data, id }) => {
            const world = state.worlds.find(item => item.id === id);
            world.locations[0].visuals = { backgroundAssetId: 'test_image' };
            world.mediaAssets = [{ id: 'test_image', data: `data:image/png;base64,${data}`, kind: 'location_background' }];
            state.editingWorld = world;
            openWorldRecordInspector('location', 'loc_home', 'visuals');
        }, { data: png, id: result.worldId });
        const [download] = await Promise.all([
            page.waitForEvent('download'),
            page.locator('.loc-background-download').click()
        ]);
        assert.equal(download.suggestedFilename(), 'Home_background.png');
        assert.deepEqual(fs.readFileSync(await download.path()), Buffer.from(png, 'base64'));
        await page.locator('.loc-background-clear').click();
        assert.equal(await page.locator('.loc-background-download').count(), 0);
        await page.locator('.loc-background-input').setInputFiles({ name: 'original.png', mimeType: 'image/png',
            buffer: Buffer.from(png, 'base64') });
        await page.waitForFunction(() => !!state.editingWorld.locations[0].visuals?.backgroundAssetId);
        const uploaded = await page.evaluate(() => worldMediaSource(state.editingWorld,
            state.editingWorld.locations[0].visuals.backgroundAssetId));
        assert.equal(uploaded, `data:image/png;base64,${png}`);
        await page.evaluate(() => {
            closeWorldRecordInspector();
            openSessionZero(null);
            document.querySelectorAll('.toast, .toast-notification').forEach(node => node.remove());
        });
        await page.screenshot({ path: path.join(__dirname, 'session-zero-desktop.png') });
        await page.setViewportSize({ width: 390, height: 844 });
        const mobile = await page.evaluate(() => {
            return { width: document.querySelector('.session-zero-modal').getBoundingClientRect().width,
                viewport: innerWidth, visible: !document.querySelector('#world-session-zero-overlay').classList.contains('hidden') };
        });
        assert(mobile.visible && mobile.width <= mobile.viewport + 1);
        await page.screenshot({ path: path.join(__dirname, 'session-zero-mobile.png') });
        assert.deepEqual(errors, []);
        console.log('PASS Session Zero: three identity sources, legacy migration, inventory, ties, NPC exclusion, no enrichment, image download, mobile layout');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
