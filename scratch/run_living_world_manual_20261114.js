'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const audit = fs.readFileSync(path.resolve(root, '..', 'LIVING_WORLDS_AUDIT.md'), 'utf8');
const names = [...audit.matchAll(/^\| `([a-z0-9_]+)` \|/gm)]
    .map(match => match[1]);
const unique = [...new Set(names)];
const out = path.join(__dirname, `living-world-manual-20261114-${process.env.HORDE_AUDIT_RUN || 'run1'}`);
if (fs.existsSync(out)) throw new Error(`Results directory already exists: ${out}`);
fs.mkdirSync(out, { recursive: true });
const results = [];
for (const name of unique) {
    const script = path.join(__dirname, `${name}.js`);
    if (!fs.existsSync(script)) {
        results.push({ name, status: 'MISSING' });
        continue;
    }
    const started = Date.now();
    const run = spawnSync(process.execPath, [script], { cwd: root,
        encoding: 'utf8', timeout: 120000, maxBuffer: 16 * 1024 * 1024,
        env: { ...process.env,
            HORDE_BROWSER_EXECUTABLE: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
            HORDE_RESOLVED_LIVE_MODEL: '', HORDE_RESOLVED_SKIP_LIFECYCLE: '',
            HORDE_STRESS_PROFILE: '' } });
    const status = run.status === 0 ? 'PASS' : 'FAIL';
    fs.writeFileSync(path.join(out, `${name}.log`),
        `${run.stdout || ''}${run.stderr || ''}`);
    results.push({ name, status, ms: Date.now() - started,
        exit: run.status, error: run.error?.message || null });
    fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 2));
    console.log(`${name}: ${status} (${results.at(-1).ms} ms)`);
}
console.log(JSON.stringify({ total: results.length,
    passed: results.filter(result => result.status === 'PASS').length,
    failed: results.filter(result => result.status !== 'PASS').map(result => result.name) }));
process.exitCode = results.some(result => result.status !== 'PASS') ? 1 : 0;
