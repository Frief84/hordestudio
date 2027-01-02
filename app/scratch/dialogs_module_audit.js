const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../ui/dialogs.js'), 'utf8');
function classes(initial = []) {
    const values = new Set(initial);
    return { contains: name => values.has(name), add: name => values.add(name),
        remove: name => values.delete(name), toggle(name, value) { if (value) values.add(name); else values.delete(name); } };
}
const modal = { classList: classes() };
const overlay = { classList: classes(['hidden']), querySelector(selector) { assert.equal(selector, '.modal'); return modal; } };
const title = { textContent: '' }, message = { textContent: '' };
const okBtn = { textContent: '', onclick: null }, cancelBtn = { textContent: '', onclick: null };
const elements = { 'confirm-modal-overlay': overlay, 'confirm-title': title,
    'confirm-msg': message, 'confirm-ok-btn': okBtn, 'confirm-cancel-btn': cancelBtn };
const document = { getElementById(id) { return elements[id]; } };
const context = { module: { exports: {} }, document };
vm.runInNewContext(source, context);
const api = context.module.exports;
let calls = 0;
assert.equal(api.showConfirmModal('Title', 'Short', () => calls++, 'Continue', 'Back', document), undefined);
assert.equal(overlay.classList.contains('hidden'), false);
assert.equal(modal.classList.contains('modal-confirm-wide'), false);
assert.equal(title.textContent, 'Title');
assert.equal(message.textContent, 'Short');
assert.equal(okBtn.textContent, 'Continue');
assert.equal(cancelBtn.textContent, 'Back');
cancelBtn.onclick();
assert.equal(calls, 0);
assert.equal(overlay.classList.contains('hidden'), true);
api.showConfirmModal('Long', 'x'.repeat(281), () => calls++, undefined, undefined, document);
assert.equal(modal.classList.contains('modal-confirm-wide'), true);
assert.equal(okBtn.textContent, 'Confirm');
assert.equal(cancelBtn.textContent, 'Cancel');
okBtn.onclick();
assert.equal(calls, 1);
assert.equal(overlay.classList.contains('hidden'), true);
api.dispose(document);
assert.equal(okBtn.onclick, null);
assert.equal(cancelBtn.onclick, null);
console.log('PASS dialogs module contract');
