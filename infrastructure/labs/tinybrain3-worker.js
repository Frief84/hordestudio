// TinyBrain 3 worker (local-only). Fetches the upstream engine and model
// from the bridge's env-gated /labs/tinybrain3/* routes, verifies the pinned
// SHA-256 before creating the engine, then serves classify() messages.
// The engine/model live in the packaged Labs runtime directory.
'use strict';
let expectedSha256 = '';
let expectedEngineSha256 = '';
let brain = null;
let initPromise = null;

function fail(message) { throw new Error(message); }

async function sha256Hex(buffer) {
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

function load() {
    if (brain) return Promise.resolve(brain);
    if (!initPromise) {
        initPromise = (async () => {
            const base = new URL('../../labs/tinybrain3/', self.location.href).href;
            const engineResponse = await fetch(base + 'engine.js');
            if (!engineResponse.ok) fail(`TinyBrain 3 engine unavailable (${engineResponse.status}); start the local bridge with HORDE_TINYBRAIN3_LOCAL=1.`);
            const engineText = await engineResponse.text();
            const engineDigest = await sha256Hex(new TextEncoder().encode(engineText));
            if (!expectedEngineSha256 || engineDigest !== expectedEngineSha256)
                fail(`TinyBrain 3 engine hash mismatch (expected ${expectedEngineSha256 || 'unset'}, got ${engineDigest}). Refusing to evaluate.`);
            // The engine is a self-contained UMD; evaluating it here exposes
            // globalThis.TinyBrainEngine without copying it into the product tree.
            (0, eval)(engineText);
            if (!globalThis.TinyBrainEngine?.create) fail('TinyBrain 3 engine did not expose create().');
            const modelResponse = await fetch(base + 'model.bin');
            if (!modelResponse.ok) fail(`TinyBrain 3 model unavailable (${modelResponse.status}); start the bridge with HORDE_TINYBRAIN3_LOCAL=1.`);
            const buffer = await modelResponse.arrayBuffer();
            const digest = await sha256Hex(buffer);
            if (!expectedSha256 || digest !== expectedSha256) {
                fail(`TinyBrain 3 model hash mismatch (expected ${expectedSha256 || 'unset'}, got ${digest}). Refusing to classify.`);
            }
            brain = globalThis.TinyBrainEngine.create(buffer);
            return brain;
        })().catch(error => { initPromise = null; throw error; });
    }
    return initPromise;
}

self.onmessage = async event => {
    const { id, expected, expectedEngine, mode, text } = event.data || {};
    if (typeof expected === 'string' && expected) expectedSha256 = expected;
    if (typeof expectedEngine === 'string' && expectedEngine) expectedEngineSha256 = expectedEngine;
    try {
        const engine = await load();
        if (typeof mode !== 'string' || typeof text !== 'string') fail('classify needs mode and text strings.');
        self.postMessage({ id, ok: true, result: engine.classify(mode, text) });
    } catch (error) {
        self.postMessage({ id, ok: false, error: String(error?.message || error) });
    }
};
