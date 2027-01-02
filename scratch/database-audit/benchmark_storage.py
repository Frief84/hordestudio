#!/usr/bin/env python3
"""Isolated, synthetic-data storage benchmarks. No app data touched.

Compares, per world size (10/100/1,000/10,000 NPCs):
  JSON full serialise/parse, gzip, SQLite blob full rewrite (VH2-style),
  SQLite normalised bulk load (one transaction) + indexed vs unindexed
  lookups, incremental full-vs-delta (JSON and SQLite, batched vs autocommit),
  in-memory linear scan vs dict index, VH2-style entity_views rebuild vs delta.
Writes results.json + results.csv under scratch/database-audit/results/.
Run: python scratch/database-audit/benchmark_storage.py [--quick]
"""
import argparse, csv, gzip, json, os, pathlib, random, sqlite3, statistics, sys, tempfile, time

OUT = pathlib.Path(__file__).resolve().parent / "results"
OBS_PER_NPC = 10
RELS_PER_NPC = 4          # relationship entries per NPC (not pairwise-complete)
HISTORY = 500             # world history messages, constant across sizes
TEXT = "The market bell rings and Mara buys bread while rain falls on the cobbles. "  # ~85 chars

def make_world(n, seed=42):
    rng = random.Random(seed)
    npcs = []
    for i in range(n):
        npcs.append({
            "id": f"npc_{i:06d}", "name": f"NPC {i}", "location": f"loc_{i % 20}",
            "mood": rng.randint(-10, 10), "goal": "find work",
            "observations": [{"at": j, "text": TEXT + f"({i}:{j})", "actor": f"npc_{rng.randrange(n):06d}"}
                             for j in range(OBS_PER_NPC)],
            "relationships": {f"npc_{rng.randrange(n):06d}": {"score": rng.randint(-5, 5), "label": "acquaintance"}
                              for _ in range(RELS_PER_NPC)},
        })
    return {"id": "synthetic", "npcs": npcs,
            "history": [{"role": "player", "text": TEXT + str(i)} for i in range(HISTORY)]}

def timed(fn, reps):
    ts = []
    for _ in range(reps):
        t0 = time.perf_counter(); fn(); ts.append(time.perf_counter() - t0)
    return {"reps": reps, "median_s": statistics.median(ts), "min_s": min(ts), "mean_s": statistics.mean(ts), "all_s": [round(x, 6) for x in ts]}

def connect(path, wal=True):
    db = sqlite3.connect(path, timeout=30, isolation_level=None)
    db.execute("PRAGMA foreign_keys=ON")
    if wal: db.execute("PRAGMA journal_mode=WAL")
    db.execute("PRAGMA synchronous=FULL")
    return db

def _fresh(path):
    for suffix in ("", "-wal", "-shm"):
        try: os.unlink(path.with_suffix(path.suffix + suffix) if suffix else path)
        except OSError: pass

def build_blob_db(path, world):
    _fresh(path)
    db = connect(path)
    db.execute("CREATE TABLE worlds(id TEXT PRIMARY KEY, revision INTEGER NOT NULL, state TEXT NOT NULL)")
    return db

def build_norm_db(path, world, indexed):
    _fresh(path)
    db = connect(path)
    db.execute("CREATE TABLE npcs(id TEXT PRIMARY KEY, name TEXT, location TEXT, mood INTEGER, state TEXT)")
    db.execute("CREATE TABLE observations(id INTEGER PRIMARY KEY, npc_id TEXT NOT NULL, at INTEGER NOT NULL, actor TEXT, text TEXT)")
    db.execute("CREATE TABLE relationships(npc_id TEXT NOT NULL, other_id TEXT NOT NULL, score INTEGER, label TEXT, PRIMARY KEY(npc_id, other_id))")
    db.execute("CREATE TABLE history(id INTEGER PRIMARY KEY, role TEXT, text TEXT)")
    db.execute("BEGIN IMMEDIATE")
    db.executemany("INSERT INTO npcs VALUES (?,?,?,?,?)",
                   [(n["id"], n["name"], n["location"], n["mood"], json.dumps({k: n[k] for k in ("goal",)})) for n in world["npcs"]])
    db.executemany("INSERT INTO observations(npc_id,at,actor,text) VALUES (?,?,?,?)",
                   [(n["id"], o["at"], o["actor"], o["text"]) for n in world["npcs"] for o in n["observations"]])
    db.executemany("INSERT INTO relationships VALUES (?,?,?,?)",
                   [(n["id"], k, v["score"], v["label"]) for n in world["npcs"] for k, v in n["relationships"].items()])
    db.executemany("INSERT INTO history(role,text) VALUES (?,?)", [(h["role"], h["text"]) for h in world["history"]])
    db.execute("COMMIT")
    if indexed:
        db.execute("CREATE INDEX idx_obs_npc ON observations(npc_id, at)")
        db.execute("CREATE INDEX idx_npcs_loc ON npcs(location)")
    db.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    return db

def mutate(world, frac=0.01, seed=7):
    """Return (changed_npc_ids, delta_doc) after mutating ~frac of NPCs."""
    rng = random.Random(seed); changed = []
    for n in world["npcs"]:
        if rng.random() < frac:
            n["mood"] = rng.randint(-10, 10)
            n["observations"].append({"at": 999, "text": TEXT + "changed", "actor": "npc_000000"})
            changed.append(n["id"])
    delta = {"changed": [n for n in world["npcs"] if n["id"] in set(changed)]}
    return changed, delta

def run_one(n, reps, quick):
    world = make_world(n)
    raw = json.dumps(world, separators=(",", ":")).encode()
    print(f"=== N={n}  world JSON={len(raw)/1024:.1f} KiB  obs={n*OBS_PER_NPC}  rels~{n*RELS_PER_NPC} ===")
    R = {}
    R["json_full_serialize"] = timed(lambda: json.dumps(world, separators=(",", ":")), reps)
    R["json_full_parse"] = timed(lambda: json.loads(raw), max(2, reps // 2))
    R["json_gzip_serialize"] = timed(lambda: gzip.compress(raw, compresslevel=6), max(2, reps // 2))
    # in-memory lookups
    target = world["npcs"][n // 2]
    R["mem_linear_scan_observations"] = timed(lambda: [o for x in world["npcs"] for o in x["observations"] if x["id"] == target["id"]], reps)
    by_id = {x["id"]: x for x in world["npcs"]}
    R["mem_dict_index_observations"] = timed(lambda: by_id[target["id"]]["observations"], reps)
    R["mem_linear_scan_relationships"] = timed(lambda: next(x["relationships"] for x in world["npcs"] if x["id"] == target["id"]), reps)

    fd, tmpname = tempfile.mkstemp(dir=OUT, prefix=f"bench{n}_", suffix=".db"); os.close(fd)
    tmp = pathlib.Path(tmpname)
    try:
        # SQLite blob (VH2-style), single transaction per full rewrite
        db = build_blob_db(tmp, world)
        def blob_insert():
            db.execute("BEGIN IMMEDIATE"); db.execute("DELETE FROM worlds"); db.execute("INSERT INTO worlds VALUES (?,?,?)", ("synthetic", 1, json.dumps(world, separators=(",", ":")))); db.execute("COMMIT")
        R["sqlite_blob_full_insert_1txn"] = timed(blob_insert, reps)
        def blob_update():
            db.execute("BEGIN IMMEDIATE"); db.execute("UPDATE worlds SET revision=revision+1, state=? WHERE id=?", (json.dumps(world, separators=(",", ":")), "synthetic")); db.execute("COMMIT")
        R["sqlite_blob_full_update_1txn"] = timed(blob_update, reps)
        R["sqlite_blob_read_parse"] = timed(lambda: json.loads(db.execute("SELECT state FROM worlds WHERE id=?", ("synthetic",)).fetchone()[0]), max(2, reps // 2))
        db.close()
        # normalised, indexed (measure bulk load on a fresh file, then reopen)
        R["sqlite_norm_bulk_load_1txn_indexed"] = timed(lambda: build_norm_db(tmp, world, indexed=True).close(), 1 if quick or n >= 10000 else 2)
        db = build_norm_db(tmp, world, indexed=True)
        R["sqlite_norm_lookup_obs_indexed"] = timed(lambda: db.execute("SELECT * FROM observations WHERE npc_id=? ORDER BY at", (target["id"],)).fetchall(), reps)
        R["sqlite_norm_lookup_by_location_indexed"] = timed(lambda: db.execute("SELECT id FROM npcs WHERE location=?", (target["location"],)).fetchall(), reps)
        R["sqlite_norm_relationship_pair"] = timed(lambda: db.execute("SELECT * FROM relationships WHERE npc_id=? AND other_id=?", (target["id"], next(iter(target["relationships"])))), reps)
        db.close()
        # normalised, unindexed (fresh file)
        db = build_norm_db(tmp, world, indexed=False)
        R["sqlite_norm_lookup_obs_UNINDEXED"] = timed(lambda: db.execute("SELECT * FROM observations WHERE npc_id=? ORDER BY at", (target["id"],)).fetchall(), reps)
        R["sqlite_norm_lookup_by_location_UNINDEXED"] = timed(lambda: db.execute("SELECT id FROM npcs WHERE location=?", (target["location"],)).fetchall(), reps)
        db.close()
        # incremental: mutate a copy
        world2 = json.loads(raw); changed, delta = mutate(world2)
        raw2 = json.dumps(world2, separators=(",", ":")).encode()
        R["incr_json_full_serialize"] = timed(lambda: json.dumps(world2, separators=(",", ":")), reps)
        R["incr_json_delta_serialize"] = timed(lambda: json.dumps(delta, separators=(",", ":")), reps)
        db = build_blob_db(tmp, world)
        db.execute("BEGIN IMMEDIATE"); db.execute("INSERT INTO worlds VALUES (?,?,?)", ("synthetic", 1, json.dumps(world, separators=(",", ":")))); db.execute("COMMIT")
        R["incr_sqlite_blob_full_update"] = timed(lambda: (db.execute("BEGIN IMMEDIATE"), db.execute("UPDATE worlds SET state=? WHERE id=?", (raw2.decode(), "synthetic")), db.execute("COMMIT")), reps)
        db.close()
        db = build_norm_db(tmp, world, indexed=True)
        upd_rows = [(world2["npcs"][i]["mood"], world2["npcs"][i]["id"]) for i in range(len(world2["npcs"])) if world2["npcs"][i]["id"] in set(changed)]
        new_obs = [(cid, 999, "npc_000000", TEXT + "changed") for cid in changed]
        def norm_batch():
            db.execute("BEGIN IMMEDIATE")
            db.executemany("UPDATE npcs SET mood=? WHERE id=?", upd_rows)
            db.executemany("INSERT INTO observations(npc_id,at,actor,text) VALUES (?,?,?,?)", new_obs)
            db.execute("COMMIT")
        R["incr_sqlite_norm_batched_1txn"] = timed(norm_batch, reps if changed else 1)
        # autocommit single writes (isolation_level=None, no BEGIN)
        def norm_autocommit():
            for row in upd_rows: db.execute("UPDATE npcs SET mood=? WHERE id=?", row)
            for row in new_obs: db.execute("INSERT INTO observations(npc_id,at,actor,text) VALUES (?,?,?,?)", row)
        R["incr_sqlite_norm_autocommit_per_row"] = timed(norm_autocommit, max(1, min(reps, 3)))
        # VH2-style entity_views full rebuild vs delta
        db.execute("CREATE TABLE IF NOT EXISTS entity_views(world_id TEXT, kind TEXT, entity_id TEXT, revision INTEGER, data TEXT, PRIMARY KEY(world_id,kind,entity_id))")
        def rebuild_all():
            db.execute("BEGIN IMMEDIATE"); db.execute("DELETE FROM entity_views WHERE world_id='synthetic'")
            db.executemany("INSERT INTO entity_views VALUES ('synthetic','npc',?,?,?)", [(x["id"], 1, json.dumps(x, separators=(",", ":"))) for x in world["npcs"]]); db.execute("COMMIT")
        R["vh2style_entity_views_rebuild_all"] = timed(rebuild_all, reps if n <= 1000 else 2)
        def delta_views():
            db.execute("BEGIN IMMEDIATE")
            db.executemany("INSERT OR REPLACE INTO entity_views VALUES ('synthetic','npc',?,?,?)", [(cid, 1, json.dumps(next(x for x in world["npcs"] if x["id"] == cid), separators=(",", ":"))) for cid in changed])
            db.execute("COMMIT")
        R["vh2style_entity_views_delta_only"] = timed(delta_views, reps if changed else 1)
        db.close()
        # sizes (after last DB: normalised indexed)
        db = build_norm_db(tmp, world, indexed=True); db.close()
        R["sizes"] = {"json_bytes": len(raw), "gzip_bytes": len(gzip.compress(raw, 6)),
                      "sqlite_norm_indexed_file_bytes": tmp.stat().st_size}
        db = build_blob_db(tmp, world); db.execute("BEGIN IMMEDIATE"); db.execute("INSERT INTO worlds VALUES (?,?,?)", ("synthetic", 1, raw.decode())); db.execute("COMMIT"); db.close()
        R["sizes"]["sqlite_blob_file_bytes"] = tmp.stat().st_size
    finally:
        for suffix in ("", "-wal", "-shm"):
            try: os.unlink(tmp.with_suffix(tmp.suffix + suffix) if suffix else tmp)
            except OSError: pass  # may still be locked on error paths; results are unaffected
    return R

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--quick", action="store_true"); args = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    sizes = [10, 100, 1000] if args.quick else [10, 100, 1000, 10000]
    all_res = {"meta": {"python": sys.version, "sqlite": sqlite3.sqlite_version,
                        "obs_per_npc": OBS_PER_NPC, "rels_per_npc": RELS_PER_NPC,
                        "history_messages": HISTORY, "quick": args.quick,
                        "notes": "Synthetic data only. SQLite: WAL + synchronous=FULL (matches vh2_runtime.connect()). JSON/gzip: Python json/gzip, proxy for JS JSON.stringify + CompressionStream."},
               "results": {}}
    for n in sizes:
        reps = 3 if n >= 10000 else 5
        all_res["results"][str(n)] = run_one(n, reps, args.quick)
        print(json.dumps(all_res["results"][str(n)], indent=2)[:1200])
    (OUT / "results.json").write_text(json.dumps(all_res, indent=2), encoding="utf-8")
    with open(OUT / "results.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f); w.writerow(["npcs", "metric", "reps", "median_s", "min_s", "mean_s"])
        for n, res in all_res["results"].items():
            for k, v in res.items():
                if isinstance(v, dict) and "median_s" in v: w.writerow([n, k, v["reps"], v["median_s"], v["min_s"], v["mean_s"]])
    print("WROTE", OUT / "results.json")

if __name__ == "__main__": main()
