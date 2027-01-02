"""Offline Ren reference and prospective portable-staging gate."""
import hashlib
import importlib.util
import json
import tempfile
from pathlib import Path

APP = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("portable_package", APP / "scripts/portable-package.py")
portable_package = importlib.util.module_from_spec(spec)
spec.loader.exec_module(portable_package)

BUNDLE = APP / "assets" / "bundled" / "ren-v20"
PREFIX = "assets/bundled/ren-v20/"


def references(value):
    if isinstance(value, dict):
        for item in value.values():
            yield from references(item)
    elif isinstance(value, list):
        for item in value:
            yield from references(item)
    elif isinstance(value, str) and value.startswith(PREFIX):
        yield value


def run():
    catalog = json.loads((APP / "assets/bundled/humans.json").read_text(encoding="utf-8"))
    entries = catalog["humans"]
    assert len(entries) == 2 and entries[0]["id"] == "aslyn-jonas-v18"
    assert entries[1]["id"] == "ren-kowalski-v20"
    assert entries[1]["path"] == PREFIX + "character.json"
    character = json.loads((BUNDLE / "character.json").read_text(encoding="utf-8"))
    companion = character["companion"]
    assert character["_kind"] == "character-template"
    assert companion["id"] == "erin_kowalski_harbor"
    assert companion["alwaysOnEnabled"] is False and companion["initiativeMode"] == "off"
    assert companion["socialPostFrequency"] == "manual"
    assert len(companion["startingReferences"]) == 29
    assert len(companion["startingVideoClips"]) == 2
    fitting = [ref for ref in companion["startingReferences"] if "manual_review" in ref.get("tags", [])]
    assert len(fitting) == 1 and fitting[0]["id"] == "ren_turn"
    assert fitting[0]["status"] == "pending" and "fitting" in fitting[0]["tags"]
    assert all(ref["status"] == "approved" for ref in companion["startingReferences"] if ref is not fitting[0])
    files = sorted(path for path in BUNDLE.iterdir() if path.is_file())
    assert len(files) == 37
    assert len([p for p in files if p.suffix == ".mp4"]) == 2
    readme_image = APP / "assets/readme/v20/ren.jpg"
    assert readme_image.read_bytes().startswith(b"\xff\xd8\xff")
    assert hashlib.sha256(readme_image.read_bytes()).hexdigest() == "c3f3c5f1a151dce9608567f71043bc813fcb05dc85807b8f4d29b632e0b58ad3"
    all_refs = set(references(character)) | set(references(json.loads((BUNDLE / "inventory.json").read_text(encoding="utf-8"))))
    assert all_refs and all((APP / ref).is_file() for ref in all_refs)
    for path in files:
        data = path.read_bytes()
        if path.suffix == ".jpg":
            assert data.startswith(b"\xff\xd8\xff"), path
        elif path.suffix == ".mp4":
            assert data[4:8] == b"ftyp", path
        else:
            assert path.suffix == ".json", path
        assert not portable_package.excluded(path.name)
    assert "assets/bundled" in portable_package.TREES
    with tempfile.TemporaryDirectory(prefix="wp03-ren-stage-", dir=APP / "scratch") as directory:
        destination = Path(directory) / "ren-v20"
        portable_package.stage_tree(BUNDLE, destination, {Path(path.name) for path in files})
        assert {p.name for p in destination.iterdir()} == {p.name for p in files}
        assert all(hashlib.sha256((destination / p.name).read_bytes()).digest()
                   == hashlib.sha256(p.read_bytes()).digest() for p in files)
    print(f"PASS Ren: {len(files)} bundle files plus README image, {len(all_refs)} VH2 media references, fitting pending/manual_review, prospective portable staging")


if __name__ == "__main__":
    run()
