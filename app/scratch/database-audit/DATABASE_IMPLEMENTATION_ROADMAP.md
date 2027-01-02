# Horde Studio — Database Implementation Roadmap (Phase 2)

> **Plan only. No implementation, no migration was performed.**
> Refines `CENTRALIZED_USER_DATA_MIGRATION_PLAN.md` (Phase 1) with
> Phase-2 measurements and the WP03 constraint. Companion:
> `DATABASE_RUNTIME_VALIDATION.md` (evidence),
> `SHARED_PERSISTENCE_ARCHITECTURE.md` (target design),
> `SERVER_SIDE_SIMULATION_FEASIBILITY.md` (separate track).
> Every acceptance criterion is either a Phase-2 measured baseline
> or a checkable invariant. "Measured" numbers are from
> `scratch/database-audit/phase2/results/`.

## 0. Global rules (apply to every phase)

1. **One authority per datum, at all times.** A phase moves
   authority; it never runs two authorities in parallel. IDB
   copies after migration are caches with revision invalidation.
2. **WP03 freeze.** Branch `integration/upstream-20.0.2-wp03`
   is dirty (138 status lines at audit). Until that integration
   settles and is committed by its owner: **no edits to
   `virtual_humans/backend/vh2_runtime.py`,
   `horde_mcp_bridge.py` hot paths, `worlds/app/turn/controller.js`,
   or `index.html` script order.** Phases 1–2 work in scratch
   prototypes and new isolated files only.
3. **Feature flags + rollback by authority switch, not deletion.**
   Each phase ships behind a flag that reverts reads to the old
   authority; newly written central data is ignored, never
   deleted, on rollback.
4. **Validate before touching live data.** Every import/migration
   validates everything first (`full-backup.js:validateBackupData`
   discipline), then commits in one revision-checked transaction.
   Failure leaves live data unchanged.
5. **Pre-migration `.hordebackup`** before Phases 4–7, with the
   same in-flight guards as backup export (`full-backup.js:299-306`).
   No phase deletes source records until two consecutive clean
   restarts + one export-from-central match the pre-migration
   backup.
6. **Integrity checks are exit criteria, not suggestions:**
   `PRAGMA integrity_check`, per-record SHA-256 vs source,
   count checks per domain, VH2 `replay() == projection()['state']`
   where applicable, read-back verification of every written
   shard/row (pattern already proven in Phase 2 browser run).
7. **Acceptance metrics use the Phase-2 scripts** re-run
   unchanged. If a script cannot be re-run (browser needs system
   Chrome), the criterion is marked "manual, evidence required".

## 1. Phase 0 — Freeze, inventory, harness baseline (done by Phase 2)

**Status:** completed by this audit. Deliverables: the four
Phase-2 reports + `phase2/` scripts and raw JSON.
**Exit criterion (met):** reproducible baselines —
`safeJsonClone` 5.1/92.9 ms at 1,000/10,000 NPCs;
`commit_event` 30.9/116.3 ms at 1,002/5,002 entities;
`index_entities` 16.2/59.4 ms; path-guided delta prototype
20.8 ms at 5,002; `saveState({allWorldInstances})` 115.6/260.6 ms
at 1.3/12.7 MiB; repeat `saveState()` ~102 ms fixed;
`recall` 70.2 ms at 20,000 history entries.

## 2. Phase 1 — Shared storage kernel, offline only

**Goal:** prove the kernel in isolation; no productive writes.

- **Modules (new, isolated):** `persistence/store.py`
  (connect/migrate/transaction), `persistence/encode.py`
  (single `encode()` + `hash_canonical()`), `persistence/projection.py`,
  `persistence/retention.py`, `persistence/media.py`.
  Scratch prototypes first under `scratch/database-audit/phase2/`,
  promoted only after tests pass.
- **Affected productive files:** none (except `vh_maps_budget.py`
  adopting `store.py` in a later sub-step, after its own tests).
- **Dependencies:** none. Python stdlib only.
- **Risks:** kernel semantics drift from VH2's (e.g. `connect()`
  sets `auto_vacuum` only before first WAL creation —
  `vh2_runtime.py:497-501` — copy that subtlety exactly).
- **Integrity checks:** unit tests for encode round-trip,
  migration refusal on unknown `user_version`, transaction
  rollback on conflict, `integrity_check` after every test.
- **Acceptance:** FTS5 build gate recorded for this Python
  build (`ENABLE_FTS5` present, live `MATCH` — already verified
  in Phase 2); kernel tests green; `vh_maps_budget.py` behaviour
  unchanged (same rows, same timeout semantics or explicitly
  documented change).

## 3. Phase 2 — VH2 `entity_views` path-guided delta

**Goal:** remove the largest measured `commit_event` cost without
changing semantics. **Depends on:** Phase 1 kernel (or a
local-only implementation if the kernel is not yet adopted by
VH2). **WP03:** do not start until WP03 settles (rule 0.2);
prototype already exists in `phase2/measure_vh2_phase2.py`.

- **Modules:** `virtual_humans/backend/vh2_runtime.py`
  (`commit_event` passes its computed `changes` to the indexer;
  `index_entities` gains a delta path; `entity_projection`
  staleness switches to a world-level `projection_revision`
  marker), `virtual_humans/backend/vh2_entities.py` (path→kinds
  mapping, unknown paths → full rebuild).
- **Schema change:** one marker column on `worlds` (or a
  `projection_state` table), `user_version` 10 → 11, migration
  backfills the marker from a full rebuild, verified row-by-row.
- **Risks:** kernel state shape changes silently invalidating
  the path mapping (mitigation: fallback on unknown paths +
  `PROJECTION_VERSION` bump); `entity_projection` callers
  depending on per-row `revision` semantics (audit callers first).
- **Integrity checks:** for every commit in tests, delta result
  must equal full-rebuild result byte-for-byte in `data`
  (Phase-2 prototype already proves this for goal/place changes);
  `replay() == projection()` after maintenance; existing
  `scratch/vh2_*_audit.py` suite green.
- **Acceptance (measured, same script):** path-guided
  `index_entities` ≤ 25 ms at 5,002 entities (Phase-2 prototype:
  20.8 ms goal / 28.8 ms place *including* a recomputed delta —
  inside `commit_event` the delta is reused, so this is a hard
  ceiling, not a target); full-rebuild path unchanged for
  unknown-path commits; `commit_event` at 1,002 entities ≤ 22 ms
  (baseline 30.9 ms). Empty-delta commits do zero indexing work
  (assert via query count in test).

## 4. Phase 3 — VH2 transcript/library changed-id hints

**Goal:** remove the O(window) scan from every commit.
[Measured] `vh2_transcript.persist` alone: 7.7 ms for 200
messages, one changed.

- **Modules:** `virtual_humans/backend/vh2_transcript.py`,
  `virtual_humans/backend/vh2_library.py` (take a changed-id set
  derived from the commit delta; `SELECT` only those ids, plus
  one `MAX(position)`).
- **Risks:** a message added without a delta path (e.g. kernel
  internal) would be missed — mitigate by also diffing the
  inbox id set against `MAX(position)`-bounded recent rows on
  the first commit after upgrade, then trusting delta hints.
- **Integrity checks:** row set after every commit equals the
  full-scan result; `WINDOW` trimming unchanged
  (`vh2_transcript.py:80-83`); `resolve_player_knowledge`
  safety proof (`:43-51`) untouched.
- **Acceptance:** `vh2_transcript.persist` ≤ 2 ms at 200
  messages, one changed (baseline 7.7 ms, same isolated script);
  `commit_event` on small world ≤ 9 ms (baseline 13.9 ms).

## 5. Phase 4 — Shared store, read-only mirror for settings & reference data

**Goal:** schema + bridge routes proven on real (isolated)
data, still no authority change.

- **Modules:** `persistence/` service in bridge
  (`get_persistence_service()` singleton), `/persistence/*`
  routes gated by `origin_allowed` + `client_is_loopback`
  (local-only in this phase; LAN decision deferred),
  JS bridge client via composition ports.
- **Domains:** `settings` (non-secret), `characters`,
  `personas`, `rooms`, `presets`, `regexScripts` — small,
  frequently saved, Phase-1 Phase-2 equivalent.
- **Dependencies:** Phase 1. **Risks:** secret leakage via
  settings payload — mitigate by reusing
  `globalSettingsForDevicePersistence` semantics
  (`state.js:746-751`) and redaction on export; bridge down →
  browser keeps reading IDB cache (no authority yet, so no
  divergence possible).
- **Integrity checks:** per-record SHA-256 of source IDB value
  vs central row; count check per domain; dry-run report
  reproducible from a clean profile.
- **Acceptance:** dry-run on isolated profile: 100% of records
  hash-verified; zero productive writes before the Phase-5
  flag is on.

## 6. Phase 5 — Authority moves to the shared store (settings & reference data)

- **Modules:** `infrastructure/persistence/state.js`
  (`persistStateSnapshot` / `loadState` read/write via bridge
  client with IDB cache fallback), bridge routes become
  authoritative, `localStorage` settings mirror retired after
  two clean restarts.
- **Risks:** dual-write divergence (one phase, one domain set
  at a time; flag rollback to IDB authority), bridge latency on
  save (delta writes only — Phase 2 shows `worldRecordsForPersistence`
  itself is only 4.5–9.5 ms, so network is the new variable;
  measure in acceptance).
- **Integrity checks:** two clean restarts + export-from-central
  hash-match vs pre-migration `.hordebackup`; IDB cache
  invalidated by `revision` mismatch on load.
- **Acceptance:** `saveState()` repeat cost in the isolated
  browser harness drops below the ~102 ms fixed-cost baseline
  by at least 30% (target: bridge writes only changed domains;
  exact number recorded, not assumed). No data loss in the
  two-restart check.

## 7. Phase 6 — Chat + memory normalisation

- **Modules:** bridge message routes; `chat/memory/episodic.js`,
  `chat/memory/continuity.js` consume indexed queries;
  `infrastructure/persistence/embedding.js` keyword path moves
  to FTS5 (build-gated; fallback: row scans).
- **Schema:** `messages` + FTS5, `chat_sessions` JSON payload,
  memory retention metadata (priority windows from
  `vh2_memory.py` model).
- **Dependencies:** Phases 4–5; FTS5 gate (Phase 1).
- **Risks:** chat history is user-visible canon — retention
  must be archive-before-delete (§5.2 of validation), never
  summary-replacement; provider embedding calls stay
  browser-side until the secrets-vault decision.
- **Integrity checks:** message count + hash per session before/
  after; FTS5 `MATCH` returns exactly the rows a full scan
  returns on the test corpus; episodic consolidation outputs
  unchanged on fixture sessions.
- **Acceptance:** recall-equivalent keyword query ≤ 5 ms at
  20,000 messages (baseline: `recall` 70.2 ms at 20,000 history
  entries — different shape, so record both); no message lost
  in archive verification.

## 8. Phase 7 — World instances: delta writes, lazy shards, observation retention

- **Modules:** `worlds/app/persistence.js`
  (`worldRecordsForPersistence`, `persistPreparedWorldTurn`,
  `loadPersistedWorldInstances`), bridge instance routes,
  observation indexing in shared store.
- **Changes:** instance writes become delta-based (changed
  sessions/`entityStates` keys, not whole-shard re-clone);
  `loadPersistedWorldInstances` returns the index and
  decompresses lazily on first access; `entityStates.observations`
  gets priority retention + archive (currently uncapped,
  `session-state.js:883, 1193, 1493`); `.liv_world` becomes
  generated export.
- **Dependencies:** Phases 4–6 patterns. **Risks:** highest-risk
  phase — turn commits are the gameplay boundary. Mitigate:
  `worldTurnPersistenceFence` semantics preserved; bridge
  mirror becomes required only after the shared store is
  authoritative; keep IDB shards until Phase 9.
- **Integrity checks:** shard round-trip hash (gunzip →
  re-serialise → hash) per migrated instance; turn commit
  read-back (`verifyWorldPersisted` pattern) green in browser
  harness; observation archive verification (count + hash).
- **Acceptance:** `saveState({allWorldInstances:true})` at
  12.7 MiB ≤ 150 ms (baseline 260.6 ms); startup with 10
  synthetic shards: first-screen time not worse than Phase-2
  baseline (569 ms `loadStateMs` on empty profile — record
  with shards present, since Phase 2 could not measure this);
  `recall` over indexed observations ≤ 5 ms at 20,000 entries.

## 9. Phase 8 — VH1 companions

- **Modules:** `virtual_humans/frontend/companion-storage.js`
  (`saveVirtualHumansState` template/full scopes preserved),
  bridge companion routes, `messages` reuse from Phase 6.
- **Risks:** `companionThreads` mirror removal — verify every
  reader (`getCompanionThread`, `activateCompanionTimeline`)
  uses the query path; runtime capture (`persistCompanionRuntime`)
  ordering vs save scope.
- **Integrity checks:** timeline validation caps
  (`companion-storage.js:4-26`) enforced server-side too;
  message count/hash per session; `saveVirtualHumansState`
  templateOnly writes no timeline rows.
- **Acceptance:** template save writes only `companions` +
  `activeCompanionId` (assert via bridge log in test); full
  save round-trips a synthetic timeline byte-identically.

## 10. Phase 9 — Retire IDB authority; VH2 merge decision gate

- **IDB** holds only: bounded offline cache for the active
  campaign + regenerable caches (`embedding_cache`,
  `pipKnowledgeEmbeddings`).
- **Purge** (`full-backup.js:520-548`) extends to the central
  store with a pre-purge backup prompt.
- **VH2 merge gate:** merge `vh2-worlds.sqlite` into
  `horde-studio.sqlite` only if all hold: (a) `user_version`
  chain 0–10 migrates with `replay() == projection()` after;
  (b) kernel-version fingerprint behaviour unchanged; (c)
  Phase-2/3 VH2 optimisations landed and stable. Otherwise it
  stays a second file behind the same bridge — an acceptable
  end state, not a failure.
- **Acceptance:** fresh-profile import of a pre-migration
  `.hordebackup` restores all domains; IDB contains no
  authoritative record after a clean restart (key audit script).

## 11. Phase 10 — Server-side simulation (separate track)

Governed by `SERVER_SIDE_SIMULATION_FEASIBILITY.md`, not by
storage phases. Entry condition: Phases 5–8 stable. The jobs
queue and idempotency tables from the shared kernel are the
prerequisites; the simulation itself moves domain by domain
(VH2 pattern: deterministic tick server-side, model calls at
the boundary). No storage phase depends on Phase 10.

## 12. Risk register (cross-phase)

| Risk | Mitigation | Phase |
|---|---|---|
| WP03 work overwritten / integration blocked | Rule 0.2 freeze; new files only until WP03 settles | all |
| Dual-write divergence | One authority switch per phase, feature flag, revision checks | 5–8 |
| Bridge down on phone/tablet | IDB offline cache + delta queue (`worldBridgePendingDeletes` precedent), sync on reconnect | 5+ |
| Secrets leakage on LAN | Vault prerequisite; loopback-only backup/media routes; `remote_surface_allowed` gating | 4+ |
| Migration loss on corrupt shard | Pre-migration backup; per-record hash; sources kept until two clean restarts | 4–8 |
| FTS5 missing in a shipped Python build | Phase-1 build gate; indexed row-scan fallback | 1, 6 |
| VH2 merge breaks live lives | Default: keep separate; merge only at gate with replay verification | 9 |
| `entity_projection` staleness after delta indexing | World-level `projection_revision` marker (Phase 2) | 2 |
| Observation retention deletes canon | Archive-before-delete; priority ≥2 + pinned permanent; invariant check or rollback | 7 |

## 13. What Phase 2 deliberately does not schedule

- PostgreSQL / DuckDB migration (no measured benefit; see
  architecture §1).
- Server-side model calls (secrets-vault decision first;
  see feasibility report).
- Any change to `*.horde_world` definition format or
  `.hordebackup` contract.
- Rewriting `safeJsonClone` (Phase 2: it is the fastest clone
  at scale; reduce clone *sites* only with proof).
