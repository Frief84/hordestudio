'use strict';
// Unit check: local gemma4 without explicit reasoning gets reasoning_effort=none.
require('../virtual_humans/engine/companion-context.js');
const inst = globalThis.HordeCompanionContext.create({
  companionTextProviderId: c => c.textProvider || 'local',
  state: { globalSettings: { defaultModel: 'x' } },
});
const cases = [
  ['local gemma4, no reasoning', { textProvider: 'local', reasoning: false }, { model: 'gemma4:31b-it-q4_K_M', messages: [] }, 'none'],
  ['local gemma4, reasoning on (explicit path, no none)', { textProvider: 'local', reasoning: true, reasoningEffort: 'medium' }, { model: 'gemma4:31b-it-q4_K_M', messages: [] }, undefined],
  ['cloud gemma4, no reasoning', { textProvider: 'openrouter', reasoning: false }, { model: 'gemma4:31b-it-q4_K_M', messages: [] }, undefined],
  ['local qwen3, no reasoning (unchanged scope)', { textProvider: 'local', reasoning: false }, { model: 'qwen3:30b', messages: [] }, undefined],
  ['local gemma4 bare tag', { textProvider: 'local', reasoning: false }, { model: 'gemma4', messages: [] }, 'none'],
];
let fail = 0;
for (const [name, companion, body, expected] of cases) {
  const out = inst.applyCompanionGenerationConfig(JSON.parse(JSON.stringify(body)), companion);
  const ok = out.reasoning_effort === expected;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: reasoning_effort=${out.reasoning_effort} expected=${expected}`);
  if (!ok) fail++;
}
process.exitCode = fail ? 1 : 0;
