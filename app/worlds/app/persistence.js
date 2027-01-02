/* Existing implementation relocated; live application ports. */
(function (__hordeExtractRoot________) {
function create(__hordeExtractPorts________) {
let bridgeLedger = null;
let bridgeAvailabilityError = 'The local Living World bridge is unavailable. Start Horde Studio with its launcher.';
let bridgeAvailabilityProbe = null;
async function loadBridgeLedger() {
    if (!bridgeLedger) {
        const stored = await (0, __hordeExtractPorts________.HordeDB).get('worldBridgeLedger');
        bridgeLedger = stored && typeof stored === 'object' && !Array.isArray(stored)
            ? stored : { definitions: {}, timelines: {} };
        bridgeLedger.definitions ||= {};
        bridgeLedger.timelines ||= {};
    }
    return bridgeLedger;
}
async function storeBridgeLedger() {
    await (0, __hordeExtractPorts________.HordeDB).set('worldBridgeLedger', bridgeLedger);
}
async function bridgeFingerprint(value) {
    const bytes = new TextEncoder().encode(JSON.stringify(value, (key, entry) =>
        key === 'mediaAssets' ? [] : entry));
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
async function saveLivingWorldDefinition(world, { required = false } = {}) {
    if (!world) return false;
    if (!await (0, __hordeExtractPorts________.livingWorldFileServiceAvailable)()) {
        if (required) throw new Error('The local Living World file service is unavailable.');
        return false;
    }
    const ledger = await loadBridgeLedger();
    const definition = (0, __hordeExtractPorts________.safeJsonClone)({ ...world, mediaAssets: [] });
    const fingerprint = await bridgeFingerprint(definition);
    const response = await (0, __hordeExtractPorts________.livingWorldFileRequest)('save-definition', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ world: definition, expectedRevision: ledger.definitions[world.id]?.revision || null })
    });
    const result = await response.json();
    ledger.definitions[world.id] = { revision: result.revision, fingerprint };
    await storeBridgeLedger();
    return true;
}
async function deleteLivingWorldBridgeWorld(world) {
    const ledger = await loadBridgeLedger();
    const expectedRevision = ledger.definitions[world.id]?.revision || null;
    const pending = await (0, __hordeExtractPorts________.HordeDB).get('worldBridgePendingDeletes') || {};
    pending[world.id] = { expectedRevision, world: (0, __hordeExtractPorts________.safeJsonClone)(world),
        instance: (0, __hordeExtractPorts________.safeJsonClone)((0, __hordeExtractPorts________.state).worldInstances?.[world.id] || null) };
    await (0, __hordeExtractPorts________.HordeDB).set('worldBridgePendingDeletes', pending);
    if (await (0, __hordeExtractPorts________.livingWorldFileServiceAvailable)()) {
        try { await flushBridgePendingDeletes(); }
        catch (error) {
            (0, __hordeExtractPorts________.showToast)(`Bridge deletion queued for reconnection: ${error.message}`, 'error');
        }
    } else (0, __hordeExtractPorts________.showToast)('Bridge is offline. World deletion will sync on reconnection.', 'error');
}
async function flushBridgePendingDeletes() {
    const pending = await (0, __hordeExtractPorts________.HordeDB).get('worldBridgePendingDeletes') || {};
    const ledger = await loadBridgeLedger();
    for (const [id, entry] of Object.entries(pending)) {
        try {
            const result = await (await (0, __hordeExtractPorts________.livingWorldFileRequest)('delete-world', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ worldId: id, expectedRevision: entry.expectedRevision })
            })).json();
            ledger.definitions[id] = { revision: result.revision, fingerprint: null, deleted: true };
            delete pending[id];
        } catch (error) {
            if (!/changed in another browser/i.test(error.message || '')) throw error;
            const conflicts = await (0, __hordeExtractPorts________.HordeDB).get('worldBridgeConflicts') || {};
            conflicts[id] = { ...entry, reason: 'delete_conflict', savedAt: new Date().toISOString() };
            await (0, __hordeExtractPorts________.HordeDB).set('worldBridgeConflicts', conflicts);
            (0, __hordeExtractPorts________.state).worldBridgeConflicts = conflicts;
            delete pending[id];
            (0, __hordeExtractPorts________.showToast)(`Deletion of ${entry.world?.name || id} conflicted with another browser. The local version is in recovery storage.`, 'error');
        }
    }
    await (0, __hordeExtractPorts________.HordeDB).set('worldBridgePendingDeletes', pending);
    await storeBridgeLedger();
}
async function deleteLivingWorldBridgeTimeline(world, timeline) {
    const ledger = await loadBridgeLedger();
    const key = `${world.id}\0${timeline.id}`;
    const pending = await (0, __hordeExtractPorts________.HordeDB).get('worldBridgePendingTimelineDeletes') || {};
    pending[key] = { world: (0, __hordeExtractPorts________.safeJsonClone)(world),
        instance: { activeSessionId: timeline.id,
            sessions: [(0, __hordeExtractPorts________.safeJsonClone)(timeline)] },
        expectedRevision: ledger.timelines[key]?.revision || null };
    await (0, __hordeExtractPorts________.HordeDB).set('worldBridgePendingTimelineDeletes', pending);
    if (await (0, __hordeExtractPorts________.livingWorldFileServiceAvailable)()) {
        try { await flushBridgePendingTimelineDeletes(); }
        catch (error) {
            (0, __hordeExtractPorts________.showToast)(`Timeline deletion queued for reconnection: ${error.message}`, 'error');
        }
    } else (0, __hordeExtractPorts________.showToast)('Bridge is offline. Timeline deletion will sync on reconnection.', 'error');
}
async function flushBridgePendingTimelineDeletes() {
    const pending = await (0, __hordeExtractPorts________.HordeDB).get('worldBridgePendingTimelineDeletes') || {};
    const ledger = await loadBridgeLedger();
    for (const [key, entry] of Object.entries(pending)) {
        const [worldId, timelineId] = key.split('\0');
        try {
            const result = await (await (0, __hordeExtractPorts________.livingWorldFileRequest)('delete-timeline', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ worldId, timelineId, expectedRevision: entry.expectedRevision })
            })).json();
            ledger.timelines[key] = { revision: result.revision, fingerprint: null, deleted: true };
            delete pending[key];
        } catch (error) {
            if (!/changed in another browser/i.test(error.message || '')) throw error;
            const conflicts = await (0, __hordeExtractPorts________.HordeDB).get('worldBridgeConflicts') || {};
            conflicts[key] = { ...entry, reason: 'timeline_delete_conflict', savedAt: new Date().toISOString() };
            await (0, __hordeExtractPorts________.HordeDB).set('worldBridgeConflicts', conflicts);
            (0, __hordeExtractPorts________.state).worldBridgeConflicts = conflicts;
            delete pending[key];
            (0, __hordeExtractPorts________.showToast)(`Deletion of timeline ${timelineId} conflicted. Its local copy is in recovery storage.`, 'error');
        }
    }
    await (0, __hordeExtractPorts________.HordeDB).set('worldBridgePendingTimelineDeletes', pending);
    await storeBridgeLedger();
}
async function compressWorldShard(json) {
    const stream = new Blob([json], { type: 'application/json' }).stream()
        .pipeThrough(new CompressionStream('gzip'));
    const blob = await new Response(stream).blob();
    return { $hordeWorldShard: (0, __hordeExtractPorts________.WORLD_SHARD_FORMAT), blob };
}

async function decodeWorldShard(value) {
    if (!value || value.$hordeWorldShard !== (0, __hordeExtractPorts________.WORLD_SHARD_FORMAT)) {
        return HordeHumanPackage.storageDecode(value);
    }
    if (!(value.blob instanceof Blob) || typeof DecompressionStream === 'undefined') {
        throw new Error('Saved World timeline compression is unavailable or damaged. Update Horde Studio before opening this campaign.');
    }
    const reader = value.blob.stream().pipeThrough(new DecompressionStream('gzip')).getReader();
    const chunks = [];
    let bytes = 0;
    try {
        while (true) {
            const { value: chunk, done } = await reader.read();
            if (done) break;
            bytes += chunk.length;
            if (bytes > 1024 * 1024 * 1024) throw new Error('Saved World timeline exceeds the supported 1 GB decoded shard limit.');
            chunks.push(chunk);
        }
    } finally { reader.releaseLock(); }
    const parsed = JSON.parse(await new Blob(chunks).text());
    if (!isPlainObject(parsed)) throw new Error('Saved World timeline is damaged. Restore a verified backup.');
    return parsed;
}

function worldPersistenceManifest(world) {
    // Exclude media before cloning. Copying a large photo library and then
    // discarding it made every text turn pay for all World images again.
    const manifest = (0, __hordeExtractPorts________.safeJsonClone)({ ...world, mediaAssets: [] });
    if ((0, __hordeExtractPorts________.worldSchemaVersion)(world) >= (0, __hordeExtractPorts________.WORLD_SCHEMA_VERSION)) (0, __hordeExtractPorts________.ensureWorldDoorIds)(manifest);
    return manifest;
}

async function verifyWorldPersisted(world) {
    const storedWorlds = await (0, __hordeExtractPorts________.HordeDB).get('worlds');
    const stored = Array.isArray(storedWorlds)
        ? storedWorlds.find(candidate => candidate?.id === world?.id)
        : null;
    if (!stored || JSON.stringify(stored) !== JSON.stringify((0, __hordeExtractPorts________.worldPersistenceManifest)(world))) {
        throw new Error('The saved World could not be read back from device storage. Export it now and check browser storage permissions.');
    }
}

async function livingWorldFileServiceAvailable() {
    if (bridgeAvailabilityProbe) return bridgeAvailabilityProbe;
    if (Date.now() - (0, __hordeExtractPorts________.livingWorldFileCheckedAt) < 5000)
        return (0, __hordeExtractPorts________.livingWorldFileService) === true;
    __hordeExtractPorts________.livingWorldFileCheckedAt = Date.now();
    bridgeAvailabilityProbe = (async () => { try {
        const [listResponse, catalogResponse] = await Promise.all([
            fetch('/living-worlds/list', { cache: 'no-store' }),
            fetch('/living-worlds/catalog', { cache: 'no-store' })
        ]);
        if (!listResponse.ok || !catalogResponse.ok) {
            bridgeAvailabilityError = catalogResponse.status === 404
                ? 'The running Living World bridge is outdated (catalog endpoint missing). Restart Horde Studio with its launcher.'
                : `Living World bridge endpoints failed (list ${listResponse.status}, catalog ${catalogResponse.status}).`;
            return (__hordeExtractPorts________.livingWorldFileService = false);
        }
        const [list, catalog] = await Promise.all([listResponse.json(), catalogResponse.json()]);
        if (!Array.isArray(list.timelines) || !Array.isArray(catalog.worlds)
            || !Array.isArray(catalog.timelines)) {
            bridgeAvailabilityError = 'The running Living World bridge has an incompatible catalog response. Restart Horde Studio.';
            return (__hordeExtractPorts________.livingWorldFileService = false);
        }
        bridgeAvailabilityError = '';
        return (__hordeExtractPorts________.livingWorldFileService = true);
    } catch (error) {
        bridgeAvailabilityError = `Living World bridge could not be reached: ${error.message}`;
        return (__hordeExtractPorts________.livingWorldFileService = false);
    } })();
    try { return await bridgeAvailabilityProbe; }
    finally { bridgeAvailabilityProbe = null; }
}

async function livingWorldFileRequest(path, options = {}) {
    if (!await (0, __hordeExtractPorts________.livingWorldFileServiceAvailable)())
        throw new Error(bridgeAvailabilityError);
    const response = await fetch(`/living-worlds/${path}`, { cache: 'no-store', ...options });
    if (!response.ok) {
        let message = `Living World file request failed (${response.status}).`;
        try { message = (await response.json()).error || message; } catch {}
        throw new Error(message);
    }
    return response;
}

function livingWorldFileWorld(world, timelineId) {
    // Media is stored separately and may contain non-JSON values. Strip it
    // before cloning, just as worldPersistenceManifest does for IndexedDB.
    const copy = (0, __hordeExtractPorts________.safeJsonClone)({ ...world, mediaAssets: [] });
    const excluded = new Set((copy.locations || [])
        .filter(location => location?.sessionOrigin && location.sessionOrigin !== timelineId)
        .map(location => String(location.id || '').toLowerCase()));
    const excludedNames = new Set((copy.locations || [])
        .filter(location => excluded.has(String(location.id || '').toLowerCase()))
        .map(location => String(location.name || '').toLowerCase()));
    copy.locations = (copy.locations || []).filter(location =>
        !location?.sessionOrigin || location.sessionOrigin === timelineId);
    copy.entities = (copy.entities || []).filter(entity =>
        !entity?.sessionOrigin || entity.sessionOrigin === timelineId);
    copy.locations.forEach(location => {
        location.exits = (Array.isArray(location.exits) ? location.exits : []).filter(exit => {
            const target = String((0, __hordeExtractPorts________.getExitTargetName)(exit) || '').toLowerCase();
            return !excluded.has(target) && !excludedNames.has(target);
        });
    });
    return copy;
}

async function writeLivingWorldFile(world, timeline, { required = false } = {}) {
    if (!world || !timeline) return false;
    if (!await (0, __hordeExtractPorts________.livingWorldFileServiceAvailable)()) {
        if (required) throw new Error('The local Living World file service is unavailable.');
        return false;
    }
    const key = `${world.id}\0${timeline.id}`;
    // Capture the committed state now. Later turns may mutate the live objects.
    const timelineCopy = (0, __hordeExtractPorts________.safeJsonClone)(timeline);
    const payloadWorld = (0, __hordeExtractPorts________.livingWorldFileWorld)(world, timeline.id);
    const previous = (0, __hordeExtractPorts________.livingWorldFileWrites).get(key) || Promise.resolve();
    const current = previous.catch(() => {}).then(async () => {
        await saveLivingWorldDefinition(world, { required: true });
        const ledger = await loadBridgeLedger();
        const payload = JSON.stringify({ world: payloadWorld, timeline: timelineCopy,
            expectedRevision: ledger.timelines[key]?.revision || null });
        const response = await (0, __hordeExtractPorts________.livingWorldFileRequest)('save', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload
        });
        const result = await response.json();
        ledger.timelines[key] = { revision: result.revision,
            fingerprint: await bridgeFingerprint({ world: payloadWorld, timeline: timelineCopy }) };
        await storeBridgeLedger();
        return result;
    });
    (0, __hordeExtractPorts________.livingWorldFileWrites).set(key, current);
    try {
        await current;
        return true;
    } catch (error) {
        console.error('Living World file save failed:', error);
        if (required) throw error;
        if (Date.now() - (0, __hordeExtractPorts________.livingWorldFileWarningAt) > 5000) {
            __hordeExtractPorts________.livingWorldFileWarningAt = Date.now();
            (0, __hordeExtractPorts________.showToast)(`Timeline saved in browser, but its .liv_world file was not updated: ${error.message}`, 'error');
        }
        return false;
    } finally {
        if ((0, __hordeExtractPorts________.livingWorldFileWrites).get(key) === current) (0, __hordeExtractPorts________.livingWorldFileWrites).delete(key);
    }
}

async function migrateMissingLivingWorldFiles() {
    if (!await (0, __hordeExtractPorts________.livingWorldFileServiceAvailable)()) return;
    try {
        await Promise.all([(0, __hordeExtractPorts________.saveStateInFlight), (0, __hordeExtractPorts________.worldSaveInFlight)].filter(Boolean));
        const files = (await (await (0, __hordeExtractPorts________.livingWorldFileRequest)('list')).json()).timelines;
        if (files.some(item => item.error)) {
            (0, __hordeExtractPorts________.showToast)('A damaged .liv_world file needs review; automatic file migration was skipped.', 'error');
            return;
        }
        const existing = new Set(files.map(item => `${item.worldId}\0${item.timelineId}`));
        for (const world of (0, __hordeExtractPorts________.state).worlds || []) {
            for (const timeline of (0, __hordeExtractPorts________.state).worldInstances?.[world.id]?.sessions || []) {
                if (existing.has(`${world.id}\0${timeline.id}`)) continue;
                await (0, __hordeExtractPorts________.writeLivingWorldFile)(world, timeline);
            }
        }
    } catch (error) {
        console.error('Living World file migration failed:', error);
        (0, __hordeExtractPorts________.showToast)(`Living World file migration failed: ${error.message}`, 'error');
    }
}

async function reconcileLivingWorldBridge() {
    if (!await (0, __hordeExtractPorts________.livingWorldFileServiceAvailable)()) {
        if (/outdated|incompatible/.test(bridgeAvailabilityError)) throw new Error(bridgeAvailabilityError);
        return false;
    }
    const reconcileErrors = [];
    const recordReconcileError = (worldId, error) => {
        reconcileErrors.push({ worldId: worldId || null, message: error?.message || String(error), savedAt: new Date().toISOString() });
    };
    try { await flushBridgePendingDeletes(); } catch (error) { recordReconcileError(null, error); }
    try { await flushBridgePendingTimelineDeletes(); } catch (error) { recordReconcileError(null, error); }
    const ledger = await loadBridgeLedger();
    const catalog = await (await (0, __hordeExtractPorts________.livingWorldFileRequest)('catalog')).json();
    if (!Array.isArray(catalog.worlds) || !Array.isArray(catalog.timelines))
        throw new Error('The Living World bridge catalog is damaged.');
    const deletedTimelines = new Map((catalog.deletedTimelines || []).map(entry =>
        [`${entry.worldId}\0${entry.timelineId}`, entry]));
    const remoteIds = new Set(catalog.worlds.map(entry => entry.worldId));
    const preexistingIds = new Set((0, __hordeExtractPorts________.state).worldBridgePreexistingWorldIds || []);
    const remoteTimelines = new Map();
    for (const entry of catalog.timelines) {
        if (entry.error) { recordReconcileError(entry.worldId, new Error(`Damaged .liv_world file ${entry.file}: ${entry.error}`)); continue; }
        const key = `${entry.worldId}\0${entry.timelineId}`;
        remoteTimelines.set(key, entry);
    }
    let changed = false;
    const cloneLocal = async (world, reason) => {
        // Do not mint a second copy when an identical divergent version is
        // already preserved as a conflict copy.
        const localInstance = (0, __hordeExtractPorts________.state).worldInstances?.[world.id];
        const localMark = await bridgeFingerprint({ world, instance: localInstance || null });
        for (const existing of (0, __hordeExtractPorts________.state).worlds) {
            if (existing.id === world.id || !String(existing.name || '').endsWith(' (local conflict copy)')) continue;
            if (await bridgeFingerprint({ world: { ...existing, id: world.id },
                instance: (0, __hordeExtractPorts________.state).worldInstances?.[existing.id] || null }) === localMark) return;
        }
        // A previous reconcile may already have uploaded this divergent
        // version as a conflict copy while this tab still holds the stale
        // local state. Do not mint a second copy of it.
        for (const remote of catalog.worlds) {
            if (remote.deleted || !remote.world || remote.worldId === world.id
                || !String(remote.world.name || '').endsWith(' (local conflict copy)')) continue;
            if (await bridgeFingerprint({ world: { ...remote.world, id: world.id }, instance: null })
                === await bridgeFingerprint({ world, instance: null })) return;
        }
        const copy = (0, __hordeExtractPorts________.safeJsonClone)(world);
        copy.id = `world_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
        copy.name = `${copy.name} (local conflict copy)`;
        if (localInstance) (0, __hordeExtractPorts________.state).worldInstances[copy.id] =
            (0, __hordeExtractPorts________.safeJsonClone)(localInstance);
        (0, __hordeExtractPorts________.state).worlds.push(copy);
        changed = true;
        (0, __hordeExtractPorts________.showToast)(`${world.name}: ${reason}. Local changes were kept as a separate World.`, 'error');
    };
    for (const remote of catalog.worlds) {
     let id = remote.worldId;
     try {
        const index = (0, __hordeExtractPorts________.state).worlds.findIndex(world => world.id === id);
        const local = index < 0 ? null : (0, __hordeExtractPorts________.state).worlds[index];
        const stamp = ledger.definitions[id];
        const localFingerprint = local ? await bridgeFingerprint(local) : null;
        if (remote.deleted) {
            if (local) {
                if ((!stamp && preexistingIds.has(id))
                    || (stamp && localFingerprint !== stamp.fingerprint)) {
                    const conflicts = await (0, __hordeExtractPorts________.HordeDB).get('worldBridgeConflicts') || {};
                    conflicts[id] = { world: local, instance: (0, __hordeExtractPorts________.state).worldInstances?.[id],
                        reason: 'deleted_on_bridge', savedAt: new Date().toISOString() };
                    await (0, __hordeExtractPorts________.HordeDB).set('worldBridgeConflicts', conflicts);
                    (0, __hordeExtractPorts________.state).worldBridgeConflicts = conflicts;
                    (0, __hordeExtractPorts________.showToast)(`${local.name} was deleted on the bridge. Its different browser copy was retained in recovery storage.`, 'error');
                }
                (0, __hordeExtractPorts________.state).worlds.splice(index, 1);
                delete (0, __hordeExtractPorts________.state).worldInstances[id];
                changed = true;
            }
            ledger.definitions[id] = { revision: remote.revision, fingerprint: null, deleted: true };
            continue;
        }
        if (!remote.world || remote.world.id !== id) throw new Error(`Invalid bridge World ${id}.`);
        const remoteFingerprint = await bridgeFingerprint(remote.world);
        const entries = catalog.timelines.filter(item => item.worldId === id);
        // Skip worlds whose definition and every timeline are unchanged
        // since the last sync (ledger revision + local fingerprint match).
        // This avoids reloading every .liv_world file on each reconcile.
        const preSessions = (0, __hordeExtractPorts________.state).worldInstances?.[id]?.sessions || [];
        let unchanged = !!local && !!stamp && localFingerprint === stamp.fingerprint
            && remote.revision === stamp.revision && preSessions.length === entries.length
            && ![...deletedTimelines.keys()].some(key => key.startsWith(`${id}\0`));
        if (unchanged) for (const entry of entries) {
            const key = `${id}\0${entry.timelineId}`;
            const saved = preSessions.find(session => session.id === entry.timelineId);
            const prior = ledger.timelines[key];
            if (!saved || !prior || prior.revision !== entry.revision
                || await bridgeFingerprint({ world: (0, __hordeExtractPorts________.livingWorldFileWorld)(local, saved.id), timeline: saved }) !== prior.fingerprint) {
                unchanged = false; break;
            }
        }
        if (unchanged) continue;
        const loadedEntries = new Map();
        for (const entry of entries) {
            const query = new URLSearchParams({ worldId: id, timelineId: entry.timelineId });
            loadedEntries.set(entry.timelineId,
                await (await (0, __hordeExtractPorts________.livingWorldFileRequest)(`load?${query}`)).json());
        }
        const localSessions = (0, __hordeExtractPorts________.state).worldInstances?.[id]?.sessions || [];
        let divergent = !!local && localFingerprint !== remoteFingerprint
            && ((!stamp && preexistingIds.has(id))
                || (stamp && localFingerprint !== stamp.fingerprint));
        for (const session of localSessions) {
            const key = `${id}\0${session.id}`;
            if (!deletedTimelines.has(key)) continue;
            const prior = ledger.timelines[key];
            const fingerprint = await bridgeFingerprint({
                world: (0, __hordeExtractPorts________.livingWorldFileWorld)(local, session.id), timeline: session });
            if (!prior || (prior.fingerprint && fingerprint !== prior.fingerprint)) divergent = true;
        }
        for (const entry of entries) {
            const key = `${id}\0${entry.timelineId}`;
            const saved = localSessions.find(session => session.id === entry.timelineId);
            if (!saved) changed = true;
            const prior = ledger.timelines[key];
            if (saved) {
                const fingerprint = await bridgeFingerprint({
                    world: (0, __hordeExtractPorts________.livingWorldFileWorld)(local, saved.id), timeline: saved });
                const remotePayload = loadedEntries.get(entry.timelineId);
                const remotePayloadFingerprint = await bridgeFingerprint({
                    world: remotePayload.world, timeline: remotePayload.timeline });
                if (fingerprint !== remotePayloadFingerprint
                    && (!prior || fingerprint !== prior.fingerprint)) divergent = true;
                if (fingerprint !== remotePayloadFingerprint) changed = true;
            }
        }
        if (divergent) await cloneLocal(local, 'another browser has a different version');
        if (index >= 0) (0, __hordeExtractPorts________.state).worlds[index] = remote.world;
        else (0, __hordeExtractPorts________.state).worlds.push(remote.world);
        changed ||= !local || localFingerprint !== remoteFingerprint;
        const sessions = [];
        for (const entry of entries) {
            const key = `${id}\0${entry.timelineId}`;
            const loaded = loadedEntries.get(entry.timelineId);
            sessions.push(loaded.timeline);
            ledger.timelines[key] = { revision: entry.revision,
                fingerprint: await bridgeFingerprint({ world: loaded.world, timeline: loaded.timeline }) };
        }
        const priorInstance = (0, __hordeExtractPorts________.state).worldInstances?.[id] || {};
        // Preserve local sessions the (possibly stale) catalog does not list
        // yet: a concurrent writeLivingWorldFile may have recorded the
        // ledger entry after this reconcile fetched the catalog. Only
        // ledger entries explicitly marked deleted may drop a local session.
        const extra = localSessions.filter(session => !remoteTimelines.has(`${id}\0${session.id}`)
            && !ledger.timelines[`${id}\0${session.id}`]?.deleted
            && !deletedTimelines.has(`${id}\0${session.id}`));
        (0, __hordeExtractPorts________.state).worldInstances[id] = { ...priorInstance,
            sessions: [...sessions, ...extra], activeSessionId:
                [...sessions, ...extra].some(session => session.id === priorInstance.activeSessionId)
                    ? priorInstance.activeSessionId : sessions[0]?.id || extra[0]?.id || null };
        if (entries.length !== localSessions.length) changed = true;
        ledger.definitions[id] = { revision: remote.revision, fingerprint: remoteFingerprint };
        for (const [key, tombstone] of deletedTimelines)
            if (key.startsWith(`${id}\0`)) ledger.timelines[key] = {
                revision: tombstone.revision, fingerprint: null, deleted: true };
        for (const timeline of extra)
            await (0, __hordeExtractPorts________.writeLivingWorldFile)(remote.world, timeline, { required: true });
     } catch (error) { recordReconcileError(id, error); }
    }
    for (const world of (0, __hordeExtractPorts________.state).worlds) {
     try {
        if (remoteIds.has(world.id)) continue;
        // Do not drop ledger revisions before the upload succeeds: a
        // rejected definition save must stay retryable with its old
        // expectedRevision instead of losing the revision guard.
        await saveLivingWorldDefinition(world, { required: true });
        for (const timeline of (0, __hordeExtractPorts________.state).worldInstances?.[world.id]?.sessions || [])
            await (0, __hordeExtractPorts________.writeLivingWorldFile)(world, timeline, { required: true });
     } catch (error) { recordReconcileError(world.id, error); }
    }
    if ((0, __hordeExtractPorts________.state).activeWorldId
        && !(0, __hordeExtractPorts________.state).worlds.some(world =>
            world.id === (0, __hordeExtractPorts________.state).activeWorldId)) {
        (0, __hordeExtractPorts________.state).activeWorldId = null;
        changed = true;
    }
    await storeBridgeLedger();
    if (reconcileErrors.length) {
        await (0, __hordeExtractPorts________.HordeDB).set('worldBridgeReconcileErrors',
            reconcileErrors.slice(-20));
        (0, __hordeExtractPorts________.showToast)(
            `Bridge sync finished with ${reconcileErrors.length} error(s) on unrelated Worlds; see worldBridgeReconcileErrors.`, 'error');
    }
    if (changed) {
        __hordeExtractPorts________.worldMediaDirty = true;
        await (0, __hordeExtractPorts________.saveState)({ allWorldInstances: true, replaceWorldLibrary: true });
    }
    return true;
}

function worldRecordsForPersistence(savingWorldMedia, {
    allInstances = false, includeActiveInstance = true, instanceIdsToSave = [],
    captureMissingWorlds = true, prepared = null
} = {}) {
    // World media stays in a separate record and is rewritten only after
    // an asset edit. Timeline saves may then avoid unrelated app records.
    // Background embeddings, model diagnostics, settings saves and even the
    // first v1→v2 migration may run while a turn is awaiting narration. They
    // must see the last committed World, not a half-applied player action.
    const pendingTurn = prepared ? null : (0, __hordeExtractPorts________.worldTurnPersistenceFence)?.committing
        ? null : (0, __hordeExtractPorts________.worldTurnPersistenceFence);
    const worldSource = prepared ? ((0, __hordeExtractPorts________.state).worlds || []).map(world =>
        world.id === prepared.worldId ? prepared.world : world) : ((0, __hordeExtractPorts________.state).worlds || []);
    const storedWorlds = worldSource.map(world =>
        pendingTurn?.worldId === world.id ? pendingTurn.worldManifest
            : (0, __hordeExtractPorts________.worldPersistenceManifest)(prepared ? (0, __hordeExtractPorts________.safeJsonClone)(world) : world));
    const visibleWorldIds = new Set(storedWorlds.map(world => world.id));
    const recovery = isPlainObject((0, __hordeExtractPorts________.state).worldRecoverySnapshots)
        ? prepared ? (0, __hordeExtractPorts________.safeJsonClone)((0, __hordeExtractPorts________.state).worldRecoverySnapshots) : (0, __hordeExtractPorts________.state).worldRecoverySnapshots : {};
    if (captureMissingWorlds) (0, __hordeExtractPorts________.lastPersistedWorldManifests).forEach(previous => {
        if (!isPlainObject(previous) || !previous.id || visibleWorldIds.has(previous.id)) return;
        recovery[previous.id] = {
            capturedAt: new Date().toISOString(),
            reason: 'World was absent from a later save',
            world: (0, __hordeExtractPorts________.safeJsonClone)(previous)
        };
    });
    const recoverySnapshots = Object.fromEntries(
        Object.entries(recovery)
            .sort((a, b) => String(b[1]?.capturedAt || '').localeCompare(String(a[1]?.capturedAt || '')))
            .slice(0, 30)
    );
    if (!prepared) (0, __hordeExtractPorts________.state).worldRecoverySnapshots = recoverySnapshots;
    const liveInstances = prepared
        ? { ...((0, __hordeExtractPorts________.state).worldInstances || {}), [prepared.worldId]: prepared.instance }
        : isPlainObject((0, __hordeExtractPorts________.state).worldInstances) ? (0, __hordeExtractPorts________.state).worldInstances : {};
    const instances = pendingTurn?.worldId && Object.hasOwn(liveInstances, pendingTurn.worldId)
        ? { ...liveInstances, [pendingTurn.worldId]: pendingTurn.instance }
        : liveInstances;
    const instanceIds = Object.keys(instances);
    const previousIds = (0, __hordeExtractPorts________.persistedWorldInstanceIds);
    const legacyMode = previousIds === null && (0, __hordeExtractPorts________.worldMigrationDeferred);
    const migrate = previousIds === null && !(0, __hordeExtractPorts________.worldMigrationDeferred);
    const changedIds = new Set(legacyMode ? [] : allInstances || migrate ? instanceIds : [
        ...instanceIds.filter(id => !previousIds.has(id)),
        ...instanceIdsToSave.filter(id => Object.hasOwn(instances, id)),
        ...(includeActiveInstance && (0, __hordeExtractPorts________.state).activeWorldId && Object.hasOwn(instances, (0, __hordeExtractPorts________.state).activeWorldId)
            ? [(0, __hordeExtractPorts________.state).activeWorldId] : [])
    ]);
    const records = {
        worlds: storedWorlds,
        worldRecoverySnapshots: recoverySnapshots,
        activeWorldId: (0, __hordeExtractPorts________.state).activeWorldId
    };
    if (legacyMode) {
        // If the first sharding transaction could not fit beside the legacy
        // record, continue saving complete timelines in the old format until
        // the next restart instead of silently dropping turns.
        records.worldInstances = instances;
    } else records.worldInstanceIndex = instanceIds;
    // The first v2 save atomically writes every shard, the index, and an empty
    // legacy record. A failed transaction leaves the complete v1 map intact.
    if (migrate) records.worldInstances = {};
    changedIds.forEach(id => { records[`worldInstance:${id}`] = instances[id]; });
    (0, __hordeExtractPorts________.pendingWorldSnapshotBackups).forEach((backup, key) => { records[key] = backup; });
    if (previousIds) previousIds.forEach(id => {
        if (!Object.hasOwn(instances, id)) records[`worldInstance:${id}`] = null;
    });
    if (savingWorldMedia) {
        records.worldMediaAssets = Object.fromEntries(worldSource.map(world => [
            world.id,
            (0, __hordeExtractPorts________.safeJsonClone)(Array.isArray(world.mediaAssets) ? world.mediaAssets : [])
        ]));
        __hordeExtractPorts________.worldMediaDirty = false;
    }
    return { records, storedWorlds, instanceIds, recoverySnapshots, instances };
}

async function loadPersistedWorldInstances() {
    __hordeExtractPorts________.worldMigrationDeferred = false;
    const index = await (0, __hordeExtractPorts________.HordeDB).get('worldInstanceIndex');
    if (index == null) {
        __hordeExtractPorts________.persistedWorldInstanceIds = null;
        const legacy = await (0, __hordeExtractPorts________.HordeDB).get('worldInstances');
        if (legacy != null && !isPlainObject(legacy)) throw new Error('Saved World timelines are damaged. Restore a verified backup.');
        return legacy || {};
    }
    if (!Array.isArray(index) || index.length > 10000 || new Set(index).size !== index.length
        || index.some(id => typeof id !== 'string' || !id || id.length > 160
            || ['__proto__', 'prototype', 'constructor'].includes(id))) {
        throw new Error('Saved World timeline index is damaged. Restore a verified backup.');
    }
    const shards = await Promise.all(index.map(id => (0, __hordeExtractPorts________.HordeDB).get(`worldInstance:${id}`)));
    if (shards.some(instance => !isPlainObject(instance))) {
        throw new Error('A saved World timeline is missing or damaged. Restore a verified backup.');
    }
    __hordeExtractPorts________.persistedWorldInstanceIds = new Set(index);
    return Object.fromEntries(index.map((id, indexNumber) => [id, shards[indexNumber]]));
}

async function commitWorldMigrationAware(records, { legacyInstances = (0, __hordeExtractPorts________.state).worldInstances } = {}) {
    try {
        await (0, __hordeExtractPorts________.HordeDB).setMultiple(records, { managedRetry: true });
        for (const key of (0, __hordeExtractPorts________.pendingWorldSnapshotBackups).keys()) {
            if (Object.hasOwn(records, key)) (0, __hordeExtractPorts________.pendingWorldSnapshotBackups).delete(key);
        }
        return !(0, __hordeExtractPorts________.worldMigrationDeferred);
    } catch (error) {
        const quota = error?.name === 'QuotaExceededError' || /quota/i.test(error?.message || '');
        if ((0, __hordeExtractPorts________.persistedWorldInstanceIds) !== null || !Object.hasOwn(records, 'worldInstanceIndex') || !quota) throw error;
        // The failed transaction was atomic. A second, complete legacy save
        // preserves this turn while keeping older builds from seeing an
        // incomplete shard index. It may still fail if storage is truly full.
        const legacyRecords = Object.fromEntries(Object.entries(records).filter(([key]) =>
            key !== 'worldInstanceIndex' && !key.startsWith('worldInstance:')));
        legacyRecords.worldInstances = legacyInstances;
        await (0, __hordeExtractPorts________.HordeDB).setMultiple(legacyRecords, { managedRetry: true });
        for (const key of (0, __hordeExtractPorts________.pendingWorldSnapshotBackups).keys()) {
            if (Object.hasOwn(legacyRecords, key)) (0, __hordeExtractPorts________.pendingWorldSnapshotBackups).delete(key);
        }
        __hordeExtractPorts________.worldMigrationDeferred = true;
        if (!(0, __hordeExtractPorts________.worldMigrationNoticeShown)) {
            __hordeExtractPorts________.worldMigrationNoticeShown = true;
            (0, __hordeExtractPorts________.showToast)('World changes saved, but timeline optimization needs more browser storage. Export a backup, free space, then reload to retry.', 'error');
        }
        return false;
    }
}

async function persistWorldStateSnapshot({ includeActiveInstance = true, requestedWorldIds = [] } = {}) {
    const savingWorldMedia = (0, __hordeExtractPorts________.worldMediaDirty);
    try {
        if ((0, __hordeExtractPorts________.saveStateInFlight)) await (0, __hordeExtractPorts________.saveStateInFlight);
        // A World turn should not serialize every unrelated campaign. A full
        // app save above still flushes all shards for uncommon global edits.
        const snapshot = (0, __hordeExtractPorts________.worldRecordsForPersistence)(savingWorldMedia, {
            includeActiveInstance, instanceIdsToSave: requestedWorldIds
        });
        const migrated = await (0, __hordeExtractPorts________.commitWorldMigrationAware)(snapshot.records);
        __hordeExtractPorts________.lastPersistedWorldManifests = (0, __hordeExtractPorts________.safeJsonClone)(snapshot.storedWorlds);
        if (migrated) __hordeExtractPorts________.persistedWorldInstanceIds = new Set(snapshot.instanceIds);
        if (!(0, __hordeExtractPorts________.worldTurnPersistenceFence)) {
            const ids = new Set([...requestedWorldIds,
                ...(includeActiveInstance && (0, __hordeExtractPorts________.state).activeWorldId ? [(0, __hordeExtractPorts________.state).activeWorldId] : [])]);
            for (const id of ids) {
                const world = (0, __hordeExtractPorts________.state).worlds.find(item => item.id === id);
                const instance = (0, __hordeExtractPorts________.state).worldInstances?.[id];
                const timeline = instance?.sessions?.find(item => item.id === instance.activeSessionId);
                // required: a failed bridge write must throw here so the
                // catch below re-queues the request and reports it, instead
                // of silently returning success while only IndexedDB moved.
                // Local storage was already committed above, so the change
                // is retained and retried by the next saveWorldsState call.
                if (world && timeline) await (0, __hordeExtractPorts________.writeLivingWorldFile)(world, timeline, { required: true });
            }
        }
    } catch (err) {
        if (savingWorldMedia) __hordeExtractPorts________.worldMediaDirty = true;
        if (err?.code === 'STATE_CONFLICT') {
            if (!(0, __hordeExtractPorts________.HordeDB).conflictNotified) (0, __hordeExtractPorts________.showToast)(err.message, 'error');
            (0, __hordeExtractPorts________.HordeDB).conflictNotified = true;
        } else if (err?.name === 'QuotaExceededError' || /quota/i.test(err?.message || '')) {
            (0, __hordeExtractPorts________.showToast)('⚠️ Storage FULL — World changes are NOT being saved. Export a backup now.', 'error');
        } else {
            (0, __hordeExtractPorts________.showToast)('World save failed: ' + (err.message || err), 'error');
        }
        console.error('saveWorldsState failed:', err);
        throw err;
    }
}

async function persistPreparedWorldTurn(world, sess, workingState) {
    const expectedVersion = Number(sess.worldStateVersion) || 0;
    const committed = await workingState.commit(async candidate => {
        if ((0, __hordeExtractPorts________.saveStateInFlight)) await (0, __hordeExtractPorts________.saveStateInFlight);
        if ((0, __hordeExtractPorts________.worldSaveInFlight)) await (0, __hordeExtractPorts________.worldSaveInFlight);
        if ((Number(sess.worldStateVersion) || 0) !== expectedVersion)
            throw new Error('stale_working_state');
        const liveInstance = (0, __hordeExtractPorts________.state).worldInstances[world.id];
        if (!liveInstance || !Array.isArray(liveInstance.sessions))
            throw new Error('missing_world_instance');
        const sessionIndex = liveInstance.sessions.findIndex(item => item.id === sess.id);
        if (sessionIndex < 0) throw new Error('missing_world_session');
        const preparedInstance = (0, __hordeExtractPorts________.safeJsonClone)(liveInstance);
        preparedInstance.sessions[sessionIndex] = candidate.session;
        const snapshot = (0, __hordeExtractPorts________.worldRecordsForPersistence)(false, {
            includeActiveInstance: false, instanceIdsToSave: [world.id],
            prepared: { worldId: world.id, world: candidate.world, instance: preparedInstance }
        });
        const migrated = await (0, __hordeExtractPorts________.commitWorldMigrationAware)(snapshot.records, {
            legacyInstances: snapshot.instances
        });
        __hordeExtractPorts________.lastPersistedWorldManifests = (0, __hordeExtractPorts________.safeJsonClone)(snapshot.storedWorlds);
        if (migrated) __hordeExtractPorts________.persistedWorldInstanceIds = new Set(snapshot.instanceIds);
        (0, __hordeExtractPorts________.state).worldRecoverySnapshots = snapshot.recoverySnapshots;
    }, expectedVersion).catch(error => {
        error.code ||= 'WORLD_TURN_PERSISTENCE_FAILED';
        throw error;
    });
    await (0, __hordeExtractPorts________.writeLivingWorldFile)(world, sess);
    return committed;
}

async function saveWorldsState({ worldId = null } = {}) {
    if (worldId) (0, __hordeExtractPorts________.worldSaveRequestedIds).add(String(worldId));
    else __hordeExtractPorts________.worldSaveActiveRequested = true;
    __hordeExtractPorts________.worldSaveQueued = true;
    // Wait out any in-flight flight, then re-check the queue: a request
    // registered while the previous flight was exiting (after its do/while
    // re-check, before worldSaveInFlight was cleared) must start a new
    // flight instead of returning the already-finished promise and being
    // silently dropped. On failure the flight re-queues its request and
    // the error propagates; the next explicit call retries it.
    while (true) {
        if ((0, __hordeExtractPorts________.worldSaveInFlight)) {
            try { await (0, __hordeExtractPorts________.worldSaveInFlight); }
            catch (error) { throw error; } // flight already re-queued its request; do not retry in a loop
            if (!(0, __hordeExtractPorts________.worldSaveQueued)) return;
            continue;
        }
        if (!(0, __hordeExtractPorts________.worldSaveQueued)) return;
        __hordeExtractPorts________.worldSaveInFlight = (async () => {
            do {
                __hordeExtractPorts________.worldSaveQueued = false;
                const includeActiveInstance = (0, __hordeExtractPorts________.worldSaveActiveRequested);
                const requestedWorldIds = [...(0, __hordeExtractPorts________.worldSaveRequestedIds)];
                __hordeExtractPorts________.worldSaveActiveRequested = false;
                __hordeExtractPorts________.worldSaveRequestedIds = new Set();
                try {
                    await (0, __hordeExtractPorts________.persistWorldStateSnapshot)({ includeActiveInstance, requestedWorldIds });
                } catch (error) {
                    __hordeExtractPorts________.worldSaveActiveRequested ||= includeActiveInstance;
                    requestedWorldIds.forEach(id => (0, __hordeExtractPorts________.worldSaveRequestedIds).add(id));
                    __hordeExtractPorts________.worldSaveQueued = true;
                    throw error;
                }
            } while ((0, __hordeExtractPorts________.worldSaveQueued));
        })();
        try {
            await (0, __hordeExtractPorts________.worldSaveInFlight);
        } catch (error) {
            __hordeExtractPorts________.worldSaveInFlight = null;
            throw error;
        }
        __hordeExtractPorts________.worldSaveInFlight = null;
    }
}

function normalizeWorldPresentation(world) {
    if (!world || typeof world !== 'object') return null;
    const raw = isPlainObject(world.presentation) ? world.presentation : {};
    const mode = raw.mode === 'visual_novel' ? 'cinematic'
        : (['classic', 'cinematic'].includes(raw.mode) ? raw.mode : 'classic');
    // Preserve the object identity. World Studio controls keep a live reference
    // to this object while helpers such as worldMediaSummary() normalize it.
    // Replacing the object on every read orphaned those controls: a checked
    // toggle or generated map skin was written into the old object and then
    // silently disappeared on save/re-open.
    Object.assign(raw, {
        version: 1,
        enabled: raw.enabled === true,
        mode,
        playerCanOverride: raw.playerCanOverride !== false,
        artStyle: String(raw.artStyle || 'cinematic').slice(0, 80),
        artDirection: String(raw.artDirection || '').slice(0, 4000),
        accent: (0, __hordeExtractPorts________.cssColor)(raw.accent, '#E63946'),
        panelOpacity: livingClamp(raw.panelOpacity == null ? 88 : raw.panelOpacity, 35, 100),
        backgroundDim: livingClamp(raw.backgroundDim == null ? 68 : raw.backgroundDim, 0, 95),
        mapSkinAssetId: String(raw.mapSkinAssetId || '').slice(0, 160),
        imageProvider: ['inherit', 'openrouter', 'gptproto', 'nanogpt', 'horde', 'fal'].includes(raw.imageProvider) ? raw.imageProvider : 'inherit',
        imageModel: String(raw.imageModel || 'google/gemini-3.1-flash-lite-image').slice(0, 500)
    });
    world.presentation = raw;
    if (!Array.isArray(world.mediaAssets)) world.mediaAssets = [];
    world.mediaAssets = world.mediaAssets.filter(asset => isPlainObject(asset)
        && typeof asset.id === 'string' && typeof asset.data === 'string').slice(0, (0, __hordeExtractPorts________.WORLD_MEDIA_ASSET_LIMIT));
    return raw;
}
return { compressWorldShard, decodeWorldShard, worldPersistenceManifest, verifyWorldPersisted, livingWorldFileServiceAvailable, livingWorldFileRequest, livingWorldFileWorld, writeLivingWorldFile, saveLivingWorldDefinition, deleteLivingWorldBridgeWorld, deleteLivingWorldBridgeTimeline, migrateMissingLivingWorldFiles, reconcileLivingWorldBridge, worldRecordsForPersistence, loadPersistedWorldInstances, commitWorldMigrationAware, persistWorldStateSnapshot, persistPreparedWorldTurn, saveWorldsState, normalizeWorldPresentation };
}
__hordeExtractRoot________.HordeWorldPersistence = { create };
})(globalThis);
