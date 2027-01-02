#!/usr/bin/env python3
"""Phase-3 acceptance probe: SQLite contract for the FUTURE shared store.

REFERENCE-ONLY. This file implements the smallest throwaway schema that
satisfies the acceptance contract (WAL + synchronous=FULL + foreign_keys,
user_version migration gate, BEGIN IMMEDIATE revision-checked writes,
idempotency table, append-only events, delta-vs-rebuild projections,
crash recovery, concurrent writers). It is NOT production code and must
not be imported by the bridge or any module outside phase3/.

Its purpose: every check here must later be re-run, unchanged in intent,
against the real implementation via ADAPTER_CONTRACT.md. A PASS now means
"the contract is executable and satisfiable with stdlib SQLite", not
"the shared store exists".

Run: python scratch/database-audit/phase3/harness/test_sqlite_contract_probe.py
"""
import hashlib
import json
import os
import sqlite3
import subprocess
import sys
import threading
import time
from contextlib import contextmanager
from pathlib import Path

from common import check, expect_raises, make_tempdir, skip, write_result

HARNESS = "test_sqlite_contract_probe"
SCHEMA_VERSION = 1
KNOWN_VERSIONS = (0, 1)


class Conflict(ValueError):
    pass


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False)


def fingerprint(body):
    return hashlib.sha256(canonical(body).encode("utf-8")).hexdigest()


def connect(path, busy_timeout_ms=5000):
    db = sqlite3.connect(path, timeout=busy_timeout_ms / 1000, isolation_level=None)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' LIMIT 1").fetchone():
        db.execute("PRAGMA auto_vacuum=INCREMENTAL")  # before first WAL creation (vh2_runtime precedent)
    db.execute("PRAGMA journal_mode=WAL")
    db.execute("PRAGMA synchronous=FULL")
    db.execute(f"PRAGMA busy_timeout={busy_timeout_ms}")
    return db


def migrate(db):
    version = db.execute("PRAGMA user_version").fetchone()[0]
    if version not in KNOWN_VERSIONS:
        raise ValueError(f"Unsupported shared-store version {version}; preserve it and upgrade the application.")
    db.executescript("""
        CREATE TABLE IF NOT EXISTS records (
            owner_id TEXT NOT NULL, kind TEXT NOT NULL, entity_id TEXT NOT NULL,
            revision INTEGER NOT NULL, data TEXT NOT NULL,
            PRIMARY KEY (owner_id, kind, entity_id));
        CREATE TABLE IF NOT EXISTS commands (
            key TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, response TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS events (
            world_id TEXT NOT NULL, seq INTEGER NOT NULL, kind TEXT NOT NULL, payload TEXT NOT NULL,
            PRIMARY KEY (world_id, seq));
        CREATE TRIGGER IF NOT EXISTS events_no_update BEFORE UPDATE ON events
            BEGIN SELECT RAISE(ABORT, 'events are append-only'); END;
        CREATE TRIGGER IF NOT EXISTS events_no_delete BEFORE DELETE ON events
            BEGIN SELECT RAISE(ABORT, 'events are append-only'); END;
        CREATE TABLE IF NOT EXISTS projections (
            world_id TEXT NOT NULL, kind TEXT NOT NULL, entity_id TEXT NOT NULL,
            revision INTEGER NOT NULL, projection_version INTEGER NOT NULL, data TEXT NOT NULL,
            PRIMARY KEY (world_id, kind, entity_id));
    """)
    db.execute(f"PRAGMA user_version={SCHEMA_VERSION}")
    return SCHEMA_VERSION


@contextmanager
def immediate(db):
    db.execute("BEGIN IMMEDIATE")
    try:
        yield db
    except Exception:
        db.execute("ROLLBACK")
        raise
    else:
        db.execute("COMMIT")


def write_record(db, owner_id, kind, entity_id, expected_revision, data):
    """expected_revision=None means create-only. Returns new revision."""
    with immediate(db):
        row = db.execute("SELECT revision FROM records WHERE owner_id=? AND kind=? AND entity_id=?",
                         (owner_id, kind, entity_id)).fetchone()
        current = row[0] if row else None
        if expected_revision is None:
            if current is not None:
                raise Conflict(f"Record {kind}/{entity_id} already exists at revision {current}.")
            new_revision = 1
        else:
            if current != expected_revision:
                raise Conflict(f"Stale write: expected revision {expected_revision}, current {current}.")
            new_revision = current + 1
        db.execute("INSERT INTO records VALUES (?,?,?,?,?) ON CONFLICT(owner_id,kind,entity_id) "
                   "DO UPDATE SET revision=excluded.revision, data=excluded.data",
                   (owner_id, kind, entity_id, new_revision, canonical(data)))
        return new_revision


def idempotent_command(db, key, body, handler):
    """Return (response, was_replay). Fingerprint mismatch -> Conflict."""
    with immediate(db):
        previous = db.execute("SELECT * FROM commands WHERE key=?", (key,)).fetchone()
        fp = fingerprint(body)
        if previous:
            if previous["fingerprint"] != fp:
                raise Conflict("Idempotency key reused for a different command.")
            return json.loads(previous["response"]), True
        response = handler(db)
        db.execute("INSERT INTO commands VALUES (?,?,?)", (key, fp, canonical(response)))
        return response, False


def project_full(db, world_id, revision, state):
    with immediate(db):
        db.execute("DELETE FROM projections WHERE world_id=?", (world_id,))
        db.executemany(
            "INSERT INTO projections VALUES (?,?,?,?,?,?)",
            [(world_id, kind, eid, revision, 1, canonical(data))
             for kind, data in state.items() for eid, data in data.items()])


def project_delta(db, world_id, revision, state, changed):
    """Update only `changed` entity ids. Unknown/empty handled by caller rules:
    empty changed -> no writes at all; changed is a set of (kind, entity_id)."""
    if not changed:
        return 0
    with immediate(db):
        writes = 0
        for kind, eid in changed:
            if eid in state.get(kind, {}):
                db.execute("INSERT INTO projections VALUES (?,?,?,?,?,?) ON CONFLICT(world_id,kind,entity_id) "
                           "DO UPDATE SET revision=excluded.revision, projection_version=excluded.projection_version, data=excluded.data",
                           (world_id, kind, eid, revision, 1, canonical(state[kind][eid])))
                writes += 1
            else:  # removed entity: delete its projection row
                db.execute("DELETE FROM projections WHERE world_id=? AND kind=? AND entity_id=?", (world_id, kind, eid))
                writes += 1
        return writes


def dump_projections(db, world_id):
    return {(r[0], r[1]): r[2] for r in db.execute(
        "SELECT kind, entity_id, data FROM projections WHERE world_id=? ORDER BY kind, entity_id", (world_id,))}


def main():
    checks = []
    with make_tempdir("sqlite-contract-") as tmp:
        path = Path(tmp) / "shared.sqlite"

        # --- Pragmas / migration gate ---
        db = connect(path)
        pragmas = {name: db.execute(f"PRAGMA {name}").fetchone()[0]
                   for name in ("journal_mode", "synchronous", "foreign_keys")}
        check(checks, "SQL-01-pragmas", pragmas == {"journal_mode": "wal", "synchronous": 2, "foreign_keys": 1},
              f"pragmas={pragmas} (synchronous 2=FULL)")
        check(checks, "SQL-02-migrate-fresh", migrate(db) == SCHEMA_VERSION)
        unknown = Path(tmp) / "unknown.sqlite"
        raw = sqlite3.connect(unknown)
        raw.execute("CREATE TABLE probe(x)"); raw.execute("PRAGMA user_version=42"); raw.commit(); raw.close()
        _unknown_conn = connect(unknown)
        try:
            _refused = expect_raises(ValueError, migrate, _unknown_conn) is not None
        finally:
            _unknown_conn.close()
        check(checks, "SQL-03-unknown-user-version-refused", _refused)

        # --- Revision-checked writes ---
        rev = write_record(db, "owner-1", "character", "char_1", None, {"name": "Mara"})
        check(checks, "SQL-04-create-revision-1", rev == 1)
        rev2 = write_record(db, "owner-1", "character", "char_1", 1, {"name": "Mara", "mood": "calm"})
        check(checks, "SQL-05-update-advances-revision", rev2 == 2)
        check(checks, "SQL-06-stale-write-conflicts",
              expect_raises(Conflict, write_record, db, "owner-1", "character", "char_1", 1, {"name": "Hijack"}) is not None)
        row = db.execute("SELECT data FROM records WHERE entity_id='char_1'").fetchone()
        check(checks, "SQL-07-stale-write-changed-nothing", json.loads(row[0]) == {"name": "Mara", "mood": "calm"})
        check(checks, "SQL-08-create-existing-conflicts",
              expect_raises(Conflict, write_record, db, "owner-1", "character", "char_1", None, {}) is not None)
        # Multi-owner isolation: same entity id under another owner is independent.
        check(checks, "SQL-09-owner-isolation", write_record(db, "owner-2", "character", "char_1", None, {"name": "Other"}) == 1)

        # --- Idempotency ---
        calls = {"n": 0}

        def _handler(db_):
            calls["n"] += 1
            return {"created": "world-1"}

        resp, replay = idempotent_command(db, "cmd-1", {"type": "create", "name": "W"}, _handler)
        resp2, replay2 = idempotent_command(db, "cmd-1", {"type": "create", "name": "W"}, _handler)
        check(checks, "SQL-10-idempotent-replay", resp == resp2 and replay is False and replay2 is True and calls["n"] == 1,
              f"handler calls={calls['n']}")
        check(checks, "SQL-11-idempotency-key-reuse-conflicts",
              expect_raises(Conflict, idempotent_command, db, "cmd-1", {"type": "create", "name": "Different"}, _handler) is not None)

        # --- Projections: delta must equal full rebuild; empty delta writes nothing ---
        state1 = {"npc": {"npc_1": {"goal": "find work"}, "npc_2": {"goal": "return home"}},
                  "place": {"room_market": {"label": "Market"}}}
        project_full(db, "world-1", 1, state1)
        state2 = {"npc": {"npc_1": {"goal": "active"}, "npc_2": {"goal": "return home"}},
                  "place": {"room_market": {"label": "Market"}}}
        writes = project_delta(db, "world-1", 2, state2, {("npc", "npc_1")})
        delta_result = dump_projections(db, "world-1")
        # Full rebuild in a second store for comparison.
        other = Path(tmp) / "rebuild.sqlite"
        db2 = connect(other); migrate(db2); project_full(db2, "world-1", 2, state2)
        check(checks, "SQL-12-delta-equals-full-rebuild", delta_result == dump_projections(db2, "world-1"),
              f"delta writes={writes}")
        before_changes = db.total_changes
        project_delta(db, "world-1", 3, state2, set())
        check(checks, "SQL-13-empty-delta-no-writes", db.total_changes == before_changes)
        check(checks, "SQL-14-events-append-only",
              expect_raises(Exception, lambda: (db.execute("INSERT INTO events VALUES ('world-1',1,'SEED','{}')"),
                                                db.execute("DELETE FROM events WHERE world_id='world-1'"))) is not None)

        # --- Backup: online backup API + integrity of the copy ---
        backup_path = Path(tmp) / "backup.sqlite"
        source = connect(path)
        dest = sqlite3.connect(backup_path)
        try:
            source.backup(dest)
        finally:
            dest.close(); source.close()
        restored = connect(backup_path)
        check(checks, "SQL-15-backup-integrity", restored.execute("PRAGMA integrity_check").fetchone()[0] == "ok")
        check(checks, "SQL-16-backup-record-count", restored.execute("SELECT COUNT(*) FROM records").fetchone()[0] == 2)
        restored.close()

        # --- Crash: uncommitted write then hard process exit (os._exit) ---
        crash_db = Path(tmp) / "crash.sqlite"
        dbc = connect(crash_db); migrate(dbc); write_record(dbc, "owner-1", "character", "char_1", None, {"name": "Before"})
        dbc.close()
        script = (
            "import sqlite3,os,sys; "
            f"db=sqlite3.connect({str(crash_db)!r}, isolation_level=None); "
            "db.execute('BEGIN IMMEDIATE'); "
            "db.execute(\"UPDATE records SET revision=99, data='\\\"{\\\\\\\"name\\\\\\\":\\\\\\\"LOST\\\\\\\"}\\\"' WHERE entity_id='char_1'\"); "
            "os._exit(3)"  # simulate process death: no COMMIT, no clean close
        )
        proc = subprocess.run([sys.executable, "-c", script], capture_output=True, text=True)
        check(checks, "SQL-17-crash-process-died", proc.returncode == 3, f"returncode={proc.returncode}")
        recovered = connect(crash_db)
        row = recovered.execute("SELECT revision, data FROM records WHERE entity_id='char_1'").fetchone()
        check(checks, "SQL-18-uncommitted-crash-discarded", tuple(row) == (1, '{"name":"Before"}'),
              f"recovered row={tuple(row)}")
        check(checks, "SQL-19-crash-integrity-ok", recovered.execute("PRAGMA integrity_check").fetchone()[0] == "ok")

        # Committed write then hard exit must survive.
        write_record(recovered, "owner-1", "character", "char_1", 1, {"name": "AfterCommit"})
        recovered.close()
        proc = subprocess.run([sys.executable, "-c",
                               "import os; os._exit(0)"], capture_output=True, text=True)
        _verify = connect(crash_db)
        _rev = _verify.execute("SELECT revision FROM records WHERE entity_id='char_1'").fetchone()[0]
        _verify.close()
        check(checks, "SQL-20-committed-survives-restart", _rev == 2)

        # --- Concurrency: reader sees old state during a write; second writer
        # with a short busy_timeout fails cleanly, never corrupts. ---
        conc = Path(tmp) / "conc.sqlite"
        d0 = connect(conc); migrate(d0); write_record(d0, "owner-1", "world", "world-1", None, {"v": 1}); d0.close()
        outcome = {}

        def _slow_writer():
            w = connect(conc, busy_timeout_ms=5000)
            try:
                with immediate(w):
                    w.execute("UPDATE records SET revision=2, data='{\"v\":2}' WHERE entity_id='world-1'")
                    time.sleep(0.4)
                outcome["writer"] = "committed"
            finally:
                w.close()

        thread = threading.Thread(target=_slow_writer)
        thread.start()
        time.sleep(0.1)  # writer holds BEGIN IMMEDIATE now
        reader = connect(conc, busy_timeout_ms=5000)
        seen_during_write = json.loads(reader.execute("SELECT data FROM records WHERE entity_id='world-1'").fetchone()[0])
        reader.close()
        check(checks, "SQL-21-reader-during-write", seen_during_write == {"v": 1},
              f"reader saw {seen_during_write} (WAL read of last commit)")
        impatient = connect(conc, busy_timeout_ms=100)
        try:
            with immediate(impatient):
                impatient.execute("UPDATE records SET revision=99 WHERE entity_id='world-1'")
            outcome["impatient"] = "committed"
        except sqlite3.OperationalError as error:
            outcome["impatient"] = f"busy: {error}"
        finally:
            impatient.close()
        thread.join()
        check(checks, "SQL-22-second-writer-fails-cleanly", "busy" in str(outcome.get("impatient", "")),
              f"impatient writer: {outcome.get('impatient')}")

        # --- FTS5 gate (build-dependent): skip if not compiled, else compare with scan ---
        probe = sqlite3.connect(":memory:")
        fts_available = any("ENABLE_FTS5" in str(r) for r in probe.execute("PRAGMA compile_options"))
        if not fts_available:
            skip(checks, "SQL-23-fts5-gate", "ENABLE_FTS5 not compiled into this Python build; indexed-scan fallback must be used.")
        else:
            probe.execute("CREATE VIRTUAL TABLE obs_fts USING fts5(text)")
            probe.execute("INSERT INTO obs_fts VALUES ('bread market rain'), ('cobbles and rain')")
            hits = [r[0] for r in probe.execute("SELECT rowid FROM obs_fts WHERE obs_fts MATCH 'bread'")]
            check(checks, "SQL-23-fts5-match", hits == [1], f"hits={hits}")
            probe.close()

        for _conn in (db, db2):
            try:
                _conn.close()
            except Exception:
                pass

    write_result(HARNESS, checks)
    return 0 if all(c["status"] in ("PASS", "SKIP") for c in checks) else 1


if __name__ == "__main__":
    raise SystemExit(main())
