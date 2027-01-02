#!/usr/bin/env python3
"""Isolated VH2 transcript-persist cost on a fresh (small) synthetic world.

Fresh kernel-created world, 200 communication messages, one changed per
commit. Measures (a) real commit_event and (b) vh2_transcript.persist alone
in a transaction. Isolated temp DB under phase2/results only.
"""
import json
import statistics
import sys
import tempfile
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from test_runtime import node_executable
from virtual_humans.backend.vh2_runtime import WorldService, encode
from virtual_humans.backend import vh2_transcript

ROOT = Path(__file__).resolve().parents[3]


def timed(fn, reps):
    ts = []
    for _ in range(reps):
        t0 = time.perf_counter()
        fn()
        ts.append(time.perf_counter() - t0)
    return {"reps": reps, "median_ms": round(statistics.median(ts) * 1000, 3),
            "min_ms": round(min(ts) * 1000, 3), "all_ms": [round(x * 1000, 3) for x in ts]}


def commit(service, world_id, before, after):
    with service.connect() as db:
        db.execute("BEGIN IMMEDIATE")
        try:
            revision, _ = service.read(db, world_id)
            service.commit_event(db, world_id, revision, before, after, "PHASE2_TRANSCRIPT")
            db.execute("COMMIT")
        except Exception:
            db.execute("ROLLBACK")
            raise


def main():
    out = {}
    with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent / "results") as d:
        s = WorldService(Path(d) / "t.sqlite", node_executable(ROOT), ROOT,
                         clock=lambda: 1788764400000)
        try:
            wid = s.command({"schemaVersion": 1, "key": "create", "type": "create",
                             "name": "Transcript Synthetic"})["worldId"]
            with s.connect() as db:
                _, before = s.read(db, wid)
            after = json.loads(encode(before))
            comm = after.setdefault("communication", {})
            comm.setdefault("messages", [])
            for i in range(200):
                comm["messages"].append({"id": f"msg_{i}", "role": "user",
                                         "text": f"Synthetic message {i} about bread and rain.",
                                         "at": 1788764400000 + i})
            commit(s, wid, before, after)

            def commit_rep():
                with s.connect() as db:
                    _, b = s.read(db, wid)
                a = json.loads(encode(b))
                a["communication"]["messages"][0]["text"] = "Changed synthetic message 0."
                commit(s, wid, b, a)

            out["commit_event_200_messages_one_changed"] = timed(commit_rep, 5)

            def persist_rep():
                with s.connect() as db:
                    _, b = s.read(db, wid)
                a = json.loads(encode(b))
                a["communication"]["messages"][0]["text"] = "Persist-only change."
                with s.connect() as db:
                    db.execute("BEGIN IMMEDIATE")
                    try:
                        vh2_transcript.persist(db, wid, a)
                        db.execute("COMMIT")
                    except Exception:
                        db.execute("ROLLBACK")
                        raise

            out["vh2_transcript_persist_200_messages"] = timed(persist_rep, 5)
            with s.connect() as db:
                out["transcript_rows"] = db.execute(
                    "SELECT COUNT(*) FROM transcript_messages WHERE world_id=?", (wid,)).fetchone()[0]
        finally:
            s.close()
    print(json.dumps(out, indent=2))
    (Path(__file__).resolve().parent / "results" / "transcript_isolated.json").write_text(
        json.dumps(out, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
