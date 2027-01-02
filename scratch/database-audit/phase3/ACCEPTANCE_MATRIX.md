# Phase 3 — Acceptance Matrix (human-readable)

Machine-readable source: `ACCEPTANCE_MATRIX.csv` (76 criteria, unique IDs,
all rows parse with 10 columns). This document explains the matrix;
the CSV is authoritative for thresholds and statuses.

## How to read a row

Each criterion has: a **measurable criterion** (what must hold, in
numbers), the **Phase 1/2 baseline** (measured, or "code reviewed only"
where nothing was executed), a **target threshold**, the **method /
harness**, a **status**, and the **roadmap gate** phase that must not
pass without it.

Statuses:

- `PASS-PREP` (33) — executable today against real current code or the
  reference-only SQLite contract probe. Evidence is in `results/`.
- `PARTIAL-PREP` (5) — part proven, rest needs the future store.
- `PENDING` (38) — acceptance gate for the future implementation. A
  PENDING row is not a failure of Phase 3; it is the point of Phase 3:
  the criterion, threshold and method are fixed *before* implementation
  starts, so the implementation cannot quietly redefine success.

## Coverage by domain

| Domain | Criteria | What it gates |
|---|---|---|
| Migration integrity (MIG) | 7 | Hash/count verification, backup gate, two-restart rule, version refusal |
| Roundtrip (RT) | 9 | gzip shards, `storageEncode`, `.liv_world`, `.hordebackup`, human packages, `*.horde_world`, VH2 checkpoints, legacy formats |
| World state / user data (DOM) | 10 | Instances, observations, relationships, goals, quests, chat/memory, reference data, retention, VH1, video/caches |
| Transactions (TX) | 7 | Revision checks, rollback, crash before/after commit, abort atomicity, crash during migration, torn files |
| Concurrency (CON) | 5 | WAL readers, serialised writers, multi-tab, LAN clients, single writer per datum |
| Idempotency (IDEM) | 5 | Command replay, key reuse, duplicate imports, crash-before-ack retry, media dedup |
| Projections (PROJ) | 6 | Projection == state, replay == state, delta == rebuild, empty delta, staleness marker, FTS5 == scan |
| Performance (PERF) | 7 | Baselines recorded, `saveState` fixed cost, instance save at scale, `commit_event`, recall, startup, statistics |
| Backup (BKP) | 8 | Completeness, real validator, atomic restore, retry-safe restore, SQLite backup, redaction, emergency flag, purge |
| Portable (PORT) | 4 | No state in ZIP, `CONFIG_DIR` relocation, stdlib-only, fresh-profile import |
| Offline (OFF) | 4 | Cache vs authority, offline queue, **offline sync out of scope**, cache invalidation |
| Security (SEC) | 2 | Session-only secrets, loopback by default |
| Gates (GATE) | 2 | WP03 freeze, no productive change in Phase 3 |

## Findings already produced by the preparation harnesses

These are evidence, not opinions; each is reproducible with
`harness/run_all.py`:

1. **Multi-tab divergence is real at load.** In an isolated profile,
   tab A stabilised at `stateRevision` 9 while tab B's `loadState`
   backfills moved it to 13. The stale tab's write was correctly
   rejected and the fresh tab's write landed (BID-05/06). The future
   per-row revision checks must preserve exactly this behaviour.
2. **`save_definition(..., None)` conflicts once a timeline exists**
   (legacy revision derived from `catalog()`), so definition-first
   ordering matters (LWS-03b). The migration must carry the legacy
   revision forward, not assume `None`.
3. **`recall()` returns up to 8 JSON records, one per line**
   (`turn-context.js:356`), not an array — a detail the future indexed
   recall must reproduce byte-for-byte in result shape.
4. **`large-archive` extracts only data-URLs > 64 KiB**; smaller ones
   stay inline (ARC-07). Media handling in the future store must not
   assume every data-URL becomes a file.
5. **VH2 `replay()` equals the stored state** after a commit and
   `entity_projection()` matches `vh2_entities.entities(state)`
   (VH2-11/12) — the baseline PROJ-01/02 gates must hold.

## What PASS-PREP does not prove

- Nothing about the future `horde-studio.sqlite` schema, bridge routes,
  or authority switches. The SQLite contract probe proves the *rules*
  are satisfiable with stdlib SQLite; it is not the store.
- `validateBackupData()` itself was not executed (browser factory with
  Blob ports). BKP-02 is PENDING until the browser harness loads the
  real factory. BKP-01/06/07 are fixture-level only.
- LAN multi-client conflict (CON-04) needs a running bridge; the
  loopback-only probe for it does not exist yet.
- PROJ-05 (projection staleness marker) is expected to **fail** on
  current code until roadmap Phase 2 lands — that is the gate working
  as intended.

## Exit criteria for Phase 3 (this preparation)

1. `run_all.py` passes (or records only environment SKIPs with reasons).
2. Every CSV row has a measurable criterion, a baseline, a threshold,
   a method and a status — no "should be fine" rows.
3. Fixtures regenerate deterministically and their hashes verify.
4. `git status --short` shows changes confined to
   `scratch/database-audit/phase3/`.
