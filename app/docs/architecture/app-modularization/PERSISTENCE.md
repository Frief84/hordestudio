# Persistence and data flows

## Phase 4 Chat library, Persona and session boundary

The migrated character-library view, Persona editor, room configuration/library and session lifecycle continue to mutate the existing Chat state fields and call the existing `saveState` function. Room identifiers, participant references, lorebook records and confirmed deletion behavior remain unchanged; the room module does not own Group Chat message persistence. The session module retains the original `chats`, `activeSessionId` and continuity data shape, legacy safeguard, greeting insertion and save/render order. Their image references, prompt text, IndexedDB snapshot keys and save order are unchanged. No new store, schema, import format or asset path was introduced. Conversation view wiring/runtime, Group Chat message orchestration, transfer and settings remain in their current implementations.

An isolated Phase 4 Browser fixture found that the untouched `loadState` legacy conversion can collapse a two-session character history when the first session already contains a message with an ID. The migration branch at `app.js:2754-2791` treats that nested message as a corruption indicator. This predates the session extraction, which did not edit the loader. The reload fixture therefore covers an empty first session; greeting and legacy recovery are covered directly by `chat_sessions_module_audit.js`. This is a separate data-compatibility defect to resolve with a dedicated migration contract before claiming full conversation-management acceptance.

The Phase 4 preset model reads `state.systemPresets` and the existing built-in catalog. It has no write or serialization path. The current preset import/editor handlers and `saveState` keep the same keys, order, override shape and World style integration.

## Phase 1 transfer boundary

Phase 1 moved validation code without changing archive schemas, IDs, cloning or storage writes. `safeJsonClone` remains in `app.js:1757-1771` and is passed as a function port to the Chat validator factory at `app.js:1862-1981`. `validateLorebook` moved to shared shape validation because both Chat and World validation call it (`infrastructure/transfer/shape-validation.js:26-33`). World, Virtual Human and backup validators remain in `app.js`; their calls use the same legacy names. No IndexedDB, LocalStorage, SessionStorage, Bridge file, timeline or import/export format changed.

## Browser database and keys

`HordeDB` opens `HordeStudioDB` version 2 and its `state` store (`app.js:3-10`, `51-123`). Revision and database identity guard concurrent tabs; `setMultiple` writes in one readwrite transaction (`app.js:301-372`). `loadState` loads/migrates records (`app.js:2712-2920`). `persistStateSnapshot` writes many products together (`app.js:3412-3463`), and `saveState` coalesces overlapping calls (`app.js:3581-3639`). The target separates product repositories without changing serialized keys or formats.

| Data | Current IndexedDB key/location | Reader | Writers and required owner |
|---|---|---|---|
| Characters, chats, continuity, selection | `characters`, `chats`, `chatContinuities`, `activeSessionId` | `loadState` (`app.js:2862-2865`) | Shared snapshot (`:3438-3441`) and Chat handlers via `saveState`; future Chat repository |
| Personas, rooms, theme, presets, regex | Corresponding named keys | `loadState` (`app.js:2866-2874`) | Shared snapshot (`:3442-3447`); future Chat/Settings owners |
| Settings and API credentials | `globalSettings`, optional credential keys | `loadState` (`app.js:2790-2861`) | `rememberApiKey` policy (`:3424-3437`); future Settings/credential port |
| World definitions/media/recovery | `worlds`, `worldMediaAssets`, `worldRecoverySnapshots` | `loadState` (`app.js:2875-2885`) | `worldRecordsForPersistence` and snapshot (`:3418-3463`); World repository |
| World timelines | `worldInstanceIndex`, `worldInstance:<id>`, legacy `worldInstances` | `loadPersistedWorldInstances` (`app.js:3361-3381`) | `saveWorldsState`, prepared Turn commit, migration/quota fallback (`:3383-3409`, `3480-3579`); World repository |
| Video Worlds | `videoWorlds`, `videoWorldSessions`, `activeVideoWorldId` | `loadState` (`app.js:2887-2889`) | Snapshot (`:3449-3451`); Video Worlds repository |
| Virtual Humans 2 | `companions`, `companionThreads`, `companionTimelines`, `activeCompanionId` | `loadCompanionsState` (`app.js:56748`) | Snapshot (`:3452-3455`) plus Human storage (`:56366-57246`); Human repository |
| Assets/caches | `chatAsset:*`, `companionVideoAsset:*`, `embedding_cache` | Chat/video/memory paths (`app.js:403`, `1260`, `7913-8341`) | Asset import, video and memory (`:424`, `1287`, `3591-3597`); product owner plus generic blob store |
| Labs diagnostics | `labsDiagnostics` | `loadState` (`app.js:2836`) | Snapshot capped at 100 entries (`:3456`); Labs owner |

World shards use `CompressionStream('gzip')`, `DecompressionStream` and a format marker (`app.js:9`, `20-49`). Legacy combined timelines are loaded and migrated transactionally; a quota fallback stores a complete legacy snapshot (`app.js:3361-3409`). These compatibility paths must remain until fixture-based proof permits a separate change.

## Other stores

- **SessionStorage:** tab-scoped API/provider keys and custom headers (`app.js:2729-2745`, `2801-2823`). IndexedDB persistence is separately controlled by `rememberApiKey` (`:3424-3437`).
- **LocalStorage:** migration from `horde_characters`, `horde_chats`, `horde_global_settings` and `horde_api_key` followed by removal (`app.js:2729-2783`); settings mirror `horde_settings_mirror_v1` (`:10`, `3463`).
- **Living World files:** `/living-worlds/*` via Python Bridge and `living_world_storage.py` (`app.js:3174-3199`). `persistPreparedWorldTurn` commits in IndexedDB before `writeLivingWorldFile` (`:3520-3549`). The mirror is not a second canonical writer.
- **VH2 service:** Python imports `virtual_humans.backend.vh2_runtime.WorldService` (`horde_mcp_bridge.py:44`). Service-owned data differs from Browser `companionTimelines`; `virtual_humans/frontend/vh2-horde-integration.js` is the adapter.
- **Exports/backups:** `large-archive.js`, `human-package.js`, `app.js:13883-14271` and `:56366-57246`. Import validates/migrates before restore; full backup can write blobs and canonical records in one IDB transaction (`app.js:3458-3460`, `3591-3597`).
- **Caches:** `embedding_cache` is persisted (`app.js:382-424`); runtime Maps such as `worldLoadWarnings` and `worldSnapshotMaterializationCache` are not durable truth (`:1670`, `32077`).

## World commit sequence

```mermaid
sequenceDiagram
  participant UI as World UI
  participant Turn as World Turn
  participant Working as Working State
  participant Repo as World repository
  participant DB as IndexedDB
  participant Bridge as File mirror
  UI->>Turn: input + session
  Turn->>Working: validated effects
  Working-->>Turn: prepared candidate + receipt
  Turn->>Repo: commit(candidate, expected version)
  Repo->>DB: persist shard/manifest
  DB-->>Repo: confirmed
  Repo->>Working: publish candidate
  Repo->>Bridge: mirror .liv_world
  Repo-->>UI: receipt / mirror status
```

`persistPreparedWorldTurn` waits for in-flight saves, checks `worldStateVersion`, persists and only then publishes (`app.js:3520-3549`; `worlds/working-state.js:203-218`). A mirror failure after confirmed IDB commit needs dedicated recovery injection; a full rollback cannot be assumed. See `WORLD_TURN_ARCHITECTURE.md`.

## Competing write paths and invariants

Phase 3 moves the implementation of `safeJsonClone` into a pure utility while retaining its original semantics and `app.js` callable signature. It changes no database schema, persisted DTO, write queue, storage path or credential lifetime. Persistence callers continue to decide when cloning occurs.

`saveState`, `saveWorldsState`, prepared Turn commit, Import/Restore and Editor access overlapping World data (`app.js:3412-3639`, `17680`, `24810-41653`). Existing queues and fences must remain authoritative. Human Studio, Conversation, Photo and Audio similarly access neighboring Companion/Timeline objects (`app.js:56366-68765`). Migration gates must verify old IDB records, shard index/revision, quota/tab conflict, mirror errors, replay/rewind/export consistency, credential lifetime and atomic blob restore. These are code-path requirements; no productive user record was sampled.
