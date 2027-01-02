const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../ui/accessibility.js'), 'utf8');
const listeners = new Map(), removed = [];
const document = { nodeType:9, body:{}, querySelectorAll:() => [],
    addEventListener(type, fn) { assert.equal(listeners.has(type), false); listeners.set(type, fn); },
    removeEventListener(type, fn) { assert.equal(listeners.get(type), fn); listeners.delete(type); removed.push(type); } };
let observers = 0, disconnected = 0, nextTimer = 0;
const pending = new Map();
class MutationObserver {
    constructor() { observers++; }
    observe(target, options) { assert.equal(target, document.body); assert.equal(options.subtree, true); }
    disconnect() { disconnected++; }
}
const context = { module:{ exports:{} }, document, Node:{ ELEMENT_NODE:1 }, MutationObserver,
    setTimeout(fn, delay) { assert.equal(delay, 0); pending.set(++nextTimer, fn); return nextTimer; },
    clearTimeout(id) { pending.delete(id); }, getComputedStyle:() => ({ display:'block' }) };
vm.runInNewContext(source, context);
const api = context.module.exports;
api.setupAccessibility(document);
api.setupAccessibility(document);
assert.equal(observers, 1);
assert.deepEqual([...listeners.keys()], ['click','keydown']);
listeners.get('click')();
assert.equal(pending.size, 1);
api.dispose(document);
assert.equal(disconnected, 1);
assert.equal(pending.size, 0);
assert.deepEqual(removed, ['click','keydown']);
assert.equal(listeners.size, 0);
api.setupAccessibility(document);
assert.equal(observers, 2);
api.dispose(document);
console.log('PASS accessibility lifecycle contract');
