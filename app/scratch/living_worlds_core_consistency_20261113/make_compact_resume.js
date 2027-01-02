'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const folder = path.join(__dirname, 'live_long_200_retry');
const source = path.join(folder, 'full_session_checkpoint_200.json');
const compressed = path.join(__dirname, '..', 'living_worlds_snapshot_20261113', 'baseline_session_200.json.gz');
const target = path.join(folder, 'compact_resume_after_200.json');
const sourceBuffer = fs.existsSync(source) ? fs.readFileSync(source) : zlib.gunzipSync(fs.readFileSync(compressed));
const session = JSON.parse(sourceBuffer.toString('utf8'));
for (const message of session.history || []) {
    // These checkpoints support UI rewind/version switching, not the model's
    // reading context. Remove them only in this derived audit continuation.
    delete message.turnSnapshot;
    delete message.versionSnapshots;
    delete message.postSnapshot;
}
fs.writeFileSync(target, JSON.stringify(session));
console.log(JSON.stringify({ sourceBytes: sourceBuffer.length,
    targetBytes: fs.statSync(target).size,
    worldStateVersion: session.worldStateVersion,
    historyLength: session.history?.length,
    target }));
