# AP24 — Virtual Humans 2 (calls, photo fusion, life context)

Date: 2027-01-01. Branch: `integration/upstream-20.0.2-wp03`, app version `18.3.6`.
No commits, pushes, merges, version change, portable ZIP, database migration,
Phase 3.5, or paid API calls. `scratch/database-audit/` untouched.
VH2 stays architecturally separate from Living Worlds: no `virtual_humans/**`
file imports `living_world_storage` or `worlds.*`, and no change here touches
World runtime, clocks, or storage. Life context already flows through VH2's
own SQLite/kernel/dialogue snapshot (`vh2_runtime.py` `expression_context`,
`vh2_dialogue.py`); no new life feed was added.

## Investigation outcome

The call state machines already existed end-to-end: backend
`virtual_humans/backend/vh2_calls.py` (`start_call`/`call_turn`/`end_call`,
600 s expiry), frontend `companion-calls.js` + `call-voice.js` (mic/Scribe/
hang-up), and `vh2-horde-integration.js` `vh2CallExchange` polling.
The only hard blocker was the unconditional disable in
`virtual_humans/frontend/vh-workspace.js:284` (reroll/fork + call). Photo
fusion existed transactionally (SAVEPOINT in `vh2_dialogue.py`), with two
gaps: explicit requests discarded the model scene/capture type, and
`compile_image` appended frozen outfit/location with no explicit-scene
precedence.

## Changes

- `virtual_humans/frontend/vh-workspace.js`: reroll/fork stay disabled for
  VH2; the call button is now enabled only when life is running, no
  unexpired call is active, and `present.availability === 'available'`
  (mirroring the backend gates), with a reason-specific disabled title.
- `virtual_humans/frontend/companion-calls.js`: legacy
  `VHWorldEngine.connected` / credential pre-gates are skipped for VH2
  (provider sync happens inside `vh2CallExchange`; backend `start_call`
  is the refusal authority); `end_call` gets one delayed retry for the
  hang-up-during-greeting race; muted calls now show `Audio is off` in
  the overlay instead of silently enabling input.
- `virtual_humans/backend/vh2_calls.py`: an expired-but-`active` call is
  transitioned to `ended` through the existing `CALL_ENDED` event path
  before a new `start_call` is considered. `vh2-horde-integration.js`
  poll loop also checks `expiresAt` against `simAt`.
- Photo fusion (backend owner only): new
  `vh2_photo_intent.merge_explicit_scene()` keeps the player's request as
  the base (section 10.18 precedence) and appends a model detail only
  when it adds a framing/clothing/pose cue, capped at 600 chars;
  `vh2_dialogue.py` now uses it and passes the model capture type through
  `capture_type` (written framing still wins). `vh2_workers.compile_image`
  appends an explicit-scene precedence sentence when the scene requests
  clothing or a location.
- Fixes found by the browser gate (product defects, not test weakening):
  `#call-user-input` had no `maxlength`, so `input.maxLength === -1` and
  every transcription was rejected as "Reply too long" (`index.html`);
  `#call-mic[hidden]` was overridden by `.btn` display, so the muted mic
  stayed visible (`assets/style.css`, existing `[hidden]` rule extended).
- Test fixture only: `scratch/vh_call_voice_wp03_browser_audit.js` now
  sets `ttsProvider='kokoro'` after setup, because settings init
  overwrites it from the (uninstalled) server TTS status. The audit's
  final mute test (setting `none` explicitly) is unchanged.

## Verification

| Check | Result |
| --- | --- |
| `node --check` vh-workspace, companion-calls, vh2-horde-integration; `py_compile` vh2_calls, vh2_dialogue, vh2_photo_intent, vh2_workers | PASS |
| `python scratch/vh2_photo_intent_wp03_test.py` (incl. new fusion cases) | PASS |
| `python scratch/vh2_calls_audit.py` | PASS (2 tests) |
| `python scratch/wp03_elevenlabs_test.py` (no provider call) | PASS |
| `node scratch/vh_photo_pipeline_audit.js`, `node scratch/wp03_call_voice_browser_audit.js` | PASS |
| `node scratch/vh_call_voice_wp03_browser_audit.js` (isolated fixture, fake microphone) | **PASS** — design/create/playback, VH2 call, mic discard, Scribe draft, error recovery, hang-up `ended`, 6 callMessages, VH1 legacy call, mute, credential removal |

The ElevenLabs adapter itself remains verified only offline (fixture);
no live/paid ElevenLabs request has been run. That is recorded as an
open deviation for AP26, not as acceptance evidence.
