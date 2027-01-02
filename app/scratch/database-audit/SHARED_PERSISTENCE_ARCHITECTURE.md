# Horde Studio — Shared Persistence Architecture (Phase 2)

> **Design only. Nothing here is implemented.** Builds on
> `DATABASE_ARCHITECTURE_RECOMMENDATION.md` (Phase 1) and refines it
> with Phase-2 measurements (`DATABASE_RUNTIME_VALIDATION.md`).
> The migration sequence is in `DATABASE_IMPLEMENTATION_ROADMAP.md`.
> Evidence tags: **[Measured]** = Phase-2 execution, **[Code
> finding]** = source read, **[Assumption]** = design judgement.

## 1. Decision

**One bridge-owned persistence layer, one authority per datum, two
SQLite files during transition — and a gate before any file merge.**

Phase 1 recommended a single central SQLite file. Phase 2 refines
this on evidence:

1. VH2's `WorldService` is deeply feature-coupled (40+ `vh2_*.py`
   SCHEMAs, Node-kernel subprocess, dialogue/provider workers).
   Merging `vh2-worlds.sqlite` into a shared file on day one risks
   the live WP03 integration for zero measured benefit: the
   expensive part of `commit_event` is `index_entities`, not the
   file it writes [Measured: 59.4 ms rebuild vs 4.8 ms `encode`
   at 5,002 entities].
2. What *is* shared and reusable today is the **storage kernel**
   (connect/migrate/encode/transactions/projections) and the
   **bridge write path**, not the schema.

Target state therefore:

- **New shared store** `CONFIG_DIR/horde-studio.sqlite`
  (WAL, `synchronous=FULL`, `foreign_keys=ON`, `user_version`
  migrations, `BEGIN IMMEDIATE`, per-row monotonic `revision`).
  Owns: settings (non-secret), characters, personas, rooms,
  presets, regex, chat sessions/messages, world definitions,
  world instances (blob + projections), VH1 companions/timelines.
- **`vh2-worlds.sqlite` stays a second file** behind the same
  bridge until the Phase-9 merge gate in the roadmap. It is *not*
  a parallel store for the same datum — VH2 lives exist only
  there. "No parallel productive storage" means one authority per
  datum, which this preserves.
- **IndexedDB is demoted to an offline cache** (bounded, per
  campaign, revision-invalidated), never an authority after its
  domain migrates. [Measured] motivation: repeat `saveState()`
  with no changes costs ~102 ms of unconditional re-encoding
  (`DATABASE_RUNTIME_VALIDATION.md` §3.3).
- **A shared Python storage kernel** extracted from VH2's
  patterns (§4 below) that both stores adopt. This is the actual
  "shared persistence" — shared code and conventions, not just
  one file.

Rejected alternatives (Phase 1, unchanged): PostgreSQL (no
server provisioning in the one-file launcher; no measured
benefit), DuckDB (OLAP shape, no install allowed), pure
JSON/files (full-document rewrite, `catalog()` full-parse),
IndexedDB as authority (per-origin, no indexes, one key-value
store).

## 2. Domain ownership matrix

One row = one authority. "Cache" columns are never authorities.

| Domain | Authority (target) | IDB cache | Bridge files | Notes |
|---|---|---|---|---|
| World definitions | `horde-studio.sqlite` (`world_definitions`) | yes (manifest) | on-demand export only | `*.horde_world` + `manifest.json` remain the portable definition format. |
| World instances / timelines | `horde-studio.sqlite` (`world_instances` blob + projections) | active instance only | on-demand `.liv_world` export only | `LivingWorldStore` demoted from mirror to export generator. |
| World observations / events | Projections in shared store (§5) | working window | — | Archive-before-delete (§5.2 of validation). |
| Chat sessions / messages | Shared store, normalised `messages` + FTS5 | recent session | — | Memory/continuity as JSON payload + FTS. |
| Characters, personas, rooms, presets, regex | Shared store, one table per kind, JSON payload | yes | — | First migration wave (small, low risk). |
| VH1 companions / timelines | Shared store (`companions`, `messages` by session) | active timeline | — | `companionThreads` mirror becomes a query. |
| VH2 lives | `vh2-worlds.sqlite` (unchanged until Phase 9) | none (HTTP only) | checkpoints / workspace ZIPs | Kernel, jobs, dialogue stay as-is. |
| Media bytes | Content-addressed files `CONFIG_DIR/media/<kind>/<sha256>.bin` | `storageEncode` Blobs only during transition | `worlds/media/` during transition | Hash references from all tables. |
| Settings (non-secret) | Shared store (`settings`) | mirror only until Phase 5, then dropped | — | `localStorage` mirror retires. |
| API keys / secrets | **Session only by default** (browser `sessionStorage`); `rememberApiKey` → secrets vault (§6) | only if vault-backed | never | No regression of current default. |
| Video worlds | IDB (unchanged, Phase 2) | primary | `CONFIG_DIR/video-world-media/` | No query pressure found. Revisit with media unification. |
| Multiplayer campaigns | Relay + host state (unchanged) | list ≤40 | — | Storage follows the simulation-authority decision. |
| Diagnostics / caches | IDB (`embedding_cache`, `labsDiagnostics`) | primary | — | Pure caches, regenerable. |
| Debug records | `localStorage` (unchanged) | primary | — | UI tooling only. |

## 3. Schema sketch (shared store, not a schema to implement now)

WAL + `synchronous=FULL` + `foreign_keys=ON`, `user_version`
migrations, `BEGIN IMMEDIATE` writes, monotonic `revision` per
mutable row, `owner_id` on every mutable table.

- **Normalised (hot query paths):**
  - `messages(session_id, position, role, data TEXT)` +
    `UNIQUE(session_id, position)` — chat and world history.
  - `observations(world_id, npc_id, at, kind, text, data TEXT)` —
    index `(world_id, npc_id, at)`, `(world_id, kind, at)`.
  - `relationships(world_id, a_id, b_id, score, data TEXT)` —
    PK `(world_id, a_id, b_id)` (undirected pair, sorted ids —
    matches `relationshipKey`, `worlds/app/society.js:1731`).
  - `events(world_id, seq, at, kind, payload TEXT)` — append-only
    triggers, `MAX_DETAILED_EVENT_ROWS` checkpoint compaction
    (VH2 `compact_event_history` pattern).
  - `entity_views(world_id, kind, entity_id, revision,
    projection_version, data)` — VH2 shape, delta-maintained
    path-guided (§5 below), plus a world-level
    `projection_revision` marker to fix the
    `entity_projection` staleness trap.
  - `users(id, name, created_at)`; `owner_id` everywhere mutable.
- **JSON payload (long tail):** `world_definitions(id, owner_id,
  revision, definition TEXT)`, `world_instances(id, world_id,
  revision, state TEXT)`, `characters`, `personas`, `rooms`,
  `presets`, `companions`, `settings` — exactly the VH2
  `worlds` hybrid shape. Projections are maintained in the same
  transaction as the blob write.
- **FTS5 (build-gated):** virtual tables over `observations.text`
  and `messages.text`, trigger-fed. Fallback when FTS5 is not
  compiled: normalised row scans (still indexed). [Measured]
  FTS5 present in this build (SQLite 3.50.4).
- **Media:** hash references only; bytes in
  `CONFIG_DIR/media/<kind>/<sha256>.bin`. No base64 data-URLs in
  server JSON payloads.
- **Jobs / idempotency:** `jobs(world_id, due_at, error)` and
  `commands(key, fingerprint, response)` — VH2 shapes, shared
  semantics, so turn commits and imports are retry-safe.
- **Retention metadata:** `observation_retention` /
  `memory_retention` mirroring `memory_episode_retention`
  (`world_id, id, priority, pinned, basis, classification_version`),
  index `(world_id, priority, pinned)`.

## 4. Shared Python storage kernel

[Code finding] VH2's reusable parts are currently embedded in
`virtual_humans/backend/vh2_runtime.py`. Extracting them is a
refactor, not a rewrite:

```
persistence/                      (new top-level Python package,
                                   stdlib only, imported by bridge)
  store.py      connect() [WAL/FULL/fk/timeout], migration runner
                (user_version, refuse unknown), transaction helper
                (BEGIN IMMEDIATE + rollback), integrity_check()
  encode.py     encode(), hash_canonical() [SHA-256 over encode()]
  projection.py index_windowed()  [SELECT/INSERT/UPDATE + window trim]
                delta_index()     [path-guided, §5]
                paginate()        [before/limit+1 cursor shape]
  retention.py  classify(), resolve_history() [priority windows,
                archive-before-delete, invariant checks]
  media.py      content-addressed write/read by SHA-256
```

Rules:

- `vh2_runtime.py` adopts `store.py`/`encode.py` **only after**
  WP03 settles and only behind its existing tests
  (`scratch/vh2_*_audit.py`). Until then it keeps its own
  `connect()`/`encode()` — a temporary duplication that is
  explicitly time-boxed, not a parallel store.
- `vh_maps_budget.py` adopts `store.py` first: it is small,
  isolated, and proves the kernel without touching VH2 or
  worlds.
- Bridge code (`horde_mcp_bridge.py`) gains a
  `get_persistence_service()` lazy singleton beside
  `get_vh2_service()` (`horde_mcp_bridge.py:1187-1203`) and
  `LIVING_WORLD_STORE` (`:68`). Same pattern, same
  publish-only-when-started discipline.
- **Bridge is the only writer.** Browser code keeps calling HTTP
  routes; it never writes SQLite directly (AGENTS.md boundary).
  New routes reuse `origin_allowed` / `client_is_loopback` /
  `remote_surface_allowed` (`horde_mcp_bridge.py:4427-4494`).
  Note: `remote_surface_allowed` currently exposes only
  `/health` and `/vh2/*` in remote mode — opening shared-store
  routes to LAN clients is a deliberate Phase-4/5 decision, not
  a side effect.
- JS side: a bridge-client module reusing the
  `livingWorldFileRequest` pattern (`worlds/app/persistence.js:202-212`)
  and the offline-queue precedent (`worldBridgePendingDeletes`),
  wired through composition ports like every other module. No
  new global state in `app.js`.

## 5. Projections: delta maintenance (from Phase-2 evidence)

[Measured] `DATABASE_RUNTIME_VALIDATION.md` §4: full
`index_entities` rebuild = 59.4 ms at 5,002 entities; hash-diff
delta = 48.9 ms (not worth it); **path-guided delta = 20.8 ms**
(goal change), 28.8 ms (place change), byte-identical results.
Design rules:

1. The commit computes `delta(before, after)` **once** and passes
   the change list to the indexer. Never recompute it.
2. A path→kinds mapping decides what to re-derive; unknown paths
   fall back to full rebuild. Empty delta → no indexing work.
3. Changed rows are upserted with `ON CONFLICT … DO UPDATE`
   (SQLite, stdlib) inside the blob transaction; missing rows in
   affected kinds are deleted.
4. A world-level `projection_revision` marker (set in the same
   transaction) replaces per-row `revision` staleness checks —
   this is the fix that makes delta indexing usable on the read
   path.
5. `transcript`/`library`-style `index()` functions take a
   changed-id hint from the same delta instead of `SELECT`ing
   every window item [Measured: 7.7 ms for 200 messages, one
   changed].

## 6. Security and secrets (must not be relaxed)

- Default bind stays `127.0.0.1:43127`; LAN (`0.0.0.0`) is
  opt-in and requires the existing bearer-token (≥32 chars),
  origin-allowlist and loopback-only-route discipline. Shared
  routes inherit `remote_surface_allowed` gating, not the
  local-only `kokoro_local_allowed` path.
- API keys stay **session-only by default** exactly as today.
  `rememberApiKey` becomes a secrets-vault feature (OS keychain
  via bridge, or passphrase-encrypted table) — a prerequisite
  for LAN-shared use. VH2's plaintext `api_key` columns are a
  known liability to be flagged, never copied.
- `*.horde_world`, `.hordebackup` and `.liv_world.zip` exports
  keep the credential redaction contract
  (`redactGlobalSettingsCredentials`, `full-backup.js:218-231`).
- `vh2-worlds.sqlite` file mode `0o600` (`vh2_runtime.py:485`)
  is the precedent for the shared store file.

## 7. What stays unchanged

- `worlds/bundled/*.horde_world` + `manifest.json` — shipped
  definition format, loaded through the existing world loader.
  Runtime state is never a `.horde_world` file.
- `.liv_world` / `.liv_world.zip` as **on-demand export** from
  the shared store (generated, not mirrored). Existing imports
  keep working.
- `.hordebackup` as the portable full export, generated from the
  shared store + VH2 checkpoint, with the same validation-first
  import.
- Simulation hot loop stays in-memory in the browser until the
  server-side simulation track decides otherwise (see
  `SERVER_SIDE_SIMULATION_FEASIBILITY.md`). The store is the
  commit boundary, not the tick substrate.
- Session-scoped secrets, diagnostics/caches, debug records,
  multiplayer relay transport.

## 8. Open decisions

1. **Merge gate:** when (or whether) `vh2-worlds.sqlite` merges
   into `horde-studio.sqlite`. Default: no merge before Phase 9
   of the roadmap, and only if VH2's `user_version` chain and
   kernel-version pinning survive the move with replay
   verification.
2. **FTS5 build gate:** verify `ENABLE_FTS5` in every shipped
   Python build; fallback is indexed row scans, not lexical
   rescan.
3. **Secrets vault:** keychain vs passphrase-encrypted table.
4. **LAN multi-user scope:** one household PC + phones, or a
   real multi-user server (which would reopen the PostgreSQL
   question). `owner_id` + per-row revisions support the first;
   the second needs a different concurrency story.
5. **Chat normalisation depth:** `messages` rows + FTS5 vs
   session JSON payload only. [Assumption] Blob writes are cheap
   (Phase-1 §2.3); rows buy search only. Decide in Phase 5 with
   a real chat-size measurement from an isolated fixture.
