# World Editor Phase 3.1 implementation

Date: 2026-12-29. This report describes the working tree, including earlier uncommitted Phase 3 changes. No commit or reset was made.

## Bridge and browser storage

The existing `LivingWorldStore` now keeps a versioned `.liv_definition` record for each World, including Worlds without a timeline. Existing `.liv_world` files remain the complete timeline store. Both formats share the content-addressed media directory. The Bridge exposes a catalog and compare-and-swap writes for definitions and timelines. A deletion writes a durable tombstone; a stale browser cannot recreate the same ID with an old revision. Unused content-addressed media is removed only after every valid remaining timeline and definition manifest has been checked. A damaged manifest stops collection.

At startup, on window focus, and every 30 seconds, the browser reconciles its IndexedDB cache with the Bridge. A new profile's bundled first-run seeds are replaced by the Bridge copies. Pre-existing local Worlds and offline edits are preserved as separate conflict copies when they differ from the Bridge. A World deleted on the Bridge is removed from the visible library; a different local version is held in `worldBridgeConflicts` and can be restored under a new ID from the library recovery card. Pending offline World and timeline deletions are queued in IndexedDB and sent on reconnect. Failed Bridge writes and conflicts are shown as errors. IndexedDB remains the offline cache and the browser-side gameplay commit boundary.

The IndexedDB records `worldBridgeLedger`, `worldBridgePendingDeletes`, `worldBridgePendingTimelineDeletes`, and `worldBridgeConflicts` hold sync metadata and recovery data. The Bridge revision is checked before each definition and timeline update. A legacy installation with only `.liv_world` files is read into the catalog; timeline-owned entities, locations, and media from its other timelines are merged into the exposed definition. The catalog does not silently replace a different pre-existing browser copy.

## NPC goals

The existing NPC inspector now presents the starting goal, long-term goals, short-term goals, and goal pool in one section. Long-term and pool entries are editable cards. Cards keep their object metadata on rename; a legacy string receives an ID when edited. Short-term strings retain stable IDs through `shortTermGoalIds`. Long-term cards expose nested subgoals and earlier-sibling dependencies. Primary settings use the existing `goal*` entity fields. The old overlapping line and JSON controls are hidden from regular editing. The full World validator is called before an editor save.

The following table identifies the active consumer and the tested effect. Unless noted otherwise, authored fields are stored in the World definition and selected goal state is stored in each timeline.

| Setting | Engine consumer and decision effect | Evidence |
| --- | --- | --- |
| Primary, long-term, short-term, pool, priority, urgency | `selectNpcGoal` ranks all bounded candidates, including short-term and long-term entries; `priority` is the base score and urgency adds `0.6 × value`. Explicit IDs are used for goal and Activity identity. | Goal hierarchy tests; goal editor browser selection and reload test. |
| Significance | `selectNpcGoal` adds `0.3 × significance`. The starting goal now supplies `goalSignificance`; long-term and pool use `significance`. | Goal editor browser test checks `28.5` score contribution for `95`. |
| Difficulty | `selectNpcGoal` subtracts known risk, fear, or injury weighted by difficulty. With Personality disabled, risk weight is `1`; Personality can supply an individual weight. | Goal hierarchy test without Personality; existing Personality risk tests. |
| Deadline turn | `selectNpcGoal` fails an expired definition and boosts approaching deadlines; `npc-simulation` fails an active overdue goal. The starting goal now supplies `goalDeadlineTurn`. Timeline-only deadline values remain intact until the editor explicitly changes an authored deadline. | Goal hierarchy deadline test; `living_world_audit` deadline regression; Phase 3 lifecycle test. |
| Required skills | `missingGoalSkills` penalizes selection and `decideNpcGoalStep` blocks an unavailable action. The starting goal now supplies `goalRequiredSkills`. | Goal hierarchy skill test. |
| Completion rules | `goalCompletionProof` evaluates confirmed state and events after the linked reducer commits. The editor supports simple rules and nested `all`/`any` rules. | Goal hierarchy proof tests; editor browser round-trip. |
| Action steps | `npc-simulation` and `decideNpcGoalStep` execute authored registered effects through the existing Activity system. A changed active plan restarts at step zero while retaining its goal ID. | Goal hierarchy plan-edit test; editor browser action-step reload. |
| Target ID | `planNpcGoalRoute` uses the authored target for known-place routing. | Existing route knowledge tests; audited code path. |
| Subgoals and dependencies | `materializeAuthoredSubgoals` creates children in the existing runtime pool; dependencies block selection and confirmed children complete their parent. | Hierarchy, snapshot, and editor browser tests. |
| Recurrence | `selectNpcGoal` reopens a completed pool goal after the configured turn interval. | Existing recurring pool test; editor browser metadata round-trip. |
| Autonomy | `paused` suppresses autonomous selection; `low` favors authored plans and schedules, `medium` allows situational goals, and `high` boosts new situational/personality goals and replans with no extra switch margin. | New autonomy test; existing Activity lifecycle and needs tests. |
| Schedules, Personality, motivation, needs, health, relationships, and Activity Rules | Existing Phase 3 simulation feeds Personality, observations, need/health ticks, priority rules, and situational goals into the same selector and Activity register. Need and health ticks run before the paused-action check. | Existing Personality, needs, hierarchy, benchmark, and full-tick audits. |

Editor changes to World definitions are available to subsequent decisions in an active timeline. The selector refreshes authored deadline, difficulty, and completion fields and resets an edited action plan's next step. Goal and Activity IDs remain tied to stable goal IDs. Timeline snapshots still contain their historical runtime state. A rewind restores that state; the current authored World definition governs subsequent decisions. Editor definitions are shared by all timelines and are not themselves versioned by a timeline rewind.

## Verification

- `python -B scratch/living_world_storage_test.py`: 6 passed, including shared media retention and orphan collection.
- `python -B worlds/tests/phase31_bridge_storage_test.py`: passed for definition and timeline revisions, tombstones, legacy multi-timeline migration, and definition media. The test uses an isolated directory.
- `node --test --test-isolation=none worlds/tests/npc-goal-hierarchy.test.js worlds/tests/npc-personality.test.js`: passed after the Goal changes.
- `node --test --test-isolation=none worlds/tests/phase31_bridge_reconcile.test.js`: 3 passed for isolated caches, conflict copies, and timeline deletion.
- `node worlds/tests/phase31_bridge_browser.test.js`: passed in two isolated Chromium browser contexts against one mocked Bridge, including a definition without a timeline, a timeline update, an offline conflict, and World deletion.
- `node worlds/tests/phase31_goal_editor_browser.test.js`: passed for card editing, rename with stable IDs, subgoal metadata, action step, reload, and selector score.
- `node worlds/tests/npc-personality-browser.test.js`: passed with the revised short-term goal control, including gameplay, persistence, and rewind checks.
- `node --test --test-isolation=none worlds/tests/world_validator.test.js`: all seven Phase 3 World fixtures passed the production validator; the negative control failed as expected.
- `node scratch/npc_activity_benchmark_audit.js` and `node scratch/npc_activity_fulltick_audit.js`: passed with unchanged baselines and thresholds.
- `node scratch/living_world_audit.js`: 85/85 checks passed after fixing a regression found by the first final gate run: initial goal reconciliation had removed a timeline-only deadline.
- `node scripts/check-engine.js`: final rerun passed, 153/153 engine suites, including the Living World, persistence, Activity benchmark, needs, hierarchy, import, and full-tick audits.

## Remaining limits

- The cross-profile browser run used two isolated Chromium contexts. A native Firefox plus Chrome run against a launched Bridge has not been executed in this session.
- Legacy per-definition `autonomy` and `steps` fields remain preserved in data but are not offered as active controls, because the selector does not consume them. Existing pool subgoals are preserved and labeled as unsupported by the Activity engine.
- An unresolved conflict requires review of its separate World copy or recovery card. The Bridge is authoritative for the original ID.
- The old `migrateMissingLivingWorldFiles` helper remains available for compatibility but is no longer the startup sync path.
