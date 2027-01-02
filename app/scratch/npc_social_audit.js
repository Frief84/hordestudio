'use strict';
// Gate entry for AP21 NPC social/routine consolidation tests.
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const result = spawnSync(process.execPath, ['--test', 'worlds/tests/npc-social.test.js'], {
    cwd: path.resolve(__dirname, '..'), stdio: 'inherit'
});
if (result.status !== 0) process.exit(result.status || 1);
console.log('PASS npc_social_audit');
