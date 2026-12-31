# Repository & Workspace File Inventory Audit

- Date: 2026-12-30
- Scope: `N:\Horde Studio` — the `app/` shared working tree (both branches)
  and everything outside it (worktrees, backups, `integration-temp/`,
  root files). Builds on `REPOSITORY_UNASSIGNED_FILES_AUDIT.md` §8.7/§8.8;
  classification results there are reused, not re-derived.
- Method: automated, no file-by-file reading. Bucket counts from the
  sync tool's own `classify()`; sizes by `stat` walk; duplicates by
  SHA-256 over all non-pruned files; module usage by basename reference
  search (`git grep`) over both tracked trees; last-modified signals
  from a single `git log --all` pass. No files were deleted, moved,
  changed, committed or pushed. Phase 3.4/3.5 work was not touched.
- Caveat: `git log --all` shows every tracked file as last modified in
  Dec 2026 — the branch split rewrote history (`611c0c1`/`e79e0f8`).
  Commit age is therefore **not** an obsolescence signal here; the
  classification below uses references, hashes and regenerability only.
  Missing static references alone were not treated as proof of
  obsolescence (dynamic loading via `index.html`, bridge `STATIC_FILES`
  and composition adapters is covered by the basename search).

## 1. Totals

| Area | Files | Size |
|---|---|---|
| `app/` (excl. `.git`) | 69,801 | 39,329.5 MB |
| — of which `.tts/` (downloaded models/caches) | 60,794 | 37,898.9 MB |
| `app/.git` | — | 558.9 MB |
| Workspace outside `app/` | ~11,000 | ~4,800 MB |
| **Workspace total** | **~81,000** | **~44,100 MB** |

Tracked files (both branches): **1,765 files, 452.4 MB**. Everything
else is local-only, generated, pruned runtime state or outside the repo.

## 2. Classification by bucket (`app/`)

Measured with `sync-branches.py classify()` (live bridge running;
counts move — see §6):

| Class | Files | Size | Notes |
|---|---|---|---|
| KEEP — tracked main | 796 | — | Productive app; 17 uncommitted Phase 3.4 modifications (in progress, do not touch) |
| KEEP — tracked test | 970 | — | Tests, fixtures, audits; 24 new (incl. Phase 3.4), 2 modified |
| KEEP — assigned new | 25 | 0.3 MB | 24 test, 1 main (new `docs/development/sync-branches.py` reference copy) |
| GENERATED — `scratch/` run outputs + logs | 1,308 | 347.2 MB | §3.1; regenerable by harnesses |
| PRIVATE — `worlds/*.liv_*` (433) + `worlds/media/` (23) | 456 | — | §3.2; live timelines/media |
| PRIVATE/ARCHIVE — `docs-pre-consolidation-*/` | 211 | 15.5 MB | §8.3 of the unassigned audit: 181 duplicates, 29 snapshot-only, 1 one-line divergence |
| GENERATED — `worlds/tests/artifacts/`, `docs/vh2/*/*.png`, root inventories, `tts-test-config/` | 28 | — | Screenshots, generated inventories, disposable DB state |
| GENERATED (pruned, invisible to sync tool) | 67,748 | 38,891.8 MB | `.tts/` 37,898.9, `.venv/` 519.5, `node_modules/` 18.7, `__pycache__/` 1.0 |
| REVIEW — unassigned | 5 | 0.1 MB | 4 scratch exceptions (§8.9) + 1 new Phase 3.4 test file (owner: Phase 3.4 agent) |

## 3. Generated, local-only, duplicates

### 3.1 Generated (1,308 files, 347.2 MB)

`scratch/` dominates: 253 flat files plus 51 run directories
(`phase3*`, `phase32*`, `phase33-*`, `living_worlds_*_2026*`,
`world-model-*`, `living-world-manual-20261114-run{1,2,3}` with 91
files each). Extensions: json 716, log 549, txt 20, png 19.
Regenerability evidence: `scratch/phase32-benchmark/*-summary.json`
self-describes as harness output (`"generated": "phase32-benchmark"`);
Phase 3/3.2/3.3 harnesses regenerate the simulation JSON, engine-gate
logs come from `scripts/check-engine.js`. Caveat: a minority are
evidence cited by audit reports (e.g. manual-run logs in
`LIVING_WORLDS_MANUAL_REPAIR_REPORT_20261114.md`) — regenerating them
requires re-running browser audits. Classify as GENERATED, delete only
in bulk after Phase 3.4/3.5 harnesses are done and reports are kept.

### 3.2 Local-only / private (695 files at measurement)

`worlds/*.liv_*` (433: 161 `.liv_world` + 86 `.liv_definition` at an
earlier recount, growing continuously), `worlds/media/` (23 content-
addressed JPEGs, 10 referenced by current `.liv_*` files — see §8.3 of
the unassigned audit). Never delete, never publish. Identical
`.liv_world` copies across timeline files are not safe cleanup
candidates: they are live store state with revision chains.

### 3.3 Duplicates (SHA-256, all non-pruned files)

311 duplicate groups, 782 files involved, **19.9 MB redundant** — small
in bytes because most groups are 0–5 KB scratch logs. Largest real
redundancy: `docs-pre-consolidation-*/` vs tracked `docs/` (181 files,
~15 MB) and `worlds/media/` copies of `assets/worlds/policy-panic/*.jpg`
(13 files). No large tracked-file duplication exists between `main` and
`test` (only `.gitignore` is shared, by design). Duplicate removal is
low-value except for the snapshot tree, which is ARCHIVE, not garbage.

## 4. Outside the repository

| Path | Files | Size | Class | Evidence / risk |
|---|---|---|---|---|
| `backups/v18.3.8-preparation-20261209/` | 47 | 439.8 MB | **ARCHIVE/KEEP** | Contains `development-all.bundle` (405.5 MB) — plausibly the only copy of pre-split history. Do not delete until history is preserved elsewhere. |
| `backups/app-v18.2.1-before-git-update/` | 307 | 284.9 MB | ARCHIVE | Full pre-git-update app snapshot. Redundant only if the bundle above is verified complete. |
| `backups/extractor_*` (10 dirs) | ~60 | ~30 MB | ARCHIVE/DUPLICATE | Timestamped verified checkpoints (16–17 Dec). Keep newest; older are near-duplicates. |
| `backups/phase3-reference-*`, `phase4-reference-*` | 124 | 15.4 MB | ARCHIVE | Phase reference snapshots, referenced by phase docs. |
| `backups/` other `*_verified_*` | ~50 | ~50 MB | ARCHIVE | Small verified-transfer checkpoints. |
| `integration-temp/` | 5,315 | 1,643.5 MB | ARCHIVE/DUPLICATE | Dominated by `fork-snapshot.patch` (146.2 MB) + upstream `app.js` copies. Redundant only if the `replacement/2026-12-25-fork-snapshot` branch retains the content — verify before any cleanup. |
| `hordestudio-ddkhan24-debug/` | 1,215 | 389.2 MB | REVIEW/DUPLICATE | Standalone app copy, not a registered worktree. Unknown uncommitted debug state — inspect before any action. |
| `hordestudio-integration-20261225/` (worktree) | 2,186 | 480.4 MB | KEEP (worktree) | Registered worktree on `integration/2026-12-25-upstream`, 97 changed/untracked files — active foreign work. Do not touch. |
| `hordestudio-replacement-20261225/` (worktree) | 1,290 | 376.7 MB | KEEP (worktree) | Registered worktree, clean. |
| `hordestudio-upstream-integration-20261103/` (worktree) | 1,251 | 382.3 MB | REVIEW | Detached HEAD, clean. Historical integration checkout. |
| `C:/…/.codex/worktrees/v18.3.8/hordestudio` (worktree) | — | — | KEEP | Codex worktree, detached, clean. |
| `C:/…/opencode/hordestudio-test` (worktree) | — | — | KEEP | `test` branch checkout (only `.gitignore` modified, by design). |
| Root files (`script*.js`, `tmp_patch.js`, `*_audit.md`, launchers) | ~20 | ~0.2 MB | REVIEW | Loose scripts/audits from integration work; launchers duplicated from `app/`. No evidence of current use; trivial size. |
| `apk-merge/` | 143 | 2.9 MB | REVIEW | Detached checkout at `apk/main` (v1.30.2). Historical mobile merge work. |

## 5. Modules, assets, runtime state

- **Unused modules: none found.** 235 tracked `.js` files outside
  `worlds/tests/` and `scratch/` were checked for a basename reference
  in either tracked tree: 0 orphans. Limitation: a shared basename could
  mask a dead file; dynamic loading is covered because `index.html`,
  `horde_mcp_bridge.py` and composition adapters are all searched.
  `labs-*`, `pip-*`, `multiplayer*`, `video-worlds.js` are wired through
  `index.html`/bridge registrations.
- **Tracked `scratch/` (714 files, 71.7 MB): KEEP.** Curated test
  scripts (453 js, 105 py, 103 json fixtures/baselines). Many are
  historical audit scripts referenced by `docs/architecture/.../TEST_CATALOG.csv`
  — historical, but still the test branch's purpose. No obsolescence
  evidence found; do not prune without running the catalog.
- **`assets/` (255 files, 336.6 MB): KEEP.** `bundled/` 273.0 MB and
  `worlds/` 1.8 MB are portable-package trees; `bgm/` 13.6 MB likewise.
  `assets/marketing/` (61 files, 43.2 MB) is the only REVIEW item:
  launch kits, some already ignored in `main`'s `.gitignore`. Owner
  decision whether marketing material belongs in the playable branch.
- **`.tts/` (60,794 files, 37,898.9 MB): GENERATED, owner decision.**
  Downloaded Kokoro voice models (`ming/` 32,283.2 MB), pip cache
  (5,564.1 MB), Triton cache (51.7 MB). Re-downloadable in principle,
  but re-fetching 32 GB of voices is costly; keep unless disk pressure
  forces a decision. The pip/Triton caches (5.6 GB) are the safe part.
- **`.venv/` (519.5 MB) and `node_modules/` (18.7 MB): REVIEW, do not
  delete blindly.** No dependency manifest exists anywhere in either
  tracked tree (no `package.json`, `requirements*.txt`, `pyproject.toml`,
  `uv.lock`, `package-lock.json`), so neither can be reliably rebuilt
  from the repo. The bridge itself is stdlib-only, but browser tests
  need the Node tooling inside `node_modules/`. Reproducibility must be
  fixed (add manifests) before these become GENERATED.
- **`.git/` (558.9 MB): KEEP.** Packed history including large world
  blobs; the only copy of branch history (plus the `backups/` bundle).

## 6. Potentially freeable space (owner decisions only — nothing deleted)

| Tier | Space | Preconditions |
|---|---|---|
| Safe now | ~5.6 GB | `.tts/pip-cache` + Triton cache (pip re-fetches on demand) |
| After Phase 3.4/3.5 harnesses | ~0.35 GB | `scratch/` generated outputs (1,308 files) |
| After verifying fork branch | ~1.6 GB | `integration-temp/` (patch content retained in git) |
| After inspecting debug state | ~0.39 GB | `hordestudio-ddkhan24-debug/` duplicate checkout |
| After bundle verification | ~0.32 GB | `backups/app-v18.2.1-*` + older `extractor_*` (keep newest) |
| Owner decision, expensive | ~32.3 GB | `.tts/ming/` voice models (re-download) |
| After adding manifests | ~0.54 GB | `.venv/` + `node_modules/` |

Never freeable: `.git/`, `worlds/*.liv_*`, `worlds/media/`, tracked
`assets/`, `backups/v18.3.8-preparation-20261209/` until history is
preserved elsewhere, and any uncommitted Phase 3.4/3.5 work.

## 7. Recommended cleanup order

1. Preserve history: verify `development-all.bundle` restores; only then
   consider `app-v18.2.1-*` and older `extractor_*` backups.
2. Free pip/Triton caches (`.tts/pip-cache`, `.tts/triton-cache`).
3. After Phase 3.4/3.5 are committed: clear `scratch/` generated outputs
   in bulk (the sync tool already classifies them; deletion is the only
   remaining step and needs owner approval).
4. Verify `integration-temp/fork-snapshot.patch` content is in the
   fork-snapshot branch; then archive/remove `integration-temp/`.
5. Inspect `hordestudio-ddkhan24-debug/` for unique state; remove only
   if it is a pure copy.
6. Add dependency manifests (`package.json`, Python requirements) so
   `.venv/`/`node_modules/` become safely regenerable.
7. Decide on `.tts/ming/` (32 GB) and `assets/marketing/` (43 MB) as
   owner-level retention decisions; both are keep-by-default here.

## 8. Residual uncertainties

- Whether `backups/v18.3.8-preparation-20261209/development-all.bundle`
  is complete: **CLOSED by owner report 2026-12-30 — verification
  was completed outside this audit and must not be repeated.**
  (Still true in §9.5: the bundle does not cover uncommitted
  changes, notably the integration worktree's staged/unstaged work.)
- Whether `hordestudio-ddkhan24-debug/` contains uncommitted work that
  exists nowhere else: **RESOLVED in §9.4 — 4 unique files.**
- Whether `integration-temp/fork-snapshot.patch` duplicates the
  fork-snapshot branch (not diffed). **Still open** (§9.5 #13).
- Whether any of the 311 duplicate groups include a *modified* copy
  that is the only current version (hash-identical groups are safe;
  near-duplicates were not diffed).
- Generated/local-only counts are snapshots: with the bridge running,
  `worlds/*.liv_*` grows continuously, and Phase 3.4/3.5 add files
  daily. Re-run `sync-branches.py status` before acting on any count.

## 9. Continuation 2026-12-30 (interim — do not repeat bundle verification)

Bundle verification was reported complete by the owner and is **not**
repeated here. The active integration worktree
(`hordestudio-integration-20261225/`, `integration/2026-12-25-upstream`)
was left untouched; all checks below are read-only (`git -c
safe.directory='*'` for dubious-ownership clones, no fetch, no writes
outside this file). §9.1 is evidence-backed; §9.2–§9.6 are filled in
as the remaining tasks complete.

### 9.1 Branch assignments — final check (done)

- Assignment store: workspace-root `.branch-assignments.json`, **26
  entries** (1 `main`, 25 `test`). Every assigned path exists on disk
  under `app/`; **none is yet present in its target branch**
  (`git ls-tree` on `main`/`test` returns no hit for any of the 26) —
  all are pending, uncommitted assignments, not errors.
- No cross-assignment: no `main`-assigned path occurs in `test` and no
  `test`-assigned path occurs in `main`.
- Branch inventories: `main` 796, `test` 970, `integration/2026-12-25-upstream`
  2101, `replacement/2026-12-25-fork-snapshot` 1289,
  `upstream/main` 1289, `apk/main` 142. Union over all six refs: 2418.
  `main ∩ test = {.gitignore}` only. `replacement-only = 0` and
  `upstream-only = 0` (replacement is upstream/main plus 0 unique
  paths by name; it differs only by commit content). `integration-only`
  (by name, vs main+test+replacement+upstream) = 492; `main-only` = 44;
  `test-only` = 111.
- Uncommitted `.gitignore` change in `app/` (worktree vs `main` HEAD):
  exactly one added line, `+/worlds/*.liv_definition` — consistent with
  `LOCAL_ONLY_PATTERNS` in `sync-branches.py` (line 68). This change is
  uncommitted and must not be silently dropped; it is part of the
  local-only classification, not a product change.
- Remaining for this section: confirm the live `sync-branches.py
  status` unassigned/generated/local-only counts for `app/` (the
  `status` run was slow because `scan_working_tree()` hashes every
  non-pruned file; result to be appended when it returns, not polled).
  **Done (background run, no fetch):** `main` 0 ahead/behind,
  17 modified + 1 new (assigned); `test` 0 ahead/behind, 2 modified
  (`scratch/world_registered_effect_proxy_audit.js`,
  `scratch/world_role_consequence_audit.js`) + 25 new (assigned);
  **6 unassigned** (all territory `test`, incl. the 4
  `SCRATCH_TERRITORY_EXCEPTIONS` plus `scratch/phase34_conflict_probe.js`
  and `worlds/tests/phase34_firefox_chrome_real_browser.test.js` —
  this supersedes the §2 "5 REVIEW" count); generated 1308;
  local-only 1099 (vs §2's 695, which predated the
  `.liv_definition` classification; `worlds/*.liv_*` on disk now
  552 `.liv_world` + 291 `.liv_definition` at root — counts grow
  continuously, treat as snapshot). Status: **BLOCKED** until the
  6 unassigned files are assigned. Note: the `.gitignore` change is
  invisible to `status` (branch-specific handling) — commit it only
  deliberately, per branch.

### 9.2 Portable rules and missing exclusions (done, read-only)

`scripts/build-portable.sh` copies 41 named root files, then
`scripts/portable-package.py stage` copies whole trees (`TREES`:
`world-packs`, `worlds`, `virtual_humans`, `infrastructure`, `chat`,
`ui`, `assets/bundled`, `assets/worlds`, `assets/manual`,
`assets/bgm`, `multiplayer-relay`, `deploy/vh2-self-host`), then
`stage-node-runtimes.py`, then verifies. Exclusions are purely
name/suffix based (`PRIVATE_NAMES`/`NOISE_NAMES`/`excluded()`):
`.env`, `.git`, `.venv`, `.tts`, `venv`, `node_modules`, `.wrangler`,
`mcp-auth.json`, `always-on-queue.json`, `storage-state.json`,
`cookies.json`; suffixes `.pyc/.pyo/.sqlite*/.db/.log/.liv_world`.

**Missing exclusions — `worlds` is staged wholesale, so:**

| Gap | Effect |
|---|---|
| `*.liv_definition` | Not excluded (only `*.liv_world` is). Worktree `.gitignore` gained the line, but `portable-package.py` and `verify-portable-package.py` were not updated. Private definition state can leak into a public ZIP. |
| `worlds/tests/` (121 files on disk) | Not excluded. Test/audit material that `AGENTS.md` reserves for the `test` branch would be shipped in the playable package. |
| `worlds/media/` | Not excluded by name/suffix (currently 0 files, so no live leak, but the rule does not exist). |
| `scratch/` | Safe only because it is not in `TREES` — no explicit exclusion exists if `TREES` is extended. |
| `.liv_*` generally | Only the `.liv_world` suffix is listed; any future `.liv_*` variant leaks by default. |

`verify-portable-package.py` does not close these gaps: its
forbidden-part list omits `.tts`, `.liv_world`, `.liv_definition`,
`worlds/tests` and `worlds/media` entirely (it relies on
`portable-package.py` having filtered them, which § above shows it
does not for `*.liv_definition`/`worlds/tests`). No portable build
was run for this audit; these are static findings.

### 9.3 Missing dependency manifests (done)

No manifest in any tracked ref except `apk/main`'s
`tests/package.json` + `tests/package-lock.json` (mobile tests only):

| Ref | `package.json` / lock | `requirements*.txt` / `pyproject.toml` / `uv.lock` |
|---|---|---|
| `main`, `test`, `integration/*`, `replacement/*`, `upstream/main` | none | none |
| `apk/main` | only `tests/` | none |

Actual third-party imports (AST scan of tracked `.py` in `main`/`test`;
local `vh2_*`/`scratch/*` imports excluded):

- **Python, runtime (mostly lazy/optional):** `numpy`,
  `onnxruntime`, `kokoro_onnx`, `soundfile` (`kokoro_service.py`),
  `torch` + `kokoro` (`kokoro_tts_adapter.py`), `certifi`
  (`horde_mcp_bridge.py:1986`, lazy), `Pillow` (`vh2_media.py`, lazy).
  `tts_management.py:137-139` probes `torch/torchaudio/transformers/
  huggingface_hub/onnxruntime/diffusers` at runtime (strings, not
  imports) — these are probed, not declared.
- **Python, build/docs only:** `Pillow` + `reportlab`
  (`docs/user-manual/v18.3.5/build.py`), `Pillow`
  (`scripts/build-html-handbook.py`).
- **Python, test-only:** `torch` + `triton`
  (`scripts/test_tts_tiny_triton.py`), `osmium` (`tools/build_world_pack.py`).
- **Node:** no `require()`/`from` of external packages in tracked
  `.js` (classic scripts). `node_modules/` on disk contains only
  `playwright` + `playwright-core`, used by
  `.github/workflows/engine-checks.yml` and browser harnesses; its
  only lockfile is the generated `node_modules/.package-lock.json`
  (964 B) — not a committed manifest.

### 9.4 Unique, unsecured changes (done, hash-compared vs all refs)

Method: `git hash-object` of every changed/worktree file compared
against all blob SHAs in `git rev-list --all --objects` (committed
objects only). "Unique" = blob exists in no ref. Nothing was staged
or committed. Sizes/diffs are from `git diff --stat`.

| Worktree | State | Unique (unsecured) | Notes |
|---|---|---|---|
| `app/` (`main`) | 18 modified tracked (incl. `.gitignore`), 129 untracked entries, nothing staged | **20 files**: all 18 modified tracked files + `bridge_phase34_stderr.log` + `docs/development/sync-branches.py` (assigned, pending) | 133 untracked files already match a committed blob somewhere (test-branch material on disk, expected in the shared tree). 737+/53− across 18 files. |
| `hordestudio-integration-20261225/` | HEAD `c76006e` (ancestor of `origin/main`, 5 behind), 77 staged (4812+/147−), 30 unstaged (190+/195−) | **25 worktree files**: 14 unique in the index (incl. `app.js`, `index.html`, `horde_mcp_bridge.py`, `scripts/portable-package.py`, `scripts/check-engine.js`) + 16 unique unstaged (incl. `worlds/app/turn/controller.js`, `worlds/app/world-agent.js`, `worlds/bundled/vaelora.js`) | 63 staged changes already match a committed blob elsewhere; 14 unstaged match elsewhere. **The staged changes are not in any bundle** (owner warning) — the bundle covers committed history only. Do not touch this worktree. |
| `hordestudio-ddkhan24-debug/` | detached, 8 modified, 6 untracked | **4 unique**: `docs/validation-debug-report.md`, `scratch/world-live-before-partial.json`, `scratch/world-live-results.json`, `scratch/world_live_measure_summary.js` | Rest matches committed blobs. Dubious-ownership clone; read via `-c safe.directory='*'`. |
| `C:/…/opencode/hordestudio-test` (`test`) | 1 modified | **1 unique**: `.gitignore` (branch-specific, by design) | — |
| `hordestudio-replacement-20261225/`, `hordestudio-upstream-integration-20261103/`, `apk-merge/`, `C:/…/.codex/…/hordestudio` | clean | 0 | — |

Workspace root (outside any repo — no git protection at all):
14 files have a blob in no ref, incl. `sync-branches.py` (the
maintained copy; byte-identical to the assigned
`docs/development/sync-branches.py`), `INTEGRATION_AUDIT.md`,
`LIVING_WORLDS_BUILDER_HEALTHCHECK_AUDIT.md`,
`LIVING_WORLDS_MANUAL_TEST_FIXES.md`, `move_relationship_drift.py`,
`resolve_upstream_conflicts.py`, `tmp_patch.js`, `update_cache_keys.py`,
`script.js`, `script2.js`, `script3.js`, `script_validate.js` and
the two `integration-*-gate-20261103.log` files. (`.branch-assignments.json`
is local-only by design; `git` is an empty file, blob `e69de29b`.)
Exact-blob uniqueness does not prove these are not near-duplicates
of tracked files — content diffs were not run.

### 9.5 Concrete removal list (proposal only — nothing deleted)

Measured 2026-12-30 (live tree, drift from §1 is expected; §1's
`.tts` total 37,898.9 MB was not reproduced — measured now
36,143.2 MB, file count essentially unchanged at 60,792).

| # | Path | Files / size | Class | Precondition / risk |
|---|---|---|---|---|
| 1 | `app/.tts/pip-cache/` | 454 / 5,306.3 MB | Cache | Safe: re-fetched on demand via `PIP_CACHE_DIR` (`tts_management.py:70`). |
| 2 | `app/.tts/triton-cache/` | 980 / 49.3 MB | Cache | Safe: regenerated by Triton. |
| 3 | `app/.tts/hf-cache/`, `app/.tts/tmp/`, `app/.tts/references/`, `app/.tts/kokoro_adapter.log` | 4 / ~0 MB | Empty/log | Safe. |
| 4 | `app/.tts/ming/0.5b/venv/` + `app/.tts/ming/tiny/venv/` | 58,907 / 11,234.4 MB | Rebuildable venv | Rebuildable from `source/` + `requirements-tiny-windows.txt` only via the install flow; **not** reproducible from git (no manifest, §9.3). Keep until a manifest exists. |
| 5 | `app/.tts/ming/0.5b/model/` | 37 / 3,004.4 MB | Ming model (download) | Re-downloadable from `inclusionAI/Ming-3.0-tts-0.5b` via `tts_management.py`. |
| 6 | `app/.tts/ming/tiny/model/` | 131 / 18,007.0 MB | Ming model (download) | Re-downloadable from `inclusionAI/Ming-3.0-tts-tiny`. Largest single item in the workspace. |
| 7 | `app/.tts/ming/*/source/`, `installed.json`, `install-test.wav`, `audio-cache/` | 265 / ~31 MB | Install provenance | Keep with the model dirs; `audio-cache` is regenerable. |
| 8 | `app/.tts/kokoro/` | **does not exist** | — | Kokoro (`kokoro-v1.0.onnx` + `voices-v1.0.bin`, `tts_management.py:27-30`) is **not currently installed**. No Kokoro voices are present to remove; the removal task is vacuous for Kokoro until/unless installed. Do not confuse Ming `campplus.onnx` (27 MB each) with Kokoro voices. |
| 9 | `app/.venv/` | 519.5 MB (§1) | Env, no manifest | Only after §9.3 manifests exist. |
| 10 | `app/node_modules/` (playwright only) | 18.7 MB (§1) | No manifest | Only after a root `package-lock.json` exists. |
| 11 | `app/scratch/` generated outputs | 1,308 / 347.2 MB (§1) | Generated | After Phase 3.4/3.5 harnesses are committed (§3.1 caveat). Tracked `scratch/` (714 files) is **not** removable. |
| 12 | `app/docs-pre-consolidation-20261026-172149/` | 211 / 15.5 MB | Archive | 181 duplicates of tracked `docs/` (§8.3); 29 snapshot-only files need an explicit keep/drop decision first. |
| 13 | `integration-temp/` | 5,315 / 1,643.5 MB (§4) | Duplicate | Only after verifying `fork-snapshot.patch` content in `replacement/…` (not done here; §8.2 of §8 list). |
| 14 | `hordestudio-ddkhan24-debug/` | 1,215 / 389.2 MB (§4) | Duplicate + 4 unique files (§9.4) | Preserve the 4 unique files first. |
| 15 | Workspace root loose files (§9.4) | ~0.2 MB | Outside git | Preserve `sync-branches.py` (maintained copy) and the 3 audits + 4 scripts; `script*.js`/`tmp_patch.js` need a content check before any drop. |

Never removable on this evidence: `app/.git/` (558.9 MB),
`worlds/*.liv_*` (843 at root at last count, growing),
`worlds/media/`, tracked `assets/`, `backups/v18.3.8-preparation-20261209/`
(bundle — verification now reported complete by the owner; treat
§8.1 as closed, but §8.2–§8.4 below remain open).

### 9.6 Required git inventory vs local vs legacy (done)

- **Required in git — `main` (796):** playable app only, per
  `AGENTS.md`. This is the portable package's source (41 named
  files + `TREES`, §9.2) and the only branch a fresh clone needs
  to run. Pending: 17 modified + 1 new (assigned) + the
  `.gitignore` `*.liv_definition` line (§9.1).
- **Required in git — `test` (970):** tests, fixtures, audits,
  verification scripts; not runnable alone. Pending: 2 modified +
  25 new (assigned) + 6 unassigned (§9.1) that block commits.
- **Required locally only (never in git):** `worlds/*.liv_*`,
  `worlds/media/`, `.tts/` (Ming/Kokoro models, §9.5),
  `.venv/`, `node_modules/`, `scratch/` generated outputs,
  `.branch-assignments.json`, `sync-branches.py` at workspace
  root, `backups/`.
- **Legacy / fork branches — not needed for current `main`/`test`:**
  `integration/2026-12-25-upstream` (2101 files; HEAD behind
  `origin/main`, worktree dirty — §9.4), `replacement/2026-12-25-fork-snapshot`
  and `upstream/main` (1289 each, identical path sets; replacement
  differs only by commit content, ahead 2/behind 2 vs upstream),
  `apk/main` (142; `remotes/apk/main` v1.30.2, only branch with a
  `package.json`/`package-lock.json`, in `tests/`).
  `hordestudio-upstream-integration-20261103/` (detached, clean)
  and `apk-merge/` are historical checkouts of the same legacy
  inventory, not additional content.

Consequence (corrects §5's "bridge itself is stdlib-only"): the
bridge's core is stdlib-only, but Kokoro/TTS is a real, undeclared
dependency stack; `.venv/` (519.5 MB, `kokoro_onnx 0.6.1`,
`onnxruntime_gpu 1.23.2`, `numpy 2.5.4`, …) cannot be rebuilt from
the repo. Add a root `requirements*.txt`/`pyproject.toml` (split
core vs TTS vs docs/test) and a root `package.json` +
`package-lock.json` (playwright) before `.venv/`/`node_modules/`
can be classified as regenerable.

### 9.7 Still open (no further checks were run)

1. Assign the 6 unassigned files (§9.1) — owner decision; this
   audit did not assign anything.
2. Fix the portable exclusions in §9.2 (`*.liv_definition`,
   `worlds/tests/`, `worlds/media/`, `*.liv_*` generally) and the
   `verify-portable-package.py` forbidden-part list — code change,
   out of scope for this read-only audit.
3. Add dependency manifests (§9.3) — code change, out of scope.
4. Verify `integration-temp/fork-snapshot.patch` against the
   `replacement/…` branch before any removal (§9.5 #13).
5. Near-duplicate (hash-differing) copies among the 311 duplicate
   groups — not diffed (§8.4).
6. Whether the 26 assigned new files and the 18 modified tracked
   files in `app/` are ready to commit — content review, out of
   scope; this audit only establishes uniqueness/unsecured status.
7. Re-run counts before acting: `worlds/*.liv_*`, `scratch/`
   generated outputs and `.tts/` all change while the bridge runs.

## 10. Final cleanup and classification 2026-12-30 (this pass)

No commits, pushes, history changes, browser/bridge/simulation tests,
Ollama restarts or integration-worktree access. Only the explicitly
approved `.tts` deletion below was performed; all other findings are
read-only. §9 bundle verification was not repeated.

### 10.1 Approved `.tts` deletion — done, verified

Pre-check: running Python processes were the bridge on `.venv` and a
Codex Python (`horde_mcp_bridge.py`); no process used a `.tts` venv.
Kokoro confirmed absent (`.tts/kokoro/` MISSING), no search repeated.
Deleted exactly (measured before deletion, free space 363.64 → 399.03
GiB, +35.39 GiB; 36,113 MB total):

| Path | Files | MB |
|---|---|---|
| `app/.tts/ming/0.5b/model/` | 37 | 2,865.2 |
| `app/.tts/ming/tiny/model/` | 131 | 17,172.8 |
| `app/.tts/ming/0.5b/venv/` | 28,572 | 4,863.1 |
| `app/.tts/ming/tiny/venv/` | 30,335 | 5,852.9 |
| `app/.tts/pip-cache/` | 454 | 5,306.3 |
| `app/.tts/triton-cache/` | 980 | 49.3 |
| `app/.tts/ming/*/audio-cache/` | 9 | 3.0 |
| `app/.tts/hf-cache/`, `tmp/`, `references/` | 4 | 0 |

(§9.5's venv figure of 11,234.4 MB was stale; live recount before
deletion was 10,716.0 MB. Models/venvs/cache are re-downloadable via
`tts_management.py`; no TTS code, adapter or function was removed.)
Preserved and verified present: `ming/*/source/`, `ming/*/installed.json`,
`ming/tiny/requirements-tiny-windows.txt`, `ming/*/install-test.wav`,
`kokoro_adapter.log`. Remaining `app/.tts/`: 272 files, 30.6 MB.
Remaining `app/` (excl. `.git`, live recount): 9,766 files, 1,456.8 MB.
`.venv/` (495.4 MB) and `node_modules/` (17.8 MB) deliberately retained
until reproducible manifests exist (§9.3). Workspace is now dominated
by worktrees/backups, not `.tts`.

### 10.2 The six unassigned files — classified, none assigned this pass

| File | Content evidence | Classification |
|---|---|---|
| `scratch/editor_ui_4_5b_extracted.txt` (Dec 16) | Extract of `app.js` written by tracked `editor_ui_4_5b_analyze.js`, read by tracked `editor_ui_4_5b_freeid.js` | Regenerable intermediate; deliberate `SCRATCH_TERRITORY_EXCEPTIONS` entry — do not publish, do not delete while readers exist |
| `scratch/editor_ui_4_5b_slice.txt` (Dec 16) | Mapped `app.js` positions, read by `editor_ui_4_5b_map.js`, no generator found | Historical intermediate, provenance unclear — local only, owner decision |
| `scratch/world-communication-intent-{fixed,live}.json` (Nov 11) | Lists written by tracked `world_communication_live*.js` live Ollama runs | Pure run outputs → **generated** in substance (flat-JSON markers `world-`/`-live` already match `is_generated_scratch`); they stay visible only because the exception set overrides it — Codex follow-up: drop these two from `SCRATCH_TERRITORY_EXCEPTIONS` so no permanent unassigned entry remains for run outputs |
| `scratch/phase34_conflict_probe.js` (Dec 30, 20:44) | Playwright conflict probe, Phase 3.4 | **Temporarily blocked** — Phase 3.4 active, file edited today; reusable test → `test` once Phase 3.4 lands |
| `worlds/tests/phase34_firefox_chrome_real_browser.test.js` (Dec 30, 21:00) | Playwright Firefox/Chrome real-browser test | **Temporarily blocked** — same reason; reusable test → `test` once Phase 3.4 lands |

No assignment-store change was made for any of the six. The 4 scratch
exceptions are not "fixed" by assigning them (that would publish
intermediates/run outputs, contrary to §8.9 of the unassigned audit).

### 10.3 Existing 26 assignments and `.gitignore` — verified, unchanged

All 26 entries exist on disk under `app/`, none is yet in its target
branch, no cross-assignment. 1 `main`: `docs/development/sync-branches.py`
(reference copy, correct). 25 `test`: audits, implementation reports,
Phase 3.5 plan, Phase 3.3 fixtures/tests, Phase 3.4 tests and the
classification regression test — all test-territory under §3/AGENTS.md.
Uncommitted `.gitignore` changes are branch-specific and correct:
`main` +1 line `/worlds/*.liv_definition`; `test` worktree +3 lines
(`.liv_world`, `.liv_definition`, `/worlds/media/`). Never auto-commit;
the sync tool's `LOCAL_ONLY_PATTERNS` covers both checkouts independently.
Sync architecture (single maintained copy at workspace root, reference
copy, local-only assignment store) preserved; no tool code changed.

### 10.4 Bundled worlds and media — verified, all in `main`

Tracked `main`: `worlds/bundled/` (3), root `policy-panic-world.js`
(2.6 MB, images embedded as base64), `world-packs/` (2), `assets/worlds/`
(16), `assets/bundled/` (120), `assets/bgm/` (3), `worlds/tests/` 0,
`worlds/media/` 0. Reference evidence: `assets/worlds/*.js` loaded by
`index.html`; `assets/bundled/` fetched by `bundled-humans.js` and
`infrastructure/providers/image-models.js`; `assets/bgm/` matched by
`living_world_storage.py:35` and the `index.html` dropzone. The bundled
world JS files carry no external `assets/` references (self-contained).
`worlds/media/` on disk is only a content-addressed private runtime
cache (23 `.bin`, §8.3 unassigned audit) — local-only, not a bundled
asset tree; no blanket exclusion of `worlds/media/` or `*.liv_definition`
would lose bundled content, but staging must still exclude both
(§9.2 gaps stand). `assets/marketing/` (61 files, ~43 MB, tracked on
`main`, partly already ignored) is not required by the playable app —
owner decision to keep or move out of `main`; not changed here.
Required git inventory (tracked blob sizes, live): `main` 796 files,
358.2 MB; `test` 970 files, 72.7 MB. Private/local-only `worlds/*.liv_*`
now 598 `.liv_world` + 314 `.liv_definition` at root (growing live).

### 10.5 Historical stocks and removal list — nothing deleted

- `integration-temp/fork-snapshot.patch` (146.2 MB, 1,252 diffs, 1,082
  new files): **not** verified as redundant. 1,243/1,252 paths exist in
  the union of `main`+`test`+`replacement`+`integration`, but 9 names are
  missing (`assets/worlds/bundled-content.js`, `docs/validation-debug-report.md`,
  `docs/releases/v18.3.7.md`, `v18.3.8.md`, `docs/worlds2-architecture.md`,
  `virtual_humans/backend/vh2_photo_intent.py`, `worlds/scene-ledger.js`,
  2 integration docs) — content/renames not blob-compared. Do not delete
  `integration-temp/` (1,643.5 MB) until those 9 are resolved.
- `hordestudio-ddkhan24-debug/` (389.2 MB): 4 unique files re-confirmed:
  `docs/validation-debug-report.md` (28 KB audit report, Oct 27),
  `scratch/world_live_measure_summary.js` (reusable summary script),
  `scratch/world-live-{before-partial,results}.json` (4.4 + 7.8 MB live
  Ollama captures). Preserve the 2 scripts/report before any checkout
  removal; the 2 JSON captures are run outputs.
- `backups/v18.3.8-preparation-20261209/development-all.bundle`
  (405.5 MB) retained untouched; bundle covers committed history only.
  `backups/app-v18.2.1-*` (284.9 MB) and older `extractor_*` remain
  removable only with owner approval (bundle verification was closed by
  owner report, §8.1). `docs-pre-consolidation-*/` (15.5 MB): 29
  snapshot-only reports + 1 one-line divergence — retention decision
  still open. Near-duplicates among the 311 duplicate groups were not
  diffed (§9.7 #5).

### 10.6 Codex implementation assignment (not implemented)

1. **Manifests**: root Python manifests split core / TTS (`numpy`,
   `onnxruntime`, `kokoro_onnx`, `soundfile`, `torch`, `kokoro`,
   `certifi`, `Pillow`) / docs-test (`reportlab`, `osmium`, `triton`)
   per §9.3, plus root `package.json` + `package-lock.json` (playwright
   only). Then reclassify `.venv/`/`node_modules/` as generated.
2. **Portable exclusions** in `scripts/portable-package.py` and
   `scripts/verify-portable-package.py`: `*.liv_*` generally,
   `worlds/tests/`, `worlds/media/`, `scratch/` explicitly; add the
   missing forbidden parts (`.tts`, `.liv_*`, `worlds/tests`,
   `worlds/media`) to verification. Keep `world-packs/`,
   `worlds/bundled/`, `assets/bundled|worlds|bgm` fully included.
3. **On-demand model install**: document/verify `tts_management.py`
   re-download of Ming 0.5b/tiny and Kokoro from a fresh checkout
   (no models in git or portable ZIP).
4. **Sync tool**: drop the 2 pure run-output JSONs from
   `SCRATCH_TERRITORY_EXCEPTIONS`, keep the 2 code-coupled `.txt`
   exceptions, update `sync_branches_classification_test.py`, re-copy
   the reference copy with hash check.
5. Private vs bundled world separation: only if structural mixing is
   found in staging — the current tree already separates tracked
   bundled definitions from local-only `worlds/*.liv_*` + `worlds/media/`;
   enforce via item 2 above instead of moving files.

Open risks/blockers: Phase 3.4/3.5 in progress (2 unassigned tests +
modified tracked files); 9 unresolved fork-patch names; `assets/marketing/`
retention; `docs-pre-consolidation-*/` retention; no reproducible
manifests yet (`.venv`/`node_modules` not regenerable).

## 11. Re-check 2026-12-31 (read-only, except this section)

No full re-inventory, no tests, no deletions, no sync/commit/push.

### Done since §10
- **Phase 3.4 assignments closed:** `worlds/tests/phase34_firefox_chrome_real_browser.test.js`, `scratch/phase34_conflict_probe.js` and `worlds/tests/phase34_persistence_regression.test.js` are now assigned `test`. Assignment store: **29 entries (1 `main`, 28 `test`)**, up from 26. §9.7 #1 / §10.2 "temporarily blocked" is done for these.
- **`.tts` deletion stands:** still 272 files; `.venv/` and `node_modules/` retained as before.
- Uncommitted tracked state unchanged: 18 modified tracked files, 0 staged.

### Still open / unchanged
- **Unassigned:** only the 4 `SCRATCH_TERRITORY_EXCEPTIONS` remain, and the exception set is unchanged — including the 2 `world-communication-intent-*.json` run outputs §10.6 #4 proposed dropping. They block nothing only while the exception exists; the sync-tool change itself is still pending.
- **Dependency manifests still missing:** no tracked and no root `package.json`/`package-lock.json`, `requirements*.txt`, `pyproject.toml` or `uv.lock` (only `apk/main/tests/` as before). `.venv/`/`node_modules/` therefore still not regenerable from the repo (§9.3, §9.7 #3, §10.6 #1).
- **Portable corrections still required:** `scripts/portable-package.py` still excludes only `.liv_world`; `scripts/verify-portable-package.py` still has none of the §9.2 gaps closed. `*.liv_definition` (now 504 on disk, was 314), `worlds/tests/` and `worlds/media/` (currently 0 files) still leak by rule (§9.2, §9.7 #2, §10.6 #2). `worlds/*.liv_world` grew to 949.
- **`integration-temp/fork-snapshot.patch` still unverified:** all 7 named missing paths (§10.5) are absent from every ref (heads/remotes); the 2 integration docs were not name-checked. `integration-temp/` must not be removed (§9.7 #4).
- **Near-duplicates (311 groups) still not diffed** (§9.7 #5); `assets/marketing/` and `docs-pre-consolidation-*/` retention still owner decisions (§10.5).

### Concrete steps before commit/push
1. Review the 18 modified tracked files and the 29 assigned new files per branch; commit `main` and `test` separately via `sync-branches.py` (never bulk). The branch-specific `.gitignore` change stays deliberate, never auto-committed.
2. Implement the portable exclusions + forbidden-part list (§10.6 #2) and the dependency manifests (§10.6 #1) before any portable/`.venv`/`node_modules` cleanup claim.
3. Drop the 2 run-output JSONs from `SCRATCH_TERRITORY_EXCEPTIONS`, update `sync_branches_classification_test.py`, re-copy the reference copy with hash check (§10.6 #4).
4. Resolve the 7 named + 2 integration-doc fork-patch names, or keep `integration-temp/`; take explicit retention decisions on `assets/marketing/` and `docs-pre-consolidation-*/`.

## 12. Final cleanup 2026-12-31 (this pass)

Read-only except: removal of the 2 run-output JSONs from
`SCRATCH_TERRITORY_EXCEPTIONS` (below), their classification-test
update, the reference-copy hash sync, the external backup in
`backups/final-cleanup-20261231/` (copies/hashes only), and this
section. No tests, no sync/commit/push, no deletions, no private
worlds, no integration-worktree access. Codex files
(`scripts/build-portable.sh`, `scripts/portable-package.py`,
`tts_management.py`, new `package.json`/`package-lock.json`/
`pyproject.toml`/`requirements-tts-kokoro.txt`/
`INSTALL_DEPENDENCIES.md`) were not edited or assigned; the
modified-tracked count therefore drifted 18 → 21 mid-pass.

### 12.1 The four `SCRATCH_TERRITORY_EXCEPTIONS` — resolved

| File (SHA-256, first 16) | Evidence | Decision |
|---|---|---|
| `scratch/editor_ui_4_5b_extracted.txt` (`5c11eb53e9c31f50`) | Written by tracked `editor_ui_4_5b_analyze.js:165`, read as input by tracked `editor_ui_4_5b_freeid.js:3` | **Keep exception** — code-coupled intermediate, local only |
| `scratch/editor_ui_4_5b_slice.txt` (`f7131e6068ed1f97`) | Read as input by tracked `editor_ui_4_5b_map.js:9`; no generator found | **Keep exception** — historical intermediate, owner decision pending |
| `scratch/world-communication-intent-fixed.json` (`dd6b507fd98369f4`) | Written only by tracked `world_communication_live_fixed.js` (live Ollama run); only an audit report cites it | **Removed from exceptions** — regenerable run output, matches `world-` marker |
| `scratch/world-communication-intent-live.json` (`b3668d7e9b767732`) | Written only by tracked `world_communication_live.js`; same | **Removed from exceptions** — regenerable run output |

No physical file was deleted. `sync-branches.py` (workspace-root
maintained copy) now has 2 exceptions; the two JSONs were added to
`SCRATCH_GENERATED_EXAMPLES` in `worlds/tests/sync_branches_classification_test.py`
(the exception loop is generic). Reference copy re-copied from the
maintained copy, SHA-256 identical:
`e0147e2947086b7b031155838a4a4171bb0559aba41512728de80e024bd174da`.
Two exceptions remain, so `sync-branches.py status` still reports
them as unassigned/territory — by design.

### 12.2 Fork-patch names and unique securing

All 9 patch paths are absent from every ref and from disk in
`app/`. Reconstructing the deleted (`-`) hunks and hashing as git
blobs (LF/CRLF variants): **2 are present as blobs under other
names** (`worlds/scene-ledger.js`, `docs/worlds2-architecture.md`);
**7 are content-unique in no ref** — `assets/worlds/bundled-content.js`,
`docs/integrations/frief84-worlds-2026-10-17.md`,
`docs/integrations/vh2-photo-worlds-reliability-2026-10-23.md`,
`docs/releases/v18.3.7.md`, `docs/releases/v18.3.8.md`,
`docs/validation-debug-report.md`,
`virtual_humans/backend/vh2_photo_intent.py`. The debug checkout's
`docs/validation-debug-report.md` is a near-duplicate of the patch
version (different blob), so the patch itself must be preserved
until the 7 are extracted/assigned. `fork-snapshot.patch`
SHA-256 `81b9d4ddc0c4f3731fd0d0fd4c3b0f5ec5ffc1bc32323080c9207d2112ee8c24`.

Secured outside the repo in `backups/final-cleanup-20261231/`
(`MANIFEST.json`, 41 entries, copies re-hashed and verified):
4 debug-unique files (see §9.4 hashes), diffs vs `main` for the 18
non-Codex modified tracked files, 15 workspace-root loose files
(incl. the new `sync-branches.py` and `.branch-assignments.json`),
hash-only records for the 3 Codex-modified files, and
`integration-temp-SHA256SUMS.txt` covering all 5,315 files of
`integration-temp/` (read-only hashing; nothing moved/deleted).
External archiving is thus prepared for both `integration-temp/`
and the debug duplicate; removal of either still requires the
owner decision on the 7 unique patch contents.

### 12.3 Duplicates, marketing, historical snapshots (relevant only)

Re-hashed relevant extensions only (`.js/.py/.json/.md/.html/.css/
.sh/.bat/.command/.yml/.yaml/.toml/.ini/.txt/.csv`, pruned dirs,
`.liv_*` and media excluded): **122 groups / 246 files**. 111
involve `docs-pre-consolidation-*/`; 10 are scratch-only (generated);
**exactly 1 actionable group outside those**: `scripts/aslyn-v18-reference-overlay.json`
≡ `assets/bundled/aslyn-v18/authored-place-provenance.json`
(42,890 B, identical SHA-256; only the latter is tracked, on
`main`) — keep the tracked copy, treat the `scripts/` copy as a
staging duplicate pending owner decision.

`assets/marketing/` (61 files, 41.2 MB, tracked on `main` only):
no code loads it (`git grep` hits only `.gitignore`, `README.md`,
marketing brief, release notes; test `release.yml` references it
only in CI). Not required by the playable app; retain-in-`main`
or external-archive is an owner decision — it does not fit
`test`'s test/audit territory either.

`docs-pre-consolidation-20261026-172149/` (211 files): 181
hash-duplicates of current docs, **29 snapshot-only** (all Oct-2026
`world-*` reports, no same-basename current doc), and **1 real
divergence**: `vh2/v18-simulation-comparison.md` — current
`docs/` version only fixes `vh2_*` link paths (11 diff lines).
Local-only via `LOCAL_ONLY_PATTERNS`; keep as local historical
archive, do not import into `test` without owner approval.

### 12.4 Modified tracked files and 29 assignments, branchwise

Modified in `app/`: **21** = 18 non-Codex (all `main`-only by
`ls-tree`; none in `test`) + 3 Codex files (excluded here).
Test worktree (`hordestudio-test`): only its branch-specific
`.gitignore` (+6 lines) modified — the 2 §9.1 test modifications
are gone. The 18: `.gitignore` (+1 `/worlds/*.liv_definition`,
deliberate, separate), `AGENTS.md`, `app.js`,
`docs/development/{ARCHITECTURE,DEVELOPMENT_GUIDE}.md`,
`horde_mcp_bridge.py`, and 12 `worlds/` files (calibration ×2,
director-ui, editor ×3, npc-simulation, persistence,
composition/editor, effect-registry, linked-world-actions,
npc-goal-actions).

Assignments re-verified at pass end: **29 entries (1 `main`,
28 `test`)**, all on disk, none in its target branch, no
cross-assignment. The untracked `??` entries in `app/` are
overwhelmingly files tracked in the other branch (shared tree),
not new files.

### 12.5 Proposed commit split (no commit made)

- **main, separate**: `.gitignore` +1 line only (deliberate,
  never auto-commit).
- **main**: 12 `worlds/` files + `app.js` + `horde_mcp_bridge.py`
  (engine work); then `AGENTS.md` +
  `docs/development/{ARCHITECTURE,DEVELOPMENT_GUIDE}.md`.
- **main**: `docs/development/sync-branches.py` reference copy
  (exception removal) — only with the test-side classification
  change below.
- **test**: `worlds/tests/sync_branches_classification_test.py`;
  then 28 assigned new files grouped as Phase 3.3/3.4 tests and
  fixtures, then audit/implementation reports (incl. this file).
- **test, separate**: its `.gitignore` (+6 lines) only.
- **Codex only**: portable/manifest changes, after Codex assigns
  the new manifest files. Re-run `sync-branches.py status` before
  any commit — counts in §12.4 are `ls-tree`/`diff` snapshots.

## 13. Finalization results merged from the addendum (2026-12-31)

The separate `REPOSITORY_FINALIZATION_AUDIT_ADDENDUM.md` is merged
here in full and then removed. Its verification results were taken
over unchanged; the addendum itself performed no sync, commit, push,
productive world edit, or integration-worktree access.

### 13.1 Dependency manifests

- `pyproject.toml` separates the standard-library bridge runtime from
  optional media, Kokoro ONNX, legacy TTS, documentation build, and
  test dependencies. `uv.lock` pins resolved packages and hashes. The
  managed Kokoro installer consumes the exported, hash-pinned
  `requirements-tts-kokoro.txt` and still downloads model files only
  when selected. The Ming installer remains on-demand and now uses a
  fixed inference-source revision.
- `package.json` and `package-lock.json` pin Playwright for browser
  tests. Portable runtime Node executables remain under the existing
  checksum-pinned staging mechanism. No test `node_modules` tree is
  shipped.
- An isolated Python environment passed the bridge import. An
  independent environment installed the Kokoro requirements with
  hash checks and passed imports of `kokoro_onnx`, `onnxruntime`,
  `numpy`, and `soundfile`, without downloading models. An
  independent `npm ci` installed Playwright 1.64.1.

### 13.2 Portable package

- Runtime trees now stage files recorded in the `main` commit. This
  provenance rule includes any tracked bundled world definition or
  media and excludes local private worlds, timelines, media caches,
  and test assets.
- `build-portable.sh` includes the Python manifests and installation
  guide and invokes package verification after archive creation.
  Verification compares the complete staged world list and bundled
  resource trees with the source, and checks private paths. Windows
  verification readers use UTF-8.
- The completed isolated build produced
  `dist/Horde-Studio-v18.3.6-finalization-verified-portable.zip`
  (523,711,734 bytes). It contains 75 world files, 3 bundled world
  definitions, 2 world packs, 120 bundled assets, 16 world assets,
  and 3 BGM assets. No private world, `.liv_definition`, test world,
  test media, or `.tts` entry appeared. VH2 timeline boot/replay,
  bundled human inventory, HTML references, launcher routing, and
  packaged bridge HTTP boot all passed.

### 13.3 Final cleanup performed 2026-12-31 (this pass)

- External archives in `backups/final-cleanup-20261231/archives/`
  (SHA-256 of every entry re-verified against the source after
  writing): `integration-temp/` 5,315 files, 1,643,455,860 bytes;
  `hordestudio-ddkhan24-debug/` 1,243 files, 736,405,573 bytes;
  `docs-pre-consolidation-20261026-172149/` 211 files, 15,540,553
  bytes; `assets/marketing/` 61 files, 43,192,724 bytes (copy only —
  the tracked tree stays on `main` because `README.md` and release
  notes link it). The first three originals were removed only after
  verification; the fork-patch contents are additionally secured in
  the integration worktree, which was not touched. Marketing was
  retained on `main` for the same reason, and the byte-identical
  `scripts/aslyn-v18-reference-overlay.json` build input was kept.
- Generated cleanup after the `main` commit, using the sync tool's
  own classification: 1,308 generated `scratch/` files
  (347,243,787 bytes), the verified `dist/` portable ZIP
  (523,711,734 bytes, regenerable), and 7 `__pycache__/` dirs
  (3,575,683 bytes). `.venv/`, `node_modules/`, `.tts/` install
  provenance, `scratch/fixtures/`, scratch code, and all private
  `worlds/*.liv_*` / `worlds/media/` files were preserved.
- The two `SCRATCH_TERRITORY_EXCEPTIONS` `.txt` inputs were held
  aside (hash-verified copies in `backups/final-cleanup-20261231/held/`)
  only while committing, so they stay local and unassigned, and were
  restored afterwards. The branch-specific `.gitignore` files were
  not committed, as designed.
