# Horde Studio — Performance Audit (Storage & Simulation)

> Audit only. No application files changed. Evidence is either **proven**
> (code path read, or benchmark in `DATABASE_BENCHMARK_RESULTS.md`) or
> **theoretical** (scaling argument from code shape, not measured on the
> real app). Full regression tests were not run, per constraints.

## Verdict in one paragraph

The architecture already contains the right *sharding* ideas (world shards,
scoped saves, VH2 projections, content-addressed media, retention in VH2),
but the **hot path still serialises whole aggregates and clones them
repeatedly**: `saveState` rebuilds all records, world saves clone every
manifest, turn commits clone the whole instance, VH2 commits rewrite the
whole state blob and rebuild every `entity_view`, and `loadState`
decompresses every campaign. At the benchmark's 1,000 NPCs that is already
~13 ms (Python `json`) / ~5 ms (Node `JSON.stringify`) per full
serialisation *before* IDB/VH2 write, gzip, or bridge file rewrite — and it
grows linearly. Indexed lookups, by contrast, are sub-0.1 ms up to 10,000
NPCs in SQLite and ~0.3 µs in-memory with a dict index. The bottleneck is
therefore **whole-aggregate serialisation/cloning and unbounded arrays**,
not query capability. Nothing in the measured data justifies a different
database *engine* for the browser store; the decision is about data shape
(rows vs blobs) and which tier owns which fact (see recommendation).

## 1. Proven bottlenecks (code + benchmark)

### 1.1 Whole-aggregate serialisation on every save

- `persistStateSnapshot` (`infrastructure/persistence/state.js:632-683`)
  builds `records` for *every* domain (characters, chats, all companions,
  video worlds, …) on every flush; `saveState` coalesces calls but not the
  rebuild. Only world shards are diffed (`worldRecordsForPersistence`,
  changed/active ids only) — everything else is rewritten wholesale.
  `HordeDB.setMultiple` (`app.js:286+`) then `storageEncode`s every value
  and, for shards, `JSON.stringify`s the whole shard before gzip.
- `worldRecordsForPersistence` (`worlds/app/persistence.js:496-572`) clones
  **every** world manifest via `worldPersistenceManifest` →
  `safeJsonClone` even for a single-timeline change. `persistPreparedWorldTurn`
  (`:667-697`) clones the entire live instance (`safeJsonClone`) before
  writing one session, then `writeLivingWorldFile` clones world + timeline
  again (`:243-244`) and the bridge (`living_world_storage.py:_document`)
  walks the whole tree a third time to extract media.
- `safeJsonClone` is a manual recursive clone
  (`infrastructure/utilities/value-shapes.js:11-25`), not `JSON` round-trip
  or `structuredClone`. A Node proxy benchmark
  (`benchmark_js_serialize.js`, synthetic, same shape) measured
  `structuredClone` at 444 ms for 10,000 NPCs and JSON clone at 158 ms;
  the recursive clone is *not* directly benchmarked — treat the 158 ms
  figure as a lower bound for clone cost at that scale, not a measurement
  of `safeJsonClone`.
- Measured (Python `json`, proxy): full serialise 0.41 ms (10 NPCs) →
  1.35 ms (100) → 13.2 ms (1,000) → 143 ms (10,000); gzip is the same
  order (13.4 ms / 139 ms). Node `JSON.stringify` is ~2.7× faster
  (4.85 ms / 42.4 ms), same scaling. Parse ≈ serialise. See
  `results.json` / `results/js_serialize.json`.

### 1.2 VH2 commits rewrite everything (by design, but expensive)

`commit_event` (`vh2_runtime.py:535-568`): canonicalise `before`/`after`,
`delta()`, transcript + library projection writes, `events` insert,
`UPDATE worlds SET state=encode(after)` (full blob), `index_entities()`
= `DELETE FROM entity_views` + `executemany` re-insert of **all** entities,
episode extraction, jobs upsert. Benchmark proxy: rebuilding all
`entity_views` costs 26 ms (1,000 NPCs) / 325 ms (10,000) vs 1.0 ms / 38 ms
for delta-only (the delta figure still includes per-NPC `json.dumps` inside
the timed loop; the precomputed batched update is 0.79 ms / 1.92 ms).
Full blob write (pre-serialised) is 2.2 ms / 31.7 ms at 1,000 / 10,000 —
cheaper than the entity rebuild at scale, which inverts the usual
assumption that normalisation is the expensive part.

### 1.3 Startup decompresses every campaign

`loadState` (`state.js:225-630`): `prefetch(36 keys)`, then individual
`HordeDB.get`s (many consume the prefetch cache once, then hit IDB again —
e.g. `activeWorldId` read at `:383` and again at `:402`),
`repairLoadedState()` walks all characters/worlds, and
`loadPersistedWorldInstances` (`persistence.js:574-594`) runs
`Promise.all(index.map(get))`, gunzipping **every** world shard before the
first screen. Benchmark proxy: parse of a 15 MiB world = 164 ms (Python) /
80 ms (Node) — one shard, before repair/normalisation. `__hordeStartup.storageMs`
is already recorded (`state.js:229`) but no budget is enforced on it.

### 1.4 Relationship drift is quadratic per location

`npc-simulation.js:872-911`: for each location, all pairs `a<b` of NPCs
present; per pair, two `stableWorldRoll` hash computations and, on threshold
crossing, `world.entities.find(...)` (linear scan) twice. Cost is
O(Σ k²) in location occupancy k. At 10 NPCs/location this is invisible;
a 200-NPC city square is 19,900 pairs per tick before any other work.
**Theoretical** for the shipped worlds (no occupancy data measured), but
the complexity is proven by the loop shape. `spreadWorldKnowledge`,
`runSocietySimulationTick`, `advanceWorldConsequences` in the same tick
(`:942-961`) are not individually profiled here.

### 1.5 Unbounded arrays with linear scans

- `sess.entityStates[].observations` (`worlds/app/session-state.js:112,881-883`)
  is appended with no cap found; lookups use `.find` over the array
  (`npc-simulation.js:790,816`, `session-state.js:1350`). Benchmark proxy:
  linear scan over all observations for one NPC costs 0.64 ms (1,000 NPCs)
  / 17.1 ms (10,000) vs ~0.3 µs with a dict index — a 50,000× gap at scale.
  The same pattern applies to `sess.history` (validated up to 250,000
  entries in `full-backup.js:156`) and chat `messages` (up to 100,000).
- VH2 is the counterexample: `transcript_messages`, `media_records`,
  `memory_episodes` are indexed tables with explicit retention windows
  (`vh2_memory.py`, `vh2_transcript.py:WINDOW=200`, `vh2_library.py`).

### 1.6 Context assembly is bounded but scans everything first

World context (`worlds/turn-context.js:7-87`) and VH1 companion context
(`virtual_humans/engine/companion-context.js`, 20 `slice(-N)` caps,
12 `sort(`) cap by budget/maxTurns — good — but selection scans/ranks the
whole history/memory first (`turn-context.js:332` ranking loop; chat memory
`cosineSimilarity` in `infrastructure/persistence/embedding.js:90-102` is
O(n·d) over all records with no ANN index). `chat/memory/continuity.js`
caps its *input* (`slice(-6)`, `slice(-12000)`) but `episodic.js`
consolidation walks history in 40-message chunks. **Theoretical** beyond
the O(n·d) shape: embedding provider latency dominates in practice and was
not measured (no provider calls in this audit).

### 1.7 Bridge catalog/load is full-parse

`LivingWorldStore.catalog()` (`living_world_storage.py:300-373`) parses
every `.liv_definition`, hydrates all media, and for legacy installs loads
*every* timeline to merge definitions; `list()` is cached by
`(mtime_ns, size)` but `catalog()` is not. `reconcileLivingWorldBridge`
(`worlds/app/persistence.js:299-494`) fingerprints (SHA-256 over
`JSON.stringify`) each world/timeline before deciding what is unchanged —
a full serialisation + hash per object per reconcile. This is correct for
conflict safety and expensive by construction; no measurement on a real
multi-world install was made.

### 1.8 Memory / growth

- `state` holds **all** decoded data in one JS object graph: every chat,
  every world, every decompressed shard, every companion timeline
  (`state.js:375-406`). Peak memory is therefore O(total history), not
  O(open campaign). `exportFullBackup` re-reads every asset blob
  individually and fetches one VH2 checkpoint per life
  (`full-backup.js:313-352`) — bounded by the 256 MiB VH2 archive limit,
  but a full-state operation by definition.
- Media is stored as base64 data-URLs inside JSON, then deduplicated into
  Blobs by `storageEncode` (`human-package.js:56-71`, threshold 64 KiB) —
  effective, but every read re-materialises the base64 string
  (`blob.text()` per unique string, `:75`). Bridge files do the same
  round-trip on every save/load (`_walk_media`/`_hydrate`).

## 2. Theoretical / unmeasured (do not act on these alone)

| Claim | Status | Why |
|---|---|---|
| IDB write throughput is the bottleneck | Unproven | No browser IDB benchmark run (no headless harness in constraints); Python SQLite numbers are a proxy only |
| NPC simulation tick time dominates turns | Unproven | No profiling of `npc-simulation.js` on real worlds; model-call latency almost certainly dominates per turn |
| `JSON.stringify` count in `turn/controller.js` (155) is a hot cost | Partially proven | Count proven; per-call payload sizes unknown — many calls are small diagnostics, not state |
| Embedding search is slow | Theoretical | O(n·d) shape proven; provider + threshold behaviour unmeasured |
| SQLite WAL fsync cost matters at VH2 scale | Plausible, unmeasured in app | Benchmark used `synchronous=FULL` (VH2 setting) and full-blob updates were 2.2–32 ms pre-serialised; a real VH2 world is one human, not 10,000 NPCs |
| 10,000-NPC worlds are realistic | Assumption | No shipped world approaches this; the scale ladder is a stress probe, not a product requirement |

## 3. What is already good (do not regress)

- **Sharding + scoped saves**: `worldInstance:<id>` gzip shards, changed-id
  diffing, `saveState` coalescing, VH1 template-only saves, world-media
  dirty flag — the diffing logic exists; the *cloning* around it is the
  problem (§1.1).
- **Revision-checked single-transaction writes** in IDB (`stateRevision`,
  `databaseIdentity`) and hash-checked atomic file writes in the bridge —
  correctness is stronger than in most comparable hobby codebases.
- **VH2 projections + retention + append-only event triggers** — the
  right shape; the per-commit full rebuild (§1.2) is the wart.
- **Context budgets** (`turn-context.js`) and **media dedup** in
  `storageEncode` / content-addressed bridge media.

## 4. Prioritised optimisation candidates (no implementation)

1. **Delta-only world saves**: persist the shard diff (changed sessions /
   changed `entityStates` keys) instead of re-cloning every manifest;
   keep the gzip shard as the *read* format if desired, but build it from
   the diff. Benchmark: delta JSON serialise is 0.12 ms / 1.07 ms vs
   13–143 ms full at 1,000 / 10,000 NPCs (when changes are ~1%).
2. **VH2 `index_entities` delta**: upsert only changed entities (compare
   by `(kind, id, revision)` or hash), as `vh2_library.index` already does
   for media. 26→1 ms / 325→38 ms (proxy, §1.2).
3. **Lazy world shards**: `loadPersistedWorldInstances` should return the
   index and decompress on first access; `prefetch` already defers media
   decoding for this reason (`app.js:222-227`) — extend the same idea to
   shards.
4. **Cap/retention for `observations` and `history`**, mirroring VH2's
   `WINDOW`/retention policy, with a summary projection instead of raw
   accumulation.
5. **Index NPC state by id in memory** (the `state` graph already *is* an
   object keyed by id for `entityStates`; the gap is `.find` over
   `world.entities` / `observations` arrays — build `Map`s once per tick).
6. **Cache `catalog()`** in the bridge by file signature, like `list()`
   already does.
