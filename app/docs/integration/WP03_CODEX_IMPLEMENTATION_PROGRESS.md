# WP03 implementation progress after the independent OpenCode review

**Branch:** `integration/upstream-20.0.2-wp03`. **Version:** `18.3.6`. Work is sequential: AP19, then AP20–AP26. No commit, push, merge, version change, Portable ZIP, database migration, or Phase 3.5 is authorized in this run. `scratch/database-audit/` is outside the work scope.

## AP19 — review corrections (implemented; broader regression remains in AP26)

### Changes

- Removed `HORDE_ELEVENLABS_FAKE` and all synthetic responses from `virtual_humans/backend/elevenlabs.py`. `scratch/elevenlabs_provider_fixture.py` now replaces only `_request` when the isolated `scratch/vh2_browser_server.py` is started with `HORDE_TEST_CALL_VOICE=1`. The production adapter continues to validate IDs, models, text and recorded audio, and the fixture fails on unknown provider paths. `scratch/vh_call_voice_wp03_browser_audit.js` starts that isolated fixture without a production fake flag. Existing credential storage and the loopback Bridge route remain unchanged.
- `worlds/tests/phase34_survival_browser.test.js` now requires all five post-startup tasks, no pending saves, three further equal state samples, at least eight seeded instances, and no startup error. The previous swallowed timeout is gone. The existing per-scenario simulation and persistence assertions remain.
- Restored explicit test force in `scratch/included_human_audit.js` (exact Aslyn/Ren catalog membership), `scratch/context_controls_audit.js` (requested budget, model limit and cap evidence), and `scratch/wp03_appearance_browser_audit.js` (mobile button hidden before expanding navigation, visible after). The existing eight Sandbox assertions and lexer/archive migrations were not changed.
- `scratch/wp03_survival_bridge_runner.py` supplies a reproducible local Bridge on port 43127 with a unique config directory, refuses an occupied port, and stops only its own test/Bridge processes before removing its own directory.
- Corrected the PP09/AP16 error in `docs/integration/WP03_OPENCODE_REVIEW.md`: all 14 formerly unclear scripts are already tracked in `origin/test`; the local assignment store is for files new to both branch trees. Used the workspace-root `sync-branches.py assign` to assign 53 additional new runtime/docs/assets paths to `main` and the new ElevenLabs fixture to `test`; then assigned the survival runner to `test`. The two previously assigned integration docs remain `main`. A direct tree/store comparison found zero visible newly unassigned files. The assignment store is local only; nothing was committed.

### Bridge provenance and impact

The safety copy of `horde_mcp_bridge.py` (mtime 03:34) predates the working file (mtime 10:45). Their 59-line addition/one-line deletion consists of static route registrations, structural ComfyUI diagnostics, and the `/api/tts/elevenlabs` route. These additions match the earlier Codex integration descriptions in `UPSTREAM_20_0_2_WP01_WP02.md` §§10.14 and 10.19; OpenCode's handoff says it touched only the ElevenLabs adapter as product code. This strongly suggests earlier Codex work rather than AP11–AP18, but uncommitted edits lack an authoritative per-edit history. No unexplained Bridge logic was found in that diff. Existing Bridge credential/origin tests and the Comfy diagnostics test passed. The provenance limit remains documented, without resetting or overwriting the Bridge.

### Tests executed

| Check | Result |
| --- | --- |
| Python AST parse for adapter, fake fixture and VH2 test server; `node --check` call-voice audit | PASS |
| `PYTHONPATH=. python scratch/wp03_elevenlabs_test.py` | PASS, no provider call |
| Offline fixture invocation: pagination, previews, creation, synthetic MP3, valid transcription and rejection of invalid recording | PASS |
| Full call-voice audit with isolated fixture and private screenshot/config paths | Voice stages reached HTTP 200; still stops at the known disabled VH2 call button. AP24 must complete the tail. |
| `node scratch/context_controls_audit.js`, `node scratch/included_human_audit.js` | PASS |
| Appearance browser audit from a temporary copy with a private screenshot path | PASS, exit 0 |
| `python scratch/wp03_survival_bridge_runner.py household 1` | PASS twice, including the final startup-error assertion; Bridge/config cleanup verified |
| `python scratch/comfy_diagnostic_wp03_test.py`, `python scratch/bridge_release_audit.py` | PASS (six Bridge release cases) |

### Remaining conflicts

- Full survival and concurrent-background behavior require AP26 acceptance; AP19 targeted the startup condition.
- The VH2 call-state guard deliberately remains until AP24.
- Ren runtime files are assigned locally to `main` for classification, but publication rights remain unverified. Assignment is not permission to commit or release them.
- Bridge authorship is likely but not provable beyond the local timestamps, diff, and earlier integration record.

## AP20 — Scene Controls and Action Binding: PASSED (2027-01-01, OpenCode)

Completed the started read-only projection and binding route; no direct state/time/effect writes and no second intent or clock path.

- `worlds/scene-controls.js`: completed projection helpers `roomContents`, `visibleContents`, `physicalDoors`, `placement` (consumed by `worlds/player-view.js` narration context and `worlds/narration.js`). Choices now cover inspect, take, drop, placement on interactable anchors and into open containers, interactable transitions, physical exit doors (open/close/lock/unlock from `session.unlockedExits`), and present-NPC `dialogueTopics` questions. `bind()` validates multi-step sequences against shadow state (take→place, open→take) and fails closed on stale, repeated, out-of-order or absent-NPC keys. Closed containers conceal contents; authored scene-item preview and per-timeline visibility rules are preserved.
- `worlds/app/play-ui.js`, `index.html`, `assets/style.css`: Room actions panel gains a Sequence mode (queue up to 8 choices, Send/Clear, status live region); immediate single-click behaviour unchanged. Pending queue resets on world/session/location change.
- `worlds/composition/turn.js`: fixed pre-existing missing `resolveWorldExitTarget` port for the ResolvedIntentDrafts factory — any open/close/lock/unlock interaction in a room with a door exit previously threw inside `buildWorldResolvedIntentDraft` and failed closed.
- Tests: `node worlds/tests/scene_controls.test.js` PASS (projection, doors, placement, topics, sequences, read-only). `node worlds/tests/scene_controls_browser.test.js` PASS in an isolated browser — four bound turns (open→take sequence, place on anchor, door open, NPC topic) commit receipts with zero model calls, no page errors. Full `node scripts/check-engine.js`: **153/153**.
- Documentation: `docs/development/MODULE_MAP.md` World turns row now owns the scene-controls projection/binder contract.
- Remaining caveat: sequence UI is desktop/mobile native buttons in the existing collapsible panel; no dedicated keyboard-shortcut set was added (Tab/Enter/Space work via native buttons). AP21 starts next.

## AP21 — NPC Social/RPG

Pending.

## AP22 — transport, swimming and maps

Present in the dirty tree (verified 2027-01-02): `worlds/tests/{transport,swimming,encounters,room-plan}.test.js` pass, `HordeSwimming.transfer` is wired into `movePlayerAlongWorldPath`. Residual: vehicle-cabin boarding/disembarking, encounters UI and room-plan UI have no production caller (documented in `WP03_AP23_TINYBRAIN3.md` §5).

## AP23 — TinyBrain 3: PASSED (disabled-by-default, model not distributed)

See `docs/integration/WP03_AP23_TINYBRAIN3.md`. Adapter `infrastructure/labs/tinybrain3.js` + Labs core branch serving only `world_micro_frame`; UI entry blocks enabling until a verified model clears its license. `tinybrain3_audit` (real scratch engine: pinned hash, English `travel`, 4× German `none`) and `ap23_labs_browser_smoke.js` PASS; engine gate 159/159 at the AP23 boundary.

## AP24 — Virtual Humans 2: PASSED

See `docs/integration/WP03_AP24_VH2.md`. Call button enabled conditionally, legacy pre-gates skipped for VH2, expiry hygiene, backend photo fusion, plus browser-found fixes (`#call-user-input` maxlength, `#call-mic[hidden]`, mute status, greeting-trigger projection leak). `vh_call_voice_wp03_browser_audit.js` PASS in a real browser.

## AP25 — public World content: PASSED

See `docs/integration/WP03_AP25_PUBLIC_WORLDS.md`. Surgical, idempotent `scratch/wp03_ap25_patch.js`: Bellwether water places/swim exits/water rules, Policy Panic `bp_*` entities + NPC goal steps + perception; Vaelora unchanged. Public-worlds 8/8, loader browser audit PASS, `bundledId` intentionally not bumped.

## AP26 — complete WP03 acceptance (AP23–AP26 scope): PASSED

See `docs/integration/WP03_AP26_ACCEPTANCE.md`. Full engine gate **160/160**; browser evidence for Labs, VH2 calls, scene controls, mobile play, world loader, chat, appearance; survival 1/7/30 + Health Check + abort PASS on a real bridge. Open deviations are registered, not hidden: TinyBrain 3 model/license, live ElevenLabs untested, AP22 UI residuals, two stale non-gate browser audits, Ren rights, Policy Panic bundledId. No commits or pushes.
