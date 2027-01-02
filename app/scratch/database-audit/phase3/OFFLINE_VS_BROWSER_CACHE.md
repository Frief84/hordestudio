# Browser Cache vs True Offline Operation

The target architecture demotes IndexedDB to an offline cache
(`../SHARED_PERSISTENCE_ARCHITECTURE.md` §1.3, §3). "Offline cache"
and "offline operation" are different claims. Conflating them is the
most likely way the migration appears to work while losing data.

## 1. What the cache is (after migration)

- A **bounded, per-campaign, revision-invalidated** copy of data the
  browser needs to render without the bridge: the active world
  instance, recent chat session, world definition manifests.
- It is a **cache, not a second authority**. One authority per datum
  (MIG-01) is the invariant; the cache may be stale, evicted, or
  deleted without losing data.
- Entries are validated against the store's monotonic revision on
  load. A revision mismatch discards the entry; the browser loads
  from the store (OFF-04). Merging cache and store data is forbidden.
- Pure caches (`embedding_cache`, `pipKnowledgeEmbeddings`,
  `labsDiagnostics`) remain regenerable and are never migrated as
  authorities (DOM-10).
- The localStorage settings mirror (`horde_settings_mirror_v1`) is a
  recovery copy of `globalSettings`, not a store. It retires after
  two clean restarts once the shared store is authoritative
  (roadmap Phase 5). Until then it exists because IndexedDB quota
  failure must not make an installation unopenable.

## 2. What true offline operation would mean

Offline operation means the app remains fully usable with the bridge
unreachable: edits are made, queued durably, and merged when the
bridge returns — without losing or silently overwriting other
clients' work.

The current code has **partial** precedents, not a system:

- `worldBridgePendingDeletes` / `worldBridgePendingTimelineDeletes`:
  delete operations queue while the bridge is down and retry
  (`worlds/app/persistence.js`). This is a queue for *deletes*, not
  for arbitrary turn commits.
- The offline-queue precedent is named in the architecture report
  (§4) precisely because it is the only queue that exists.
- The simulation hot loop runs in the browser today, so a closed tab
  stops the world regardless of storage. Device-independent
  simulation is a separate track (roadmap Phase 10,
  `../SERVER_SIDE_SIMULATION_FEASIBILITY.md`), not a storage
  consequence.

## 3. What offline sync would require (and why it is out of scope)

True offline sync between devices would need, at minimum:

1. **Durable local outbox** with idempotency keys for every mutation
   (not just deletes), surviving reload and crash.
2. **Conflict semantics** for concurrent edits to the same record:
   revision checks detect the conflict, but *resolving* it (merge,
   last-writer-wins, manual pick) is a product decision, not a
   storage default. Today's `worldBridgeConflicts` recovery-copy
   behaviour is a precedent for surfacing, not for merging.
3. **Ordering** guarantees between queued operations on the same
   entity, and replay that applies each operation exactly once.
4. **Presence/authority** rules: which client may commit a turn
   while the host is offline (multiplayer host authority today lives
   in the host browser).

None of this is in the target architecture. The roadmap Phase 5+
risk entry "Bridge down on phone/tablet" is mitigated by cache +
delta queue + sync on reconnect for *pending deletes and simple
writes*; cross-device conflict-free sync is explicitly **not**
promised (OFF-03). Server-side simulation (Phase 10) is likewise a
separate track whose entry condition is Phases 5–8 stability.

## 4. Acceptance consequences

- Cache behaviour is testable today: BID-01..06 pin IDB shard,
  media, revision-guard and abort semantics that the cache must keep.
- OFF-02 (queue + ordered, exactly-once replay) and OFF-04 (stale
  cache discarded) are PENDING: they need a bridge-down browser
  harness that does not exist yet. They must not be marked passed by
  analogy to the delete queue.
- No test in Phase 3 gates on offline sync. If a future requirement
  adds it, it needs its own matrix rows, fixtures and a decision on
  conflict resolution — not a silent extension of this one.
