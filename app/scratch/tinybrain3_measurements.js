// AP28.1e reproducible measurements against the local scratch artifact only.
// No model is shipped; results are printed, not asserted as product behaviour.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('node:crypto');
const root = path.join(__dirname, '..');
const enginePath = path.join(root, 'scratch/wp03-tinybrain/engine.js');
const modelPath = path.join(root, 'scratch/wp03-tinybrain/model.bin');
const fileBytes = fs.readFileSync(modelPath);
const buffer = fileBytes.buffer.slice(fileBytes.byteOffset, fileBytes.byteOffset + fileBytes.length);
const digest = crypto.createHash('sha256').update(fileBytes).digest('hex');
const size = new DataView(buffer).getUint32(0, true);
const config = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
console.log(JSON.stringify({
    file: 'scratch/wp03-tinybrain/model.bin', bytes: buffer.length, sha256: digest,
    config: { version: config.version, limit: config.limit, width: config.width, layers: config.layers,
        heads: config.heads, vocabSize: config.vocab?.length, roles: config.roles,
        labels: config.labels, modes: config.modes, tensorCount: Object.keys(config.tensors || {}).length },
    rssBeforeMb: Math.round(process.memoryUsage().rss / 1048576)
}, null, 2));
const t0 = Date.now();
const brain = require(enginePath).create(new Uint8Array(buffer).buffer);
console.log('initMs', Date.now() - t0, 'rssAfterInitMb', Math.round(process.memoryUsage().rss / 1048576));
const cases = [
    ['world', 'I go to the market'], ['world', 'I look around'], ['world', 'I take the cup'],
    ['world', 'I wait here'], ['world', 'I ask Mara about the keys'], ['world', 'I go to the market and take the cup'],
    ['world', 'I open the door'], ['world', 'I wear the coat'], ['world', 'I inspect the painting'],
    ['world', 'Ich öffne die Tür'], ['world', 'Ich nehme den Becher'], ['world', 'Ich gehe zum Bahnhof'],
    ['world', 'I do not go to the market'], ['world', 'Tell me a story about the market'],
    ['chat', 'I feel happy today'], ['help', 'How do I save?']
];
for (const [mode, text] of cases) {
    const start = process.hrtime.bigint();
    const result = brain.classify(mode, text);
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    console.log(JSON.stringify({ mode, text, ms: +ms.toFixed(2), label: result.label, score: +Number(result.score).toFixed(4), spans: result.spans, reason: result.reason || '' }));
}
console.log('rssAfterMb', Math.round(process.memoryUsage().rss / 1048576));
