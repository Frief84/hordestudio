# Repository Unassigned-Files Audit

- Date: 2026-12-30
- Scope: `N:\Horde Studio\app` (shared working tree of `main` + `test`), the
  local sync tool `N:\Horde Studio\sync-branches.py` and the local-only
  assignment store `N:\Horde Studio\.branch-assignments.json`.
- Method: `python .\sync-branches.py status` **without `--fetch`**, twice,
  read-only. No fetch, pull, checkout, merge, reset, commit or push was
  performed. `git ls-tree` / `git show <ref>:.gitignore` / `git hash-object`
  were used for branch inventories, ignore patterns and duplicate checks.
  The tool's own `ignored_by` / `is_generated` / `territory_only_branch`
  functions were imported and evaluated against the real ignore patterns.
- No files were deleted, moved, overwritten, assigned (except the two new
  audit reports in this task, assigned to `test` after creation), and no
  ignore rule or tool code was changed. The cleanup follow-up (§8) then
  changed the tool, both `.gitignore` files and added regression tests —
  still with no deletions, moves, commits or pushes.

## 0. Headline result

The reported "1.052 unassigned files, exit 1" is **not** 1.052 newly created,
unclassified productive files. It is a symptom of a classification defect in
`sync-branches.py` combined with a live, still-growing working tree:

| Run | Unassigned | Generated/local-only | Ahead/behind | Modified |
|---|---|---|---|---|
| Reported by user (earlier, timestamp unknown) | 1,052 | — | — | — |
| This audit, run 1 | **1,092** | 553 | 0/0 both branches | 16 main, 1 test |
| This audit, run 2 (later same day) | **1,147** | 553 | 0/0 both branches | 17 main, 2 test |

Run 2 added exactly 55 files vs run 1: 36 `worlds/*.liv_world`,
18 `worlds/*.liv_definition` and 1 `worlds/tests/*.js`. Nothing disappeared.
The count is not stable while the bridge / Phase 3.4 browser tests run,
because they continuously rewrite `worlds/*.liv_*` files (observed mtimes
every ~30 s, 19:26–19:34 on 30 Dec). The 1,052 figure is consistent with an
earlier snapshot of the same population; its exact baseline cannot be
reconstructed from the evidence available.

**Classification of the 1,092 files from run 1:**

| Class | Count | Meaning |
|---|---|---|
| IGNORE — local-only runtime / generated | 1,091 | Never assign. Regenerable outputs, private timelines/media, local snapshot, screenshots. |
| IN PROGRESS — Phase 3.4, uncommitted | 1 | `worlds/tests/phase34_survival_browser.test.js` (eventual `test`, assign only after Phase 3.4 lands). |
| MAIN | 0 | No unassigned productive file exists. |
| TEST (ready to assign) | 0 | The 17 new files that belong on `test` are already assigned. |
| UNRESOLVED | 0 | No file is unclassifiable; 30 divergent `docs-pre-consolidation-*` copies need a *retention* decision (not a publication decision), see §5. |

Total unassigned: 1,092 files, 382.2 MB.

## 1. What the tool actually reported

- `main` tracked: 796 files; `test` tracked: 970 files; overlap: only
  `.gitignore` (by design).
- No deleted files in either branch. No tracked file (main or `worlds/tests/`)
  is missing from disk.
- The 17 `new` files on `test` (6 audits incl. the five input audits for
  Phase 3.5, plus `worlds/tests/phase33/*`) are all present in
  `.branch-assignments.json` as `"test"`. The assignment store is correct and
  complete for new files; it contains no stale or wrongly-main entry.
- 1,092 disk-only files fell through `State.classify()` into `unassigned`,
  which makes `cmd_status` exit 1 and blocks every commit.

A plain `git status` (HEAD = `main`) looks much worse — dozens of `??`
entries such as root-level `LIVING_WORLDS_*.md` reports and
`.github/workflows/*`. That is a HEAD artefact, not a problem: those files
are already tracked on `test` (e.g. `BUGFIX_001_VERIFICATION.md`,
`.github/workflows/release.yml`, `docs/audits/*`). The sync tool's two-branch
view correctly recognises them. Do not act on `git status` alone.

## 2. Root cause — the ignore logic never fires for main-only patterns

`is_generated()` (`sync-branches.py:97-103`) requires a path to be ignored
by **both** branches:

```python
return all(ignored_by(pats, path) for pats in ignore_patterns_by_branch.values())
```

The `test` branch's `.gitignore` (9 patterns: `node_modules/`, `.venv/`,
`__pycache__/`, `*.py[cod]`, `.env`, `.DS_Store`, `dist/`, `runtime/`,
`.tts/`) is a strict subset of `main`'s (46 patterns). Measured against the
1,092 unassigned files:

| Ignore status (sync tool's own matcher) | Count |
|---|---|
| Ignored by `main` only | 1,066 |
| Ignored by `test` only | 0 |
| Ignored by both | **0** |
| Ignored by neither | 26 |

Consequently `is_generated()` returns `False` for **all** 1,092 unassigned
files (0 generated-dirs/extension hits either). The "Generated/local-only:
553" bucket that *does* work is produced purely by file extension
(`.log` 548, `.cpuprofile` 2, `.out` 2, `.sqlite` 1) — the ignore check
contributed 0 of the 553. Directories `node_modules`, `.venv`, `__pycache__`,
`dist`, `runtime`, `.tts`, `.cache` are pruned in `scan_working_tree()`
(line 169) and are invisible to the tool entirely (not counted anywhere).

Two secondary defects:

1. `territory_only_branch()` (`:106-116`) correctly detects that a
   directory pattern ignored on exactly one branch reserves the path for the
   other branch — but it is called **only** in `cmd_assign()` (`:398-401`),
   never in `classify()`. Hence `main`-ignored territory files are reported
   as plain "unassigned" instead of being labelled (and, crucially, some of
   them are not test territory at all, see §3).
2. `load_gitignore_patterns()` discards `!` negations and `_match_one()`
   treats `*` as crossing `/`. No negations exist in either `.gitignore`
   today, so this is latent, not a current cause.

One genuine missing ignore rule (not a tool bug): `main`'s `.gitignore`
ignores `/worlds/*.liv_world` but **not** `/worlds/*.liv_definition`. All
26 `.liv_definition` files are ignored by neither branch and have territory
`None`, so `cmd_assign` would happily assign them to `main` **or** `test` —
publishing private world definitions. This must be fixed in the ignore
rules (approval-gated), not worked around by assigning.

## 3. Breakdown of the 1,092 files

| Group | Count | Exts | Size | Class |
|---|---|---|---|---|
| `scratch/` (292 subdirs + 240 flat files) | 761 | json 719, txt 22, png 19, lock 1 | 342.5 MB | IGNORE |
| `docs-pre-consolidation-20261026-172149/` | 211 | md/json mostly | 15.5 MB | IGNORE (local snapshot) |
| `worlds/*.liv_world` + `worlds/*.liv_definition` | 71 (45 + 26) | — | 17.5 MB | IGNORE (private timelines/definitions) |
| `worlds/media/images/*.bin` | 23 | bin | — | IGNORE (runtime media cache) |
| `worlds/tests/artifacts/` | 13 | png 10, json 3 | 1.8 MB | IGNORE (generated screenshots) |
| `docs/vh2/*/*.png` | 10 | png | — | IGNORE (generated screenshots) |
| `audit-inventory.txt`, `horde-audit-step1.txt` | 2 | txt | — | IGNORE (generated inventories) |
| `scratch/tts-test-config/` | 2 | json, lock | — | IGNORE (disposable test DB state) |
| `worlds/tests/phase34_survival_browser.test.js` | 1 | js | 4.7 KB | IN PROGRESS (Phase 3.4) |

By extension overall: json 737, md 124, png 106, liv_world 45,
liv_definition 26, txt 24, bin 23, cjs 3, py 2, lock 1, js 1.

Largest `scratch/` subdirs are all regenerable run outputs, e.g.
`living_worlds_core_consistency_20261113` (59), `living_worlds_gameplay_repair_20261113`
(57), five `phase32-*-benchmark` dirs (21 each), and ~30 `phase3*` /
`phase32-*` run dirs (7–8 JSON files each). `scratch/` contains **no code
files** among the unassigned (0 js/py/cjs — the 560 tracked `scratch/*.js`
files live on `test` already). The four `gameplay-bugfix-*-fixture.json`
files are trace outputs cited by audit documents, not code fixtures.

Duplicate content (hash-identical to a tracked blob): **195** of 1,092 —
181 inside `docs-pre-consolidation-*` (already tracked on `main` or `test`),
13 `worlds/media/*.bin` (byte-identical copies of `main`'s
`assets/worlds/policy-panic/*.jpg`), 1 `scratch/world_resolved_intent_live_ollama_audit-gemma4_31b_it_q4_k_m.json`
(identical to a `test` scratch file). The remaining 30 `docs-pre-consolidation-*`
files are divergent/only-in-snapshot and are the only files whose retention
needs an owner decision; they still must not be published as-is.

## 4. Age — pre-existing vs Phase 3.4

By mtime (regeneration time, not proof of creation):

| Window | Count |
|---|---|
| Oct 2026 | 298 |
| Nov 2026 | 220 |
| 1–19 Dec 2026 | 67 |
| 20–28 Dec 2026 | 56 |
| 29–30 Dec 2026 | 451 |

641 files predate 29 Dec. The 29–30 Dec wave is dominated by re-runs of
Phase 3 / 3.2 simulation outputs (`scratch/phase3-*`, `scratch/phase32-*`)
and by `worlds/*.liv_*` writes from the live bridge and the Phase 3.4
browser test (`phase34_survival_browser.test.js` drives
`simulateWorldSurvival` against `http://127.0.0.1:43127/` and writes
`.liv_*` files every ~30 s). **Conclusion:** the population is mostly
pre-existing local accumulation; the recent growth is regeneration and
live runtime writes, not a new class of productive files. Modified tracked
files (16–17, incl. `worlds/app/calibration.js`, `npc-simulation.js`,
`horde_mcp_bridge.py`, `app.js`) are the uncommitted Phase 3.4 / Phase 3.3
work in progress and are tracked, not unassigned.

## 5. Answers to the specific questions

- **Actually new and unassigned?** Only 1 file (`phase34_survival_browser.test.js`,
  Phase 3.4, uncommitted). The other 1,091 are local-only by intent.
- **Already in a branch?** None of the 1,092 (by definition of the bucket),
  but 195 are byte-identical duplicates of tracked files.
- **Productive files missing?** No. No MAIN-classified unassigned file, no
  deleted tracked file, no missing tracked file.
- **Test files wrongly assigned to `main`?** No evidence. All 17 new
  assignments are `test`; the `test` inventory is test-only.
- **Runtime data intended for publication?** Not intended — but the tool's
  prompt invites it. Bulk-assigning would publish 71 private `.liv_*`
  files and 23 `worlds/media` blobs. `cmd_assign` currently allows both
  (territory `None` / `test` respectively).
- **Does the tool respect existing ignore rules?** Extension-based ones
  yes; directory/file patterns only when present in *both* branches, which
  never happens for `main`-only patterns. `git` itself respects the
  checked-out (`main`) `.gitignore`; the tool re-implements matching and
  gets the branch-split semantics wrong in `classify()`.
- **Pre-existing or Phase 3.4?** Both, see §4. The 1,052 → 1,092 → 1,147
  drift is live writes, proven by the +55 diff (all `worlds/*`).

## 6. Cleanup proposal (no action taken — approval required)

1. **Fix the tool's classification, do not bulk-assign.** Split the current
   single `is_generated()` concept into (a) *local-only / never assignable*:
   GENERATED_DIRS/EXTS plus an explicit local-only pattern list mirroring
   `main`'s `.gitignore` local-only sections (`docs-pre-consolidation-*/`,
   `/worlds/media/`, `/worlds/tests/artifacts/`, `/scratch/tts-test-config/`,
   `/docs/vh2/*/*.png`, `/audit-inventory.txt`, `/horde-audit-step1.txt`,
   `/worlds/*.liv_*`); and (b) *territory*: use `territory_only_branch()`
   in `classify()` to label remaining `scratch/`/`worlds/tests/` files as
   test-territory (still blocking, but with the correct target shown).
   Expected effect: the 83 territory-`None` files and 249 local-only
   territory-misclassified files (211 + 23 + 13 + 2) leave the actionable
   queue; the remainder is `scratch/` run outputs (regenerable by the
   `phase3*`/`phase32*` harnesses) plus the single Phase 3.4 test file.
2. **Add the missing ignore rule:** `/worlds/*.liv_definition` in `main`
   (and `test`, to prevent accidental test-side publishing). This closes
   the only assignable runtime-data hole.
3. **Do not assign** `scratch/` (761), `docs-pre-consolidation-*` (211),
   `worlds/*.liv_*` (71), `worlds/media/` (23), `worlds/tests/artifacts/`
   (13), `docs/vh2/*/*.png` (10), root inventories (2), `tts-test-config`
   (2). Assign `worlds/tests/phase34_survival_browser.test.js` to `test`
   only once Phase 3.4 is committed and its `simulateWorldSurvival`
   dependency is in the tree.
4. **Retention decision (owner, before any deletion):** the 30 divergent
   `docs-pre-consolidation-*` files and the 10 non-duplicate
   `worlds/media/*.bin` files. Nothing in this audit deleted or moved them.
5. **Re-run `status` only with the bridge and Phase 3.4 tests paused**;
   otherwise the count moves during the run itself (as observed).

No other repository cleanup is justified by the evidence. In particular,
do not "fix" the count by assigning `scratch/` to `test`: the `test`
branch already holds 714 curated `scratch/` files, and these 761 are
un-curated run outputs.

## 7. Residual risks

- A second status run during live writes can miss files created after
  their directory was walked (observed: 45 files present on disk after run 1
  but in neither `unassigned` nor `generated`). Treat counts as snapshots.
- `_match_one()` / negation handling is latent only; do not rely on it for
  future ignore rules without tests.
- `.branch-assignments.json` is local-only; a fresh machine has no
  assignments, so the 17 `test` files would reappear as unassigned there.
  That is by design, but worth knowing before a machine change.

## 8. Cleanup follow-up (2026-12-30, after this audit)

### 8.1 Tool fix: `sync-branches.py`

Implemented (no productive application module touched):

- New `is_local_only(path)` using an explicit `LOCAL_ONLY_PATTERNS` list
  mirroring the local-only sections of `main`'s `.gitignore`
  (`docs-pre-consolidation-*/`, `/worlds/media/`, `/worlds/tests/artifacts/`,
  `/scratch/tts-test-config/`, `/docs/vh2/*/*.png`, the two root
  inventories, `/worlds/*.liv_world`, `/worlds/*.liv_definition`).
  Local-only is checked **before** generated/assignment handling in
  `State.classify()` (new `local_only` bucket) and in `cmd_assign()`;
  a stale assignment for a local-only path is now ignored, not honoured.
- `classify()` still uses `is_generated()` (generated dirs/extensions,
  ignore on *both* branches — unchanged semantics), then explicit
  assignments, then `unassigned`. `cmd_status` now prints the territory
  for each unassigned file (`[territory: test — assign to test only]`)
  using `territory_only_branch()`, and reports `Generated` and
  `Local-only` counts separately. Exit code 1 now means only: real
  unassigned files remain.
- `cmd_assign()` refuses local-only and generated files, refuses
  re-assigning to a different branch, and keeps the territory guard.
  `cmd_commit()` re-checks every planned change against
  `is_local_only`/`is_generated` as defence in depth.

### 8.2 `.gitignore` protection

- `app/.gitignore` (`main`): added `/worlds/*.liv_definition` next to the
  existing `/worlds/*.liv_world` and `/worlds/media/` (verified with
  `git check-ignore -v`).
- `test` worktree `.gitignore`: added `/worlds/*.liv_world`,
  `/worlds/*.liv_definition` and `/worlds/media/` — the test branch had
  no private-timeline protection at all. Verified with
  `git check-ignore -v` in that worktree.
- `.gitignore` files are branch-specific and never auto-committed by the
  sync tool; both edits are working-copy changes only (no commit). The
  tool's `LOCAL_ONLY_PATTERNS` protects independently of which
  `.gitignore` is checked out.

### 8.3 Investigation: 30 divergent snapshot files, 10 non-duplicate media blobs

**Snapshot (`docs-pre-consolidation-20261026-172149/`, 211 files, 15.54 MB,
mtimes 10 Oct – 26 Oct 2026):** only **one** of the 30 is divergent from a
tracked counterpart: `vh2/v18-simulation-comparison.md` differs from
`test:docs/vh2/v18-simulation-comparison.md` by exactly one line (a
corrected relative link, `../../virtual_humans/...` → `../../vh2_...`).
The other **29 have no tracked counterpart at all** (no `docs/` file, no
same-basename file in either branch). They are German phase reports from
18–26 Oct 2026 (world turn validation, P1b–P4.2a reliability/NPC work,
latency, scene items, handoff notes). Origin: the pre-consolidation copy
of `docs/` taken 26 Oct 2026; the consolidation evidently dropped them
(possibly deliberately as superseded by later phases, possibly by
oversight — not determinable from the evidence). No content was lost
from a branch that ever held it; the snapshot is the only copy.
Recommendation unchanged: retention is an owner decision; do not publish
or delete.

**Media (`worlds/media/images/*.bin`, 23 files):** every filename is the
SHA-256 of its content (content-addressed cache, matching
`living_world_storage.py`'s media store). 13 are byte-identical to
`main`'s `assets/worlds/policy-panic/*.jpg`. The **10 non-duplicates are
all JPEGs and are referenced by 5 current `worlds/*.liv_*` files** —
they are live runtime media for private worlds, not orphans and not
tracked assets. Must stay local (now enforced by `.gitignore` on both
branches and by `LOCAL_ONLY_PATTERNS`); must not be deleted while the
referencing timelines exist.

### 8.4 Regression tests

`worlds/tests/sync_branches_classification_test.py` (assigned to `test`,
no git repo / bridge / LLM calls; `State`/`cmd_assign` stubbed around
`branch_state()`/`scan_working_tree()`): local-only classification,
unchanged generated semantics (incl. the old `all()` regression),
territory detection, `classify()` bucketing with stale assignments,
and all `cmd_assign` guards (local-only, generated, territory,
wrong-branch re-assignment, legitimate assignments).

```
python worlds/tests/sync_branches_classification_test.py
→ PASS sync-branches classification, territory and publish guards
```

### 8.5 Re-run status (after the fix, bridge still running)

```
Unassigned new files: 763        (was 1,147 in run 2 before the fix)
Generated files: 553
Local-only files: 503            (privately counted 509 a few minutes later)
Exit code: 1 — still blocked, by design
```

Remaining unassigned: 759 `scratch/` run outputs (all territory: test —
visible, deliberately not bulk-assigned) plus 4 new Phase 3.4 files
(`WORLD_HEALTH_CHECK_PHASE34_IMPLEMENTATION.md`,
`phase34_bridge_real_browser.test.js`, `phase34_survival_browser.test.js`,
and the new regression test, now assigned to `test`). Local-only grew
from 503 to 509 between the status run and the recount (247 `worlds/*.liv_*`
files at recount time: 161 `.liv_world`, 86 `.liv_definition`), confirming
the bridge/Phase-3.4 tests keep writing timelines while any status runs.
`main`/`test` remain 0 ahead / 0 behind; no files were deleted, moved or
committed. Changed files and their intended branch: `sync-branches.py`
(tooling, outside the repo — no branch assignment possible), both
`.gitignore` files (branch-specific, working-copy only), this audit and
`sync_branches_classification_test.py` (assigned to `test`). The two new
Phase 3.4 files were left unassigned: they belong to the in-progress
Phase 3.4 work, not to this cleanup.

### 8.6 Remaining uncertainties (after cleanup)

- Whether the 29 snapshot-only reports are worth preserving as history
  (owner decision; they are the only copy).
- Whether `scratch/` run outputs should ever be curated into `test`
  baselines — currently no; they are regenerable.
- `sync-branches.py`'s `_match_one()` still treats `*` as crossing `/`
  and drops `!` negations; harmless today (no negations exist), but any
  future ignore rule must be tested against the matcher, not just `git`.
- Counts remain snapshots: with the bridge running, `worlds/*.liv_*`
  (and therefore the local-only count) grows continuously.

## 8.9 Backup, reference copy and the four scratch exceptions (2026-12-30)

**Backup (done, verified):** `backups/sync-tool/2026-12-30-202752/`
contains byte-identical copies of `sync-branches.py` (SHA-256
`a14228fc…994e64`) and `.branch-assignments.json` (SHA-256
`6050b704…fd43`) plus `SHA256SUMS.txt`; hashes re-verified against the
originals after copying. The assignment store is backed up locally only
and must never be published.

**Reference copy (done):** `docs/development/sync-branches.py` on `main`
(byte-identical, SHA-256 verified, assigned to `main`). `docs/` is not
in `scripts/portable-package.py`'s `TREES`, so the copy is inert.
Pre-inclusion scan: no credentials, no hardcoded user/machine paths,
no localhost or token/secret patterns; defaults are relative
(`<script dir>/app`). `AGENTS.md` now documents recovery (restore from
the reference copy or a timestamped backup, verify hash, run
`sync-branches.py assignments`) and update (copy workspace-root file
over the reference, verify hash, commit to `main` via the sync tool).
There is still exactly one maintained copy — the workspace root.

**Four scratch exceptions (individually checked, none assigned):**

| File | Evidence | Verdict |
|---|---|---|
| `scratch/editor_ui_4_5b_extracted.txt` | Written by tracked `scratch/editor_ui_4_5b_analyze.js:165`, read by tracked `editor_ui_4_5b_freeid.js:3`. Derived extract of `app.js` for a completed refactor. | Regenerable intermediate — no test assignment needed. |
| `scratch/editor_ui_4_5b_slice.txt` | Read by tracked `scratch/editor_ui_4_5b_map.js:9`; no generator found in tracked code. | Historical intermediate, provenance unclear — no assignment; keep local pending owner decision. |
| `scratch/world-communication-intent-fixed.json` | Written by tracked `scratch/world_communication_live_fixed.js` (live Ollama run). | Run output, not an input — no assignment. |
| `scratch/world-communication-intent-live.json` | Written by tracked `scratch/world_communication_live.js` (live Ollama run). | Run output, not an input — no assignment. |

They remain visible as unassigned with `test` territory (correct), but
assigning them would publish regenerable intermediates/outputs, not
test fixtures. Phase 3.4 files appearing alongside them are left to the
Phase 3.4 agent.

## 8.7 Scratch run outputs classified as generated (2026-12-30)

Investigation of the 759 remaining unassigned files (all `scratch/`,
718 json / 22 txt / 19 png, 240 flat + 519 in 51 subdirectories):

- **Reference check:** `git grep` over both tracked trees found 1053
  distinct `scratch/` mentions, but the overwhelming majority are audit
  documents *citing* run outputs (`environment.json`, `summary.json`,
  `reload.json`, …). Filtering to references from executable code
  (`*.js`/`*.py`/`*.cjs`) leaves exactly **4 code-coupled files**:
  `scratch/editor_ui_4_5b_extracted.txt` and
  `scratch/editor_ui_4_5b_slice.txt` (read as inputs by tracked
  `scratch/editor_ui_4_5b_*.js` audit scripts) and
  `scratch/world-communication-intent-{fixed,live}.json` (written by
  tracked `scratch/world_communication_live*.js`). No code reads any
  `phase*`, `living_worlds_*` or `world-model-*` run directory.
- **Classification implemented in `sync-branches.py`:**
  `is_generated_scratch()` — run-directory shapes (`phase*`, `*-check`,
  `*-run*`, `*-final*`, `*-probe*`, `*-strict`, `*-benchmark`,
  `living_worlds_*_2026*`, `living_*_audit-*`, `living-world-manual-*`,
  `world-model-*`) plus flat `.txt`/`.png` (never tracked test files)
  and flat `.json` with output markers (`-live`, `-final`, `phase3-`,
  `phase32-`, `world-`, `world_`, `door_npc_live_`, …). The 4
  code-coupled paths are an explicit `SCRATCH_TERRITORY_EXCEPTIONS`
  set and keep `test` territory. Conservative by design: code files,
  `scratch/fixtures/`, unknown subdirectories and marker-less flat
  JSON (potential new baselines) keep territory.
  Verified against the live list: exactly **755 generated, 4 remaining**.
- **Regression tests** in `sync_branches_classification_test.py`:
  51 representatives (one per run-directory family plus flat shapes),
  the 4 exceptions, the conservative negatives, `classify()` ignoring
  stale assignments for generated outputs, `cmd_assign()` refusing
  generated scratch while accepting exceptions, and `cmd_commit()`
  guards (local-only/generated in a fabricated plan, unassigned block,
  legitimate plan reaching confirmation — with git plumbing stubbed).
  Result: `PASS sync-branches classification, territory and publish guards`.
- **Re-run status after the fix:** unassigned **759 → 5** (the 4
  exceptions plus a new Phase 3.4 file,
  `worlds/tests/phase34_firefox_chrome_real_browser.test.js`, left
  untouched), generated 553 → **1,308** (+755), local-only 539 → 593
  (live `worlds/*.liv_*` growth during the run). Exit code 1 remains,
  now only for the 5 genuinely assignable files.

## 8.8 Versioning of `sync-branches.py` (documented only, no action taken)

`N:\Horde Studio\sync-branches.py` is **not versioned and not
recoverable** from any repository state: the workspace root
`N:\Horde Studio` is not a git repository, the file has no history in
`app` (`git log --all -- sync-branches.py` is empty), and no copy exists
under `backups/`, `documentation-backups/` or any other worktree
(single file found by recursive search). The same applies to the
local-only `.branch-assignments.json`. This matches the design in
`AGENTS.md` ("kept outside the repository"), but it means a lost or
corrupted workspace root loses the only tool that can publish either
branch. Options for the owner (not implemented here): keep a read-only
copy under version control (e.g. in the `test` branch as reference
material, still run from the workspace root), or a timestamped backup
next to the tool. Until then, treat edits to `sync-branches.py` as
unrecoverable except by re-implementation.
