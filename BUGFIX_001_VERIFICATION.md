# BUGFIX 001 — NPC transport and simulation debug verification

## Confirmed causes

1. `worldDraggedCompanionIntent` did not recognize a German command that first named an NPC and then used a pronoun in a coordinated transport clause. The controller therefore selected the ordinary resolved-intent path. A generic NPC `interaction` and a player-only `travel` were treated as two independent successful actions.
2. The generic interaction fallback rendered an absent `to_state` value as `undefined`.
3. Forced travel composition looked for physical transport and movement within the same model action. It could not join a contact action to a later travel action. Its evidence pattern also missed German `zerr*`.
4. The travel preflight audit inferred a destination from matching request text. Reworded or combined action requests could be logged as `target_unresolved` even when the committed movement effect had a canonical destination.
5. Final narration validation did not structurally compare a requested transported NPC's final location with the player's. The audit could call all player-only effects successful while leaving the NPC behind.

## Changes

- The direct intent recognizer now carries a named NPC through coordinated German contact, transport, pronoun, and destination clauses. It is independent of NPC or room IDs.
- Forced travel composition can use successful physical evidence from one action and confirmed player movement from a later action. It adds the NPC to every compiled movement leg, emits matching movement events, and lets the existing linked movement and access rules commit or reject the route. Explicit resistance or failure cannot authorize a companion move.
- A successful companion move gets a narration line naming both characters when the compiled fallback omits the NPC. The generic interaction fallback no longer prints `undefined`.
- The controller rejects an incomplete joint transport proposal for repair when player movement is present without NPC movement or an explicit failed outcome. Final narration validation also detects a requested companion left behind after player travel. Travel preflight uses the confirmed movement destination when request-text matching fails.
- Basic Needs and Health use the existing World Debug activity store. Each module has its own logging toggle; detailed calculations are a separate toggle and are off by default. The Director filters by timeline, module, NPC, and event type; it shows expandable before/after details and exports filtered JSON. Debug inspection was checked against an unchanged entity-state snapshot. Future NPC modules are required to use the same optional debug activity contract in `MODULE_MAP.md`.

## Measured verification

| Check | Expected | Observed |
| --- | --- | --- |
| Original export, turn 50 | Player and NPC both reach `loc_hex_room` or narration reports failure | Player `loc_hex_room`, Alexis absent from scene; player-only movement effects; audit `clean` |
| Live model resisted transport | No movement for player or NPC | Player `foyer` → `foyer`; Mara `foyer` → `foyer`; zero confirmed movement effects |
| Live model successful German command, `Du packst Mara und zerrst sie mit ins Archiv.` | Both reach `archive`, save contains both, narration names both | Player `foyer` → `archive`; Mara `foyer` → `archive`; saved state has both at `archive`; one confirmed `actor_move` with `companion_ids: ["mara"]`; narration: `Du und Mara erreicht Archiv.` |
| Live preflight | Canonical destination and route | `targetId: archive`, route `[foyer, archive]`, `route_found`; forced travel composition recorded `physical_transport_confirmed` |
| Health Editor/Director | Authored values survive reload and timeline state remains stable | NPC exposure 120 min and world threshold 60 persisted; health 100 → 79.98932709931597 after confirmed damage; reload 79.98932709931597; editing recovery multiplier preserved existing health |
| Debug Director browser | Needs and Health events, filters, read-only view, JSON export | One record with `npc_needs_skipped`, `npc_health_skipped`, `npc_needs_tick`, `npc_health_tick`; Health filter displayed Health calculations; missing-NPC filter displayed zero; filtered JSON contained one record; entity state before/after inspection was identical; no page errors |

## Tests and artifacts

- `node --test --test-isolation=none worlds/tests/bugfix-001.test.js worlds/tests/npc-debug.test.js worlds/tests/npc-health.test.js worlds/tests/npc-needs.test.js`: 25 passed, 0 failed. Includes cross-action transport, multiple route legs, refusal even when a model marks an action successful, optional debug read-only behavior, proof replay rejection, Needs and Health persistence and feedback.
- `node scratch/world_npc_goal_priority_audit.js`: passed (40 NPCs × 10 goals × 50 ticks in 77.2 ms).
- Actual Chrome Playwright tests with `HORDE_BROWSER_EXECUTABLE=C:\Program Files\Google\Chrome\Application\chrome.exe`: Health Editor/Director browser test passed; NPC Debug Director browser test passed with no page errors.
- Provider-backed gameplay used `gemma4:31b-it-q4_K_M` through the local model and available bridge. The German compound-command run committed and saved both locations. The resisted run left both actors in place; the model returned unresolved actions rather than an explicit refusal on its second run, so no successful-resistance narration is claimed.
- The deterministic forced-transport browser regression passed both resisted and successful outcomes after updating its door-state expectation to the current access rule (the gate locks after passage unless the input explicitly leaves it open).
- [Health Editor screenshot](C:/Users/Frieder/.codex/visualizations/2026/12/17/01a285ca-8730-7313-9954-0bf96bf6ab04/health-editor.png), [Health Director screenshot](C:/Users/Frieder/.codex/visualizations/2026/12/17/01a285ca-8730-7313-9954-0bf96bf6ab04/health-director.png), [NPC Debug Director screenshot](C:/Users/Frieder/.codex/visualizations/2026/12/17/01a285ca-8730-7313-9954-0bf96bf6ab04/npc-debug-director.png), [expanded Health calculation screenshot](C:/Users/Frieder/.codex/visualizations/2026/12/17/01a285ca-8730-7313-9954-0bf96bf6ab04/npc-debug-calculations.png).
- The live gameplay trace is `world_resolved_intent_live_forced-bound.json` in the same artifact directory; Debug test observations are in `npc-debug-results.json`.

## Remaining limitations

- The parser supports the tested coordinated German and English transport forms; free-form references still depend on model interpretation and a uniquely grounded present NPC. Ambiguous references fail closed.
- The provider-backed run passed through an already unlocked route, so it does not cover unlocking during joint travel. The deterministic browser regression did cover opening the gate and its configured after-passage lock state.
- A reliable gameplay screenshot was not captured from the isolated provider test harness; the live trace records its input, effects, narration, state, and saved state.
- The repository-wide `check-engine.js` could not run in the restricted shell because its child Node processes returned `spawnSync EPERM`. Focused Node and Chrome tests completed. `check-architecture.js` reported zero new errors and five review notices, including existing cycles and unresolved static paths in browser tests.
- The older `worlds2_route_escort_regression.js` cannot start because its `scratch/app_source.js` extractor reports missing legacy declarations after the modular split; the direct module tests and browser gameplay audit cover the affected path.
