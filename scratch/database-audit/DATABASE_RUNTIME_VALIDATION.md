# Horde Studio — Database Audit Phase 2: Runtime Validation & Shared Persistence

> **Phase 2. Builds on Phase 1, does not repeat it.** Phase-1 reports:
> `DATABASE_STORAGE_INVENTORY.md`, `DATABASE_PERFORMANCE_AUDIT.md`,
> `DATABASE_BENCHMARK_RESULTS.md`, `DATABASE_ARCHITECTURE_RECOMMENDATION.md`,
> `CENTRALIZED_USER_DATA_MIGRATION_PLAN.md`. This document adds measured
> Phase-2 evidence, corrects three Phase-1 claims, and answers the
> reusability / incremental-projection / indexing questions.
> Companion documents: `SHARED_PERSISTENCE_ARCHITECTURE.md`,
> `DATABASE_IMPLEMENTATION_ROADMAP.md`,
> `SERVER_SIDE_SIMULATION_FEASIBILITY.md`.

## 0. Evidence discipline and investigated source state

Every load-bearing statement below is tagged:

- **[Measured]** — executed in Phase 2 against real app code (or, where
  labelled, a clearly marked prototype) on isolated synthetic data.
  Script + raw JSON are cited.
- **[Code finding]** — read directly from the source at the cited
  file:line. No execution.
- **[Assumption]** — theoretical scaling argument or design judgement.
  Not evidence. Do not quote as measurement.
- **[Not feasible]** — attempted or evaluated and not runnable under
  the Phase-2 constraints. Reason recorded.

### 0.1 Source state investigated

| Item | Value |
|---|---|
| Repository root | `N:\Horde Studio\app` |
| HEAD | `5f7dd5a600b9314db5c8da161b69671624e8d7e1`, 2026-12-31, "Move bundled worlds into standalone files and remove one-time cleanup" |
| Branch | `integration/upstream-20.0.2-wp03` (WP03 integration) |
| Working tree | **Dirty: 138 `git status` lines** (34 modified tracked files + untracked docs/scripts). Pre-existing WP03 work. Phase 2 touched **no** productive file: `git status --short` still shows exactly 138 lines after all measurements; all new files are under `scratch/database-audit/` (git-ignored, local-only). |
| Date of measurement | 2027-01-01 |
| Machine | Windows / NTFS; Python 3.13.15, Node v24.11.1, SQLite 3.50.4 (stdlib), system Chrome via Playwright 1.64.1 (Playwright's own browser build is **not** installed; see §6). |
| Constraints honoured | No productive changes, no parallel productive storage, no existing save touched, no dependency installed, no commit/push/branch change, WP03 integration untouched. |

### 0.2 Phase-2 scripts and raw results

| Script | What it executes | Raw output |
|---|---|---|
| `phase2/probe_vh2_state.py` | Real `WorldService` on a temp DB, kernel `create`, dumps state shape | console only (shape facts used in §3.2) |
| `phase2/measure_vh2_phase2.py` | Real `commit_event`, `index_entities`, `delta`, `encode`, `read`, `entity_projection`; hash-diff and path-guided delta prototypes (script-only) | `phase2/results/vh2_phase2.json` |
| `phase2/measure_transcript_isolated.py` | Real `commit_event` + `vh2_transcript.persist` on a fresh small world, 200-message window | `phase2/results/transcript_isolated.json` |
| `phase2/measure_js_phase2.js` | Real `safeJsonClone`, `TurnContext.history/recall`, `NpcSim.runLivingWorldTick` (stubbed ports, see §3.4) | `phase2/results/js_phase2.json` |
| `phase2/probe_browser_save.js` | Feasibility probe: isolated Chrome profile, `HordeDB.set/get/delete` | console only |
| `phase2/measure_browser_save.js` | Real `saveState`, `worldRecordsForPersistence` in an isolated Chrome profile with injected synthetic worlds | `phase2/results/browser_save.json` |
| `phase2/check_fts5.py` | `PRAGMA compile_options` + live FTS5 `MATCH` | console only |

All scripts use temp/isolated stores under
`scratch/database-audit/phase2/results/` and delete them afterwards.
Re-run from `app/`: e.g. `python scratch/database-audit/phase2/measure_vh2_phase2.py`
or `node scratch/database-audit/phase2/measure_browser_save.js`.

### 0.3 Corrections to Phase 1 (evidence-backed)

1. **`safeJsonClone` is not slower than a JSON clone — it is faster at
   scale.** [Measured] Real `value-shapes.js:safeJsonClone` vs
   `JSON.parse(JSON.stringify())`: 5.1 ms vs 10.3 ms at 1,000 NPCs,
   92.9 ms vs 117.9 ms at 10,000 (`js_phase2.json`). Phase 1's
   "158 ms is a lower bound" was a guess; the recursive clone beats
   the JSON round-trip because it avoids string materialisation.
   `structuredClone` is slowest of the three (14.5 / 192.6 ms). The
   clone *count* on hot paths (§3.3) remains a problem; the clone
   *primitive* is not.
2. **Relationship drift is not unboundedly quadratic.** [Code finding]
   `buildNpcLocationIndex` caps every room at `LIVING_ROOM_CAP = 12`
   (`worlds/app/defaults.js:231`, `worlds/app/society.js:1612-1617`),
   rotating the window. Worst case is 66 pairs per room, not
   19,900. [Measured] 1,000 NPCs in one room cost 0.57 ms vs 5.52 ms
   distributed over 100 rooms (drift + scaffolding only, §3.4).
   `world.entities.find` in the drift loop runs only on a 25-point
   band crossing, not per pair (`npc-simulation.js:899-908`).
3. **FTS5 availability is resolved for this build.** [Measured]
   `PRAGMA compile_options` contains `ENABLE_FTS5` and a live FTS5
   table answers `MATCH` correctly (SQLite 3.50.4, `check_fts5.py`).
   This does **not** prove every shipped Python build has FTS5 — the
   Phase-1 open decision remains a build gate, not a closed question
   for all deployments (§5.3).
4. **Shards are special-cased in `HordeDB.setMultiple`.**
   [Code finding] `app.js:290-294` `JSON.stringify`s only
   `worldInstance:`/`worldSnapshotBackup:` values into a
   `$hordeWorldShardSource` marker, then `compressWorldShard`s them
   asynchronously; all other values go through
   `HordeHumanPackage.storageEncode`. Phase 1's "storageEncode every
   value" is therefore imprecise for shards.

---

## 1. VH2 SQLite: reusability for Living Worlds, VH1 and other areas

VH2's store is not one pattern but a stack of patterns, with different
reusability. [Code finding] unless noted.

### 1.1 Reusable as-is (template, not code copy)

| Pattern | VH2 source | Reuse target |
|---|---|---|
| WAL + `synchronous=FULL` + `foreign_keys=ON`, `timeout=30`, explicit `BEGIN IMMEDIATE` | `vh2_runtime.py:487-507` (`connect`) | Any new bridge-owned SQLite store. `vh_maps_budget.py` already re-implements a minimal version (timeout 5, no WAL) — first consolidation candidate. |
| `PRAGMA user_version` migrations, refuse unknown versions | `vh2_runtime.py:398-401, 477` | Shared store schema versioning. |
| Canonical JSON encode (`sort_keys`, compact separators, `allow_nan=False`) | `vh2_runtime.py:91-92` | **Duplicated** in `vh2_memory.py:63-64` and `vh2_dialogue.py:104-105`. Extract one `encode()` before any new store is written (§2). |
| Append-only triggers on history tables | `vh2_runtime.py:420-434, 446-447` | World `events`, chat history archives. |
| Idempotency table (`commands`: key + SHA-256 fingerprint + stored response) | `vh2_runtime.py:415-416, 624-630` | Every new bridge write endpoint that the browser may retry (turn commits, imports, media saves). |
| Durable wakeup queue (`jobs`, rebuilt by `reconcile_job_schedule`) | `vh2_runtime.py:417-419, 559-564, 1051-1064` | Living-World clock catch-up and VH1 autonomous ticks once simulation moves server-side (§4 of the feasibility report). |
| Content-addressed media by SHA-256 | `living_world_storage.py:58-60` (bridge files) + `vh2_entities.py:20` (asset view) | Shared media store. VH2 `photo_jobs`/`media_records` show the metadata-table half; bridge files show the byte half. |
| Maintenance window: `wal_checkpoint(TRUNCATE)`, `VACUUM`, `PRAGMA integrity_check`, then replay-vs-projection verification | `vh2_runtime.py:1446-1458` | Shared optimiser pattern for any central store. `vh2_backup.py:export_checkpoint` + `inspect_world_archive` are the transfer half. |
| Retention with explicit priorities + safety interlocks (delete only low-priority, unpinned; verify durable counts unchanged or roll back) | `vh2_memory.py:203-288` | Direct model for world observations / chat memory retention (§5). |
| Windowed working projection + paginated durable history (transcript `WINDOW=200`, library `WINDOW={photo:50, post:200}`) | `vh2_transcript.py:13, 80-83`, `vh2_library.py:8, 20-24` | Model for world `entityStates` hot state vs archived observations. |

### 1.2 Reusable only after generalisation

- **Hybrid blob + projections** (`worlds.state` TEXT + `entity_views` /
  `transcript_messages` / `media_records`). [Code finding] The blob is
  the commit unit; projections are re-derived in the same transaction
  (`vh2_runtime.py:535-568`). Generalisation to Living Worlds is
  sound — Phase-2 measurements confirm the blob rewrite is *not* the
  bottleneck (§3.2) — but `entity_views` derivation is VH2-specific
  (`vh2_entities.py` reads `lifeProfile.places`, `world.items`,
  `lifeRuntime.activities.goals`). A shared store needs a per-domain
  "projection function" contract, not a shared `entities()` table.
- **Event delta + checkpoint compaction** (`delta`/`apply_delta`,
  `MAX_DETAILED_EVENT_ROWS=1024`, `compact_event_history`
  `vh2_runtime.py:139-166, 254-`). Reusable for world turns, but
  world turns already have receipts (`worlds/app/turn/commit.js`) and
  `sess.history` as the human-visible log; the VH2 `events` table is
  a *replay aid*, not the canonical conversation. Do not port it
  blindly — port the *bounding* idea (checkpoint + landmark summary
  instead of unbounded detailed rows).
- **Per-item upsert projections** (`vh2_transcript.index`,
  `vh2_library.index`: `SELECT` then `INSERT`/`UPDATE` only on
  difference). Reusable, but [Measured] they still cost
  O(window) `SELECT`+encode per commit even when one item changed
  (§3.2, transcript: 7.7 ms for 200 messages). A shared version
  should take a *changed-id hint* from the delta, as proposed for
  `entity_views` in §4.
- **`WorldService` itself is not reusable.** It owns VH2 kernel
  subprocess invocation (`vh2_runtime.py:512-526`), dialogue queues,
  provider stores, weather/maps executors and a 40-module import
  surface. Extract a thin storage kernel (connect/migrate/encode/
  transaction helpers) and leave `WorldService` VH2-specific. The
  Phase-2 delta prototypes prove this extraction is safe: they call
  `WorldService.index_entities` as a static method against a plain
  connection and produce byte-identical `data` (§4).

### 1.3 Not reusable for

- **Secrets.** VH2 provider tables store `api_key` columns
  (`vh2_provider.py:71, 156, 166`). [Code finding] That is a
  liability pattern, not a template. Shared persistence must keep
  the session-only default (§3 of the architecture report).
- **Kernel-version pinning** (`KERNEL_VERSION` fingerprint check,
  `vh2_runtime.py:509-526`). Worlds have no equivalent single
  kernel; do not invent one for storage.
- **Single-human state shape.** `worlds` rows assume one companion
  per world. Chat/world stores are multi-actor and session-oriented;
  the schema must be session-centric, not world-centric (§2 of the
  architecture report).

### 1.4 Verdict per domain

| Domain | Reuse VH2 SQLite? | Basis |
|---|---|---|
| Living Worlds | **Yes, hybrid pattern; no, not the file/schema** | Blob+projections + events + jobs fit; definition/timeline/session shape differs. Delta-guided projections (§4) are the key improvement over current VH2. |
| Virtual Humans 1 | **Yes, pattern only** | VH1 state is browser `companionTimelines` with validation caps (`virtual_humans/frontend/companion-storage.js:4-26`). Needs session/message normalisation first; VH2's `worlds` row shape does not fit. |
| Chat / personas / rooms / presets | **Yes for messages/history; JSON payload for the rest** | Small records today; value is indexed message search (FTS5, §5.3), not write speed. |
| Video worlds | **No (yet)** | IDB + `CONFIG_DIR/video-world-media/`; no query pressure found. Keep; re-evaluate with media unification. |
| Settings / caches / diagnostics | **No** | Small, regenerable or tab-scoped. Centralising settings alone does not justify a store; it rides along with the first real domain migration. |
| Multiplayer | **No** | Host-browser authoritative today; relay (`multiplayer-relay/worker.js`) is transport. Server authority is a simulation decision (§4 of the feasibility report), not a storage one. |
| Maps budget (`vh_maps_budget.py`) | **Yes — first code-level consolidation** | Already SQLite under `CONFIG_DIR`, minimal pragmas. Adopt shared connect helper; do not merge its table into VH2. |

---

## 2. Already shareable vs unnecessarily duplicated storage functions

[Code finding] throughout. "Shareable" means the function exists once
and other code can call it through the existing ports/composition
layers without a parallel implementation.

### 2.1 Already shared (do not duplicate)

| Function / helper | Definition | Callers (examples) |
|---|---|---|
| `safeJsonClone`, `isPlainObject` | `infrastructure/utilities/value-shapes.js:11-25` | 100+ call sites via composition ports (`infrastructure/composition/shared.js:136-137`). Single definition. |
| `HordeDB` (IndexedDB, revision-checked `setMultiple`, shard gzip) | `app.js:20-349` | All browser persistence. |
| `HordeHumanPackage.storageEncode/storageDecode` | `virtual_humans/human-package.js:56-85` | `HordeDB.get/setMultiple`; human package pack/unpack. |
| `LivingWorldStore` (atomic file write, content-hash revision, media extraction, ZIP export/import validation) | `worlds/living_world_storage.py` | Bridge `/living-worlds/*` only. |
| `vh2_runtime.encode` + `delta`/`apply_delta` + `encode_event_payload` (zlib+base64 for ≥4 KiB) | `vh2_runtime.py:91-166` | All VH2 modules via `from .vh2_runtime import encode` pattern. |
| Bridge auth gates | `horde_mcp_bridge.py:4427-4494` (`origin_allowed`, `client_is_loopback`, `vh2_access_allowed`, `remote_surface_allowed`) | All `/vh2/*` and local-only routes. New routes must reuse these, not re-implement origin checks. |
| Backup contract | `infrastructure/transfer/full-backup.js:4-216` (validate-first), `redactGlobalSettingsCredentials` (`:218-231`) | Full backup import/export; VH2 transfer via `/vh2/transfer-checkpoint`. |
| Pagination shape | `vh2_transcript.py:85-98` (`page`: `before` cursor, `limit+1` probe, reversed), `vh2_library.py:33-39` | Same shape twice — template for shared paging helper, not yet extracted. |

### 2.2 Duplicated unnecessarily

1. **`encode()` × 3.** [Code finding] `vh2_runtime.py:91-92`,
   `vh2_memory.py:63-64`, `vh2_dialogue.py:104-105` — identical
   bodies. Also ~15 ad-hoc `json.dumps(..., sort_keys=True)` sites
   in `vh2_library.py:12, 32-59`, `vh2_transcript.py:32, 59, 65`,
   `vh2_workers.py:103`, `vh2_social_worker.py:52`,
   `vh2_story.py:77`, `vh2_provider.py` (non-compact separators).
   Impact is low (identical semantics) but it makes the canonical
   encoding a convention, not a contract. Extract first, before any
   new store.
2. **Media dedup in three shapes.** [Code finding] (a)
   `storageEncode` data-URL→Blob dedup (≥64 KiB) in IDB records;
   (b) bridge `_walk_media`/`_hydrate` base64→content-addressed
   `.bin` files; (c) VH2 `photo_jobs` snapshots + `media_records`
   metadata. All three do the same "extract media, keep a reference"
   job with different reference formats (`$hordeMediaRef:…`,
   `$livMedia`, `media_records` rows). Unify on content-addressed
   files + hash references; keep `storageEncode` only as the
   IDB-cache fallback during migration.
3. **Per-item upsert-then-trim projections × 2** (`index` +
   `persist` in `vh2_transcript.py:62-83` and `vh2_library.py:9-24`).
   Near-identical structure: `MAX(position)` scan, per-item
   `SELECT`+compare, `INSERT`/`UPDATE`, then trim the in-memory
   working copy to a `WINDOW`. Extract a generic
   `index_windowed(db, table, kind, items, window)` once the
   changed-id hint (§4) exists.
4. **Canonical-JSON hashing × many.** [Code finding] SHA-256 over
   `json.dumps(..., sort_keys=True)` in `vh2_geography.py:63, 71`,
   `vh2_ticketmaster.py:96`, `vh2_feeds.py:112`, `vh2_visual.py:15`,
   `vh2_backup.py:626`, bridge `bridgeFingerprint`
   (`worlds/app/persistence.js:20-24`, `crypto.subtle`), and
   `LivingWorldStore` content-hash revisions. One hash helper per
   language (Python `hashlib` + JS `crypto.subtle`) with a shared
   "canonical JSON" definition is all that is needed.
5. **Revision schemes × 3.** [Code finding] IDB `stateRevision`
   (monotonic, `app.js:307-317`), VH2 `worlds.revision` (monotonic,
   `vh2_runtime.py:540`), bridge content-hash revisions
   (`living_world_storage.py`, caller `expectedRevision`). Same
   optimistic-concurrency idea, three incompatible representations.
   The shared store keeps one monotonic revision per row and
   translates at the bridge boundary (§2 of the architecture report).
6. **`worldPersistenceManifest` cloning.** [Code finding]
   `worlds/app/persistence.js:152-158` clones every world manifest
   on every `worldRecordsForPersistence` call (even for a
   one-timeline change), and `worldRecordsForPersistence:509-511`
   re-clones each world again when `prepared` is set. [Measured]
   `worldRecordsForPersistence` itself costs only 4.5–9.5 ms in the
   browser (§3.3) because manifests are small relative to shards —
   this is *not* the dominant cost. The dominant fixed cost is
   elsewhere (§3.3). Do not optimise this first.
7. **`companionThreads` as a mirror.** [Code finding] Re-assigned
   from `companionTimelines[..].sessions[active].messages` in
   `getCompanionThread`/`activateCompanionTimeline` (Phase-1
   inventory §7.5). A derived view stored as a primary record.
   In a shared store this becomes a query, not a record.

### 2.3 Browser-only storage that must not be re-implemented server-side

`localStorage` settings mirror (`state.js:753-780`), debug records,
release cache, multiplayer campaign list (≤40); `sessionStorage`
API keys. These are UI/session concerns. The shared store keeps
the *data*, the browser keeps the *session* (§3 of the architecture
report). The one exception is the settings mirror, which exists
only as an IDB-eviction recovery path and can be retired once the
central store is authoritative.

---

## 3. Measured runtime costs (Phase 2)

All numbers are medians of 3–5 repetitions on the §0.1 machine,
synthetic data only. Full raw data in the cited JSON files.
Phase-1 proxies are cited only for comparison and labelled as such.

### 3.1 `safeJsonClone` — real module, synthetic world shape

Shape: Phase-1 shape (10 observations + 4 relationships per NPC,
500 history messages). [Measured] `phase2/measure_js_phase2.js`.

| NPCs | JSON bytes | `safeJsonClone` | JSON clone | `structuredClone` |
|---:|---:|---:|---:|---:|
| 10 | 66,708 | 0.78 ms | 0.35 ms | 0.42 ms |
| 100 | 204,958 | 1.18 ms | 1.39 ms | 1.89 ms |
| 1,000 | 1,585,363 | 5.10 ms | 10.35 ms | 14.53 ms |
| 10,000 | 15,489,393 | 92.9 ms | 117.9 ms | 192.6 ms |

**Finding:** `safeJsonClone` is the fastest of the three at
1,000+ NPCs. Phase 1's claim that it is a lower-bound proxy for
JSON clone is withdrawn. The hot-path problem is the *number* of
clones (turn controller: `controller.js:1530-1536` clones world,
session and whole instance before a turn; `persistPreparedWorldTurn`
clones the live instance again at `persistence.js:679`), not the
primitive. At 1,000 NPCs each full clone is ~5 ms — material when
paid 3–4 times per turn, negligible vs model latency. Do not
replace the implementation; reduce clone *sites* only where a
snapshot is provably unnecessary.

### 3.2 `commit_event` and its components — real VH2 code

Isolated synthetic world created via the real Node kernel, inflated
with synthetic places/items/goals. One goal status changed per
commit. `running=False` (as created), so the `next_boundary` branch
is not paid — real running lives pay a little more. `commit_event`
is measured inside `BEGIN IMMEDIATE`/`COMMIT`; the rep includes a
pre-read and a JSON-clone of the state (caller pattern). [Measured]
`phase2/results/vh2_phase2.json`.

| Entities | State bytes | `commit_event` | `encode(after)` | `delta(before,after)` | `read()` | `index_entities` (full rebuild) |
|---:|---:|---:|---:|---:|---:|---:|
| 12 | 12,593 | 12.2 ms | 0.17 ms | 0.64 ms | 2.17 ms | 6.0 ms |
| 102 | 18,174 | 12.6 ms | 0.28 ms | 1.06 ms | 2.44 ms | 7.2 ms |
| 1,002 | 75,826 | 30.9 ms | 0.90 ms | 2.52 ms | 3.10 ms | 16.2 ms |
| 5,002 | 337,828 | 116.3 ms | 4.82 ms | 9.48 ms | 6.70 ms | 59.4 ms |

**Findings:**

- `index_entities` (full `DELETE` + re-insert) is **51–56% of
  `commit_event`** at 1,000–5,000 entities. The full-blob
  `UPDATE worlds SET state=encode(after)` is only ~5 ms even at
  338 KiB. Phase 1's inversion ("normalisation is the expensive
  part") is confirmed on real code, not just a proxy.
- `delta(before, after)` is 9–10 ms at 5,000 entities — the second
  largest component after `index_entities`. Any delta-guided
  projection (§4) should reuse the delta already computed inside
  `commit_event` (`vh2_runtime.py:548-549`), never recompute it.
- `read()` (SELECT + `json.loads`) is 2–7 ms — connection setup
  dominates at small sizes.
- **Transcript window, isolated** [Measured]
  `phase2/results/transcript_isolated.json` (fresh small world,
  200 messages, one changed): `commit_event` 13.9 ms,
  `vh2_transcript.persist` alone 7.7 ms. `persist` scans all 200
  messages with a `SELECT`+encode each, even though one changed.
  The same O(window) pattern as `index_entities`, smaller constant.
  (The transcript numbers inside `vh2_phase2.json` are confounded
  by the 5,002-entity baseline and are not quoted here.)

### 3.3 `saveState` — real browser, isolated profile

Fresh Chrome profile, static files only, no bridge. Synthetic
worlds injected into the loaded global `state`. Medians of 3.
[Measured] `phase2/results/browser_save.json`. Caveat: the fresh
profile still seeds bundled humans/worlds, so "baseline" includes
that seeded state — realistic for a first run, not an empty store.

| Case | Instance JSON | `worldRecordsForPersistence` | `saveState({allWorldInstances})` | `saveState()` repeat, no change |
|---|---:|---:|---:|---:|
| Baseline (seeded only) | — | — | 71.9 ms | 31.2 ms |
| 100 NPCs, 10 obs, 500 hist | 179,640 B | 5.4 ms | 44.6 ms | 102.1 ms |
| 1,000 NPCs, 10 obs, 500 hist | 1,298,343 B | 4.5 ms | 115.6 ms | 101.4 ms |
| 1,000 NPCs, 100 obs, 5,000 hist | 12,694,049 B | 9.5 ms | 260.6 ms | 102.5 ms |

Read-back verified for every case (sessions/history counts match).
First-run sanity values (single reps) were in the same band
(42–452 ms) except one noisy 121 ms at 100 NPCs; medians are used
above.

**Findings:**

- There is a **~100 ms fixed cost** for a repeat `saveState()`
  with no changes once synthetic data is present. Cause
  [Code finding]: `persistStateSnapshot` (`state.js:643-680`)
  rebuilds the full `records` object and `HordeDB.setMultiple`
  `storageEncode`s every non-shard value (characters, chats,
  companions, …) on every flush. World shards are diffed by
  `persistedWorldInstanceIds`, but the rest of the store is
  re-encoded unconditionally. This is the single largest
  Phase-2 finding for the browser path.
- `worldRecordsForPersistence` is cheap (4.5–9.5 ms) — manifest
  cloning is not the problem (see §2.2.6).
- `saveState({allWorldInstances})` scales with shard bytes
  (gzip + IDB write): 45 → 116 → 261 ms for 0.18 → 1.3 → 12.7 MiB.
  A single-world turn save should therefore never use
  `allWorldInstances` (it does not; `persistWorldStateSnapshot`
  writes only changed/active ids, `persistence.js:539-559`).
- Startup on an empty profile: `loadStateMs` 569 ms, `readyMs`
  613 ms, of which `bundledHumans` background work is ~392–413 ms
  [Measured, browser probe]. Phase 1's "decompress every shard at
  startup" is a [Code finding] (`persistence.js:588`), but no
  shard data existed in the isolated profile, so its cost at
  scale remains unmeasured (§6).

### 3.4 Simulation ticks — real `runLivingWorldTick`, stubbed ports

[Measured] `phase2/results/js_phase2.json`. Ports stubbed:
`runSocietySimulationTick`, `spreadWorldKnowledge`,
`advanceWorldConsequences` return no-ops; `HordeNpc*` globals
absent, so vitals/goal/conversation execution takes no-op paths.
`buildNpcLocationIndex`/`stableWorldRoll`/`relationshipKey` are
faithful re-implementations of `society.js` including the
12-per-room cap. What is measured: tick scaffolding + relationship
drift + location indexing. **Not measured:** goals, society,
knowledge spread, consequences (full-tick cost, §6).

| NPCs / rooms | Tick | Relationships changed |
|---:|---:|---:|
| 10 / 2 | 0.14 ms | 2 |
| 100 / 10 | 0.65 ms | 56 |
| 1,000 / 100 | 5.52 ms | 422 |
| 5,000 / 500 (10/room) | 47.2 ms | 2,207 |
| 200 / 1 room (capped to 12) | 0.16 ms | 8 |
| 1,000 / 1 room (capped to 12) | 0.57 ms | 8 |

**Findings:** At fixed density (10/room) the tick is ~linear in
NPC count (9.4 µs/NPC) in this stripped form. The room cap makes
dense rooms cheap. The drift gate (`stableWorldRoll >= 0.1`
continue) means only ~10% of pairs do work. Phase 1's
O(Σk²) warning applies only *within* the cap and is bounded by
66 pairs/room. The real tick cost will be dominated by the
stubbed subsystems — do not extrapolate these numbers to full
turns. [Assumption] Model-call latency still dominates per turn.

### 3.5 Context assembly — real `turn-context.js`

[Measured] `phase2/results/js_phase2.json`. Synthetic history with
2 `sceneMemory` records per message, ~85-char texts.

| History length | `history()` budget mode | `history()` maxTurns=20 | `recall()` |
|---:|---:|---:|---:|
| 100 | 0.05 ms | 0.09 ms | 0.70 ms |
| 1,000 | 0.04 ms | 0.18 ms | 4.04 ms |
| 5,000 | 0.05 ms | 0.36 ms | 18.9 ms |
| 20,000 | 0.01 ms | 1.48 ms | 70.2 ms |

**Findings:** `history()` is bounded by design (160-message scan
cap in budget mode, `turn-context.js:8`; `maxTurns` grouping) and
is effectively constant. `recall()` is **linear in full history**
(it tokenises every record of every message, `turn-context.js:306-340`):
70 ms at 20,000 messages. This is the only context cost worth
optimising, and it is exactly what an indexed observation store
(§5) removes: recall should query an index, not rescan prose.
VH1 `companion-context.js` caps outputs (`slice(-N)`, `sort` then
`slice(0, N)`) but also scores all memories first
(`companion-context.js:217-232`, O(n) term scoring). [Code finding]
Same shape, same fix direction.

---

## 4. Incremental `entity_views` updates — feasible, with one trap

### 4.1 What was tested

Two prototypes, **script-only**, against real SQLite via
`WorldService.connect()`:

- **Hash-diff delta:** `SELECT` all existing `entity_views` rows
  for the world, re-derive + `encode` all entities, upsert only
  changed/new, delete missing. Optionally bump `revision` on all
  rows (variant B).
- **Path-guided delta:** reuse `delta(before, after)` to map changed
  paths to entity kinds (`places`→place/asset, `world.items`→item,
  `goals`→action, `companion`/`present`→person, anything else →
  full rebuild fallback, empty delta → no work). Encode/`SELECT`/
  write only affected kinds.

Both prototypes verified byte-identical `data` against the full
rebuild for goal-status and place-label changes at every size
(`delta_proto_data_matches_full_rebuild: true`,
`path_guided_*_data_matches_full_rebuild: true` in
`vh2_phase2.json`).

### 4.2 Measured results

[Measured] `vh2_phase2.json`. Delta timings exclude untimed
baseline setup; the path-guided rep *recomputes* `delta()` (in
production it would be reused from `commit_event`, saving the
`delta` row in §3.2).

| Entities | Full rebuild | Hash-diff delta | Hash-diff + revision bump | Path-guided (goal) | Path-guided (place) |
|---:|---:|---:|---:|---:|---:|
| 12 | 6.0 ms | 5.5 ms | 5.2 ms | 5.3 ms | 5.3 ms |
| 102 | 7.2 ms | 5.6 ms | 5.8 ms | 5.7 ms | 5.4 ms |
| 1,002 | 16.2 ms | 12.2 ms | 15.1 ms | 9.6 ms | 9.1 ms |
| 5,002 | 59.4 ms | 48.9 ms | 56.5 ms | 20.8 ms | 28.8 ms |

**Findings:**

1. Hash-diff alone buys only 1.2–1.4×. It still re-derives and
   `encode`s *every* entity and `SELECT`s every row. Phase 1's
   proxy estimate (26 ms → 1 ms at 1,000) assumed precomputed
   rows for changed entities only — that assumption does not hold
   for `entities(state)`, which walks the whole state. **Do not
   implement hash-diff and expect the proxy numbers.**
2. Path-guided is 2.0–2.9× faster than full rebuild (20.8 vs 59.4
   ms at 5,002), and would be ~9.5 ms faster again inside
   `commit_event` if the already-computed delta is reused
   (estimate, labelled). It still calls `entities(after)` once —
   dict building, no encoding — which bounds the win.
3. **The revision-bump trap.** [Code finding]
   `entity_projection()` (`vh2_runtime.py:577-586`) treats any row
   with `revision != current` as stale and rebuilds everything.
   A delta that only stamps changed rows therefore makes the next
   `entity_projection()` rebuild anyway — defeating the
   optimisation on the read path. The bump variant pays an
   `UPDATE` over all rows (56.5 vs 48.9 ms at 5,002 — *slower*
   than no-bump hash-diff). Correct designs:
   - (a) stamp changed rows only, and change `entity_projection`
     staleness to a world-level marker (e.g. a
     `projection_revision` column on `worlds`, or compare
     `max(revision)` against the last indexed revision recorded
     separately), or
   - (b) accept the bump cost and only use path-guided when the
     affected set is small.
   Option (a) is the right one; it is a one-table change plus a
   `user_version` migration.
4. Empty-delta commits (pure `simAt`/`wallAnchor` advances) can
   skip indexing entirely. [Code finding] `commit_event` currently
   always re-indexes. The path-guided prototype returns the empty
   set and does no work in that case.

### 4.3 Feasibility verdict

**Feasible, yes — but only path-guided, only with the
`entity_projection` staleness fix, and only if `commit_event`
passes its computed `changes` into the indexer.** Hash-diff is
not worth implementing. The fallback to full rebuild on unknown
delta paths is essential (kernel state shape is owned by the
Node kernel, not by Python; see `vh2_entities.py`).
Acceptance criteria for the implementation phase are in
`DATABASE_IMPLEMENTATION_ROADMAP.md` Phase 2 (target: path-guided
≤ 25 ms at 5,000 entities *including* connection, measured with
the same script, delta reused).

---

## 5. Memories, observations and historical events: indexing, archiving, querying

### 5.1 Current state per domain [Code finding]

| Domain | Storage | Cap / retention | Index / query |
|---|---|---|---|
| VH2 episodes | `memory_episodes` + `memory_episode_retention` (`vh2_memory.py:31-40`) | Priority 0: ≤30 d / 512 rows; 1: ≤365 d / 2,048; 2/3 + pinned: permanent. `resolve_history` deletes only low-priority unpinned, with post-delete invariant check (raises → rollback). | `(world_id, at)`, `(world_id, priority, pinned)`. Lexical only. |
| VH2 events | `events` (append-only triggers) + `event_landmarks` | `MAX_DETAILED_EVENT_ROWS=1024`; `compact_event_history` keeps first event + landmarks + one state checkpoint, replay-verified. | `(world_id, seq)` PK; landmarks `(world_id, priority, at)`. |
| VH2 transcript / media | `transcript_messages`, `media_records` | Working window in state (200 / 50 / 200); durable table keeps all. | `(world_id, id)`, `UNIQUE(world_id, position)`; `json_extract` for persona/photo lookups. |
| World observations | `sess.entityStates[].observations` array in gzip shard | **None found.** `push` at `session-state.js:883, 1193, 1493`. | Linear `.find` (`npc-simulation.js:790, 816`). |
| World history | `sess.history` in shard | Validated ≤250,000 entries (`full-backup.js:156`). | Full-array scans in `turn-context.recall` (70 ms at 20k, §3.5). |
| Chat memory | `companion.memory.longTerm`, `chatContinuities`, episodic consolidation (40-message chunks, `chat/memory/episodic.js:194`) | Consolidation caps input (`slice(-6)`, `slice(-12000)` in continuity). No hard retention for long-term found. | O(n·d) cosine (`embedding.js:90-102`) + lexical scoring; no ANN index. |
| VH1 timelines | `companionTimelines` in IDB | Messages ≤5,000/session validated (`companion-storage.js:15`). | None — whole timeline reloaded. |

### 5.2 Design (no information loss)

Principles, each grounded in an existing VH2 mechanism:

1. **Index, don't summarise away.** Observations and events stay
   verbatim in a durable, indexed table; the in-memory working
   copy keeps only a window (transcript `WINDOW` pattern).
   Summaries are *additional* rows with provenance, never
   replacements — VH2 `memory_episodes` docstring states this
   explicitly (`vh2_memory.py:3-12`) and `resolve_player_knowledge`
   refuses to drop a reply body until the exact transcript row
   proves it exists (`vh2_transcript.py:43-51`).
2. **Priority, not age alone.** Classify observations/events
   0–3 (routine/notable/important/tentpole) from auditable
   evidence, exactly as `classify_episode` does
   (`vh2_memory.py:78-136`), including a safe default (unknown →
   notable) so new feature kinds cannot silently age out. Pinned
   and priority ≥2 are permanent. Age/row-count windows apply
   only to 0/1.
3. **Archive before delete.** When a row ages out of the *hot*
   table, move it to a cold archive table (same payload, no hot
   indexes) rather than deleting. Hard deletion only after the
   archive copy's hash is verified, mirroring the
   checkpoint-then-`VACUUM` order in `vh2_runtime.py:1444-1453`.
   This preserves auditability without paying hot-index cost.
   (VH2 deletes low-priority projections outright; the archive
   step is the Phase-2 strengthening for worlds, where
   observations are currently the *only* copy.)
4. **Query by index, paginate by cursor.** `observations` keyed
   `(world_id, npc_id, at)`; `events` by `(world_id, seq)` +
   `(world_id, kind, at)`; `messages` by `(session_id, position)`.
   All list APIs use the `before`/`limit+1` cursor shape of
   `vh2_transcript.page` (`:85-98`) so clients never fetch
   unbounded histories. Recall/context assembly queries the
   index instead of rescanning `history` (§3.5).
5. **Embeddings last.** Keep embedding vectors in a blob column
   beside the row; do not build an ANN index until a real
   workload shows O(n·d) cosine dominating (currently
   [Assumption], never measured with a provider). FTS5 covers
   the keyword path first (§5.3).
6. **Retention is maintenance, not a commit side-effect.**
   VH2 runs it from `tick`/`optimize_storage` with a bounded
   batch (`resolve_history(max_delete=...)`,
   `vh2_memory.py:203-252`). World/chat retention must run the
   same way — never inside a turn commit.

### 5.3 FTS5

[Measured] FTS5 is compiled into this Python build (SQLite
3.50.4, `ENABLE_FTS5`, live `MATCH` verified). [Assumption]
Other shipped builds may differ — the roadmap makes FTS5
availability a Phase-1 build gate with a fallback to normalised
row scans (slower, still indexed). FTS5 tables over
`observations.text` and `messages.text`, fed by triggers on the
base tables, replace `recall`'s prose rescan and the lexical
scoring in `embedding.js:4-15` for the keyword path. No FTS5
exists anywhere today (grep total 0, Phase 1 §5).

---

## 6. Not feasible / not measured (documented, not silently omitted)

| Check | Status | Reason |
|---|---|---|
| `persistWorldStateSnapshot` end-to-end | **Not feasible without bridge** | It calls `writeLivingWorldFile({required:true})` (`persistence.js:649`), which throws when the bridge is absent. Measured instead: `saveState` + `worldRecordsForPersistence` (§3.3). |
| `persistPreparedWorldTurn` | **Not feasible** | Needs a full turn working-state transaction (`workingState.commit`) and a bridge mirror. Its two measured components are `safeJsonClone` (§3.1) and `worldRecordsForPersistence` (§3.3). |
| Full `runLivingWorldTick` (goals, society, knowledge, consequences) | **Not feasible in Node** | `HordeNpcGoalActions`/`HordeNpcNeeds`/`HordeNpcHealth`/`HordeNpcPersonality` and society ports are separate classic scripts with their own port graphs; loading them faithfully requires the browser harness (`scratch/npc_activity_*_audit.js`), whose Playwright browser is not installed and downloading it is prohibited. Measured: drift + scaffolding only (§3.4). |
| Playwright's own browser | **Not installed** | `chromium.launch()` fails: no `chrome-headless-shell` in `ms-playwright`. Worked around with system Chrome via `executablePath` (§3.3). No browser was downloaded. |
| `loadState` shard-decompression cost at scale | **Not measured** | Isolated profile had no shards (startup 569 ms is dominated by `bundledHumans` seeding). Code path proven (`persistence.js:588` `Promise.all`), cost unmeasured. |
| IDB quota / multi-tab conflict under load | **Not measured** | Single isolated profile. Revision-check logic read, not load-tested. |
| Embedding search latency with a provider | **Not measured** | No provider calls in Phase 2 (by design). O(n·d) shape only. |
| VH2 `commit_event` with `running=True` | **Not measured** | Synthetic worlds start `running=False`. Running lives additionally pay `next_boundary` (`vh2_runtime.py:854-859, 560-562`) — small, but unquantified here. |
| Real-save sizes / distributions | **Not inspected** | By constraint. All shapes are synthetic (Phase-1 shape for clones/serialisation; kernel-created VH2 worlds for `commit_event`). |
| PostgreSQL / DuckDB | **Not measured** | Not installed; installing prohibited. Phase-1 architectural evaluation stands. |
| Bridge file round-trip (`LivingWorldStore.save/load`) | **Not measured in Phase 2** | Code path reviewed (`_walk_media`/`_hydrate`, `_atomic_write`). Phase-1 proxy (JSON/gzip) only. |
| `vh2_library.persist` / photo-job costs | **Not measured** | Only transcript persist isolated (§3.2). Library uses the same `index` pattern, so the O(window) conclusion transfers as a [Code finding], not a measurement. |

---

## 7. Summary for the companion documents

- The hot costs are **fixed per-save encoding** (~100 ms repeat
  `saveState`), **full `entity_views` rebuild** (51–56% of
  `commit_event`), and **linear `recall`** (70 ms at 20k). Clone
  primitives and blob rewrites are comparatively cheap.
- VH2's patterns (WAL/`BEGIN IMMEDIATE`, append-only events,
  idempotency, jobs, windowed projections, priority retention,
  verified maintenance) are the right shared template. Its
  `index_entities`, `encode` duplication and `api_key` columns
  are not.
- Incremental `entity_views` is feasible **path-guided only**,
  with the `entity_projection` staleness fix.
- Memory/observation indexing follows VH2's retention model,
  strengthened with archive-before-delete; FTS5 is verified in
  this build, gated elsewhere.
