# World Studio — Phase 3.5 Development Plan

- Date: 2026-12-30
- Basis: the five existing audits (taken as given, not repeated):
  `WORLD_STUDIO_AI_TOOLS_AUDIT.md`, `MODEL_SUITABILITY_AUDIT.md`,
  `WORLD_HEALTH_CHECK_AUDIT.md`, `WORLD_STORAGE_BRIDGE_BUG_AUDIT.md`,
  `NPC_SURVIVAL_PHASE33_IMPLEMENTATION.md`. Spot-checked against the
  working tree on 30 Dec 2026; no productive file was changed, no LLM
  call was made, no regression suite was run, no bridge was started or
  stopped.
- **Phase 3.4 is IN PROGRESS in the working tree.** `simulateWorldSurvival`
  already exists in `worlds/app/calibration.js:1872`, is wired through
  `worlds/composition/editor.js:497,1336` and
  `worlds/app/calibration-ui.js:256`, and is exercised by the uncommitted
  `worlds/tests/phase34_survival_browser.test.js` (live bridge,
  `http://127.0.0.1:43127/`). The Health Check audit's §11 proposal to
  *create* `simulateWorldSurvival` is therefore already implemented in
  uncommitted form — Phase 3.5 must verify, integrate and build on it,
  not re-implement it. Tasks touching files modified by Phase 3.4
  (`worlds/app/calibration.js`, `calibration-ui.js`,
  `worlds/composition/editor.js`, `worlds/app/editor/definition.js`,
  `locations-ui.js`, `controller.js`, `horde_mcp_bridge.py`, `app.js`) are
  marked `PHASE 3.4 IN PROGRESS` and must not start until Phase 3.4 is
  committed and the tree is stable.

## 1. Findings in brief

### 1.1 AI Builder

- One raw streaming `fetch` to `/chat/completions`
  (`worlds/app/editor/builder-ui.js:126`), `temperature 0.7`, no timeout,
  no retry, no usage/latency capture, fake progress timers. It bypasses
  `HordeWorldModelClient.json()` (`worlds/model-client.js:117-185`), the
  robust `parseWorldArchitectJSON()` repair path and all staging/undo.
- Prompt schema (`builder-ui.js:58-98`) requests a minimal subset of
  `validateWorldData()` (`worlds/app/editor/definition.js:492-879`).
  Missing from generation: intro, start location, sampling, HUD, rules,
  NPC persona/background/occupation, relationships, item quantity /
  properties / interactable, `needProfile` / `healthProfile`, Phase 3.3
  `basicSupply` / `environmentProfile.foodAccess|waterAccess`, goals,
  schedules, place knowledge, starting lives. A generated world passes
  with ≥1 location; it is not playable in the intended sense.
- Apply is destructive: **Apply & Overwrite** replaces the whole draft
  (preserving only `id`/`createdAt`); **Merge & Update** upserts by ID
  then name and overwrites matched fields field-by-field. No undo, no
  fingerprint/`authoringRevision` guard, preview shows only counts.
  Validation is schema + placement + non-blocking pathway warnings; on
  parse failure only a manual "Reparse & Apply" is offered.

### 1.2 Architect Agent

- Purpose: conversational, staged expansion/refinement of an *existing*
  world — Plan → approve → batched generation → per-operation Review →
  Apply/Discard/Undo. 18 operation types (`worlds/app/defaults.js:253-258`),
  staged delta validation in `stageWorldArchitectJob()`
  (`worlds/app/architect.js:452-543`), fingerprint + `authoringRevision`
  guard, undo snapshot, persistence verification with rollback
  (`architect.js:1066-1110`). This is the only safe apply path in the
  Studio and must become the shared one.
- Field loss by construction: `add_character` drops `knowledge`,
  `inventory`, `outfit`, `needProfile`, `healthProfile`,
  `personalitySettings`, `goalPool`; `add_location` drops `basicSupply`,
  `environmentProfile`, `secrets`, `status`, `hiddenDescription`.
  No operations for world basics, `startingLives`, shops, `hudConfig`,
  `gameRules`, `npcActivityRules`, `reactionRules`, or deleting
  locations/characters/items/factions/lore.
- `worldArchitectIndex()` omits schedules, goals, supply and profiles, so
  generated content cannot respect them. Transport
  `worldArchitectJSON()` (`architect.js:742-802`) already uses
  `HordeWorldModelClient` with retry/repair but records no `onSettled`
  metrics. Calibration findings are not convertible to operations.

### 1.3 Health Check / Calibrate World

- Deterministic core is sound: `worldDirectoryHealth`
  (`calibration.js:34-85`), `calibrateStructuralFindings` +
  `applyCalibrationFinding` (29 cases, 10 directly fixable),
  lint + lore health, LLM passes (Structure/People/Items/Society) and
  AI Deep Audit. All operate on the editor draft only.
- Static supply coverage in `calibrateStructuralFindings` is still zero
  (grep: `basicSupply`/`foodAccess`/`waterAccess` occur in `calibration.js`
  only inside the Phase 3.4 `simulateWorldSurvival`, line 1829).
  `simulateWorldAutonomyHealth` (`calibration.js:1960`) is a schedule-path
  counter with NPC-blind routing, not a simulation — its name overstates
  coverage. Needs/health/supply are entirely absent from every other
  check. AI Deep Audit severity values are unvalidated.

### 1.4 Model configuration & suitability

- "Fetch Data" (`chat/characters/editor-ui.js:203-292`) is a catalog
  lookup only: exact `id` match, clamps context/`maxTokens`, writes four
  fields into the editing world draft. No LLM call, no probe, nothing
  durable, no digest/version capture.
- The only real model test is the World Lore probe (`worlds/app/editor/lore-ui.js:205-235`):
  one `{"ok": true}` call, result shown and discarded.
- Suitability today = catalog flags (`verifyModelCapabilities`,
  `catalog.js:35-127`, Class S/A/C heuristic) plus price/capacity ranking
  (`rankStructuredModels`, `calibration.js:663-717`) feeding
  `structuredModelFor()` (`:719-724`). No measured, stored, per-use-case
  verdicts; Builder and Architect record no latency/token/error data
  (`onSettled` unused there). Catalog cache is in-memory, 300 s TTL.

## 2. Shared architecture (minimal, reuse-first)

1. **One apply layer.** `applyWorldArchitectOperation()` +
   `stageWorldArchitectJob()` stay the only apply path. Builder output is
   converted to operations and staged; its direct-overwrite path is
   removed. World Editor manual edits and Calibrate World fixes feed the
   same validation/undo discipline where applicable.
2. **One transport.** Builder generation goes through
   `HordeWorldModelClient.json()` with the `worldArchitectJSON()` retry /
   repair pattern and `onSettled` metrics. No second fetch path.
3. **One schema source.** Prompt schemas for Builder and Architect are
   derived from the field lists in `definition.js` (`validateWorldData`,
   `normalizeAuthoredWorld`) instead of three hand-written descriptions.
4. **One canon index.** `worldArchitectIndex()` extended with schedules,
   goals, supply and profiles (clipped); consumed by Builder and
   Architect alike.
5. **Health Check as gate, not a parallel generator.** Builder/Architect
   review runs `worldDirectoryHealth` plus (after Phase 3.4)
   `simulateWorldSurvival` on the staged draft. Calibrate World findings
   are mapped to Architect operations instead of a separate patch system.
6. **One suitability store.** A central `modelSuitability` HordeDB record
   (not `globalSettings`, not per-world, no new database), fed by the
   evaluation runner and by `onSettled` observations; `rankStructuredModels`
   prefers measured verdicts, catalog flags remain a pre-test hint only.
7. **No new world-config fields.** All generation targets existing fields
   (`basicSupply`, `needProfile`, `healthProfile`, `schedule`, `goal`,
   `persona`, …). Provider interfaces (`HordeWorldModelClient`,
   `structuredModelFor`) and validators are reused unchanged in shape.

Role split: **AI Builder** = create a complete world from a brief
(brief → staged operations → review → apply). **Architect Agent** =
iterative refinement of an existing world (plan → approve → review →
apply). **World Editor** = manual authoring. **Health Check** =
deterministic + LLM diagnosis. **Calibrate World** = fix proposals that
become Architect operations. **Model Configuration** = catalog +
capability display + measured suitability. **Suitability Evaluation** =
versioned basic/full suites producing per-use-case verdicts.

## 3. Phase 3.5 tasks

Complexity: S / M / L. Risk: low / medium / high. Agent rule: bounded,
clearly-scoped tasks → OpenCode; architecture, generation pipelines,
persistence and safety-critical changes → Codex.

### P35-01 — Architect allow-lists and canon index: Phase 3.3 / profile fields
- **Befund:** `add_character`/`add_location`/`update_*` in `architect.js:261-450`
  drop `needProfile`, `healthProfile`, `personalitySettings`, `knowledge`,
  `inventory`, `outfit`, `basicSupply`, `environmentProfile`, `secrets`,
  `status`, `hiddenDescription` (AI Tools audit §3.2).
- **Ursache:** hand-maintained allow-lists predating Phase 3.3; prompt at
  `architect.js:985` does not request the fields either.
- **Betroffene Dateien/Funktionen:** `worlds/app/architect.js`
  (`applyWorldArchitectOperation`, `worldArchitectIndex` 545-626,
  generation prompt), `worlds/app/defaults.js` (operation contracts).
- **Ziel:** operations preserve and can set supply, needs/health and
  personality fields; the index exposes schedules, goals, supply, profiles.
- **Erforderliche Änderungen:** extend allow-lists and prompt schema;
  clip new index fields; keep delta validation blocking on new problems.
- **Abhängigkeiten:** none. `PHASE 3.4 IN PROGRESS` only if the file is
  being touched concurrently — architect.js is not in the Phase 3.4 diff.
- **Akzeptanzkriterien:** a staged `add_character` with `needProfile` /
  `healthProfile` / `knowledge` / `inventory` and `add_location` with
  `basicSupply` / `environmentProfile` applies without field loss;
  pre-existing issues still do not block; undo restores the snapshot.
- **Verifikation:** focused Node tests in `worlds/tests/` (deterministic,
  no LLM call, no bridge); `node --check worlds/app/architect.js`.
- **Komplexität/Risiko:** M / medium. **Agent: Codex** (apply-path safety).

### P35-02 — Builder transport: replace raw fetch with the shared model client
- **Befund:** `builder-ui.js:126` raw streaming fetch, no timeout/retry/
  metrics; fake progress timers at `:108-110,145-157`.
- **Ursache:** Builder predates `HordeWorldModelClient`; never migrated.
- **Betroffene Dateien/Funktionen:** `worlds/app/editor/builder-ui.js`
  (`generateWorld`), `worlds/model-client.js` (`.json`, `.stream`),
  `worlds/app/architect.js:660-728` (`parseWorldArchitectJSON`,
  `safeParseJSONRepair`).
- **Ziel:** generation uses `HordeWorldModelClient` with timeout, JSON
  repair, one strict retry and `onSettled` recording; real progress states.
- **Erforderliche Änderungen:** re-route request through the shared
  client/transport pattern; replace `extractJSON()` with the repair parser;
  surface usage/latency in the existing capability card.
- **Abhängigkeiten:** P35-01 (shared contract), P35-09 (metrics sink,
  but recording must not block on it).
- **Akzeptanzkriterien:** a mock-provider test shows timeout, repair and
  retry behaviour; no `fetch(` remains in `builder-ui.js`; `onSettled`
  fires with outcome/duration/usage.
- **Verifikation:** deterministic Node test with a fake transport;
  `node --check`. No live LLM call.
- **Komplexität/Risiko:** L / high. **Agent: Codex** (generation pipeline).

### P35-03 — Builder apply: stage operations, remove destructive overwrite
- **Befund:** Apply & Overwrite deletes everything the minimal schema
  omits; Merge overwrites matched fields field-by-field; no undo,
  fingerprint or `authoringRevision` guard (`builder-ui.js:244-423`).
- **Ursache:** whole-object JSON model instead of the Architect operation
  model.
- **Betroffene Dateien/Funktionen:** `worlds/app/editor/builder-ui.js`
  (preview/apply/merge), `worlds/app/architect.js`
  (`stageWorldArchitectJob`, `applyWorldArchitectOperation`),
  `worlds/composition/editor.js` (ports).
- **Ziel:** Builder output is converted to operations, staged on a clone,
  delta-validated, previewed per operation and applied via the Architect
  apply path with undo snapshot and fingerprint guard.
- **Erforderliche Änderungen:** whole-world → operation-set conversion
  (add/update by ID then name); preview shows operation list and health
  delta, not just counts; delete the direct overwrite/merge paths.
- **Abhängigkeiten:** P35-01, P35-02. `PHASE 3.4 IN PROGRESS` if
  `composition/editor.js` is touched before Phase 3.4 lands.
- **Akzeptanzkriterien:** applying a generated world into a world with
  existing `basicSupply`/goals preserves unmentioned fields; a second
  apply after a draft edit is rejected by the fingerprint guard; Undo
  restores the pre-apply draft; no timeline is mutated.
- **Verifikation:** deterministic Node tests on fixture worlds (existing
  world + generated set); engine gate run only after Phase 3.4 lands.
- **Komplexität/Risiko:** L / high. **Agent: Codex**.

### P35-04 — Single schema source for Builder and Architect prompts
- **Befund:** Builder prompt, Architect prompt and `validateWorldData`
  are three drifting hand-written schemas; Phase 3.3 fields appear in
  none of the prompts.
- **Ursache:** no shared field registry.
- **Betroffene Dateien/Funktionen:** `worlds/app/editor/definition.js`
  (`validateWorldData`, `normalizeAuthoredWorld`), `builder-ui.js:58-98`,
  `architect.js:985` prompt, `worlds/app/defaults.js`.
- **Ziel:** prompt schemas generated from the `definition.js` field
  lists, including intro/start location, persona, relationships,
  interactables, needs/health, supply, goals, schedules, knowledge,
  starting lives.
- **Erforderliche Änderungen:** extract a field-descriptor table; generate
  both prompts from it; add missing fields to the requested schema.
- **Abhängigkeiten:** P35-01, P35-03. `PHASE 3.4 IN PROGRESS`
  (`definition.js` is modified by Phase 3.4).
- **Akzeptanzkriterien:** a generated world requesting all field groups
  validates and stages without field loss; schema table diff is the only
  place a new field must be added.
- **Verifikation:** unit tests asserting prompt schema ⊇ validator
  field list for the covered groups; `node --check`.
- **Komplexität/Risiko:** M / medium. **Agent: Codex**.

### P35-05 — Calibrate World findings → Architect operations
- **Befund:** `applyCalibrationFinding` (29 cases, 10 fixable) and the
  Architect operation model are disconnected; findings are dead ends
  (AI Tools audit §3.4, Health Check audit §4).
- **Ursache:** two parallel patch systems.
- **Betroffene Dateien/Funktionen:** `worlds/app/calibration.js`
  (`calibrateStructuralFindings`, `applyCalibrationFinding`),
  `worlds/app/architect.js` (operation types, staging),
  `worlds/app/calibration-ui.js` (fixable list).
- **Ziel:** the 10 directly-fixable finding types map to operation
  types and can be staged/applied as one Architect job with review/undo;
  report-only findings stay reports.
- **Erforderliche Änderungen:** mapping table + converter; "stage all
  fixable findings" action in the Architect review; keep deterministic
  fixes non-destructive (awareness/access rules unchanged).
- **Abhängigkeiten:** P35-01. `PHASE 3.4 IN PROGRESS` (`calibration.js`,
  `calibration-ui.js` modified by Phase 3.4).
- **Akzeptanzkriterien:** each of the 10 fixable types round-trips
  finding → operation → staged draft → validated apply; an unfixable
  finding is never converted.
- **Verifikation:** deterministic Node tests per finding type on fixtures.
- **Komplexität/Risiko:** M / medium. **Agent: Codex**.

### P35-06 — Playability gate in Builder/Architect review
- **Befund:** neither tool runs `worldDirectoryHealth` or any survival
  check on generated/staged output before apply (AI Tools audit §5.5).
- **Ursache:** gates live only in the Health Check panel.
- **Betroffene Dateien/Funktionen:** `worlds/app/calibration.js`
  (`worldDirectoryHealth`, `simulateWorldSurvival` — Phase 3.4),
  `worlds/app/architect.js` (review), `builder-ui.js` (review),
  `worlds/composition/editor.js` (ports).
- **Ziel:** review step shows directory score and survival result
  (24 h / 7 d, 30 d on demand) for the staged draft, computed on a clone.
- **Erforderliche Änderungen:** call the existing functions on the staged
  draft via composition ports; render score + blockers; block Apply only
  on blocking delta-validation failures, not on pre-existing issues.
- **Abhängigkeiten:** **PHASE 3.4 IN PROGRESS** — `simulateWorldSurvival`
  must be committed first; P35-03 (staged draft exists).
- **Akzeptanzkriterien:** a staged world with a removed kitchen shows
  the survival blocker before Apply; a healthy fixture passes; the
  editing draft and any live timeline are unchanged by the gate.
- **Verifikation:** reuse Phase 3.4 survival fixtures (household,
  missing, alternative, finite, school); no LLM call.
- **Komplexität/Risiko:** M / medium. **Agent: Codex** (simulation
  integration).

### P35-07 — Static supply findings in Health Check
- **Befund:** `calibrateStructuralFindings` contains zero supply checks;
  a world with no kitchen still reports "Structure is Healthy"
  (Health Check audit §11).
- **Ursache:** Phase 3.3 supply was added to editor + runtime, never to
  the deterministic checks.
- **Betroffene Dateien/Funktionen:** `worlds/app/calibration.js`
  (`calibrateStructuralFindings`), `worlds/app/travel.js`
  (`findWorldTravelPath` with `npcId`), `worlds/app/editor/definition.js`
  (supply validation, already present).
- **Ziel:** new `report_*` findings: NPCs with needs/health enabled but
  no reachable food/water/sleep/rest/hygiene (and medical where the
  health profile progresses); concrete supply entities missing, misplaced
  or with quantity ≤ 0; enabled-flag inconsistencies.
- **Erforderliche Änderungen:** static checks only, using the existing
  reachability predicate; report-only (supply declarations are author
  decisions); no new score.
- **Abhängigkeiten:** **PHASE 3.4 IN PROGRESS** only for shared-file
  hygiene (`calibration.js`); the checks themselves do not depend on
  `simulateWorldSurvival`.
- **Akzeptanzkriterien:** removing a kitchen from a Phase 3.3 fixture
  yields the expected `report_*` findings; a supplied household yields
  none; `validateWorldData`-invalid supply still fails validation first.
- **Verifikation:** deterministic Node tests on Phase 3.3 fixtures
  (household, missing, alternative, finite); `node --check`.
- **Komplexität/Risiko:** M / low. **Agent: OpenCode**.

### P35-08 — Autonomy Health naming / boundary
- **Befund:** `simulateWorldAutonomyHealth` is a schedule-path counter
  with NPC-blind routing (`calibration.js:1960`); the UI name promises
  simulation (Health Check audit §7, §12).
- **Ursache:** name predates the needs/health/supply runtime.
- **Betroffene Dateien/Funktionen:** `worlds/app/calibration-ui.js:217-227,328-330`.
- **Ziel:** rename the card to "Schedule Travel Health" or add an
  explicit boundary note next to the score; keep the function and score.
- **Erforderliche Änderungen:** UI copy only.
- **Abhängigkeiten:** none. `PHASE 3.4 IN PROGRESS` (`calibration-ui.js`
  is modified by Phase 3.4 — apply after it lands).
- **Akzeptanzkriterien:** UI no longer implies needs/health simulation;
  score and behaviour unchanged.
- **Verifikation:** render check in an isolated browser context;
  `node --check`.
- **Komplexität/Risiko:** S / low. **Agent: OpenCode**.

### P35-09 — Central model-suitability storage
- **Befund:** no durable model registry; Fetch Data writes only into the
  world draft; catalog cache is in-memory with 300 s TTL
  (Model Suitability audit §1.2-1.3, §3).
- **Ursache:** no storage record was ever designed for measured results.
- **Betroffene Dateien/Funktionen:** `infrastructure/persistence/state.js`
  (prefetch list, `repairLoadedState`, `HordeDB.setMultiple`),
  `app.js:20-84` (`HordeDB`).
- **Ziel:** one `modelSuitability` HordeDB record keyed by
  `(provider, modelId)` with `modelDigest`/`modelVersion`, catalog
  snapshot, `testVersion`, `parameters`, `runs[]`, `aggregate`, and
  `supersededBy`; staleness visible (test-version change, digest change,
  TTL). Explicitly **not** in `globalSettings` (mirrored to
  `localStorage`) and **not** per world.
- **Erforderliche Änderungen:** record shape + normalisation + load/save
  via the existing prefetch path; no new database.
- **Abhängigkeiten:** none. `PHASE 3.4 IN PROGRESS` only if `app.js`
  needs a touch (prefer `state.js` only).
- **Akzeptanzkriterien:** saving and reloading state preserves entries;
  a digest change creates a new key and marks the old one superseded;
  `globalSettings` mirror is unchanged.
- **Verifikation:** Node unit tests for normalisation and keying on
  isolated fixtures; no browser data touched.
- **Komplexität/Risiko:** M / medium. **Agent: Codex** (persistence).

### P35-10 — Basic suitability suite + metrics recording
- **Befund:** no measured suitability; Builder/Architect/Lore record no
  latency/token/error data (Model Suitability audit §1.4, §2).
- **Ursache:** no evaluation runner; `onSettled` unused outside turns.
- **Betroffene Dateien/Funktionen:** new runner module under
  `worlds/app/` (composition-wired), `worlds/model-client.js`
  (`onSettled`), `builder-ui.js`, `architect.js:742-802`,
  `worlds/app/editor/lore-ui.js:205-235`, P35-09 store.
- **Ziel:** versioned `suitability-v1` basic suite — connectivity,
  `json_object` conformance, one schema echo, one entity-binding fixture,
  one world-generation fixture scored by `validateWorldData` /
  `validateWorldReferences` / `buildWorldLintReport` /
  `worldDirectoryHealth`; fixed parameters (`temperature: 0`), one run
  per area; plus `onSettled` recording for Builder/Architect/Lore.
- **Erforderliche Änderungen:** runner reusing `HordeWorldModelClient.json`
  and production validators (deterministic scorers only, no LLM judging);
  results written to the store.
- **Abhängigkeiten:** P35-09; P35-02 for Builder metrics.
- **Akzeptanzkriterien:** basic suite runs against a mock provider with
  zero live calls and stores per-area verdicts; a model failing
  structured JSON is flagged per area, not globally.
- **Verifikation:** mock-provider Node tests; cost/token counts asserted.
- **Komplexität/Risiko:** L / high. **Agent: Codex** (evaluation
  pipeline, token costs).

### P35-11 — Feed suitability into ranking and capability cards
- **Befund:** `rankStructuredModels` ranks by catalog flags, capacity,
  recency and price only; `verifyModelCapabilities` and
  `populateModelInfoCard` duplicate the same flag logic
  (Model Suitability audit §5).
- **Ursache:** no measured data to feed the ranking.
- **Betroffene Dateien/Funktionen:** `worlds/app/calibration.js:663-717`,
  `infrastructure/providers/catalog.js:35-127`,
  `chat/characters/editor-ui.js:334-409`, `chat/characters/editor-ui.js:203-292`
  (`fetchModelData`).
- **Ziel:** ranking prefers measured pass rates over the heuristic
  (heuristic stays as pre-test hint); cards show per-area verdicts and
  staleness; Fetch Data records a catalog snapshot (context, price,
  `created`, `expiration_date`, digest when present) into the store
  **without** creating a test result.
- **Erforderliche Änderungen:** one shared capability-rendering function;
  ranking input extended with store aggregates; Fetch Data side-effect.
- **Abhängigkeiten:** P35-09, P35-10.
- **Akzeptanzkriterien:** a model with measured JSON failures ranks below
  an untested-but-capable model only when measured data exists; stale
  entries are flagged, not hidden; Fetch Data still only writes the world
  draft as before, plus the catalog snapshot.
- **Verifikation:** unit tests for ranking with fixture stores;
  `node --check`.
- **Komplexität/Risiko:** M / medium. **Agent: OpenCode**.

### P35-12 — Full suitability suite and per-use-case defaults
- **Befund:** suitability is one implicit global notion
  (`structuredModelFor` chain for all structured work);
  instruction-following, intent, binding, narration and context handling
  are unmeasured (Model Suitability audit §2, §4).
- **Ursache:** only the basic tier was ever contemplated.
- **Betroffene Dateien/Funktionen:** P35-10 runner, fixtures under
  `worlds/tests/`, `worlds/app/calibration.js:719-724`
  (`structuredModelFor`), `worlds/app/turn/` binding/intent validators,
  `receipt-validation` / `narration-guard`.
- **Ziel:** optional full tier on top of basic: instruction-following
  battery, intent/binding sets, consistency + autonomy dry-run,
  NPC-decision fixtures, narration gates, context-size ladder; per-use-case
  defaults (builder, architect, calibration, narration, intent) instead
  of one chain; cost controls (basic first, cache by digest, reuse
  `onSettled` observations).
- **Erforderliche Änderungen:** additional versioned fixtures and
  deterministic scorers reusing production validators; per-use-case
  selection reading the store.
- **Abhängigkeiten:** P35-10, P35-11. `PHASE 3.4 IN PROGRESS` if
  `calibration.js` is touched before Phase 3.4 lands.
- **Akzeptanzkriterien:** full suite produces per-area, per-use-case
  verdicts; a model good at narration and bad at structured JSON is
  shown as such; re-running against an unchanged digest reuses cached
  results.
- **Verifikation:** mock-provider tests for scorers; one opt-in live run
  is a manual, owner-approved step — not part of automated verification.
- **Komplexität/Risiko:** L / high. **Agent: Codex**.

### P35-13 — Bridge static-file / catalog regression gate
- **Befund:** four `worlds/npc-*.js` modules were never registered in
  `STATIC_FILES`; a stale bridge served HTTP 400/404 while tests mocked
  the routes (Storage Bridge audit §4, §7). The fix is uncommitted.
- **Ursache:** no test asserts that every `index.html` script is served.
- **Betroffene Dateien/Funktionen:** new test under `worlds/tests/`
  (`test` branch), `horde_mcp_bridge.py` (`STATIC_FILES`, `/living-worlds/catalog`).
- **Ziel:** a gate that imports the handler table / starts the bridge on
  a non-live port and asserts: (a) every local `<script src>` in
  `index.html` returns 200; (b) `/living-worlds/catalog` returns 200
  with the `worlds`/`timelines`/`deletedTimelines` shape.
- **Erforderliche Änderungen:** test only; run it against a throwaway
  instance, never the live port.
- **Abhängigkeiten:** none. `PHASE 3.4 IN PROGRESS` if
  `horde_mcp_bridge.py` is being edited concurrently.
- **Akzeptanzkriterien:** gate fails when a script tag is unregistered
  (demonstrated by temporarily removing one entry in the test harness);
  passes on the current tree.
- **Verifikation:** the gate itself; `python -m py_compile horde_mcp_bridge.py`.
- **Komplexität/Risiko:** M / low. **Agent: OpenCode**.

### P35-14 — AI Deep Audit severity validation
- **Befund:** `runAIWorldAudit` accepts model-supplied severities without
  validating them against the known enum (`calibration-ui.js:536-649`,
  Health Check audit §8).
- **Ursache:** trust in model output shape.
- **Betroffene Dateien/Funktionen:** `worlds/app/calibration-ui.js`
  (`runAIWorldAudit`, `applyAIWorldFix`), `worlds/app/defaults.js:306-314`
  (`AI_AUDIT_FIELD_WHITELIST`).
- **Ziel:** invalid severities are normalised to a safe default or the
  finding is rejected and counted; the existing field whitelist and
  existence guards stay untouched.
- **Erforderliche Änderungen:** severity validation at parse time.
- **Abhängigkeiten:** none. `PHASE 3.4 IN PROGRESS` (`calibration-ui.js`
  modified by Phase 3.4 — apply after it lands).
- **Akzeptanzkriterien:** a mocked audit payload with an invalid severity
  produces no unvalidated finding; valid payloads behave as before.
- **Verifikation:** deterministic Node test with a mock transport.
- **Komplexität/Risiko:** S / low. **Agent: OpenCode**.

## 4. Recommended implementation order

1. **P35-13** (bridge gate, independent) and **P35-08** (UI copy, after
   Phase 3.4 lands) — quick, de-risking.
2. **P35-01** — unblocks Builder, Architect and calibration mapping.
3. **P35-09** → **P35-10** — suitability storage, then basic suite
   (metrics sink exists before the transport re-route needs it).
4. **P35-02** → **P35-03** → **P35-04** — Builder pipeline on the shared
   transport, staged apply, single schema source.
5. **P35-05** → **P35-07** — calibration findings into the operation
   model; static supply checks.
6. **P35-06** — playability gate, only after Phase 3.4 commits
   `simulateWorldSurvival`.
7. **P35-11** → **P35-12** — ranking/cards, then the optional full suite
   and per-use-case defaults.
8. **P35-14** — any time; independent.

Agent split: **OpenCode — P35-07, P35-08, P35-11, P35-13, P35-14**
(5 tasks). **Codex — P35-01, P35-02, P35-03, P35-04, P35-05, P35-06,
P35-09, P35-10, P35-12** (9 tasks).

## 5. Out of scope / open questions

- Economy, farming, supply chains, trade, NPC shopping, capacity/occupancy
  modelling, LLM calls for deterministic checks, changes to
  `npc-needs.js`/`npc-health.js` definitions, and any change to active
  play timelines — explicitly out of scope, as in the Health Check audit §11.
- Does the Phase 3.4 `simulateWorldSurvival` API (signature, return
  shape, progress/cancel) match what P35-06 assumes? Confirm against the
  committed Phase 3.4 code before starting P35-06.
- Which providers return model digests (Ollama `/api/ps` vs hosted
  catalogs)? P35-09 must degrade gracefully to `created`/`expiration_date`
  when no digest exists.
- Should `worlds/media/` copies be retained at all, given 13 of 23 are
  byte-identical to tracked assets? (Repository audit §5/§6.)
- The exact baseline of the "1.052" status run is unrecoverable; the
  Phase 3.5 plan does not depend on it.
