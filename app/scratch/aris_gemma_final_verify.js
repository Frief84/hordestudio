'use strict';
// Final live verification after the idle-deadline fix: Aris, exact model,
// real maxTokens (2048), two turns, then reload. Hard asserts abort the run
// immediately on the first failure. Change-only logging, no polling dumps.
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();
function assert(cond, name, extra = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`);
  if (!cond) throw new Error('ABORT: ' + name + ' ' + extra);
}
async function sendTurn(page, text, label, streamRequests) {
  const before = streamRequests.length;
  await page.fill('#user-input', text);
  const t0 = Date.now();
  await page.evaluate(() => document.getElementById('send-btn').click());
  let lastBucket = -1;
  while (Date.now() - t0 < 600000) {
    await page.waitForTimeout(3000);
    const s = await page.evaluate(() => ({
      sendHtml: document.getElementById('send-btn')?.innerHTML,
      lastLen: [...document.querySelectorAll('#messages-container .message')].at(-1)?.textContent?.length || 0,
      msgs: getCurrentSession().messages.map(m => ({ role: m.role, len: (m.content || '').length })) }));
    const bucket = Math.floor(s.lastLen / 100);
    if (bucket !== lastBucket) { lastBucket = bucket; console.log(`${label} +${Math.round((Date.now() - t0) / 1000)}s lastLen=${s.lastLen} msgs=${JSON.stringify(s.msgs)}`); }
    if (s.sendHtml !== '⏹') {
      const req = streamRequests.at(-1);
      assert(req && streamRequests.length > before, `${label} stream request sent`);
      assert(req.model === 'gemma4:31b-it-q4_K_M', `${label} exact model`, `model=${req.model}`);
      assert(req.reasoning_effort === 'none', `${label} reasoning_effort=none`, `re=${req.reasoning_effort}`);
      assert(req.stream === true, `${label} streaming requested`);
      assert(req.max_tokens === 2048, `${label} real max_tokens 2048`, `max_tokens=${req.max_tokens}`);
      return s.msgs;
    }
  }
  throw new Error(`ABORT: ${label} did not finish within 600s`);
}
(async () => {
  const browser = await chromium.launch({ ...launchOptions, timeout: 120000 });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log('PAGEERROR:', e.message));
  const streamRequests = [];
  page.on('request', r => {
    if (r.url().includes(':11434/v1/chat/completions')) {
      try { const p = JSON.parse(r.postData() || '{}'); if (p.stream) streamRequests.push(p); } catch {}
    }
  });
  await page.goto('http://127.0.0.1:43127/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.__hordeStartup?.readyMs, { timeout: 60000 });
  await page.waitForTimeout(3000);
  await page.evaluate(() => {
    state.globalSettings.apiProvider = 'local';
    state.globalSettings.localBaseUrl = 'http://localhost:11434/v1';
    const c = state.characters.find(x => x.id === 'char_aris_adv');
    c.model = 'gemma4:31b-it-q4_K_M'; c.reasoning = false; // maxTokens stays 2048
    c.chatCapabilities = { imageUpload: false, pdfUpload: false, audioUpload: false, videoUpload: false, webSearch: false, imageGeneration: false };
  });
  const played = await page.evaluate(() => {
    const card = [...document.querySelectorAll('.char-card')].find(el => el.textContent.includes('Aris, Master Alchemist'));
    if (!card) return false;
    card.querySelector('.char-card-play').click(); return true;
  });
  assert(played, 'Play Aris from library');
  await page.waitForTimeout(1000);
  assert(await page.evaluate(() => state.activeCharId === 'char_aris_adv' && !document.getElementById('chat-view').classList.contains('hidden') && !!document.querySelector('#user-input:not(.hidden)')), 'chat view + input visible after Play');

  const m1 = await sendTurn(page, 'Hello? What is brewing in your lab?', 'TURN1', streamRequests);
  assert(m1.length === 3 && m1.at(-1).role === 'assistant' && m1.at(-1).len > 30, 'TURN1 reply persisted in session', JSON.stringify(m1));
  const reply1 = await page.evaluate(() => getCurrentSession().messages.at(-1).content);
  console.log('TURN1 REPLY:', reply1.slice(0, 300).replace(/\n/g, ' '));

  const m2 = await sendTurn(page, 'What ingredient did you just mention, and what happens if I drop that vial?', 'TURN2', streamRequests);
  assert(m2.length === 5 && m2.at(-1).role === 'assistant' && m2.at(-1).len > 30, 'TURN2 reply persisted in session', JSON.stringify(m2));
  const reply2 = await page.evaluate(() => getCurrentSession().messages.at(-1).content);
  console.log('TURN2 REPLY:', reply2.slice(0, 300).replace(/\n/g, ' '));
  assert(/vial|moonstone|vitriol|solution|potion|lab|ingredient|drop|brew/i.test(reply2), 'TURN2 references prior context');

  await page.evaluate(() => saveState());
  await page.waitForTimeout(1000);
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.__hordeStartup?.readyMs, { timeout: 60000 });
  await page.waitForTimeout(2000);
  const afterReload = await page.evaluate(() => {
    const arr = state.chats['char_aris_adv'] || [];
    const sess = arr.find(s => s.id === state.activeSessionId['char_aris_adv']) || arr[0];
    return sess ? sess.messages.map(m => ({ role: m.role, len: (m.content || '').length })) : [];
  });
  assert(afterReload.length === 5 && afterReload.filter(m => m.role === 'assistant').length === 3, 'reload preserves all 5 messages', JSON.stringify(afterReload));
  // Play again after reload: input must be visible (character switch path)
  await page.evaluate(() => switchView('library'));
  await page.waitForTimeout(800);
  const replayed = await page.evaluate(() => {
    const card = [...document.querySelectorAll('.char-card')].find(el => el.textContent.includes('Aris, Master Alchemist'));
    if (!card) return false;
    card.querySelector('.char-card-play').click(); return true;
  });
  assert(replayed, 're-Play Aris after reload');
  await page.waitForTimeout(1000);
  assert(await page.evaluate(() => !document.getElementById('chat-view').classList.contains('hidden') && getComputedStyle(document.getElementById('user-input')).visibility !== 'hidden' && document.getElementById('user-input').offsetParent !== null), 'input visible after re-Play');
  console.log('ALL FINAL CHECKS PASS');
  await browser.close();
})().catch(e => { console.error(e.message || e); process.exitCode = 1; });
