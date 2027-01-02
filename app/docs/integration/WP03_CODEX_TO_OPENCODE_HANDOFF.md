# WP03 handoff to OpenCode after the stop request

**State:** Work stopped on user request during AP20. AP19 is implemented and documented in `WP03_CODEX_IMPLEMENTATION_PROGRESS.md`. AP20 is incomplete and unaccepted. AP21–AP26 have not started. Do not report WP03 as complete.

## Binding constraints

- Working directory: `N:\Horde Studio\app`; branch `integration/upstream-20.0.2-wp03`; application version `18.3.6`.
- Preserve existing user and Codex/OpenCode changes. Do not commit, push, merge, change the version, build a Portable ZIP, migrate the database, start Phase 3.5, or touch `scratch/database-audit/` without later explicit user authorization.
- Read `AGENTS.md`, `docs/development/MODULE_MAP.md`, `docs/integration/UPSTREAM_20_0_2_WP01_WP02.md` (especially §§10.25–10.27), `WP03_OPENCODE_PROGRESS.md`, `WP03_OPENCODE_HANDOFF.md`, `WP03_OPENCODE_REVIEW.md`, and `WP03_CODEX_IMPLEMENTATION_PROGRESS.md`. The local safety copy is `N:\Horde Studio\wp03-local-safety-20270101`. Use local references and existing analysis; do not fetch or redo the full Upstream comparison.
- Continue AP20, then AP21–AP26 in order. Document changes, tests, and remaining conflicts after each package. Keep one World validation/effect/commit pipeline, one NPC clock/goal owner, and existing Travel/Health/Activity owners.

## AP19 completed by Codex

- Removed the synthetic ElevenLabs response path and `HORDE_ELEVENLABS_FAKE` from `virtual_humans/backend/elevenlabs.py`. An offline `_request` fixture now lives in `scratch/elevenlabs_provider_fixture.py` and is installed only by `scratch/vh2_browser_server.py` under `HORDE_TEST_CALL_VOICE=1`. The product adapter retains validation. Targeted offline provider checks passed; the full Call Voice browser audit still reaches the known disabled call button in `virtual_humans/frontend/vh-workspace.js:284` and needs AP24.
- Tightened the startup settling condition in `worlds/tests/phase34_survival_browser.test.js`: all five background tasks, no pending saves, three stable snapshots, seeded World instances, and startup error detection. `scratch/wp03_survival_bridge_runner.py household 1` passed twice with isolated config and cleanup. Full 1/7/30 and abort acceptance remains AP26.
- Restored stronger assertions in `scratch/included_human_audit.js`, `scratch/context_controls_audit.js`, and `scratch/wp03_appearance_browser_audit.js`; their targeted audits passed. The previous independent review's assertion about 14 unassigned scripts was corrected: they are already tracked in `origin/test`. Newly created current paths were assigned through the workspace-root `sync-branches.py` store; no assignment edits are needed for those 14.
- The safety/working diff of `horde_mcp_bridge.py` is consistent with earlier Codex static-route, Comfy diagnostics, and ElevenLabs work. Its precise author cannot be proved from the available local history. Bridge release audit (6/6) and Comfy diagnostics passed. Do not reset the Bridge.
- See `WP03_CODEX_IMPLEMENTATION_PROGRESS.md` for exact AP19 test evidence and residual caveats.

## AP20 work started; review before extending

The upstream `c734fe6:worlds/app/scene-controls.js` directly changes time, session state and effects via `commitWorldPlayerStateChange`. Porting its executor unchanged would compete with local `worlds/app/turn/controller.js` and violate the requested single pipeline. Codex started a local projection and binding route instead:

| File | Current change |
| --- | --- |
| `worlds/scene-controls.js` (new) | Read-only visible room options and `resolved_intent_v1` binding for inspect, take, drop, and authored interactable transitions; closed-container visibility and stale-choice checks. |
| `worlds/app/turn/controller.js` | Accepts `world_scene_actions`, checks world/session/location against current state, rebinds the choice, skips the interpretation provider, then uses the existing resolved-intent validation, draft, effect and commit path. Prebound choices fail closed on missing coverage, semantic repair need, or unknown references. |
| `worlds/app/play-ui.js`, `index.html`, `assets/style.css` | Adds a collapsible Room actions panel with buttons. |
| `worlds/composition/runtime.js` | Supplies `normalizeWorldKernelConfig` to the play UI factory. |
| `horde_mcp_bridge.py` | Registers the new classic-script static route. |
| `worlds/tests/scene_controls.test.js` (new) | Tests hidden/closed-container choices, read-only binding, typed-intent validation, and stale location/state rejection; passed with `node`. |
| `worlds/tests/scene_controls_browser.test.js` (new) | Isolated browser smoke for the real turn/receipt path; **not run** because the user stopped the turn during browser launch. |

`node --check` passed for the new module, controller and play UI. The full Engine gate was started after these edits but deliberately interrupted on the stop request after its first passing checks; **there is no post-AP20 153/153 result**. Do not infer completion from the older independent 153/153 result.

### Immediate AP20 checks and remaining integration

1. Run `worlds/tests/scene_controls_browser.test.js` in an isolated browser. Inspect actual receipt, state version, provider-call count, save/rollback, and browser errors. Fix failures in product logic, not by weakening the test. The browser launch in this turn was aborted by the user; no result was obtained.
2. Verify read-only option projection against authored scene-item seeding, per-timeline entities, object visibility, container chains, required items, door transitions, repeated clicks, stale sessions and pending checks. Verify mobile layout and keyboard access.
3. Complete direct and multistep actions using the same linked turn transaction. The current controls offer only single-click inspect/take/drop/transition; there is no finished sequence UI, door control, placement destination, NPC topic, or full upstream action binder. Existing free-text `resolved_intent_v1` already supports multistep requests, but that alone does not satisfy AP20's Scene Controls scope.
4. Preserve `HordeResolvedIntent.validate`, `buildWorldResolvedIntentDraft`, receipt validation, effects, and `HordeWorkingState` as authority. Avoid the upstream direct state/time mutation route. Run the full Engine gate and relevant browser/persistence regressions after AP20.
5. Update `docs/development/MODULE_MAP.md`, portable/staging checks, and `WP03_CODEX_IMPLEMENTATION_PROGRESS.md` when AP20 is actually complete. The new scene module and browser test have local branch assignments (`main` and `test` respectively). Note that `.gitignore` ignores `/worlds/tests/` and `/scratch/` on this branch: their files exist and assignments are recorded, but ordinary `git status` hides them. Do not assume the assignment store makes ignored tests publishable automatically.

## Later packages (not started)

- **AP21 NPC Social/RPG:** Integrate upstream social and RPG logic into current Needs, Health, Personality, Goals and Activity owners; prevent a second NPC clock/goal selector or duplicate minutes. Check `docs/integration/UPSTREAM_20_0_2_WP01_WP02.md` §10.16 and the review matrix.
- **AP22 Transport, swimming, maps:** Integrate vehicles/routes, room plans/live maps, encounters and swimming exhaustion with current Travel, World clock, Health and Activity. Do not enable Bellwether water routes before these owners can execute them.
- **AP23 TinyBrain 3:** Optional, disabled by default; pin and verify model SHA-256 `d9141e4289083aed5bb58cb1bde3d4cbe21430f1fdd24520700c8fb99aaa1d10`, license and CPU behavior. The local feasibility run classified tested German commands as `none`; send abstentions through the regular pipeline. No independent commit path.
- **AP24 Virtual Humans 2:** Finish photo-prompt fusion, call state at `virtual_humans/frontend/vh-workspace.js:284`, life context and optional ElevenLabs via the real provider adapter. Keep synthetic provider data in test infrastructure; make no paid API requests.
- **AP25 Public Worlds:** Finish Bellwether, Vaelora and Policy Panic after their dependent functionality is integrated, preserving local additions and archive/loader non-overwrite behavior. Ren local use was authorized, but publication rights remain unverified.
- **AP26 Acceptance:** Full Engine gate, browser regression, survival 1/7/30 and abort/Health Check, desktop/mobile play, VH2, save/load, Upstream integration matrix and repository classification. A passed Engine gate alone is insufficient.

## Working-tree and test hygiene

The tree was already heavily dirty before this handoff. No files were staged or committed. Do not reset or bulk overwrite it. `scratch/database-audit/` was untouched. The interrupted browser test has no verified output; check for any leftover test process before rerunning. The AP19 isolated temporary configurations were removed after their checks.
