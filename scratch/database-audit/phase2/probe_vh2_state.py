"""Phase-2 probe: print the shape of a freshly created synthetic VH2 world.

Isolated only: creates a WorldService on a temp DB under phase2/results and
deletes it. No productive save is read or written.
"""
import json
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from test_runtime import node_executable
from virtual_humans.backend.vh2_runtime import WorldService

ROOT = Path(__file__).resolve().parents[3]


def main():
    with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent / "results") as d:
        s = WorldService(Path(d) / "probe.sqlite", node_executable(ROOT), ROOT,
                         clock=lambda: 1788764400000)
        try:
            wid = s.command({"schemaVersion": 1, "key": "create", "type": "create",
                             "name": "Alex"})["worldId"]
            with s.connect() as db:
                rev, state = s.read(db, wid)
            print("rev", rev, "keys", sorted(state.keys()))
            print("running", state.get("running"), "simAt", state.get("simAt"),
                  "wallAnchor", state.get("wallAnchor"), "simAnchor", state.get("simAnchor"))
            c = state["truth"]["companion"]
            print("companion keys", sorted(c.keys()))
            lp = c.get("lifeProfile")
            print("lifeProfile type", type(lp).__name__,
                  "keys", sorted(lp.keys()) if isinstance(lp, dict) else None)
            if isinstance(lp, dict):
                print("lifeProfile.places", len(lp.get("places", [])) if isinstance(lp.get("places"), list) else type(lp.get("places")).__name__)
                print("lifeProfile.world", type(lp.get("world")).__name__,
                      sorted(lp.get("world").keys()) if isinstance(lp.get("world"), dict) else None)
            print("present", state["truth"].get("present"))
            comm = state.get("communication")
            print("communication", type(comm).__name__,
                  sorted(comm.keys()) if isinstance(comm, dict) else None,
                  "messages", len(comm.get("messages", [])) if isinstance(comm, dict) else None)
            print("photos", len(state.get("photos", [])),
                  "social", type(state.get("social")).__name__)
            psy = c.get("vh2Psychology")
            print("vh2Psychology", type(psy).__name__,
                  sorted(psy.keys()) if isinstance(psy, dict) else None,
                  "episodes", len(psy.get("episodes", [])) if isinstance(psy, dict) else None)
            print("lifeRuntime", json.dumps(c.get("lifeRuntime", {}))[:300])
            print("conversations", type(state.get("conversations")).__name__)
        finally:
            s.close()


if __name__ == "__main__":
    main()
