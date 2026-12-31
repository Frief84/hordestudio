# Model Suitability Audit — World Studio Model Configuration & Evaluation

- Date: 2026-12-30
- Scope: inventory only. No productive files changed, no LLM calls made,
  no regression suites run. No new evaluation was executed.
- Branch: `test` (`worlds/tests/`). Not committed or pushed.
- Basis: `index.html:1224-1234, 1744-1763`, `worlds/app/editor/controller.js`,
  `chat/characters/editor-ui.js`, `infrastructure/providers/catalog.js`,
  `worlds/app/calibration.js`, `worlds/app/editor/lore-ui.js`,
  `worlds/model-client.js`, `worlds/app/turn/model-transport.js`,
  `infrastructure/persistence/state.js`, `app.js:20-84, 1362-1507, 738`.

## 1. What exists today

### 1.1 Model selection surfaces

| Surface | Element | Behaviour |
|---|---|---|
| World AI Config | `#w-studio-model` + `#w-studio-model-results` (`index.html:1227-1229`) | `setupConfigSearchableDropdown('w-')` (`app.js:1432-1507`): fetches the provider catalog on focus/input, shows top 50 matches, free text accepted; picking a model calls `fetchModelData(m.id, 'w-', editingWorld)` |
| AI Builder | `#w-builder-model-search` + `#w-builder-model-results` | `setupSearchableDropdown('w-')` (`app.js:1367-1430`); picking calls `verifyModelCapabilities(m, 'w-')` only. The typed value is used as-is at generation (`builder-ui.js:26`) |
| Architect Agent | `#w-architect-model` + datalist | `populateWorldArchitectModels()` (`architect.js:817-840`) lists the whole catalog; blank auto-selects the first ranked model ≤ $5/M (`rankStructuredModels(catalog, 60)`) |
| World Lore | per-control input + datalist | `renderWorldLoreModelControls()` (`lore-ui.js:72-101`); mode `none | world | custom` |
| World Agent | `#w-agent-model` | In `setupCatalogModelSearchFields()` (`catalog.js:179-241`) |

**Global vs. world-specific:** `globalSettings.defaultModel`,
`globalSettings.structuredModel`, `globalSettings.consolidationModel`
(`infrastructure/persistence/state.js:53-57`, repaired in
`repairLoadedState()`); per-world `world.model`, `world.worldAgent.model`,
`world.loreGeneration.{mode,model}`. Resolution for structured work is
`structuredModelFor(world)` (`calibration.js:719-724`):
`globalSettings.structuredModel` → `world.worldAgent.model` → `world.model`
→ `globalSettings.defaultModel`. Builder and Architect inputs are **not
persisted** (except inside an Architect job checkpoint); only
`fetchModelData` writes to the world, and only on explicit Fetch/pick.

### 1.2 "Fetch Data" — exactly what it does

`#w-fetch-model-btn` → `fetchWorldModelSettings()`
(`worlds/app/editor/controller.js:530-533`) → `fetchModelData(modelId, 'w-',
editingWorld)` (`chat/characters/editor-ui.js:203-292`).

- Calls `getOpenRouterModels()` (the in-memory catalog, §1.3) and finds an
  **exact** `id` match. No LLM call, no provider probe, no digest fetch.
- On hit: clamps the context slider to `context_length` (step by size band,
  value `min(physical, 16384)`), clamps `maxTokens` to
  `top_provider.max_completion_tokens`, and writes **only** into the
  editing world: `supportedParams`, `contextSize`,
  `modelInputModalities`, `modelOutputModalities`
  (`editor-ui.js:256-265`). Persists only when the author later clicks
  Save World.
- Then `populateModelInfoCard()` renders a capability card and
  `updateReasoningVisibility()` adjusts the reasoning controls.
- On miss: toast "Model not found in OpenRouter." (hardcoded wording, even
  for local/custom providers) and hides the card. Nothing is stored.

### 1.3 Catalog, registry and capability cache

- `getOpenRouterModels(force)` (`infrastructure/providers/catalog.js:21-33`)
  delegates to `getCompanionOutputModels('text', force, provider)`
  (`virtual_humans/frontend/companion-image-provider.js:61`), which hits
  the active provider's `/models` via `providerApiBase()`.
  Providers: `TEXT_PROVIDER_IDS` (`app.js:738`):
  `openrouter, gptproto, nanogpt, nvidia, bedrock, horde, custom, local`.
- Cache: in-memory only — `openRouterModels`, `modelCatalogSource`,
  `modelCatalogFetchedAt` (`app.js:1362-1365`). TTL 300 s, keyed by
  provider + base URL; never persisted, never shared across tabs.
  `normalizeProviderCatalogModel()` (`catalog.js:4-19`) spreads the raw
  provider entry (so provider-specific fields survive) but extracts no
  digest/version explicitly and no capability verdict.
- `getSettingsProviderCatalog()` (`catalog.js:129-162`) fetches `/models`
  directly per provider for Settings; separate from the text cache above.
- There is **no model registry** and **no capability cache on disk**:
  nothing maps a model ID to measured behaviour. The only "suitability"
  signals are catalog-declared parameters:
  - `verifyModelCapabilities()` (`catalog.js:35-127`): context length,
    price, `tools`/`tool_choice`, `response_format`/`structured_outputs`
    → heuristic badge Class S / A / C. No test call.
  - `rankStructuredModels()` (`calibration.js:663-717`): filters
    `json && textOnly && context ≥ 32k && (maxOutput unstated || ≥ 8000)
    && price present && not expired && not :batch`, sorts by
    `structuredCapabilityBand()` (maxOutput, context, price) then recency
    then price. Used by the structured picker, Architect auto-select,
    calibration UI and world-agent defaults.

### 1.4 World Lore Model Test

`testWorldLoreModel()` (`worlds/app/editor/lore-ui.js:205-235`), wired by
`wireWorldLoreModelCheck()`: catalog-membership check + one
`HordeWorldModelClient.json()` call with `max_tokens: 64`, `temperature: 0`,
`response_format: {type:'json_object'}` demanding `{"ok": true}`, 30 s
timeout, reports elapsed ms. **Result is shown only** — not stored,
not scored, not reused by any other surface. This is the only
"model test" in the World Studio.

### 1.5 Existing measurement infrastructure (reusable)

- `HordeWorldModelClient.json()` (`worlds/model-client.js:117-185`) records
  `attempt()` = `{outcome, status, durationMs, usage, providerTiming}`
  through the `onSettled` callback. **Builder ignores it** (raw fetch);
  **Architect ignores it** (`worldArchitectJSON` passes no `onSettled`).
- Turn path normalises usage and aggregates attempts:
  `worldReportedModelUsage()` / `recordWorldModelAttempt()`
  (`worlds/app/turn/model-transport.js:209-301`), plus
  `latencySummary()` (`model-client.js:289-313`) grouping by
  provider/model/protocol with median/p95. These live in play history, not
  in a model registry.
- Provider-backed tests exist but are ad-hoc: `worlds/tests/npc-goal-provider-browser.test.js`
  (mock provider server, `HORDE_TEST_MODEL` env, counts provider calls),
  `npc-personality-provider-*`, `npc-goal-hierarchy-provider-gameplay.js`;
  `docs/world-local-model-benchmark-2026-10-26.md` (local world-turn
  screening, hardware-specific, not a suite). All other benchmarks
  (`npc-activity-*-benchmark.js`, `phase32/`, `phase33/`) are deterministic
  simulation benchmarks with no LLM involvement.

## 2. Suitability evaluation — current state vs. requirement

| Area | Today | Verdict |
|---|---|---|
| Structured JSON output | Declared `response_format` flag; one `{"ok":true}` probe (Lore) | PARTIAL |
| Instruction following | None (no fixed instruction-following fixture) | MISSING |
| Intent recognition | Production turn pipeline only, unmeasured | MISSING |
| Entity / target binding | Production binding code only, unmeasured | MISSING |
| World generation | Builder output: `validateWorldData` + pathways only | PARTIAL |
| World consistency | `worldDirectoryHealth`, lint, references — used for worlds, not models | PARTIAL |
| NPC decisions | Deterministic `npc-goal-actions` / personality simulators; no model-scoring fixture | MISSING |
| Narration | `receipt-validation` / `narration-guard` exist; no model quality scoring | PARTIAL |
| Context handling | Catalog `context_length` only; no truncation / long-context test | MISSING |
| Latency / tokens / error rate | `model-client` captures per call; never aggregated per model | PARTIAL |

**No standardised, reproducible evaluation exists.** No test version, no
fixed parameter set, no stored results, no per-use-case verdicts. Any
current "capable" label is catalog metadata, not measurement. LLM
self-assessment is nowhere used — that constraint is already met by
omission and must stay that way.

## 3. Storage — recommendation

Reuse the existing single IndexedDB store; add **no** new database.

- `HordeDB` opens one store (`app.js:20-84`, `DB_NAME`/`STORE_NAME`),
  keyed by record name; `infrastructure/persistence/state.js` loads a
  fixed prefetch list (`state.js:227-228`) and writes via
  `HordeDB.setMultiple()`. Add one record, e.g.
  `modelSuitability`, loaded in the prefetch list and normalised in
  `repairLoadedState()` (same pattern as `globalSettings`).
- **Not** in `globalSettings`: it is mirrored to credential-free
  `localStorage` (`writeGlobalSettingsMirror`, `state.js:806-823`) and
  capped in size; evaluation history must not bloat or leak into that
  mirror. **Not** per world: results are provider+model properties and
  must be reusable across worlds.
- Record shape (per model key):

```json
{
  "schemaVersion": 1,
  "provider": "local",
  "modelId": "qwen2.5:14b-instruct-q4_K_M",
  "modelDigest": null,
  "modelVersion": null,
  "catalog": { "contextLength": null, "maxOutput": null, "price": null, "fetchedAt": null },
  "testVersion": "suitability-v1",
  "parameters": { "temperature": 0, "maxTokens": 0, "responseFormat": "json_object" },
  "evaluatedAt": null,
  "supersededBy": null,
  "runs": [ { "suite": "basic|full", "area": "structured_json", "passed": true,
              "score": 1.0, "latencyMs": 0, "promptTokens": 0, "completionTokens": 0,
              "error": null, "at": null } ],
  "aggregate": { "byArea": {}, "errorRate": 0, "medianLatencyMs": 0, "meanPromptTokens": 0, "meanCompletionTokens": 0 }
}
```

- Staleness must be visible: `evaluatedAt`, `testVersion`, and
  `catalog.fetchedAt`/`modelDigest` (when the provider returns one — local
  servers report digests via `/api/ps`; hosted catalogs report `created` /
  `expiration_date`, cf. `rankStructuredModels`). A result is stale when
  `testVersion` differs from the current suite, the catalog digest changed,
  or the entry is older than a fixed TTL; UI must flag it, not hide it.
- Keying: `(provider, modelId)`; digest changes create a new key and mark
  the old entry `supersededBy`, keeping history instead of overwriting.

## 4. Evaluation design (proposal, reusing production validators)

Deterministic scorers only. Every area reuses a production validator so a
"pass" means the same thing in evaluation and in play:

| Area | Fixture & scorer (existing) |
|---|---|
| Structured JSON | Fixed `json_object` requests; parse with `parseWorldArchitectJSON()` / `extractJSON()`; check exact top-level keys and types |
| Instruction following | Fixed instruction set (e.g. "exactly 3 entries, no prose"); count conformance programmatically |
| Intent recognition | Fixed player inputs against a fixture world; score with `resolved-intent` / binding validators, not LLM judgement |
| Entity / target binding | Fixture world with known IDs; check resolved `targetLocationId`/entity IDs exactly |
| World generation | One fixed brief; score with `validateWorldData`, `validateWorldReferences`, `buildWorldLintReport`, `worldDirectoryHealth` |
| World consistency | Same fixture; count reciprocal exits, orphan locations, duplicate names (deterministic findings) |
| NPC decisions | Fixed goal/schedule fixtures; deterministic `npc-goal-actions` / personality evaluation, plus model-proposed operations scored by `stageWorldArchitectJob` delta validation |
| Narration | Receipt/narration gates: `receipt-validation`, `narration-guard` (grounding, no protocol leakage, no invented state) — binary/structured checks, no prose scoring |
| Context handling | Controlled prompt sizes approaching the catalog context; measure truncation/finish_reason and schema survival |
| Latency / tokens / errors | `model-client` `attempt()` via `onSettled` + `worldReportedModelUsage()` normalisation; aggregate error rate and median/p95 latency |

Two tiers:

- **Basic (short):** connectivity, `json_object` conformance, one schema
  echo, one entity-binding fixture, one world-generation fixture scored by
  the validators above. Fixed parameters (`temperature: 0`), fixed prompts,
  one run per area. Target: a few calls, minutes.
- **Full (optional):** basic + instruction-following battery, intent/binding
  sets, consistency + autonomy dry-run (`simulateWorldAutonomyHealth`),
  NPC-decision fixtures, narration gate battery, context-size ladder.
  Results stored per area so a model can be good at narration and bad at
  structured JSON — **suitability is per use case** (builder, architect,
  calibration, narration, intent), never a single global grade. The old
  Class S/A/C badge should be replaced by the per-area verdicts once the
  store exists, keeping the catalog-flag heuristic only as a pre-test hint.

Parameters, prompts and fixture IDs are versioned (`testVersion`); changing
a fixture bumps the version and marks older results stale (§3).

## 5. Overlaps and integration points

- `rankStructuredModels()` / `structuredModelFor()` are the single
  structured-model selection point — feed them the suitability store
  (prefer measured pass rates over the price/capability heuristic).
- `verifyModelCapabilities()` and `populateModelInfoCard()` duplicate the
  same four-flag logic (`catalog.js:35-127` vs
  `chat/characters/editor-ui.js:334-409`); unify behind one function when
  the store lands.
- `worldArchitectJSON()` already implements the transport/retry pattern an
  evaluation runner should reuse instead of a parallel fetch path.
- Turn `recordWorldModelAttempt()` data is a free, continuous sample
  source for latency/token/error statistics — but it stays play-history
  data; evaluation results must be stored centrally per §3.

## 6. Gaps summary

1. No measured suitability anywhere; only catalog-declared flags and a
   heuristic ranking.
2. Fetch Data stores nothing durable (world draft only, until Save);
   catalog cache is in-memory, 5-minute TTL.
3. No digest/version capture; staleness is undetectable.
4. Builder/Architect do not record latency, tokens or errors
   (`onSettled` unused there).
5. Lore Model Test result is ephemeral and single-purpose.
6. No per-use-case model defaults; one `structuredModelFor` chain for all
   structured work.
7. Existing provider tests/benchmarks are ad-hoc, hardware-specific, and
   not stored in a reusable registry.

## 7. Minimal architecture proposal

1. Add the central `modelSuitability` HordeDB record (§3) + normalisation
   in `state.js`; no new database, no per-world duplication.
2. Build one evaluation runner on `HordeWorldModelClient.json()` with
   `onSettled` metrics, versioned fixtures and the production validators
   in §4; basic suite first, full suite as an optional tier.
3. Wire the store into `rankStructuredModels()` / the structured picker
   (measured verdicts first, heuristic as fallback) and into the Builder
   and Architect capability cards.
4. Unify the duplicated capability-flag rendering; extend Fetch Data to
   record catalog snapshot fields (context, price, `created`,
   `expiration_date`, digest when present) into the suitability record
   **without** making it a test result.
5. Keep evaluation results out of world definitions and out of the
   settings mirror; display staleness explicitly.

## 8. Recommended implementation order (for Codex)

1. Central suitability storage + normalisation (no UI yet).
2. Basic evaluation suite with deterministic scorers; store results.
3. Feed results into `rankStructuredModels()` and the Architect
   auto-select; surface per-area verdicts in the capability cards.
4. Full evaluation suite + context ladder; per-use-case defaults
   (builder vs. architect vs. narration vs. intent).
5. Record `onSettled` metrics from Builder/Architect generations and
   Lore tests into the same store as usage observations.

No productive code was changed for this audit.
