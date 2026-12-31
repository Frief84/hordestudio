'use strict';
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();
const { firefox } = require(process.env.HORDE_PLAYWRIGHT_MODULE || 'playwright');

(async () => {
    const id = `phase34_probe_${Date.now()}`;
    const timelineId = `${id}_timeline`;
    const chrome = await chromium.launch({ ...launchOptions, timeout: 60000 });
    const ff = await firefox.launch({ headless: true, timeout: 60000 });
    try {
        const cp = await (await chrome.newContext()).newPage();
        const fp = await (await ff.newContext()).newPage();
        const ledger = (page, wid) => page.evaluate(async wid => {
            const l = await HordeDB.get('worldBridgeLedger');
            return { def: l?.definitions?.[wid]?.revision?.slice(0, 12), tl: l?.timelines?.[`${wid}\0${wid}_timeline`]?.revision?.slice(0, 12),
                localTurn: state.worldInstances[wid]?.sessions?.[0]?.turnCount };
        }, wid);
        const bridgeRev = async page => page.evaluate(async wid => {
            const list = await (await fetch('/living-worlds/list')).json();
            const e = list.timelines.find(t => t.worldId === wid);
            return e ? { revision: String(e.revision).slice(0, 12), updatedAt: e.updatedAt } : null;
        }, id);
        const setTurn = (page, turn) => page.evaluate(async ({ wid, turn }) => {
            state.worldInstances[wid].sessions[0].turnCount = turn;
            try { await saveWorldsState({ worldId: wid }); return 'saved'; }
            catch (e) { return 'ERR ' + e.message; }
        }, { wid: id, turn });

        await cp.goto('http://127.0.0.1:43127/', { waitUntil: 'domcontentloaded', timeout: 60000 });
        await cp.waitForFunction(() => window.__hordeStartup?.loadStateMs != null, null, { timeout: 60000 });
        await cp.evaluate(async ({ id, timelineId }) => {
            state.worlds.push({ id, name: 'Probe', description: 'p', locations: [], entities: [], mediaAssets: [] });
            state.worldInstances[id] = { activeSessionId: timelineId, sessions: [{ id: timelineId, name: 't', history: [], turnCount: 1 }] };
            await saveState({ allWorldInstances: true });
            await writeLivingWorldFile(state.worlds.find(w => w.id === id), state.worldInstances[id].sessions[0], { required: true });
        }, { id, timelineId });
        console.log('created bridge:', await bridgeRev(cp), 'chrome ledger:', await ledger(cp, id));
        await fp.goto('http://localhost:43127/', { waitUntil: 'domcontentloaded', timeout: 60000 });
        await fp.waitForFunction(() => window.__hordeStartup?.loadStateMs != null, null, { timeout: 60000 });
        await fp.evaluate(() => reconcileLivingWorldBridge());
        console.log('ff after load ledger:', await ledger(fp, id));
        console.log('chrome turn2:', await setTurn(cp, 2), 'bridge:', await bridgeRev(cp));
        await fp.evaluate(() => reconcileLivingWorldBridge());
        console.log('ff after reconcile ledger:', await ledger(fp, id));
        console.log('ff turn3:', await setTurn(fp, 3), 'bridge:', await bridgeRev(fp), 'ff ledger:', await ledger(fp, id));
        console.log('chrome turn4:', await setTurn(cp, 4), 'bridge:', await bridgeRev(cp), 'chrome ledger:', await ledger(cp, id));
        console.log('chrome turn4 RETRY:', await setTurn(cp, 4), 'bridge:', await bridgeRev(cp), 'chrome ledger:', await ledger(cp, id));
        console.log('ff ledger BEFORE turn7:', await ledger(fp, id));
        console.log('ff turn7 (stale):', await setTurn(fp, 7), 'bridge:', await bridgeRev(fp), 'ff ledger:', await ledger(fp, id));
        await cp.evaluate(async id => {
            const w = state.worlds.find(x => x.id === id);
            if (w) { await deleteLivingWorldBridgeWorld(w); state.worlds = state.worlds.filter(x => x.id !== id); delete state.worldInstances[id]; }
            await saveState({ allWorldInstances: true, replaceWorldLibrary: true });
        }, id);
    } finally {
        await Promise.race([Promise.all([chrome.close().catch(() => {}), ff.close().catch(() => {})]),
            new Promise(r => setTimeout(r, 20000))]);
    }
})().catch(e => { console.error(e); process.exitCode = 1; });
