'use strict';
// Phase-2 browser measurement in an ISOLATED profile (fresh IndexedDB).
// Static http.server only; no bridge, no productive data. Injects synthetic
// worlds/instances into the loaded global `state` and times the real
// saveState() and worldRecordsForPersistence(). Profile is deleted after.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const TEXT = 'The market bell rings and Mara buys bread while rain falls on the cobbles. ';

async function main() {
  const port = 18099;
  const server = spawn('python', ['-u', '-m', 'http.server', String(port), '--bind', '127.0.0.1', '--directory', ROOT],
    { stdio: 'pipe' });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server did not start')), 15000);
    const done = () => { clearTimeout(timer); resolve(); };
    server.stdout.on('data', d => { if (String(d).includes('Serving HTTP')) done(); });
    server.stderr.on('data', d => { if (String(d).includes('Serving HTTP')) done(); });
    server.on('exit', () => reject(new Error('server exited early')));
  });
  const profile = path.join(__dirname, 'results', 'browser-profile');
  fs.rmSync(profile, { recursive: true, force: true });
  let context;
  try {
    context = await chromium.launchPersistentContext(profile, { executablePath: CHROME, headless: true,
      args: ['--no-sandbox'] });
    const page = await context.newPage();
    page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 300)));
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.__hordeStartup?.readyMs !== undefined, null, { timeout: 60000 });
    const results = await page.evaluate(async () => {
      const TEXT = 'The market bell rings and Mara buys bread while rain falls on the cobbles. ';
      const timed = async (fn) => { const t0 = performance.now(); await fn(); return performance.now() - t0; };
      const timedMedian = async (fn, reps) => {
        const ts = []; for (let i = 0; i < reps; i++) ts.push(await timed(fn));
        ts.sort((a, b) => a - b); return ts[Math.floor(ts.length / 2)]; };
      const out = { startup: window.__hordeStartup };
      // Baseline: empty seeded state, one saveState with no synthetic worlds.
      out.baseline_saveState_ms = await timedMedian(() => saveState(), 3);
      out.baseline_saveState_repeat_ms = await timedMedian(() => saveState(), 3);
      const makeWorld = (id, npcCount, obsPerNpc, historyCount) => {
        const entityStates = {};
        for (let i = 0; i < npcCount; i++) {
          entityStates['npc_' + i] = {
            location: 'room_' + (i % 10), active: true,
            observations: Array.from({ length: obsPerNpc }, (_, j) => ({
              id: 'obs_' + i + '_' + j, text: TEXT + `(${i}:${j})`, at: j })),
          };
        }
        const sessions = [{
          id: 'sess_' + id, activeSessionId: 'sess_' + id, turnCount: 1,
          history: Array.from({ length: historyCount }, (_, i) => ({
            id: 'm' + i, role: i % 2 ? 'dm' : 'user', text: TEXT + i })),
          entityStates, npcRelationships: {}, locationStates: {},
          livingWorldActivity: {}, scheduledEvents: [], factions: [],
          economy: { markets: {} }, playerLocation: 'room_0',
        }];
        return { world: { id, name: 'Synthetic ' + id, schemaVersion: 1,
                          locations: [{ id: 'room_0', name: 'Room', exits: [] }],
                          entities: [], mediaAssets: [] },
                 instance: { sessions, activeSessionId: 'sess_' + id } };
      };
      for (const [label, npc, obs, hist] of [
        ['100_npcs_10_obs_500_hist', 100, 10, 500],
        ['1000_npcs_10_obs_500_hist', 1000, 10, 500],
        ['1000_npcs_100_obs_5000_hist', 1000, 100, 5000],
      ]) {
        const { world, instance } = makeWorld('phase2_' + label, npc, obs, hist);
        state.worlds.push(world);
        state.worldInstances[world.id] = instance;
        state.activeWorldId = world.id;
        const before = JSON.stringify(instance).length;
        out[label] = {
          instance_json_bytes: before,
          worldRecordsForPersistence_ms: await timed(() => worldRecordsForPersistence(false, { allInstances: true })),
          saveState_allInstances_ms: await timedMedian(() => saveState({ allWorldInstances: true }), 3),
          saveState_repeat_no_change_ms: await timedMedian(() => saveState(), 3),
        };
        // Read back the shard to prove the save actually landed.
        const stored = await HordeDB.get('worldInstance:' + world.id);
        out[label].read_back_sessions = stored?.sessions?.length ?? null;
        out[label].read_back_history = stored?.sessions?.[0]?.history?.length ?? null;
        // Remove synthetic data again before the next size.
        state.worlds = state.worlds.filter(w => w.id !== world.id);
        delete state.worldInstances[world.id];
        await HordeDB.delete('worldInstance:' + world.id).catch(() => {});
      }
      return out;
    });
    console.log(JSON.stringify(results, null, 2));
    fs.writeFileSync(path.join(__dirname, 'results', 'browser_save.json'), JSON.stringify(results, null, 2));
  } finally {
    if (context) await context.close();
    server.kill();
    fs.rmSync(profile, { recursive: true, force: true });
  }
}
main().catch(e => { console.error('FAILED:', e.message.slice(0, 600)); process.exit(1); });
