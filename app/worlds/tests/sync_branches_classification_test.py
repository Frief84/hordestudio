"""Regression tests for sync-branches.py classification and publish guards.

Covers the defects found in REPOSITORY_UNASSIGNED_FILES_AUDIT.md:
- is_generated() required ignore on *both* branches, so main-only ignore
  rules never suppressed anything (unassigned flood).
- territory_only_branch() was never consulted by classify().
- Local-only runtime data (worlds/*.liv_*, worlds/media/) could be
  assigned and published.

Deterministic, no git repository, no bridge, no LLM calls. State objects
are stubbed around branch_state()/scan_working_tree() so classify() and
cmd_assign() run against in-memory trees.
"""

import importlib.util
import json
import pathlib
import sys
import tempfile

SYNC_PATH = pathlib.Path(__file__).resolve().parents[3] / "sync-branches.py"
spec = importlib.util.spec_from_file_location("sync_branches", SYNC_PATH)
sync = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sync)

MAIN_PATS = [".env", "/scratch/", "/worlds/tests/", "/documentation-reports/",
             "/worlds/*.liv_world", "/worlds/*.liv_definition",
             "/worlds/media/", "/docs-pre-consolidation-20261026-172149/"]
TEST_PATS = ["node_modules/", ".venv/", "__pycache__/", "*.py[cod]",
             ".env", ".DS_Store", "dist/", "runtime/", ".tts/",
             "/worlds/*.liv_world", "/worlds/*.liv_definition",
             "/worlds/media/"]
PATS = {"main": MAIN_PATS, "test": TEST_PATS}


def expect_die(fn, *args):
    try:
        fn(*args)
    except SystemExit as exc:
        assert exc.code == 1, f"expected exit 1, got {exc.code}"
        return
    raise AssertionError(f"{fn.__name__}{args} should have been refused")


def make_state(root: pathlib.Path, assignments: dict, main_tree=None,
               test_tree=None, working=None):
    store = root / ".branch-assignments.json"
    store.write_text(json.dumps(assignments), encoding="utf-8")
    st = sync.State(str(root), str(store))
    st.ignore_patterns = dict(PATS)
    st.trees = {"main": main_tree or {}, "test": test_tree or {}}

    def fake_branch_state():
        st.ignore_patterns = dict(PATS)
        return {"main": (st.trees["main"], st.trees["main"], MAIN_PATS),
                "test": (st.trees["test"], st.trees["test"], TEST_PATS)}

    def fake_scan():
        st.working = dict(working or {})
        return st.working

    st.branch_state = fake_branch_state
    st.scan_working_tree = fake_scan
    return st


def verify_local_only():
    for path in ("worlds/abc.liv_world", "worlds/abc.liv_definition",
                 "worlds/media/images/abc.bin",
                 "docs-pre-consolidation-20261026-172149/world-p1b.md",
                 "worlds/tests/artifacts/needs-editor.png",
                 "docs/vh2/master-ux-20260910/life-desktop.png",
                 "scratch/repository-audit/audit-inventory.txt",
                 "scratch/repository-audit/horde-audit-step1.txt",
                 "scratch/editor_ui_4_5b_extracted.txt",
                 "scratch/editor_ui_4_5b_slice.txt",
                  "scratch/world-inventory-20261231.csv",
                  "scratch/vh2_http_probe_20261231.js",
                  "scratch/world_diff_probe.js",
                  "scratch/world_storage_cleanup_20261231.py",
                  "Horde-Studio-v18.3.6-portable.zip",
                 "scratch/tts-test-config/always-on-queue.json"):
        assert sync.is_local_only(path), f"{path} should be local-only"
    for path in ("scratch/phase32-run1/out.json", "worlds/tests/phase34_x.test.js",
                 "worlds/npc-needs.js", "app.js", "worlds/tests/phase33/household.json"):
        assert not sync.is_local_only(path), f"{path} must not be local-only"
    # Regression: the missing rule must be in the tool's own list, not only
    # in a .gitignore file that may not be checked out yet.
    assert "/worlds/*.liv_definition" in sync.LOCAL_ONLY_PATTERNS


def verify_generated_unchanged():
    assert sync.is_generated("scratch/run.log", PATS)          # extension
    assert sync.is_generated("node_modules/x/index.js", PATS)  # generated dir
    assert sync.is_generated(".env", PATS)                     # ignored by both
    assert sync.is_generated("scratch/vh2-acceptance-20261231-1/profile/Default/Account Web Data", PATS)
    assert sync.is_generated("scratch/aris-gemma-repro/aris-repro.png", PATS)
    assert sync.is_generated("scratch/root-consolidation-verify/chrome-library.png", PATS)
    # Main-only ignore alone is NOT generated (territory/local-only rules
    # decide instead); this is the old all() bug seen from the other side.
    assert not sync.is_generated("scratch/out.json", PATS)
    assert not sync.is_generated("worlds/tests/new_test.js", PATS)


def verify_territory():
    assert sync.territory_only_branch("scratch/foo.json", PATS) == "test"
    assert sync.territory_only_branch("worlds/tests/new_test.js", PATS) == "test"
    assert sync.territory_only_branch("documentation-reports/x.md", PATS) == "test"
    # File (non-directory) patterns reserve no territory.
    assert sync.territory_only_branch("worlds/abc.liv_world", PATS) is None
    # Territory alone mislabels local-only directories; is_local_only()
    # must therefore take precedence in classify()/cmd_assign().
    assert sync.territory_only_branch("docs-pre-consolidation-20261026-172149/x.md", PATS) == "test"
    assert sync.is_local_only("docs-pre-consolidation-20261026-172149/x.md")


def verify_classify():
    with tempfile.TemporaryDirectory() as tmp:
        root = pathlib.Path(tmp)
        st = make_state(
            root,
            assignments={
                # Stale assignment for local-only data: must be ignored.
                "worlds/abc.liv_definition": "test",
                "worlds/tests/assigned_new.js": "test",
                "new_main.js": "main",
            },
            main_tree={"app.js": "hash-app", "changed.js": "old-hash"},
            test_tree={"worlds/tests/old_test.js": "hash-old"},
            working={
                "app.js": "hash-app",            # unchanged
                "changed.js": "new-hash",        # modified main
                "worlds/abc.liv_definition": "h1",   # local-only, stale assignment
                "worlds/media/images/abc.bin": "h2",  # local-only
                "scratch/editor_ui_4_5b_slice.txt": "h2b",  # local input
                "scratch/run.log": "h3",         # generated
                "worlds/tests/assigned_new.js": "h4",  # assigned -> test new
                "new_main.js": "h5",             # assigned -> main new
                "scratch/unassigned.json": "h6",  # territory, still unassigned
                "plain_new.txt": "h7",           # no territory, unassigned
            },
        )
        cls, _state = st.classify()
        assert cls["main"]["modified"] == ["changed.js"]
        assert cls["main"]["new"] == ["new_main.js"]
        assert cls["test"]["new"] == ["worlds/tests/assigned_new.js"]
        assert cls["local_only"] == ["scratch/editor_ui_4_5b_slice.txt",
                                     "worlds/abc.liv_definition", "worlds/media/images/abc.bin"]
        assert cls["generated"] == ["scratch/run.log"]
        assert cls["unassigned"] == ["plain_new.txt", "scratch/unassigned.json"]
        assert cls["main"]["deleted"] == []
        assert cls["test"]["deleted"] == ["worlds/tests/old_test.js"]


def verify_assign_guards():
    with tempfile.TemporaryDirectory() as tmp:
        root = pathlib.Path(tmp)
        for path in ("worlds/abc.liv_definition", "worlds/abc.liv_world",
                     "worlds/media/images/abc.bin",
                     "worlds/tests/artifacts/x.png",
                     "docs-pre-consolidation-20261026-172149/x.md",
                     "scratch/run.log", "scratch/out.json",
                     "plain_new.txt", "already_test.txt"):
            fp = root / path
            fp.parent.mkdir(parents=True, exist_ok=True)
            fp.write_text("x", encoding="utf-8")
        st = make_state(root, assignments={"already_test.txt": "test"})
        # Local-only: refused for either branch.
        for path in ("worlds/abc.liv_definition", "worlds/abc.liv_world",
                     "worlds/media/images/abc.bin",
                     "worlds/tests/artifacts/x.png",
                     "docs-pre-consolidation-20261026-172149/x.md"):
            expect_die(sync.cmd_assign, st, path, "main")
            expect_die(sync.cmd_assign, st, path, "test")
        # Generated artefact: refused.
        expect_die(sync.cmd_assign, st, "scratch/run.log", "test")
        # Territory: scratch/ belongs to test, not main.
        expect_die(sync.cmd_assign, st, "scratch/out.json", "main")
        # Re-assigning to a different branch is refused.
        expect_die(sync.cmd_assign, st, "already_test.txt", "main")
        # Legitimate assignments still work.
        assert sync.cmd_assign(st, "scratch/out.json", "test") == 0
        assert sync.cmd_assign(st, "plain_new.txt", "main") == 0
        saved = json.loads(st.assignments_file.read_text(encoding="utf-8"))
        assert saved["scratch/out.json"] == "test"
        assert saved["plain_new.txt"] == "main"


SCRATCH_GENERATED_EXAMPLES = (
    # One representative per nested run-directory family observed 2026-12-30.
    "scratch/living-world-manual-20261114-run1/results.json",
    "scratch/living-worlds-audit-20261112/editor-desktop.png",
    "scratch/living_world_manual_fix_run/vh2-door-access/report.json",
    "scratch/living_worlds_core_consistency_20261113/live_axe_return_final/environment.json",
    "scratch/living_worlds_gameplay_repair_20261113/live_axe_handoff/summary.json",
    "scratch/phase3-final-run1/phase3-simulation-npc-activity-alternative-world-6h.json",
    "scratch/phase3-implementation-probe3/phase3-simulation-npc-activity-alternative-world-6h.json",
    "scratch/phase3-rate-fix/phase3-simulation-npc-activity-interruption-world-6h.json",
    "scratch/phase3-repro-run2/phase3-simulation-summary.json",
    "scratch/phase3-strict/phase3-simulation-npc-activity-alternative-world-6h.json",
    "scratch/phase3-time-probe2/phase3-simulation-npc-activity-time-dependent-24h.json",
    "scratch/phase3.1-check/phase3-simulation-npc-activity-alternative-world-6h.json",
    "scratch/phase32-benchmark/phase32-benchmark-npc-activity-phase32-household-1h.json",
    "scratch/phase32-check-phase3/phase3-simulation-npc-activity-alternative-world-6h.json",
    "scratch/phase32-final-a/phase32-simulation-npc-activity-phase32-household-6h.json",
    "scratch/phase32-final-benchmark/phase32-benchmark-summary.json",
    "scratch/phase32-final-code-benchmark/phase32-benchmark-npc-activity-phase32-household-1h.json",
    "scratch/phase32-implementation-strict/phase32-simulation-npc-activity-phase32-household-6h.json",
    "scratch/phase32-interest-check/phase32-simulation-npc-activity-phase32-household-6h.json",
    "scratch/phase32-phase32-final-benchmark/phase32-benchmark-npc-activity-phase32-household-1h.json",
    "scratch/phase32-release-b/phase32-simulation-npc-activity-phase32-household-6h.json",
    "scratch/phase32-run1/phase32-simulation-npc-activity-phase32-household-6h.json",
    "scratch/phase32-verified-a/phase32-simulation-npc-activity-phase32-household-6h.json",
    "scratch/phase33-phase3-regression/phase3-simulation-npc-activity-alternative-world-6h.json",
    "scratch/world-model-deep-2026-10-26/ministral-3-P41.json",
    "scratch/world-model-p43g-live/a5-key-walk-after.json",
    "scratch/world-model-screening-2026-10-26/gemma4-P42.json",
    # Flat output shapes.
    "scratch/The_Secrets_of_Blackwood_College_recovery.json",
    "scratch/door_npc_live_close_de.json",
    "scratch/door_npc_live_matrix_summary.json",
    "scratch/gameplay-bugfix-009-fixture.json",
    "scratch/live_door_open_en.json",
    "scratch/model_benchmark_pilot.json",
    "scratch/npc_activity_fulltick_24h.json",
    "scratch/phase32-probe-household.json",
    "scratch/phase32-stock-probe.json",
    "scratch/phase3-simulation-summary.json",
    "scratch/world-chair-b-after.json",
    "scratch/world-communication-intent-OTHER.json",  # marker, not an exception
    "scratch/world-communication-intent-fixed.json",  # live-run output, exception dropped 2026-12-31
    "scratch/world-communication-intent-live.json",  # live-run output, exception dropped 2026-12-31
    "scratch/world_p0_blocked_speech_qwen_v7_2026-11-09.json",
    "scratch/world_resolved_intent_live_ollama_audit-qwen2_5_14b.json",
    "scratch/world-generalized-live-browser.json",
    "scratch/world_p43f-live-dance.json",
    "scratch/csv_probe.txt",
    "scratch/editor_ui_4_5b_conv.txt",
    "scratch/mapout_full.txt",
    "scratch/slice_names.txt",
    "scratch/nonrange.txt",
    "scratch/living_world_repair_capability_20261112.png",
    "scratch/map-editor-centered.png",
    "scratch/world-lore-desktop.png",
    "scratch/world_builder_health_browser_20261112.png",
    "scratch/world-structure-overview.png",
)


def verify_scratch_generated():
    for path in SCRATCH_GENERATED_EXAMPLES:
        assert sync.is_generated_scratch(path), f"{path} should be generated scratch"
        assert sync.is_generated(path, PATS), f"{path} should be generated"
        assert not sync.is_local_only(path), f"{path} must stay generated, not local-only"
    # Code-coupled inputs remain on disk but no longer block publication.
    for path in sync.SCRATCH_TERRITORY_EXCEPTIONS:
        assert not sync.is_generated_scratch(path), f"{path} must keep territory"
        assert sync.is_local_only(path)
    # Conservative negatives: fixtures, code, unknown dirs and marker-less
    # flat JSON stay assignable.
    for path in ("scratch/fixtures/new-fixture.json",
                 "scratch/new_audit.js", "scratch/new_audit.py",
                 "scratch/unknown-dir/keep.json",
                 "scratch/new_baseline.json",
                 "worlds/tests/new_test.js"):
        assert not sync.is_generated(path, PATS), f"{path} must keep territory"
    # classify(): a stale assignment for a generated output is ignored.
    with tempfile.TemporaryDirectory() as tmp:
        root = pathlib.Path(tmp)
        st = make_state(
            root,
            assignments={"scratch/phase32-benchmark/x.json": "test",
                         "scratch/editor_ui_4_5b_slice.txt": "test"},
            working={"scratch/phase32-benchmark/x.json": "h1",
                     "scratch/editor_ui_4_5b_slice.txt": "h2",
                     "scratch/editor_ui_4_5b_extracted.txt": "h3"},
        )
        cls, _state = st.classify()
        assert cls["generated"] == ["scratch/phase32-benchmark/x.json"]
        assert cls["test"]["new"] == []
        assert cls["unassigned"] == []
        assert cls["local_only"] == ["scratch/editor_ui_4_5b_extracted.txt",
                                     "scratch/editor_ui_4_5b_slice.txt"]
        # cmd_assign(): generated and local-only scratch are refused.
        for path in ("scratch/phase32-benchmark/x.json",):
            fp = root / path
            fp.parent.mkdir(parents=True, exist_ok=True)
            fp.write_text("x", encoding="utf-8")
            expect_die(sync.cmd_assign, st, path, "test")
        for path in ("scratch/editor_ui_4_5b_extracted.txt",):
            fp = root / path
            fp.parent.mkdir(parents=True, exist_ok=True)
            fp.write_text("x", encoding="utf-8")
            expect_die(sync.cmd_assign, st, path, "test")
            expect_die(sync.cmd_assign, st, path, "main")


def _fabricated_cls(branch, new, unassigned=()):
    cls = {"main": {"modified": [], "deleted": [], "new": []},
           "test": {"modified": [], "deleted": [], "new": []},
           "unassigned": list(unassigned), "generated": [], "local_only": [],
           "branch_specific": []}
    cls[branch]["new"] = list(new)
    return cls


def verify_cmd_commit_guards():
    """cmd_commit must refuse local-only/generated changes even when a
    stale assignment put them into the commit plan, and must refuse while
    any unassigned file remains. Legitimate plans reach confirmation."""
    saved = (sync.checked_out_branches, sync._head_branch,
             sync._three_way, sync.confirm)
    sync.checked_out_branches = lambda repo: {}
    sync._head_branch = lambda repo: "test"
    sync._three_way = lambda st, branch, state: ([], [], [])
    try:
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            st = make_state(root, assignments={}, working={})
            # Defence in depth: local-only / generated in the plan.
            for bad in ("worlds/abc.liv_definition", "worlds/media/images/abc.bin",
                        "scratch/phase32-benchmark/x.json"):
                st.classify = lambda bad=bad: (_fabricated_cls("test", [bad]), {})
                expect_die(sync.cmd_commit, st, "test", "msg", True)
            # Unassigned files block before any plan is built.
            st.classify = lambda: (_fabricated_cls(
                "test", ["worlds/tests/ok.js"], unassigned=["scratch/new_audit.js"]), {})
            expect_die(sync.cmd_commit, st, "test", "msg", True)
            # Legitimate plan passes the guards and stops at confirmation.
            st.classify = lambda: (_fabricated_cls(
                "test", ["worlds/tests/ok.js"]), {})
            sync.confirm = lambda prompt, yes: False
            assert sync.cmd_commit(st, "test", "msg", True) == 1
            # A broad run-output pattern must not block edits to an existing
            # tracked test source or removal of a historical archive.
            old_source = "scratch/living_worlds_gameplay_audit_20261112/build_report.py"
            old_zip = "scratch/old-run/raw.zip"
            st.trees["test"] = {old_source: "old", old_zip: "old"}
            planned = _fabricated_cls("test", [])
            planned["test"]["modified"] = [old_source]
            planned["test"]["deleted"] = [old_zip]
            st.classify = lambda: (planned, {})
            assert sync.cmd_commit(st, "test", "msg", True) == 1
    finally:
        (sync.checked_out_branches, sync._head_branch,
         sync._three_way, sync.confirm) = saved


def verify():
    assert sync.is_local_only("sync-branches.py")
    assert sync.is_local_only(".branch-assignments.json")
    assert sync.is_local_only("app/worlds/media/private.png")
    assert sync.is_local_only("docs/wp03-local-safety-20270101/manifest.json")
    assert sync.is_generated_scratch("app/scratch/phase3-run/results.json")
    assert sync.territory_only_branch("app/worlds/tests/new_test.js", {
        "main": ["/app/worlds/tests/"], "test": []}) == "test"
    verify_local_only()
    verify_generated_unchanged()
    verify_territory()
    verify_classify()
    verify_assign_guards()
    verify_scratch_generated()
    verify_cmd_commit_guards()


if __name__ == "__main__":
    verify()
    print("PASS sync-branches classification, territory and publish guards")
