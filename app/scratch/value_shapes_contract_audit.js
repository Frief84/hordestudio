// Deterministic contract for the two original shared-value helpers.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const sharedPath = path.join(root, 'infrastructure/utilities/value-shapes.js');
const shared = fs.existsSync(sharedPath) ? require(sharedPath) : null;
const plain = shared?.isPlainObject || require('../virtual_humans/engine/vh-simulation-core.js').isPlainObject;
const vhPlain = require('../virtual_humans/engine/vh-simulation-core.js').isPlainObject;
let clone = shared?.safeJsonClone;
if (!clone) {
    const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
    const start = source.indexOf('function safeJsonClone(value) {');
    const tail = /\r?\n}\r?\n/g;
    tail.lastIndex = start;
    const match = tail.exec(source);
    const end = match ? match.index + match[0].indexOf('}') + 1 : -1;
    assert(start >= 0 && end > start);
    clone = vm.runInThisContext(`(${source.slice(start, end)})`);
}
const crossRealm = vm.runInNewContext('({ nested: { ok: true } })');
for (const value of [{}, Object.create(null), crossRealm, new Proxy({}, {})]) assert.equal(plain(value), true);
for (const value of [null, [], 1, 'x', () => {}, new Date(), new Map()]) assert.equal(plain(value), false);
for (const value of [{}, Object.create(null), crossRealm, null, [], new Date()])
    assert.equal(vhPlain(value), plain(value));
assert.equal(plain(Object.create({ x: 1 })), true); // Original toString-based behavior.
assert.equal(clone(undefined), undefined);
assert.equal(clone(() => 1), undefined);
assert.deepEqual(clone([undefined, () => 1, Symbol('x'), , Infinity, NaN]), [null, null, null, null, null, null]);
assert.deepEqual(clone({ a: undefined, b: () => 1, c: Symbol('x'), d: Infinity, e: NaN }), { d: null, e: null });
assert.deepEqual(clone({ toJSON() { return { value: 7 }; } }), { value: 7 });
assert.deepEqual(clone({ a: { x: 1 }, b: { x: 1 } }), { a: { x: 1 }, b: { x: 1 } });
const common = { x: 1 };
assert.deepEqual(clone({ a: common, b: common }), { a: { x: 1 }, b: { x: 1 } });
const forbidden = JSON.parse('{"__proto__":{"polluted":true},"constructor":1,"prototype":2,"safe":3}');
assert.deepEqual(clone(forbidden), { safe: 3 });
assert.equal({}.polluted, undefined);
const cycle = {}; cycle.self = cycle;
assert.throws(() => clone(cycle), { name: 'TypeError', message: 'Circular JSON data.' });
assert.throws(() => clone(1n), { name: 'TypeError', message: 'BigInt cannot be serialized.' });
const getterError = new Error('getter failed');
assert.throws(() => clone({ get x() { throw getterError; } }), error => error === getterError);
console.log('PASS value_shapes_contract_audit');
