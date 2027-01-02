# Centralized User-Data Migration Plan

> Plan only. **No migration was performed.** No productive data was
> read or moved. All new files are under `scratch/database-audit/`.
> Companion: `DATABASE_ARCHITECTURE_RECOMMENDATION.md` (target shape),
> `DATABASE_STORAGE_INVENTORY.md` (what exists today).

## 1. Goal and non-goals

**Goal:** every user datum that today lives only in a browser
(IndexedDB `HordeStudioDB`, `localStorage`, `sessionStorage`) becomes
authoritative in one central local store on the host machine, reachable
from desktop, smartphone and tablet via the existing bridge, with
shared saves, per-user ownership, safe concurrent access, LAN access
control, lossless one-time migration, backup/restore, and a still
portable installation.

**Non-goals (unchanged):** `*.horde_world` + `manifest.json` remain the
world-*definition* format (bundled + import/export); `.liv_world.zip`
remains an export format; VH2's SQLite schema is not rewritten in
Phase 1; no cloud service is introduced; the launcher
(`horde_mcp_bridge.py`) remains the single entry point.

## 2. Starting state (what must be migrated)

| Source | Content | Volume risk |
|---|---|---|
| IDB `state` (36+ keys, `state.js:228`) | characters, chats, continuity/memory, personas, rooms, presets, regex, video worlds, companions, companionTimelines, world definitions, `worldInstance:*` gzip shards, world media, settings, caches, assets | Largest; unbounded histories/observations |
| IDB `chatAsset:*`, `companionVideoAsset:*` | Blobs | GB-scale possible |
| `localStorage` | settings mirror, debug records, multiplayer campaigns (≤40), release cache, device flags | Small, except debug records |
| `sessionStorage` | provider API keys (default), multiplayer session, `vh2-pending-command` | **Do not migrate keys** (see §5.3) |
| Bridge files `worlds/*.liv_definition`, `*.liv_world`, `media/` | Mirror of world definitions/timelines | Duplicate of IDB — reconcile, don't copy blindly |
| `CONFIG_DIR/vh2-worlds.sqlite` | VH2 lives | Already central; Phase 4 decision |
| `CONFIG_DIR/*` (auth, queue, video media, mirrors) | Service state | Already central |

## 3. Principles

1. **Lossless first, optimise second.** Migration copies, verifies by
   revision/hash, and only then retires the source. Any datum that
   cannot be verified stays in IDB and is reported, never dropped.
   Precedent: `loadState`'s legacy migration refuses a full `saveState()`
   that would overwrite unloaded records (`state.js:273-301`).
2. **One writer, many readers.** All writes go through the bridge
   (`BEGIN IMMEDIATE` + per-row `revision`, as in VH2). Browsers never
   write the DB file. This preserves the AGENTS.md boundary.
3. **Revision-checked, never last-write-wins.** The three existing
   revision schemes (IDB `stateRevision`, VH2 `worlds.revision`, bridge
   content-hash) generalise to one monotonic revision per mutable row;
   a stale write aborts and surfaces a conflict, as `HordeDB.setMultiple`
   (`app.js:308-316`) and `LivingWorldStore.save` already do.
4. **Idempotent and resumable.** Every migration step is keyed
   (`owner_id`, entity id, content hash) so a retry after a crash does
   not duplicate data — the VH2 `commands` idempotency table
   (`vh2_runtime.py:415-417`) is the model.
5. **Offline still works.** IDB remains a per-campaign cache; if the
   bridge is unreachable, the app edits the cache and queues the delta
   (pattern: `worldBridgePendingDeletes`, `worlds/app/persistence.js:42-55`),
   syncing on reconnect — never silently diverging.

## 4. Phases

### Phase 0 — Freeze and inventory (no data movement)
Snapshot current revision per IDB key + bridge catalog; produce a
machine-readable manifest of every key/file that will be migrated.
Exit criterion: a dry-run report listing counts and byte sizes per
domain, reproducible from a clean checkout.

### Phase 1 — Central store, read-only mirror
Create `CONFIG_DIR/horde-studio.sqlite` (WAL, `user_version` migrations)
and a bridge sync endpoint that *exports* IDB records into it without
the app writing to the DB yet. Verify: for every world, the central
definition hash equals the bridge `.liv_definition` hash; for every
shard, gunzipped payload re-serialises to the same hash. This phase
validates the schema and the lossless claim on real data before any
write path changes.

### Phase 2 — Settings, characters, personas, rooms, presets, regex
Lowest-risk, small, frequently saved domains. Central store becomes
authoritative; browser reads via bridge, writes via bridge; IDB keeps a
cache copy. `globalSettings` moves except secrets (§5.3). Settings
mirror in `localStorage` is retired after two clean restarts.
Rollback: a feature flag reverts reads to IDB; the central rows are
ignored, not deleted.

### Phase 3 — Chat + memory, then world timelines (delta writes)
Chat sessions/messages first (normalised `messages` table + FTS5 if
available). Then world instances: migrate each `worldInstance:<id>`
shard once (gunzip → validate → insert, keeping `state` JSON for the
long tail + normalised `observations`/`relationships` projections).
New writes use **delta updates** (benchmark §2.5: 0.8–1.9 ms batched vs
2.2–32 ms full blob write; delta JSON 125–130× cheaper than full).
The `.liv_world` file becomes an on-demand export generated from the
central store. Bridge catalog reconciliation (`reconcileLivingWorldBridge`)
is replaced by revision comparison against the central DB.
Rollback: IDB shards are kept until Phase 5; the central DB is
re-derivable from them.

### Phase 4 — VH1 companions + VH2 decision
Migrate `companions`/`companionTimelines` the same way. Decide (open
decision §6 of the recommendation) whether `vh2-worlds.sqlite` merges
into the central DB (schema versioning must be preserved) or stays a
second file behind the same bridge — the latter is the safer default.
VH2 provider `api_key` columns get the secrets treatment (§5.3).

### Phase 5 — Retire IDB as authority
IDB holds only: bounded offline cache for the active campaign, plus
`embedding_cache`/`pipKnowledgeEmbeddings` (pure caches, regenerable).
`purgeAllData` semantics extend to the central DB with an explicit
confirmation and a pre-purge backup prompt. A final one-time
verification pass compares central vs IDB counts/hashes and reports
any residual key, which stays cached until the next successful sync.

## 5. Cross-device, multi-user, concurrency, security

### 5.1 Desktop / smartphone / tablet
Same bridge URL (LAN IP), same bearer-token flow as remote VH2
(`HORDE_VH2_REMOTE_MODE`, `horde_mcp_bridge.py:119-121`). No browser
storage is authoritative after Phase 5, so any browser on the LAN sees
the same saves. Touch/mobile UI is unchanged; the risk is network
latency on save — mitigate by keeping delta writes small (§4, Phase 3)
and by the offline queue (§3.5).

### 5.2 Shared saves & multiple users
`owner_id` on every mutable table; a save is visible to all devices
signed in as that user. Shared campaigns: a world instance can carry
`shared_with` owners; edits still go through revision checks, so two
devices editing the same timeline get a conflict, not a silent
overwrite — the existing `worldBridgeConflicts` recovery-copy behaviour
(`worlds/app/persistence.js:325-352`) is the UX precedent.
**Do not** give every user a separate DB file initially: one file,
per-row revisions, one writer. Separate files only if a security
requirement (per-user encryption) appears.

### 5.3 Secrets
Provider API keys stay **session-only by default** exactly as today
(`sessionStorage`, `state.js:314-336`); a central store must not
weaken this. `rememberApiKey` (today: plaintext in IDB) becomes a
secrets-vault feature (OS keychain via the bridge, or an
encrypted-at-rest table with a user passphrase) — a prerequisite for
LAN-shared use, tracked as open decision §6(2). VH2 self-host
`accessToken`s in `globalSettings.vh2SelfHosts` move with the vault,
not into the plain settings table.

### 5.4 LAN access control
Keep `127.0.0.1` binding as default (`.env.example`). LAN mode
(`0.0.0.0`) requires: bearer token ≥ 32 chars (reuse the VH2 check,
`horde_mcp_bridge.py:5515-5518`), origin allowlist, per-user login
session, and loopback-only routes staying loopback-only (backup restore,
media, always-on — see the `client_is_loopback()` gates throughout the
bridge). TLS: the bridge is plain HTTP today; for LAN use, put it
behind the existing private-host model (the `vh2SelfHosts` pattern) or
require the phone/tablet to be on a trusted network — do not expose
the bridge to a routable interface without TLS + token.

### 5.5 Concurrency
SQLite WAL allows concurrent readers + one writer; the bridge
serialises writers with `BEGIN IMMEDIATE` (VH2 pattern) and a
`busy_timeout` (VH2 backup already uses 300 s, `vh2_runtime.py:1385-1388`).
Optimistic concurrency on top: every write carries `expectedRevision`;
mismatch → conflict, no partial commit (IDB `setMultiple` transaction
semantics, `app.js:302-330`). Two tabs/devices on the same user get
the same protection as today's multi-tab conflict banner.

## 6. Lossless migration & verification

1. **Pre-flight:** export a full `.hordebackup` (existing
   `exportFullBackup`, `full-backup.js:298-375`) before Phase 1;
   refuse to migrate while a turn/reply is in flight (same guards as
   backup export, `full-backup.js:299-306`).
2. **Per-record verification:** hash (SHA-256, bridge precedent) of
   each source payload vs the central row; count check per domain;
   `PRAGMA integrity_check` (VH2 backup already runs it,
   `vh2_runtime.py:1451`).
3. **No destructive source removal** until two consecutive clean
   restarts + one successful export-from-central match the pre-migration
   backup. Deletions are tombstones first (`.liv_world.deleted`
   precedent), physical removal only in Phase 5.
4. **Rollback:** per phase, a flag reverts authority to IDB; central
   data is never deleted on rollback, only ignored. Full restore from
   the pre-migration `.hordebackup` remains possible via the existing
   `importFullBackup` path.
5. **VH2 lives:** migrated via the existing checkpoint/workspace
   restore (`/vh2/transfer-checkpoint`, `/vh2/workspace/restore*`),
   never by editing the SQLite file directly.

## 7. Backup & restore (target)

- **Automatic:** scheduled `VACUUM INTO` / online-backup snapshot of
  the central DB to a rotating set under `CONFIG_DIR/backups/`
  (VH2 already has `vh2_backup.py` and a storage optimiser;
  generalise it). Snapshot is taken after `wal_checkpoint(TRUNCATE)`.
- **Manual:** keep `.hordebackup` (ZIP) as the portable, shareable
  export — generated from the central store, with the same credential
  redaction (`redactGlobalSettingsCredentials`). World definitions
  remain exportable as `*.horde_world`; timelines as `.liv_world.zip`.
- **Restore:** import validates everything before touching live data
  (existing `validateBackupData` discipline, `full-backup.js:4-216`),
  restores VH2 service lives first, then one revision-checked
  transaction for browser-domain data; on failure, live data is
  unchanged (existing `importFullBackup` behaviour).
- **Purge:** deletes central DB + IDB cache + `localStorage` only
  after a pre-purge backup prompt (extends `purgeAllData`,
  `full-backup.js:520-548`).

## 8. Portability

The central store lives under `CONFIG_DIR` (APPDATA / Application
Support / XDG, `HORDE_CONFIG_DIR` override) — i.e. **outside the app
folder**, so moving the portable app folder does not move user data
(today the bridge's `worlds/` files do live in the app folder — an
existing portability wart this plan fixes for new data). The launcher
still needs only Python (+ staged Node for VH2 kernel) — no database
server, no extra service. A fresh portable copy on another machine
starts with an empty central store and imports via `.hordebackup` /
`.horde_world` / `.liv_world.zip` as today.

## 9. Risks

| Risk | Mitigation |
|---|---|
| Dual-write divergence during transition | One phase at a time, feature flags, revision checks, IDB kept until Phase 5 |
| Bridge down on phone/tablet | Offline IDB cache + delta queue, sync on reconnect |
| Secrets leakage on LAN | Vault prerequisite (§5.3); loopback-only backup/media routes |
| Migration loss on corrupt shard | Pre-migration `.hordebackup`; per-record hash verification; keep sources until two clean restarts |
| FTS5 not compiled in shipped Python | Verify in Phase 1; keyword search falls back to normalised row scans |
| VH2 merge breaks live lives | Default: keep `vh2-worlds.sqlite` separate behind the bridge (Phase 4 decision) |
