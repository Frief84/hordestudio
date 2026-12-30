# Phase 0.1 large-module analysis

Function counts include nested callbacks. Unique source lines are the union of assigned function intervals, so nested intervals are not counted twice. These are **source projections**, not predicted file sizes after refactoring. The 45-target proposal grouped unrelated areas; Phase 0.1 refined it to 90 and Phase 0.2 reassigned 98 paths by product. The function inventory retains all three mappings.

| Original target | Nodes | Top-level / nested | Unique source lines | Main mixed responsibilities |
|---|---:|---:|---:|---|
| `features/worlds/turn-controller.js` | 2,370 | 295 / 2,075 | 19,818 | Turn, receipts, Multiplayer, Director, RPG, session, UI, replay, narration; shared state/provider/DOM/commit |
| `features/worlds/editor.js` | 1,484 | 193 / 1,291 | 10,553 | Editor, travel, schema, Map, Lore, rules, Calibration, World memory |
| `features/humans/chat-ui.js` | 473 | 72 / 401 | 3,000 | Thread, social feed, autonomy, always-on and composer |
| `features/humans/studio-ui.js` | 417 | 80 / 337 | 3,270 | Studio, media/model settings, Builder and save |
| `features/worlds/simulation.js` | 372 | 60 / 312 | 2,915 | Weather, society, ticks, NPC/faction changes |
| `features/humans/engine.js` | 224 | 69 / 155 | 1,590 | Mood, silence, agency, memory, prompts and tool contract |
| `features/humans/photos.js` | 207 | 62 / 145 | 1,552 | Image provider, Human photos and misplaced World visuals |
| `features/worlds/session-state.js` | 191 | 31 / 160 | 1,766 | Session projections, place/time and mutable timeline views |

The first two targets would have held 3,854 nodes, 47.25% of 8,156. `executeWorldTurn` remains one 6,990-line function with 309 directly nested nodes (`app.js:34399-41388`). Other large functions: `processStructuredActions` 1,071 lines (`app.js:42216-43286`), `commitReceiptCandidateUnchecked` 1,056 (`:38263-39318`), `setupCompanionsLogic` 863 (`:64618-65480`) and `renderWorldEntities` 852 (`:22371-23222`). Splitting must follow state/side-effect contracts, not only file boundaries.

## Corrected ownership

Multiplayer adaptation (`app.js:25179-25609`) was initially grouped with World Turn; episodic World memory (`:52320-53170`) with World Editor; World visuals (`:60313-60440`) with Human photos; starter worlds (`:3782-4360`) with characters. The revised map gives these their owning products. Human additions go into existing `virtual_humans/{engine,frontend}` rather than a parallel `features/humans` tree. Existing World Engine code under `worlds/*` remains authoritative.

| Refined Phase 0.1 target | Top-level / nested nodes | Unique origin lines excluding the parent `executeWorldTurn` interval | Phase 0.2 owner |
|---|---:|---:|---|
| `features/worlds/calibration.js` | 27 / 245 | 1,827 | Living Worlds |
| `features/worlds/society.js` | 40 / 202 | 1,658 | Living Worlds |
| `features/worlds/turn/narration-guard.js` | 54 / 181 | 1,591 | Living Worlds |
| `features/settings/settings-ui.js` | 22 / 117 | 1,533 | Application core |
| `features/worlds/session-state.js` | 22 / 129 | 1,527 | Living Worlds |
| `features/worlds/turn/commit.js` | 6 / 200 | 1,490 | Living Worlds |
| `features/worlds/play-ui.js` | 5 / 181 | 1,476 | Living Worlds |
| `features/worlds/turn/intent-direct.js` | 36 / 197 | 1,438 | Living Worlds |
| `features/worlds/editor/controller.js` | 26 / 134 | 1,434 | Living Worlds |
| `features/worlds/editor/locations-ui.js` | 15 / 257 | 1,434 | Living Worlds |

`executeWorldTurn`'s parent interval is excluded only from the projection; the function is physically unchanged. After the later Turn phase, measure actual LOC again. Direct World writes span `saveWorldsState`, prepared Turn commit, `state.worldInstances` mutation and Editor commands (`app.js:3412-3639`, `17680-17801`, `34399-41388`). Human UI/runtime share `companions` and `companionTimelines` (`:56366-57246`, `64618-68584`). A target filename alone grants no direct write right (`STATE_OWNERSHIP.md`).
