# WP03 OpenCode Handoff to Codex

Date: 2027-01-01. Branch: `integration/upstream-20.0.2-wp03`, HEAD `5f7dd5a`, app `18.3.6`.
Working tree intentionally dirty (168 entries). No commits, pushes, merges, fetches, Phase 3.5, or paid API calls.
Local safety copy: `N:/Horde Studio/wp03-local-safety-20270101/` (104 entries, SHA-256).
Progress log: `docs/integration/WP03_OPENCODE_PROGRESS.md`. Prep: `docs/integration/WP03_CODEX_PREP.md`.
Status: WP03 is **not** complete or acceptance-ready. AP08 prep done; architecture integrations remain.

## Completed in this run

- AP01 PASSED: §10.25 status snapshot in `UPSTREAM_20_0_2_WP01_WP02.md`.
- AP05 PASSED: Ren re-verified (37 files, media audit PASS).
- AP07 PASSED: all 8 world archives PASS.
- AP08 PASSED (prep only): `WP03_CODEX_PREP.md`.
- Fixes: `scratch/context_controls_audit.js` + `scratch/theme_module_audit.js` stale stubs aligned to local contracts (both PASS); synthetic ElevenLabs fake provider added (`HORDE_ELEVENLABS_FAKE=1`, `virtual_humans/backend/elevenlabs.py`).

## Blocked / partial (updated AP11–AP16)

- AP02 PASSED (AP12): meter audit re-run exit 0, all stages incl. navigation, multiplayer jump, search.
- AP03 PASSED (AP11): `check-engine` 152/153 after extractor-lexer fix and archive-audit migration; only `sandbox_world_audit` remains (pre-existing HEAD breakage).
- AP03 BLOCKED: composition `node --check` + bridge `py_compile` PASS, architecture check exit 0; full `check-engine` 86/153 PASS (67 pre-existing FAILs, unrelated areas).
- AP04 PASSED (AP13): failure was a stale mobile fixture; audit now clicks `#more-navigation` first. Full audit PASS.
- AP06 BLOCKED (AP14): fake ElevenLabs provider extended; full call-voice audit passes dialog/design/create/playback, then blocks at call start — `#companion-call-btn` is deliberately disabled for VH2 links (`vh-workspace.js:284`). Mic/Scribe/hang-up stages unreachable until Codex integrates VH2 call state.
- AP09 PASSED (AP16): all 14 `scripts/` classified `test` (dev helpers/fixtures). Total: main 137 / test 31.
- AP15 PASSED: bridge fixture restored (isolated `HORDE_CONFIG_DIR`, stopped after run); 30d failure was post-startup seeding populating `worldInstances` during the run — test now waits for seeding stability. Full survival test PASS (1/7/30d + Health Check UI + abort). No simulation change.
- AP17 PASSED: final self-check, `check-engine` 152/153. WP03 remains not acceptance-ready only for the Codex architecture items below plus `sandbox_world_audit` archive migration and VH2 call state.
- AP18 PASSED: `sandbox_world_audit` migrated to the `Vaelora.horde_world` archive (fresh parse per call, all 8 tests/assertions unchanged). Single audit PASS; full `check-engine` **153/153, exit 0**.

## Tests actually executed this run

| Test | Result |
| --- | --- |
| `scratch/chat_release_browser_audit.js` | PASS 24/24 |
| `node --check` composition/providers/transfer + all tracked modified `.js` | PASS (`.py` flagged only by misapplied node check; `py_compile` PASS) |
| `python -m py_compile` bridge, storage, tts, elevenlabs | PASS |
| `scripts/check-architecture.js` | exit 0 (REVIEW notes only) |
| `scratch/context_controls_audit.js`, `scratch/theme_module_audit.js` | PASS after stub fixes |
| `scratch/wp03_public_worlds_test.js` | PASS 8/8 |
| `scratch/wp03_ren_media_audit.py` | PASS |
| ElevenLabs fake provider + `scratch/wp03_elevenlabs_test.py` | PASS |
| `scripts/check-engine.js` | 86/153 PASS, 67 FAIL (pre-existing, logged) |
| `scratch/wp03_appearance_browser_audit.js` | FAIL: `#customize-modal-btn` not visible |
| `worlds/tests/phase34_survival_browser.test.js` | FAIL: fixture server not started (127.0.0.1:43127) |

Inherited (not re-run, no relevant change): chat isolation 21/21, meter/memory stages, turn resolve-first/atomic persistence, world loader browser, Ren browser, appearance dialog gates (§10.7/10.17–10.23).

## Changed files this run

`docs/integration/WP03_OPENCODE_PROGRESS.md` (new), `WP03_CODEX_PREP.md` (new), `WP03_OPENCODE_HANDOFF.md` (new),
`UPSTREAM_20_0_2_WP01_WP02.md` (§10.25–10.26), `virtual_humans/backend/elevenlabs.py` (fake provider),
`scratch/context_controls_audit.js`, `scratch/theme_module_audit.js` (test stubs).

## Changed files AP11–AP17

`scratch/app_source.js` (lexer regex fix), `scratch/{engine,movement_hierarchy,living_world,included_human}_audit.js`
(archive migration), `scratch/{wp03_appearance_browser_audit,vh_call_voice_wp03_browser_audit}.js` (fixtures),
`worlds/tests/phase34_survival_browser.test.js` (seeding/timer isolation), `virtual_humans/backend/elevenlabs.py`
(fake pagination/previews/MP3 frames), plus progress/handoff/matrix updates. No product code changed in AP11–AP17 except the fake-provider test helper in `elevenlabs.py`.

## Remaining for Codex (see WP03_CODEX_PREP.md)

1. Living Worlds: Scene Controls + Action Binding into the single commit pipeline; multi-step actions.
2. NPC Social/RPG: adapter into `advanceNpcGoals`/activity register (no double minute).
3. Transport/swimming: Needs/Health/Activity rework; then Bellwether water routes + Policy Panic objects.
4. TinyBrain 3: Labs, disabled by default, German abstention fallback.
5. VH2: photo-prompt fusion completion, call/life-context gates, full call-voice browser gate (use fake provider).
6. Appearance: sidebar visibility regression, cross-workspace/mobile/keyboard review.
7. Chat: meter-audit navigation tail (`#more-navigation`).
8. Ren publication rights; final portable verification after an authorized main commit. (Engine gate now 153/153; `sandbox_world_audit` migrated in AP18.)

## Next concrete step

Fix sidebar visibility for `#customize-modal-btn` (AP04) and re-run `wp03_appearance_browser_audit.js`; then AP02 meter-audit tail. Do not start Phase 3.5, database migration, or release packaging.
