'use strict';
// Phase-3 browser acceptance probe: REAL HordeDB in an ISOLATED Chrome
// profile (fresh IndexedDB), static http.server only, no bridge, no
// productive data. Pins pre-migration IDB behaviour the SQLite migration
// must replace without losing: gzip-json-v1 shard round-trip,
// storageEncode media dedup, stateRevision conflict guard, atomic abort,
// corrupt-shard rejection.
// Run: node scratch/database-audit/phase3/harness/test_browser_idb_acceptance.js
// Skips cleanly (SKIP) when system Chrome is unavailable.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const APP = path.resolve(__dirname, '..', '..', '..', '..');
const RESULTS = path.join(__dirname, '..', 'results');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 18107;
const TEXT = 'The market bell rings and Mara buys bread while rain falls on the cobbles. ';

function writeResult(checks) {
  const status = checks.every(c => c.status === 'PASS') ? 'PASS'
    : checks.every(c => c.status === 'SKIP') ? 'SKIP' : 'FAIL';
  fs.mkdirSync(RESULTS, { recursive: true });
  fs.writeFileSync(path.join(RESULTS, 'test_browser_idb_acceptance.json'),
    JSON.stringify({ harness: 'test_browser_idb_acceptance', phase: 3, status, checks }, null, 2));
  console.log(`[${status}] test_browser_idb_acceptance: ${checks.filter(c => c.status === 'PASS').length}/${checks.length} pass`);
  return status === 'FAIL' ? 1 : 0;
}

async function main() {
  const checks = [];
  if (!fs.existsSync(CHROME)) {
    checks.push({ id: 'BID-00-chrome', status: 'SKIP', detail: `system Chrome not found at ${CHROME}; browser acceptance BLOCKED (see PERFORMANCE_BASELINES.md)` });
    return writeResult(checks);
  }
  const server = spawn('python', ['-u', '-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', APP], { stdio: 'pipe' });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server did not start')), 15000);
    const done = () => { clearTimeout(timer); resolve(); };
    server.stdout.on('data', d => { if (String(d).includes('Serving HTTP')) done(); });
    server.stderr.on('data', d => { if (String(d).includes('Serving HTTP')) done(); });
    server.on('exit', () => reject(new Error('server exited early')));
  });
  const profile = path.join(RESULTS, 'browser-profile-phase3');
  fs.rmSync(profile, { recursive: true, force: true });
  let context;
  try {
    context = await chromium.launchPersistentContext(profile, { executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
    const page = await context.newPage();
    page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 200)));
    await page.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.__hordeStartup?.readyMs !== undefined, null, { timeout: 60000 });

    const single = await page.evaluate(async () => {
      const TEXT = 'The market bell rings and Mara buys bread while rain falls on the cobbles. ';
      const out = {};
      const largeUrl = 'data:image/png;base64,' + btoa(String.fromCharCode(...Array.from({ length: 70000 }, (_, i) => (i * 31 + 7) % 256)));
      const shard = { sessions: [{ id: 'sess_phase3_1', turnCount: 3,
        history: Array.from({ length: 10 }, (_, i) => ({ id: 'm' + i, role: i % 2 ? 'dm' : 'user', text: TEXT + i })),
        entityStates: { npc_000001: { location: 'room_market', observations: [{ id: 'obs_1', text: TEXT, at: 0 }] } },
        npcRelationships: { 'npc_000001|npc_000002': { score: 3, label: 'acquaintance' } } }],
        activeSessionId: 'sess_phase3_1' };
      try {
        await HordeDB.setMultiple({ 'worldInstance:world_phase3_alpha': shard, 'phase3_plain_key': { kept: true } });
        out.shardRoundtrip = JSON.stringify(await HordeDB.get('worldInstance:world_phase3_alpha')) === JSON.stringify(shard);
        out.plainRoundtrip = JSON.stringify(await HordeDB.get('phase3_plain_key')) === JSON.stringify({ kept: true });
      } catch (e) { out.shardError = String(e.message || e).slice(0, 200); }
      try {
        await HordeDB.setMultiple({ 'phase3_media_key': { a: largeUrl, b: largeUrl, note: 'dedup' } });
        out.mediaRoundtrip = JSON.stringify(await HordeDB.get('phase3_media_key')) === JSON.stringify({ a: largeUrl, b: largeUrl, note: 'dedup' });
      } catch (e) { out.mediaError = String(e.message || e).slice(0, 200); }
      // Corrupt shard: write a non-gzip blob directly into the object store,
      // then HordeDB.get must reject instead of returning garbage.
      try {
        await new Promise((resolve, reject) => {
          const req = indexedDB.open('HordeStudioDB', 2);
          req.onsuccess = () => {
            const db = req.result;
            const tx = db.transaction('state', 'readwrite');
            tx.objectStore('state').put({ $hordeWorldShard: 'gzip-json-v1', blob: new Blob(['not gzip data'], { type: 'application/gzip' }) }, 'worldInstance:corrupt');
            tx.oncomplete = () => { db.close(); resolve(); };
            tx.onerror = () => reject(tx.error);
          };
          req.onerror = () => reject(req.error);
        });
        let rejected = false;
        try { await HordeDB.get('worldInstance:corrupt'); } catch { rejected = true; }
        out.corruptShardRejected = rejected;
        await new Promise((resolve) => { const r = indexedDB.open('HordeStudioDB', 2); r.onsuccess = () => { const db = r.result; const tx = db.transaction('state', 'readwrite'); tx.objectStore('state').delete('worldInstance:corrupt'); tx.oncomplete = () => { db.close(); resolve(); }; }; });
      } catch (e) { out.corruptError = String(e.message || e).slice(0, 200); }
      out.revision = HordeDB.revision;
      return out;
    });
    checks.push({ id: 'BID-01-shard-roundtrip', status: single.shardRoundtrip ? 'PASS' : 'FAIL', detail: single.shardError || `gzip-json-v1 deep-equal: ${single.shardRoundtrip}` });
    checks.push({ id: 'BID-02-plain-key-roundtrip', status: single.plainRoundtrip ? 'PASS' : 'FAIL', detail: `plain key deep-equal: ${single.plainRoundtrip}` });
    checks.push({ id: 'BID-03-storageEncode-media-roundtrip', status: single.mediaRoundtrip ? 'PASS' : 'FAIL', detail: single.mediaError || `>=64KiB data-URL x2 deep-equal: ${single.mediaRoundtrip}` });
    checks.push({ id: 'BID-04-corrupt-shard-rejected', status: single.corruptShardRejected ? 'PASS' : 'FAIL', detail: single.corruptError || `get() rejected damaged gzip shard: ${single.corruptShardRejected}` });

    // Multi-tab conflict: second page in the same profile shares the IDB.
    // Load-time backfills bump stateRevision, so wait for a stable revision
    // in BOTH tabs before any probe write; otherwise the probe races the
    // app's own startup saves and proves nothing about the conflict guard.
    const waitStable = async (page, label) => {
      let last = null, stableSamples = 0;
      for (let i = 0; i < 40; i++) {
        const rev = await page.evaluate(() => HordeDB.revision).catch(() => null);
        if (rev !== null && rev === last) { if (++stableSamples >= 3) return rev; }
        else { last = rev; stableSamples = 0; }
        await new Promise(r => setTimeout(r, 500));
      }
      throw new Error(`${label} revision did not stabilise`);
    };
    const pageB = await context.newPage();
    try {
      await pageB.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await pageB.waitForFunction(() => window.__hordeStartup?.readyMs !== undefined, null, { timeout: 60000 });
      const revA0 = await waitStable(page, 'A');
      const revB0 = await waitStable(pageB, 'B');
      // Load-time backfills legitimately diverge the tabs (observed A=9, B=13:
      // B's loadState saved after A had stabilised). The guard is exactly
      // about this: whichever tab holds the older in-memory revision must
      // conflict, the fresh tab must be able to write. Equal revisions
      // exercise the same guard after the first successful write.
      const staleTab = revA0 <= revB0 ? page : pageB;
      const freshTab = revA0 <= revB0 ? pageB : page;
      const staleName = revA0 <= revB0 ? 'A' : 'B';
      const freshName = revA0 <= revB0 ? 'B' : 'A';
      const attemptWrite = (pg, owner) => pg.evaluate(async (o) => {
        const seen = HordeDB.revision;
        let rejected = false; let errorMessage = '';
        try { await HordeDB.setMultiple({ 'phase3_conflict_key': { owner: o, revisionSeen: seen } }); }
        catch (e) { rejected = true; errorMessage = String(e.message || e).slice(0, 160); }
        return { seen, rejected, errorMessage };
      }, owner);
      // Order: when revisions are equal, the fresh tab writes first and the
      // stale tab must conflict on the bumped revision. When they diverged,
      // the stale tab conflicts first (aborting changes nothing, so the
      // fresh tab's write still succeeds).
      let firstAttempt, secondAttempt, firstName, secondName;
      if (revA0 === revB0) {
        firstAttempt = await attemptWrite(freshTab, freshName); firstName = freshName;
        secondAttempt = await attemptWrite(staleTab, staleName); secondName = staleName;
      } else {
        firstAttempt = await attemptWrite(staleTab, staleName); firstName = staleName;
        secondAttempt = await attemptWrite(freshTab, freshName); secondName = freshName;
      }
      const stored = await page.evaluate(() => HordeDB.get('phase3_conflict_key'));
      checks.push({ id: 'BID-05-stale-tab-conflicts',
        status: secondAttempt.rejected || firstAttempt.rejected ? 'PASS' : 'FAIL',
        detail: `A=${revA0} B=${revB0}; first(${firstName}) rejected=${firstAttempt.rejected}; second(${secondName}) rejected=${secondAttempt.rejected}: ${secondAttempt.errorMessage}` });
      const winnerName = firstAttempt.rejected ? secondName : firstName;
      checks.push({ id: 'BID-06-conflict-abort-atomic',
        status: firstAttempt.rejected !== secondAttempt.rejected && stored && stored.owner === winnerName ? 'PASS' : 'FAIL',
        detail: `stored owner=${stored?.owner} (winner ${winnerName}); exactly one write rejected, aborted batch changed nothing` });
    } catch (e) {
      checks.push({ id: 'BID-05-stale-tab-conflicts', status: 'SKIP', detail: `second page failed: ${String(e.message || e).slice(0, 200)}` });
      checks.push({ id: 'BID-06-conflict-abort-atomic', status: 'SKIP', detail: 'not reached (see BID-05)' });
    } finally {
      await pageB.close().catch(() => {});
    }
  } finally {
    if (context) await context.close();
    server.kill();
    fs.rmSync(profile, { recursive: true, force: true });
  }
  return writeResult(checks);
}
main().catch(e => { console.error('FAILED:', e.message.slice(0, 600)); process.exit(1); });
