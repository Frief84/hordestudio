'use strict';
const assert = require('node:assert/strict');
const { create } = require('../app/persistence.js').create
    ? require('../app/persistence.js') : globalThis.HordeWorldPersistence;

(async () => {
    const originalFetch = globalThis.fetch;
    const ports = { livingWorldFileCheckedAt: 0, livingWorldFileService: false };
    const service = create(ports);
    ports.livingWorldFileServiceAvailable = service.livingWorldFileServiceAvailable;
    const reply = (status, body) => ({ status, ok: status === 200, json: async () => body });
    try {
        globalThis.fetch = async path => path.endsWith('/list')
            ? reply(200, { timelines: [] }) : reply(404, { error: 'Unknown Living World endpoint.' });
        assert.equal(await service.livingWorldFileServiceAvailable(), false);
        await assert.rejects(service.reconcileLivingWorldBridge(), /outdated.*catalog/i);
        ports.livingWorldFileCheckedAt = 0;
        globalThis.fetch = async path => path.endsWith('/list')
            ? reply(200, { timelines: [] }) : reply(200, { worlds: [], timelines: [] });
        assert.equal(await service.livingWorldFileServiceAvailable(), true);
        console.log('PASS incompatible catalog rejected; compatible catalog accepted');
    } finally { globalThis.fetch = originalFetch; }
})().catch(error => { console.error(error); process.exitCode = 1; });
