const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../ui/notifications.js'), 'utf8');
const children = [];
const timers = new Map();
let nextTimer = 0;
const container = { appendChild(node) { children.push(node); } };
const document = {
    createElement(tagName) {
        assert.equal(tagName, 'div');
        return { className: '', textContent: '', remove() {
            const index = children.indexOf(this);
            if (index >= 0) children.splice(index, 1);
        } };
    },
    getElementById(id) { assert.equal(id, 'toast-container'); return container; }
};
const context = { module: { exports: {} }, document,
    setTimeout(callback, delay) { assert.equal(delay, 3000); timers.set(++nextTimer, callback); return nextTimer; },
    clearTimeout(id) { timers.delete(id); } };
vm.runInNewContext(source, context);
const api = context.module.exports;
assert.equal(api.showToast('Phase 2 fixture', 'success', document), undefined);
assert.equal(children.length, 1);
assert.equal(children[0].className, 'toast success');
assert.equal(children[0].textContent, 'Phase 2 fixture');
timers.get(1)();
assert.equal(children.length, 0);
assert.equal(api.showToast('second', undefined, document), undefined);
assert.equal(children[0].className, 'toast info');
api.dispose();
assert.equal(children.length, 0);
console.log('PASS notifications module contract');
