"""Focused storage, archive and failure regression tests. Run with python -B."""

import base64
import io
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from worlds import living_world_storage as storage


class LivingWorldStorageTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(dir=os.environ.get("HORDE_TEST_TMP") or Path(__file__).resolve().parent)
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.store = storage.LivingWorldStore(self.root)
        self.image = "data:image/png;base64," + base64.b64encode(b"same image").decode()
        self.world = {"id": "world_1", "name": "World", "locations": [{"id": "loc_1"}],
                      "mediaAssets": [{"id": "media_1", "data": self.image}]}

    def timeline(self, name, turn=1):
        return {"id": name, "name": name, "history": [{"role": "user", "text": "hello"}],
                "turnCount": turn, "inventory": ["key"], "playerLocation": "loc_1"}

    def test_independent_timelines_and_shared_media(self):
        self.store.save(self.world, self.timeline("one"))
        self.store.save(self.world, self.timeline("two", 8))
        self.assertEqual(len(list(self.root.glob("*.liv_world"))), 2)
        self.assertEqual(len(list((self.root / "media").rglob("*.bin"))), 1)
        self.assertEqual(self.store.load("world_1", "one")["timeline"]["turnCount"], 1)
        self.assertEqual(self.store.load("world_1", "two")["timeline"]["turnCount"], 8)
        self.assertEqual(self.store.load("world_1", "one")["world"]["mediaAssets"][0]["data"], self.image)
        self.assertTrue(self.store.delete("world_1", "one"))
        self.assertEqual(len(list((self.root / "media").rglob("*.bin"))), 1)
        self.assertEqual(self.store.load("world_1", "two")["timeline"]["turnCount"], 8)
        self.assertTrue(self.store.delete("world_1", "two"))
        self.assertEqual(len(list((self.root / "media").rglob("*.bin"))), 0)

    def test_atomic_failure_preserves_last_valid_file(self):
        self.store.save(self.world, self.timeline("one"))
        original = self.store.load("world_1", "one")
        actual = storage._atomic_write

        def fail_document(path, data):
            if path.suffix == ".liv_world":
                raise OSError("disk unavailable")
            return actual(path, data)

        with patch.object(storage, "_atomic_write", side_effect=fail_document):
            with self.assertRaisesRegex(OSError, "disk unavailable"):
                self.store.save(self.world, self.timeline("one", 2))
        self.assertEqual(self.store.load("world_1", "one")["timeline"], original["timeline"])

    def test_portable_archive_roundtrip_and_missing_media(self):
        self.store.save(self.world, self.timeline("one"))
        archive = self.store.export("world_1", "one", "test")
        with zipfile.ZipFile(io.BytesIO(archive)) as zipped:
            self.assertIn("meta.json", zipped.namelist())
            self.assertEqual(json.loads(zipped.read("meta.json"))["hordeStudioVersion"], "test")
        loaded = storage.LivingWorldStore.preview_import(archive)
        self.assertEqual(loaded["world"]["mediaAssets"][0]["data"], self.image)
        self.assertEqual(loaded["timeline"]["inventory"], ["key"])
        media = next((self.root / "media").rglob("*.bin"))
        media.unlink()
        self.assertTrue(self.store.list()[0]["missingMedia"])
        with self.assertRaises(FileNotFoundError):
            self.store.export("world_1", "one", "test")
        self.store.save(self.world, self.timeline("one"))
        self.assertFalse(self.store.list()[0]["missingMedia"])

    def test_rejects_damage_versions_and_unsafe_paths(self):
        self.store.save(self.world, self.timeline("one"))
        archive = self.store.export("world_1", "one", "test")
        with zipfile.ZipFile(io.BytesIO(archive)) as zipped:
            files = {name: zipped.read(name) for name in zipped.namelist()}
        meta = json.loads(files["meta.json"])
        meta["version"] = 99
        files["meta.json"] = json.dumps(meta).encode()
        with self.assertRaisesRegex(ValueError, "version"):
            storage.LivingWorldStore.preview_import(self.repack(files))
        files["meta.json"] = zipfile.ZipFile(io.BytesIO(archive)).read("meta.json")
        world_file = next(name for name in files if name.endswith(".liv_world"))
        files[world_file] += b"damage"
        with self.assertRaisesRegex(ValueError, "Damaged"):
            storage.LivingWorldStore.preview_import(self.repack(files))
        files["../escape"] = b"bad"
        with self.assertRaisesRegex(ValueError, "Unsafe"):
            storage.LivingWorldStore.preview_import(self.repack(files))

    def test_corrupt_save_is_reported_without_hiding_other_timelines(self):
        self.store.save(self.world, self.timeline("one"))
        self.store.save(self.world, self.timeline("two"))
        damaged = next(path for path in self.root.glob("*.liv_world")
                       if json.loads(path.read_text(encoding="utf-8"))["timelineId"] == "one")
        damaged.write_text("{broken", encoding="utf-8")
        entries = self.store.list()
        self.assertEqual(len(entries), 2)
        self.assertEqual(sum("error" in item for item in entries), 1)
        self.assertEqual(self.store.load("world_1", "two")["timeline"]["name"], "two")

    def test_local_bgm_is_embedded_and_missing_bgm_blocks_save(self):
        bgm_root = self.root / "assets" / "bgm"
        bgm_root.mkdir(parents=True)
        self.store.bgm_root = bgm_root
        (bgm_root / "theme.ogg").write_bytes(b"audio bytes")
        self.world["locations"][0]["bgm"] = {"src": "assets/bgm/theme.ogg", "loop": True}
        self.store.save(self.world, self.timeline("one"))
        archive = self.store.export("world_1", "one", "test")
        loaded = storage.LivingWorldStore.preview_import(archive)
        self.assertEqual(loaded["world"]["locations"][0]["bgm"]["src"],
                         "data:audio/ogg;base64," + base64.b64encode(b"audio bytes").decode())
        (bgm_root / "theme.ogg").unlink()
        with self.assertRaises(FileNotFoundError):
            self.store.save(self.world, self.timeline("one", 2))
        self.assertEqual(self.store.load("world_1", "one")["timeline"]["turnCount"], 1)

    @staticmethod
    def repack(files):
        output = io.BytesIO()
        with zipfile.ZipFile(output, "w") as zipped:
            for name, content in files.items():
                zipped.writestr(name, content)
        return output.getvalue()


if __name__ == "__main__":
    unittest.main()
