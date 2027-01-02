#!/usr/bin/env python3
"""Phase-2 VH2 runtime measurements on an isolated synthetic world.

Uses the existing harness pattern of scratch/vh2_event_storage_audit.py:
a real WorldService on a temp SQLite DB under phase2/results, created via
the Node kernel, then mutated in Python and committed via the real
``commit_event``. No productive save is read or written.

Measured (all with the real code unless labelled PROTOTYPE):
  - commit_event (one entity changed) at 10 / 100 / 1_000 / 5_000 entity rows
    (entity rows = places + items + goals + person, via vh2_entities.entities)
  - index_entities (current full DELETE + re-insert) alone
  - delta(before, after) and encode(after) alone
  - PROTOTYPE delta index (hash-diff, upsert changed only, no revision bump)
  - PROTOTYPE delta index, revision-bump variant (UPDATE all rows' revision)
  - commit_event with a 200-message transcript window, one message changed
  - read() (SELECT + json.loads of the blob)
  - entity_projection() (staleness check + possible full rebuild)

The delta prototype lives ONLY in this script; no productive code is changed.
``running`` stays False (as created), so commit_event takes the jobs-delete
branch and does not pay ``next_boundary``; that is documented in the report.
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
from virtual_humans.backend.vh2_runtime import WorldService, encode, delta
from virtual_humans.backend import vh2_entities

ROOT = Path(__file__).resolve().parents[3]
OUT = Path(__file__).resolve().parent / "results" / "vh2_phase2.json"


def timed(fn, reps):
    ts = []
    for _ in range(reps):
        t0 = time.perf_counter()
        fn()
        ts.append(time.perf_counter() - t0)
    return {"reps": reps, "median_ms": round(statistics.median(ts) * 1000, 3),
            "min_ms": round(min(ts) * 1000, 3), "all_ms": [round(x * 1000, 3) for x in ts]}


def inflate(state, n_entities):
    """Grow lifeProfile places + world items + lifeRuntime goals to ~n rows."""
    c = state["truth"]["companion"]
    lp = c.setdefault("lifeProfile", {})
    places = lp.setdefault("places", [])
    world = lp.setdefault("world", {})
    items = world.setdefault("items", [])
    goals = c.setdefault("lifeRuntime", {}).setdefault("activities", {}).setdefault("goals", [])
    # Keep the original single place; add the rest synthetically.
    for i in range(len(places), max(1, n_entities // 2)):
        places.append({"id": f"place_{i}", "label": f"Place {i}", "kind": "other"})
    for i in range(len(items), max(1, n_entities // 4)):
        items.append({"id": f"item_{i}", "name": f"Item {i}", "category": "object", "owned": True})
    for i in range(len(goals), max(1, n_entities - len(places) - len(items) + 1)):
        goals.append({"id": f"goal_{i}", "label": f"Goal {i}", "status": "planned",
                      "stepIndex": 0, "steps": []})
    return len(vh2_entities.entities(state))


def commit(service, world_id, before, after, kind="PHASE2_AUDIT"):
    with service.connect() as db:
        db.execute("BEGIN IMMEDIATE")
        try:
            revision, _ = service.read(db, world_id)
            new_rev = service.commit_event(db, world_id, revision, before, after, kind)
            db.execute("COMMIT")
        except Exception:
            db.execute("ROLLBACK")
            raise
    return new_rev


def mutate_one(state, which):
    c = state["truth"]["companion"]
    if which == "goal":
        goals = c["lifeRuntime"]["activities"]["goals"]
        if goals:
            goals[0]["status"] = "active" if goals[0].get("status") != "active" else "planned"
    elif which == "place":
        places = c["lifeProfile"]["places"]
        if places:
            places[0]["label"] = places[0]["label"] + "."
    elif which == "item":
        items = c["lifeProfile"]["world"]["items"]
        if items:
            items[0]["owned"] = not items[0].get("owned", True)
    return state


def delta_index_prototype(db, world_id, revision, state, bump_revision):
    """PROTOTYPE only. Hash-diff entity_views; upsert changed/new, delete gone."""
    import hashlib
    from virtual_humans.backend.vh2_entities import entities, PROJECTION_VERSION
    wanted = {}
    for r in entities(state):
        wanted[(r["kind"], r["id"])] = encode(r["data"])
    existing = {(row[0], row[1]): (row[2], row[3])
                for row in db.execute(
                    "SELECT kind, entity_id, revision, data FROM entity_views WHERE world_id=?",
                    (world_id,))}
    upserts = [(world_id, k, i, revision, PROJECTION_VERSION, data)
               for (k, i), data in wanted.items()
               if (k, i) not in existing or existing[(k, i)][1] != data]
    deletes = [k for k in existing if k not in wanted]
    if upserts:
        db.executemany(
            "INSERT INTO entity_views VALUES (?,?,?,?,?,?) "
            "ON CONFLICT(world_id,kind,entity_id) DO UPDATE SET revision=excluded.revision, "
            "projection_version=excluded.projection_version, data=excluded.data", upserts)
    if deletes:
        db.executemany("DELETE FROM entity_views WHERE world_id=? AND kind=? AND entity_id=?",
                       [(world_id, k, i) for k, i in deletes])
    if bump_revision:
        db.execute("UPDATE entity_views SET revision=? WHERE world_id=?", (revision, world_id))
    return {"upserts": len(upserts), "deletes": len(deletes)}


def affected_kinds(changes):
    """Map delta paths to entity kinds; unknown paths fall back to all kinds."""
    if not changes:
        return set()
    kinds = set()
    for change in changes:
        path = change.get("path", [])
        key = tuple(path[:3])
        if key == ("truth", "companion", "lifeProfile") and len(path) >= 4 and path[3] == "places":
            kinds |= {"place", "asset"}
        elif key == ("truth", "companion", "lifeProfile") and len(path) >= 5 \
                and path[3] == "world" and path[4] == "items":
            kinds.add("item")
        elif key == ("truth", "companion", "lifeRuntime") and len(path) >= 4 \
                and path[3] == "activities" and len(path) >= 5 and path[4] == "goals":
            kinds.add("action")
        elif len(path) >= 2 and path[0] == "truth" and path[1] == "present":
            kinds.add("person")
        elif len(path) >= 2 and path[0] == "truth" and path[1] == "companion":
            kinds.add("person")
        else:
            return None  # unknown shape: full refresh required
    return kinds


def delta_index_path_guided(db, world_id, revision, before, after):
    """PROTOTYPE only. Re-derive only kinds touched by delta(before, after).

    Returns the affected kind set, or None when a full rebuild is required.
    Still calls entities(after) once (dict building), but encodes, SELECTs
    and writes only the affected kinds.
    """
    from virtual_humans.backend.vh2_entities import entities, PROJECTION_VERSION
    kinds = affected_kinds(delta(before, after))
    if not kinds:
        return kinds  # empty delta: no work at all
    if kinds is None:
        WorldService.index_entities(db, world_id, revision, after)
        return None
    wanted = {(r["kind"], r["id"]): encode(r["data"])
              for r in entities(after) if r["kind"] in kinds}
    placeholders = ",".join("?" for _ in kinds)
    existing = {(row[0], row[1]): row[2] for row in db.execute(
        f"SELECT kind, entity_id, data FROM entity_views WHERE world_id=? AND kind IN ({placeholders})",
        (world_id, *sorted(kinds)))}
    upserts = [(world_id, k, i, revision, PROJECTION_VERSION, data)
               for (k, i), data in wanted.items()
               if (k, i) not in existing or existing[(k, i)] != data]
    if upserts:
        db.executemany(
            "INSERT INTO entity_views VALUES (?,?,?,?,?,?) "
            "ON CONFLICT(world_id,kind,entity_id) DO UPDATE SET revision=excluded.revision, "
            "projection_version=excluded.projection_version, data=excluded.data", upserts)
    for k, i in existing:
        if (k, i) not in wanted:
            db.execute("DELETE FROM entity_views WHERE world_id=? AND kind=? AND entity_id=?",
                       (world_id, k, i))
    return kinds


def views_snapshot(db, world_id):
    return {(r[0], r[1]): r[2] for r in db.execute(
        "SELECT kind, entity_id, data FROM entity_views WHERE world_id=? ORDER BY kind, entity_id",
        (world_id,))}


def main():
    results = {"meta": {"python": sys.version, "note":
        "Isolated synthetic VH2 world via real kernel create; commit_event is real code. "
        "Delta index is a prototype in this script only. running=False throughout."},
        "sizes": {}}
    with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent / "results") as d:
        service = WorldService(Path(d) / "phase2.sqlite", node_executable(ROOT), ROOT,
                               clock=lambda: 1788764400000)
        try:
            world_id = service.command({"schemaVersion": 1, "key": "create", "type": "create",
                                        "name": "Phase2 Synthetic"})["worldId"]
            with service.connect() as db:
                _, base_state = service.read(db, world_id)
            for n in (10, 100, 1000, 5000):
                state = json.loads(encode(base_state))
                actual = inflate(state, n)
                # Establish the inflated baseline with one real commit.
                commit(service, world_id, base_state, state)
                with service.connect() as db:
                    _, current = service.read(db, world_id)
                reps = 5 if n <= 1000 else 3
                entry = {"entities_after_inflate": actual, "state_bytes": len(encode(current))}

                def commit_rep():
                    with service.connect() as db:
                        rev, before = service.read(db, world_id)
                    after = json.loads(encode(before))
                    mutate_one(after, "goal")
                    commit(service, world_id, before, after)
                entry["commit_event_one_goal_change"] = timed(commit_rep, reps)

                # Components, measured without committing.
                entry["encode_after"] = timed(lambda: encode(current), reps)
                entry["delta_before_after_one_goal_change"] = timed(
                    lambda: delta(current, mutate_one(json.loads(encode(current)), "goal")), reps)
                def read_rep():
                    with service.connect() as db:
                        service.read(db, world_id)
                entry["read"] = timed(read_rep, reps)

                def index_rep():
                    with service.connect() as db:
                        db.execute("BEGIN IMMEDIATE")
                        try:
                            WorldService.index_entities(db, world_id, 999, current)
                            db.execute("COMMIT")
                        except Exception:
                            db.execute("ROLLBACK")
                            raise
                entry["index_entities_current_full_rebuild"] = timed(index_rep, reps)

                def reset_to_full_rebuild():
                    with service.connect() as db:
                        db.execute("BEGIN IMMEDIATE")
                        try:
                            WorldService.index_entities(db, world_id, 999, current)
                            db.execute("COMMIT")
                        except Exception:
                            db.execute("ROLLBACK")
                            raise

                def apply_delta(state, revision, bump):
                    with service.connect() as db:
                        db.execute("BEGIN IMMEDIATE")
                        try:
                            delta_index_prototype(db, world_id, revision, state, bump)
                            db.execute("COMMIT")
                        except Exception:
                            db.execute("ROLLBACK")
                            raise

                def delta_proto_timed(bump):
                    """Time only the delta application; baseline reset is untimed
                    (a full rebuild would otherwise dominate every rep)."""
                    ts = []
                    for _ in range(reps):
                        reset_to_full_rebuild()  # untimed setup
                        after = json.loads(encode(current))
                        mutate_one(after, "goal")
                        t0 = time.perf_counter()
                        apply_delta(after, 1000, bump)
                        ts.append(time.perf_counter() - t0)
                    return {"reps": reps, "median_ms": round(statistics.median(ts) * 1000, 3),
                            "min_ms": round(min(ts) * 1000, 3),
                            "all_ms": [round(x * 1000, 3) for x in ts]}

                entry["index_entities_delta_proto_no_revision_bump"] = delta_proto_timed(False)
                entry["index_entities_delta_proto_with_revision_bump"] = delta_proto_timed(True)

                def path_guided_timed(which):
                    ts = []
                    for _ in range(reps):
                        reset_to_full_rebuild()  # untimed setup
                        before = json.loads(encode(current))
                        after = json.loads(encode(before))
                        mutate_one(after, which)
                        t0 = time.perf_counter()
                        with service.connect() as db:
                            db.execute("BEGIN IMMEDIATE")
                            try:
                                delta_index_path_guided(db, world_id, 1000, before, after)
                                db.execute("COMMIT")
                            except Exception:
                                db.execute("ROLLBACK")
                                raise
                        ts.append(time.perf_counter() - t0)
                    return {"reps": reps, "median_ms": round(statistics.median(ts) * 1000, 3),
                            "min_ms": round(min(ts) * 1000, 3),
                            "all_ms": [round(x * 1000, 3) for x in ts]}

                entry["index_entities_path_guided_goal_change"] = path_guided_timed("goal")
                entry["index_entities_path_guided_place_change"] = path_guided_timed("place")

                # Correctness: path-guided must match full rebuild for both
                # mutation types (goal status, place label).
                for which in ("goal", "place"):
                    reset_to_full_rebuild()
                    before = json.loads(encode(current))
                    after = json.loads(encode(before))
                    mutate_one(after, which)
                    with service.connect() as db:
                        db.execute("BEGIN IMMEDIATE")
                        delta_index_path_guided(db, world_id, 2001, before, after)
                        db.execute("COMMIT")
                    with service.connect() as db:
                        got = views_snapshot(db, world_id)
                    expected = {(r["kind"], r["id"]): encode(r["data"])
                                for r in vh2_entities.entities(after)}
                    entry[f"path_guided_{which}_data_matches_full_rebuild"] = (got == expected)

                # Correctness: delta prototype (no bump) must produce the same
                # data as the full rebuild, differing only in revision stamps.
                with service.connect() as db:
                    db.execute("BEGIN IMMEDIATE")
                    WorldService.index_entities(db, world_id, 2000, current)
                    db.execute("COMMIT")
                with service.connect() as db:
                    full = views_snapshot(db, world_id)
                after = json.loads(encode(current))
                mutate_one(after, "goal")
                with service.connect() as db:
                    db.execute("BEGIN IMMEDIATE")
                    WorldService.index_entities(db, world_id, 2000, current)
                    db.execute("COMMIT")
                with service.connect() as db:
                    db.execute("BEGIN IMMEDIATE")
                    delta_index_prototype(db, world_id, 2001, after, bump_revision=False)
                    db.execute("COMMIT")
                with service.connect() as db:
                    after_views = views_snapshot(db, world_id)
                expected = {(r["kind"], r["id"]): encode(r["data"])
                            for r in vh2_entities.entities(after)}
                entry["delta_proto_data_matches_full_rebuild"] = (after_views == expected)
                entry["full_rebuild_data_matches_entities"] = (
                    full == {(r["kind"], r["id"]): encode(r["data"])
                             for r in vh2_entities.entities(current)})
                results["sizes"][str(n)] = entry
                print(f"N={n} entities={actual} state_bytes={entry['state_bytes']} "
                      f"commit={entry['commit_event_one_goal_change']['median_ms']}ms "
                      f"index_full={entry['index_entities_current_full_rebuild']['median_ms']}ms "
                      f"delta_nobump={entry['index_entities_delta_proto_no_revision_bump']['median_ms']}ms "
                      f"delta_bump={entry['index_entities_delta_proto_with_revision_bump']['median_ms']}ms "
                      f"delta_matches={entry['delta_proto_data_matches_full_rebuild']}")

            # Transcript window: 200 messages, one changed, real commit_event.
            with service.connect() as db:
                _, stored_before = service.read(db, world_id)
            current = json.loads(encode(stored_before))
            comm = current.setdefault("communication", {})
            comm.setdefault("messages", [])
            for i in range(200):
                comm["messages"].append({"id": f"msg_{i}", "role": "user",
                                         "text": f"Synthetic message {i} about bread and rain.",
                                         "at": 1788764400000 + i})
            commit(service, world_id, stored_before, current, kind="PHASE2_TRANSCRIPT_SEED")
            def transcript_commit_rep():
                with service.connect() as db:
                    rev, before = service.read(db, world_id)
                after = json.loads(encode(before))
                after["communication"]["messages"][0]["text"] = "Changed synthetic message 0."
                commit(service, world_id, before, after, kind="PHASE2_TRANSCRIPT")
            results["transcript_200_messages_one_changed"] = timed(transcript_commit_rep, 3)
            with service.connect() as db:
                results["transcript_200_messages_one_changed"]["transcript_rows"] = db.execute(
                    "SELECT COUNT(*) FROM transcript_messages WHERE world_id=?", (world_id,)).fetchone()[0]
                results["transcript_200_messages_one_changed"]["state_messages_kept"] = len(
                    json.loads(db.execute("SELECT state FROM worlds WHERE id=?", (world_id,)).fetchone()[0])
                    ["communication"]["messages"])
            results["entity_projection_after_many_commits"] = timed(
                lambda: service.entity_projection(world_id), 3)
        finally:
            service.close()
    OUT.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print("WROTE", OUT)


if __name__ == "__main__":
    main()
