/** Call voice UI smoke with synthetic responses and a fresh browser profile. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('./browser_runtime').browserRuntime();
const root = path.resolve(__dirname, '..');

(async () => {
    const browser = await chromium.launch(launchOptions);
    try {
        const context = await browser.newContext();
        const page = await context.newPage();
        const errors = []; page.on('pageerror', error => errors.push(error.message));
        const requests = [];
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.hostname !== 'localhost') return route.abort();
            if (url.pathname === '/api/tts/elevenlabs') {
                const body = route.request().postDataJSON(); requests.push(body);
                return route.fulfill({ contentType:'application/json', body:JSON.stringify({source:'device'}) });
            }
            const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({status:404,body:'{}'});
            return route.fulfill({contentType:{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[path.extname(file)] || 'application/octet-stream',body:fs.readFileSync(file)});
        });
        await page.goto('http://localhost:43127/');
        await page.waitForFunction(() => typeof state !== 'undefined' && state.theme && typeof HordeCallVoice !== 'undefined'
            && typeof document.getElementById('companion-call-voice-btn').onclick === 'function');
        await page.evaluate(() => {
            state.companions = [{id:'synthetic-call-person',name:'Test Person'}];
            state.activeCompanionId = 'synthetic-call-person';
            document.getElementById('modal-overlay').classList.add('hidden');
            document.getElementById('companion-call-voice-btn').click();
        });
        await page.waitForFunction(() => document.getElementById('cv-dialog').open);
        await page.selectOption('#cv-mode','elevenlabs');
        await page.waitForFunction(() => document.getElementById('cv-source').textContent.includes('saved'));
        await page.fill('#cv-id','SyntheticVoice');
        await page.click('#cv-apply');
        assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('horde.callVoice.v1.synthetic-call-person')).voiceId),'SyntheticVoice');
        assert(!JSON.stringify(await page.evaluate(() => Object.entries(localStorage))).includes('synthetic-key'));
        assert(requests.some(item => item.action === 'status'));
        assert.deepEqual(errors, []);
        console.log('PASS call voice dialog, optional selection and no browser credential storage');
        await context.close();
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
