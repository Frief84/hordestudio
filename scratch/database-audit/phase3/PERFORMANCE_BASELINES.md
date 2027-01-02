# Performance Baselines: Pre- vs Post-Migration

Phase 3 records the **pre-migration** side of every comparison so the
later implementation cannot move the goalposts. Post-migration runs
must use the same harnesses, same fixtures, same machine, same
median-of-reps discipline (PERF-07).

## 1. Phase 1 baselines (synthetic, isolated)

From `../DATABASE_BENCHMARK_RESULTS.md` (Python 3.13.15, Node
v24.11.1, SQLite 3.50.4, NTFS):

- Full serialise: 13.2 ms (1,000 NPCs) → 143 ms (10,000);
  delta serialise 130× cheaper at meaningful change counts.
- Blob full write (pre-serialised): 2.23 ms (1,000) → 31.7 ms (10,000);
  batched normalised update 0.79 / 1.92 ms.
- Observation lookup indexed vs unindexed: 0.054 ms vs 0.556 ms at
  1,000; 0.027 ms vs **22.0 ms** at 10,000 (~800×).
- `entity_views` full rebuild: 26.3 ms (1,000) → 325 ms (10,000);
  delta-only 0.98 / 38.0 ms.

## 2. Phase 2 baselines (real code, synthetic data)

From `../DATABASE_RUNTIME_VALIDATION.md` §3 (raw JSON in
`../phase2/results/`):

| Measurement | Baseline |
|---|---|
| `safeJsonClone` | 5.1 ms (1,000 NPCs) / 92.9 ms (10,000) — fastest of clone primitives |
| `commit_event`, one goal change | 30.9 ms (1,002 entities) / 116.3 ms (5,002) |
| `index_entities` full rebuild | 16.2 ms (1,002) / 59.4 ms (5,002) — 51–56% of `commit_event` |
| Path-guided delta prototype | 20.8 ms (goal) / 28.8 ms (place) at 5,002, byte-identical |
| `vh2_transcript.persist` | 7.7 ms for 200 messages, one changed |
| `saveState({allWorldInstances})` | 115.6 ms (1.3 MiB) / 260.6 ms (12.7 MiB) |
| Repeat `saveState()`, no change | **~102 ms fixed cost** at all tested sizes |
| `recall()` | 70.2 ms at 20,000 history entries (linear rescan) |
| `loadState` (empty profile) | 569 ms `loadStateMs` / 613 ms `readyMs` |
| Tick (drift + scaffolding only) | 5.52 ms (1,000 NPCs) — full tick unmeasured |

## 3. Phase 3 baselines (this directory)

`harness/perf_baseline.py` and `harness/perf_baseline.js` re-measure
the structural parts on demand and write `results/perf_python.json`
and `results/perf_js.json`. They assert only structural ratios
(delta ≪ full, indexed ≤ unindexed), never absolute milliseconds,
because absolute numbers are machine-dependent. Recorded on the
preparation machine (first run):

- Python: JSON serialise 1.34 ms (100 NPCs) / 12.3 ms (1,000);
  indexed observation lookup 0.025 / 0.027 ms vs unindexed
  0.07 / 0.78 ms; real `vh2_runtime.encode` / `delta` and
  `LivingWorldStore` save/load on the fixture measured in the same
  file.
- JS: `safeJsonClone` 4.4–5.3 ms (1,000) / ~75 ms (10,000);
  `recall` ~21–23 ms (5,000) / ~49–56 ms (20,000).

Re-run with `--full` on the Python harness for N=10,000 when a
post-migration comparison needs the largest size.

## 4. Post-migration comparison protocol

For each PERF row in `ACCEPTANCE_MATRIX.csv`:

1. Same machine, same Python/Node/SQLite versions (record in
   `results/` meta, as Phase 1/2 did). If the build changes, record
   both and do not silently compare across builds.
2. Same fixture shape (10 observations + 4 relationships per NPC,
   500 history messages; VH2 entity inflation as in
   `../phase2/measure_vh2_phase2.py`).
3. Medians of ≥3 reps (5 where cheap); discard warm-up; keep raw
   JSON. Single-rep or min-only claims are not evidence.
4. Report the baseline number, the post-migration number, and the
   ratio. Thresholds are in the matrix (e.g. PERF-02: ≥30% reduction
   of the ~102 ms fixed cost; PERF-03: ≤150 ms at 12.7 MiB;
   PERF-04: `commit_event` ≤22 ms at 1,002, path-guided index
   ≤25 ms at 5,002; PERF-05: recall ≤5 ms at 20,000 with identical
   result sets).
5. `commit_event` must reuse the delta already computed inside the
   commit. A post-migration number obtained by recomputing the delta
   for the indexer is not comparable to the Phase 2 prototype
   estimate and must be flagged as such.
6. PERF-06 (startup with shards) is a *record first* gate: Phase 2
   could not measure shard decompression at scale. The post-migration
   run with 10 synthetic shards becomes the new baseline; regression
   is judged against it plus the 569 ms empty-profile reference.
