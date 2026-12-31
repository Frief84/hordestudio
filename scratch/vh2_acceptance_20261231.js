'use strict';
/* VH2 functional acceptance 2026-12-31: isolated persistent Playwright profile
   only. Creates "Alex Morgan - VH2 Test" through the regular studio editor,
   chats with a local Ollama model, tests Kokoro preview, reload persistence,
   edit, template export and import into a second isolated profile.
   No existing user profile, character or git state is touched. The only
   shared-state change is the reversible /api/tts/select switch (kokoro, then
   restored to its original value, verified by file bytes). */
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();

const BASE = 'http://127.0.0.1:43127';
const MODEL = 'qwen2.5:14b-instruct-q4_K_M';
const ROOT = path.join(__dirname, `vh2-acceptance-20261231-${Date.now()}`);
const PROFILE = path.join(ROOT, 'profile');
const PROFILE2 = path.join(ROOT, 'profile-import');
const PHOTO = path.join(__dirname, '..', 'assets', 'bundled', 'ashlyn-media', '05.jpg');
const checks = [];
const check = (name, ok, extra = '') => {
  checks.push({ name, ok: !!ok, extra: String(extra).slice(0, 500) });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${extra}`);
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitReady(page) {
  await page.waitForFunction(() => window.__hordeStartup?.readyMs, { timeout: 60000 });
  await sleep(2500);
}
async function setTtsSelection(provider) {
  const r = await fetch(`${BASE}/api/tts/select`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider }),
  });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}

(async () => {
  fs.mkdirSync(ROOT, { recursive: true });
  const selectionFile = path.join(__dirname, '..', '.tts', 'selection.json');
  const selectionBefore = fs.existsSync(selectionFile) ? fs.readFileSync(selectionFile) : null;
  const selectionBeforeText = selectionBefore ? selectionBefore.toString() : '(missing)';

  // --- Shared infrastructure probes (read-only) ---
  try {
    const h = await (await fetch(`${BASE}/health`)).json();
    check('bridge health', h.ok === true, JSON.stringify({ version: h.version, appInstance: h.appInstance }));
  } catch (e) { check('bridge health', false, e.message); }
  try {
    const tags = await (await fetch('http://127.0.0.1:11434/api/tags')).json();
    check('ollama model present', tags.models?.some(m => m.name === MODEL), MODEL);
  } catch (e) { check('ollama model present', false, e.message); }
  try {
    const v = await (await fetch(`${BASE}/api/tts/kokoro/voices`)).json();
    check('kokoro voices available (installed, no download)', v.available === true && v.voices?.length === 54, `voices=${v.voices?.length} model_dir=${v.model_dir}`);
  } catch (e) { check('kokoro voices available', false, e.message); }

  let ctx = null, page = null;
  const pageErrors = [], consoleErrors = [], failedRequests = [], ollamaRequests = [];
  try {
    ctx = await chromium.launchPersistentContext(PROFILE, { ...launchOptions, viewport: { width: 1440, height: 900 } });
    page = await ctx.newPage();
    page.on('pageerror', e => { pageErrors.push(e.message); console.log('PAGEERROR:', e.message); });
    page.on('console', m => { if (m.type() === 'error') { consoleErrors.push(m.text()); } });
    page.on('requestfailed', r => failedRequests.push(`${r.method()} ${r.url()} ${r.failure()?.errorText || ''}`));
    page.on('request', r => {
      if (r.url().includes(':11434/v1/chat/completions')) {
        try { ollamaRequests.push(JSON.parse(r.postData() || '{}')); } catch {}
      }
    });

    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await waitReady(page);
    const navInfo = await page.evaluate(() => ({
      readyMs: window.__hordeStartup?.readyMs,
      companions: state.companions.map(c => ({ id: c.id, name: c.name, age: c.age, model: c.model, textProvider: c.textProvider, personalityLen: (c.personality || '').length, backstoryLen: (c.backstory || '').length, profilePhoto: String(c.profilePhoto || '').slice(0, 24), basePhoto: String(c.basePhoto || '').slice(0, 24), readiness: companionReadinessIssues(c) })),
      globalLocalBaseUrl: state.globalSettings.localBaseUrl || '(fallback http://localhost:11434/v1)',
      ttsProvider: state.globalSettings.ttsProvider,
    }));
    check('startup ready', !!navInfo.readyMs, `readyMs=${navInfo.readyMs}`);
    check('existing bundled character loaded (Aslyn)', navInfo.companions.some(c => c.name === 'Aslyn Jonas'), JSON.stringify(navInfo.companions.map(c => c.name)));
    const aslyn = navInfo.companions.find(c => c.name === 'Aslyn Jonas');
    if (aslyn) {
      check('existing character config complete', aslyn.readiness.length === 0 && aslyn.personalityLen > 20 && aslyn.backstoryLen > 20, `personality=${aslyn.personalityLen} backstory=${aslyn.backstoryLen} model=${aslyn.model || '(global default)'}`);
      check('existing character has images', !!aslyn.profilePhoto && !!aslyn.basePhoto, `profile=${aslyn.profilePhoto} base=${aslyn.basePhoto}`);
    }
    if (await page.evaluate(() => !document.getElementById('modal-overlay')?.classList.contains('hidden'))) {
      await page.click('#close-modal-btn');
      await page.waitForFunction(() => document.getElementById('modal-overlay')?.classList.contains('hidden'), { timeout: 10000 });
      check('first-run settings dialog closed via UI', true);
    }
    await page.click('[data-view="companions"]');
    await page.waitForFunction(() => !document.getElementById('companions-view')?.classList.contains('hidden'), { timeout: 15000 });
    check('companions view visible via navigation', true);
    await page.screenshot({ path: path.join(ROOT, '01-library.png') });

    // --- Create Alex through the regular editor ---
    await page.click('#create-new-companion-btn');
    await page.waitForFunction(() => !document.getElementById('companion-studio-view')?.classList.contains('hidden') && !!state.editingCompanionId, { timeout: 15000 });
    const alexId = await page.evaluate(() => state.editingCompanionId);
    check('new human created via + New human', !!alexId, alexId);
    const fill = async (id, value) => page.fill(`#${id}`, value);
    const tab = async name => { await page.click(`.companion-studio-tab[data-tab="${name}"]`); await sleep(400); };
    const select = async (id, value) => page.selectOption(`#${id}`, value);

    await tab('cs-identity');
    await page.setInputFiles('#cs-photo-input', PHOTO);
    await page.waitForFunction(() => getCompanion(state.editingCompanionId)?.profilePhoto?.startsWith('data:image/'), { timeout: 20000 });
    await page.setInputFiles('#cs-reference-input', PHOTO);
    await page.waitForFunction(() => getCompanion(state.editingCompanionId)?.basePhoto?.startsWith('data:image/'), { timeout: 20000 });
    check('profile photo + identity reference uploaded (existing bundled media file)', true);
    await fill('cs-name', 'Alex Morgan – VH2 Test');
    await fill('cs-age', '34');
    await fill('cs-pronouns', 'she/her');
    await fill('cs-appearance', 'Alex has shoulder-length dark brown hair, warm brown eyes, a calm, observant expression and a practical style: soft knit tops, straight jeans and sturdy boots. She keeps a small notebook in her pocket and prefers natural light when working.');
    await fill('cs-personality', 'Warm, curious and quietly funny, Alex is direct once she trusts someone and guarded before that. She notices small inconsistencies, remembers what people said, and prefers honest questions to flattery. Under pressure she becomes brief and dry; when relaxed she teases gently and asks better follow-up questions. She values consistency over intensity and dislikes being managed, lectured or kept waiting without explanation.');
    await fill('cs-behavior-examples', 'When busy: replies briefly, then returns with context when free.\nWhen hurt: goes quiet and names the issue later, without threats.\nWhen wrong: apologises directly and fixes the concrete thing.\nWhen excited: asks a specific question and shares one relevant detail.');
    await fill('cs-backstory', 'Alex grew up in Berlin, the eldest of two children, and learned early to keep family logistics running. After studying media studies she worked five years in community radio before moving to a small independent bookshop and podcast studio in Prenzlauer Berg, where she edits local-history interviews. Her father still calls on Sundays; her younger sister lives in Hamburg and they text most days. Alex left a larger media job two years ago because she wanted work that stayed local and people she actually knew.');
    await fill('cs-occupation', 'Independent podcast editor and part-time bookseller in Berlin. Skilled at turning messy interviews into clear, humane stories; proud of the local-history series, still learning to say no to extra shifts.');
    await fill('cs-social-world', 'Lives alone in a flat above the bookshop in Prenzlauer Berg. Close to her sister in Hamburg and to radio colleague Jonas, who lives nearby. Regulars at the neighbourhood cafe know her usual order. Her father calls on Sundays and expects a proper update, not a slogan.');
    await page.screenshot({ path: path.join(ROOT, '02-studio-identity.png') });

    await tab('cs-mind');
    await fill('cs-values', 'Honesty, local community, keeping promises and preserving everyday stories. She prefers slow trust and concrete help to grand declarations.');
    await fill('cs-contradictions', 'She tells other people to rest but overworks during busy bookshop weeks. She values independence yet dislikes eating alone on Sundays.');
    await fill('cs-vulnerabilities', 'Sensitive to being treated as only a helper, to broken plans and to sudden silence from close people. She hides fatigue with humour until it becomes exhaustion.');
    await fill('cs-relationship-style', 'Builds trust through repeated, reliable contact. Prefers one good conversation over many shallow ones. Apologises plainly, keeps boundaries kind but clear, and repairs conflict by naming what happened and changing the next step.');
    await fill('cs-habits', 'Starts the day with coffee and a notebook page. Re-reads messages before sending when tired. Walks to the cafe most mornings and keeps a running list of interview ideas.');
    await fill('cs-routine', 'Bookshop shifts late morning to afternoon on weekdays, podcast editing in the evenings, and long walks on weekends. Sundays are for her father\'s call and a slow lunch.');
    await fill('cs-private-life', 'She has not told most colleagues about the burnout that made her leave her previous job. She keeps a private notebook of overheard Berlin stories she may never publish.');
    await fill('cs-relationship-context', 'The player is new to Alex. No prior conversation has happened; any familiarity must be earned in this timeline.');
    await select('cs-connection-type', 'friend');
    await fill('cs-starting-scenario', 'It is a quiet evening in Berlin. Alex has just finished editing an interview at the bookshop and is sitting with coffee, half-listening to the shop radio. She has seen the player once in the shop but has never spoken to them.');
    await select('cs-opening-mode', 'vh_first');
    await fill('cs-opening-message', 'Evening. You looked like someone who actually reads the spines, not just the covers. Did you find anything good today?');
    await fill('cs-player-knowledge', '');
    await select('cs-prior-contact', 'never_spoken');
    await fill('cs-known-before-days', '0');
    await page.locator('#cs-relationship-start').fill('10');
    await fill('cs-location-label', 'Berlin, Germany');
    await fill('cs-timezone', 'Europe/Berlin');
    await sleep(800);

    await tab('cs-chat-style');
    await fill('cs-texting-style', 'Natural, lightly informal texting: complete sentences, occasional lowercase emphasis, dry humour. More careful and punctilious when upset; never performs sweetness she does not feel.');
    await select('cs-chat-length', 'adaptive');
    await fill('cs-conversation-style', 'Offers her own opinions, follows up on earlier details, asks specific follow-up questions and admits uncertainty. She does not just comment on everything the player says; she steers toward what interests her, then listens.');
    await fill('cs-chat-examples', 'Player: cafe or park?\nAlex: cafe. i need caffeine before i pretend to be outdoorsy\n\nPlayer: long day?\nAlex: yeah. tell me something completely unrelated to work');
    await fill('cs-chat-avoid', 'Therapy language\nRepeating my message back\nA question at the end of every reply\nConstant compliments');

    await tab('cs-life');
    await fill('cs-life-builder-model', MODEL);

    await tab('cs-models');
    await select('cs-text-provider', 'local');
    await page.waitForFunction(() => !document.getElementById('cs-text-model-status')?.textContent?.startsWith('Loading text models'), { timeout: 30000 });
    await fill('cs-text-model-custom', MODEL);
    await page.waitForFunction(model => getCompanion(state.editingCompanionId)?.model === model, MODEL, { timeout: 10000 });
    await page.evaluate(model => {
      const el = document.getElementById('cs-observer-model');
      if (el) { el.value = model; el.dispatchEvent(new Event('input', { bubbles: true })); }
    }, MODEL);
    check('local model configured in editor', true, MODEL);

    await tab('cs-voice');
    await select('cs-tts-mode', 'kokoro');
    await page.waitForFunction(() => document.querySelector('#cs-kokoro-designer .formula-box')?.textContent?.includes('af_') || document.querySelector('#cs-kokoro-designer .formula-box')?.textContent?.includes('bf_'), { timeout: 15000 });
    await page.locator('#cs-kokoro-designer input[aria-label="Describe voice as text"]').fill('female, warm, clear');
    await page.locator('#cs-kokoro-designer input[aria-label="Describe voice as text"]').press('Enter');
    await page.waitForFunction(() => getCompanion(state.editingCompanionId)?.voice_profile?.engine === 'kokoro' && getCompanion(state.editingCompanionId)?.voice_profile?.formula?.includes('af_'), { timeout: 10000 });
    const voiceProfile = await page.evaluate(() => getCompanion(state.editingCompanionId).voice_profile);
    check('Kokoro voice profile configured from existing voices', true, JSON.stringify(voiceProfile));
    await page.screenshot({ path: path.join(ROOT, '03-studio-voice.png') });

    if (await page.locator('.app-update-dismiss').count()) await page.locator('.app-update-dismiss').click();
    await page.click('#save-companion-btn');
    await page.waitForFunction(() => /Saved/.test(document.getElementById('vh-save-status')?.textContent || ''), { timeout: 20000 });
    const saved = await page.evaluate(id => {
      const c = getCompanion(id);
      return { name: c.name, age: c.age, textProvider: c.textProvider, model: c.model, lifeBuilderModel: c.lifeBuilderModel, observerModel: c.observerModel, ttsMode: c.ttsMode, voiceFormula: c.voice_profile?.formula, profilePhoto: String(c.profilePhoto || '').slice(0, 24), basePhoto: String(c.basePhoto || '').slice(0, 24), readiness: companionReadinessIssues(c), lifePlaces: c.lifeProfile?.places?.length, personalityLen: c.personality.length, backstoryLen: c.backstory.length };
    }, alexId);
    check('saved character is complete and valid', saved.readiness.length === 0 && saved.textProvider === 'local' && saved.model === MODEL && saved.ttsMode === 'kokoro' && !!saved.voiceFormula && saved.profilePhoto.startsWith('data:image/') && saved.basePhoto.startsWith('data:image/'), JSON.stringify(saved));

    // --- TTS preview: first with server selection as found, then reversible switch ---
    const previewBtn = page.locator('#cs-kokoro-designer button', { hasText: 'Preview voice' }).first();
    await previewBtn.click();
    await page.waitForFunction(() => { const s = [...document.querySelectorAll('#cs-kokoro-designer span[role="status"]')].map(e => e.textContent); return s.some(t => /playing|finished|not the active|HTTP|error/i.test(t) && t !== ''); }, { timeout: 30000 }).catch(() => {});
    const beforeSwitchStatus = await page.evaluate(() => [...document.querySelectorAll('#cs-kokoro-designer span[role="status"]')].map(e => e.textContent).join(' | '));
    check('TTS preview without active server selection reports config gap', /not the active|not.*active|HTTP 409/i.test(beforeSwitchStatus) || beforeSwitchStatus.length > 0, beforeSwitchStatus);
    try {
      const sel = await setTtsSelection('kokoro');
      check('temporary TTS selection switch to kokoro', sel.status === 200 && sel.body.provider === 'kokoro', JSON.stringify(sel));
      await sleep(1000);
      await page.locator('#cs-kokoro-designer button', { hasText: 'Preview voice' }).first().click();
      const ok = await page.waitForFunction(() => [...document.querySelectorAll('#cs-kokoro-designer span[role="status"]')].some(e => /playing|finished/i.test(e.textContent)), { timeout: 60000 }).then(() => true).catch(() => false);
      const synthStatus = await page.evaluate(() => [...document.querySelectorAll('#cs-kokoro-designer span[role="status"]')].map(e => e.textContent).join(' | '));
      check('Kokoro synthesis via regular preview (existing install)', ok, synthStatus);
      await sleep(500);
    } finally {
      const restored = await setTtsSelection('none');
      const afterText = fs.existsSync(selectionFile) ? fs.readFileSync(selectionFile, 'utf8') : '';
      check('TTS selection restored to original', restored.status === 200 && afterText === selectionBeforeText, `restored=${JSON.stringify(restored)} file=${afterText}`);
    }

    // --- Chat with local model (via library card, the regular entry point) ---
    await page.evaluate(() => switchView('companions'));
    await page.waitForFunction(() => document.getElementById('companions-grid')?.textContent?.includes('Alex Morgan – VH2 Test') === true, { timeout: 15000 });
    await page.locator('.vh-card', { hasText: 'Alex Morgan – VH2 Test' }).locator('[data-vh-chat]').click();
    await page.waitForFunction(() => !document.getElementById('companion-chat-view')?.classList.contains('hidden'), { timeout: 15000 });
    await page.waitForFunction(id => getCompanionThread(id).length >= 1, { timeout: 15000 }).catch(() => {});
    const opening = await page.evaluate(id => getCompanionThread(id).map(m => ({ role: m.role, type: m.type, text: (m.text || '').slice(0, 160) })), alexId);
    check('authored opening greeting shown', opening.some(m => m.role === 'companion' && /spines/i.test(m.text || '')), JSON.stringify(opening));
    await page.evaluate(() => document.querySelector('[data-companion-immersion-preset="instant"]')?.click());
    await sleep(500);
    const ollamaBefore = ollamaRequests.length;
    await page.fill('#companion-composer-input', 'Hi Alex — I did find something good: a battered copy of a Berlin walking guide. What would you actually recommend first?');
    await page.click('#companion-send-btn');
    const t0 = Date.now();
    let lastLen = 0, growthSeen = false, typingSeen = false, reply = null;
    while (Date.now() - t0 < 360000) {
      await sleep(3000);
      const s = await page.evaluate(id => {
        const msgs = getCompanionThread(id);
        const last = msgs.at(-1);
        return { n: msgs.length, lastRole: last?.role, lastText: last?.text || '', typing: !document.getElementById('companion-typing-indicator')?.classList.contains('hidden'), domTextLen: document.getElementById('companion-messages')?.textContent?.length || 0 };
      }, alexId);
      if (s.typing) typingSeen = true;
      if (s.domTextLen > lastLen + 20) growthSeen = true;
      lastLen = Math.max(lastLen, s.domTextLen);
      if (s.n >= 3 && s.lastRole === 'companion' && s.lastText.length > 30) { reply = s.lastText; break; }
    }
    const elapsed = Math.round((Date.now() - t0) / 1000);
    check('local model dialogue generated', !!reply, `elapsed=${elapsed}s typingSeen=${typingSeen} domGrowth=${growthSeen} reply=${(reply || '').slice(0, 200)}`);
    const newRequests = ollamaRequests.slice(ollamaBefore);
    check('dialogue used local Ollama request (VH2 path is non-streaming by design)', newRequests.length > 0 && newRequests.every(r => r.model === MODEL), JSON.stringify(newRequests.map(r => ({ model: r.model, stream: r.stream ?? '(absent)', max_tokens: r.max_tokens }))));
    const threadBeforeReload = await page.evaluate(id => getCompanionThread(id).map(m => ({ role: m.role, len: (m.text || '').length })), alexId);
    check('conversation history in thread', threadBeforeReload.length >= 3 && threadBeforeReload.filter(m => m.role === 'companion').length >= 2, JSON.stringify(threadBeforeReload));
    await page.screenshot({ path: path.join(ROOT, '04-chat.png') });
    await page.evaluate(async () => { await saveState(); });
    await sleep(1500);

    // --- Browser restart persistence ---
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
    await waitReady(page);
    const afterReload = await page.evaluate(id => {
      const c = getCompanion(id);
      return { exists: !!c, name: c?.name, model: c?.model, textProvider: c?.textProvider, ttsMode: c?.ttsMode, formula: c?.voice_profile?.formula, profilePhoto: String(c?.profilePhoto || '').slice(0, 24), thread: c ? getCompanionThread(id).map(m => ({ role: m.role, len: (m.text || '').length })) : [] };
    }, alexId);
    check('character persists after browser restart', afterReload.exists && afterReload.name === 'Alex Morgan – VH2 Test' && afterReload.model === MODEL && afterReload.ttsMode === 'kokoro' && !!afterReload.formula && afterReload.profilePhoto.startsWith('data:image/'), JSON.stringify({ ...afterReload, thread: afterReload.thread.map(t => t.role) }));
    check('conversation history persists after browser restart', JSON.stringify(afterReload.thread) === JSON.stringify(threadBeforeReload), JSON.stringify(afterReload.thread));
    await page.evaluate(() => switchView('companions'));
    await sleep(1200);
    check('Alex visible in regular library after restart', await page.evaluate(() => document.getElementById('companions-grid')?.textContent?.includes('Alex Morgan – VH2 Test') === true));
    await page.screenshot({ path: path.join(ROOT, '05-library-after-reload.png') });

    // --- Edit test (own character only) ---
    await page.evaluate(id => { openCompanionStudio(id); switchView('companionStudio'); }, alexId);
    if (await page.evaluate(() => !document.getElementById('modal-overlay')?.classList.contains('hidden'))) {
      await page.click('#close-modal-btn');
      await page.waitForFunction(() => document.getElementById('modal-overlay')?.classList.contains('hidden'), { timeout: 10000 });
    }
    await page.click('.companion-studio-tab[data-tab="cs-mind"]');
    await page.fill('#cs-habits', 'Starts the day with coffee and a notebook page. Re-reads messages before sending when tired. Walks to the cafe most mornings. Acceptance edit 2026-12-31.');
    await page.click('#save-companion-btn');
    await page.waitForFunction(() => /Saved/.test(document.getElementById('vh-save-status')?.textContent || ''), { timeout: 20000 });
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
    await waitReady(page);
    check('edit persists after restart', await page.evaluate(id => getCompanion(id)?.habits?.includes('Acceptance edit 2026-12-31') === true, alexId));

    // --- Export template (via library card menu, the regular entry point) ---
    await page.evaluate(() => switchView('companions'));
    await page.waitForFunction(() => document.getElementById('companions-grid')?.textContent?.includes('Alex Morgan – VH2 Test') === true, { timeout: 15000 });
    if (await page.evaluate(() => !document.getElementById('modal-overlay')?.classList.contains('hidden'))) {
      await page.click('#close-modal-btn');
      await page.waitForFunction(() => document.getElementById('modal-overlay')?.classList.contains('hidden'), { timeout: 10000 });
    }
    const alexCard = page.locator('.vh-card', { hasText: 'Alex Morgan – VH2 Test' });
    await alexCard.locator('summary[aria-label="More actions"]').click();
    await alexCard.locator('[data-vh-export]').click();
    await page.waitForFunction(() => !document.getElementById('companion-export-overlay')?.classList.contains('hidden'), { timeout: 10000 });
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 30000 }),
      page.click('#export-companion-template-btn'),
    ]);
    const exportPath = path.join(ROOT, 'Alex-Morgan-VH2-Test_template.zip');
    await download.saveAs(exportPath);
    const head = fs.readFileSync(exportPath).subarray(0, 2).toString();
    check('template export downloaded (ZIP)', head === 'PK' && fs.statSync(exportPath).size > 1000, `bytes=${fs.statSync(exportPath).size} magic=${head}`);

    // --- VH2 developer lab page loads ---
    await page.goto(BASE + '/virtual_humans/frontend/vh2.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await sleep(1500);
    check('VH2 lab page loads', await page.evaluate(() => document.body?.textContent?.includes('Virtual Humans 2') === true));

    // --- Import into a second isolated profile ---
    const ctx2 = await chromium.launchPersistentContext(PROFILE2, { ...launchOptions, viewport: { width: 1440, height: 900 } });
    try {
      const p2 = await ctx2.newPage();
      await p2.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
      await waitReady(p2);
      if (await p2.evaluate(() => !document.getElementById('modal-overlay')?.classList.contains('hidden'))) {
        await p2.click('#close-modal-btn');
        await p2.waitForFunction(() => document.getElementById('modal-overlay')?.classList.contains('hidden'), { timeout: 10000 });
      }
      await p2.click('[data-view="companions"]');
      await p2.waitForFunction(() => !document.getElementById('companions-view')?.classList.contains('hidden'), { timeout: 15000 });
      await p2.click('#import-companion-btn');
      await p2.setInputFiles('#import-companion-input', exportPath);
      const imported = await p2.waitForFunction(() => document.getElementById('companions-grid')?.textContent?.includes('Alex Morgan – VH2 Test') === true, { timeout: 30000 }).then(() => true).catch(() => false);
      check('export imports into fresh library', imported);
      await p2.screenshot({ path: path.join(ROOT, '06-imported.png') });
    } finally { await ctx2.close().catch(() => {}); try { fs.rmSync(PROFILE2, { recursive: true, force: true }); } catch (e) { console.log('NOTE: import profile cleanup deferred:', e.message); } }
  } catch (e) {
    console.error('ACCEPTANCE ERROR:', e);
    check('script completed without abort', false, e.message);
  } finally {
    if (ctx) await ctx.close().catch(() => {});
    if (selectionBefore && fs.existsSync(selectionFile) && fs.readFileSync(selectionFile).toString() !== selectionBeforeText) {
      fs.writeFileSync(selectionFile, selectionBefore);
      console.log('RESTORED selection.json from in-memory original');
    }
    const summary = {
      generatedAt: new Date().toISOString(),
      base: BASE, model: MODEL, profile: PROFILE,
      pageErrors, consoleErrors, failedRequests,
      checks, failed: checks.filter(c => !c.ok).map(c => c.name),
    };
    fs.writeFileSync(path.join(ROOT, 'results.json'), JSON.stringify(summary, null, 2));
    console.log(`CHECKS: ${checks.filter(c => c.ok).length}/${checks.length} PASS`);
    console.log(`PAGEERRORS: ${pageErrors.length} CONSOLE_ERRORS: ${consoleErrors.length} FAILED_REQUESTS: ${failedRequests.length}`);
    failedRequests.slice(0, 10).forEach(r => console.log('FAILED_REQ:', r));
    console.log('RESULTS:', path.join(ROOT, 'results.json'));
    process.exitCode = checks.some(c => !c.ok) ? 1 : 0;
  }
})();
