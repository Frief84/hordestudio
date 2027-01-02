/** Re-run the nine browser checks from the previous Living Worlds audit. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const app = path.resolve(__dirname, '../..');
const prior = JSON.parse(fs.readFileSync(path.join(app,
    'scratch/living_worlds_core_consistency_20261113/browser_regression_results.json')));
const results = [];
for (const { name } of prior) {
    const start = performance.now();
    const test = spawnSync(process.execPath, [path.join(app, 'scratch', `${name}.js`)],
        { cwd: app, encoding: 'utf8', timeout: 120000, maxBuffer: 4 * 1024 * 1024,
            env: process.env });
    const result = { name, exitCode: test.status, durationMs: Math.round(performance.now() - start),
        ...(test.error ? { error: String(test.error) } : {}),
        ...(test.status ? { outputTail: `${test.stdout || ''}\n${test.stderr || ''}`.slice(-5000) } : {}) };
    results.push(result);
    console.log(`${test.status === 0 ? 'PASS' : 'FAIL'} ${name} ${result.durationMs}ms`);
}
fs.writeFileSync(path.join(__dirname, 'browser_regression_results.json'), JSON.stringify(results, null, 2));
if (results.some(result => result.exitCode !== 0)) process.exitCode = 1;
