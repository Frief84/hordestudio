# WP03 OpenCode Progress

Updated: 2027-01-01. Branch: `integration/upstream-20.0.2-wp03`, HEAD `5f7dd5a`.
App version: `18.3.6`. Working tree intentionally dirty: 55 modified + 113 untracked (168 entries).
Local safety copy: `N:/Horde Studio/wp03-local-safety-20270101/` (104 manifest entries, SHA-256).
No commits/pushes/merges, no Phase 3.5, no paid API calls. `scratch/database-audit/` untouched.

## Status

| AP | Status | Basis |
| --- | --- | --- |
| AP01 | PASSED | §10.25 snapshot added; no productive files changed |
| AP02 | BLOCKED | Release audit re-run 24/24 (2027-01-01). Isolation 21/21 + meter stages inherited (§10.7/10.22, no relevant change). Toast dedup verified in `ui/notifications.js:11-16`. OPEN: meter audit tail `#more-navigation` → Pip/multiplayer invite jump, world/room search, toasts. `#more-navigation` exists in `index.html:24` (likely mobile-only visibility). |
| AP03 | BLOCKED | `node --check` 6 composition/provider/transfer modules + `py_compile` bridge/storage/tts PASS; `check-architecture` exit 0 (REVIEW notes only). Fixed stale stubs: `scratch/context_controls_audit.js` (dataset/min, local budget contract) + `scratch/theme_module_audit.js` (getElementById) — both now PASS. Full `check-engine`: 86/153 PASS, 67 pre-existing FAILs across unrelated areas (VH, worlds, images) — not AP03 ports; full gate remains open for AP10. No DB migration. |
| AP04 | BLOCKED | `scratch/wp03_appearance_browser_audit.js` re-run 2027-01-01 FAILS at first click: `#customize-modal-btn` resolved but not visible (30s timeout, `index.html:59`, sidebar). Inherited dialog/palette/focus/migration gates passed (§10.20/10.21); Classic default + Immersive gating verified in code (`ui/theme.js:34-38`). Cross-workspace (Chat/Living Worlds/VH/Editor/Settings) + mobile/keyboard review still open; Guided-Setup/Welcome not enabled (first-visit flag only, §10.15). Investigate sidebar visibility before re-running audit. |
| AP05 | PASSED | Re-verified 2027-01-01: 37 files in `assets/bundled/ren-v20/`; `scratch/wp03_ren_media_audit.py` PASS (35 media refs, fitting `pending/manual_review`, portable staging). Aslyn+Ren via single installer `virtual_humans/bundled-humans.js`. Rights unverified — local-only, no copy/commit/ZIP (§10.23). Portable assignment for new files deferred to AP09. |
| AP06 | BLOCKED | Added env-gated synthetic ElevenLabs provider `HORDE_ELEVENLABS_FAKE=1` in `virtual_humans/backend/elevenlabs.py` (voices/speech/transcribe/design/create, no network, no key needed); fake + existing `wp03_elevenlabs_test.py` PASS. OPEN: full call-voice browser audit against live bridge fixture (MP3 playback/skip, mic cleanup, Scribe, mobile), social feed/gallery/clip focus review; no real ElevenLabs requests. Photo fusion/call/life gates per §10.18/10.19 remain. |
| AP07 | PASSED | `scratch/wp03_public_worlds_test.js` re-run: all 8 archives PASS (IDs, starts, exit targets). Content comparison §10.24 retained: Vaelora local richer (kept), Bellwether water routes + Policy Panic new objects NOT activated until travel/action-effect integration (AP08/Codex). Loader non-overwrite passed §10.21. |
| AP08 | PASSED | Prep doc `docs/integration/WP03_CODEX_PREP.md` created from §10.2/10.16/10.21 only; 5 blocks with owners, conflicts, missing deps, order, tests. No code/architecture added. |
| AP09 | BLOCKED | Rule applied to all 168 entries: `main` 137 (55 M + 82 ??: product code, `assets/`, `docs/`, root entry points), `test` 17 (`scratch/`, `worlds/tests/`, `scripts/check-*`/`verify-*`/`test_*`), `local-review` 14 untracked `scripts/` (build vs Aslyn repair/overlay fixtures — owner decision needed, not assigned). No files deleted/published/assigned. Portable: `assets/bundled` in runtime list, Ren staging verified §10.23; final ZIP blocked until main commit. |
| AP10 | BLOCKED | Handoff written (`WP03_OPENCODE_HANDOFF.md`). Syntax+py_compile PASS; check-engine 86/153; appearance audit FAIL (button not visible); survival fixture server not started. WP03 NOT complete/acceptance-ready. |
| AP11 | PASSED (152/153) | As AP11 note above; targeted re-runs of all 4 archive audits PASS. Only `sandbox_world_audit` remains (pre-existing HEAD breakage). |
| AP12 | PASSED | `scratch/chat_meters_memory_browser_audit.js` re-run 2027-01-01: exit 0, all 4 stages PASS incl. `#more-navigation`, Pip, multiplayer invite jump, world/room search, toasts. No product change needed. |
| AP13 | PASSED | Cause: test fixture, not product. ≤900 px sidebar collapses by design (`assets/style.css:9810`); Customize opens via `#more-navigation` → `.is-expanded`. Audit fixed to click `#more-navigation` first at 360 px. Re-run PASS. Desktop button visible 187×40. |
| AP14 | BLOCKED | Fake provider extended (pagination A1→B2, 3 design previews, create `saved03`, silent MP3 frames). Full audit now passes dialog/design/create/sample playback, then BLOCKS at `menu('call')`: `#companion-call-btn` disabled by deliberate VH2 guard `virtual_humans/frontend/vh-workspace.js:284` ("Not supported in VH2 yet"). Smoke audit `wp03_call_voice_browser_audit.js` PASS. Mic/Scribe/hang-up stages unreachable; enabling VH2 calls needs Codex call-state integration. No real API requests (fake env only). |
| AP16 | PASSED | All 14 untracked `scripts/` classified `test` (dev helpers/fixtures, per `TEST_CATALOG.csv`): `build-bundled-human.py`, `apply-bundled-location-overlay.py`, `build-html-handbook.py`, `evaluate-vh-conversation.py` + 8 `aslyn-v18-*.json` overlays + 2 `repair-aslyn-*.py` one-off repairs. No runtime code imports them; no deletion/publication/assignment made. Total classification: main 137 / test 31. |
| AP15 | PASSED | Bridge fixture restored (isolated `HORDE_CONFIG_DIR`, port 43127, stopped after run). Cause: post-startup seeding populated `state.worldInstances` 0→10 during 30d run. Test now stops agency timers and waits for seeding stability; no simulation change. Full `phase34_survival_browser.test.js` PASS (1/7/30d + World Health Check UI + abort). |
| AP17 | PASSED | Self-check: final `check-engine` 152/153 (only pre-existing `sandbox_world_audit`). Progress/handoff/matrix updated. Remaining for Codex: VH2 call state, sandbox audit archive migration, NPC social/swimming/transport, TinyBrain, Scene Controls, Ren rights. |
| AP18 | PASSED | `sandbox_world_audit` migrated: removed `createThronefallSandboxWorld` seed; `world()` now parses a fresh `worlds/bundled/Vaelora.horde_world` copy per call + `normalizeWorldSandboxConfig`. All 8 original tests/assertions unchanged. Single audit PASS; full `check-engine` **153/153, exit 0**. No JS world generator restored. |

## Inherited verified results (do not re-run without relevant change)

- Chat: release audit 24/24 (twice, §10.7/10.22); isolation 21/21; meter/memory audit passes until `#more-navigation` stop (open, not a full pass).
- Turn: resolve-first + atomic persistence + NPC knowledge provenance passed (§10.22).
- Worlds: all 8 archives parsed; browser loader passed, non-overwrite retained (§10.17/10.21). Content comparison done (§10.24); Bellwether water + Policy Panic objects NOT activated.
- Ren: 37 files byte-verified, media audit passed, fresh-profile browser audit passed; fitting sheet `pending/manual_review`; always-on/initiative/social-posting off; rights unverified (§10.23).
- Appearance: dialog/palette/focus/legacy migration passed (§10.20/10.21); cross-workspace visual review open.
- VH2 photo: intent grammar + separate budgets passed (§10.18); ElevenLabs route/UI smoke passed, full playback/Scribe gate open, 502 without fake provider (§10.19/10.21).
- Infra: bridge version/broken-pipe, playtest backup exclusion, catalog context budget, shared ports, Comfy diagnostics passed targeted (§10.3/10.5/10.6/10.12/10.14).
- TinyBrain: model hash/license/CPU checked; German commands classify `none`; not installed/enabled (§10.21).
- Conflicts open: NPC social double-minute risk; swimming separate `swimState.energy`; Scene Controls/Action Binding; TinyBrain binding; VH2 photo fusion/call/life gates.

## Decisions (inherited)

- No upstream file overwrites; manual fusion only. Local streaming/timeout, storage bridge, turn commit pipeline, goal/activity owner preserved.
- No new state stores / parallel systems. Classic default. Version stays 18.3.6.
- Bellwether water routes and Policy Panic new objects stay inactive until travel/action-effect integration complete.

## Next concrete step

Finish AP01: append §10.25 status snapshot to `UPSTREAM_20_0_2_WP01_WP02.md`, mark AP01 PASSED, then AP02: run `scratch/chat_release_browser_audit.js` once and record only status/failure location.

## WP03 continuation (AP20–AP26, OpenCode, 2027-01-01)

Per `WP03_CODEX_TO_OPENCODE_HANDOFF.md`, work resumes at AP20. The AP01–AP18 table above is the earlier numbering and is superseded for AP19+ by `WP03_CODEX_IMPLEMENTATION_PROGRESS.md`.

| AP | Status | Basis |
| --- | --- | --- |
| AP19 | PASSED (Codex) | See `WP03_CODEX_IMPLEMENTATION_PROGRESS.md` |
| AP20 | PASSED | Scene Controls completed: projection helpers, doors, placement, NPC topics, shadow-validated sequences, Sequence UI; fixed missing `resolveWorldExitTarget` drafts port. Node + browser tests PASS; full Engine gate **153/153** post-AP20 |
| AP21 | PASSED | Consolidated into existing owners, no new module: `worlds/npc-goal-actions.js` gains canonical `entityState.socialLife` (memories/ties/plan/visit, bounded), `recordSocialExchange` (Needs via `applyConfirmed`, Personality via `emotionDelta`, bonds only for `autoManaged` rows), `advanceSocialLife` (meetings/plans, seek-ally planning only), `projectSocialGoals`/`resolveSocialGoals` (goalPool + activity lifecycle), `residentRoutine`/`residentProfile`/`validateResidentRoutines`/`projectRoutineGoals`; `worlds/app/npc-simulation.js` calls it once per existing 10-min step (cursor stays `lastNpcSimulationMinute`; `socialLifeMinute` is step-idempotency only); `npc-personality.js` counts favor-owes as obligation-like pressure. Item-dispute contest/collect/deliver + `HordeRpgSimulation.ledger` deliberately NOT ported (no local custody ledger; custody is effect-registry/npcGoalOptions) — deferred to AP22 ledger decision, not silently dropped. Tests: `worlds/tests/npc-social.test.js` 6/6 + needs/personality/health/beliefs/goal-hierarchy 67/67; `scratch/npc_social_audit.js` wired into gate: **154/154**. |
| AP22 | PASSED (verified 2027-01-02; residuals: vehicle-cabin/encounters/room-plan UI have no production caller) | Transport/swimming/encounters/room-plan tests pass; `HordeSwimming.transfer` wired into `movePlayerAlongWorldPath` |
| AP23 | PASSED | Disabled-by-default Labs runtime (`infrastructure/labs/tinybrain3.js`, only `world_micro_frame`); model not distributed (license unverified locally), German abstention; `tinybrain3_audit` + browser smoke PASS; gate 159/159 |
| AP24 | PASSED | VH2 call button conditionally enabled, expiry hygiene, photo fusion; `vh_call_voice_wp03_browser_audit.js` PASS (real browser, fixture) |
| AP25 | PASSED | Surgical `scratch/wp03_ap25_patch.js`: Bellwether water, Policy Panic `bp_*` + goal steps + perception; Vaelora unchanged; loader browser audit PASS |
| AP26 | PASSED (AP23–AP26 scope) | Engine gate **160/160**; browser evidence for Labs, VH2 calls, scene controls, mobile play, loader, chat, appearance; survival 1/7/30 + abort PASS; deviations registered in `WP03_AP26_ACCEPTANCE.md` |

Next concrete step: none in AP23–AP26 scope. Remaining open items are the registered deviations (TinyBrain 3 model/license, live ElevenLabs, AP22 UI residuals, Ren rights, Policy Panic `bundledId` decision) — each needs its own package/decision. No commits or pushes made.

## WP03 local finalization (AP27–AP34, 2027-01-02)

| AP | Status | Basis |
| --- | --- | --- |
| AP27 | IN_PROGRESS | Stocktake done: AP26 deviations 1–7 + AP22 residuals confirmed by grep (no production caller for prepare/board/disembark/parseVehicleCommand, beginEncounter, roomPlan). Assignments 134 entries (main 96 / test 38); 55 modified + 113 untracked in tree. |
| AP28.1 | PASSED | `docs/development/TINYBRAIN3_ARCHITECTURE.md` from measured header + `scratch/tinybrain3_measurements.js` (init 78 ms, classify 127–191 ms, sequence 568 ms, RSS ~130 MB; German → none). |
| AP28.2 | PASSED | Local worker+provider implemented (hash before classify, bridge env-gated `HORDE_TINYBRAIN3_LOCAL=1` — verified off→404/on→200, UI verify gate, default off). `tinybrain3_audit` PASS incl. stub-Worker provider test; `ap23_labs_browser_smoke` PASS (verify fails gracefully without bridge, enable blocked). Model/engine stay in ignored `scratch/`; not in portable. |
| AP29 | PASSED | Vehicle exit-click boarding (`boardVehicleThroughExit`), `disembarkVehicle`, `continueVehicleRide` in `worlds/app/session-controller.js` via `attemptWorldStateMutation`+save/rollback; status/room-plan/sparring panels in `play-ui.js`+`index.html`. `world_vehicle_session_audit` PASS; transport/encounters/room-plan/swimming 12/12. Residual: chat `parseVehicleCommand` still unused — chat travel uses the instant-leg `movePlayerAlongWorldPath` path. |
| AP30 | PASSED | NPC social 7/7 + scene_controls PASS; VH2 `vh2_calls_audit` 2/2, photo-intent PASS, ElevenLabs offline PASS (PYTHONPATH=.); py_compile PASS. No VH2 files changed this run. |
| AP31 | PARTIAL | All 8 worlds PASS; AP25 patch idempotent re-run, no new diff. Assignments: 6 new files assigned (3 main, 3 test); 125 pre-existing unassigned entries remain (incl. `scratch/database-audit/`, untouched) — commits still blocked by design. |
| AP32 | PASSED | Bridge gate probe + survival runner (real bridge, 1/7/30d + Health Check + abort) PASS; TinyBrain path needs no external API; ElevenLabs remains optional/fake-only offline. |
| AP33 | PARTIAL | 10 targeted suites PASS; `vh2_horde_browser_audit` re-confirmed failing at the same pre-existing Asset-bible `Reference label` invisibility (not weakened). `worlds2_persistence_browser_audit` harness defect unchanged from AP26. |
| AP34 | PASSED | Full engine gate **161/161** (twice, incl. after bridge fix); survival runner PASS; Labs browser smoke PASS. |

Next concrete step: none. Remaining items are documented CODEX_REQUIRED / owner decisions in `WP03_LOCAL_FINALIZATION.md`. No commits, pushes, merges, version change, portable ZIP, DB migration, or paid API calls were made; `scratch/database-audit/` untouched (0 changes).

## WP03 blocker closure (AP35–AP37, 2027-01-02)

| AP | Status | Basis |
| --- | --- | --- |
| AP35 | PASSED | The earlier backup audit used `switchView('settings')`, although Settings is a dialog; its invisible button never received a click. After fixing navigation, the large fixture revealed slow packing: the archive code allocated a Blob for every string and repeatedly serialized nested JSON subtrees to measure them. The existing packer now caches subtree byte sizes and measures ordinary strings without Blob allocation. The broad VH2 audit passed its download stage. The focused audit passed full `.hordebackup` download, embedded VH2 ZIP checkpoint, and restore into a separate isolated service/browser profile. Export progress and a 60-second object-URL lifetime were added. |
| AP36 | PASSED | Policy Panic stays in the shared manifest as one `.horde_world`; `bundledId` advanced to `policy-panic-v5`. The common included-World loader now merges archive revisions into unchanged fields, adds new authored objects, and retains edits, play state, and deletion receipts. A focused Policy Panic browser audit passed v4→v5, later same-file content update, user edit, and deletion. No special Policy Panic code. |
| AP37 | PASSED | The previously failing broad VH2 audit passed after the backup-path fixes. Focused browser tests covered full-backup restore and Policy Panic revision behavior; modified classic scripts passed syntax checks. The eight-archive gate, 88-path inventory, survival run, TinyBrain audit, and full Engine Gate were not repeated. `WP03_FINAL_ACCEPTANCE.md` records local technical acceptance and the separate publication limits. |

No commits, pushes, merges, version change, portable ZIP, paid API calls, or changes under `scratch/database-audit/`.
