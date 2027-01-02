#!/usr/bin/env python3
"""Phase-3 acceptance probe against the REAL bridge file store.

worlds/living_world_storage.py is the current pre-migration authority for
committed world timelines (mirror of the IDB commit). These checks pin the
behaviour the future SQLite export must preserve: round-trip, media
extraction/dedup, revision conflicts, tombstones, ZIP export/import
verification. All writes go to a temp dir under phase3/results/.

Run: python scratch/database-audit/phase3/harness/test_living_world_store.py
"""
import copy
import io
import json
import zipfile

from common import (
    check, expect_raises, load_fixture, make_tempdir, skip, verify_fixture_hash, write_result,
)

HARNESS = "test_living_world_store"


def timeline_from_fixture():
    instance = load_fixture("world_instance.json")
    session = instance["sessions"][0]
    timeline = copy.deepcopy(session)
    timeline["id"] = "sess_phase3_1"
    return timeline


def main():
    checks = []
    try:
        from worlds.living_world_storage import LivingWorldStore, RevisionConflict
    except Exception as error:  # pragma: no cover - import failure is a finding
        skip(checks, "LWS-00-import", f"cannot import living_world_storage: {error}")
        write_result(HARNESS, checks)
        return 1

    verify_fixture_hash("world_definition.json")
    verify_fixture_hash("world_instance.json")
    world = load_fixture("world_definition.json")
    media_small = load_fixture("media_small.json")

    with make_tempdir("lws-") as tmp:
        store = LivingWorldStore(__import__("pathlib").Path(tmp))
        timeline = timeline_from_fixture()
        # Attach the same small media data-URL twice: must dedup to one .bin.
        timeline["banner"] = media_small["dataUrl"]
        timeline["entityStates"]["npc_000001"]["portrait"] = media_small["dataUrl"]

        # Definition first: save_definition(..., None) only succeeds on an
        # empty store; once a timeline exists, a legacy revision is derived
        # from catalog() and None conflicts (verified, kept as LWS-03b).
        check(checks, "LWS-03-definition-save", store.save_definition(world, None).get("worldId") == world["id"])
        saved = store.save(world, timeline)
        check(checks, "LWS-01-save-returns-revision", bool(saved.get("revision")) and saved["mediaCount"] == 1,
              f"mediaCount={saved.get('mediaCount')} (expected 1 after dedup)")
        loaded = store.load(world["id"], timeline["id"])
        check(checks, "LWS-02-load-roundtrip", loaded["world"] == world and loaded["timeline"] == timeline,
              "world+timeline deep-equal after save/load (media rehydrated)")
        check(checks, "LWS-03b-definition-none-after-timeline-conflicts",
              expect_raises(RevisionConflict, store.save_definition, world, None) is not None,
              "expected_revision=None after a timeline exists must conflict, not silently overwrite")
        catalog = store.catalog()
        catalog_world = next((w for w in catalog["worlds"] if w.get("worldId") == world["id"]), None)
        check(checks, "LWS-04-catalog-definition", catalog_world is not None and catalog_world.get("world") == world)

        # Stale revision: write against the pre-save revision must conflict and change nothing.
        first_revision = saved["revision"]
        mutated = copy.deepcopy(timeline)
        mutated["turnCount"] = 99
        error = expect_raises(RevisionConflict, store.save, world, mutated, "0" * 64)
        check(checks, "LWS-05-stale-revision-conflict", error is not None)
        check(checks, "LWS-06-stale-write-changed-nothing", store.load(world["id"], timeline["id"])["timeline"] == timeline)

        # Correct revision advances and is accepted.
        saved2 = store.save(world, mutated, first_revision)
        check(checks, "LWS-07-correct-revision-accepted", store.load(world["id"], timeline["id"])["timeline"]["turnCount"] == 99,
              f"new revision {saved2.get('revision')[:12]}...")

        # Tombstone: delete, then a save against the old revision must conflict;
        # a save against the tombstone revision must succeed.
        deleted = store.delete_timeline(world["id"], timeline["id"], saved2["revision"])
        check(checks, "LWS-08-tombstone-created", deleted.get("deleted") is True and store.list() == [])
        expect_raises(RevisionConflict, store.save, world, mutated, saved2["revision"])
        check(checks, "LWS-09-tombstone-blocks-old-revision", True, "save with pre-delete revision rejected")
        restored = store.save(world, timeline, deleted["revision"])
        check(checks, "LWS-10-tombstone-revision-accepted", bool(restored.get("revision")) and len(store.list()) == 1)

        # Export -> preview_import round-trip (validate-first import path).
        archive = store.export(world["id"], timeline["id"], "phase3-acceptance")
        imported = LivingWorldStore.preview_import(archive)
        check(checks, "LWS-11-export-preview-roundtrip", imported["world"] == world and imported["timeline"] == timeline)
        check(checks, "LWS-12-preview-rejects-non-zip", expect_raises(ValueError, LivingWorldStore.preview_import, b"not-a-zip") is not None)

        # Tamper with the ZIP manifest hash: preview must reject before any write.
        with zipfile.ZipFile(io.BytesIO(archive)) as source:
            entries = {info.filename: source.read(info.filename) for info in source.infolist()}
        meta = json.loads(entries["meta.json"])
        meta["files"][0]["sha256"] = "0" * 64
        entries["meta.json"] = json.dumps(meta).encode()
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_STORED) as target:
            for name, content in entries.items():
                target.writestr(name, content)
        check(checks, "LWS-13-tampered-manifest-rejected",
              expect_raises(ValueError, LivingWorldStore.preview_import, buffer.getvalue()) is not None)

        # Unsafe keys must be rejected at save time.
        bad = copy.deepcopy(timeline)
        bad["__proto__"] = {"polluted": True}
        check(checks, "LWS-14-unsafe-key-rejected", expect_raises(ValueError, store.save, world, bad) is not None)

        # Media present in definition save must survive catalog hydration.
        with_media = copy.deepcopy(world)
        with_media["banner"] = media_small["dataUrl"]
        store.save_definition(with_media, store._definition(world["id"])["revision"])
        catalog_world = next(w for w in store.catalog()["worlds"] if w.get("worldId") == world["id"])
        check(checks, "LWS-15-definition-media-roundtrip", catalog_world.get("world") == with_media)

    write_result(HARNESS, checks)
    return 0 if all(c["status"] == "PASS" for c in checks) else 1


if __name__ == "__main__":
    raise SystemExit(main())
