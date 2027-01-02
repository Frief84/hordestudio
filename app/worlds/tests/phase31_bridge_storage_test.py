"""Deterministic bridge revision and tombstone checks."""

from pathlib import Path
import os
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from worlds.living_world_storage import LivingWorldStore, RevisionConflict


def verify(root: Path) -> None:
    store = LivingWorldStore(root)
    world = {"id": "phase31_world", "name": "Version one", "locations": []}
    timeline = {"id": "phase31_timeline", "name": "First", "history": [], "turnCount": 1}
    first = store.save_definition(world, None)
    assert store.catalog()["worlds"][0]["world"]["name"] == "Version one"
    first_timeline = store.save(world, timeline, None)
    assert store.load(world["id"], timeline["id"])["timeline"]["turnCount"] == 1
    timeline["turnCount"] = 2
    try:
        store.save(world, timeline, "stale")
    except RevisionConflict:
        pass
    else:
        raise AssertionError("Stale timeline save was accepted")
    assert store.load(world["id"], timeline["id"])["timeline"]["turnCount"] == 1
    second_timeline = store.save(world, timeline, first_timeline["revision"])
    deleted_timeline = store.delete_timeline(world["id"], timeline["id"], second_timeline["revision"])
    assert store.catalog()["deletedTimelines"][0]["revision"] == deleted_timeline["revision"]
    try:
        store.save(world, timeline, second_timeline["revision"])
    except RevisionConflict:
        pass
    else:
        raise AssertionError("A stale browser resurrected a deleted timeline")
    world["name"] = "Version two"
    try:
        store.save_definition(world, "stale")
    except RevisionConflict:
        pass
    else:
        raise AssertionError("Stale definition save was accepted")
    second = store.save_definition(world, first["revision"])
    store.delete_world(world["id"], second["revision"])
    catalog = store.catalog()
    assert catalog["worlds"][0]["deleted"] is True
    assert catalog["timelines"] == []
    try:
        store.save_definition(world, None)
    except RevisionConflict:
        pass
    else:
        raise AssertionError("A stale browser resurrected a deleted World")
    try:
        store.save(world, timeline, None)
    except RevisionConflict:
        pass
    else:
        raise AssertionError("A direct timeline save resurrected a deleted World")
    one = {"id": "phase31_legacy", "name": "Legacy", "locations": [],
           "entities": [{"id": "one_actor", "sessionOrigin": "one"}]}
    two = {"id": "phase31_legacy", "name": "Legacy", "locations": [],
           "entities": [{"id": "two_actor", "sessionOrigin": "two"}]}
    store.save(one, {"id": "one", "history": []}, None)
    store.save(two, {"id": "two", "history": []}, None)
    merged = next(item["world"] for item in store.catalog()["worlds"]
                  if item["worldId"] == "phase31_legacy")
    assert {item["id"] for item in merged["entities"]} == {"one_actor", "two_actor"}
    media_world = {"id": "phase31_media", "name": "Media World", "locations": [],
                   "mediaAssets": [{"id": "image", "data": "data:image/png;base64,QQ=="}]}
    media_revision = store.save_definition(media_world, None)
    media_timeline = store.save(media_world, {"id": "media_timeline", "history": []}, None)
    media_loaded = next(item["world"] for item in store.catalog()["worlds"]
                        if item["worldId"] == media_world["id"])
    assert media_loaded["mediaAssets"][0]["data"] == "data:image/png;base64,QQ=="
    store.delete_timeline(media_world["id"], "media_timeline", media_timeline["revision"])
    assert list((root / "media").rglob("*.bin"))
    store.delete_world(media_world["id"], media_revision["revision"])
    assert not list((root / "media").rglob("*.bin"))


if __name__ == "__main__":
    fixed = os.environ.get("HORDE_TEST_FIXED_ROOT")
    if fixed:
        verify(Path(fixed))
    else:
        with tempfile.TemporaryDirectory() as directory:
            verify(Path(directory))
    print("PASS bridge versions, timeline CAS and deletion tombstone")
