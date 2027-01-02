# DEVELOPMENT STATUS — Horde Studio / Living Worlds

## NPC Activity Phase 3 (2026-12-29)

The production tick now records stable per-NPC activity instances with all
seven lifecycle statuses, simulated active time, progress, transition reasons,
and completion proofs. Goals still choose intent; the linked action executor
alone commits effects. Local item sightings, finite known-place resource
searches, route-prerequisite continuation, and deterministic subgoal actions
close the four reproduced execution gaps. The Director exposes the activity
register. The seven prepared worlds pass the strict adapter; two full runs
produce identical state reports after excluding runtime fields. The focused
lifecycle test covers deadline failure, trigger abandonment, and blocked
activity release. The IndexedDB reload/rewind audit passed with the register.
The recurring fixture now authors a finite quantity of food sufficient for
the 72-hour test; production does not regenerate resources. See
`docs/audits/NPC_ACTIVITY_SYSTEM_AUDIT.md` for results and remaining limits.

## Lokaler Nachtrag: NPC Activity Phase 1/2 (28.12.2026)

Maßgeblich ist der aktuelle lokale Dateibestand. Die älteren Git-Angaben in
diesem Dokument sind historische Momentaufnahmen und wurden für diesen
Nachtrag nicht erneut geprüft. Implementiert sind ein gemeinsamer Goal-Pool
für langfristige und situative Ziele, persistente Hierarchien, bestätigungsgebundene
Aktionen, bekannte Wege und Ressourcen, Alternativen bei Blockaden sowie
Risiko- und Skill-Bewertung. Der deterministische Unterbrechungstest zeigt
`personal → situational → personal` mit sechs bestätigten Aktionen und
abgeschlossenen Zielen. Die Browser-Prüfung vergleicht echte IndexedDB-Daten
nach Reload und Timeline-Rewind einschließlich Hierarchie, Fortschritt,
Blockade und Alternativvorschlag. Die vier Benchmark-Zeiträume und ihre
versionsgebundenen Berichte stehen unter `scratch/npc_activity_*`.

Diese Nachweise decken keine Sozialaktivitäten, Skill-Erwerb oder langfristige
Ressourcenregeneration ab. Der direkte Route-Benchmark bleibt nach Erreichen
der endlichen Ziele überwiegend inaktiv; das ist keine Verifikation allgemein
dauerhaft aktiven Tagesverhaltens. Details und Abnahmegrenzen stehen in
`docs/audits/NPC_ACTIVITY_SYSTEM_AUDIT.md` und `worlds/tests/NPC_ACTIVITY_BENCHMARK.md`.
Der vollständige Engine-Gate bestand nach der Laufzeitoptimierung mit
**153/153 Suiten**. Ein lokaler Live-Plan wurde im ersten Versuch angenommen;
der vollständige mehrstufige Live-Browsertest blieb bei einer späteren
Modellanfrage hängen und ist damit noch kein bestandener End-to-End-Nachweis.
Ein zusätzliches importierbares Szenario hält ein langfristiges Ziel 24 h
offen und bestätigt dessen Erfüllung nach einem kontrollierten Türereignis
bei 48 h im 72-h-Bericht. Der isolierte Live-Planungstest bestand mit
Exitcode 0; der größere Live-Test zeigte bestätigte Ausführung und
Unterbrechung, aber keinen vollständigen Abschluss aller Modellrunden.
Der Produktions-Browsertest mit 500 NPCs und geladenem Goal-Modul bestand
über zehn Ticks (Median 225,8 ms; p95 269,4 ms).

> Generated 2026-12-25. **CONFIRMED** = verified against source/git; **ASSUMED** = from docs or unverified; **OPEN** = not yet checkable in this analysis.
> Companion: `PROJECT_MAP.md` (structure), `AGENTS.md` (working rules).

## 1. Git / release state (CONFIRMED via `git log`/`git status` in `app/`)

- Latest commit: `c76006e` 2026-12-23 "Guard optional ComfyUI reference uploads".
- Recent history (Living Worlds focus):
  - `dc0900b` 2026-12-23 Integrate pending world, NPC, and modularization changes
  - `11f1004` 2026-12-17 Add comprehensive illustrated Horde Studio user manual
  - `b4bfb54` 2026-12-17 Add developer architecture documentation, standardize comments to English
  - `5df7128` 2026-12-17 Complete Horde Studio modularization and production integration
  - `3f92b1b` 2026-12-12 Fix Living Worlds NPC arrival and goal regressions
  - `463509a` 2026-12-12 Fix Living Worlds door access and release audits
  - `717bad7` 2026-12-08 Fix LW-029 source anchor handling
  - `5e93a02` 2026-12-07 Implement World Inventory System and intent handling
  - `48d2014`/`0521993`/`7e00f30` 2026-12-06 item interaction persistence, diagnostics, storage hardening
  - `2be5ee9` 2026-10-30 World P4.3b-h action reliability and dynamic discovery
- **Working tree is DIRTY:** **19 modified tracked files** (exact count per subagent 4's `git status` listing) (all in the Worlds pipeline + editor + session + turn controller + `worlds/composition/turn.js` + `worlds/resolved-intent.js`, `turn-binding`-related `contextual-object-resolution.js`, `linked-world-actions.js`, `npc-goal-actions.js`) and 60+ untracked files (scratch fixtures, test artifacts, `BUGFIX_001/002_VERIFICATION.md`, `worlds/NPC_BASIC_NEEDS_VERIFICATION.md`, `scripts/check-architecture.js`, `docs/architecture/`, `docs/vh2/…`). **Interpretation:** an in-flight work session on turn-pipeline/needs/goal behavior; nothing committed after 2026-12-23.

## 2. Implemented bugfixes (CONFIRMED by commit messages + untracked verification docs)

| ID | Subject | Evidence |
|---|---|---|
| BUGFIX-001 | World regression fixture bugfix | `docs/audits/BUGFIX_001_VERIFICATION.md` + test `worlds/tests/fixtures/world_engine_regression_fixture.horde_world` + test `worlds/tests/bugfix-001.test.js` (3KB) |
| BUGFIX-002 | (verified with browser variant) | untracked `docs/audits/BUGFIX_002_VERIFICATION.md` + `worlds/tests/bugfix-002.test.js` (5KB) + `bugfix-002-browser.test.js` (5KB) |
| Gameplay bugfixes 001–009 | live fixture tests | `worlds/tests/gameplay-bugfix-001-007.test.js` (8KB); `scratch/gameplay-bugfix-008-live.json`, `-009-fixture.json`, `-009-live.json` |
| NPC arrival & goal regressions | commit `3f92b1b` 2026-12-12 | git log |
| Door access | commit `463509a` 2026-12-12 | git log |
| LW-029 source anchors | commit `717bad7` 2026-12-08 | git log |
| NPC basic needs | untracked `worlds/NPC_BASIC_NEEDS_VERIFICATION.md` | git status |
| Item interactions persistence | commit `0521993` 2026-12-06 | git log |
| World Inventory System | commit `5e93a02` 2026-12-07 | git log |

Subagent 4 verified: no other meaningful TODO/FIXME/HACK markers exist in the codebase (only a UI string in `calibration-ui.js:561` and a base64 false-positive in `worlds/bundled/policy-panic-world.js:2`).

## 3. Test inventory (CONFIRMED file listing of `worlds/tests/`)

- `bugfix-001.test.js`, `bugfix-002.test.js`, `bugfix-002-browser.test.js`
- `gameplay-bugfix-001-007.test.js`
- `npc-debug-browser.test.js` (6KB)
- `artifacts/`: browser result JSONs (`health`, `needs`, `npc-debug`) + director/editor/debug PNG screenshots — evidence of **browser-based live verification** of the Needs/Health/Personality NPC systems (artifacts present; results content not yet read).
- **Test runner (CONFIRMED, subagent 4):** Node's built-in `node --test` — 21 test files under `worlds/tests/`, no jest/vitest/package.json needed. Browser tests (e.g. `bugfix-002-browser.test.js`, `npc-debug-browser.test.js`) use Playwright; a separate set of tests requires **real model access** and are categorized accordingly (not run in plain CI).
- Root-level: `integration-engine-gate-20261103.log` (95KB) + `scratch/phase4_engine_gate*.log` — engine-gate runs; `scratch/world_resolved_intent_live_*.json` (live LLM intent probes: forced-bound, joint-bound de/no_key/refusal, joint-local variants) — **live model tests were run** against the intent pipeline.

## 4. Known limitations / open tasks (CONFIRMED in source unless noted)

0. ✅ **FIXED 2026-12-25 — was CRITICAL live SyntaxError in `worlds/contextual-object-resolution.js` line 198** (dangling `=== key(proposal.concept_key));`). **Root cause (git diff):** an uncommitted in-flight edit replaced the `sameConcept` declaration with a "Resolve doors by exit information" block and orphaned the tail `=== key(proposal.concept_key));`, while also inserting a *second, duplicate* door-resolution block using the wrong field (`stateFamily`). **Fix applied (functionality preserved, not reverted):** (1) restored the committed `const sameConcept = entities.filter(entry => entry.contextualOrigin?.concept === key(proposal.concept_key));` declaration **after** the single in-flight door block, keeping the intended ordering (door resolution before sameConcept aliasing); (2) removed the duplicate `stateFamily` door block — `stateFamily` appears nowhere else in the project (1 match), while the real field is `lockState` (40 matches), so the removed block was dead/incorrect. The retained in-flight door block uses `lockState`. **Verification (all executed):** `node --check` now passes; **all 705 project `.js` files pass `node --check` (0 failures)**; browser-path load confirmed in a clean `vm` context (`window.HordeContextualObjectResolution` now defined, satisfying the `WORLD_MODULES_MISSING` gate at `turn/controller.js` L1526); `index.html` script order confirmed correct (L5515 dependency before L5516 consumer); **regression suite `node --test` = 83/83 pass**; module smoke tests pass (door resolution by exit label + target-location name, restored `sameConcept` alias/ambiguity denials). **Not committed** — the fix stays in the dirty tree per owner policy. Full details: `PROJECT_MAP.md` §8.1.
1. **No granular undo/rewind-to-turn** in World Runtime (director-ui/session-*.js) — only `hardResetActiveWorldTimeline` (full reset) and `correctWorldState` (manual clock/position fix). The correction dialog even says "Rewinding to before this correction also undoes it," implying an intended capability not exposed in these UI files. **Likely open task.**
2. **Debug logging not world-isolated** — single `localStorage` key `horde_world_debug_enabled_v1`; logs for one world leak into another until cleared.
3. ✅ **FIXED 2026-12-25 (uncommitted) — Duplicate script tag** `worlds/npc-personality.js` was at `index.html` lines 5528–5529 (merge artefact). Verified harmless — `npc-personality.js` is a side-effect-free IIFE; exactly one tag removed and a full `index.html` scan confirms **zero duplicate tags remain** (192 `src` tags).
4. **Editor:** `editor/controller.js` line 9 TODO `switchView('world-studio')` not implemented; 200-faction hard cap without warning; lore panel 15s dynamic-load timeout with no fallback.
5. **Data integrity:** broken exit references surfaced at runtime (play-ui.js line 925 → "repair it in World Studio").
6. **Structural constraints** (ARCHITECTURE.md, corroborated by sizes): 629KB turn controller, 157KB `app.js`, 192 order-sensitive script tags (recounted 2026-12-25 after removing the duplicate `npc-personality.js` tag; was 193), broad shared globals, cross-module cycles — modularization was "completed" 2026-12-17 but these files remain monolithic.
7. **`snapshotCodecVersion: 6`** duplicated in session-state.js and session-controller.js; no version-mismatch guard observed in those files (potential OPEN risk).
8. **Duplicate constant:** `MAX_FOLLOW_UP_EFFECTS` defined in **both** `working-state.js` and `effect-registry.js` — two sources of truth for the same bound (drift risk).
9. **`horde-client.js` lacks `module.exports`** — Node-side `require()` cannot load this client; browser path only (limits Node-test coverage of that module).
10. **`worlds/living_world_storage.py` hardening gaps (CONFIRMED, subagent 1):** `export()` omits `allow_nan=False` (can emit `NaN`/`Infinity` into `.horde_world` exports); `load()` double-hydrates (hydration step applied twice); `list()` is O(n) with no index; no media garbage-collection (orphaned media accumulates).
11. **Load-order side effect (re-verified 2026-12-25 — defensive, NOT a live hazard):** `npc-health.js` L277 calls `HordeNpcNeeds?.registerInfluence('health', …)` (earlier doc wording `HordeNpcPersonality` was wrong) and L228 reads `HordeWorldTime?.getWorldTimeData(...)`. In the current `index.html` order (`world-time.js` L5525 → `npc-needs.js` L5526 → `npc-health.js` L5527), both `HordeNpcNeeds.registerInfluence` (npc-needs.js L92, frozen api L218) and `HordeWorldTime` are defined **before** `npc-health.js` executes, so both `?.` calls land — the guards are defensive. A tag reorder would silently skip the registration (the `WORLD_MODULES_MISSING` gate does not list NPC globals) — keep `world-time.js`/`npc-needs.js` above `npc-health.js`.
12. **Duplicated projection:** `worldCheckStateProjection` implemented in both the commit and narration-guard code paths (drift risk).
13. **LLM provider clarification (CONFIRMED, subagent 3):** providers are browser-side (`builtin, openrouter, gptproto, nanogpt, nvidia, bedrock, custom, local, horde`); `mistral` and `local_bind` are **not** provider IDs. TTS providers: `none | kokoro | ming | local`. The Python bridge hosts no LLM providers — only two MCP image endpoints (higgsfield, magnific).
14. ✅ **FIXED 2026-12-26 (uncommitted) — Door interaction bug (DE/EN):** "You open the door to the Round Room." / "Du öffnest die Tür zum Round Room." All four live door cases previously failed against the real model: OPEN_EN rejected with `missing_physical_action` (model emitted `kind:"travel"`), OPEN_DE/CLOSE_DE → `accepted:0` + `outcome:"blocked"` (`state_condition_not_met` — model asserted the *desired post-state* as a precondition, engine correctly evaluated it against current state), CLOSE_EN → `accepted:0` + `outcome:"unresolved"` (`unwitnessed_action_effect` — loosely typed narration event, e.g. `type:"interaction"` without `target_id`, failed the strict per-effect witness gate). **Three language-neutral root causes fixed:** (1) `worlds/app/turn/controller.js` — VERIFIED PLAYER INTENT prompt (L3525) + repair detail (L4041) steer the model to `kind:"physical"` with `action_effects.interactable_transition` for door open/close (validator L4028-4045 requires `kind: physical|interaction`); (2) `worlds/turn-binding.js` — new repair after the existing `discard_effect_postcondition` block: drops `state_conditions` asserting the *desired post-state* of an `interactable_transition` (fact `interactable_state`, operator `equals`, value = transition's `to_state`, subject matching target) so post-state assertions no longer block execution; (3) `worlds/linked-world-actions.js` — per-effect witness gate now accepts the engine's own execution record as witness for `interactable_transition` (matching `executedOperations` entry with `result === 'changed'`, same `target_id`/`actor_id`); all other effect types keep the strict event-witness check. **Verification (all executed, real model `gemma4:31b-it-q4_K_M` at 127.0.0.1:11434):** regression `node --test "worlds/tests/*.test.js"` = **84/84 pass**; all four live cases **PASS** (`scratch/live_door_*.json`, 2026-12-26): OPEN_EN/OPEN_DE → door `true`, CLOSE_EN/CLOSE_DE → door `"closed"` in **both saved and live** state, player position unchanged (`foyer`), `rejected:[]`, no `blocked`/`unresolved`/`missing_physical_action`, `savedTurn:true`; `node --check` clean on all edited files. **Not committed** — stays in the dirty tree per owner policy.

## 5. Resolved during this analysis (previously OPEN)

- ✅ `app/turn/controller.js` internals — pipeline order, required-module gate, persistence fence, error paths (subagent 1).
- ✅ NPC modules — `npc-goal-actions.js` goal selection, emotion/motivation in `session.entityStates`, `_worldEpoch` stale-timeline guard (subagent 1).
- ✅ `horde_mcp_bridge.py` route surface, TTS adapters, MCP endpoints, provider clarification (subagent 3).
- ✅ `worlds/living_world_storage.py` semantics and hardening gaps (subagent 1).
- ✅ Test execution: `node --test`, 21 files (subagent 4).
- ✅ TODO/FIXME/HACK audit: effectively none (subagent 4).

## 5b. Still not fully verified (OPEN)

- VH2: kernel/worker/backend contract and SQLite schema detail (subagent 3 gave surface only).
- `infrastructure/` internals beyond the owner table (persistence, labs, multiplayer, transfer).
- Root-level `LIVING_WORLDS_*.md` audits + `documentation-reports/` + `docs/audits/` contents (historical, may overlap app/ state).
- `scripts/check-architecture.js` (new, untracked) — architecture lint, purpose not fully read.
- `worlds/calibration.js` (124KB) / `architect.js` (85KB) roles beyond naming.
- `snapshotCodecVersion` duplication risk (item 4.7) — whether a mismatch guard exists elsewhere.

## 6. Syntax audit & regression test results (2026-12-25)

- **Audit scope:** every project `.js` file under `app/` (705 files), checked with `node --check` (Node v24.11.1) — the appropriate tool for these classic-script (CJS/UMD) modules. **Result: 705 pass, 0 failures.** The single pre-existing parse failure (`contextual-object-resolution.js`) was fixed (item 4.0 above) and re-verified.
- **Load/dependency check (browser path):** `dynamic-object-discovery.js` (L5515) loads before `contextual-object-resolution.js` (L5516); the fixed module now defines `window.HordeContextualObjectResolution`, satisfying the turn controller's required-module gate (`turn/controller.js` L1526, `WORLD_MODULES_MISSING`). Verified by executing both files in a clean `vm` context with no `module`/`require`.
- **Regression tests (actually executed):** `node --test` over `worlds/tests/` → **83 tests, 83 pass, 0 fail** (one Playwright-based browser test, `npc-health-browser.test.js`, first failed under parallel browser load at the default 30 s timeout, then passed 9.1 s in isolation and in the green full-suite rerun — a load-timeout, not a logic failure). Real-LLM model tests and remaining Playwright browser tests are environment-dependent and were not part of this headless run.
- **Smoke tests (actually executed, fixed module):** door resolution by exit `label` and by target-location name; restored `sameConcept` alias denial (`possible_existing_alias`) and ambiguity denial (`ambiguous_existing_object`). All pass.
- **Remaining errors/blockers:** none introduced by this task. The duplicate `npc-personality.js` tag (`index.html` L5528–5529) was **FIXED 2026-12-25 (uncommitted)** — one tag removed, zero duplicates remain; the `npc-health.js` `?.` registrations were **verified defensive, not a live hazard** (current `index.html` order guarantees both dependencies are defined first; see item 11).

## 7. Documentation map (CONFIRMED)

| Doc | Location | Status |
|---|---|---|
| Developer docs (authoritative) | `app/docs/development/{README,MODULE_MAP,ARCHITECTURE,DEVELOPMENT_GUIDE}.md` | Read in full; referenced paths verified to exist |
| `app/AGENTS.md` | working rules for agents | Updated in this pass |
| `app/PROJECT_MAP.md` | this analysis — structure | This pass (new) |
| `app/DEVELOPMENT_STATUS.md` | this analysis — status | This pass (new) |
| Historical (reference only) | `app/docs/architecture/`, root `docs/audits/LIVING_WORLDS_AUDIT.md`, `LIVING_WORLDS_MANUAL_TEST_FIXES.md` etc. | Not fully read; treated as historical |
| Product README | `app/README.md` (25KB) | v18.3.6, fork Frief84/hordestudio |
