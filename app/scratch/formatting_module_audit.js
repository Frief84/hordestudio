'use strict';
const assert = require('node:assert/strict');
const formatting = require('../ui/formatting.js');
const markdown = require('../chat/presentation/markdown.js');

assert.equal(formatting.escapeHTML(`<img src=x onerror="x">`),
    '&lt;img src=x onerror=&quot;x&quot;&gt;');
assert.equal(formatting.cssUrl(`x');background:url(javascript:alert(1))`),
    'x;background:urljavascript:alert1');
assert.equal(formatting.cssColor('red; position:fixed'), 'var(--accent)');
assert.equal(formatting.displayInitials('Ada Lovelace'), 'AL');
assert.equal(markdown.parseHordeMarkdown('A **bold** “line”'),
    'A <strong>bold</strong> <span class="dialogue">“line”</span>');
const rendered = markdown.parseHordeMarkdown('<details><summary>Plot Momentum</summary>private</details>');
assert.match(rendered, /class="rp-scaffold"/);
assert.match(rendered, /class="rp-scaffold-body"/);
assert.equal(markdown.extractDirectorNotes('<details><summary>Plot Momentum</summary>private</details>'),
    '<details><summary>Plot Momentum</summary>private</details>');
console.log('PASS formatting and Chat Markdown contracts');
