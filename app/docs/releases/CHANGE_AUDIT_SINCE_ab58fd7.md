# Change Audit since upstream commit `ab58fd7`

This document has two parts. The first part is written for readers
without programming knowledge and uses plain language only. The
technical evidence — file names, test results from a fresh copy, and
open problems — is kept in the separate appendix at the end.

Reference points: upstream commit `ab58fd7` ("Merge Horde Studio
development branches and consolidate modular architecture") and the
published commit `69651d7` ("Remove obsolete development reports and
temporary test artifacts"). The fresh-copy verification described in
the appendix was run on 2026-12-30 in a separate clone of
`Frief84/hordestudio` at exactly `69651d7`; the local working project
was not changed for that verification.

## Summary in plain language

Since the upstream version, the largest change is that NPCs in living
worlds now live a more complete daily life: they have needs, form plans,
carry activities through interruptions, and react to doors, keys, food
and other objects. The world editor can configure much of this, and
there are better tools for inspecting what an NPC is doing.

The repository cleanup in the latest commit removed more than 600
historical reports and generated test results from the published
history while keeping them on the original machine. That cleanup did
not remove any program code, but it did remove one shared test world
and one test fixture that published tests still need, and six test
helper files that the main automated gate needs were never published
at all. As a result, a fresh copy of the project passes most checks
but not all of them. This is now stated plainly instead of claiming
full success.

No stable release has been made from this state. The portable package
has not passed its final check, browser tests and tests that need a
running local language or image model were not run, and saves from
before the upstream merge have not been tested.

## Change table

| Area | Previous behaviour | What has changed | Benefit for users | Status |
|---|---|---|---|---|
| NPC daily life | NPCs mainly followed a written timetable; needs did not reliably decide what they did next. | Needs such as hunger, thirst, tiredness and loneliness now influence plans, and plans can pause, resume, be blocked, finish or fail, with the reason recorded. | NPCs behave more like people with a day of their own instead of repeating a script. | Improved |
| NPC health | Health feedback from neglected needs was not part of the living-world goal system. | Health now reacts to needs and to actions that really happen, and repeated counting of the same action is prevented. | Long-term neglect has visible consequences, and care actually helps. | Improved |
| NPC personality | Character traits were mostly flat descriptions with little effect on behaviour. | Personality now shapes which goals an NPC prefers, for example visiting friends or sticking to familiar places. | Different NPCs make recognisably different choices. | Improved |
| NPC goals and activities | A single goal text per NPC; activities had no clear start, pause or end. | Goals can have steps, sub-goals and priorities; activities have a recorded history of what happened and why it changed. | Longer, more believable behaviour, and creators can see why an NPC changed course. | New |
| Schedules | Fixed timetables overwrote urgent tasks. | Schedules now defer to urgent needs and important tasks and are usually resumed afterwards. | Daily routines survive interruptions instead of being lost. | Improved |
| Doors, keys and travel | Door and key handling differed between player and NPCs and could get out of sync, especially when travelling or escorting a companion. | Door, lock and key state is shared consistently, survives saving and rolling back a turn, and blocked routes are recorded with a reason. | Locked doors behave predictably; NPCs take locks and keys into account when moving. | Fixed |
| Objects and inventory | Picking up, using and putting down objects was less reliably recorded and reversible. | Object actions are confirmed and recorded, need and health effects apply only once for a confirmed action, and stacked items are handled correctly. | Items have dependable effects instead of narrative-only effects. | Improved |
| Connected worlds | Actions in one world could affect another, but failures were sometimes silent and left inconsistent state. | Connected-world turns are checked more strictly; failed or partly completed actions leave a consistent state, and rollbacks restore earlier state. | Multi-world stories are safer to play and to build. | Improved |
| World editor | Basic location and character editors; no configuration for needs, health or routines. | Editors for NPC needs, health, personality, routines and plans, plus shop stock editing (items, prices, quantities, capacity, restocking) and lockable floor-plan connections. | Creators can shape daily life instead of only writing text. | New |
| Inspection tools | Little visibility into why an NPC did something. | Debugger and director views show needs, health, goals, activities and recorded reasons per NPC. | Creators can find and fix odd behaviour instead of guessing. | New |
| World storage and saving | Saving, reloading and rolling back turns were less robust around NPC state, and shared storage between browsers had conflict risks. | Storage was hardened around NPC state; conflicts and deletions in shared storage are checked, and older saves are migrated on load without a format change. | Worlds load and rewind more reliably, including when opened in two browsers. | Improved |
| Virtual humans | Photo creation with an optional reference image failed outright when the reference could not be used. | The job now falls back gracefully instead of failing. | Fewer lost photo jobs. | Fixed |
| Speech | Local speech generation could be cut off or overlap while speaking. | Speech handling was hardened, including behaviour while speech is playing. | Voices are less likely to be interrupted or overlap. | Improved |
| Music | Background music was set per region only. | Music, volume and repeat can now be set per room or place, with live preview of volume changes. | Rooms can have their own atmosphere. | New |
| Multiplayer | The relay connecting players depended on files in this repository. | The small relay and a setup guide are now shipped with the portable package. | Easier setup for players who run the portable version. | Improved |
| Documentation | The user manual was incomplete. | A complete illustrated manual covering chat, characters, worlds, the editor, virtual humans, images, speech, multiplayer and more has been added. | New users can learn the program without asking for help. | New |
| Developer structure | Code areas overlapped; architecture was not clearly documented. | Code is organised into clearer areas (chat, worlds, virtual humans, shared infrastructure, interface) with developer documentation and a module map. | Future fixes are safer; no visible change for players. | Improved |
| Gameplay defects 001–009 | Arrival, door access, understanding written actions, observations and physical actions had defects. | Each defect was fixed with a regression test guarding against return. | Fewer broken turns and travel problems. | Fixed |
| Places as facilities | Kitchens, beds, toilets and clinics are just places with items. | No implementation yet; a design audit exists. | — | Not yet available |
| NPC shopping | NPCs cannot buy from shops. | No implementation yet; shops can be stocked by creators only. | — | Not yet available |
| Portable package | The portable package check failed. | Root cause investigated: the check only passes its layout test when the package root launchers are copied during staging, and further check problems remain (see appendix). | — | Needs checking |
| Automated test gate | The gate was reported as fully passing from the original machine. | A fresh copy passes 136 of 153 gate checks, 7 of 7 Phase 3 example worlds and 12 of 12 Phase 3.2 tests; six helper files and two test fixtures are missing from the published copy. | The true state is now documented; a fresh copy cannot yet reproduce the full result. | Needs checking |

## What is not claimed

- Facilities for places (kitchens, beds, toilets, clinics) are not
  implemented. They are planned, based on a completed design audit.
- NPCs do not buy from shops autonomously.
- The portable package has not passed its final verification.
- Browser tests and tests needing a running local language or image
  model were not run for this audit.
- Saves from before the upstream merge have not been tested.
- No version number, tag or published release exists for this state.

---

# Appendix — Technical evidence

The appendix preserves the technical record. It is not needed to
understand the changes above, but it is the evidence behind them.

## A.1 Method and reference state

- Fresh clone: `git clone https://github.com/Frief84/hordestudio.git`,
  checked out at `69651d7033dd0728baa6a2ec6336a7645f6fdd63` (detached
  HEAD). `git status` in the fresh clone: clean, 0 untracked entries.
  The local working project (`app/`) was not modified by this
  verification; it still shows 147 collapsed untracked entries
  (see A.5).
- `ab58fd7` is **not** an ancestor of `69651d7`. The merge base is
  `d957222`. The fork history replaced the upstream application tree
  (notably `0384342` / `adaa168` on the upstream side and `dc0900b`
  on the fork side), so `git diff ab58fd7..HEAD` is a tree difference,
  not an ancestry delta. File counts below are therefore reported for
  transparency, not as "features added since upstream".
- Recomputed totals vs `ab58fd7`: commits in `ab58fd7..HEAD` = 63
  (not 60 as previously stated); 556 files changed (355 added, 147
  modified, 54 deleted); +100,498 / −5,733 lines (not 1006 files /
  +590,230 / −3,017). The previous audit described HEAD `c76006e`
  with 70 unstaged files and 711 untracked entries; both are
  superseded by `69651d7` (cleanup) and `9f72a37`.
- `worlds/npc-needs.js`, `worlds/npc-needs-environment.js`,
  `worlds/npc-health.js`, `worlds/app/editor/locations-ui.js` and
  `worlds/economy.js` are byte-identical to `ab58fd7` (verified with
  `git diff --quiet`). The needs/health model therefore predates this
  delta in the upstream tree; what changed in this delta is the
  integration around it (`worlds/app/npc-simulation.js` +114/−70,
  `worlds/npc-goal-actions.js` +996/−81, `worlds/npc-personality.js`
  +6/−3 vs `ab58fd7`). The previous audit noted the identity in its
  migration section but presented C-01/C-02 as new; that is corrected
  in the main table above ("Improved", not "New").
- Storage: no storage schema version bump found; new fields are added
  lazily with legacy fallbacks. Unverified against a pre-merge save
  file (carried over, still true).

## A.2 Fresh-clone test results

| Check | Result in fresh clone |
|---|---|
| Engine gate `node scripts/check-engine.js` | **136/153 suites passed, exit 1** (not 153/153). 17 failures, all missing-file errors (see A.3). |
| Phase-3 worlds `node worlds/tests/runPhase3Validations.js` | **7/7 valid, exit 0** |
| Phase-3.2 `node --test --test-isolation=none worlds/tests/phase32/phase32.test.js` | **12/12 pass, exit 0** |
| Bridge storage `python worlds/tests/phase31_bridge_storage_test.py` | **PASS** (versions, timeline CAS, deletion tombstone) |
| Non-browser `worlds/tests/*.test.js` + `phase32` (16 files) | **101/105 pass, exit 1** — 3 files fail on the missing chair fixture, 1 file (`world_validator.test.js`) fails on missing local `playwright` (no `package.json` in the repo; `playwright` exists only in the local `node_modules/`). |

The previously claimed "66/66 unit batch" and "153/153 engine gate"
were results from the original machine, where the missing files are
still present on disk. They are not reproducible from a fresh clone
and must not be quoted as fresh-clone results.

## A.3 Missing dependencies (cause of the 17 gate failures)

All 17 engine-gate failures are `MODULE_NOT_FOUND` / `ENOENT` for
files that are present locally but absent from the published commit:

1. **Six audit scripts never published / untracked.** `scripts/check-engine.js`
   runs `scratch/<suite>.js` for each of: `world_linked_safety_audit`
   (tracked in older fork commits, untracked since the tree
   replacement; present locally), and `npc_activity_benchmark_audit`,
   `npc_activity_needs_audit`, `npc_activity_hierarchy_audit`,
   `npc_activity_world_import_audit`, `npc_activity_fulltick_audit`
   (added to the gate in `3a872f9`; **never tracked in any reachable
   ref** — local-only). They cause 6 direct failures.
2. **One shared test world removed in `69651d7`.**
   `scratch/fixtures/worlds2-rpg-live.horde_world` was deleted by the
   cleanup commit (`git rm --cached`). 26 tracked scripts reference it;
   11 gate suites fail with `ENOENT` on it.
3. **One test fixture removed in `69651d7` and now hidden.**
   `scratch/world-chair-c-engine-2026-11-01-r5.json` was also deleted
   by the cleanup commit. The new `.gitignore` rule `/scratch/*.json`
   hides it locally, so it does not appear among the 147 untracked
   entries, yet it is still `require()`d by the tracked
   `worlds/tests/gameplay-bugfix-001-007.test.js`,
   `worlds/tests/observation-bugfix-008.test.js` and
   `worlds/tests/physical-intent-bugfix-009.test.js` — the 3 failures
   in the non-browser test run.

Systematic scan of tracked `.js`/`.py`/`.sh`/`.json` files for
`scratch/` references found no other missing repository files (the
remaining hits are extension-less `require()`s of tracked
`scratch/app_source.js` / `scratch/browser_runtime.js`, URLs, or
generated-result files read only by one-off audit runners).

**Required corrections (no test weakening):** publish the six gate
scripts (or remove them from `check-engine.js` and replace them with
tracked equivalents), re-publish
`scratch/fixtures/worlds2-rpg-live.horde_world` and
`scratch/world-chair-c-engine-2026-11-01-r5.json` (or move the
fixtures under a tracked path outside the `/scratch/*.json` /
`/scratch/*.horde_world` ignore rules), and add a `package.json` /
install note for `playwright` if browser tests are to be reproducible.
Until then the engine gate cannot pass from a fresh clone.

## A.4 Packaging-verify launcher-layout assertion — investigation

`scripts/verify-portable-package.py` first asserts that the unpacked
`Horde Studio/` root contains exactly
`{app, START HERE.txt, Start Horde Studio.command, Start Horde Studio.bat, start-horde-studio.sh}`.

- Reproduction in the fresh clone: a ZIP containing only `app/`
  under `Horde Studio/` fails at that assertion (line 43), exactly as
  previously reported.
- The root launchers live in `scripts/portable/` and are copied to
  the package root only by `scripts/build-portable.sh`. A staging
  that skips that copy therefore triggers the layout assertion. The
  assertion itself is correct; the previous failure was a staging
  omission, not a product bug in the launchers.
- With faithful `build-portable.sh` staging (file list + `portable-package.py stage`
  + root launchers from `scripts/portable/`), the layout assertion
  **passes**. The verify then fails on Windows for a different reason:
  `UnicodeDecodeError` (cp1252 default) reading `horde-handbook.js`
  with `read_text()` without `encoding='utf-8'` — the same pattern is
  used for HTML files and the Windows launcher later in the script.
  With `PYTHONUTF8=1` the verify proceeds and then fails in
  `scripts/verify-portable-vh2.py` with
  `Portable VH2 dependencies missing: ...scratch\app_source.js,
  ...scratch\browser_runtime.js, ...scratch\world-chair-c-engine-2026-11-01-r5.json`.
  Cause: `portable-package.py` stages only the trees in `TREES`
  (no `scratch/`), but `worlds/tests/*.js` is shipped inside
  `worlds/` and `verify-portable-vh2.py` scans every shipped `.js`
  for `require('...')` and requires the targets to exist in the
  package. Test files therefore break the dependency closure of a
  portable build.

**Required corrections:** run the portable build via
`build-portable.sh` (or replicate all of it, including
`stage-node-runtimes.py`, which was not run here); add
`encoding='utf-8'` to the `read_text()` calls in
`scripts/verify-portable-package.py` (and `verify-portable-vh2.py`);
and exclude `worlds/tests/` from the shipped trees or exclude test
files from the dependency-closure scan. Portable verification is
**not** currently passing from a fresh clone.

## A.5 The 147 untracked entries (local working project)

Measured in `app/` at HEAD `69651d7` (collapsed `git status --short`):
**147 entries** = 84 `scratch/` files + 38 `scratch/` directories +
18 root `*.md` reports + 6 `worlds/*.md` files + 1
`documentation-reports/` directory. Expanded (`-uall`): **291 files,
44.7 MB** — 215 JSON, 50 Markdown, 22 JS, 3 `.horde_world`,
1 `.cpuprofile`. None of the 147 collapsed entries is ignored by
`.gitignore`; 636 further ignored entries exist (mostly generated
`scratch/*.json` and local `node_modules/`).

Classification:

- **Historical reports intentionally untracked by `69651d7`** (kept
  on local disk, removed from Git with `git rm --cached`): the 18
  root `*.md` (bugfix/verification, Living Worlds audits, Phase 3/3.2
  preparation/verification, NPC system audits), the 26
  `documentation-reports/*.md`, and the 6 `worlds/*.md` files
  (needs/health verification, Phase 4.1 baseline/report, activity
  benchmark/Phase 3 verification). No action needed unless they are
  to be republished.
- **Generated test/audit results:** the bulk of `scratch/` — JSON
  result files, `live_*` run directories under
  `scratch/living_worlds_*_20261113/`, `scratch/living_worlds_gameplay_audit_20261112/`,
  `scratch/living_worlds_snapshot_20261113/`,
  `scratch/world-model-*`, `scratch/living-worlds-audit-20261112/`,
  plus 3 test `.horde_world` files. Local evidence only; not required
  by the gates (except as noted below).
- **One-off local analysis scripts (16):** `scratch/editor_ui_4_5b_*.js`
  and `scratch/door_npc_live_matrix_*.js` — not referenced by any
  tracked file outside `scratch/`; safe to leave untracked or delete.
- **Load-bearing, must be published (7):** the six gate scripts from
  A.3 (`scratch/npc_activity_*_audit.js` ×5,
  `scratch/world_linked_safety_audit.js`) and
  `scratch/fixtures/worlds2-rpg-live.horde_world`.
- **Ignored but still required (1):** `scratch/world-chair-c-engine-2026-11-01-r5.json`
  (see A.3) — invisible in `git status` because of `/scratch/*.json`.

**Conclusion:** no productive (non-test, non-documentation) source
file is unpublished. The only necessary unpublished files are the
seven test helpers/fixtures above plus the one ignored chair
fixture. Everything else in the 147 is documentation or generated
artefacts that `69651d7` deliberately kept local-only.

## A.6 Technical change record (corrected)

Status key: IMPLEMENTED / FIXED / PARTIAL / UNVERIFIED / TEST ONLY /
DOCUMENTATION ONLY / PLANNED.

| ID | Area | Change | Evidence | Status |
|---|---|---|---|---|
| C-01 | NPC needs | Cause-level needs with tick and confirmed effects; `npc-needs.js` byte-identical to `ab58fd7` — integration, not new model | `npc-needs.test.js`; Phase 3.2 12/12 | IMPLEMENTED |
| C-02 | NPC health | Health feedback from needs; confirmed-effect proof/replay guard | `npc-health.test.js`; byte-identical to `ab58fd7` | IMPLEMENTED |
| C-03 | NPC personality | Personality motivations feeding goals; only +6/−3 vs `ab58fd7` | `npc-personality.test.js` | IMPLEMENTED |
| C-04 | NPC goals | Goal hierarchy, subgoals, routing, door/key checks, resource goals | `npc-goal-actions.js` +996/−81 vs `ab58fd7`; `npc-goal-hierarchy.test.js`; Phase 3.2 12/12 | IMPLEMENTED |
| C-05 | NPC activities | Activity lifecycle with transitions, progress, recurrence | `phase3-lifecycle.test.js`; Phase-3 worlds 7/7 | IMPLEMENTED |
| C-06 | NPC schedules | Schedule deferral to urgent goals, resume afterwards | Phase 3.2 household/longterm tests 12/12 | IMPLEMENTED |
| C-07 | NPC navigation | Door/key access, route prerequisites, blockage recording | `door-companion-regression.test.js`; gate suite `worlds2_route_escort_regression` currently fails only on missing fixture (A.3) | PARTIAL |
| C-08 | Object interaction | Interactable transitions, need/health effects on consume/use, proof-guarded | Phase 3.2 split-food test | IMPLEMENTED |
| C-09 | World editor | Needs/health/personality configuration, goal editor, shop stock editor | `phase31_goal_editor_browser.test.js` (browser, not run); `world_validator.test.js` fails locally only on `playwright` | PARTIAL |
| C-10 | Director/debugger | NPC debugger, debug activity events | `npc-debug.test.js` | IMPLEMENTED |
| C-11 | Storage/timeline | Living-world persistence, reload/rewind, bridge storage | `phase31_bridge_storage_test.py` PASS in fresh clone | IMPLEMENTED |
| C-12 | Virtual humans | ComfyUI optional-reference guard (`c76006e`) | `vh_photo_pipeline_audit` in gate: PASS (all 56 `vh*` suites pass) | FIXED |
| C-13 | VH2 | Guided-setup / master-UX evidence | No VH2 engine file changed in this delta; gate VH2 suites PASS; screenshot evidence local only | UNVERIFIED |
| C-14 | Chat/runtime | Transaction, memory and UI hardening | Engine-gate chat suites PASS | PARTIAL |
| C-15 | Providers | Ollama / ComfyUI reliability work | Live provider audits not run offline; gate model-client suites PASS | PARTIAL |
| C-16 | Infrastructure | Bridge/MCP, architecture docs, module map | `scripts/check-architecture.js` tracked; not part of release gate | PARTIAL |
| C-17 | Packaging | Portable package scripts | Verify fails from fresh clone (see A.4) — layout, Windows encoding, VH2 closure | UNVERIFIED |
| C-18 | Tests | Phase 3/3.2 worlds, fixtures, benchmarks | Phase 3 7/7, Phase 3.2 12/12 in fresh clone; engine gate 136/153 and 3 bugfix tests fail on unpublished fixtures (A.3) | TEST ONLY |
| C-19 | Bugfixes 001–009 | Gameplay bugfixes with regression tests | Tests exist; 3 of them fail in fresh clone only on missing chair fixture (A.3) | FIXED |
| C-20 | Documentation | Architecture, project map, development status, Phase 3/3.2 reports, illustrated user manual | `docs/development/*`, `docs/user/*` (added in `11f1004`), `PROJECT_MAP.md` | DOCUMENTATION ONLY |
| C-21 | Location facilities | Facility-based need satisfaction (Phase 3.3) | Audit only: `NPC_LOCATION_FACILITIES_AUDIT.md` (tracked); no `facility` implementation in `worlds/` | PLANNED |
| C-22 | World content | Bundled worlds touched (shop/settlement data) | Engine-gate `authored_world_audit` PASS | PARTIAL |

## A.7 Open tasks (corrected)

1. Publish the six gate scripts and the two fixtures from A.3 (or
   remove the gate entries / relocate fixtures outside the ignore
   rules) so the engine gate can pass from a fresh clone.
2. Fix `scripts/verify-portable-package.py` / `verify-portable-vh2.py`
   as described in A.4 and re-run the full `build-portable.sh` flow.
3. Document or vendor the `playwright` dependency for browser tests
   (currently local-only `node_modules/`, no `package.json`).
4. Run browser + live-provider suites before any release claim.
5. Test saves from before the `ab58fd7` merge.
6. Phase 3.3 location facilities; autonomous NPC shopping.
