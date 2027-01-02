'use strict';
// Gate entry for AP29 vehicle exit-click boarding / disembark tests.
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const result = spawnSync(process.execPath, ['scratch/wp03_ap29_vehicle_test.js'], {
    cwd: path.resolve(__dirname, '..'), stdio: 'inherit'
});
if (result.status !== 0) process.exit(result.status || 1);
console.log('PASS world_vehicle_session_audit');
