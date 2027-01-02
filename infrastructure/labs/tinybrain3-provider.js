// TinyBrain 3 local provider (AP28.2). Installs
// window.HordeTinyBrain3Provider.classify(mode, text) backed by a worker
// that loads the pinned model from the local bridge only. Installing the
// provider never enables Labs; the Labs UI still requires an explicit
// verification before Save may enable the runtime.
(function () {
    'use strict';
    let worker = null;
    let verified = false;
    let nextId = 1;
    const pending = new Map();

    function expectedHash() {
        return window.HordeLabsTinyBrain3?.EXPECTED_SHA256 || '';
    }

    function expectedEngineHash() {
        return window.HordeLabsTinyBrain3?.ENGINE_SHA256 || '';
    }

    function ensureWorker() {
        if (worker) return worker;
        const url = new URL('infrastructure/labs/tinybrain3-worker.js?v=20270102-ap28', document.baseURI).href;
        worker = new Worker(url);
        worker.onmessage = event => {
            const { id, ok, result, error } = event.data || {};
            const entry = pending.get(id);
            if (!entry) return;
            pending.delete(id);
            clearTimeout(entry.timer);
            if (ok) entry.resolve(result);
            else entry.reject(new Error(error || 'TinyBrain 3 worker failed.'));
        };
        worker.onerror = error => {
            for (const [id, entry] of pending) {
                pending.delete(id);
                clearTimeout(entry.timer);
                entry.reject(new Error(error?.message || 'TinyBrain 3 worker error.'));
            }
            dispose();
        };
        return worker;
    }

    function classify(mode, text) {
        return new Promise((resolve, reject) => {
            let target;
            try { target = ensureWorker(); } catch (error) { reject(error); return; }
            const id = nextId++;
            const timer = setTimeout(() => {
                pending.delete(id);
                reject(new Error('TinyBrain 3 classification timed out.'));
            }, 15000);
            pending.set(id, { resolve, reject, timer });
            target.postMessage({ id, expected: expectedHash(), expectedEngine: expectedEngineHash(), mode, text });
        });
    }

    async function verify() {
        const hash = expectedHash();
        if (!hash || !expectedEngineHash()) throw new Error('TinyBrain 3 adapter is not loaded.');
        const result = await classify('world', 'I go to the market');
        if (!result || result.label !== 'travel' || Number(result.score) < 0.88) {
            throw new Error(`TinyBrain 3 smoke classification failed: ${JSON.stringify(result)}`);
        }
        verified = true;
        return { ok: true, label: result.label, score: Number(result.score) };
    }

    function dispose() {
        verified = false;
        pending.forEach(entry => { clearTimeout(entry.timer); entry.reject(new Error('TinyBrain 3 provider disposed.')); });
        pending.clear();
        if (worker) { worker.terminate(); worker = null; }
    }

    window.HordeLabsTinyBrain3Provider = Object.freeze({ install() {
        window.HordeTinyBrain3Provider = Object.freeze({ classify });
        return true;
    }, verify, dispose, isVerified: () => verified });
})();
