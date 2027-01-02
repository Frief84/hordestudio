#!/usr/bin/env python3
"""Shared working-copy synchronisation for the `main` / `test` branch split.

One local working tree (the union of both branches' files) is kept in
place. `main` holds only the playable application, `test` only test and
audit material. No file is maintained in both branches (except the
branch-specific .gitignore, which is never auto-committed).

Safety rules:
- No checkout, merge or rebase is ever performed.
- No file is overwritten or deleted without a prior dry-run / conflict
  check, and no local change is ever published implicitly.
- Commits are made with plumbing on a temporary index, so the working
  tree and the checked-out branch never change.
- Pushes are per-branch only, never forced.
- New files need an explicit assignment (see `assign`) before they can
  be committed; generated artefacts are detected and stay local.
- Local-only files (private timelines/media, local snapshots, generated
  audit artefacts — see LOCAL_ONLY_PATTERNS) are never assignable and
  never block a commit; branch territory is reported for unassigned
  files so the correct branch is obvious without guessing.

Usage (run from anywhere; default repo is the script directory):
    python sync-branches.py status [--fetch]
    python sync-branches.py fetch
    python sync-branches.py check <main|test> [--dry-run]
    python sync-branches.py pull  <main|test> [--dry-run] [--yes]
    python sync-branches.py assign <path> <main|test>
    python sync-branches.py unassign <path>
    python sync-branches.py assignments
    python sync-branches.py commit <main|test> "<message>" [--yes]
    python sync-branches.py push   <main|test> [--dry-run]

The assignment store is local only: <repo>/.branch-assignments.json
(override with --assignments).
"""
import argparse
import fnmatch
import json
import os
import pathlib
import subprocess
import sys

BRANCHES = ("main", "test")
GENERATED_EXTS = {".log", ".cpuprofile", ".sqlite", ".sqlite-wal",
                  ".sqlite-shm", ".db", ".pyc", ".pyo", ".out"}
GENERATED_DIRS = {"node_modules", ".venv", "__pycache__", "dist",
                  "runtime", ".tts", ".cache", ".migration-backup"}

# Local-only files: private runtime data, media cache, local snapshots and
# generated audit artefacts that must never be assigned to either branch
# and never published. Distinct from GENERATED (dirs/extensions ignored
# on both branches) and from branch *territory* (a directory pattern
# ignored on exactly one branch reserves the path for the other branch).
# Mirrors the local-only sections of main's .gitignore; the explicit list
# is required because territory detection alone cannot tell these apart
# from test territory (e.g. /worlds/media/ vs /worlds/tests/).
LOCAL_ONLY_PATTERNS = (
    "/scratch/database-audit/detail_scan.json",
    "/scratch/database-audit/inventory_scan.json",
    "/scratch/database-audit/phase2/results/",
    "/scratch/database-audit/phase3/results/",
    "/scratch/database-audit/results/",
    "/scratch/wp03-call-voice-shots/",
    "/scratch/wp03-tinybrain/",
    "/scratch/wp03-travel-upstream.diff",
    "/scratch/wp03-world-sources/",
    "/scratch/wp03_ap25_patch.js",
    "/scratch/wp03_build_public_worlds.js",
    "/scratch/wp03_compare_existing_worlds.js",
    "/scratch/wp03_import_ren_media.py",
    "/scratch/wp03_insert_call_voice.py",
    "/docs-pre-consolidation-20261026-172149/",
    "/worlds/media/",
    "/worlds/tests/artifacts/",
    "/scratch/tts-test-config/",
    "/docs/vh2/*/*.png",
    "/scratch/repository-audit/",
    "/scratch/editor_ui_4_5b_extracted.txt",
    "/scratch/editor_ui_4_5b_slice.txt",
    "/scratch/world-inventory-20261231.csv",
    "/scratch/vh2_http_probe_20261231.js",
    "/scratch/world_diff_probe.js",
    "/scratch/world_storage_cleanup_20261231.py",
    "/Horde-Studio-v*-portable.zip",
    "/worlds/*.liv_world",
    "/worlds/*.liv_definition",
)

# Generated scratch/ run outputs. All unassigned scratch/ files except
# the two code-coupled paths in SCRATCH_TERRITORY_EXCEPTIONS are
# regenerable run/benchmark/live-probe outputs (no tracked code reads
# them as inputs; see REPOSITORY_UNASSIGNED_FILES_AUDIT.md §8.7).
# Classifying them as generated keeps them visible as local-only
# artefacts instead of blocking every commit, while anything not
# matching an unambiguous output shape (code, fixtures/, new baselines)
# keeps test territory. Directory globs match the first component under
# scratch/; flat .json files need an output marker, flat .txt/.png never
# occur as tracked test files. The exceptions stay assignable to test.
# The world-communication-intent-*.json run outputs were dropped from
# the exceptions on 2026-12-31: both are written only by the live
# Ollama scripts world_communication_live*.js and match the "world-"
# output marker, so they are generated without an exception.
SCRATCH_TERRITORY_EXCEPTIONS = frozenset({
    "scratch/editor_ui_4_5b_extracted.txt",
    "scratch/editor_ui_4_5b_slice.txt",
})
SCRATCH_RUN_DIR_GLOBS = (
    "phase*", "*-check", "*-run*", "*-final*", "*-probe*", "*-strict",
    "*-benchmark", "living_worlds_*_2026*", "living_worlds_audit-*",
    "living-worlds-audit-*", "living-world-manual-*",
    "living_world_manual_*", "world-model-*", "vh2-acceptance-*",
    "aris-gemma-repro", "root-consolidation-verify",
)
SCRATCH_FLAT_JSON_OUTPUT_MARKERS = (
    "-live", "_live", "-final", "_final", "-after", "_after",
    "-before", "_before", "phase3-", "phase32-", "npc_activity_",
    "world-", "world_", "door_npc_live_", "live_door_", "The_Secrets_",
    "model_benchmark_pilot", "gameplay-bugfix-",
)


def git(repo, args, env=None, check=True):
    full_env = dict(os.environ)
    if env:
        full_env.update(env)
    r = subprocess.run(["git", "-C", str(repo), *args],
                       capture_output=True, text=True, env=full_env)
    if check and r.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)} failed: {r.stderr.strip()}")
    return r


def die(msg):
    print(f"ERROR: {msg}", file=sys.stderr)
    raise SystemExit(1)


# ---------------------------------------------------------------- ignore
def load_gitignore_patterns(repo, ref):
    r = git(repo, ["show", f"{ref}:.gitignore"], check=False)
    if r.returncode != 0:
        return []
    patterns = []
    for line in r.stdout.splitlines():
        line = line.strip()
        if line and not line.startswith("#") and not line.startswith("!"):
            patterns.append(line)
    return patterns


def _match_one(pattern, path):
    anchored = pattern.startswith("/")
    pat = pattern.lstrip("/")
    if pat.endswith("/"):
        return path == pat.rstrip("/") or path.startswith(pat)
    if "*" in pat:
        pat = pat.replace("**", "*")
        if anchored:
            return fnmatch.fnmatchcase(path, pat)
        return fnmatch.fnmatchcase(path, pat) or fnmatch.fnmatchcase(
            pathlib.PurePosixPath(path).name, pat)
    if anchored:
        return path == pat
    return path == pat or path.startswith(pat.rstrip("/") + "/")


def ignored_by(patterns, path):
    return any(_match_one(p, path) for p in patterns)


def is_local_only(path):
    """True for private/runtime/local-only files that are never assignable.

    Checked before generated/territory handling: a local-only pattern
    wins over a branch-territory directory pattern (e.g.
    /worlds/tests/artifacts/ inside the test-territory /worlds/tests/).
    """
    if path.startswith(("docs/worktree-link-repair-", "docs/wp03-local-safety-")):
        return True
    if path in {"sync-branches.py", ".branch-assignments.json"}:
        return True
    application_path = path.removeprefix("app/")
    return any(_match_one(pattern, application_path) for pattern in LOCAL_ONLY_PATTERNS)


def load_relocations(repo):
    """Pending path moves, shared by main/test without publishing old copies."""
    manifest = pathlib.Path(repo) / "app/docs/development/root-relocations.json"
    if not manifest.is_file():
        return {}
    data = json.loads(manifest.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or any(
        not isinstance(old, str) or not isinstance(item, dict)
        or item.get("branch") not in BRANCHES or not isinstance(item.get("to"), str)
        for old, item in data.items()
    ):
        die(f"invalid relocation manifest: {manifest}")
    return {"app/" + old: {**item, "to": "app/" + item["to"]}
            for old, item in data.items()}


def is_generated_scratch(path):
    """True for regenerable scratch/ run outputs (see the constants above).

    Deliberately conservative: only known run-directory shapes and flat
    data files with output markers are generated. Code files, fixtures/
    and marker-less flat JSON (potential new baselines) keep territory.
    """
    path = path.removeprefix("app/")
    parts = pathlib.PurePosixPath(path).parts
    if len(parts) < 2 or parts[0] != "scratch":
        return False
    if path in SCRATCH_TERRITORY_EXCEPTIONS:
        return False
    if len(parts) >= 3:
        first = parts[1]
        if first == "fixtures":
            return False
        return any(fnmatch.fnmatchcase(first, glob)
                   for glob in SCRATCH_RUN_DIR_GLOBS)
    name = parts[1]
    suffix = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if suffix in ("txt", "png"):
        return True
    if suffix == "json":
        return any(marker in name
                   for marker in SCRATCH_FLAT_JSON_OUTPUT_MARKERS)
    return False


def is_generated(path, ignore_patterns_by_branch):
    parts = pathlib.PurePosixPath(path).parts
    if any(p in GENERATED_DIRS or p.startswith("tmp") for p in parts[:-1]):
        return True
    if pathlib.PurePosixPath(path).suffix.lower() in GENERATED_EXTS:
        return True
    if is_generated_scratch(path):
        return True
    return all(ignored_by(pats, path) for pats in ignore_patterns_by_branch.values())


def territory_only_branch(path, ignore_patterns_by_branch):
    """Branch owning a path ignored (by directory pattern) on exactly one branch.

    A directory pattern in one branch's .gitignore reserves the path for
    the *other* branch (e.g. main ignores /scratch/ so scratch/ is test-only).
    """
    ignoring = [b for b, pats in ignore_patterns_by_branch.items()
                if any(p.endswith("/") and _match_one(p, path) for p in pats)]
    if len(ignoring) == 1:
        return next(b for b in BRANCHES if b != ignoring[0])
    return None


# ---------------------------------------------------------------- state
class State:
    def __init__(self, repo, assignments_file):
        self.repo = pathlib.Path(repo)
        self.assignments_file = pathlib.Path(assignments_file)
        self.trees = {}          # ref -> {path: blob sha}
        self.ignore_patterns = {}  # branch -> patterns
        self.working = {}        # path -> file hash (working tree)
        self.assignments = self._load_assignments()

    def _load_assignments(self):
        if not self.assignments_file.is_file():
            return {}
        try:
            data = json.loads(self.assignments_file.read_text(encoding="utf-8"))
        except Exception as exc:
            die(f"assignment store {self.assignments_file} is invalid: {exc}")
        if not isinstance(data, dict) or any(v not in BRANCHES for v in data.values()):
            die(f"assignment store {self.assignments_file} has invalid entries")
        return data

    def _save_assignments(self):
        self.assignments_file.write_text(
            json.dumps(self.assignments, indent=2, sort_keys=True) + "\n",
            encoding="utf-8")

    def ref_exists(self, ref):
        return git(self.repo, ["rev-parse", "--verify", "--quiet", ref],
                   check=False).returncode == 0

    def local_ref(self, branch):
        """Ensure a local branch ref exists (from origin if needed)."""
        if not self.ref_exists(branch):
            if not self.ref_exists(f"origin/{branch}"):
                die(f"neither local nor remote branch '{branch}' exists; fetch first")
            git(self.repo, ["branch", branch, f"origin/{branch}"])
        return branch

    def load_tree(self, ref):
        if ref not in self.trees:
            out = git(self.repo, ["ls-tree", "-r", ref]).stdout
            self.trees[ref] = {}
            for line in out.splitlines():
                meta, _, path = line.partition("\t")
                self.trees[ref][path] = meta.split()[2]
        return self.trees[ref]

    def scan_working_tree(self):
        paths = []
        present_without_hash = []
        tracked = set(self.load_tree("main")) | set(self.load_tree("test"))
        for dirpath, dirnames, filenames in os.walk(self.repo):
            dirnames[:] = [d for d in dirnames if d not in GENERATED_DIRS and d != ".git"]
            for name in filenames:
                p = pathlib.Path(dirpath) / name
                rel = p.relative_to(self.repo).as_posix()
                if rel not in tracked and (is_local_only(rel) or is_generated(rel, self.ignore_patterns)):
                    present_without_hash.append(rel)
                else:
                    paths.append(rel)
        if any("\n" in path for path in paths):
            die("newline in workspace path cannot be batch hashed safely")
        result = subprocess.run(["git", "-C", str(self.repo), "hash-object", "--stdin-paths"],
                                input="\n".join(paths) + "\n", capture_output=True, text=True)
        if result.returncode != 0:
            die(f"batch worktree hash failed: {result.stderr.strip()}")
        hashes = result.stdout.splitlines()
        if len(hashes) != len(paths):
            die("batch worktree hash returned an unexpected number of entries")
        self.working = dict(zip(paths, hashes))
        self.working.update({path: None for path in present_without_hash})
        return self.working

    def branch_state(self):
        """Return {branch: (local_tree, remote_tree, ignore_patterns)}."""
        state = {}
        for branch in BRANCHES:
            local = self.local_ref(branch)
            if not self.ref_exists(f"origin/{branch}"):
                die(f"origin/{branch} not found; run `fetch` first")
            state[branch] = (self.load_tree(local), self.load_tree(f"origin/{branch}"),
                             load_gitignore_patterns(self.repo, local))
        self.ignore_patterns = {b: v[2] for b, v in state.items()}
        return state

    def classify(self):
        """Classify every path in (main tree | test tree | working tree)."""
        state = self.branch_state()
        self.scan_working_tree()
        main_tree, test_tree = state["main"][0], state["test"][0]
        result = {"main": {"modified": [], "deleted": [], "new": []},
                  "test": {"modified": [], "deleted": [], "new": []},
                  "unassigned": [], "generated": [], "local_only": [],
                  "branch_specific": []}
        all_paths = set(main_tree) | set(test_tree) | set(self.working)
        for path in sorted(all_paths):
            in_main, in_test = path in main_tree, path in test_tree
            if in_main and in_test:
                result["branch_specific"].append(path)  # only .gitignore
                continue
            if in_main or in_test:
                branch = "main" if in_main else "test"
                tree = main_tree if in_main else test_tree
                if path not in self.working:
                    result[branch]["deleted"].append(path)
                elif self.working[path] != tree[path]:
                    result[branch]["modified"].append(path)
                continue
            # present on disk only: local-only first (never assignable,
            # even when a stale assignment exists), then generated, then
            # explicit assignments. Remaining files are unassigned; their
            # branch territory (if any) is reported by cmd_status.
            if is_local_only(path):
                result["local_only"].append(path)
            elif is_generated(path, self.ignore_patterns):
                result["generated"].append(path)
            elif path in self.assignments:
                result[self.assignments[path]]["new"].append(path)
            else:
                result["unassigned"].append(path)
        return result, state


def ahead_behind(repo, branch):
    r = git(repo, ["rev-list", "--left-right", "--count",
                   f"{branch}...origin/{branch}"], check=False)
    if r.returncode != 0:
        return None, None
    left, right = r.stdout.split()
    return int(left), int(right)


def checked_out_branches(repo):
    out = git(repo, ["worktree", "list", "--porcelain"]).stdout
    result = {}
    current = None
    for line in out.splitlines():
        if line.startswith("worktree "):
            current = line[len("worktree "):]
        elif line.startswith("branch refs/heads/"):
            result[line.split("/")[-1]] = current
    return result


def confirm(prompt, yes):
    if yes:
        return True
    return input(f"{prompt} [y/N] ").strip().lower() in {"y", "yes"}


# ---------------------------------------------------------------- commands
def fetch_all(repo):
    # Explicit refspecs: a single-branch clone only fetches one branch
    # by default, but both branch inventories are always needed.
    git(repo, ["fetch", "origin", "+refs/heads/main:refs/remotes/origin/main",
               "+refs/heads/test:refs/remotes/origin/test"])


def cmd_status(st, fetch):
    if fetch:
        fetch_all(st.repo)
    cls, _ = st.classify()
    print("=== Shared working-copy status ===")
    for branch in BRANCHES:
        ahead, behind = ahead_behind(st.repo, branch)
        print(f"\n[{branch}] local vs origin/{branch}: "
              f"{ahead} ahead, {behind} behind")
        for key in ("modified", "deleted", "new"):
            for p in cls[branch][key]:
                print(f"  {key}: {p}")
        if not any(cls[branch].values()):
            print("  (clean vs local branch tip)")
    print(f"\nUnassigned new files ({len(cls['unassigned'])}):")
    for p in cls["unassigned"]:
        territory = territory_only_branch(p, st.ignore_patterns)
        hint = (f" [territory: {territory} — assign to {territory} only]"
                if territory else "")
        print(f"  ! {p}  (assign with: sync-branches.py assign <path> main|test){hint}")
    print(f"Branch-specific files (kept per branch, never auto-committed): "
          f"{cls['branch_specific']}")
    print(f"Generated files: {len(cls['generated'])} (kept local only)")
    print(f"Local-only files: {len(cls['local_only'])} "
          f"(private/runtime data — never assignable or publishable)")
    if cls["unassigned"]:
        print("\nSTATUS: BLOCKED - unassigned new files must be assigned before commit.")
        return 1
    return 0


def cmd_fetch(st, _):
    fetch_all(st.repo)
    print("Fetched origin/main and origin/test (no checkout, no working-tree changes).")
    return 0


def _three_way(st, branch, state):
    local_tree, remote_tree = state[branch][0], state[branch][1]
    # Base is the common ancestor, not the local tip: comparing against
    # the local tip would treat local commits as remote changes and let
    # a pull overwrite / roll back committed local work.
    r = git(st.repo, ["merge-base", branch, f"origin/{branch}"], check=False)
    base_tree = st.load_tree(r.stdout.strip()) if r.returncode == 0 else {}
    conflicts, local_only, remote_only = [], [], []
    relocations = load_relocations(st.repo)
    for path in sorted(set(local_tree) | set(remote_tree)):
        if path == ".gitignore":
            continue  # branch-specific, handled by checkout only
        base, remote = base_tree.get(path), remote_tree.get(path)
        working = st.working.get(path)
        moved = relocations.get(path)
        if (moved and moved["branch"] == branch and moved["to"] in st.working
                and working is None and remote != base):
            conflicts.append(path)  # upstream changed the old name during a local move
            continue
        if working == base and remote != base:
            remote_only.append(path)
        elif working != base and remote == base:
            local_only.append(path)
        elif working != base and remote != base and working != remote:
            conflicts.append(path)
    return conflicts, local_only, remote_only


def cmd_check(st, branch, dry_run):
    st.branch_state()
    st.scan_working_tree()
    state = {b: (st.load_tree(b), st.load_tree(f"origin/{b}"),
                 load_gitignore_patterns(st.repo, b)) for b in BRANCHES}
    conflicts, local_only, remote_only = _three_way(st, branch, state)
    print(f"Conflict check for '{branch}' (local tip vs origin/{branch}, "
          f"working tree included):")
    print(f"  local-only changes: {len(local_only)}")
    print(f"  remote-only changes: {len(remote_only)}")
    print(f"  CONFLICTS: {len(conflicts)}")
    for p in conflicts:
        print(f"  CONFLICT: {p}")
    if conflicts:
        print("Refusing to synchronise: resolve locally first. Nothing was changed.")
        return 1
    print("No conflicts." + (" (dry-run)" if dry_run else ""))
    return 0


def cmd_pull(st, branch, dry_run, yes):
    st.branch_state()
    st.scan_working_tree()
    state = {b: (st.load_tree(b), st.load_tree(f"origin/{b}"),
                 load_gitignore_patterns(st.repo, b)) for b in BRANCHES}
    conflicts, local_only, remote_only = _three_way(st, branch, state)
    if conflicts:
        for p in conflicts:
            print(f"  CONFLICT: {p}", file=sys.stderr)
        print(f"Pull aborted: {len(conflicts)} conflict(s). "
              "Nothing was overwritten or deleted.", file=sys.stderr)
        return 1
    ahead, behind = ahead_behind(st.repo, branch)
    if ahead and behind:
        print(f"Pull aborted: '{branch}' has diverged ({ahead} ahead, "
              f"{behind} behind). Push or rebase local commits first. "
              "Nothing was changed.", file=sys.stderr)
        return 1
    if not behind:
        print(f"'{branch}' is up to date with origin/{branch} "
              f"({ahead or 0} local commit(s) ahead, none behind); "
              "nothing to pull.")
        return 0
    print(f"Pull plan for '{branch}': apply {len(remote_only)} remote-only "
          f"change(s), keep {len(local_only)} local-only change(s).")
    for p in remote_only:
        print(f"  apply: {p}")
    if dry_run:
        print("(dry-run: no changes made)")
        return 0
    if not confirm("Apply remote-only changes to the working tree?", yes):
        print("Aborted.")
        return 1
    if branch in checked_out_branches(st.repo) and _head_branch(st.repo) != branch:
        die(f"branch '{branch}' is checked out in another worktree; "
            "pull it there or remove that worktree first")
    remote_tree = state[branch][1]
    for path in remote_only:
        dst = st.repo / path
        if path in remote_tree:
            content = subprocess.run(
                ["git", "-C", str(st.repo), "show", f"origin/{branch}:{path}"],
                capture_output=True, check=True).stdout
            dst.parent.mkdir(parents=True, exist_ok=True)
            dst.write_bytes(content)
        else:
            if dst.exists():
                dst.unlink()
    git(st.repo, ["update-ref", f"refs/heads/{branch}",
                  f"origin/{branch}", branch])
    # Sync the real index if this branch is checked out; never touch the
    # working tree here (read-tree without -u only updates the index).
    if checked_out_branches(st.repo).get(branch) == str(st.repo):
        git(st.repo, ["read-tree", branch])
    print(f"Pulled {branch} to origin/{branch} (local-only changes preserved).")
    return 0


def cmd_assign(st, path, branch):
    path = pathlib.Path(path).as_posix().strip("/")
    st.branch_state()
    if path in set(st.load_tree("main")) | set(st.load_tree("test")):
        die(f"{path} is already tracked on a branch")
    if not (st.repo / path).is_file():
        die(f"{path} does not exist in the working tree")
    if is_local_only(path):
        die(f"{path} is local-only (private/runtime data); "
            f"it must never be assigned or published")
    if is_generated(path, st.ignore_patterns):
        die(f"{path} is a generated artefact; it stays local and is not assignable")
    if path in st.assignments and st.assignments[path] != branch:
        die(f"{path} is already assigned to '{st.assignments[path]}'; "
            f"unassign it first before assigning to '{branch}'")
    only = territory_only_branch(path, st.ignore_patterns)
    if only and only != branch:
        die(f"{path} belongs to the '{only}' territory (branch .gitignore); "
            f"assigning it to '{branch}' would break the branch split")
    st.assignments[path] = branch
    st._save_assignments()
    print(f"Assigned {path} -> {branch} (local store: {st.assignments_file})")
    return 0


def cmd_unassign(st, path):
    path = pathlib.Path(path).as_posix().strip("/")
    if path in st.assignments:
        del st.assignments[path]
        st._save_assignments()
        print(f"Unassigned {path}.")
    else:
        print(f"{path} was not assigned.")
    return 0


def cmd_assignments(st, _):
    print(json.dumps(st.assignments, indent=2, sort_keys=True))
    return 0


def cmd_commit(st, branch, message, yes):
    if branch in checked_out_branches(st.repo) and branch != _head_branch(st.repo):
        die(f"branch '{branch}' is checked out in another worktree; "
            "commit it there or remove that worktree first")
    state = st.branch_state()
    st.scan_working_tree()
    conflicts, local_only, remote_only = _three_way(st, branch, state)
    if conflicts:
        die(f"{len(conflicts)} conflict(s) with origin/{branch}; "
            "resolve them first (see `check`)")
    if remote_only:
        die(f"origin/{branch} has {len(remote_only)} change(s) not in the local "
            "tip; run `pull` first so the commit is based on the latest remote")
    cls, _ = st.classify()
    changes = []
    for key in ("modified", "deleted"):
        for p in cls[branch][key]:
            changes.append((p, "remove" if key == "deleted" else "add"))
    for p in cls[branch]["new"]:
        changes.append((p, "add"))
    if not changes:
        die(f"no changes assigned to '{branch}'")
    if cls["unassigned"]:
        die("unassigned new files present; assign them first:\n  "
            + "\n  ".join(cls["unassigned"]))
    # Guard newly assigned files. Existing tracked paths can need a source
    # update or removal even when a run-directory name matches a broad
    # generated-output pattern; removals must never be blocked here.
    existing = set(st.load_tree(branch))
    for p, action in changes:
        if action == "add" and p not in existing and (is_local_only(p) or is_generated(p, st.ignore_patterns)):
            die(f"{p} is local-only/generated and must not be committed; "
                f"remove its assignment first")
    print(f"Commit plan for '{branch}':")
    for p, action in changes:
        print(f"  {action}: {p}")
    if not confirm("Commit these changes?", yes):
        print("Aborted.")
        return 1
    index_env = {"GIT_INDEX_FILE": str(st.repo / ".git" / f"sync-index-{branch}")}
    index_path = pathlib.Path(st.repo / ".git" / f"sync-index-{branch}")
    if index_path.exists():
        index_path.unlink()
    git(st.repo, ["read-tree", branch], env=index_env)
    for p, action in changes:
        if action == "add":
            # -f: the checked-out branch's .gitignore must not block
            # files that belong to the other branch.
            git(st.repo, ["add", "-f", "--", p], env=index_env)
        else:
            git(st.repo, ["rm", "--cached", "-q", "--", p], env=index_env)
    tree = git(st.repo, ["write-tree"], env=index_env).stdout.strip()
    commit = git(st.repo, ["commit-tree", tree, "-p", branch,
                           "-m", message], env=index_env).stdout.strip()
    git(st.repo, ["update-ref", f"refs/heads/{branch}", commit, branch])
    if _head_branch(st.repo) == branch:
        git(st.repo, ["read-tree", branch])  # index only, working tree untouched
    print(f"Committed {commit} on '{branch}' (not pushed).")
    return 0


def _head_branch(repo):
    r = git(repo, ["symbolic-ref", "--short", "HEAD"], check=False)
    return r.stdout.strip() if r.returncode == 0 else None


def cmd_push(st, branch, dry_run):
    fetch_all(st.repo)
    ahead, behind = ahead_behind(st.repo, branch)
    if behind:
        die(f"origin/{branch} is {behind} commit(s) ahead; pull first")
    args = ["push", "--dry-run", "origin", branch] if dry_run else ["push", "origin", branch]
    git(st.repo, args)
    print(("Dry-run: " if dry_run else "") + f"push of '{branch}' done.")
    return 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", default=str(pathlib.Path(__file__).resolve().parent))
    parser.add_argument("--assignments",
                        default=str(pathlib.Path(__file__).resolve().parent / ".branch-assignments.json"))
    sub = parser.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("status"); p.add_argument("--fetch", action="store_true")
    sub.add_parser("fetch")
    p = sub.add_parser("check"); p.add_argument("branch", choices=BRANCHES); p.add_argument("--dry-run", action="store_true")
    p = sub.add_parser("pull"); p.add_argument("branch", choices=BRANCHES); p.add_argument("--dry-run", action="store_true"); p.add_argument("--yes", action="store_true")
    p = sub.add_parser("assign"); p.add_argument("path"); p.add_argument("branch", choices=BRANCHES)
    p = sub.add_parser("unassign"); p.add_argument("path")
    sub.add_parser("assignments")
    p = sub.add_parser("commit"); p.add_argument("branch", choices=BRANCHES); p.add_argument("message"); p.add_argument("--yes", action="store_true")
    p = sub.add_parser("push"); p.add_argument("branch", choices=BRANCHES); p.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    st = State(args.repo, args.assignments)
    handlers = {"status": lambda: cmd_status(st, args.fetch),
                "fetch": lambda: cmd_fetch(st, None),
                "check": lambda: cmd_check(st, args.branch, args.dry_run),
                "pull": lambda: cmd_pull(st, args.branch, args.dry_run, args.yes),
                "assign": lambda: cmd_assign(st, args.path, args.branch),
                "unassign": lambda: cmd_unassign(st, args.path),
                "assignments": lambda: cmd_assignments(st, None),
                "commit": lambda: cmd_commit(st, args.branch, args.message, args.yes),
                "push": lambda: cmd_push(st, args.branch, args.dry_run)}
    try:
        return handlers[args.cmd]()
    except RuntimeError as exc:
        die(str(exc))


if __name__ == "__main__":
    raise SystemExit(main())
