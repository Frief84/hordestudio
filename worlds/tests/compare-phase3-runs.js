'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const [left, right] = process.argv.slice(2);
if (!left || !right) throw Error('Usage: compare-phase3-runs.js <run1> <run2>');
const files = fs.readdirSync(left).filter(file => file.endsWith('.json')).sort();
assert.deepEqual(files, fs.readdirSync(right).filter(file => file.endsWith('.json')).sort());
const normalize = value => {
    if (Array.isArray(value)) return value.map(normalize);
    if (value && typeof value === 'object') return Object.fromEntries(
        Object.entries(value).filter(([key]) => !['runtimeMs', 'averageTickMs'].includes(key))
            .map(([key, item]) => [key, normalize(item)]));
    if (typeof value === 'string') return value.replace(/runtimeMs=\d+/g, 'runtimeMs=*');
    return value;
};
for (const file of files) assert.deepEqual(normalize(JSON.parse(fs.readFileSync(path.join(left, file)))),
    normalize(JSON.parse(fs.readFileSync(path.join(right, file)))), file);
console.log(`PASS ${files.length} Phase 3 reports are deterministic (runtime fields excluded)`);
