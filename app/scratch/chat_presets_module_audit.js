'use strict';
const assert = require('node:assert/strict');
const presets = require('../chat/presets/preset-model.js');

const preset = {
    id: 'custom', name: 'Custom', data: {
        temperature: 0.6, top_p: 0.8, repetition_penalty: 1.2,
        prompts: [
            { identifier: 'later', content: 'Later', enabled: true },
            { identifier: 'marker', content: 'Marker', marker: true },
            { identifier: 'first', content: 'First', enabled: true },
            { identifier: 'off', content: 'Off', enabled: true }
        ],
        prompt_order: [{ order: [
            { identifier: 'first', enabled: true },
            { identifier: 'marker', enabled: true },
            { identifier: 'off', enabled: false },
            { identifier: 'later', enabled: true }
        ] }]
    }
};
const api = presets.create({
    state: { systemPresets: [preset] },
    DEFAULT_SYSTEM_PRESETS: [{ id: 'ordinary' }, { id: 'freaky' }],
    FREAKY_FRANKENSTEIN_5_4_ID: 'freaky'
});
assert.deepEqual(api.getAllPresets().map(item => item.id), ['freaky', 'ordinary', 'custom']);
const params = {};
api.applyPresetSampling({}, 'custom', (key, value) => { params[key] = value; });
assert.deepEqual(params, { temperature: 0.6, top_p: 0.8, repetition_penalty: 1.2 });
assert.equal(api.getPresetPromptDefaultEnabled(preset, preset.data.prompts[3]), false);
assert.equal(api.isPresetPromptEnabled(preset, preset.data.prompts[3], { enabled: true }), true);
assert.deepEqual(api.getOrderedPresetPrompts(preset).map(item => item.identifier), ['first', 'later']);
assert.deepEqual(api.getOrderedPresetPrompts(preset, true, true).map(item => item.identifier),
    ['first', 'marker', 'off', 'later']);
assert.deepEqual(api.getOrderedPresetPrompts({ data: { prompts: [
    { identifier: 'a', enabled: false }, { identifier: 'b' }
] } }).map(item => item.identifier), ['b']);
console.log('PASS Chat preset catalog, request sampling, prompt enablement and order');
