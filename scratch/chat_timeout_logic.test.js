'use strict';
// Deterministic, no-model timeout-logic test: extracts the real
// armRequestDeadline() and the real streaming-reset line from
// chat/application/runtime.js and exercises them with fake timers.
const assert = require('node:assert');
const fs = require('node:fs');
const src = fs.readFileSync('chat/application/runtime.js', 'utf8');

// Static guards on the surrounding handling.
assert.match(src, /: 120_000;/, 'cloud keeps 120 s');
assert.match(src, /: 300\) \* 1000/, 'local default 300 s');
assert.match(src, /Math\.max\(0, Math\.min\(3600, localIdleSeconds\)\)/, 'local clamp 0-3600');
assert.match(src, /if \(err\.name === 'AbortError' && !requestTimedOut\)/, 'manual abort distinct from timeout');
assert.match(src, /clearTimeout\(requestDeadline\);/, 'timer cleared in finally');

const start = src.indexOf('const armRequestDeadline');
const end = src.indexOf('\n    };', start);
assert(start > 0 && end > start, 'armRequestDeadline extractable');
const armSrc = src.slice(start, end + '\n    };'.length);
const resetLine = src.split('\n').find(l => l.includes('progressLength > lastProgressLength'));
assert(resetLine, 'streaming reset line present');

function harness(ms) {
  const timers = new Map(); let nextId = 1; const aborts = [];
  const factory = new Function('setTimeout', 'clearTimeout', 'ports', 'requestDeadlineMs', `
    let requestDeadline = null; let requestTimedOut = false;
    ${armSrc}
    return { arm: armRequestDeadline,
      get requestDeadline() { return requestDeadline; },
      get requestTimedOut() { return requestTimedOut; } };`);
  const h = factory(
    (fn, delay) => { const id = nextId++; timers.set(id, { fn, delay }); return id; },
    (id) => timers.delete(id),
    { generationController: { abort: e => aborts.push(e) } }, ms);
  h.timers = timers; h.aborts = aborts; return h;
}
function evalReset(originProvider, progressLength, lastProgressLength, arm) {
  return new Function('originProvider', 'progressLength', 'lastProgressLength', 'armRequestDeadline',
    resetLine + '\nreturn lastProgressLength;')(originProvider, progressLength, lastProgressLength, arm);
}

// Local: armed at 300 s, fires as TimeoutError and aborts.
let h = harness(300000); h.arm();
assert.strictEqual([...h.timers.values()][0].delay, 300000);
[...h.timers.values()][0].fn();
assert.strictEqual(h.requestTimedOut, true);
assert.strictEqual(h.aborts[0].name, 'TimeoutError');

// Local: increasing progress re-arms (old timer replaced); flat progress does not.
let calls = 0; const countingArm = () => calls++;
assert.strictEqual(evalReset('local', 10, -1, countingArm), 10); assert.strictEqual(calls, 1);
assert.strictEqual(evalReset('local', 10, 10, countingArm), 10); assert.strictEqual(calls, 1);

// Cloud: fixed 120 s, streaming progress never re-arms.
h = harness(120000); h.arm();
assert.strictEqual([...h.timers.values()][0].delay, 120000);
calls = 0;
assert.strictEqual(evalReset('openrouter', 10, -1, countingArm), -1); assert.strictEqual(calls, 0);

// Local 0 disables the deadline.
h = harness(0); h.arm(); assert.strictEqual(h.timers.size, 0);

console.log('PASS chat timeout logic (local idle/reset, cloud fixed, abort distinct, 0 disables)');
