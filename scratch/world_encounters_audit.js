'use strict';
// Gate entry for AP22.3 encounter state-machine tests.
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const result = spawnSync(process.execPath, ['--test', 'worlds/tests/encounters.test.js'], {
    cwd: path.resolve(__dirname, '..'), stdio: 'inherit'
});
if (result.status !== 0) process.exit(result.status || 1);
console.log('PASS world_encounters_audit');
