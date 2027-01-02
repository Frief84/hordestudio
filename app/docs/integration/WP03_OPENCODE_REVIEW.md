# WP03 independent review of OpenCode AP01–AP18

**Review date:** 2027-01-01. **Working tree:** `N:/Horde Studio/app`, `integration/upstream-20.0.2-wp03`, HEAD `5f7dd5a`, application `18.3.6`. **Scope:** read-only review and isolated tests; this report is the only retained change. No integration, release, migration, assignment, or test correction was performed.

**AP19 correction (2027-01-01):** The original PP09 finding confused absence from the *new-file* assignment store with absence from the test branch. All 14 named scripts are already tracked in `origin/test`; `sync-branches.py assign` correctly refuses new assignments for tracked files. The AP09/AP16 findings below have been corrected. This annotation concerns the original review snapshot; AP19 implementation changes are recorded separately.

## 1. Summary and overall assessment

The engine gate was independently rerun and **passed 153/153, exit 0** (`node scripts/check-engine.js`). The complete Phase 3.4 survival browser test independently **passed, exit 0**, including household 1/7/30 days, four additional supply/school cases, Health Check UI, and cancellation (`worlds/tests/phase34_survival_browser.test.js`). Chat release passed **24/24**, session isolation **21/21**, and the meter/memory audit completed. The appearance audit passed from an isolated copy differing only in screenshot destination. The eight public archives, loader non-overwrite behavior, and Ren bundle audits passed.

These are real improvements to test operability, but **WP03 is not functionally complete or ready for acceptance**. The full VH2 call-voice browser audit fails at the deliberately disabled VH2 call button (`virtual_humans/frontend/vh-workspace.js:284`); its microphone, Scribe, and hang-up tail was not reached. Scene Controls/action binding, NPC social/RPG, transport/swimming/live maps, and TinyBrain execution remain absent. The OpenCode changes are mostly test adaptations and documentation. No OpenCode-caused product regression was demonstrated, but the synthetic ElevenLabs provider lives in a production module and its fake transcription bypasses recording validation. The survival wait can silently accept an unfinished startup condition. These are review defects, even though the current tests pass.

**Attribution limit:** the safety manifest predates some changes but does not include `scratch/` or `worlds/tests/`. The OpenCode progress and handoff identify its work, and comparison against `origin/test` verifies the resulting test deltas. There is no independent per-edit provenance log, so some authorship remains uncertain. The safety manifest's `horde_mcp_bridge.py` differs by 59 additions and one deletion, whereas the handoff says OpenCode changed no product module except `elevenlabs.py`; this discrepancy cannot be attributed conclusively and must be resolved before acceptance.

## 2. AP01–AP18 assessment

Status describes the *package claim*, not full WP03 completion. Evidence is cited in the last column. Architecture, analysis, test force, preservation, requirements, documentation, traceability, and efficiency were considered; efficiency is limited to the recorded sequence, with no verified token or time ledger.

| AP | Status | Assessment and evidence |
| --- | --- | --- |
| 01 | VERIFIED | §10.25 records branch/version/safety and separates open blocks. No new productive change is claimed by this snapshot; `docs/integration/UPSTREAM_20_0_2_WP01_WP02.md:382`. |
| 02 | VERIFIED | Chat release 24/24 and later complete meter/memory and isolation gates independently passed. The earlier partial result was the mobile-navigation tail, not a confirmed product failure; `scratch/chat_release_browser_audit.js`, `scratch/chat_meters_memory_browser_audit.js`, `scratch/chat_session_isolation_browser_audit.js`. |
| 03 | PARTIAL | Syntax/architecture preparation and two stub fixes are sound in the tested contracts; the initial 86/153 was not a completed gate. `scripts/check-architecture.js` exits 0 while reporting 17 new errors/27 reviews, so its exit code alone is weak evidence. |
| 04 | PARTIAL | Appearance work was initially blocked by a test fixture at 360 px; AP13 fixed navigation. Its initial diagnosis and cross-workspace review were incomplete; `scratch/wp03_appearance_browser_audit.js`, `assets/style.css` sidebar rule. |
| 05 | VERIFIED | Ren has 37 runtime files, 35 distinct media references, a pending fitting sheet, and passed the isolated fresh-life browser audit; `scratch/wp03_ren_media_audit.py`, `scratch/wp03_ren_bundle_browser_audit.js`. Publication rights remain separate and unproved. |
| 06 | PARTIAL | An offline fake enables voice-library/design/playback probes, but it is embedded in `virtual_humans/backend/elevenlabs.py`, and the complete VH2 call audit remains blocked. Fake transcription accepts invalid audio. |
| 07 | VERIFIED | Eight archives parse and the browser loader preserves edited and deleted user Worlds; `scratch/wp03_public_worlds_test.js`, `scratch/wp03_world_loader_browser_audit.js`. Content fusion for Bellwether/Policy Panic remains open. |
| 08 | PARTIAL | `docs/integration/WP03_CODEX_PREP.md` names owners and conflicts but is preparation, not implemented architecture. Its claim that narration context is missing needs updating against the existing `worlds/narration.js`; no call from the turn owner was found. |
| 09 | PARTIAL | The 137 `main` / 31 `test` count is a documented split of collapsed status entries, not an assignment count. The 14 scripts are already tracked in `origin/test`; genuinely new files require separate assignment. |
| 10 | PARTIAL | Handoff correctly says WP03 is incomplete but contains stale next-step text after AP12/13/18. The 86/153 intermediate result must not be used as final evidence; `docs/integration/WP03_OPENCODE_HANDOFF.md`. |
| 11 | PARTIAL | Lexer correction separates `question()` and `beliefLocation`; four archive audits retain assertions. It raised the gate to the recorded 152/153, but the 67-failure causal account lacks a per-suite before/after record; `scratch/app_source.js` and four audit diffs. |
| 12 | VERIFIED | Full meter/memory audit independently passed all four stages, including mobile navigation, memory scopes, library search, and prompt recall; `scratch/chat_meters_memory_browser_audit.js`. |
| 13 | VERIFIED | At 360 px the collapsed sidebar is expanded through `#more-navigation`; the full appearance browser audit then passes. The observed failure was a stale fixture; `scratch/wp03_appearance_browser_audit.js`, `assets/style.css`, `index.html`. |
| 14 | BLOCKED | Fake voice pagination, three previews, create and MP3 responses work, but the full audit reproducibly exits 1 on disabled `#companion-call-btn`. The remaining VH2 call stages cannot be claimed; `scratch/vh_call_voice_wp03_browser_audit.js:103`, `virtual_humans/frontend/vh-workspace.js:284`. |
| 15 | PARTIAL | Full survival passes independently, but the added startup wait uses only two equal snapshots 1.5 s apart and suppresses a 120 s background-completion timeout with `.catch(() => {})`. It can weaken the startup precondition; `worlds/tests/phase34_survival_browser.test.js:19-40`. |
| 16 | VERIFIED | The 14 scripts are development/repair fixtures and are already tracked in `origin/test`; the local assignment store applies only to new files. `docs/architecture/app-modularization/TEST_CATALOG.csv:520-532`, `git ls-tree origin/test`. |
| 17 | PARTIAL | The 152/153 self-check is an intermediate milestone. Handoff/progress retain stale “next step” entries after later work; `docs/integration/WP03_OPENCODE_PROGRESS.md`, `WP03_OPENCODE_HANDOFF.md`. |
| 18 | VERIFIED | `sandbox_world_audit` uses a freshly parsed Vaelora archive and the same eight test bodies/assertions; independent gate passes 153/153. This verifies test continuity for those eight assertions, not full upstream feature integration; `scratch/sandbox_world_audit.js`. |

Criteria ledger: **C** correctness, **A** architecture fit, **F** failure analysis, **T** test force, **P** preservation, **R** project rules, **D** documentation, **N** decision traceability, **E** measurable efficiency. `V` = VERIFIED, `P` = PARTIAL, `D` = DEFECT, `B` = BLOCKED, `I` = NOT_IMPLEMENTED. `B` in the efficiency column means there is no reliable token/time ledger, not that the work was inefficient. Documentary packages have `B` for code correctness when they introduce no executable change. The path-specific explanations above and the PP sections below explain each non-green judgment.

| AP | C | A | F | T | P | R | D | N | E |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 01 | B | V | V | B | V | V | V | V | B |
| 02 | V | V | P | V | V | V | P | V | B |
| 03 | P | V | P | P | P | V | P | P | B |
| 04 | P | V | P | P | V | V | P | P | B |
| 05 | V | V | V | V | V | V | V | V | B |
| 06 | P | D | P | P | P | P | P | P | B |
| 07 | V | V | V | V | V | V | V | V | B |
| 08 | B | P | V | B | V | V | P | P | B |
| 09 | P | V | P | P | V | P | P | P | B |
| 10 | B | P | P | P | V | V | P | P | B |
| 11 | P | P | P | P | V | V | P | P | B |
| 12 | V | V | V | V | V | V | V | V | B |
| 13 | V | V | V | V | V | V | V | V | B |
| 14 | P | D | V | P | P | P | P | V | B |
| 15 | P | P | V | P | P | P | P | V | B |
| 16 | V | V | V | V | V | V | P | V | B |
| 17 | B | P | P | P | V | V | P | P | B |
| 18 | V | V | V | V | V | V | V | V | B |

## 3. PP01 — change inventory and provenance

`git status --porcelain=v1 -uall` before this report showed **55 tracked modifications and 155 untracked files** (210 physical entries). The usual collapsed status reported 55 modified plus 113 untracked entries (168). Neither count includes ignored `scratch/` and `worlds/tests/` changes. A full status-path snapshot is appended below; it distinguishes `M` and `??` but does not assert authorship.

The local safety manifest has 104 SHA-256 entries. Current hashes match 102; the changed paths are `docs/integration/UPSTREAM_20_0_2_WP01_WP02.md` and `horde_mcp_bridge.py`. The first has the expected §10.25–10.27 additions. The bridge delta adds static routes, Comfy diagnostics, and the optional ElevenLabs route. The handoff attributes only the fake provider to OpenCode as product code; without an edit ledger, the bridge delta is **unattributed**, not safely ascribed to OpenCode or a user. The manifest does not prove that the other 106 current untracked files were unchanged, because many were never captured. Existing tracked Chat, World, VH2, and UI modifications relative to HEAD are primarily pre-existing Codex integration according to §§10.3–10.24, but individual later edits cannot be excluded from this snapshot alone.

The OpenCode-attributed set from its progress/handoff, checked against `origin/test` where available, is:

| Group | Paths and observed change |
| --- | --- |
| Lexer | `scratch/app_source.js`: keyword-aware regex recognition in `matchStatementEnd` and `matchSpan` (18 added/10 removed lines). |
| Old test stubs | `scratch/context_controls_audit.js`: DOM dataset/min and current budget contract; `scratch/theme_module_audit.js`: `getElementById` stub. |
| Archive audit migration | `scratch/engine_audit.js`, `movement_hierarchy_audit.js`, `living_world_audit.js`: Aldenmere archive; `included_human_audit.js`: Aslyn lookup from the now two-entry catalog. |
| Sandbox | `scratch/sandbox_world_audit.js`: remove deleted generator dependency, parse fresh Vaelora archive per `world()` and normalize. |
| Browser fixture changes | `scratch/wp03_appearance_browser_audit.js`: expand mobile navigation; `scratch/vh_call_voice_wp03_browser_audit.js`: synthetic Bridge/fake-provider path; `worlds/tests/phase34_survival_browser.test.js`: timer stop/startup wait. These first two audits have no `origin/test` baseline, so their pre-OpenCode exact text is not independently recoverable here. |
| Production test helper | `virtual_humans/backend/elevenlabs.py`: `HORDE_ELEVENLABS_FAKE=1`, fake voices/design/create/speech/transcribe. This file is untracked on this branch and absent from the safety manifest; attribution rests on the handoff and source. |
| Documentation | `docs/integration/WP03_OPENCODE_PROGRESS.md`, `WP03_OPENCODE_HANDOFF.md`, `WP03_CODEX_PREP.md`, and §10.25–10.27 of `UPSTREAM_20_0_2_WP01_WP02.md`. |

The four archived-world audit changes mostly replace fixture sourcing without changing their assertions. The `included_human_audit` assertion changes from **exactly one** catalog entry to **at least one** and then resolves Aslyn by name/path. This is sensible for adding Ren, but the original exact cardinality assertion was removed; the separate Ren media audit now checks exactly two. This is a changed test contract, not literal preservation. No evidence shows that OpenCode overwrote a previously captured implementation, but the incomplete safety coverage prevents a universal no-overwrite claim.

## 4. PP02–PP03 — engine and audit integrity

Independent command: `node scripts/check-engine.js` from the shared tree. Result: **153/153, exit 0**. The gate's suite list and runner in `scripts/check-engine.js` are unchanged in text from `origin/test`; the gate first checks syntax and then runs 153 `scratch/*` suites. The single `sandbox_world_audit` suite independently reports all eight test cases. The earlier 86/153 and 152/153 figures are OpenCode's logged milestones, not independently replayed historical tree states.

The old extractor from `origin/test` captures `question()` as a 3,647-character span containing six `beliefLocation` mentions; the current extractor captures it as a 90-character function and `beliefLocation` as a separate 131-character function (`scratch/app_source.js`, `worlds/npc-beliefs.js`). This directly confirms the `return /…/` lexer failure and plausible common cause for many previously failed suites. It does **not** independently prove that every one of the 67 original failures had this sole cause: no complete original failure ledger or exact intermediate snapshot was available. The lexer retains a heuristic `lastWord` state after regex/string branches, so other regex/division contexts need focused regression coverage before treating it as a general JavaScript lexer. No current false extraction or test bypass was demonstrated by the full gate.

The Vaelora migration preserves all eight original `test(...)` blocks and assertions against breadth/population, peasant versus sovereign, template immutability, hand-authored lives, preview accumulation, 720-turn bounds, persistent conflict, and society prompt. `world()` now reads a new JSON object each time and applies `normalizeWorldSandboxConfig`; this avoids shared fixture mutations. Source is the shipped archive instead of the deleted JS generator, which is an intentional change in test input. The two stubs were aligned with current owner contracts, but the `context_controls` max/step expectations changed, so their evidentiary scope is not identical to the old test. The browser and survival fixtures also change preconditions; unchanged assertions alone would not have established preservation.

## 5. PP04–PP05 — Chat and appearance

Independent browser commands/results:

| Audit | Result |
| --- | --- |
| `scratch/chat_release_browser_audit.js` | 24/24, exit 0: streaming SSE termination, JSON fallback, provider errors, deadlines, draft recovery, reroll, storage transaction and navigation provenance. |
| `scratch/chat_session_isolation_browser_audit.js` | 21/21, exit 0: new/shared/forked memory, persona ownership and reload, drafts, deletion and attachments. |
| `scratch/chat_meters_memory_browser_audit.js` | All four stages, exit 0: meter evidence/take order, recovery, mobile controls, memory editing/pinning/search, navigation, library/world/room search and prompt recall. |
| Temporary copy of `scratch/wp03_appearance_browser_audit.js` | Exit 0: Classic default, Immersive persistence, Dark/Light/System/Custom, focus loop/Escape, mobile dialog, legacy palette migration, unchanged Chat/World JSON. Only screenshot destination was changed to avoid overwriting the existing screenshot. |

The Appearance fixture first clicked `#customize-modal-btn` at 360 px while `assets/style.css` collapses the sidebar below 900 px. The corrected test expands `#more-navigation` and reaches the same button. This specific failure is a stale fixture, not a demonstrated product defect. The automated test does not constitute a full visual and keyboard review across every workspace, so the broader responsive acceptance remains open. Local Chat streaming/timeout changes are exercised by the release audit; there was no new OpenCode product edit in these areas in the handoff.

## 6. PP06 — ElevenLabs and VH2

`virtual_humans/backend/elevenlabs.py:139-185` branches to `_fake_response` only when the process environment has exactly `HORDE_ELEVENLABS_FAKE=1`; an in-process network trap confirmed no `urllib.request.build_opener` call for fake voices, pagination, three previews, create, speech, or transcription. The synthetic MP3 is 16,680 bytes of repeated MPEG frame-shaped bytes and passes the module's `_mp3` header check. The existing offline credential test passed with `PYTHONPATH=.`. Bridge `/api/tts/elevenlabs` remains loopback/localhost restricted, and the fake does not change the normal branch when the variable is unset. `saveKey` and `forgetKey` still write the Bridge credential store even in fake mode; tests must use an isolated `HORDE_CONFIG_DIR` and synthetic keys. A process launched with the environment variable in ordinary local operation would silently receive fake provider results. Fake `transcribe` accepts even an invalid recording, because it bypasses `_transcribe` validation. These are reasons to move the fake to a test fixture or make it explicitly test-only before release; no implementation was made here.

The copied full call-voice audit used its own screenshot directory and isolated config; it returned voice responses then exited **1** on `locator('#companion-call-btn').click()` at line 103. The DOM reports `disabled`, `data-vh-unsupported=true`, title “Not supported in VH2 yet.” `virtual_humans/frontend/vh-workspace.js:284` deliberately disables Call/Reroll/Fork for VH2 links. This is a missing call-state integration, not an ElevenLabs API failure. Required work is to define VH2 call identity/lifecycle and transactional messages in the existing VH2 backend, connect the frontend call controller through the existing composition/Bridge ports, preserve mic/stream/hang-up cleanup and provider opt-in, then rerun the blocked tail. There was no paid API traffic.

## 7. PP07 — survival and fixture integrity

The reviewer started `horde_mcp_bridge.py` on 127.0.0.1:43127 with a unique `HORDE_CONFIG_DIR`, `HORDE_KOKORO_TTS_DISABLED=1`, and no ElevenLabs key. Port 43127 was free beforehand and afterward; the Bridge process and reviewer-created config directory were removed. The complete unchanged `worlds/tests/phase34_survival_browser.test.js` executed against it and exited **0**: household 1 day (4 supply uses), 7 days (43), 30 days (189); missing 7 days, alternative 1 day, finite 7 days, school 7 days; Health Check static/dynamic UI; cancelled 30-day simulation without active World mutation. The test checks authored input, active World state, and persisted Worlds before/after each probe.

The added wait avoids an observed startup-seeding race (documented 0→10 `worldInstances`), but its first loop accepts two matching snapshots after only 1.5 s and does not assert that the 120 s deadline was met. The subsequent background-completion wait suppresses timeout via `.catch(() => {})`. Thus a currently stable but incomplete startup could be accepted. The simulation assertions remain present and did run in this review, so no simulation result was hidden in this run; the fixture precondition still needs a fail-closed check before it is relied on for release acceptance. Stopping agency/always-on timers removes background mutation from this isolated simulation test and narrows coverage of concurrent operation.

## 8. PP08 — public Worlds and Ren

`scratch/wp03_public_worlds_test.js` passed all eight manifest archives, unique IDs, start places and exit targets. `scratch/wp03_world_loader_browser_audit.js` passed actual app loading plus preservation of an edited World and an intentionally deleted included World. `scratch/wp03_ren_media_audit.py` passed 37 runtime files, 35 media references, JPEG/MP4 signatures, catalog order Aslyn/Ren, pending/manual-review fitting sheet, disabled always-on/initiative/social posting, and **prospective staging only**. Its first sandboxed stage failed on a temporary directory permission; the elevated rerun passed, and the first reviewer-created directory was removed. `scratch/wp03_ren_bundle_browser_audit.js` passed opening message, 29 references (28 approved, one pending), 15 places, seven posts, two clips and meal cost.

Bellwether's local archive has 299 places and contains neither `bw_pool_lanes` nor `bw_lake_shallows`. Policy Panic's local archive has 23 places and none of the six searched new object labels from §10.24. Thus those upstream additions were not accidentally activated. Vaelora's richer local definition was kept (§10.24). Final Portable inclusion is unproved because `scripts/portable-package.py` obtains a committed-main allowlist and no commit/ZIP was made. Ren's local incorporation is authorized; redistribution/publication rights remain unverified and are a separate release gate.

## 9. PP09 — repository classification

`docs/architecture/app-modularization/TEST_CATALOG.csv:520-532` labels the 14 formerly unclear scripts as helper/fixture, not independent tests. Source inspection confirms bundle builders/overlays, a handbook builder, conversation evaluation, eight Aslyn JSON overlays, and two one-off repair scripts. They are development/test assets, not static runtime imports; the repair scripts can act on explicitly supplied copies or loopback targets and must not enter a portable runtime. The claim `main 137 / test 31` is a documented split of the collapsed 168-entry status, not an assignment count. The first review incorrectly called the 14 scripts unassigned because they were absent from `N:/Horde Studio/.branch-assignments.json`. A subsequent `git ls-tree origin/test` check confirms all 14 are already tracked on `test`; the assignment store is only for paths new to both branches. Of 155 expanded untracked files in the original snapshot, 101 were already tracked in `origin/test` and 54 were new to both branches (two already assigned `main`, 52 without assignments before AP19). No assignment was changed during the original review. A prospective Ren staging result is not proof of final committed-main Portable contents; `assets/readme/v20/ren.jpg` is documentation art outside the runtime tree.

The catalog is historical evidence for file purpose, not a current results ledger: its `scripts/check-engine.js` row still says 131/131 while the current runner has 153 suites. `scripts/portable-package.py` excludes `scratch`, `.env`, `.tts`, database files and logs, and stages only committed `HEAD` runtime-tree paths. This supports private-data and temporary-artifact separation structurally; no final archive was built or inspected. Other TTS selection is in separate Bridge paths; the ElevenLabs fake branch does not alter `selected_tts_provider()`, but existing TTS providers were not given a fresh end-to-end browser regression in this review.

## 10. PP10 — actual remaining integration

| Block | Current verified state | Remaining functional work / owner |
| --- | --- | --- |
| Living Worlds | `worlds/npc-beliefs.js`, `player-view.js`, `perception.js` exist and are loaded; Player View has calls from `worlds/app/play-ui.js`, `messages-ui.js`, and `session-state.js`. `worlds/narration.js` exists/loads but no `HordeWorldNarration.*` caller was found. | `worlds/app/scene-controls.js` and `worlds/action-binding.js` are absent. Bind direct and multi-step actions to one `worlds/app/turn/controller.js` validation/effect/commit path, with knowledge provenance and receipt/rollback tests. |
| NPC Social/RPG | Local `advanceNpcGoals` and the activity register run in `worlds/app/npc-simulation.js`; beliefs are integrated. | `worlds/npc-social.js` and `rpg-simulation.js` are absent. Adapt proposals into the existing goal/activity owner with no second social clock, selector, or minute consumption. |
| Transport/swimming | Existing authored exits/travel, Needs/Health/Activity owners remain. | `worlds/transport.js`, `swimming.js`, `encounters.js`, `assets/worlds/room-plan.js` and `room-map.js` are absent. Add vehicle/route/map projections through existing travel/world-clock and rework swim ability/exhaustion through Needs/Health/Activity before enabling Bellwether water. |
| TinyBrain 3 | Model hash/license/CPU observation is documented in §10.21; no local runtime model/worker or enabled Labs entry was found. | Keep optional and disabled by default; pin model/hash/license, verify CPU budget, ground interpretations in the sole turn transaction, and fall back for German `none` results. |
| VH2 | Photo-intent grammar and separate budgets, reference precedence, optional Bridge voice route, and Call Voice UI are partially integrated. `vh2_dialogue.py` uses a SAVEPOINT. | Finish photo-prompt fusion and transaction gates; integrate call state and life context with the existing VH2 backend/worker, preserving call IDs and rollback; complete blocked mic/Scribe/cleanup audit. |
| Public contents | Eight archives and Ren local bundle pass their targeted gates. | Fuse Bellwether water only after travel/swimming and Policy Panic objects only after action/effect integration; recheck Vaelora authored content and resolve Ren publication rights separately. |

`node scripts/check-architecture.js` exited 0 but reported 279 JS files, 192 scripts, two cycles, 17 new errors and 27 new reviews, mostly test-only unresolved paths in the shared dual-inventory tree. It is not a complete architecture acceptance gate. The 153/153 engine gate checks its listed suites, not absent upstream features.

## 11. Confirmed fixes, regressions, and unsupported claims

**Confirmed fixes:** regex after `return` no longer overruns `question()` into `beliefLocation`; old deleted JS World factories were replaced by archive reads; the two isolated stubs match current owner interfaces; mobile Appearance navigation reaches Customize; survival startup race no longer failed this full run. **No confirmed OpenCode-caused product regression** was observed. Review defects are fake-provider placement/validation and the fail-open survival wait; the assignment issue affected genuinely new files, not the 14 already tracked test scripts. The broader product changes in the dirty tree predate OpenCode according to the handoff, with the bridge attribution caveat above.

**Insufficiently supported:** all 67 old gate failures had one cause; no implementation was overwritten anywhere in the whole 210-file tree; the documented 137/31 split is saved in assignment state; a full VH2 Call Voice gate passes; appearance was reviewed visually/with keyboard across every workspace; a complete Portable package would contain exactly the intended files; Ren may be redistributed; WP03 integration is complete. These cannot be inferred from the passing gate.

**Test integrity verdict:** the eight Sandbox assertions are preserved; most archive audits preserve their checks. The Aslyn catalog cardinality changed, two stub expectations changed to current contracts, the Appearance precondition changed, and the survival startup/timer preconditions changed. Therefore OpenCode preserved the central Sandbox checks and recovered broad gate execution, but **did not preserve every original test requirement literally or prove unchanged overall test force**. The full VH2 call test is still blocked.

**Can be retained unchanged for the next integration pass:** the focused lexer fix and archive fixture migrations, including the eight Sandbox assertions; the mobile Appearance navigation fixture; the two stubs under the documented current contracts; the Ren and eight-archive content/loader checks; and the factual portions of the progress log and preparation matrix. This is a technical review finding, not approval to publish or commit. **Needs correction before acceptance:** the fake provider's placement and transcription validation, the survival startup wait and concurrent-operation coverage, assignments for genuinely new files, stale catalog/handoff results, the unexplained Bridge delta, the blocked VH2 call state, and the missing functional integration blocks in §10. The residual lexer heuristic deserves targeted coverage but has no demonstrated current regression.

## 12. Prioritized follow-up roadmap (not executed)

1. Correct review defects: move/guard synthetic ElevenLabs in test infrastructure, require valid fake transcription shape, make survival startup wait fail closed, reconcile bridge provenance, record repository assignments after owner review, and refresh stale handoff text.
2. Complete remaining WP03 architecture in dependency order: one Living Worlds action pipeline; NPC Social/RPG through goal/activity; transport/swimming/maps/encounters; disabled-by-default TinyBrain; VH2 photo/call/life; then Bellwether/Policy Panic content fusion.
3. Perform complete local acceptance, including full VH2 call tail, concurrent-operation survival, cross-workspace appearance, storage/turn regression, final Portable verification, and rights decision.
4. Secure a stable reference state.
5. Prepare repository publication and upstream handoff.
6. Conduct the joint database migration only under a separate authorized phase.
7. Complete the NPC Activity system under its separate scope.

**Muse Glimmer suitability:** suitable for bounded fixture repairs, local audits, inventory and preparatory documentation with independent review. This run's logged AP11–AP18 progression shows useful persistence and a valid final engine result, but premature “PASSED” labels for classification and fixture gates, fail-open waits, a fake in product code, and stale handoff text make it unsuitable as sole owner of comparable multi-owner integration or release acceptance. There is no verified token-use record; no token-efficiency number is inferred.

## Appendix A — complete physical working-tree status before this report

The following paths are a snapshot of Git's expanded status, not an attribution list. Ignored test changes are listed separately in §3. `M` is tracked modified; `??` is untracked. This appendix excludes this review file, which did not exist at capture time.


### Tracked modifications

- `M: .gitignore`
- `M: app.js`
- `M: assets/bundled/humans.json`
- `M: assets/style.css`
- `M: chat/application/impersonation.js`
- `M: chat/application/runtime.js`
- `M: chat/application/sessions.js`
- `M: chat/characters/editor-ui.js`
- `M: chat/library/library-ui.js`
- `M: chat/memory/continuity.js`
- `M: chat/memory/episodic.js`
- `M: chat/personas/personas.js`
- `M: chat/presentation/hud.js`
- `M: chat/presentation/macros-regex.js`
- `M: chat/presentation/thread-ui.js`
- `M: chat/rooms/rooms.js`
- `M: docs/development/MODULE_MAP.md`
- `M: docs/development/sync-branches.py`
- `M: horde_mcp_bridge.py`
- `M: index.html`
- `M: infrastructure/composition/chat.js`
- `M: infrastructure/composition/providers.js`
- `M: infrastructure/composition/shared.js`
- `M: infrastructure/multiplayer/application.js`
- `M: infrastructure/persistence/state.js`
- `M: infrastructure/providers/catalog.js`
- `M: infrastructure/transfer/full-backup.js`
- `M: ui/context-controls.js`
- `M: ui/memory-viewer.js`
- `M: ui/notifications.js`
- `M: ui/story-summary.js`
- `M: ui/theme.js`
- `M: virtual_humans/backend/vh2_dialogue.py`
- `M: virtual_humans/backend/vh2_media.py`
- `M: virtual_humans/backend/vh2_workers.py`
- `M: virtual_humans/composition/ui.js`
- `M: virtual_humans/frontend/companion-calls.js`
- `M: virtual_humans/frontend/companion-photo-service.js`
- `M: virtual_humans/frontend/vh2-horde-integration.js`
- `M: worlds/app/messages-ui.js`
- `M: worlds/app/play-ui.js`
- `M: worlds/app/session-state.js`
- `M: worlds/app/society.js`
- `M: worlds/app/turn/commit.js`
- `M: worlds/app/turn/controller.js`
- `M: worlds/app/turn/narration-guard.js`
- `M: worlds/app/world-agent.js`
- `M: worlds/bundled/Aldenmere.horde_world`
- `M: worlds/bundled/Bellwether 2005.horde_world`
- `M: worlds/bundled/Policy Panic at Bramble and Pike.horde_world`
- `M: worlds/bundled/Vaelora.horde_world`
- `M: worlds/bundled/manifest.json`
- `M: worlds/memory/episodic.js`
- `M: worlds/perception.js`
- `M: worlds/turn-context.js`

### Untracked files

- `??: assets/bundled/ren-v20/042876772273dd03436420ed.jpg`
- `??: assets/bundled/ren-v20/04a0c9387d0e810499320883.jpg`
- `??: assets/bundled/ren-v20/0eeed1d490736bf5ec0388cb.jpg`
- `??: assets/bundled/ren-v20/13934345c5d4183fbe15deeb.jpg`
- `??: assets/bundled/ren-v20/14087bb6292536bd3f024aa2.jpg`
- `??: assets/bundled/ren-v20/1b10b2e9e5ecc8970353cf30.jpg`
- `??: assets/bundled/ren-v20/1f6977f7a76e036458a3ec34.mp4`
- `??: assets/bundled/ren-v20/4c8f0e7e792b0aab4106d3d9.jpg`
- `??: assets/bundled/ren-v20/4d7da83cca5cc53bc03f255f.jpg`
- `??: assets/bundled/ren-v20/513a7e776b2a2fb739b0b06c.jpg`
- `??: assets/bundled/ren-v20/521b3bf88075ecd766d1d78a.jpg`
- `??: assets/bundled/ren-v20/533b3d3de15cffe2fd849a64.jpg`
- `??: assets/bundled/ren-v20/5d114bda09a728d3748bc91a.jpg`
- `??: assets/bundled/ren-v20/6887d1d931f3a2ea5926523a.jpg`
- `??: assets/bundled/ren-v20/68ec6ed9ff4c9530eb35ac83.jpg`
- `??: assets/bundled/ren-v20/6c83f6309d42e12213a25c74.jpg`
- `??: assets/bundled/ren-v20/71e8ae34216b472fc48992ae.jpg`
- `??: assets/bundled/ren-v20/8130f77e4138d97a535136ac.jpg`
- `??: assets/bundled/ren-v20/8b2d1430f83a03491b67cfec.jpg`
- `??: assets/bundled/ren-v20/8b35e633e9a3087c9e4781f7.mp4`
- `??: assets/bundled/ren-v20/8fa5bc67e9c50190b3e27598.jpg`
- `??: assets/bundled/ren-v20/93d2136ee6da6419576006aa.jpg`
- `??: assets/bundled/ren-v20/9d5038174770b6e7cace3175.jpg`
- `??: assets/bundled/ren-v20/a10e8959c90cba3a8bd66c7c.jpg`
- `??: assets/bundled/ren-v20/a695fc44080916d7246d59df.jpg`
- `??: assets/bundled/ren-v20/ad5c215301c3d9be8963609b.jpg`
- `??: assets/bundled/ren-v20/bcf70342b6d3946528d55f9b.jpg`
- `??: assets/bundled/ren-v20/bd3db4a557ebbef69c4ed4a4.jpg`
- `??: assets/bundled/ren-v20/be3f91456d8189d8cc1241cd.jpg`
- `??: assets/bundled/ren-v20/c3df208820a143de00509e36.jpg`
- `??: assets/bundled/ren-v20/c7fa775be53adea629be1797.jpg`
- `??: assets/bundled/ren-v20/ce7d789e6619a2028cf628ff.jpg`
- `??: assets/bundled/ren-v20/character.json`
- `??: assets/bundled/ren-v20/d319cbb02b8229d58c5d3305.jpg`
- `??: assets/bundled/ren-v20/e3c2daca2db0e7f4dea86f43.jpg`
- `??: assets/bundled/ren-v20/e8bca2af0af24491277c4bbc.jpg`
- `??: assets/bundled/ren-v20/inventory.json`
- `??: assets/readme/v20/ren.jpg`
- `??: docs/critical-engine-audit-2026-09-06.md`
- `??: docs/engine-integrity-implementation-2026-09-06.md`
- `??: docs/horde-support-validation-2026-10-10.json`
- `??: docs/integration/UPSTREAM_20_0_2_WP01_WP02.md`
- `??: docs/integration/UPSTREAM_20_0_2_WP03_FILE_INVENTORY.tsv`
- `??: docs/integration/WP03_CODEX_PREP.md`
- `??: docs/integration/WP03_OPENCODE_HANDOFF.md`
- `??: docs/integration/WP03_OPENCODE_PROGRESS.md`
- `??: docs/mcp-image-integration-audit-2026-09-08.md`
- `??: docs/vh-activities-and-reply-recovery-2026-09-07.md`
- `??: docs/vh-affect-transition-audit-results-2026-09-07.json`
- `??: docs/vh-attention-implementation-2026-09-07.md`
- `??: docs/vh-connected-life-2026-09-08.md`
- `??: docs/vh-connected-overhaul-verification-2026-09-07.md`
- `??: docs/vh-consolidated-audit-and-fix-plan-2026-09-07.md`
- `??: docs/vh-conversation-context-2026-09-08.md`
- `??: docs/vh-conversation-overhaul-2026-09-07.md`
- `??: docs/vh-conversation-prompt-audit-results-2026-09-07.json`
- `??: docs/vh-conversation-prompt-fixture-2026-09-07.json`
- `??: docs/vh-desire-context-audit-2026-09-08.md`
- `??: docs/vh-dialogue-audit-2026-09-08.md`
- `??: docs/vh-feedback-rework-20260920.md`
- `??: docs/vh-immersion-followthrough-2026-09-08.md`
- `??: docs/vh-life-sim-audit-results-2026-09-07.json`
- `??: docs/vh-life-simulation-audit-2026-09-07.md`
- `??: docs/vh-motives-and-actions-2026-09-08.md`
- `??: docs/vh-openrouteservice-2026-09-08.md`
- `??: docs/vh-photo-life-continuity-2026-09-08.md`
- `??: docs/vh-photo-prompt-audit-2026-09-08.md`
- `??: docs/vh-procedural-day-milestone-2026-09-08.md`
- `??: docs/vh-project-learning-2026-09-08.md`
- `??: docs/vh-real-places-2026-09-08.md`
- `??: docs/vh-relationship-grounding-2026-09-08.md`
- `??: docs/vh-social-agency-audit-2026-09-08.md`
- `??: docs/vh2/ai-builder-audit-20260920/stress-results.json`
- `??: docs/vh2/aslyn-place-reference-research.md`
- `??: docs/vh2/complete-life-builder-20260912.md`
- `??: docs/vh2/complex-100-day-e2e-20260920/README.md`
- `??: docs/vh2/complex-100-day-e2e-20260920/results.json`
- `??: docs/vh2/conversation-quality-20260910/review.md`
- `??: docs/vh2/coordinate-save-audit-20260912.md`
- `??: docs/vh2/creation-ux-20260920/accessibility-results.json`
- `??: docs/vh2/creation-ux-gate-20260920/report.json`
- `??: docs/vh2/feedback-fixes-20260920.md`
- `??: docs/vh2/guided-setup-20260910/results.json`
- `??: docs/vh2/image-reference-patch-20260915.md`
- `??: docs/vh2/independent-ux-audit-20260920/AUDIT.md`
- `??: docs/vh2/master-ux-20260910/results.json`
- `??: docs/vh2/page-builder-20260920/README.md`
- `??: docs/vh2/page-builder-20260920/browser-results.json`
- `??: docs/vh2/procedural-realism-audit-20260912.md`
- `??: docs/vh2/realism-delivery-20260912.md`
- `??: docs/vh2/realism-plan-20260912.md`
- `??: docs/vh2/realism-ux-audit-20260912.md`
- `??: docs/vh2/shared-calendar-and-daily-life-20260912.md`
- `??: docs/vh2/social-profile-repair-20260913.md`
- `??: docs/vh2/social-simulation-audit-20260912.md`
- `??: docs/vh2/social-simulation-implementation-20260912.md`
- `??: docs/vh2/source-layout-20260920/README.md`
- `??: docs/vh2/text-budgets-20260920.md`
- `??: docs/vh2/v18-calendar-age-audit.md`
- `??: docs/vh2/v18-conversation-audit.md`
- `??: docs/vh2/v18-package-integrity-audit.md`
- `??: docs/vh2/v18-release-privacy-audit.md`
- `??: docs/vh2/v18-simulation-comparison.md`
- `??: docs/vh2/yandere-opening-audit-20260920/report.json`
- `??: docs/world-local-model-benchmark-2026-10-26.md`
- `??: scripts/apply-bundled-location-overlay.py`
- `??: scripts/aslyn-v18-calendar.json`
- `??: scripts/aslyn-v18-conversation.json`
- `??: scripts/aslyn-v18-feed-overlay.json`
- `??: scripts/aslyn-v18-location-overlay.json`
- `??: scripts/aslyn-v18-profile-overlay.json`
- `??: scripts/aslyn-v18-reference-overlay.json`
- `??: scripts/aslyn-v18-route-overlay.json`
- `??: scripts/aslyn-v18-setup-baseline.json`
- `??: scripts/build-bundled-human.py`
- `??: scripts/build-html-handbook.py`
- `??: scripts/check-architecture.js`
- `??: scripts/check-vh-ux.py`
- `??: scripts/check-vh2-self-host-browser.js`
- `??: scripts/check-vh2-self-host.py`
- `??: scripts/check-vh2.py`
- `??: scripts/check-worlds-browser.js`
- `??: scripts/evaluate-vh-conversation.py`
- `??: scripts/repair-aslyn-life-20260912.py`
- `??: scripts/repair-aslyn-v18-setup.py`
- `??: scripts/test_tts_disable_during_speech.py`
- `??: scripts/test_tts_kokoro_editor.js`
- `??: scripts/test_tts_local_ui.js`
- `??: scripts/test_tts_ming_editor.js`
- `??: scripts/test_tts_ming_reference_editor.js`
- `??: scripts/test_tts_npc_ui.js`
- `??: scripts/test_tts_profile_reload.js`
- `??: scripts/test_tts_tiny_triton.py`
- `??: scripts/test_tts_ui.js`
- `??: scripts/test_tts_world_audio_cleanup.py`
- `??: scripts/test_tts_world_audio_scope.js`
- `??: ui/appearance.css`
- `??: virtual_humans/backend/elevenlabs.py`
- `??: virtual_humans/backend/vh2_photo_intent.py`
- `??: virtual_humans/frontend/call-voice.js`
- `??: worlds/LINKED_WORLD_ACTIONS_IMPLEMENTATION.md`
- `??: worlds/NPC_BASIC_NEEDS_IMPLEMENTATION.md`
- `??: worlds/NPC_BASIC_NEEDS_VERIFICATION.md`
- `??: worlds/NPC_HEALTH_IMPLEMENTATION.md`
- `??: worlds/NPC_HEALTH_VERIFICATION.md`
- `??: worlds/NPC_PERSONALITY_PHASE4_REPORT.md`
- `??: worlds/PHASE_4_1_BASELINE.md`
- `??: worlds/PHASE_4_1_DEVELOPMENT_REPORT.md`
- `??: worlds/bundled/Cedar Station.horde_world`
- `??: worlds/bundled/Heron Lake.horde_world`
- `??: worlds/bundled/Linnet Reach.horde_world`
- `??: worlds/bundled/Stillwater.horde_world`
- `??: worlds/narration.js`
- `??: worlds/npc-beliefs.js`
- `??: worlds/player-view.js`
