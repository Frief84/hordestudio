#!/usr/bin/env python3
"""Phase-3 acceptance probe against the REAL VH2 service (isolated temp DB).

Pins the contract the future shared-store migration must not break for VH2:
canonical encoding, delta/apply_delta inversion, command idempotency,
revision-checked commit, append-only events, rollback, replay/projection
consistency, unknown-version refusal, integrity_check.

No productive VH2 file is touched: WorldService points at a temp DB under
phase3/results/, created via the real Node kernel (same as phase2 scripts).

Run: python scratch/database-audit/phase3/harness/test_vh2_contract.py
Skips cleanly (status SKIP) when Node is unavailable.
"""
import copy
import json
import shutil
import sqlite3
import sys
from pathlib import Path

from common import (
    APP_DIR, check, expect_raises, make_tempdir, skip, timed, write_result,
)

HARNESS = "test_vh2_contract"


def commit(service, world_id, before, after, kind="PHASE3_ACCEPTANCE"):
    with service.connect() as db:
        db.execute("BEGIN IMMEDIATE")
        try:
            revision, _ = service.read(db, world_id)
            new_revision = service.commit_event(db, world_id, revision, before, after, kind)
            db.execute("COMMIT")
        except Exception:
            db.execute("ROLLBACK")
            raise
    return new_revision


def main():
    checks = []
    if not shutil.which("node"):
        skip(checks, "VH2-00-node", "Node.js not on PATH; VH2 kernel cannot run. Acceptance for VH2 is BLOCKED, not passed.")
        write_result(HARNESS, checks)
        return 0
    sys.path.insert(0, str(APP_DIR / "scratch"))  # test_runtime.py lives in scratch/
    from test_runtime import node_executable
    from virtual_humans.backend.vh2_runtime import Conflict, WorldService, apply_delta, delta, encode
    from virtual_humans.backend import vh2_entities

    # --- Pure-function contracts (no DB) ---
    check(checks, "VH2-01-encode-canonical", encode({"b": 1, "a": [2, 3]}) == '{"a":[2,3],"b":1}',
          "sort_keys + compact separators")
    check(checks, "VH2-02-encode-rejects-nan", expect_raises(ValueError, encode, {"x": float("nan")}) is not None)
    before = {"a": {"keep": 1, "drop": 2}, "list": [1, 2]}
    after = {"a": {"keep": 1, "added": 3}, "list": [1, 2], "new": "x"}
    check(checks, "VH2-03-delta-apply-inverse", apply_delta(copy.deepcopy(before), delta(before, after)) == after)
    check(checks, "VH2-04-delta-empty-for-equal", delta(before, copy.deepcopy(before)) == [])
    check(checks, "VH2-05-encode-roundtrip", json.loads(encode(after)) == after)

    with make_tempdir("vh2-") as tmp:
        service = WorldService(Path(tmp) / "phase3.sqlite", node_executable(APP_DIR), APP_DIR,
                               clock=lambda: 1788764400000)
        try:
            body = {"schemaVersion": 1, "key": "phase3-create-1", "type": "create", "name": "Phase3 Synthetic"}
            first = service.command(body)
            second = service.command(copy.deepcopy(body))
            check(checks, "VH2-06-command-idempotent", first["worldId"] == second["worldId"],
                  "same key + same body returns stored response")
            with service.connect() as db:
                world_rows = db.execute("SELECT COUNT(*) FROM worlds").fetchone()[0]
            check(checks, "VH2-07-idempotent-no-duplicate-world", world_rows == 1, f"world rows={world_rows}")
            check(checks, "VH2-08-command-key-reuse-conflicts",
                  expect_raises(Conflict, service.command,
                                {"schemaVersion": 1, "key": "phase3-create-1", "type": "create", "name": "Different"}) is not None)

            world_id = first["worldId"]
            with service.connect() as db:
                revision0, state0 = service.read(db, world_id)
            after = json.loads(encode(state0))
            after.setdefault("communication", {}).setdefault("messages", []).append(
                {"id": "phase3-msg-1", "role": "user", "text": "Phase3 acceptance message.", "at": 1788764400001})
            new_revision = commit(service, world_id, state0, after)
            check(checks, "VH2-09-commit-advances-revision", new_revision == revision0 + 1,
                  f"{revision0} -> {new_revision}")

            with service.connect() as db:
                stored_revision, stored_state = service.read(db, world_id)
                integrity = db.execute("PRAGMA integrity_check").fetchone()[0]
            check(checks, "VH2-10-integrity-check-ok", integrity == "ok", f"integrity_check={integrity}")
            check(checks, "VH2-11-replay-equals-stored-state", service.replay(world_id) == stored_state,
                  "apply_delta over events[] reproduces worlds.state")
            projection = service.entity_projection(world_id)
            expected_entities = {(r["kind"], r["id"]): encode(r["data"]) for r in vh2_entities.entities(stored_state)}
            actual_entities = {(e["kind"], e["id"]): encode(e["data"]) for e in projection["entities"]}
            check(checks, "VH2-12-entity-projection-matches-state", actual_entities == expected_entities,
                  f"{len(actual_entities)} projection rows vs {len(expected_entities)} derived")

            # Aborted transaction: commit_event inside, then ROLLBACK.
            with service.connect() as db:
                _, before_abort = service.read(db, world_id)
            abort_after = json.loads(encode(before_abort))
            abort_after["communication"]["messages"].append(
                {"id": "phase3-aborted", "role": "user", "text": "Must not survive.", "at": 1788764400002})
            with service.connect() as db:
                db.execute("BEGIN IMMEDIATE")
                try:
                    current_revision, current_state = service.read(db, world_id)
                    service.commit_event(db, world_id, current_revision, current_state, abort_after, "PHASE3_ABORT")
                    db.execute("ROLLBACK")
                except Exception:
                    db.execute("ROLLBACK")
                    raise
            with service.connect() as db:
                revision_after_abort, state_after_abort = service.read(db, world_id)
            check(checks, "VH2-13-rollback-restores-state",
                  revision_after_abort == stored_revision and state_after_abort == stored_state,
                  "revision and state unchanged after ROLLBACK")

            # Events are append-only.
            def _tamper_event():
                with service.connect() as db:
                    db.execute("BEGIN IMMEDIATE")
                    try:
                        db.execute("UPDATE events SET kind='TAMPERED' WHERE world_id=?", (world_id,))
                        db.execute("COMMIT")
                    except Exception:
                        db.execute("ROLLBACK")
                        raise
            check(checks, "VH2-14-events-append-only", expect_raises(Exception, _tamper_event) is not None)

            # Performance guardrails (recorded, not gated hard except a loose ceiling
            # to catch order-of-magnitude regressions; Phase-2 baselines are in
            # PERFORMANCE_BASELINES.md and the perf harness gates on medians).
            perf = timed(lambda: service.entity_projection(world_id), reps=3)
            check(checks, "VH2-15-entity-projection-not-pathological", perf["median_ms"] < 5000,
                  f"median {perf['median_ms']} ms (loose ceiling; see perf baseline)")
        finally:
            service.close()

        # Unknown user_version must be refused and the file preserved.
        unknown = Path(tmp) / "unknown.sqlite"
        raw = sqlite3.connect(unknown)
        raw.execute("CREATE TABLE probe(x)")
        raw.execute("PRAGMA user_version=99")
        raw.commit()
        raw.close()
        check(checks, "VH2-16-unknown-user-version-refused",
              expect_raises(ValueError, WorldService, unknown, node_executable(APP_DIR), APP_DIR) is not None)
        check(checks, "VH2-17-unknown-version-file-preserved", unknown.exists())

    write_result(HARNESS, checks)
    return 0 if all(c["status"] in ("PASS", "SKIP") for c in checks) else 1


if __name__ == "__main__":
    raise SystemExit(main())
