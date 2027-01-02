'use strict';
// Deterministic no-model diagnosis v2: stub Ollama via correct URL patterns,
// log state changes only, 30s cap with timeout diagnosis.
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();
const DEADLINE_MS = 30000;
(async () => {
  const browser = await chromium.launch({ ...launchOptions, timeout: 60000 });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log('PAGEERROR:', e.message));
  page.on('response', r => { if (r.status() >= 400) console.log('HTTP', r.status(), r.url()); });
  for (const pattern of ['http://localhost:11434/**', 'http://127.0.0.1:11434/**']) {
    await page.route(pattern, async route => {
      const req = route.request();
      let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch {}
      console.log('STUB-REQ', req.method(), req.url(), 'model=', body.model, 'stream=', body.stream);
      if (req.method() === 'POST' && req.url().includes('/v1/chat/completions') && body.stream) {
        const chunk = (content, finish) => `data: ${JSON.stringify({ id: 'stub', object: 'chat.completion.chunk', choices: [{ index: 0, delta: { content }, finish_reason: finish }] })}\n\n`;
        await route.fulfill({ status: 200, contentType: 'text/event-stream', body: chunk('Hello from stub. ', null) + chunk('The vial is ready.', 'stop') + 'data: [DONE]\n\n' });
      } else {
        await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: { message: 'stub: unavailable' } }) });
      }
    });
  }
  await page.goto('http://127.0.0.1:43127/', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => window.__hordeStartup?.readyMs, { timeout: 30000 });
  await page.waitForTimeout(2000);
  await page.evaluate(() => {
    state.globalSettings.apiProvider = 'local';
    state.globalSettings.localBaseUrl = 'http://localhost:11434/v1';
    const c = state.characters.find(x => x.id === 'char_aris_adv');
    c.model = 'gemma4:31b-it-q4_K_M'; c.maxTokens = 512; c.reasoning = false;
    [...document.querySelectorAll('.char-card')].find(el => el.textContent.includes('Aris, Master Alchemist'))
      .querySelector('.char-card-play').click();
    window.__cap = getCurrentSession();
  });
  await page.waitForTimeout(1000);
  console.log('READY', await page.evaluate(() => JSON.stringify({ view: state.view, capId: window.__cap?.id, capLen: window.__cap?.messages?.length })));
  await page.fill('#user-input', 'Hello? What is brewing?');
  const t0 = Date.now();
  await page.evaluate(() => document.getElementById('send-btn').click());
  let lastKey = '';
  while (Date.now() - t0 < DEADLINE_MS) {
    await page.waitForTimeout(400);
    const s = await page.evaluate(() => ({
      sendHtml: document.getElementById('send-btn')?.innerHTML,
      domLast: [...document.querySelectorAll('#messages-container .message')].at(-1)?.textContent?.replace(/\s+/g, ' ').slice(0, 100),
      capLen: window.__cap?.messages?.length,
      capRoles: window.__cap?.messages?.map(m => m.role).join(','),
      toasts: [...document.querySelectorAll('.toast')].map(el => el.className + '|' + el.textContent.slice(0, 140)) }));
    const key = JSON.stringify(s);
    if (key !== lastKey) { lastKey = key; console.log(`CHANGE +${Date.now() - t0}ms`, key); }
    if (s.sendHtml !== '⏹') break;
  }
  if (Date.now() - t0 >= DEADLINE_MS) {
    console.log('TIMEOUT-DIAGNOSIS: generation still running after', DEADLINE_MS, 'ms; last state:', lastKey);
    console.log('DOM:', await page.evaluate(() => document.getElementById('messages-container')?.textContent?.replace(/\s+/g, ' ').slice(0, 300)));
    console.log('IN-MEMORY:', await page.evaluate(() => JSON.stringify(window.__cap?.messages)));
    await browser.close();
    process.exitCode = 2;
    return;
  }
  await page.waitForTimeout(500);
  console.log('FINAL-IN-MEMORY', await page.evaluate(() => JSON.stringify(window.__cap?.messages)));
  console.log('FINAL-IDB', await page.evaluate(async () => JSON.stringify(await HordeDB.get('chats'))));
  await browser.close();
})().catch(e => { console.error('FATAL', e); process.exitCode = 1; });
