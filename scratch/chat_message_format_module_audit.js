const assert = require('node:assert/strict');
const markdown = require('../chat/presentation/markdown.js');
const character = { activePresetId:'normal', hideTopLines:1, hideBottomLines:1 };
const ports = { getActiveCharacter: () => character, freakyPresetId:'freaky',
    renderFreakyPresetMessage: x => `F[${x}]`, parseHordeMarkdown: x => `M[${x}]` };
const typing = '<div class="typing-indicator"><div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div></div>';
assert.equal(markdown.formatMessageContent('', 'ai', true, ports), typing);
assert.equal(markdown.formatMessageContent('hello', 'user', false, ports), 'M[hello]');
assert.equal(markdown.formatMessageContent('hello', 'ai', true, ports), `M[hello] ${typing}`);
assert.equal(markdown.formatMessageContent('top\nmid\nbottom', 'ai', false, ports),
    '<div class="hidden-header">M[top]</div>M[mid]<div class="hidden-header">M[bottom]</div>');
assert.equal(markdown.formatMessageContent('only', 'ai', false, ports), 'M[only]');
character.activePresetId = 'freaky';
assert.equal(markdown.formatMessageContent('top\nmid\nbottom', 'ai', true, ports),
    `<div class="hidden-header">F[top]</div>F[mid]<div class="hidden-header">F[bottom]</div> ${typing}`);
console.log('PASS Chat message formatting contract');
