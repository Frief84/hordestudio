# Horde Studio — Database Audit Phase 3: Acceptance Test Preparation

> **Preparation only.** No productive code was changed, no migration was
> performed, no dependency was installed, no commit or branch switch was
> made. Everything in this directory is isolated test material:
> synthetic fixtures, harnesses that write only to
> `results/` (temp dirs inside it, cleaned up), and documentation.
> The WP03 integration (`integration/upstream-20.0.2-wp03`, dirty tree)
> was not touched.

This phase does **not** re-run the Phase 1/2 analyses. It turns the
Phase 1/2 evidence into executable acceptance criteria that the future
implementation of the shared persistence architecture
(`../SHARED_PERSISTENCE_ARCHITECTURE.md`,
`../DATABASE_IMPLEMENTATION_ROADMAP.md`) can be gated on.

## How to run

From `app/`:

```sh
python scratch/database-audit/phase3/harness/run_all.py
```

Individual harnesses: see the header of each file. Browser and VH2
steps need system Chrome / Node on PATH; use
`run_all.py --skip-browser` / `--skip-vh2` only when unavailable, and
record the skip as BLOCKED evidence, not as a pass. `run_all.py` writes
`results/ACCEPTANCE_RUN_SUMMARY.md` and `.json`.

## What is here

| File | Purpose |
|---|---|
| `ACCEPTANCE_MATRIX.csv` | Machine-readable acceptance matrix: 76 criteria with measurable thresholds, Phase 1/2 baselines, method, status, gate. |
| `ACCEPTANCE_MATRIX.md` | Human-readable reading of the matrix, status semantics, and how `PASS-PREP` differs from acceptance of the future store. |
| `MIGRATION_INTEGRITY_CONTRACT.md` | The IDB → SQLite contract: domain manifest, hashing, counts, revisions, tombstones, two-restart gate, crash-during-migration rules. |
| `OFFLINE_VS_BROWSER_CACHE.md` | Browser cache vs true offline operation; what offline sync would require and why it is **out of scope** for the target architecture. |
| `PERFORMANCE_BASELINES.md` | Pre-migration baselines (Phase 1/2 numbers + Phase 3 `perf_*` harnesses) and the post-migration comparison protocol. |
| `BACKUP_RESTORE_AND_PORTABLE.md` | Backup completeness, restore atomicity, secrets redaction, and portable-package / `CONFIG_DIR` checks. |
| `ADAPTER_CONTRACT.md` | How the future implementation plugs into these harnesses without rewriting the assertions. |
| `fixtures/` | Deterministic synthetic fixtures (seed 42) + `expected_hashes.json` manifest. Regenerate with `fixtures/generate_fixtures.py`. |
| `harness/` | Isolated harnesses (Python/Node), `common.py` isolation guard, `run_all.py`. |
| `results/` | Generated evidence (per-harness JSON, perf JSON, run summary). Regenerated on every run; not hand-edited. |

## Status semantics

- **PASS-PREP** — a Phase-3 harness executes this criterion today
  against real current code (or, for the SQLite contract probe, against
  a clearly labelled reference-only schema) and passes. It proves the
  contract is executable and the current behaviour is pinned.
- **PARTIAL-PREP** — part of the criterion is proven today; the rest
  needs the future store/bridge.
- **PENDING** — needs the future shared-store implementation (or a
  bridge/browser integration harness that does not exist yet). These
  are the acceptance gates, not preparation results.
- **SKIP** (in result JSON only) — environment-dependent check whose
  precondition is missing (e.g. no Chrome, no Node, no FTS5). A SKIP is
  evidence of a blocked gate, never a pass.

The reference schema in `harness/test_sqlite_contract_probe.py` is
**not** the target schema. It exists so that crash, concurrency,
idempotency and projection rules can be executed before the real store
exists. The real implementation must pass the same intents via
`ADAPTER_CONTRACT.md`.

## Source inventory (what was read, not re-analysed)

Phase 1: `DATABASE_STORAGE_INVENTORY.md`, `DATABASE_PERFORMANCE_AUDIT.md`,
`DATABASE_BENCHMARK_RESULTS.md`, `DATABASE_ARCHITECTURE_RECOMMENDATION.md`,
`CENTRALIZED_USER_DATA_MIGRATION_PLAN.md` + `benchmark_storage.py`,
`benchmark_js_serialize.js`, `results/`.

Phase 2: `DATABASE_RUNTIME_VALIDATION.md`,
`SHARED_PERSISTENCE_ARCHITECTURE.md`, `DATABASE_IMPLEMENTATION_ROADMAP.md`,
`SERVER_SIDE_SIMULATION_FEASIBILITY.md` + all `phase2/*.py|js` and
`phase2/results/*.json`.

Production surfaces checked only where a harness needed a contract
anchor: `worlds/living_world_storage.py`, `virtual_humans/backend/vh2_runtime.py`
(encode/delta/commit/commands/replay), `app.js` HordeDB,
`worlds/app/persistence.js` (shard format), `infrastructure/transfer/full-backup.js`
+ `large-archive.js`, `virtual_humans/human-package.js`,
`virtual_humans/frontend/companion-storage.js`,
`worlds/app/session-state.js`, `scripts/portable-package.py`,
`horde_mcp_bridge.py` CONFIG_DIR resolution.

## Constraints honoured

- Work confined to `scratch/database-audit/phase3/` (this directory).
- Synthetic data only; no productive save, world, human or timeline
  was read or written. Harness temp dirs live inside `results/` and
  are removed; the browser harness uses a fresh isolated profile.
- No migration, no shared-store implementation, no new dependencies.
- No commits, no branch switches, WP03 files untouched.
- `scratch/` is git-ignored (`/scratch/` in `.gitignore`), so nothing
  here can be committed accidentally.
