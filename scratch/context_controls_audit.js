'use strict';
const assert = require('node:assert/strict');
const controls = require('../ui/context-controls.js');

const slider = new EventTarget();
Object.assign(slider, { value: '8192', max: '102400', min: '0', step: '2048', dataset: {} });
const value = { textContent: '' };
let writes = 0;
const badge = { textContent: '', style: { set color(next) { writes++; this.current = next; } } };
const elements = new Map([
    ['studio-context-size', slider],
    ['studio-context-size-val', value],
    ['studio-context-size-badge', badge]
]);
const document = { getElementById: id => elements.get(id) };

controls.configureContextSliderForModel('studio-context-size', 'fixture',
    [{ id: 'fixture', context_length: 32768 }], document);
assert.equal(slider.max, '32768');
assert.equal(slider.step, 'any'); // local contract: preserve requested budget, model window caps requests only
assert.equal(slider.dataset.modelContextLimit, '32768');
assert.equal(slider.value, '8192');
controls.configureContextSliderForModel('studio-context-size', 'fixture',
    [{ id: 'fixture', context_length: 32768 }], document, 50000);
assert.equal(slider.value, '50000', 'model switch must retain the preferred budget');
assert.equal(slider.max, '50000', 'range must remain able to represent the preferred budget');
controls.updateContextSliderUI('studio-context-size', 'studio-context-size-val', 'studio-context-size-badge', document);
assert.match(badge.textContent, /caps this request budget/);
slider.value = '8192';
writes = 0;
controls.bindContextSliderListeners(document);
controls.bindContextSliderListeners(document);
slider.dispatchEvent(new Event('input'));
assert.equal(writes, 1, 'repeated initialization must bind one input listener');
assert.equal(value.textContent.replace(/\D/g, ''), '8192');
assert.match(badge.textContent, /Eco/);
controls.unbindContextSliderListeners(document);
slider.dispatchEvent(new Event('input'));
assert.equal(writes, 1, 'unmount must remove the input listener');
console.log('PASS context controls: limits, presentation, listener lifecycle');
