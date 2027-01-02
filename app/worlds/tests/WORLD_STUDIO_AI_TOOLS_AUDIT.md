# World Studio — AI Tools Audit (AI Builder & Architect Agent)

- Date: 2026-12-30
- Scope: inventory only. No productive files changed, no LLM calls made, no
  regression suites run. Existing audits (`WORLD_HEALTH_CHECK_AUDIT.md`,
  `WORLD_STORAGE_BRIDGE_BUG_AUDIT.md`, `NPC_RESOURCE_SUPPLY_AUDIT.md`,
  `NPC_SURVIVAL_PHASE33_IMPLEMENTATION.md`) were taken as given, not repeated.
- Branch: `test` (`worlds/tests/`). Not committed or pushed.
- Basis: `AGENTS.md`, `docs/development/MODULE_MAP.md` (World Editor row),
  `index.html`, `worlds/app/editor/builder-ui.js`, `worlds/app/architect.js`,
  `worlds/app/editor/definition.js`, `worlds/app/defaults.js`,
  `worlds/composition/editor.js`, `worlds/app/calibration*.js`.

## 1. Entry points

| Surface | UI | Implementation | Model source |
|---|---|---|---|
| AI Builder | `index.html:1739-1848` (`data-tab="w-builder"`) | `worlds/app/editor/builder-ui.js` (`HordeWorldEditorBuilderUi.create`) | Free-text input `#w-builder-model-search`; fallback `editingWorld.model` → `globalSettings.defaultModel` (`builder-ui.js:26`) |
| Architect Agent | `index.html:1701-1736` (`data-tab="w-architect-agent"`) | `worlds/app/architect.js` (`HordeWorldArchitect.create`) | Input `#w-architect-model` → `dataset.recommendedModel` (ranked catalog, ≤ $5/M) → `structuredModelFor(world)` (`architect.js:910`) |
| Calibrate World / Health Check | `worlds/app/calibration-ui.js:229-434` | `worlds/app/calibration.js` | `structuredModelFor(world)` only (`calibration.js:719-724`) |
| World Editor | `worlds/app/editor/controller.js`, `locations-ui.js`, `entities-ui.js`, `society-ui.js`, … | `worlds/composition/editor.js` | — |

Both AI tools operate only on the editor draft (`ports.state.editingWorld`),
never on an active play timeline. Builder saves via `saveWorld()`
(`builder-ui.js:265,421`); Architect saves via `saveState()` +
`verifyWorldPersisted()` after a verified apply (`architect.js:1094-1095`).

## 2. AI Builder — what it actually does

One streaming `fetch` to `apiBase() + '/chat/completions'`
(`builder-ui.js:126-134`), `temperature: 0.7`, `stream: true`,
`response_format: {type:'json_object'}` only if the catalog entry lists
`response_format` in `supported_parameters` (`builder-ui.js:121-124`).
No timeout, no `HordeWorldModelClient`, no usage/latency capture, no retry.
Progress steps 1–5 are fake timers (`builder-ui.js:108-110,145-157`).

After streaming, the raw text goes through exactly three gates:

1. `extractJSON()` + `validateWorldData(..., 'Generated world')`
   (`builder-ui.js:189-190`) — schema check in
   `worlds/app/editor/definition.js:492-879`.
2. `normalizeBuilderEntityLocations()` (`definition.js:881-896`) — rejects
   NPC/item placements that resolve to no existing or generated location.
3. `validateWorldPathways()` (`definition.js:451-490`) — reciprocal-exit
   warnings only, explicitly non-blocking ("Exits will still connect").

Preview shows only name/description, location, entity and lore counts
(`builder-ui.js:209-212`). Then two manual actions:

- **Apply & Overwrite** (`builder-ui.js:244-268`): full replacement of the
  draft, preserving only `id` and `createdAt`, `authoringRevision + 1`.
  Anything the generated object lacks is deleted from the world.
- **Merge & Update** (`builder-ui.js:272-423`): upserts regions/locations/
  factions/entities/lore by ID then name, remaps region/location/faction/
  schedule references, preserves unmentioned current fields, merges
  `mapLayout` and regenerates World Structure. Matched records are
  overwritten field-by-field — including, if present, fields the prompt
  never asked for.
- **Recovery** (`builder-ui.js:427-473`): on parse failure the raw text is
  shown with `displayJSONErrorDiagnostic()` and a manual "Reparse & Apply";
  no LLM repair attempt, no automatic correction.

### 2.1 Capability matrix (Builder prompt schema vs. runtime schema)

The prompt hardcodes a minimal schema (`builder-ui.js:58-98`). Everything
else exists in `validateWorldData()` / the editors but is never requested.

| Area | Prompt requests | Verdict |
|---|---|---|
| World identity / settings | `name`, `description`, `dmPrompt`, `authorNote` | PARTIAL |
| Intro, `startLocationId`, `model`, sampling (`temp`/`maxTokens`/`contextSize`), `hudConfig`, `gameRules`, `presentation`, `outputLanguage`, `settings` | Not requested | MISSING |
| Regions | `id`, `name`, `description` | PARTIAL |
| Locations / rooms | `id`, `name`, `region`/`regionId`, `parentLocationId`, `mapType`, `description`, `appearance`, string `items[]`, `access`, `exits` (`targetLocationId`, `text`, `travelTime`, `mode`, `isOneWay`, `lockState`), `secrets` | PARTIAL |
| Connections / travel | As above; prompt mandates bidirectional unless one-way, open by default | PARTIAL (no `fare`, no string-exit form, no door IDs) |
| NPCs | `id`, `name`, `type:'npc'`, `description`, `startLocation`, `homeLocation`, `locationId` | PARTIAL |
| Personality | `description` only — no `persona`, `background`, `occupation`, `personalitySettings`, `semanticOverrides`, `emotionalSensitivities` | MISSING |
| Relationships / factions | `factions[]` (`id`/`name`/`description` only); no `relationships[]`, no memberships on entities, no `groups[]` | PARTIAL / MISSING |
| Items / inventories | `type:'item'` + `description` + placement; no `quantity`, `properties`, `interactable`, container, `inventory`/`outfit` on NPCs | PARTIAL |
| Interactables | Not requested (only implicitly via location `items[]` strings) | MISSING |
| Needs / Health | No `needProfile` (`worlds/npc-needs.js:19-64`), no `healthProfile` (`entities-ui.js:376`) | MISSING |
| Phase 3.3 basic supply | No `location.basicSupply`, no `environmentProfile.foodAccess/waterAccess` (both validated at `definition.js:536-565`, edited in `locations-ui.js:952-1072`) | MISSING |
| Goals / Activities / Schedules | No `goal`, `goalSteps`, `goalPool`, `longTermGoals`, `shortTermGoals`, `goalActionSteps`, `schedule`, `simulationDepth` | MISSING |
| Place knowledge / initial state | No `placeAwareness`, entity `knowledge`/`secrets` provenance, `startingLives` (`society-ui.js:266-480`), `worldOrigins`, starting quests | MISSING |
| World rules | No `npcActivityRules`, `reactionRules` (`definition.js:566-628`) | MISSING |
| Complete importable definition | `validateWorldData` passes a one-location world; no completeness/health gate | PARTIAL |
| Validation / correction | Schema + placement + non-blocking pathway warnings; manual reparse only | PARTIAL |

**Consequence:** a "complete, playable world" from the Builder is playable
only in the narrow sense of "≥1 location + valid JSON". NPCs have no
schedule, goal, persona, needs or health; locations have no supply; the
world has no starting life, rules or HUD. A Merge into an existing world
keeps those fields only because Merge preserves unmentioned data — Apply
deletes them.

### 2.2 Reusable systems the Builder does not use

- `worldArchitectIndex()` (`architect.js:545-572`) is used only as prompt
  canon context (`builder-ui.js:115`); its batching/index trimming is not.
- `stageWorldArchitectJob()` / `applyWorldArchitectOperation()`
  (`architect.js:242-543`) — staged, validated, undoable application with
  baseline-delta validation. Builder bypasses all of it.
- `HordeWorldModelClient.json()` (`worlds/model-client.js:117-185`) —
  timeout, decode, usage/latency `onSettled` recording. Builder uses raw
  `fetch`.
- `parseWorldArchitectJSON()` / `safeParseJSONRepair` (`architect.js:660-728`)
  — balanced-block extraction + repair. Builder uses plain `extractJSON()`.
- `worldDirectoryHealth()`, `calibrateStructuralFindings()`,
  `simulateWorldAutonomyHealth()` (`calibration.js`) — never run on builder
  output.

## 3. Architect Agent — actual purpose and scope

Conversational, staged expansion/refinement of an **existing** world.
Flow: request + scope (`whole|locations|people|lore`) + policy
(`add_only|fill_gaps|allow_edits`) + detail + batch size
(`index.html:1719-1722`) → **Plan** → explicit **Approve plan & generate**
→ batched generation → **Review** (per-operation checkboxes) → **Apply**
or Discard / Undo. "No generation starts until you approve a plan"
(`index.html:1729`).

### 3.1 Planning

- `worldArchitectRequestedCounts()` (`architect.js:21-37`): regex extraction
  of explicit numbers ("100 rooms", "12 characters", …). If any count is
  present, planning is fully deterministic (`defaultWorldArchitectPlan`,
  `architect.js:57-84`), capped at 2000 per kind, chunked by batch size;
  the LLM planner is skipped and the plan is not allowed to shrink counts
  (`normalizeWorldArchitectPlan`, `architect.js:86-112`).
- Without counts, one LLM call returns `{title, summary, assumptions,
  batches[]}` with the full `worldArchitectIndex()` as context; failure
  falls back to a single-batch deterministic plan (`architect.js:927-937`).

### 3.2 Operations (the real tool set)

18 types (`worlds/app/defaults.js:253-258`): `add_/update_` for region,
location, character, item, group, faction, lore; `connect_locations`;
`add_relationship`; `merge_groups`; `delete_group`. `normalizeWorldArchitectOperation`
(`architect.js:114-205`) aliases ~40 verb/subject spellings and flattens
nested `record`/`fields`/`changes` shapes.

`applyWorldArchitectOperation()` (`architect.js:242-450`) is field-lossy by
construction — it rebuilds records from allow-lists:

- `add_character` keeps `persona`, `goal`, `goalSteps`, `groupIds`,
  `schedule`, `simulationDepth`, `householdId`; **drops** `knowledge`,
  `inventory`, `outfit`, `privileges`, `obligations`, `legalStatus`,
  `goalPool`, `longTermGoals`, `needProfile`, `healthProfile`,
  `personalitySettings`.
- `update_character` allows `goalPool`, `agenda`, `inventory`, `knowledge`,
  `secrets`, `privileges`, `obligations`, `legalStatus` — still no
  needs/health/personality profiles.
- `add_location` keeps `description`, `appearance`, `visuals`, `access`,
  `items`; **drops** `basicSupply`, `environmentProfile`, `secrets`,
  `status`, `hiddenDescription`.
- `add_item`/`update_item` keep `quantity`, `properties` but never the
  `interactable` flag or container.
- No operation for: world basics (`name`/`dmPrompt`/`intro`/`authorNote`),
  `startingLives`, shops, `hudConfig`, `gameRules`, `npcActivityRules`,
  `reactionRules`, `basicSupply`/`environmentProfile`, or deleting a
  location/character/item/faction/lore entry (only groups can be
  merged/deleted).

### 3.3 Access to current definition / validation / safety

- **Index:** `worldArchitectIndex()` — compacted JSON, 90 000-char cap,
  includes regions, locations (incl. `access`, `placeAwareness`, `exits`,
  `secrets`), people (persona clipped 320 chars), items, groups, factions,
  relationships, lorebook. **Omits** `schedule`, `goal`/`goalSteps`,
  `basicSupply`, `environmentProfile`, needs/health/personality profiles,
  `startingLives`, `hudConfig`, `gameRules`. Exact-count batches use the
  even smaller `worldArchitectBatchIndex()` (`architect.js:580-626`,
  6 500–10 000 chars).
- **Transport:** `worldArchitectJSON()` (`architect.js:742-802`) via
  `HordeWorldModelClient.json()` — `response_format` with one retry without
  it on 400/404/422, Qwen3 `reasoning_effort:'none'` on local providers,
  strict repair retry, truncation/reasoning-only diagnostics. No
  `onSettled`, so latency/usage are not recorded.
- **Staging:** `stageWorldArchitectJob()` (`architect.js:452-543`) applies
  operations to a clone in dependency-priority order with retries, runs
  `normalizeAuthoredWorld()`, then validates **only new** problems against
  a baseline (`validateWorldData`, `validateWorldReferences`,
  `buildWorldLintReport`, `worldDirectoryHealth`). Exact-count shortfalls
  are blockers; pre-existing issues are shown separately and do not block.
- **Apply:** fingerprint + `authoringRevision` guard, `ensureWorldDoorIds`,
  `HordeWorldLore.generate()` if the structure index is stale,
  `authoringRevision + 1`, `architectUndo` snapshot, `saveState()` +
  `verifyWorldPersisted()` with rollback on failure
  (`architect.js:1066-1110`). Undo restores the snapshot and saves
  (`architect.js:1055-1064`). Checkpoints (`architectJob` on the world
  record) make batches resumable after failure/cancel.
- **Timeline protection:** changes touch only the editor draft; an active
  play timeline is never mutated. The fingerprint guard rejects applying
  a plan after the draft changed.

### 3.4 Overlap with Builder and Calibrate World

| Aspect | Builder | Architect | Calibrate World |
|---|---|---|---|
| Input | Free-form brief, new or existing world | Free-form request, existing world only | Deterministic findings / fixed LLM passes |
| Output unit | One whole-world JSON object | Typed `operations[]`, staged | `findings[]` with patches |
| Canon context | `worldArchitectIndex()` | `worldArchitectIndex()` / batch index | Pass-specific digests |
| Validation | `validateWorldData` + pathways (non-blocking) | Staged delta validation, blocking | `calibrateStructuralFindings`, `applyCalibrationFinding` (29 cases) |
| Apply safety | Immediate overwrite/merge, no undo | Preview, per-op dismiss, undo snapshot | Per-finding Apply buttons (10 types) |
| Model | Own input; capability card only | `structuredModelFor` fallback | `structuredModelFor` only |

Architect can fix some calibration findings by hand (e.g. `update_location`
exits, `set_place_awareness`-equivalent via `placeAwareness`), but
calibration findings are **not converted** into operations, and the Builder
shares neither the operation model nor the staging/undo machinery.

## 4. Comparison matrix

| Capability | Builder | Architect Agent | Calibrate World |
|---|---|---|---|
| Create world from scratch | SUPPORTED (minimal schema) | MISSING (existing world only) | MISSING |
| Extend existing world | PARTIAL (merge; whole-object overwrite) | SUPPORTED (operations, staged) | PARTIAL (findings only) |
| Regions / locations / rooms | PARTIAL | SUPPORTED | SUPPORTED (structure pass) |
| Exits, travel time, one-way, locks, access | PARTIAL | SUPPORTED (`connect_locations`, `update_location`) | PARTIAL (lock state, reciprocal) |
| NPCs + persona | PARTIAL (description only) | PARTIAL (`add_character` drops profiles) | PARTIAL (people pass) |
| Relationships / groups / factions | PARTIAL (factions only) | SUPPORTED (incl. `add_relationship`) | PARTIAL (society pass) |
| Items / interactables / inventories | PARTIAL | PARTIAL (no interactable flag) | PARTIAL (items pass) |
| Needs / Health / Phase 3.3 supply | MISSING | MISSING | MISSING (see Health Check Audit §1) |
| Goals / Activities / Schedules | MISSING | PARTIAL (goal/schedule on add; no goalPool on add) | PARTIAL (people pass, no goalPool) |
| Place knowledge / starting state | MISSING | PARTIAL (`placeAwareness` on update only) | PARTIAL (structure pass proposes awareness) |
| Full importable definition | PARTIAL | N/A (delta) | N/A |
| Validation & correction | PARTIAL (schema; manual reparse) | SUPPORTED (staged, blocking delta) | SUPPORTED (deterministic + LLM findings) |
| Preview / confirm / undo | PARTIAL (counts only; no undo) | SUPPORTED | PARTIAL (per-finding) |
| Timelines protected | SUPPORTED (draft only) | SUPPORTED (draft only) | SUPPORTED (draft only) |

## 5. Gaps (consolidated)

1. **No shared schema source.** Builder prompt, Architect contracts and
   `validateWorldData` are three hand-written, drifting descriptions.
   Fields added in Phase 3.3 (`basicSupply`) exist in none of the prompts.
2. **No shared generation pipeline.** Builder bypasses `HordeWorldModelClient`,
   robust JSON parsing, staging and undo; Architect bypasses the Builder's
   whole-world path. Two JSON-repair implementations, two progress models.
3. **Field loss on apply.** Architect `add_*` allow-lists silently drop
   profiles/knowledge/supply; Builder Apply deletes everything not in its
   minimal schema.
4. **Incomplete canon context.** Both tools' indexes omit schedules,
   goals, supply and profiles, so generated content cannot respect them.
5. **No playability gate.** Neither tool runs `worldDirectoryHealth` /
   autonomy simulation before apply (Architect shows health only in review).
6. **Calibration findings are dead ends** for the Architect: no conversion
   to operations, no batch "apply all calibration findings as operations".
7. **No model evidence.** Neither records latency, tokens or error rate;
   model choice is catalog metadata only (see `MODEL_SUITABILITY_AUDIT.md`).

## 6. Minimal architecture proposal

1. **One operation layer.** Keep `applyWorldArchitectOperation()` +
   `stageWorldArchitectJob()` as the only apply path. Builder output is
   converted to operations (or staged as a full-world operation set) and
   goes through staging, delta validation and the undo snapshot.
2. **One schema contract.** Generate prompt schemas from the
   `validateWorldData` field lists (single source in `definition.js`);
   extend `add_character`/`add_location` allow-lists with
   `needProfile`, `healthProfile`, `personalitySettings`, `knowledge`,
   `basicSupply`, `environmentProfile`, `interactable`.
3. **One index.** Extend `worldArchitectIndex()` with schedules, goals,
   supply, profiles (clipped); Builder and Architect both consume it.
4. **One transport.** Route Builder generation through
   `worldArchitectJSON()`-equivalent (`HordeWorldModelClient.json` +
   `parseWorldArchitectJSON` + `onSettled` metrics).
5. **Calibration → operations.** Map `applyCalibrationFinding` patch types
   to operation types so a Health Check finding can be staged/applied by
   the Architect instead of a parallel patch system.
6. **Playability gate (reuse, don't rebuild).** Run `worldDirectoryHealth`
   and `simulateWorldAutonomyHealth` on the staged draft and surface the
   score in both tools' review step.

## 7. Recommended implementation order (for Codex)

1. Extend Architect allow-lists + index with Phase 3.3 / profile fields
   (smallest change, unblocks both tools).
2. Central model-suitability storage + basic test (see
   `MODEL_SUITABILITY_AUDIT.md`) and wire `onSettled` metrics into
   Builder/Architect.
3. Re-route Builder generation through the shared transport + JSON parser;
   stage its output as operations; drop the direct overwrite path.
4. Convert calibration findings to operations; add "stage all fixable
   findings" to the Architect review.
5. Add the directory/autonomy gate to both review steps.
6. Full suitability evaluation suite; per-use-case model defaults.

No productive code was changed for this audit.
