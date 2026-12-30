# Change Audit since `ab58fd73cdc38bf39a3ac55a3f9c96606d3e0645`

Reference commit: `ab58fd7` — "Merge Horde Studio development branches and consolidate modular architecture".
Audit date: 2026-12-30. Method: `git diff $base` (committed local work plus
unstaged changes; staged set was empty at audit time), `git ls-files --others
--exclude-standard`, `git log $base..HEAD`, and source inspection. No merges,
rebases, resets or pushes were performed for this audit. `HEAD` equals
`origin/main` (`c76006e`) at audit start; the working tree is ahead of HEAD.

## Totals

| Measure | Value |
|---|---|
| Local commits `ab58fd7..HEAD` | 60 |
| Tracked files changed vs. base (`git diff --name-status`) | 1006 |
| Added (tracked) | 836 |
| Modified (tracked) | 146 |
| Deleted (tracked) | 24 |
| Renames (with `-M` detection) | 0 |
| Insertions / deletions vs. base | +590,230 / −3,017 (dominated by archived audit JSON/logs under `scratch/`) |
| Untracked files | 711 (556 under `scratch/`; 155 elsewhere) |
| Staged changes at audit time | none |
| Unstaged modified tracked files | 70 |
| Syntax check: changed `.js` files | 331 checked, 0 failures (`node --check`) |
| Syntax check: Python entry points | `horde_mcp_bridge.py`, `living_world_storage.py` compile |

Non-scratch tracked changes by top level: `worlds/` 44, `scripts/` 16,
`docs/` 9, `documentation-reports/` 3, plus `app.js`, `index.html`,
`horde_mcp_bridge.py`, `living_world_storage.py`, `infrastructure/`,
`virtual_humans/`, `AGENTS.md`, `.github/`. The remaining ~923 tracked
changes are under `scratch/` (audit scripts, logs, JSON results, fixtures).

## Deleted files (24, none renamed)

`docs/audits/{bundled-world-content-2026-10-23, frief84-fork-review-2026-10-17,
worlds-playability-2026-10-11, worlds-scene-ledger-2026-10-10,
worlds-scene-ledger-implementation-2026-10-10}.md`;
`scratch/{build_bundled_world_content.js, bundled_world_content_audit.js,
bundled_world_content_browser_audit.js, bundled_world_fixtures.js,
comfy_prompt_interceptor_phase2_audit.py, vh2_photo_reliability_audit.py,
vh2_photo_settings_browser_audit.js, vh2_provider_settings_race_audit.js,
world_conversation_recovery_browser_audit.js,
world_integrated_safety_browser_audit.js, world_linked_safety_audit.js,
world_live_reliability_audit.js, world_provisional_story_browser_audit.js,
world_rejection_notice_audit.js, world_reroll_sequence_browser_audit.js,
world_scene_ledger_audit.js, world_scene_ledger_browser_audit.js,
world_tool_shy_scene_transport_audit.js}`;
`scratch/fixtures/bundled-worlds-before-content-v1.json`.
These are superseded audit artefacts, not productive modules; no productive
file was deleted (UNVERIFIED per-file supersession beyond file kind — see
"Known limitations").

## Change table

| ID | Bereich | Änderung | Vorher | Nachher | Dateien | Testnachweis | Status |
|---|---|---|---|---|---|---|---|
| C-01 | Living Worlds | NPC basic needs (6 categories, cause-level, tick, confirmed effects) | No need model | `npc-needs.js` + `npc-needs-environment.js` + `npc-health.js` feedback; `npcActivityRules` drive situational goals | `worlds/npc-needs*.js`, `worlds/npc-health.js`, `worlds/app/npc-simulation.js` | `npc-needs.test.js` (66-test batch pass); Phase 3.2 12/12 | IMPLEMENTED |
| C-02 | NPC Health | Health model, conditions, need-to-health feedback | No health model | `npc-health.js` with `applyConfirmed` proof/replay guard | `worlds/npc-health.js`, `worlds/app/npc-simulation.js` | `npc-health.test.js` (66-test batch pass) | IMPLEMENTED |
| C-03 | NPC Personality | Personality profiles, motivations, developed goals | Flat goal strings | `npc-personality.js` categories, need/health motivations feeding goals | `worlds/npc-personality.js`, `worlds/npc-goal-actions.js` | `npc-personality.test.js` (66-test batch pass) | IMPLEMENTED |
| C-04 | NPC Goals | Goal hierarchy, subgoals, routing, access/door checks, resource goals | Single goal text | `npc-goal-actions.js` (~1,100 lines grown): route search, known-place knowledge, `requiredItem`/door handling, `definition.resource.need` consume/take/use/search | `worlds/npc-goal-actions.js`, `worlds/app/editor/definition.js` | `npc-goal-hierarchy.test.js`, `phase3-lifecycle.test.js`, Phase 3.2 12/12 | IMPLEMENTED |
| C-05 | NPC Activities | Activity Lifecycle (pending→active→completed/…) | Goals only | `syncNpcActivities` activityRegister with durations, progress, transitions, recurrence | `worlds/npc-goal-actions.js`, `worlds/app/npc-simulation.js` | `phase3-lifecycle.test.js`; Phase-3 worlds 7/7 | IMPLEMENTED |
| C-06 | NPC Schedules | Flexible schedules, goal deferral | Fixed timetable text | Schedule sync defers to confirmed goal effects, resumes after | `worlds/app/npc-simulation.js`, `worlds/composition/runtime.js` | Phase 3.2 household/longterm tests (12/12) | IMPLEMENTED |
| C-07 | NPC Navigation | Door/key access, route prerequisites | Basic exits | Keyed doors, escort, route obstacle handling (`missing_access_item`, `closed_connection`) | `worlds/npc-goal-actions.js`, `worlds/app/travel.js`, `worlds/linked-world-actions.js` | `door-companion-regression.test.js` (in 66-test batch run set / repo) | PARTIAL |
| C-08 | Object Interaction | Interactable transitions, need/health effects on consume/use | Narrative-only effects | Confirmed `item_consume`/`interactable_transition` apply `needEffects`/`healthEffects` via proof | `worlds/app/npc-simulation.js`, `worlds/effect-registry.js` | Phase 3.2 household split-food test | IMPLEMENTED |
| C-09 | World Editor | Goal/need/health/personality configuration UI | Basic location/entity editors | Needs editor (`entities-ui.js`), goal editor, location shop editor; `definition.js` +147 lines | `worlds/app/editor/{definition,entities-ui,rules-ui,controller}.js`, `worlds/app/editor/locations-ui.js` (unchanged vs base) | `phase31_goal_editor_browser.test.js`, `world_validator.test.js` | IMPLEMENTED |
| C-10 | Director / Debugger | NPC debugger, debug activity events | Minimal director UI | `director-ui.js`, `npc-debug` tests, world debug activity events | `worlds/app/director-ui.js` | `npc-debug.test.js` (66-test batch pass) | IMPLEMENTED |
| C-11 | Storage / Timeline | Living-world persistence, reload/rewind | Earlier storage | `living_world_storage.py`, `worlds/app/persistence.js`, `history.js`, `session-state.js` changes; Phase-3.1 bridge storage test | `living_world_storage.py`, `worlds/app/{persistence,history,session-state}.js` | `phase31_bridge_storage_test.py`, `scratch/living_world_storage_test.py` | PARTIAL |
| C-12 | Virtual Humans | ComfyUI optional-reference guard, photo pipeline audit fixes | Hard-fail risk on missing reference | `companion-photo-service.js` guard (HEAD commit `c76006e`) | `virtual_humans/frontend/companion-photo-service.js` | `vh_photo_pipeline_audit` in engine gate | FIXED |
| C-13 | VH2 | Guided-setup / master-UX evidence, engine audits unchanged in gate | — | Untracked `docs/vh2/*` screenshots + results; no VH2 engine file in tracked diff | `docs/vh2/guided-setup-20260910/`, `docs/vh2/master-ux-20260910/` | Engine gate VH2 suites | UNVERIFIED |
| C-14 | Chat / Runtime | Transaction, memory and UI hardening (many `scratch/*` audits) | — | `app.js`, `index.html` modified; chat audits added under `scratch/` | `app.js`, `index.html`, `scratch/*chat*` | Engine gate chat suites | PARTIAL |
| C-15 | Provider | Ollama / ComfyUI reliability work | — | Bridge + model-client changes; live Ollama audit JSON updated | `horde_mcp_bridge.py`, `worlds/model-client.js` (via `index.html`/composition) | Live Ollama audits are provider-dependent (UNVERIFIED in offline gate) | PARTIAL |
| C-16 | Infrastructure | Bridge / MCP, architecture docs, module map | — | `horde_mcp_bridge.py`, `scripts/check-architecture.js` (untracked), `docs/architecture/app-modularization/*` (untracked) | `horde_mcp_bridge.py`, `scripts/check-architecture.js`, `docs/architecture/` | `scripts/check-engine.js` syntax gate | PARTIAL |
| C-17 | Packaging | Portable package scripts updated | — | `scripts/portable-package.py`, `scripts/verify-portable-package.py` modified | `scripts/portable-package.py`, `scripts/verify-portable-package.py` | Package verification not run in this audit | UNVERIFIED |
| C-18 | Tests | Phase 3 / 3.2 worlds, fixtures, benchmarks | Few tests | 86 untracked `worlds/` test files (worlds, fixtures, benchmarks, `phase32.test.js`, adapters); `npc-activity-*` JSON baselines | `worlds/tests/**` | Phase-3 7/7; Phase-3.2 12/12; 66-test batch pass (see § Verification) | TEST ONLY |
| C-19 | Bugfixes | Gameplay bugfixes 001–009 | Various defects | Dedicated regression tests + fixes in turn/linked-action layer | `worlds/tests/{bugfix-*,observation-bugfix-008,physical-intent-bugfix-009}.test.js`, `worlds/{resolved-intent,scene-draft,linked-world-actions}.js` | `gameplay-bugfix-001-007.test.js`, `observation-bugfix-008.test.js`, `physical-intent-bugfix-009.test.js` (66-test batch pass) | FIXED |
| C-20 | Documentation | Architecture, project map, development status, Phase 3/3.2 reports | Sparse | `docs/development/*`, `PROJECT_MAP.md`, `DEVELOPMENT_STATUS.md`, `NPC_*_AUDIT.md`, `NPC_ACTIVITY_PHASE*` (untracked) | `docs/**`, `*.md` at root, `worlds/NPC_*_VERIFICATION.md` | n/a | DOCUMENTATION ONLY |
| C-21 | Location Facilities | Facility-based need satisfaction (Phase 3.3) | None | Not implemented — audit only (`NPC_LOCATION_FACILITIES_AUDIT.md`) | `NPC_LOCATION_FACILITIES_AUDIT.md` | n/a | PLANNED |
| C-22 | World content | Bundled worlds `vaelora.js`, `bellwether-2005.js` modified | — | Shop/settlement data touched | `worlds/bundled/{vaelora,bellwether-2005}.js` | Engine gate `authored_world_audit` | PARTIAL |

## Architecture changes

- NPC cognition is now layered: `npc-needs.js` (state/tick/confirmed effects)
  → `npc-personality.js` (motivations) → `npc-goal-actions.js` (selection,
  routing, activity lifecycle) → linked-action executor in
  `worlds/app/npc-simulation.js` (only confirmed steps apply effects).
- `npc-needs-environment.js` and `npc-health.js` register influence providers
  into `HordeNpcNeeds`; provider exceptions cannot stop the tick.
- Composition adapters (`worlds/composition/{editor,runtime,turn}.js`) remain
  the wiring layer; no new productive module was added in the diff except
  untracked test/benchmark helpers and `scripts/check-architecture.js`.

## Data migrations / compatibility

- No storage schema version bump was found in the diff; new fields
  (`needState`, `goalStates`, `activityRegister`, `goalPool`, `healthState`)
  are added lazily per entity state with legacy fallbacks in `ensure()` /
  `selectNpcGoal()` (200-char goal prefix restore, text-keyed snapshot
  migration). Old saves therefore load, but uncommitted legacy behaviour is
  preserved rather than rewritten (UNVERIFIED against a pre-base save file).
- `npc-needs.js`, `npc-needs-environment.js`, `locations-ui.js` and
  `economy.js` are byte-identical to the base commit: needs/environment
  behaviour predates this delta and is not a new feature of it.

## Verification evidence (this audit, 2026-12-30)

| Check | Result |
|---|---|
| Engine gate `node scripts/check-engine.js` | **153/153 suites passed** (log: `scratch/engine-gate-2026-12-30.log`, exit 0) — matches previous reference |
| Phase-3 worlds `node worlds/tests/runPhase3Validations.js` | 7/7 valid |
| Phase-3.2 `node --test worlds/tests/phase32/phase32.test.js` | 12/12 pass |
| Node unit batch (needs, health, personality, debug, bugfixes 001–009, lifecycle, validator) | 66/66 pass |
| Syntax `node --check` changed `.js` | 331 checked, 0 failures |
| Python `py_compile` | `horde_mcp_bridge.py`, `living_world_storage.py` OK |

## Known limitations

- The 836 "added" tracked files are mostly archived audit artefacts under
  `scratch/` (923 of 1006 tracked changes are `scratch/`); productive
  change is concentrated in `worlds/` (44 files) and `scripts/` (16).
- Browser tests (`*-browser.test.js`) and live Ollama/ComfyUI audits were
  not executed in this audit; their status is therefore UNVERIFIED/PARTIAL,
  not claimed as passing.
- Deletion supersession is inferred from file kind only.
- Location facilities (Phase 3.3) are audited but not implemented.

## Open development tasks

1. Phase 3.3 location facilities (see `NPC_LOCATION_FACILITIES_AUDIT.md` §7).
2. Verify portable-package script changes (`scripts/verify-portable-package.py`).
3. Run browser + provider-live suites before any release claim.
4. Decide staging boundary: exclude `scratch/` artefacts, personal worlds,
   logs, `.cpuprofile` and binary downloads from the release commit.
