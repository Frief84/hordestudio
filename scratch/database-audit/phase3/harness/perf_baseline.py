#!/usr/bin/env python3
"""Phase-3 PRE-migration performance baseline (re-runnable).

Records the numbers a post-migration run must be compared against.
No absolute pass/fail on milliseconds (machine-dependent); the harness
only asserts structural ratios (delta << full, indexed <= unindexed at
scale) and writes results/perf_python.json. Compare medians on the same
machine/build, reps >= 3, warm-up rep discarded by the caller protocol
in PERFORMANCE_BASELINES.md.

Run: python scratch/database-audit/phase3/harness/perf_baseline.py [--full]
--full adds N=10000 (slower). Default quick run: N=100, 1000.
"""
import argparse
import gzip
import json
import os
import pathlib
import random
import sqlite3
import statistics
import sys
import time

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from common import APP_DIR, ensure_inside_phase3, RESULTS_DIR, canonical, timed

TEXT = "The market bell rings and Mara buys bread while rain falls on the cobbles. "
OBS_PER_NPC = 10
HISTORY = 500


def make_world(n, seed=42):
    rng = random.Random(seed)
    npcs = []
    for i in range(n):
        npcs.append({
            "id": f"npc_{i:06d}", "name": f"NPC {i}", "location": f"loc_{i % 20}",
            "mood": rng.randint(-10, 10), "goal": "find work",
            "observations": [{"at": j, "text": TEXT + f"({i}:{j})",
                              "actor": f"npc_{rng.randrange(n):06d}"} for j in range(OBS_PER_NPC)],
            "relationships": {f"npc_{rng.randrange(n):06d}": {"score": rng.randint(-5, 5), "label": "acquaintance"}
                              for _ in range(4)},
        })
    return {"id": "synthetic", "npcs": npcs,
            "history": [{"role": "player", "text": TEXT + str(i)} for i in range(HISTORY)]}


def connect(path):
    db = sqlite3.connect(path, timeout=30, isolation_level=None)
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("PRAGMA journal_mode=WAL")
    db.execute("PRAGMA synchronous=FULL")
    return db


def build_norm_db(path, world, indexed):
    for suffix in ("", "-wal", "-shm"):
        try:
            os.unlink(path.with_suffix(path.suffix + suffix) if suffix else path)
        except OSError:
            pass
    db = connect(path)
    db.execute("CREATE TABLE observations(id INTEGER PRIMARY KEY, npc_id TEXT NOT NULL, at INTEGER NOT NULL, text TEXT)")
    db.execute("BEGIN IMMEDIATE")
    db.executemany("INSERT INTO observations(npc_id,at,text) VALUES (?,?,?)",
                   [(n["id"], o["at"], o["text"]) for n in world["npcs"] for o in n["observations"]])
    db.execute("COMMIT")
    if indexed:
        db.execute("CREATE INDEX idx_obs_npc ON observations(npc_id, at)")
    return db


def measure_size(n, reps):
    world = make_world(n)
    raw = json.dumps(world, separators=(",", ":")).encode()
    out = {"npcs": n, "json_bytes": len(raw)}
    out["json_full_serialize"] = timed(lambda: json.dumps(world, separators=(",", ":")), reps)
    out["json_full_parse"] = timed(lambda: json.loads(raw), max(2, reps // 2))
    out["json_gzip_serialize"] = timed(lambda: gzip.compress(raw, 6), max(2, reps // 2))
    # 1% delta document (Phase-1 shape; N<100 changes nothing - flagged).
    rng = random.Random(7)
    changed = [npc for npc in world["npcs"] if rng.random() < 0.01]
    out["delta_serialize"] = timed(lambda: json.dumps({"changed": changed}, separators=(",", ":")), reps)
    out["changed_count"] = len(changed)
    # SQLite blob (pre-serialised payload: DB write only).
    tmp = pathlib.Path(RESULTS_DIR) / f"perf_{n}.db"
    db = connect(tmp)
    db.execute("CREATE TABLE worlds(id TEXT PRIMARY KEY, revision INTEGER NOT NULL, state TEXT NOT NULL)")
    db.execute("BEGIN IMMEDIATE"); db.execute("INSERT INTO worlds VALUES ('synthetic',1,?)", (raw.decode(),)); db.execute("COMMIT")
    out["sqlite_blob_full_write_preserialised"] = timed(
        lambda: (db.execute("BEGIN IMMEDIATE"),
                 db.execute("UPDATE worlds SET revision=revision+1, state=? WHERE id='synthetic'", (raw.decode(),)),
                 db.execute("COMMIT")), reps)
    db.close()
    target = world["npcs"][n // 2]
    indexed_db = build_norm_db(tmp, world, indexed=True)
    out["sqlite_obs_lookup_indexed"] = timed(
        lambda: indexed_db.execute("SELECT * FROM observations WHERE npc_id=? ORDER BY at", (target["id"],)).fetchall(), reps)
    indexed_db.close()
    unindexed_db = build_norm_db(tmp, world, indexed=False)
    out["sqlite_obs_lookup_unindexed"] = timed(
        lambda: unindexed_db.execute("SELECT * FROM observations WHERE npc_id=? ORDER BY at", (target["id"],)).fetchall(), reps)
    unindexed_db.close()
    for suffix in ("", "-wal", "-shm"):
        try:
            os.unlink(tmp.with_suffix(tmp.suffix + suffix) if suffix else tmp)
        except OSError:
            pass
    return out


def measure_real_modules(tmpdir):
    """Real vh2_runtime.encode/delta + LivingWorldStore save/load on the fixture."""
    out = {}
    try:
        from virtual_humans.backend.vh2_runtime import delta, encode
        fixture = json.loads((APP_DIR / "scratch/database-audit/phase3/fixtures/world_instance.json").read_text(encoding="utf-8"))
        session = fixture["sessions"][0]
        out["vh2_encode_fixture_session"] = timed(lambda: encode(session), 5)
        mutated = json.loads(json.dumps(session))
        mutated["turnCount"] += 1
        out["vh2_delta_fixture_session"] = timed(lambda: delta(session, mutated), 5)
    except Exception as error:
        out["vh2_encode_delta"] = {"error": f"{type(error).__name__}: {error}"}
    try:
        from worlds.living_world_storage import LivingWorldStore
        world = json.loads((APP_DIR / "scratch/database-audit/phase3/fixtures/world_definition.json").read_text(encoding="utf-8"))
        instance = json.loads((APP_DIR / "scratch/database-audit/phase3/fixtures/world_instance.json").read_text(encoding="utf-8"))
        timeline = dict(instance["sessions"][0])
        store = LivingWorldStore(pathlib.Path(tmpdir))
        store.save_definition(world, None)
        out["living_world_store_save_fixture"] = timed(lambda: store.save(world, timeline), 3)
        out["living_world_store_load_fixture"] = timed(lambda: store.load(world["id"], timeline["id"]), 5)
    except Exception as error:
        out["living_world_store"] = {"error": f"{type(error).__name__}: {error}"}
    return out


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--full", action="store_true", help="include N=10000")
    args = parser.parse_args()
    sizes = [100, 1000, 10000] if args.full else [100, 1000]
    results = {"meta": {"python": sys.version, "sqlite": sqlite3.sqlite_version,
                        "obs_per_npc": OBS_PER_NPC, "history": HISTORY, "full": args.full,
                        "note": "Pre-migration baseline. Medians; re-run post-migration on the same machine."},
               "sizes": {}, "real_modules": {}}
    for n in sizes:
        reps = 3 if n >= 10000 else 5
        results["sizes"][str(n)] = measure_size(n, reps)
        print(f"N={n}: stringify={results['sizes'][str(n)]['json_full_serialize']['median_ms']}ms "
              f"obs_indexed={results['sizes'][str(n)]['sqlite_obs_lookup_indexed']['median_ms']}ms "
              f"obs_unindexed={results['sizes'][str(n)]['sqlite_obs_lookup_unindexed']['median_ms']}ms")
    import tempfile
    with tempfile.TemporaryDirectory(dir=RESULTS_DIR, prefix="perf-real-") as tmp:
        results["real_modules"] = measure_real_modules(tmp)
    # Structural ratio assertions (not absolute ms).
    ratios = {}
    for n, data in results["sizes"].items():
        if data["changed_count"] > 0:
            ratios[f"delta_cheaper_than_full_{n}"] = (
                data["delta_serialize"]["median_ms"] < data["json_full_serialize"]["median_ms"] / 10)
        ratios[f"indexed_not_worse_than_unindexed_{n}"] = (
            data["sqlite_obs_lookup_indexed"]["median_ms"] <= data["sqlite_obs_lookup_unindexed"]["median_ms"] * 1.5 + 0.01)
    results["ratio_checks"] = ratios
    results["status"] = "PASS" if all(ratios.values()) else "FAIL"
    path = ensure_inside_phase3(RESULTS_DIR / "perf_python.json")
    path.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print("WROTE", path)
    print("ratio checks:", ratios)
    return 0 if all(ratios.values()) else 1


if __name__ == "__main__":
    raise SystemExit(main())
