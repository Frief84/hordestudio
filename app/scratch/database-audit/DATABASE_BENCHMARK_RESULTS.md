# Horde Studio — Isolated Benchmark Results

> Synthetic data only. No productive save, world, human or timeline was
> read or written. Reproduce with:
> `python scratch/database-audit/benchmark_storage.py` (SQLite/JSON/gzip)
> and `node scratch/database-audit/benchmark_js_serialize.js` (JS serialisation).
> Raw data: `results/results.json`, `results/results.csv`,
> `results/js_serialize.json`. Scripts are the source of truth for the
> numbers below; this file is a summary + interpretation.

## 1. Conditions

- Machine/code: Python 3.13.15 (MSC v.1944, Windows), Node v24.11.1,
  SQLite 3.50.4 (Python stdlib). Disk: local filesystem (NTFS), temp DB
  files created under `scratch/database-audit/results/` and deleted after
  each run. No other benchmark was running.
- SQLite settings match production VH2 (`vh2_runtime.py:connect()`):
  `journal_mode=WAL`, `synchronous=FULL`, `foreign_keys=ON`, `timeout=30`,
  `isolation_level=None` with explicit `BEGIN IMMEDIATE`/`COMMIT`.
- Data shape (identical in Python and Node): per NPC — id/name/location/
  mood/goal, **10 observations** (~85-char text each), **4 relationship
  entries**; world-level **500 history messages**. This is a *stress shape*,
  not a measured real-world distribution (no real save was inspected for
  sizes). 10,000 NPCs ≈ 100,000 observations, ~40,000 relationships,
  15.1 MiB JSON.
- Repetitions: 5 (Python) / 5 (Node `stringify`), 2–3 for parse/gzip and
  for N=10,000. Reported values are **medians** (min in `results.json`).
  Bulk-load was measured once or twice because it rebuilds the file.
- **Caveats (read before quoting):**
  1. Python `json` is not JS `JSON.stringify`; Node numbers are the
     JS-side proxy, Python numbers are the SQLite-side proxy. Do not
     compare across languages.
  2. `incr_sqlite_blob_full_update` uses a **pre-serialised** payload
     (measures DB write only); `sqlite_blob_full_update_1txn` includes
     `json.dumps` inside the timed call. They are not comparable to each
     other.
  3. `vh2style_entity_views_delta_only` serialises each changed NPC inside
     the timed loop; `incr_sqlite_norm_batched_1txn` uses precomputed rows.
  4. Mutation uses `random.Random(7)` with a 1% hit rate: **0 NPCs change
     for N=10 and N=100**, 8 for N=1,000, 93 for N=10,000. Incremental
     results for N=10/100 are therefore near-zero/no-op artefacts and are
     flagged `†` below.
  5. No IndexedDB, no browser, no HTTP/bridge, no model calls, no
     `safeJsonClone` (manual recursive clone in `value-shapes.js`) — all
     explicitly **not benchmarked**. See §5.

## 2. Results (medians)

### 2.1 Serialisation — Python `json` / `gzip`

| NPCs | JSON bytes | gzip bytes | stringify | parse | gzip serialise |
|---:|---:|---:|---:|---:|---:|
| 10 | 66,708 | 2,544 | 0.41 ms | 0.38 ms | 0.44 ms |
| 100 | 204,958 | 10,813 | 1.35 ms | 3.08 ms | 2.69 ms |
| 1,000 | 1,585,363 | 99,631 | 13.2 ms | 14.7 ms | 13.4 ms |
| 10,000 | 15,489,393 | 1,064,740 | 143 ms | 164 ms | 139 ms |

### 2.2 Serialisation — Node (JS proxy for `JSON.stringify`)

| NPCs | `JSON.stringify` | `JSON.parse` | clone via stringify+parse | `structuredClone` |
|---:|---:|---:|---:|---:|
| 10 | 0.22 ms | 0.18 ms* | 0.36 ms | 0.49 ms* |
| 100 | 0.55 ms | 0.76 ms | 1.28 ms | 2.33 ms |
| 1,000 | 4.85 ms | 6.68 ms | 9.67 ms | 18.0 ms |
| 10,000 | 42.4 ms | 80.3 ms | 158 ms | 444 ms |

\* N=10 parse/clone medians are noisy (2 reps, warm-up); do not quote.
Scaling is linear in all four columns. `structuredClone` is ~2.8× the JSON
round-trip at 10,000 NPCs — relevant because `safeJsonClone` is a manual
recursive walk, not a native clone (not directly measured).

### 2.3 SQLite — blob (VH2 `worlds.state` style) vs normalised

| NPCs | blob insert (1 txn, incl. serialise) | blob update (incl. serialise) | blob write only (pre-serialised) | normalised bulk load (1 txn, indexed) | normalised file | blob file |
|---:|---:|---:|---:|---:|---:|---:|
| 10 | 1.41 ms | 1.18 ms | 0.04 ms† | 15.4 ms | 98,304 B | 77,824 B |
| 100 | 2.74 ms | 2.04 ms | 0.08 ms† | 14.7 ms | 266,240 B | 217,088 B |
| 1,000 | 20.1 ms | 16.5 ms | 2.23 ms | 53.7 ms | 1,859,584 B | 1,597,440 B |
| 10,000 | 274 ms | 168 ms | 31.7 ms | 467 ms | 17,879,040 B | 15,515,648 B |

Normalised load is slower than blob insert at every size (more rows,
index maintenance, WAL fsyncs) and stores *more* bytes than the blob
(17.9 MiB vs 15.5 MiB at 10,000) — because observations/relationships
were stored as separate rows while the blob kept them in one string.
Normalisation buys query speed, not space, for this shape.

### 2.4 Lookups — indexed vs unindexed vs in-memory

| NPCs | SQLite obs lookup indexed | SQLite obs lookup **unindexed** | SQLite by-location indexed | by-location unindexed | in-memory linear scan | in-memory dict |
|---:|---:|---:|---:|---:|---:|---:|
| 10 | 0.026 ms | 0.036 ms | 0.014 ms | 0.016 ms | 0.006 ms | ~0.3 µs |
| 100 | 0.030 ms | 0.074 ms | 0.016 ms | 0.020 ms | 0.21 ms | ~0.5 µs |
| 1,000 | 0.054 ms | 0.556 ms | 0.069 ms | 0.084 ms | 0.64 ms | ~0.2 µs |
| 10,000 | 0.027 ms | **22.0 ms** | 0.304 ms | 1.41 ms | **17.1 ms** | ~0.6 µs |

Relationship-pair lookup (PK, both variants): 0.015–0.027 ms at all sizes.
Indexing matters only once the table is large (obs lookup: 10× at 1,000,
**~800× at 10,000**); at 10–100 NPCs everything is sub-0.1 ms either way.
In-memory linear scans degrade linearly (17 ms at 10,000) while a dict
lookup stays constant — the gap is structural, not engine-specific.

### 2.5 Incremental vs full (1% of NPCs changed)

| NPCs | changed | JSON full | JSON delta | SQLite blob full write | SQLite norm batched (1 txn) | SQLite norm autocommit/row | entity_views rebuild all | entity_views delta |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 10 | 0† | 0.40 ms | 0.003 ms† | 0.04 ms† | 0.05 ms† | 0.000 ms† | 0.83 ms | 0.06 ms† |
| 100 | 0† | 1.37 ms | 0.003 ms† | 0.08 ms† | 0.05 ms† | 0.000 ms† | 2.96 ms | 0.07 ms† |
| 1,000 | 8 | 15.5 ms | 0.12 ms | 2.23 ms | 0.79 ms | 5.21 ms | 26.3 ms | 0.98 ms |
| 10,000 | 93 | 133 ms | 1.07 ms | 31.7 ms | 1.92 ms | 49.3 ms | 325 ms | 38.0 ms |

Findings at meaningful change counts (1,000 / 10,000):
- Delta JSON serialisation is **130× / 125× cheaper** than full.
- Batched normalised update is **2.8× / 16× cheaper** than a full blob
  write and **6.6× / 26× cheaper** than autocommit per-row writes
  (WAL fsync per row dominates the autocommit column).
- Rebuilding all `entity_views` is the most expensive operation measured
  at 10,000 NPCs (325 ms) — more than a full blob write. This directly
  supports the §1.2 finding about VH2 `index_entities`.
- † N=10/100 rows are artefacts of zero changed NPCs; they only prove the
  measurement harness, not incremental behaviour.

## 3. Direct answers to the requested benchmark list

| Requested benchmark | Status |
|---|---|
| Read/write large data volumes | Done (§2.1, §2.3) |
| Indexed vs unindexed queries | Done (§2.4) |
| NPC memories (observations) & relationships | Done (§2.4, §2.5) |
| Incremental vs full storage | Done (§2.5) |
| Single writes vs batched transactions | Done (§2.5, autocommit vs 1 txn) |
| World sizes 10 / 100 / 1,000 / 10,000 NPCs | Done (all sections) |
| JS serialisation (`JSON.stringify`, clone) | Done, Node (§2.2) |

## 4. Interpretation (measured only)

1. **Serialisation cost is linear and unavoidable for blob/full formats**;
   at 1,000 NPCs a single full serialise+parse cycle is ~28 ms (Python) /
   ~12 ms (Node) — small per turn, but it is paid repeatedly per turn
   (manifest clone, shard, bridge file) and multiplied by every campaign
   at startup.
2. **Normalised SQLite is not faster to write** than a blob for this shape;
   it is dramatically faster to *query* at scale (800× on observations at
   10,000). The trade is write cost for read locality — exactly what VH2
   already chose, and what the world store has not.
3. **Transactions dominate write cost**: one `BEGIN IMMEDIATE` +
   `executemany` + `COMMIT` beats per-row autocommit by 7–26×.
4. **Delta wins everywhere** it was measurable, by 1–2 orders of magnitude.
   The current world save path already diffs *which shards* to write but
   not *what changed inside* a shard — §2.5 is the cost of that gap.
5. **File size**: gzip shrinks the synthetic world 26× (1,000 NPCs) and
   14.5× (10,000) vs raw JSON; normalised SQLite is *larger* than the blob
   file. Compression helps storage, not CPU.

## 5. Explicitly not benchmarked (and why)

- **IndexedDB** (read/write, gzip shards, `storageEncode`): needs a real
  browser harness; Playwright is a devDependency, but running browser
  audits was excluded ("no full regression tests") and the IDB API is
  not available in Node/Python. Proxy used: Python `json`/`gzip` +
  Node `JSON.stringify`.
- **PostgreSQL / DuckDB**: not installed, no server available, and
  installing dependencies was prohibited. Evaluation is therefore
  architectural (§DATABASE_ARCHITECTURE_RECOMMENDATION.md), not measured.
  Any claim that they would be faster/slower than SQLite here is
  theoretical.
- **`safeJsonClone`, `HordeDB.setMultiple`, bridge file round-trip,
  `commit_event`, simulation ticks, context assembly, embedding search**:
  app code, not loaded by these isolated benchmarks by design.
- **Concurrency** (multi-tab / multi-client, WAL contention): single
  connection, single process. The IDB revision check and VH2
  `BEGIN IMMEDIATE` are analysed in the inventory, not load-tested.
