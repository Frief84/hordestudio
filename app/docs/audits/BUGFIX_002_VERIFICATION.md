# Bugfix 002 verification

## Reproduced defect and causes

The original `.msg-del-btn` handler selected a DM checkpoint by array position, restored it, and truncated history from the clicked message. Deleting a DM response left its player input in the active transcript even though that input belonged to the restored turn. The `.msg-edit-btn` handler changed message text and cleared episodic memory without undoing or replaying confirmed World effects. A modified player action could therefore describe a different action while the old locations, clock, effects, and NPC state remained committed.

The original restore function preserves newer manual ledger corrections for rerolls. That behavior is inappropriate for an explicit full timeline rollback. Checkpoints before schema 5 cannot reconstruct all timeline-owned geography and receipt metadata. The previous Delete path did not reject these snapshots by schema.

## Existing architecture

`worlds/app/turn/controller.js` captures a pre-turn checkpoint and attaches it to the DM message. `worlds/app/history.js` captures the session's authoritative runtime fields plus timeline-owned entities and locations. Schema 6 checkpoints are differences against earlier DM checkpoints; `materializeWorldTurnSnapshot` reconstructs them. `restoreWorldTurnState` restores session fields, timeline-owned World objects, receipts, and increments memory and World epochs. `worlds/app/persistence.js` saves browser World state and local World file state. The Debug Director reads committed receipts and diagnostic records.

## Changes

- `planWorldTimelineRollback` resolves a stable message ID to the containing atomic turn, materializes its checkpoint, and rejects incomplete or old snapshots before mutation.
- `rollbackWorldTimeline` restores strict checkpoint state, removes that turn and all later messages, checks the resulting session and dynamic World objects against the checkpoint, and records a structured audit. Delete and player input Edit use this function. The active timeline is truncated; no new timeline is created. Other timelines' dynamic entities and locations are preserved.
- Player input Save replays the edited action through `executeWorldTurn`. Opening, canceling, and saving unchanged text do not mutate state. Changed generated replies are rejected because prose edits cannot validate changed confirmed outcomes; users can reroll instead.
- The Debug Director displays and exports rollback audits, with Rollbacks and Historical filters. Retained committed diagnostics whose receipts are no longer active are labelled Historical.
- Delete and Edit lock World mutations during restore and save. They fail closed on missing checkpoints and report errors. Existing turn and background guards block these actions while a turn is running.

## State systems examined

The schema 5 checkpoint captures all enumerable session runtime fields except identity, transcript, epochs, model/debug diagnostics, rolling receipts, and rollback audits. The tested session fields include player location, World version, clock data, player stats and state, NPC entity states, Needs, Health, memory, relationships, inventory, item and door state, quests, events, confirmed receipt state, location state, scheduled events, NPC schedules, exits and locks, economy, factions, consequences, player activity, and simulation cursors. Timeline-owned dynamic entities and locations are captured separately. The same session snapshot also includes any other serializable session fields introduced by modules. Authored World definitions, provider state, and external services are outside this per-timeline checkpoint.

## Verification

| Check | Result |
| --- | --- |
| Focused Node tests: Bugfix 001, Bugfix 002, NPC Needs, Health, Debug | 30 passed, 0 failed |
| Browser fixture: click Edit, Cancel, unchanged Save, Delete on DM; compare full captured session and dynamic World state | Passed |
| Browser fixture: visible transcript empty after Delete, rollback audit visible in Debug rows | Passed |
| Browser fixture: reload and compare persisted captured session and dynamic World state | Passed |
| Existing NPC Debug Director browser regression | Passed, no page errors |
| JavaScript syntax and `git diff --check` | Passed |
| Repository-wide `scripts/check-engine.js` | Restricted shell: child Node processes returned `spawnSync EPERM`. Outside the process sandbox it began running, but multiple legacy source-extraction suites failed on missing declarations (`getEmbedding`, `captureWorldTurnState`, and others). The long run was stopped before completion; no repository-wide pass is claimed. |
| Provider-backed gameplay through Delete and Edit buttons | Attempted in the live application using its configured `gemma4:31B-it-q4_K_M` provider. The turn remained at `Loading the local model` and was stopped before any response or state commit. Delete/Edit after a provider commit therefore remain unverified. The isolated test world was deleted after this attempt. |
| World Editor inspection after a provider-backed rollback | Not executed |
| Rollback during a running model request or NPC simulation | Not executed; current UI blocks history changes while a turn or mutation is running |

In the browser fixture, the captured pre-turn session and dynamic World object snapshot matched exactly after Delete and again after reload. The fixture changed player and NPC locations from their initial positions to `room-b`, incremented `worldStateVersion` from 0 to 1, and opened a gate; after Delete the version was 0 and both locations and gate state matched the checkpoint. The Debug Director had one rollback row with the original turn ID, versions 1 to 0, removed message IDs, affected session keys, and `consistency: restored`.

## Remaining limitations

This work does not yet satisfy the full acceptance criteria. The requested provider-backed rollback scenarios, Editor comparison, concurrent model and simulation rollbacks, multiple timeline browser checks, and changed generated dialogue validation remain unverified. A player Edit performs a saved rollback followed by a new turn; if the new generation fails, the restored state remains saved and the edited input must be retried. Save coordination spans browser storage and the local World file service; there is no cross-store atomic commit. The user-facing action is blocked while a turn or mutation is in progress rather than canceling it. Older checkpoints that lack complete schema 5 state are rejected, with a Debug audit, instead of claiming success.
