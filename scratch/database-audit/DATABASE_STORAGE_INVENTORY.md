# Horde Studio — Database / Storage Inventory

> Audit only. No application files were changed. All new files are under
> `scratch/database-audit/`. Scans: `scan_inventory.py`, `scan_detail.py`
> (raw output: `inventory_scan.json`, `detail_scan.json`).
> Method note: counts are grep counts over productive `.js/.py/.html/.json`
> excluding `.git`, `node_modules`, `.venv`, `__pycache__`, `scratch/`,
> `.tts`, `assets/` and `docs/*.md`. They prove presence, not frequency at
> runtime. File/line references were read directly for the load-bearing claims.

## 0. One-sentence architecture

Horde Studio has **three co-existing persistence owners, no single database**:

1. **Browser IndexedDB** (`HordeStudioDB`, one `state` store, key-value) for
   almost everything the UI owns: chat, characters, personas, rooms, presets,
   world *definitions*, world *instances/timelines* (gzip shards), VH1
   companions/timelines, video worlds, settings, API keys, caches, media blobs.
2. **Python bridge file store** (`worlds/living_world_storage.py`, via
   `horde_mcp_bridge.py` `/living-worlds/*`) mirroring *committed* world
   definitions + timelines as `.liv_definition` / `.liv_world` JSON files
   with content-addressed media — a mirror, not the gameplay commit boundary.
3. **SQLite** (`CONFIG_DIR/vh2-worlds.sqlite`, stdlib `sqlite3`, WAL) for
   VH2 lives only, via `virtual_humans/backend/vh2_runtime.py` — a hybrid:
   one JSON blob per world (`worlds.state`) plus normalised projection tables
   (events, entity_views, transcript, media, memory episodes, jobs).

Plus `localStorage` / `sessionStorage` for small UI state and, crucially,
**API keys by default** (sessionStorage), and downloadable JSON/ZIP archives
for backup/export. There is **no DuckDB, no PostgreSQL, no real IndexedDB
schema beyond one key-value store, no localForage/Dexie, no Cache-API data
store for user data** (Cache API only in Labs workers, see §3).

## 1. IndexedDB — the main store

### 1.1 Definition

- `app.js:4-8` — `DB_NAME='HordeStudioDB'`, `DB_VERSION=2`, `STORE_NAME='state'`.
  `onupgradeneeded` (`app.js:65-77`) creates **one key-value object store, no
  indexes, no secondary keys**. Every query is `get(key)` / `put(value,key)`;
  "queries" by content are full-record scans in JS (e.g. `verifyWorldPersisted`
  `worlds/app/persistence.js:160-168` re-reads all `worlds` and `find`s).
- `HordeDB` (`app.js:20-~360`): `init/ensureOpen/openConnection` with
  15 s timeout, `databaseIdentity` (UUID) + monotonic `stateRevision`
  checked **inside** the write transaction (`setMultiple`, `app.js:286+`:
  abort if stored revision ≠ in-memory revision) — this is the multi-tab
  conflict guard. `prefetch(keys)` reads 36 keys in one readonly transaction
  and caches them in `startupReads` (consumed once per `get`).
- Write paths are deliberately split:
  - Canonical keys → `setMultiple` (revision-checked, queued per tab).
  - Exempt from revision check (`app.js:266`): `embedding_cache`,
    `labsDiagnostics`, `chatAsset:`, `companionVideoAsset:` — immutable /
    independent assets.
  - `worldInstance:*` / `worldSnapshotBackup:*` → JSON → `gzip` via
    `CompressionStream` (`compressWorldShard`, `worlds/app/persistence.js:121-126`,
    format `gzip-json-v1`, `app.js:9`); decoded lazily in `get`
    (`decodeWorldShard`, `persistence.js:128-150`, 1 GiB decoded cap).
  - Everything else passes through `HordeHumanPackage.storageEncode/Decode`
    (`virtual_humans/human-package.js:56-85`): data-URL strings ≥ 64 KiB are
    deduplicated into one `Blob` per distinct string inside the record, so
    repeated photos do not blow the per-record size limit. Decode is
    `async` (Blob→text for each unique string).

### 1.2 Keys (from `loadState`/`persistStateSnapshot`/`save*` call sites)

Full-app snapshot (`infrastructure/persistence/state.js:632-683`):

| Key | Content | Written by |
|---|---|---|
| `apiKey`, `gptprotoApiKey`, `evolinkApiKey`, `wavespeedApiKey`, `falApiKey`, `hotapiApiKey`, `nanogptApiKey`, `nvidiaApiKey`, `bedrockApiKey`, `customApiKey`, `customHeaders` | provider secrets, only if `globalSettings.rememberApiKey` (else `''`) | `persistStateSnapshot`, `persistGlobalSettingsOnly` |
| `globalSettings` | all settings incl. local/embedding/TTS/image URLs and keys, `vh2SelfHosts` (with access tokens) | same |
| `characters`, `chats`, `chatContinuities`, `activeSessionId`, `personas`, `activePersonaId`, `rooms`, `theme`, `systemPresets`, `regexScripts` | chat domain, wholesale arrays/objects | `persistStateSnapshot` |
| `worlds` | world *definitions* (manifests, `mediaAssets: []` stripped) | `worldRecordsForPersistence` |
| `worldInstanceIndex` | array of world ids (v2 sharding) | `worldRecordsForPersistence` |
| `worldInstance:<worldId>` | one gzip shard per world: `{sessions:[timeline…]}` — history, `entityStates` (incl. unbounded `observations[]`), `npcRelationships`, quests, inventory, ledger | `worldRecordsForPersistence` (only changed/active/new ids, or all on `allInstances`) |
| `worldInstances` | legacy combined map; written as `{}` on v1→v2 migration, or as full map if quota-fallback (`worldMigrationDeferred`) | `commitWorldMigrationAware` |
| `worldRecoverySnapshots` | last 30 removed-world manifests | `worldRecordsForPersistence` |
| `worldMediaAssets` | per-world media, only when `worldMediaDirty` | `worldRecordsForPersistence` |
| `worldBridgeLedger`, `worldBridgePendingDeletes`, `worldBridgePendingTimelineDeletes`, `worldBridgeConflicts`, `worldBridgeReconcileErrors` | bridge revision/fingerprint ledger + offline delete queue | `worlds/app/persistence.js` |
| `videoWorlds`, `videoWorldSessions`, `activeVideoWorldId`, `activeWorldId` | video adventures | `persistStateSnapshot` |
| `companions`, `companionThreads`, `companionTimelines`, `activeCompanionId` | VH1 templates + timelines (messages, runtime incl. `memory`, `lifeEvents`) | `persistStateSnapshot` / `saveVirtualHumansState` (scoped) |
| `labsDiagnostics` (capped to last 100), `embedding_cache`, `pipKnowledgeEmbeddings` | diagnostics / embedding cache | various |
| `chatAsset:<id>`, `companionVideoAsset:<id>` | media Blobs | `chat/application/*`, `companion-video.js` |
| `worldSnapshotBackup:<worldId>:<sessId>`, `retired-duplicate-human:<id>`, `stateRevision`, `databaseIdentity` | recovery / housekeeping | `play-ui.js`, `bundled-humans.js`, `HordeDB` |

Scoped saves (to avoid serialising everything every turn):
`persistWorldStateSnapshot` / `persistPreparedWorldTurn`
(`worlds/app/persistence.js:625-697`), `saveVirtualHumansState`
(`companion-storage.js:28-60`, templateOnly vs full), and
`persistGlobalSettingsOnly` (`state.js:782-808`). `saveState()` itself is
coalesced (`saveStateInFlight`/`saveStateQueued`, `state.js:700-744`) but
still rebuilds the whole `records` object each flush.

**Startup cost proven by design, not measured:** `loadState`
(`state.js:225-630`) does `prefetch(36 keys)`, then re-`get`s nearly all of
them, `repairLoadedState()` walks every character/world/room, and may call
`saveState()` several times for one-time backfills (seeders, starter-model
inheritance, included worlds, agenda backfills). `loadPersistedWorldInstances`
(`persistence.js:574-594`) decompresses *every* world shard in parallel
(`Promise.all(index.map(get))`) — all campaigns, not just the opened one.

## 2. localStorage / sessionStorage

### 2.1 localStorage (57 grep hits, 46 productive call sites)

| Key / pattern | Content | Site |
|---|---|---|
| `horde_settings_mirror_v1` (`SETTINGS_MIRROR_KEY`, `app.js:10`) | **credential-free copy of `globalSettings`** (local keys, `comfyWorkflow`, VH2 tokens stripped), written after every successful `persistStateSnapshot` / on non-conflict failure | `state.js:753-780`; read in `loadState` with `settingsSavedAt` merge |
| `horde_characters`, `horde_chats`, `horde_global_settings`, `horde_api_key` | **legacy pre-IndexedDB format, migration only** (`state.js:243-301`), removed after migration | `state.js` |
| `horde_update_dismissed`, `horde_release_cache*` (dynamic `cacheKey`) | GitHub release check cache | `app.js:2260-2310` |
| `horde_kokoro_device` (`cpu`/`gpu`) | TTS device choice | `ui/settings-ui.js:804-807`, `kokoro-world-bridge.js:59` |
| `horde_world_debug_enabled_v1`, `horde_world_debug_npc_<module>`, `horde_world_debug_v1:<worldId>:<sessId>` | debug toggles + **debug record arrays** (`records.slice(0,count)`) | `worlds/app/director-ui.js:690,758,784,1048-1072`, `defaults.js:62` |
| `horde_multiplayer_relay_url`, multiplayer `CAMPAIGN_KEY` (`list.slice(0,40)`) | relay URL + last 40 multiplayer campaigns | `infrastructure/multiplayer/*` |
| Labs markers `EMBEDDED_MARKER_KEY`, `NEEDLE_MARKER_KEY` | installed-version markers | `infrastructure/labs/labs-ui.js:20-42` |

### 2.2 sessionStorage (72 hits — almost all API keys)

Keys: `horde_api_key`, `horde_gptproto_api_key`, `horde_evolink_api_key`,
`horde_wavespeed_api_key`, `horde_fal_api_key`, `horde_hotapi_api_key`,
`horde_nanogpt_api_key`, `horde_nvidia_api_key`, `horde_bedrock_api_key`,
`horde_horde_api_key`, `horde_custom_api_key`, `horde_custom_headers`
— written on every load from IndexedDB if present (`state.js:314-336`),
managed in `ui/settings-ui.js:298-377,623,650`, and `app.js:831-832`.
Rationale in code: "tab-session only unless the user opts in" to
`rememberApiKey`. Non-key session items: multiplayer `SESSION_KEY`
(campaign id), `horde_party_invite_<roomCode>`, `vh2-pending-command`
(`virtual_humans/frontend/vh2-dashboard.js:5,66-74`).

**Consequence:** by default, provider secrets live in *both* sessionStorage
(per-tab, dies with tab) and, when `rememberApiKey`, IndexedDB. There is no
per-user isolation: anyone with the same browser profile shares all of it.

## 3. IndexedDB beyond HordeDB / Cache API

- Only two `indexedDB` mentions exist in the whole productive tree:
  `app.js:49` (`open`) and `full-backup.js:529` (`deleteDatabase` on purge).
  No second database, no `idb`/`Dexie`/`localForage` (grep totals: 0).
- Cache API: only `infrastructure/labs/labs-embedded-worker.js` and
  `labs-needle-worker.js` (`caches.open`) — Labs worker assets, not user data.
- `navigator.storage` (3 hits in `app.js`): storage-estimate / persistence
  queries only, no `persist()`-driven policy found in those hits.
- No File System Access API (`showSaveFilePicker` etc.: 0 hits); downloads are
  `Blob` + `URL.createObjectURL` + `<a download>` (45 hits).

## 4. File-based storage (Python bridge)

Bridge: `horde_mcp_bridge.py` (5,611 lines, `ThreadingHTTPServer`),
default `127.0.0.1:43127` (`HORDE_SERVER_LISTEN_HOST`/`_PORT`, lines 116-118).
`CONFIG_DIR` (lines 601-608): `%APPDATA%\Horde Studio` (Windows),
`~/Library/Application Support/Horde Studio` (macOS), `$XDG_CONFIG_HOME/horde-studio`
(Linux); override `HORDE_CONFIG_DIR`.

| Path | Content |
|---|---|
| `APP_DIR/worlds/<sha256>.liv_definition` | world definition + media manifest, revision = SHA-256 of raw JSON |
| `APP_DIR/worlds/<sha256>.liv_world` | one file per (world, timeline): `{format:'horde-living-world', version:1, world, timeline, media[]}`; filename = SHA-256(`worldId\0timelineId`) |
| `APP_DIR/worlds/media/{images,audio,other}/<sha256>.bin` | content-addressed media, deduped across timelines; `$livMedia` refs in JSON |
| `APP_DIR/worlds/*.liv_world.deleted` | timeline tombstones with random revision |
| `CONFIG_DIR/vh2-worlds.sqlite` (+ `-wal`/`-shm`) | VH2 SQLite, see §5 |
| `CONFIG_DIR/mcp-auth.json`, `always-on-queue.json`, `video-world-media/`, `vh2-mirrors/` | OAuth, always-on queue, video media, VH2 mirrors |
| `world-packs/*.json` | VH2 region packs (bundled content, not user state) |

`LivingWorldStore` (`worlds/living_world_storage.py`): full-document JSON
rewrite per save (base64 media extracted, `_walk_media` recurses the whole
tree, `_hydrate` re-base64s on load), atomic temp-file + `os.fsync` +
`os.replace` (`_atomic_write`), `threading.RLock`, revision = file-content
hash checked against caller `expectedRevision`. `catalog()`/`list()` parse
*every* `.liv_world` (with mtime/size cache for `list()` only);
`catalog()` hydrates all definitions and, for legacy timeline-only installs,
loads *every* timeline to merge definitions. Export = ZIP with `meta.json`
manifest + SHA-256 per file (`export`, lines 519-542); import =
`preview_import` full validation (limits: 512 MiB archive, 256 MiB entry,
10,000 files, depth 128).

**Bundled worlds are the exception that proves the rule:** shipped
`worlds/bundled/*.horde_world` (4 files) + `manifest.json` are *definition*
files loaded through the world loader; they are not runtime state. A user
downloaded `.horde_world` is a definition export. The prompt's phrase
"`.horde_world`-Dateien und deren Manifest" therefore maps to the *bundled
definition* format — runtime timelines are `.liv_world` (bridge) and
gzip shards (IDB). See §7 of the architecture recommendation for the
consequence: a central store must keep definition export/import intact
without making definitions the runtime store.

## 5. SQLite (VH2 only)

`virtual_humans/backend/vh2_runtime.py` — `WorldService.connect()` (487-507):
`sqlite3.connect(path, timeout=30)`, `PRAGMA foreign_keys=ON`,
`journal_mode=WAL`, `synchronous=FULL`, `auto_vacuum=INCREMENTAL` only
before first creation. Schema version via `PRAGMA user_version`
(current `DATABASE_VERSION`, migrations for 0-9, lines 398-485).

Schema is a **hybrid blob + projections**:

- `worlds(id, revision, state TEXT)` — the whole life as one JSON string;
  `read()` does `SELECT * … ; json.loads(state)` (528-533).
- `events(world_id, seq, at, kind, payload TEXT)` PK `(world_id, seq)`,
  append-only triggers. `commit_event()` (535-568) writes: canonicalised
  `after`, transcript + library projections, `events` row with `delta(before,after)`
  + `entityChanges`, `UPDATE worlds SET revision, state=encode(after)`
  (full blob rewrite), `index_entities()` = `DELETE FROM entity_views` +
  `executemany` re-insert of *all* entities, new episodes, `jobs` upsert.
  So VH2 already pays full-state serialisation per commit, plus a full
  entity re-index, and then keeps several derived copies of the same facts.
- Projection tables: `event_landmarks` (idx `world_id,priority,at`),
  `memory_episodes` (idx `world_id,at`), `memory_episode_retention`
  (idx `world_id,priority,pinned`), `transcript_messages`
  (PK/UNIQUE `(world_id,id)`, `(world_id,position)`), `media_records`
  (PK + UNIQUE position), `entity_views` (PK `(world_id,kind,entity_id)`),
  `commands` (idempotency), `jobs`, `checkpoints`, `kernel_checkpoints`,
  plus per-feature tables in `vh2_*.py` SCHEMA strings: `dialogue_jobs`
  (partial unique index `one_active_dialogue_v3`), `dialogue_receipts`,
  `vh2_provider_jobs/outputs`, `vh2_social_jobs`, `vh2_story_jobs`,
  `photo_jobs/assets`, provider/usage tables, `world_packs`.
- Writes: many `BEGIN IMMEDIATE` blocks; `executemany` used for
  `entity_views` and photo-job updates. No FTS5 anywhere (grep total 0);
  search is lexical scoring in JS (`infrastructure/persistence/embedding.js:
  memoryLexicalScore`) and, for VH2, retention/index scans.
- Retention is explicit and bounded: `vh2_memory.py` (routine ≤30 d / 512
  rows, notable ≤365 d / 2048 rows, priority 2/3 + pinned forever),
  `vh2_transcript.WINDOW=200`, `vh2_library.WINDOW={photo:50, post:200}`.
  Contrast: world `entityStates[].observations` and chat history have no
  equivalent retention cap in the code found.
- Other SQLite: `virtual_humans/backend/vh_maps_budget.py` (`calls`,
  `cooldown`) under `CONFIG_DIR`; `scripts/*` only. No PostgreSQL/DuckDB.

## 6. In-memory state & data flow

`state` (global in `app.js`, wired through composition ports) holds the
*entire* decoded IDB contents after `loadState`: all chats, all worlds,
all instances (all shards decompressed), all companions/timelines,
settings. Domain modules mutate `state.*` directly and call a scoped/full
save. Turn pipeline: `worlds/app/turn/controller.js` (646 KiB, 155
`JSON.stringify` hits — the largest serialisation hotspot) builds context
from live `sess` objects, calls the model, then `persistPreparedWorldTurn`
(`worlds/app/persistence.js:667-697`) clones the live instance
(`safeJsonClone`), writes only that world shard + definition manifest, and
then `writeLivingWorldFile` mirrors to `.liv_world`. Chat runtime
(`chat/application/runtime.js`) mutates `state.chats` then `saveState()`
(9 call sites) — which rebuilds the full record set but writes only
changed world shards (other world shards are omitted unless
`allWorldInstances`). VH2 browser code talks only to `/vh2/*` over HTTP;
the Python service runs the kernel via Node subprocess (`vh2_runtime.py:
517-526`) and commits SQLite. UI ↔ simulation coupling is direct (ports
are live getters into the same objects); there is no event bus / queue
between UI, simulation and storage except the `saveState*` coalescing
promises and `worldTurnPersistenceFence`.

## 7. Redundancy & unnecessary serialisation (evidence, not speculation)

1. **Same facts in 2-3 places:** world definition in IDB `worlds` + bridge
   `.liv_definition` + inside every `.liv_world` file; timeline in IDB
   gzip shard + `.liv_world` file + (for VH2) SQLite blob + projections
   (`transcript_messages`, `media_records`, `memory_episodes`,
   `entity_views`, `events`). VH2 `commit_event` re-derives projections
   from the blob on every commit.
2. **Clone-then-serialise on the hot path:** `worldRecordsForPersistence`
   clones every world manifest (`worldPersistenceManifest` →
   `safeJsonClone`, `persistence.js:152-158`) even when only one timeline
   changed; `persistPreparedWorldTurn` clones the whole live instance
   before writing one session; `saveState` rebuilds the full `records`
   object (all domains) per flush. `verifyWorldPersisted` compares two
   full `JSON.stringify` of the whole `worlds` array.
3. **Media base64 round-trips:** data-URL strings are decoded→Blob→
   base64→JSON→gzip→IDB, then re-hydrated on load (`storageDecode` calls
   `blob.text()` per unique string, `human-package.js:75`). Bridge files
   re-base64 every media blob on every save/load (`_walk_media`/`_hydrate`).
4. **Settings mirrored:** `globalSettings` in IDB *and* `horde_settings_mirror_v1`
   in localStorage on every snapshot.
5. **Legacy `worldInstances` whole-map** kept as quota fallback, plus
   `worldRecoverySnapshots` (30 copies of world manifests), plus
   `companionThreads` as a mirror of `companionTimelines[..].sessions[active].messages`
   (re-assigned in `getCompanionThread`/`activateCompanionTimeline`).
6. **API keys in sessionStorage *and* (opt-in) IDB** — see §2.2.

## 8. Transfer / backup

`infrastructure/transfer/full-backup.js` + `large-archive.js`:
`.hordebackup` = ZIP (STORE) with `character.json`-style manifest, media
extracted to separate entries; export re-reads every `chatAsset:` /
`companionVideoAsset:` blob individually and fetches a VH2
`/vh2/transfer-checkpoint` (gzip) per life; import validates everything
first, restores VH2 service lives first, then one `saveState({allWorldInstances,
replaceWorldLibrary, assetRecords})` transaction. Legacy JSON backups ≤512 MiB
still accepted. `human-package.js` `pack/unpack` = same ZIP approach for a
single human. World export: `.horde_world` (definition, editor) and
`.liv_world.zip` (timeline, bridge). No incremental / delta backup exists.

## 9. Data locations — complete map

| Data | Primary | Mirror / copy |
|---|---|---|
| Chat characters, chats, continuity/memory, personas, rooms, presets, regex | IDB `state` | `.hordebackup` |
| World definitions | IDB `worlds` + bridge `.liv_definition` | `.horde_world` export, bundled `worlds/bundled/` |
| World timelines (history, entityStates, observations, relationships, quests, inventory) | IDB `worldInstance:<id>` gzip shard | bridge `.liv_world` |
| World media | IDB `worldMediaAssets` + embedded data-URLs | bridge `media/*.bin` |
| VH1 companions/timelines | IDB `companions`/`companionTimelines` | `.hordebackup` |
| VH2 lives | `CONFIG_DIR/vh2-worlds.sqlite` | checkpoints / workspace restore ZIPs |
| Video worlds | IDB | `CONFIG_DIR/video-world-media/` |
| Settings | IDB `globalSettings` | localStorage mirror (redacted) |
| API keys | sessionStorage (default) | IDB if `rememberApiKey` |
| Multiplayer campaigns | localStorage (≤40) | relay (Cloudflare worker, `multiplayer-relay/`) |
| Diagnostics / caches | IDB `labsDiagnostics`, `embedding_cache`, `pipKnowledgeEmbeddings` | — |
| Debug records | localStorage | — |

## 10. Not found (checked)

PostgreSQL, DuckDB, FTS5, `idb`/`Dexie`/`localForage`, File System Access API,
second IndexedDB, Service-Worker data store, OPFS (`navigator.storage` hits are
estimate queries only). No per-user / per-account partition anywhere:
IndexedDB origin, localStorage and the single VH2 SQLite file are all
profile-global.
