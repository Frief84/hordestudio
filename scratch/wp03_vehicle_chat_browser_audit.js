/** Real-browser vehicle chat path with a local, isolated World fixture. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '..');
const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures',
    'worlds2-rpg-live.horde_world'), 'utf8'));

(async () => {
    const browser = await chromium.launch(launchOptions);
    try {
        const context = await browser.newContext();
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.hostname !== 'vehicle-chat.test') return route.abort();
            const json = body => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
            if (url.pathname === '/living-worlds/list') return json({ timelines: [] });
            if (url.pathname === '/living-worlds/catalog') return json({ worlds: [], timelines: [] });
            if (url.pathname === '/living-worlds/save-definition') return json({ revision: 'vehicle-definition' });
            if (url.pathname === '/living-worlds/save') return json({ revision: 'vehicle-timeline' });
            const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
                return route.fulfill({ status: 404, body: '' });
            const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream';
            return route.fulfill({ contentType: mime, body: fs.readFileSync(file) });
        });
        const page = await context.newPage(), errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto('https://vehicle-chat.test/');
        await page.waitForFunction(() => typeof companionAgencyTimer !== 'undefined' && !!companionAgencyTimer);
        await page.evaluate(source => {
            clearInterval(companionAgencyTimer); clearInterval(companionAlwaysOnTimer);
            const world = structuredClone(source); world.id = 'vehicle_chat_fixture';
            const square = world.locations.find(place => place.id === 'square');
            square.exits.push({ targetLocationId: 'market', mode: 'bus', travelTime: 12, routeName: 'Line 1' });
            world.locations.push({ id: 'market', name: 'Market', description: 'A market stop.',
                exits: [{ targetLocationId: 'harbor', mode: 'bus', travelTime: 8, routeName: 'Line 1' }] });
            world.locations.push({ id: 'harbor', name: 'Harbor', description: 'A harbor stop.', exits: [] });
            state.worlds = [world]; state.worldInstances = { [world.id]: { sessions: [], activeSessionId: null } };
            state.activeWorldId = world.id;
            const session = prepareCurrentWorldSession();
            session.setupComplete = true; session.playerLocation = 'square';
            session.history.push({ id: 'opening', role: 'dm', text: 'At the village square.', location: 'square' });
            document.getElementById('modal-overlay')?.classList.add('hidden');
            enterWorld(world.id);
        }, fixture);
        const send = async input => {
            await page.locator('#world-user-input').fill(input);
            await page.locator('#world-send-btn').click();
        };
        await send('board the bus to Market');
        await page.waitForFunction(() => getCurrentWorldSession()?.vehicleTrip?.toId === 'market' && !worldMutationInProgress);
        assert.match(await page.evaluate(() => getCurrentWorldSession().playerLocation), /^cabin_/);
        await page.evaluate(() => { const session = getCurrentWorldSession(); session.worldClock.absoluteMinutes = session.vehicleTrip.arrival; renderWorldPlayState(); });
        const onward = await page.evaluate(() => {
            const world = state.worlds.find(item => item.id === state.activeWorldId), session = getCurrentWorldSession();
            return { status: HordeWorldTransport.status(world, session),
                choices: HordeWorldTransport.continuations(world, session).map(item => item.target.id),
                parsed: HordeWorldTransport.parse(world, session, 'stay aboard to Harbor') };
        });
        assert.equal(onward.parsed?.kind, 'continueRide', JSON.stringify(onward));
        await send('stay aboard to Harbor');
        await page.waitForFunction(() => getCurrentWorldSession()?.vehicleTrip?.toId === 'harbor' && !worldMutationInProgress);
        await send('get out');
        assert.equal(await page.evaluate(() => getCurrentWorldSession().playerLocation.startsWith('cabin_')), true);
        await page.evaluate(() => { const session = getCurrentWorldSession(); session.worldClock.absoluteMinutes = session.vehicleTrip.arrival; renderWorldPlayState(); });
        await send('get out');
        await page.waitForFunction(() => getCurrentWorldSession().playerLocation === 'harbor');
        const userActions = await page.evaluate(() => getCurrentWorldSession().history
            .filter(message => message.role === 'user')
            .map(message => ({ text: message.text, location: message.location })));
        assert.deepEqual(userActions, [
            { text: 'board the bus to Market', location: 'square' },
            { text: 'stay aboard to Harbor', location: 'cabin_0' },
            { text: 'get out', location: 'cabin_0' }
        ]);
        assert.deepEqual(errors, []);
        console.log('PASS: browser chat boards, continues and disembarks only at the stop');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
