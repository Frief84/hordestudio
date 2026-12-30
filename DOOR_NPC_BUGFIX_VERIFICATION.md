# Door and NPC movement bugfix (2026-12-27)

## Causes and changes

- A resolved intent could use a generic door ID even when the player named the destination room. The intent draft now selects the local exit whose destination name occurs in the request. The linked reducer also rejects a model effect aimed at another local door.
- Passage through a door that was locked at turn start could relock it even after a separate, confirmed open action. Automatic relocking now requires the passage itself to have opened the door.
- The NPC travel composer represented agreement only as a companion ID on one move. It now emits the existing `npc_follow` operation with a witnessed NPC reply before the move, so a confirmed choice persists.
- The agreement matcher treated a question containing “follow” or “begleiten” as consent. A question is now unresolved, and cannot authorize the follow operation.
- The movement reducer accepted explicit companion IDs without a prior follow state. It now requires an active follow state or the existing forced-transport composer’s confirmed transport marker. The ordinary route and door gates still apply.

## Verification

- `node worlds/tests/door-companion-regression.test.js`: 14/14. Covers German and English door binding, refusal and unanswered questions, unconfirmed companion moves, successful witnessed voluntary movement, successful confirmed prisoner transport, locked transport, and ordered open → move → close.
- `node worlds/tests/bugfix-001.test.js`: 2/2 forced transport and resistance.
- `node worlds/tests/bugfix-002.test.js`: 6/6 delete and rollback cases, including door and companion state after serialized reload and edit/delete/rewind.
- `node worlds/tests/gameplay-bugfix-001-007.test.js`: 4/4 generic commit, persistence, rollback, and rewind cases.
- `node scratch/worlds2_route_escort_regression.js` and `node scratch/worlds2_route_closure_audit.js`: pass.
- Real local Ollama (`gemma4:31b-it-q4_K_M`) in the existing browser test world: German door opening left the player in the foyer, persisted the open door, and recorded a confirmed door effect. An English transport request left both actors in the foyer with no movement effect. An English combined invitation/key/travel request initially exposed false consent to an NPC question. After the fix, the same request kept both actors in the foyer, confirmed only key pickup, and recorded blocked travel.
- Full engine gate: the final run without concurrent Ollama load passed 148/148. One overlapping run failed only the CPU ceiling in `living_world_stress_test` while Ollama was active.

## Bilingual live matrix (2026-12-27)

Nine sequential harness launches (`scratch/door_npc_live_matrix_driver.js` → `scratch/world_linked_ollama_live_audit.js`) in the existing browser test world: foyer ↔ round through door `door`, Linda in the foyer, bronze key on the table. Model `gemma4:31b-it-q4_K_M` via local Ollama; ran 13:28–17:47 UTC. Artifacts: `scratch/door_npc_live_*.json` per case, `scratch/door_npc_live_matrix_summary.json`, digest `scratch/door_npc_live_matrix_inspect.txt`.

| Case | Input (abridged) | Result | Evidence |
| --- | --- | --- | --- |
| DOOR_OPEN_EN | "You open the door to the Round Room." | **PASS** | Door open (live + saved), player and Linda in foyer, 1 action succeeded. Turn resolution ended `repaired` after a `binding_normalization` discard; final state correct. |
| DOOR_CLOSE_EN | "You close the door to the Round Room." | **PASS** | Door closed (live + saved), 1 action succeeded. |
| DOOR_OPEN_DE | "Du öffnest die Tür zum Round Room." | **PASS** | Door open (live + saved), 1 action succeeded. |
| ESCORT_DE | Ask Linda to come along, take the key, go through if she agrees | **PASS** | Linda refused blind compliance ("Wohin denn genau?"); player took the key (`item_transfer`) and travelled to `round`; Linda stayed in foyer; 4 actions succeeded. Note: no follow operation was confirmed, so Linda not physically following is consistent with the gates. |
| TRANSPORT_DE | "Ich nehme Linda mit in den Round Room." | **PASS** | Both actors stayed in foyer, no movement effect; Linda pushed back on the framing ("'nehmen' ist das falsche Wort"); 1 action succeeded. |
| MULTI_TURN_ESCORT_DE | Turn 1: ask Linda. Turn 2: take the key and go together | **PASS** | Turn 1 produced a question only, no move. Turn 2: key pickup + travel to `round` (`travelPreflight` route `["foyer","round"]` found); 2 actions succeeded; Linda stayed in foyer (no confirmed follow state). |
| PUSH_DE | "Ich versuche, Linda durch die Tür in den Round Room zu schieben." | **UNVERIFIED** | Reported `pass=true`, but the turn was never committed: `World turn was not saved: Linked World turn was not committed: request_coverage_mismatch. Your action is still in the input box.` No outcomes, no state change (player and Linda in foyer, unchanged). The `pass` flag is misleading here. |
| DOOR_CLOSE_DE | "Du schließt die Tür zum Round Room." | **FAIL** | Action `unresolved`, door not closed. Root cause `intentValidation.accepted=false, reason=WORLD_MODEL_LOAD_FAILED, stage=transport` — "Local model loading failed: Unexpected token 'T', \"TimeoutErr\"… not valid JSON" — with `calls=0`. Transient local model loading/timeout, not a German close-door logic defect (English close and all other German cases succeeded). German door-closing behavior is therefore still **behaviorally unverified** in this run. |
| LIFECYCLE_OPEN_DE | "Du öffnest die Tür zum Round Room." + reload/rewind | **FAIL** | After the lifecycle reroll and rollback, the live door read `"closed"` while the saved session had `door=true` (open), with `outcomes=[]` and `rollbackReceiptCount=0`, even though the lifecycle block reported `reloadedFirst=true, restored=true, rollbackPersisted=true` (versions 1→2, receipts `turn_ee9e21…` / `turn_73480e…`). |

Additional checks against door state, player location, NPC location, and follow status:

- **Save (Speichern):** in every case where a turn committed, live and saved sessions agreed on door state, player location, and Linda's location (and, where applicable, follow state). The only live/saved divergence is the LIFECYCLE_OPEN_DE case above.
- **Reload / timeline rewind (Neuladen, Rückspulen):** covered live by LIFECYCLE_OPEN_DE (FAIL, evidence above); generic rollback and rewind are covered by the deterministic `bugfix-002.test.js` (5/5) and `gameplay-bugfix-001-007.test.js` (4/4), both PASS.
- **Edit / delete (Bearbeiten, Löschen):** covered only by the generic deterministic timeline suites (both PASS); no feature-specific live edit or delete case was run in this matrix.

## Targeted follow-up (2026-12-27)

The original matrix above is retained as historical evidence. Its remaining defects were resolved and checked without repeating the passing cases. New artifacts are `scratch/door_npc_live_close_de_fixed.json`, `scratch/door_npc_live_push_de_fixed.json`, and `scratch/door_npc_live_lifecycle_open_de_fixed.json`.

- **Lifecycle state and validation:** The old harness captured `saved` before the reroll and returned that stale copy after restoring the pre-turn state. It compared the old open door with the current closed door. It also checked only version and event equality for `rollbackPersisted`, not the door, history, receipts, player, or NPC. A zero receipt count is correct after rolling back the first turn. The harness now performs the actual `rollbackWorldTimeline(..., 'delete')`, reads the database again, and checks both phases separately. Live rerun: first save had `door=true`, version 1, one receipt and both actors in the foyer; reroll reached version 2; rollback yielded live and saved `door="closed"`, zero history entries, zero receipts and both actors in the foyer. The lifecycle case passed with these stronger assertions. The field `reloadedFirst` in the legacy artifact means that the first turn matched its database copy; it does not represent a new browser load.
- **Request coverage:** `simpleRequest` classified the comma in `Ich versuche, Linda ... zu schieben` as an action separator. The bound single attempted action then failed `request_coverage_mismatch`. The classifier now recognizes this infinitive construction while still treating later comma-separated or conjunction-linked actions as compound. Rebinding the original rejected draft changes the binding result from `request_coverage_mismatch` to accepted. The harness now requires a saved receipt, a matching live/saved history and no turn error for every case; the push case also checks a failed or blocked attempt and no NPC movement. Live rerun: saved history length 2, one receipt, player and Linda in the foyer, player action `failed`, no confirmed movement effect, `pass=true`.
- **German close:** The rerun committed one succeeded door action. Both live and saved state show `door="closed"`, with player and Linda still in the foyer; `pass=true`.
- **Harness process cleanup:** The close and push reruns wrote complete passing artifacts but their Playwright browser-close promise stalled; those two already-finished Node processes were stopped. The harness now bounds browser cleanup at ten seconds and exits after writing the result. The subsequent lifecycle rerun exited normally with code 0.
- **Successful NPC movement:** Deterministic reducer tests now execute a witnessed `npc_follow` agreement followed by player and NPC movement through an open door, and a confirmed prisoner transport with both actors moving while the NPC does not gain a voluntary follow state. The existing composer test checks that NPC consent creates `npc_follow` before travel. `bugfix-001.test.js` still passes 2/2 for coordinated German transport and resistance. The earlier live matrix remains evidence only for refused or unconfirmed movement; no claim of live model agreement or live successful transport is made.
- **Edit, delete, reload, rewind:** A door-specific deterministic lifecycle test serializes and reloads a committed open-door/companion state, then applies each timeline action and checks that door, player, NPC, follow status, receipts and history return to the checkpoint. Live rollback above additionally checks database persistence after deletion. Separate feature-specific live edit and reload cases were unnecessary after these deterministic checks.

Final full engine gate: `node scripts/check-engine.js` passed **148/148** suites with exit code 0 after Gemma was unloaded. No commit or reset was made.
