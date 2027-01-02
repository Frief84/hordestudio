// AP23 TinyBrain 3 audit: disabled-by-default Labs integration, abstention
// and world_micro_frame mapping. No model is distributed with the app; the
// real-engine subtest runs only against the local scratch artifact.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

const context = { window: {}, URL, AbortController, setTimeout, clearTimeout, console, navigator: { gpu: null } };
context.window = context;
vm.createContext(context);
vm.runInContext(read('infrastructure/labs/tinybrain3.js'), context, { filename: 'tinybrain3.js' });
vm.runInContext(read('infrastructure/labs/labs-core.js'), context, { filename: 'labs-core.js' });
vm.runInContext(read('infrastructure/labs/labs-tasks.js'), context, { filename: 'labs-tasks.js' });

const Labs = context.HordeLabs;
const TB3 = context.HordeLabsTinyBrain3;
const envelope = {
    text: 'I go to the Market', allowedActorIds: ['player'], allowedTargetIds: ['player'],
    allowedLocationIds: ['market'], locations: [{ id: 'market', name: 'Market' }]
};

async function run() {
    // Pinned identity and default-off configuration.
    assert.equal(TB3.MODEL_ID, 'tinybrain3-mini6');
    assert.equal(TB3.EXPECTED_SHA256, 'd9141e4289083aed5bb58cb1bde3d4cbe21430f1fdd24520700c8fb99aaa1d10');
    assert.equal(TB3.CUTOFF, 0.88);
    const defaults = Labs.normalizeConfig({});
    assert.equal(defaults.enabled, false);
    assert.equal(defaults.runtime, 'needle');
    assert.equal(Labs.normalizeConfig({ runtime: 'tinybrain3' }).runtime, 'tinybrain3');
    assert.equal(Labs.normalizeConfig({ runtime: 'bogus' }).runtime, 'needle');
    assert.equal(Labs.capabilityTier('tinybrain3-mini6'), 'micro');

    // Abstention gate mirrors the engine tokenizer's language limit.
    assert.equal(TB3.needsAbstention('Ich öffne die Tür'), true);
    assert.equal(TB3.needsAbstention('Ich nehme den Becher'), false); // ASCII, but model may still abstain
    assert.equal(TB3.needsAbstention('I go to the Market'), false);
    assert.equal(TB3.needsAbstention(''), true);
    assert.equal(TB3.needsAbstention('x'.repeat(513)), true);

    // Mapping: only grounded, confident, single actions become candidates.
    // (Field-wise: the candidate is built inside the vm context, so its
    // prototype differs and deepStrictEqual would reject identical data.)
    const mapped = TB3.mapWorldResult({ label: 'travel', score: 0.93, spans: { place: ['Market'] } }, envelope);
    assert.equal(mapped.actorId, 'player');
    assert.equal(mapped.intent, 'move');
    assert.equal(mapped.destinationId, 'market');
    assert.equal(mapped.phase, 'completed');
    assert.equal(mapped.evidence, 'Market');
    assert.equal(mapped.confidence, 0.93);
    assert.equal(mapped.durationMinutes, 0);
    const ungrounded = TB3.mapWorldResult({ label: 'travel', score: 0.93, spans: { place: ['Nowhere'] } }, envelope);
    assert.equal(ungrounded.intent, 'other');
    assert.equal(ungrounded.confidence, 0);
    assert.equal(TB3.mapWorldResult({ label: 'travel', score: 0.87, spans: { place: ['Market'] } }, envelope), null);
    assert.equal(TB3.mapWorldResult({ label: 'none', score: 0.99, spans: {} }, envelope), null);
    assert.equal(TB3.mapWorldResult({ label: 'clarify', score: 0.99, spans: {} }, envelope), null);
    assert.equal(TB3.mapWorldResult({ label: 'sequence', score: 0.99, spans: {}, steps: [] }, envelope), null);
    assert.equal(TB3.mapWorldResult({ label: 'take', score: 0.95, spans: { item: ['cup'] } }, { ...envelope, text: 'I take the cup' }).intent, 'interact');
    assert.equal(TB3.mapWorldResult({ label: 'wear', score: 0.95, spans: { item: ['coat'] } }, { ...envelope, text: 'I wear the coat' }).intent, 'outfit');
    assert.equal(TB3.mapWorldResult({ label: 'ask', score: 0.95, spans: { person: ['Mara'] } }, { ...envelope, text: 'I ask Mara' }).intent, 'speak');
    assert.equal(TB3.mapWorldResult({ label: 'recall', score: 0.95, spans: {} }, envelope), null);

    // No provider installed: proposals fall back, never throw, never accept.
    Labs.configure({ enabled: true, runtime: 'tinybrain3', policies: { worlds: 'assist' } });
    let result = await Labs.propose('world_micro_frame', envelope, { mode: 'worlds' });
    assert.equal(result.ok, false);
    assert.equal(result.accepted, false);
    assert.match(result.reason, /abstained/);
    result = await Labs.propose('social_signal', { message: 'hello', text: 'hello' }, { mode: 'chat' });
    assert.equal(result.skipped, true);
    assert.equal(Labs.taskCapabilities().find(task => task.id === 'world_micro_frame').available, true);
    await assert.rejects(() => Labs.completeText({ config: { runtime: 'tinybrain3' }, system: 'x', input: 'y' }), /intent classifier/);

    // With a stub provider: English travel is accepted through the validator;
    // German abstains before the provider is called.
    let providerCalls = 0;
    context.HordeTinyBrain3Provider = {
        async classify(mode, text) {
            providerCalls += 1;
            assert.equal(mode, 'world');
            assert.equal(text, envelope.text);
            return { label: 'travel', score: 0.93, spans: { place: ['Market'] } };
        }
    };
    result = await Labs.propose('world_micro_frame', envelope, { mode: 'worlds' });
    assert.equal(result.accepted, true);
    assert.equal(result.candidate.intent, 'move');
    assert.equal(result.candidate.destinationId, 'market');
    const german = await TB3.classifyWorld({ ...envelope, text: 'Ich öffne die Tür' });
    assert.equal(german.abstained, true);
    assert.equal(german.reason, 'unsupported-language');
    assert.equal(providerCalls, 1);

    // AP28.2 provider: stub Worker, no model or bridge needed. Verifies the
    // install/classify/verify/dispose contract the Labs UI relies on.
    const providerContext = { window: {}, document: { baseURI: 'http://127.0.0.1:43127/' }, console, URL, setTimeout, clearTimeout };
    providerContext.window = providerContext;
    vm.createContext(providerContext);
    providerContext.Worker = class {
        constructor(url) { this.url = url; this.onmessage = null; }
        postMessage(message) {
            setTimeout(() => this.onmessage?.({ data: { id: message.id, ok: true,
                result: { label: 'travel', score: 0.99, spans: { place: ['market'] } } } }), 0);
        }
        terminate() { this.terminated = true; }
    };
    vm.runInContext(read('infrastructure/labs/tinybrain3.js'), providerContext, { filename: 'tinybrain3.js' });
    vm.runInContext(read('infrastructure/labs/tinybrain3-provider.js'), providerContext, { filename: 'tinybrain3-provider.js' });
    assert.equal(providerContext.HordeLabsTinyBrain3Provider.install(), true);
    assert.equal(typeof providerContext.HordeTinyBrain3Provider.classify, 'function');
    const classified = await providerContext.HordeTinyBrain3Provider.classify('world', 'I go to the market');
    assert.equal(classified.label, 'travel');
    const verified = await providerContext.HordeLabsTinyBrain3Provider.verify();
    assert.equal(verified.label, 'travel');
    providerContext.HordeLabsTinyBrain3Provider.dispose();
    providerContext.HordeLabsTinyBrain3Provider.dispose(); // idempotent

    // Real engine against the local scratch artifact (not shipped).
    const enginePath = path.join(root, 'scratch/wp03-tinybrain/engine.js');
    const modelPath = path.join(root, 'scratch/wp03-tinybrain/model.bin');
    if (fs.existsSync(enginePath) && fs.existsSync(modelPath)) {
        const digest = crypto.createHash('sha256').update(fs.readFileSync(modelPath)).digest('hex');
        assert.equal(digest, TB3.EXPECTED_SHA256, 'pinned model hash mismatch');
        const engine = require(enginePath);
        const brain = engine.create(new Uint8Array(fs.readFileSync(modelPath)).buffer);
        const english = brain.classify('world', 'I go to the market');
        assert.equal(english.label, 'travel', JSON.stringify(english));
        assert.ok(english.score >= 0.88, `English confidence ${english.score} below cutoff`);
        for (const germanCommand of ['Ich öffne die Tür', 'Ich nehme den Becher', 'Ich gehe zum Bahnhof', 'Ich gehe nach oben und nehme die Tasse']) {
            const outcome = brain.classify('world', germanCommand);
            assert.equal(outcome.label, 'none', `${germanCommand} -> ${JSON.stringify(outcome)}`);
        }
        console.log('PASS tinybrain3 audit (including real scratch engine: English travel, 4x German abstention, pinned hash)');
    } else {
        console.log('PASS tinybrain3 audit (mapping/gating only; scratch engine artifact absent)');
    }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
