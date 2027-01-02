# Root Consolidation — Integration & Regression Verification 2026-12-31

Status: ALL WORK PACKAGES EXECUTED. Awaiting owner's personal functional
acceptance. No commits/pushes (per constraints). This report did not exist
before this pass; created here as the persistent work record.

## Work packages

| WP | Status | Notes |
|---|---|---|
| WP01 Take over state | PASS | `root-relocations.json` (39 entries) read; uncommitted relocation work confirmed in `app.js`, `index.html`, `horde_mcp_bridge.py`. Initial bridge state: 10 active worlds (6 keep + 4 conflict copies), 948 deleted markers, 0 timelines, 1.839 timeline tombstones. Cleanup `execute` done by Codex; `finalize` had never run. |
| WP02 World Storage & Reconciliation | PASS | Root cause found & fixed (below). Bridge now: 6 active, 0 deleted markers, 0 timelines, 4.74 MB. |
| WP03 Shell/init/navigation | PASS | `init()` no longer blocks on cleanup (try/catch); reconcile stays deferred post-startup. Verified Chrome+Firefox. |
| WP04 Links/imports/paths | PASS | Static route audit PASS (75 world scripts), module-route regression PASS; no stale root `src`/`href` references in `index.html`/`app.js`/`horde_mcp_bridge.py`; `node --check`/`py_compile` clean. |
| WP05 Existing tests/fixtures | PASS | Phase 3.4 persistence/reconcile, Phase 3.1, survival, cross-browser tests run; one test adapted to deferred reconcile (assertion unchanged). |
| WP06 Chat | PASS (limited) | Composer/input, view switching verified in both browsers; no page errors. No provider calls (no credentials) — generation/streaming NOT exercised. |
| WP07 Virtual Humans 2.0 | PASS (engine) | Engine gate VH2 suites PASS; companions nav verified. No provider-driven life simulation exercised. |
| WP08 Living Worlds | PASS | Survival 1d/7d/30d PASS; World Health Check PASS; reconcile both directions PASS. |
| WP09 Other systems | PASS (partial) | Engine-gate suites for multiplayer, video worlds, labs, MCP, TTS-adjacent audits PASS; Pip nav verified. Deep interactive flows NOT exercised. |
| WP10 Bridge/storage/workers | PASS | Phase 3.1/3.4 bridge tests PASS; storage cleanup verified. Worker internals only via engine-gate audits. |
| WP11 Engine gate + regressions | PASS | `node scripts/check-engine.js` exit 0 — all suites PASS (120+). |
| WP12 Survival 24h/7d/30d | PASS | `phase34_survival_browser.test.js` exit 0 (household 1/7/30d, missing 7d, alternative 1d, finite 7d, school 7d). |
| WP13 Browser Chrome/Firefox | PASS | `phase34_firefox_chrome_real_browser.test.js` PASS; `root_consolidation_browser_verify.js` 20/20 PASS; screenshots in `scratch/root-consolidation-verify/`. |
| WP14 Final review & documentation | PASS | This report. |

## Verification matrix

| System | Test file | Subject | Defect found | Correction | Result | Duration |
|---|---|---|---|---|---|---|
| World Storage | scratch/world_storage_cleanup_20261231.py (`finalize`) | Bridge catalog/tombstones | 4 conflict copies, 952 deleted markers, 1.839 timeline tombstones | Deleted 4 copies via store API, ran `finalize`; media orphans: 0 | PASS | <1 min |
| Reconciliation | scratch/world_diff_probe.js + world_cleanup_v2_verify.js (new) | Fresh-profile cleanup + reconcile | 4 worlds' local fingerprints diverged from raw bridge worlds (see cause) | Cleanup v2: seed ledger with repaired-world fingerprints after `loadState()`; delete only `(local conflict copy)` definitions | PASS | ~10 s |
| Reconciliation | worlds/tests/phase34_persistence_regression.test.js | Phase 3.4 persistence/reconcile | — | — (ran after fixes) | PASS | ~1 min |
| Reconciliation | worlds/tests/phase31_bridge_reconcile.test.js, phase31_bridge_storage_test.py | Bridge reconcile/storage | — | — | PASS | <1 s |
| Init/navigation | scratch/root_consolidation_browser_verify.js (new) | Startup, nav, composer, page errors (Chrome+Firefox) | `init()` awaited cleanup unguarded → catalog guard failure blocked all setup | try/catch around cleanup in `init()` | PASS 20/20 | ~2 min |
| Bridge sync | worlds/tests/phase34_bridge_real_browser.test.js | Two Chrome profiles share world/timeline | (1) Test waited only for `loadStateMs` while reconcile is deferred; (2) reconcile wiped a just-written instance when its catalog snapshot predated `writeLivingWorldFile` but the ledger entry already existed | Test waits for synced world (assertion unchanged); `extra` filter in `reconcileLivingWorldBridge` now excludes only ledger entries marked `deleted` | PASS | ~40 s |
| Bridge sync | worlds/tests/phase34_firefox_chrome_real_browser.test.js | Chrome↔Firefox sync + conflict preservation | — (first run failed only because v1 cleanup draft deleted non-keep test worlds; narrowed to conflict-copy suffix) | Cleanup v2 deletes only `(local conflict copy)` definitions | PASS | ~2 min |
| Bridge availability | worlds/tests/phase34_bridge_availability.test.js | Incompatible/compatible catalog | — | — | PASS | <1 s |
| Survival | worlds/tests/phase34_survival_browser.test.js | 24h/7d/30d + health check | — | — | PASS (household 30d: 1 alive, 189 supply uses) | ~4 min |
| Engine gate | scripts/check-engine.js | Full gate (Worlds + VH2, no providers) | — | — | PASS (exit 0, all suites) | ~15 min |
| Static routes | scratch/world_static_route_audit.py, world_static_module_routes_regression.py | HTTP routes / module routes | — | — | PASS (75 scripts) | <1 min |
| Unit tests | worlds/tests/npc-health, npc-needs, phase3-lifecycle, world-definition | NPC/phase-3 units | — | — | PASS 23/23 | 5 s |

## Causes

- **Conflict copies:** `repairLoadedState()` normalises loaded worlds on every
  load (hudConfig defaults, gameRules, exits/secrets/schedule defaults,
  authored-world normalisation), so the local fingerprint differs from the
  raw bridge definition for 4 of 6 worlds. Cleanup v1 cleared
  `worldBridgeLedger` and `loadState()` marks all loaded worlds pre-existing,
  so the first reconcile judged them divergent (`!stamp && preexisting &&
  localFingerprint !== remoteFingerprint`) and minted conflict copies, which
  the upload loop then persisted. The same race also let a stale-catalog
  reconcile wipe a just-written timeline instance (fixed via the
  `deleted`-only ledger filter). `cloneLocal` now also dedups against
  already-uploaded remote conflict copies.
- **Navigation risk:** `init()` awaited `runOneTimeWorldCleanup()` without
  try/catch; any catalog-guard failure rejected `init()` before navigation
  bindings were installed. Now non-fatal; reconcile remains deferred
  post-startup (Codex change, kept).

## World storage state (final, verified)

6 active definitions only (Bellwether, Haus am Apfelbaum, Policy Panic at
Bramble & Pike, The Shattered Crown of Aldenmere, The Submission Vault
(private), Vaelora), all with locations/entities/mediaAssets validated;
0 timelines; 0 deleted markers; 0 `*.liv_world`/`*.liv_world.deleted` files;
4,740,131 bytes. Test worlds created during verification were removed;
bridge re-validated after every browser test. Existing user Chrome/Firefox
profiles pick up cleanup v2 automatically (new marker key).

## Changed files

- `app.js` — cleanup v2 (conflict-copy-only removal, ledger seeding,
  post-`loadState()` repaired-fingerprint seeding), non-fatal init.
- `worlds/app/persistence.js` — `cloneLocal` remote dedup; reconcile `extra`
  preserves locally written sessions unless ledger marks them deleted.
- `worlds/tests/phase34_bridge_real_browser.test.js` — wait for deferred
  reconcile before asserting (assertion unchanged).
- New (test branch, gitignored on main): `scratch/world_cleanup_v2_verify.js`,
  `scratch/root_consolidation_browser_verify.js`, this report, screenshots in
  `scratch/root-consolidation-verify/`.

## Chat idle-timeout fix (follow-up, 2026-12-31)

Previous-session results (taken over, not re-run here): `chat/application/runtime.js`
replaced the hardcoded 120 s total deadline with a configurable idle timeout
(`localGenerationTimeoutSeconds`, default 300 s, clamped 0–3600; 0 disables),
reset on increasing streamed content/reasoning length, plus
`reasoning_effort='none'` for local `gemma4` without explicit reasoning.
Deterministic stub test PASS; live Aris/`gemma4:31b-it-q4_K_M` two turns PASS
(~170 s, ~140 s); reload retained all five messages; earlier character-switch
failure traced to the test harness. Code re-check in this pass: manual stop
(`AbortError`, `thread-ui.js`) preserves partial replies / restores rerolls;
timeout uses a distinct `TimeoutError` + `requestTimedOut` flag and the timer
is cleared in `finally`. Follow-up correction (this pass): the streaming
callback re-armed the timer for all providers; the reset is now guarded by
`originProvider === 'local'`, restoring the fixed 120 s cloud total while
local idle reset is unchanged. Verified by `node --check` and the short
deterministic no-model test `scratch/chat_timeout_logic.test.js` (extracts
the real `armRequestDeadline`/reset line, fake timers): PASS.

Branch assignment: `runtime.js` tracked on `main`; this report assigned to
`test` (`.branch-assignments.json`); `scratch/` is test-branch material.
Superseded diagnostic scripts removed (`aris_stub_diagnose.js`,
`aris_gemma_verify.js`, `aris_gemma_repro.js`, `route_probe*.js`,
`http404_probe.js`); regression scripts kept
(`aris_stub_diagnose2.js`, `aris_gemma_final_verify.js`). No commits/pushes.

## Virtual Humans 2 functional acceptance (follow-up, 2026-12-31)

This closes the WP07 gap above for the regular companion/VH2 flow. All
work was done in isolated Playwright profiles under
`scratch/vh2-acceptance-20261231-<timestamp>/` (latest run
`…-1798743947577`): no existing user profile, character or world was
touched, nothing was committed, no model or voice was downloaded.
Script: `scratch/vh2_acceptance_20261231.js` (29/29 checks PASS,
0 page errors, 0 failed requests, 3 console resource errors — see
below). The pre-existing engine-only WP07 result is superseded for
interactive use by this run.

### What was verified in a real browser (bridge 127.0.0.1:43127)

- Startup/navigation: `readyMs≈732`; first-run Settings dialog closed
  via UI; Virtual Humans library via the real nav button; VH2 lab page
  `/virtual_humans/frontend/vh2.html` loads.
- Existing character: bundled Aslyn Jonas installed once and loaded
  read-only (personality 2780 chars, backstory 3095, profile/reference
  images under `assets/bundled/aslyn-v18/`, readiness issues: none).
- Creation/editing: test character "Alex Morgan – VH2 Test" created
  with **+ New human** and authored entirely in the regular studio
  (identity, personality, backstory, occupation, social world, values,
  habits, routine, relationship context, starting scenario, authored
  `vh_first` opening greeting, chat style/examples/avoid-list,
  Berlin/Europe-Berlin, life-builder model). Profile photo and
  identity reference uploaded from an existing bundled media file and
  normalized to `data:image/jpeg`. Saved config: `textProvider=local`,
  `model=lifeBuilderModel=observerModel=qwen2.5:14b-instruct-q4_K_M`,
  Kokoro `voice_profile` `af_alloy:33,af_heart:33,af_nicole:34`
  (tags female/warm/clear), readiness issues: none. A later habits
  edit saved and survived a restart.
- Local model dialogue: Ollama `qwen2.5:14b-instruct-q4_K_M` was
  present and reachable via the OpenAI-compatible endpoint. One user
  turn produced a companion reply in ~15 s with typing indicator and
  DOM growth; history held opening + user + reply and survived a
  browser restart unchanged (IndexedDB `HordeStudioDB`).
- Speech: Kokoro install found at `N:\krokoro` (54 voices, no
  download). Preview via the regular voice designer: initially
  `409 "Kokoro TTS is not the active provider"` (server selection was
  `none`); after a temporary, fully restored `/api/tts/select`
  switch to `kokoro` the preview reached "Preview playing".
  `.tts/selection.json` verified byte-identical afterwards.
- Persistence/export: character + history survived restarts; template
  export produced a valid ZIP (78 075 bytes, `PK`); import of that ZIP
  into a second fresh profile made Alex appear in its library.
- Shared infrastructure: bridge `/health` OK; `node --check` clean for
  the seven touched VH2 frontend/engine files; `py_compile` clean for
  `horde_mcp_bridge.py` and `vh2_provider.py`/`vh2_dialogue.py`/
  `kokoro_service.py`; existing `scratch/vh2_gemma_config_test.js`
  PASS (5/5). All `virtual_humans/frontend|engine` script URLs loaded
  after the relocation.

### Classification

- **Relocation regression: none observed.** Every VH2 surface above
  works through the relocated paths; no stale root references or
  missing resources were seen in this pass.
- **Pre-existing (not relocation):** (1) VH2 companion dialogue is
  non-streaming by design — `companion-conversation.js` has no
  `stream` handling and `fetchCompanionCompletion` reads
  `response.json()`; presentation is typing indicator + whole message
  (token streaming exists only in the main chat path). (2) Browser
  TTS is a no-op: `infrastructure/providers/speech.js`
  `speakBrowserLine()` only calls `onEnd()`; both files are
  unmodified in the working tree. (3) Studio-nav `#open-companion-chat-btn`
  / `#export-companion-btn` are not hit-testable at 1440×900 (the
  floating primary bar carries Save/Edit); the library-card entry
  points work. (4) The Settings/update modal reopens after reloads
  in a fresh profile and must be closed before clicking.
- **Missing local configuration (not a defect):** Kokoro synthesis
  needs the server-side TTS selection set to `kokoro` (found: `none`)
  and the profile's `globalSettings.ttsProvider` set accordingly;
  cloud catalog probes return `401` for OpenRouter (no credentials —
  expected, unused). Console errors in the run were exactly those
  three HTTP resource errors (401 OpenRouter, 409 Kokoro before
  activation, one 400); no `requestfailed` events.
- **Limits of this acceptance:** Alex has no authored timed Life
  places/schedule (readiness-valid template + text routine only;
  `lifeProfile.places` length 0). One earlier qwen2.5 reply mixed in
  Chinese characters — model-quality variance, not a functional
  failure; the final run's reply was English. Deep VH2 life
  simulation (persistent-life workspace, bridge `/vh2/*` service
  ticks) was not exercised — only the regular companion chat path.

### Verdict

Virtual Humans 2 is **functionally usable** after the repository
restructuring: navigation, loading of existing characters, creation,
local-model dialogue, speech with pre-installed Kokoro, rendering,
history and persistence all work end-to-end. **Nothing in this pass
speaks against the repository cleanup.** Remaining items above are
pre-existing design/config matters, not relocation damage.

### Where Alex Morgan – VH2 Test is

Only in the isolated acceptance profile
`scratch/vh2-acceptance-20261231-1798743947577/profile`
(IndexedDB `HordeStudioDB`, origin `http://127.0.0.1:43127`) — the
user's personal Chrome profile was not modified. To use Alex in the
regular library: Horde Studio → Virtual Humans → Import →
`scratch/vh2-acceptance-20261231-1798743947577/Alex-Morgan-VH2-Test_template.zip`
(verified importable). Activate Kokoro as the TTS provider in
Settings before using voice previews.

## Remaining gaps / follow-ups for Codex

- Deep interactive flows (World Editor/Map Editor UI, Video Adventures,
  Multiplayer sessions, Labs, MCP tools, Settings persistence UI) were
  covered by audits/gates and navigation checks, not full manual flows.
- Existing Chrome/Firefox user profiles were not inspected directly; cleanup
  v2 runs on their next launch. If a stale tab is still open when the app
  restarts, its in-memory state may re-upload local worlds until it is
  closed and the app reloaded.
