# AP26 — Acceptance after AP23–AP25 (2027-01-02)

Branch: `integration/upstream-20.0.2-wp03`, app version `18.3.6`.
No commits, pushes, merges, version change, portable ZIP, database migration,
Phase 3.5, or paid API calls. `scratch/database-audit/` untouched.
Package docs: `WP03_AP23_TINYBRAIN3.md`, `WP03_AP24_VH2.md`,
`WP03_AP25_PUBLIC_WORLDS.md`.

## Acceptance evidence

Engine tests passing alone was not treated as functional integration:
every package below has a browser or real-bridge result in addition to
unit/audit results.

| Area | Evidence | Result |
| --- | --- | --- |
| Engine gate (full) | `node scripts/check-engine.js` (160 suites, incl. new `tinybrain3_audit`, `labs_cognition_audit`) | **160/160, exit 0** |
| TinyBrain 3 | `scratch/tinybrain3_audit.js` (real scratch engine, pinned hash, German abstention); `scratch/ap23_labs_browser_smoke.js` (real browser: radio, not-distributed panel, enable blocked) | PASS / PASS |
| VH2 calls | `scratch/vh_call_voice_wp03_browser_audit.js` (isolated fixture, fake mic: design/create/playback, VH2 call, Scribe draft, hang-up, VH1 legacy, mute) | **PASS** |
| VH2 photo/life | `vh2_photo_intent_wp03_test.py`, `vh_photo_pipeline_audit.js`, `vh2_calls_audit.py`, `wp03_elevenlabs_test.py` (offline) | PASS |
| Worlds play | `worlds/tests/scene_controls_browser.test.js` (real turn/receipt path); `world_mobile_play_browser_audit.js` (390px/320px) | PASS |
| Survival / persistence | `scratch/wp03_survival_bridge_runner.py` full run (1/7/30 days, Health Check UI, abort, real bridge) | **PASS** |
| Public worlds | `wp03_public_worlds_test.js` 8/8; `wp03_world_loader_browser_audit.js` fresh profile, non-overwrite | PASS |
| Chat / Appearance | `chat_release_browser_audit.js` 24/24; `wp03_appearance_browser_audit.js` | PASS |
| Labs cognition | `scratch/labs_cognition_audit.js` (stale post-modularization hooks repaired, not weakened) | PASS |

## Deviations register (all checked; none silently dropped)

1. **TinyBrain 3 model/license not distributed** — adapter present but inert
   until a verified provider bundle clears the license locally and verifies
   the pinned SHA-256. German input abstains by design. (AP23 §5)
2. **ElevenLabs never verified live** — real adapter implemented and
   offline-validated only; all browser evidence used the test-only fixture.
   No paid API call was made.
3. **AP22 UI residuals** — vehicle-cabin boarding/disembarking, encounters
   UI and room-plan UI have no production caller. Checked: AP25 does not
   depend on them (swim via `movePlayerAlongWorldPath` + `swimTransfer`;
   Policy Panic via linked actions/goal steps). Still open as AP22 follow-up.
4. **`worlds2_persistence_browser_audit.js` harness defect** — it mocks
   only file routes, but `livingWorldFileServiceAvailable` probes relative
   bridge endpoints (`/living-worlds/*`) that the mock answers with 404, so
   it fails regardless of a running bridge. Pre-existing, not in the engine
   gate, unaffected by AP23–AP25. Save/load is evidenced instead by the
   survival runner (real bridge) and the loader audit. Fixing the harness
   needs a bridge-mode variant like the survival runner.
5. **`scratch/vh2_horde_browser_audit.js` stale drift** — three stale
   assertions repaired during AP26 (`camera-gallery` wording, room-zone
   wording, generic-scene zone suppression); it then stops in the
   Asset-bible reference UI (Reference label not visible). Pre-existing,
   non-gate. VH2 behaviour it covers is evidenced by the call-voice audit
   and the Python audits above.
6. **Ren publication rights unverified** — local use only, as before.
7. **Policy Panic `bundledId` not bumped** — existing installs keep their
   seeded copy; AP25 content reaches fresh installs. Re-offering needs a
   separate migration decision.

## Verdict

AP23, AP24 and AP25 are implemented and evidenced as above. AP26's
acceptance criteria (full gate, real-browser UI checks for the changed
surfaces, survival 1/7/30 + abort, deviations checked and documented)
are met for the AP23–AP26 scope. WP03 as a whole still has the open
items in §1–§7 and the pre-existing AP22 UI residuals; nothing was
committed or pushed, so the working tree remains the single source of
truth for this acceptance.
