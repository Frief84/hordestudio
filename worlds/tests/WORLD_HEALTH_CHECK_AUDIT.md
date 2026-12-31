# World Health Check Audit

- Date: 2026-12-30
- Scope: the production World Health Check behind the World Studio audit
  panel, plus preparation for NPC Survival Validation. No code was changed
  and no checks were reimplemented. No productive worlds, timelines, or
  browser data were touched; no regression suites were run.
- Branch: reports belong to branch `test` (`worlds/tests/`). Not committed
  or pushed.

## 1. Entry points and wiring

The panel is rendered by `renderWorldAudit()` in
`worlds/app/calibration-ui.js:229-434` (called via the composition
delegation in `worlds/composition/editor.js`). It runs against
`ports.state.editingWorld` — the **editor draft**, not the active play
timeline — and recomputes on every render. Repairs write to the draft;
nothing persists until the author clicks **Save World**
(`calibration-ui.js:58-70`). The panel composes, top to bottom:

| Section | Function(s) | Type | Score? |
|---|---|---|---|
| Schema / migration | `renderWorldMigrationSection`, `worldMigrationPreview` (`worlds/app/editor/migration-ui.js`) | deterministic | no (current / upgrade needed) |
| Directory readiness | `worldDirectoryHealth` (`worlds/app/calibration.js:34-85`) | deterministic | yes, /100 |
| Calibrate World (deterministic) | `calibrateStructuralFindings` (`calibration.js:87-363`), `applyCalibrationFinding` (`:365-641`) | deterministic | no |
| LLM passes | `runCalibrationPass` / `runCalibrationBatch` (`calibration.js:1548-1680`) + converters | LLM | no |
| Autonomy Health | `simulateWorldAutonomyHealth` (`calibration.js:1800-1856`), UI hardcodes 7 days (`calibration-ui.js:216-227`) | deterministic dry run | yes, /100 |
| Broken references + Structural Lint | `validateWorldReferences` (`calibration.js:2005-2038`), `buildWorldLintReport` (`:1858-2003`), `HordeWorldLore.health` (`assets/worlds/world-lore.js:251-276`) | deterministic | no (binary "Structure is Healthy" if both empty) |
| AI Deep Audit | `runAIWorldAudit` (`calibration-ui.js:536-649`) | LLM | no |
| Structured-model picker | `rankStructuredModels`, `structuredModelFor`, `structuredCapabilityBand` (`calibration.js:643-725`) | provider catalog | n/a |

The health check is **editor-only**: it never runs on load, during play,
or on the active timeline. `HordeNpcNeeds`/`HordeNpcHealth`/
`HordeNpcPersonality` are not referenced by `calibration.js` at all
(grep: zero hits for `basicSupply`, `npcNeeds`, `npcHealth`,
`HordeNpcNeeds`, `HordeNpcHealth`, `foodAccess`, `waterAccess`) — a fact
that matters for §5.

## 2. World Schema / Migration

- Current version: `WORLD_SCHEMA_VERSION = 4`
  ("Roles, knowledge provenance & consequence lifecycle"),
  `worlds/app/defaults.js:42-44`.
- Detection: `worldSchemaVersion()` (`worlds/app/editor/definition.js:19-22`)
  reads `world.schemaVersion || world.directoryVersion || 0`.
- Upgrade: `upgradeWorldSchemaData(sourceWorld)` (`definition.js:34-260`)
  clones, folds legacy parallel collections into the canonical arrays
  (`places`→`locations`; `people`/`npcs`→`entities[type=npc]`;
  `items`→`entities[type=item]`; `households`/`families`→`groups`), then
  assigns stable IDs and canonicalises references. Gated by
  `validateWorldData()` (`definition.js:492+`).
- UI: `worldMigrationPreview` runs the upgrade on a clone and shows the
  change list; the apply path validates, saves, and verifies persistence
  before reporting success (`migration-ui.js`, ports include
  `validateWorldData`, `verifyWorldPersisted`, `saveState`).
- Load path: `infrastructure/persistence/state.js:207` normalises worlds
  already at/above the current version; `:662` upgrades bundled worlds
  below it. **No health score** is derived from schema state; an
  unmigrated world shows an upgrade banner, and calibration findings for
  legacy gaps are surfaced via the `directory_gap_*` roll-up (§3).

## 3. Directory Readiness (`worldDirectoryHealth`)

Deterministic. Counts 13 binary completeness counters (each record counts
at most once per counter, regardless of how many fields are missing):

| Counter | Condition |
|---|---|
| `thinRegions` | region without description or without tags |
| `thinLocations` | location without description or without tags |
| `unstructuredLocations` | location without `regionId` or `mapType` |
| `thinPeople` | NPC without description or without persona |
| `unplacedPeople` | NPC without `startLocation` or `homeLocation` |
| `unsimulatedPeople` | NPC without schedule **or** without `goal` |
| `ungroupedPeople` | NPC without `groupIds` and without `householdId` |
| `thinItems` | item without description or without `startLocation` |
| `thinGroups` | group without description or without tags |
| `emptyRegions` | region containing no location |
| `buildingLikeRegions` | region named like a building (house, shop, inn, …) containing `room`/`area` locations |
| `invalidContainment` | parent missing, self-referential, or cross-region |
| `isolatedRegions` | (only if >1 region) region with locations but no travel link |
| `incompleteTravel` | exit with unresolved target, empty `mode`, or `travelTime <= 0` |

Score: `100 × (1 − missing / possible)`, floored at 0, where
`possible = locations×3 + regions×3 + people×4 + items×2 + groups×2`
(`calibration.js:82-84`). Every counter contributes exactly 1 to
`missing`, so the score measures *field presence*, not severity, and a
world with no records scores 100 (`possible` is clamped to ≥ 1).
Each issue is tagged with a suggested LLM pass (`Structure` / `People` /
`Items`) and re-appears inside `calibrateStructuralFindings` as a single
`report_directory_gap` finding per counter (`calibration.js:352-360`).
**No runtime effect** — purely an authoring completeness signal.

## 4. Calibrate World (deterministic)

`calibrateStructuralFindings(world, preset)` (`calibration.js:87-363`)
returns findings with `tier: 'structure'`, `severity`, and a `patch`.
`applyCalibrationFinding` (`:365-641`) implements 29 `finding.type` cases;
in the UI only the ten types in `directlyFixableTypes`
(`calibration-ui.js:278`) show an Apply button, the rest are
"needs your call" reports:

| Finding (id prefix / type) | Trigger | Severity | Fixable |
|---|---|---|---|
| `exit_open_*` / `set_exit_lock_state` | exit without lock state, no `requiredItem`/`allowCheckUnlock`, and exit text does not describe a lock | suggestion | yes |
| `schedule_awareness_*` / `set_place_awareness` | NPC's start/home/schedule place is explicitly `unknown` to them | warning | yes |
| `route_awareness_*` / `set_place_awareness` | intermediate place on a real open path between schedule stops is explicitly `unknown` | warning | yes |
| `awareness_*` / `remove_missing_awareness_ref` | `placeAwareness` entry for a deleted NPC/faction | warning | yes |
| `start_location` / `set_start_location` | no valid `world.startLocationId` | warning | yes |
| `context_size` / `raise_context_size` | `world.contextSize` below estimate (world text + preset prompts, chars/3.2) + `maxTokens` + 2048, min 8192 | warning / critical if unset | yes |
| `reciprocal_*` / `add_reciprocal_exit` | non-one-way exit with no return exit and not explained by containment | critical | yes |
| `orphan_*` / `report_orphan` | location unreachable by BFS from the start over exits + containment | critical | no (report; Structure pass proposes a connection) |
| `dupname_*` / `report_duplicate_name` | duplicate location names (name-based resolution) | warning | no |
| `faction_inert_*` / `report_faction_inert` | faction with no members and no territory | suggestion | no |
| `factions_no_relations` / `report_faction_relations` | >1 faction, none states relations | suggestion | no |
| `shop_free_*` / `report_shop_price` | shop entry with falsy price | suggestion | no |
| `shop_empty_*` / `report_shop_stock` | shop entry with no quantity and no `regenPerTurn` | suggestion | no |
| `shop_unattended_*` / `report_shop_vendor` | shop location with no NPC `vendorFor` | suggestion | no |
| `directory_gap_*` / `report_directory_gap` | one roll-up per §3 counter | suggestion (warning if count > 20) | no (routes to LLM pass) |

No score. Deterministic and safe: awareness fixes never touch faction
rules or access rights (explicitly stated in comments,
`calibration.js:130-163`).

## 5. LLM passes (Structure, People, Items, Society)

Definitions: `CALIBRATION_PASSES` (`defaults.js:276-293`); batch sizes
structure 40 / people 10 / items 24 / society 15. Every pass: batched
`POST {apiBase}/chat/completions` via `HordeWorldModelClient.json`,
`max_tokens: 16000`, JSON mode with plain-text fallback, one strict
retry, `parseCalibrationPayload` + `salvageTruncatedPayload` for cut-off
replies. Per-batch failures are collected, not fatal, unless *all*
batches fail and no findings exist (`runCalibrationPass:1584`).
Findings are de-duplicated by `id` across batches. Nothing is applied
until the author clicks Apply; proposals persist in
`ports.calibrationPassState` across re-renders.

| Pass | Work units | Converter | Finding types (severity) |
|---|---|---|---|
| **Structure** | all locations (+ NPC schedule-route gaps, physical topology only, via `findWorldTravelPath(..., {ignoreRequirements:true})`) | `calibrationFindingsFromStructure:1152-1298` | `set_location_description`, `set_location_region`, `set_location_tags`, `set_map_type`, `set_containment` (warning), `set_floor`, `set_region_description`, `set_travel_time`, `connect_location` (critical) — all only fill fields that are currently empty |
| **People** | all NPCs | `calibrationFindingsFromPeople:1300-1421` | `set_entity_location` (warning), `set_entity_home`, `set_persona`, `set_entity_depth`, `set_entity_tags`, `set_entity_group`, `set_schedule` (warning), `set_agenda` (warning), `set_beats` |
| **Items** | all `type: item` entities | `calibrationFindingsFromItems:1423-1464` | `set_item_description`, `set_entity_location` (warning), `set_entity_tags` |
| **Society** | candidate pairs (name mentions, shared home, shared faction, shared start, majors; small cast ≤ 40: all pairs; cap 60) + unaffiliated NPCs | `calibrationFindingsFromSociety:1466-1546` | `set_relationship` (warning if \|score\| ≥ 50), `add_faction`, `set_faction_membership` |

Special case: the Structure pass additionally prepends the deterministic
`set_exit_lock_state` and `set_place_awareness` findings from
`calibrateStructuralFindings` (`runCalibrationPass:1557-1560`).
Society candidate ranking is deterministic
(`calibrationPairCandidates:790-877`); everything else about the passes
is model judgement. **No health score.** Model selection
(`structuredModelFor`): the audit-specific structured model if set,
else the world's own model; `rankStructuredModels` offers only models
reporting JSON output, non-reasoning, ranked by output capacity/recency/
price.

## 6. Structural Lint

`buildWorldLintReport` (`calibration.js:1858-2003`) merges
`HordeWorldLore.health` results (area "World Structure") with its own
checks. `HordeWorldLore.health` (`world-lore.js:251-276`) = `validate()`
plus: structure-index staleness, public-marked secrets, NPC start/home/
schedule places conflicting with `access()` or explicitly unknown in
`placeAwareness()`, and conflicting faction access/awareness decisions.
`validate()` (`world-lore.js:350-397`): duplicate/missing IDs; location
descriptions; prose suggesting restricted access without a structured
`access` rule; unresolved parents/regions; containment cycles;
unresolved exits; invalid `lockState`; unlocked exit carrying key/check
requirements; unspecified lock state into rooms/buildings; invalid
`access` / `placeAwareness` defaults and decisions; invalid knowledge
visibility and dangling `about` references. Severity mapping in `health`:
message matching `/duplicate|cycle|Invalid|ambiguous/` → critical, else
warning.

Lint's own checks (severity in parentheses):

- Duplicate location names (warning); dead-end location — no exits and
  not contained (warning); empty visible description (warning).
- Exit described as locked/padlocked/barred/sealed or "requires a key"
  without `requiredItem` or `allowCheckUnlock` (warning — note: it remains
  traversable).
- One-way-only connection (warning); secret without label (warning),
  without hint (warning), without truth (critical).
- Starting lives: no name (warning), invalid start location (critical),
  missing faction (warning), unknown stat override (warning).
- Reachability sweep from the start location (warning) — containment
  counts in both directions.
- NPCs: no description and no persona (suggestion); major NPC without
  persona (warning); secrets as above; schedule routes impossible under
  **full** rules — `findWorldTravelPath(..., { npcId })`, i.e. access,
  knowledge, locks, fares (warning, aggregated).
- Lorebook entry without keyword (critical), without text (warning);
  duplicate secret labels world-wide (warning).

No score and no auto-fix. `validateWorldReferences` (`:2005-2038`) is
separate: every entity `startLocation`/`homeLocation`/schedule
`locationId` and every exit target must match a location id or name
(case-insensitive); it offers a substring-based "did you mean" fix.
**Overlaps are extensive** (see §8).

## 7. Autonomy Health — what it actually does

`simulateWorldAutonomyHealth(world, days = 7)`
(`calibration.js:1800-1856`), UI calls it with 7 (`calibration-ui.js:217`).
It is a **definition-only counter**, not a simulation:

1. For each NPC, resolve schedule blocks to canonical location IDs, sort
   by time, and for each day in `[0, horizon)` count every consecutive
   pair as one "transition". `horizon` is clamped to 1–30, so the same
   pair is counted 7 (or 30) times.
2. Call `findWorldTravelPath(world, from, to)` **with no `npcId` and no
   session**. Consequences, verified in `worlds/app/travel.js:464-492`:
   - place awareness is **not** consulted (checked only when `npcId` is
     set, `:489`), and `access()` is never consulted at all;
   - initially locked/keyed exits and priced/fare exits are treated as
     impassable (no session inventory, no NPC balance) — i.e. it is
     stricter on doors/fares and laxer on knowledge/access than the real
     engine.
3. Count duplicate `goalSteps` strings; count NPCs with neither persona
   nor description; count exact duplicate `scheduledEvents`
   (`dueTurn|dueMinute|locationId|title`).
4. Append the first 8 `worldDirectoryHealth` issues, mapped to critical
   for Travel/Hierarchy areas, warning otherwise.
5. Score: `100 − impossibleMoves×8 − repeatedBeats×3 − missingKnowledge×2
   − eventCollisions×4 − max(0, 100 − directory.score)×0.35`, clamped
   0–100 and rounded. `stats.providerCalls` is hard-coded `0`.

**It does not use the production NPC simulation at all.** No
`entityStates`, no `session`, no `tickNpcVitals`, no needs, no health,
no goals, no activities (`syncNpcActivities`), no personality/motivation,
no travel time, no day/night, no `basicSupply`, no confirmed effects, no
player presence. It cannot detect: an NPC starving at a known kitchen, a
schedule that is reachable but takes 12 hours, a goal that never fires,
or a supply that is known but locked behind a key the NPC lacks.
The UI copy ("Fast-forward seven days without changing canon. Checks
schedule travel, repetition, identity gaps, event collisions and
directory integrity", `calibration-ui.js:328-330`) is accurate — the
name "Autonomy Health" overstates the coverage.

## 8. AI Deep Audit

`runAIWorldAudit` (`calibration-ui.js:536-649`): serialises the world
(`serializeWorldForAudit`, locations/entities/lorebook clipped at 2400
chars per field) and batches at 35 records per call when the payload
exceeds a token-budget-derived safe size, prepending a canonical
whole-world index. One structured-model call per batch
(`max_tokens: 4000`, 10-minute timeout, one strict "JSON only" retry),
findings de-duplicated by `issue|target_type|target_id|field`.
The prompt audits: misplaced info, geography/containment, travel
(author-defined transport, positive durations), people/society
resolution, starting lives/rules, lorebook contradictions, secret
hint/truth leakage, cross-element contradictions, placeholder text.
Findings are model-supplied `{severity, issue, target_type, target_id,
field, new_value?, fix_description}`; **severity is not validated**
against the three known values. Fixes apply only through
`applyAIWorldFix` (`:651-705`) with the `AI_AUDIT_FIELD_WHITELIST`
(`defaults.js:306-314`) and extra guards (region/parent/location
existence, `mapType` enum, home/start resolution). **No score, no
deterministic verification** — it is the only check that can see
semantic contradictions, and the only one that can invent a wrong fix.

## 9. Overlaps

| Concern | Directory Health | Calibrate (det.) | Lint (+Lore) | Autonomy | LLM passes | AI Deep Audit |
|---|---|---|---|---|---|---|
| Reachability / orphan | isolated regions, incomplete travel | `orphan_*`, `reciprocal_*` | reachability sweep, one-way | impossible schedule transitions (no npcId) | Structure `connect_to` | travel audit |
| Containment / hierarchy | invalid containment, building-like regions | `set_containment` (LLM only) | cycles, parent resolution | (via directory issues only) | Structure `inside`/`role` | containment audit |
| NPC placement | unplaced, unsimulated | awareness fixes | broken refs, impossible routes (with npcId) | identity gap only | People start/home/schedule | people audit |
| Travel completeness | incomplete travel | `set_travel_time` (LLM only) | locked-exit warnings | no travel times used | Structure `travel` | travel audit |
| Secrets / lore | — | — | label/hint/truth, lorebook, label collisions | — | — | secret/lore audit |
| Shops / factions | — | shop_* reports, faction_inert | — | — | Society factions | society audit |
| Needs / health / supply | **none** | **none** | **none** | **none** | **none** | **none** |

Every deterministic check re-derives reachability, containment, and
identity independently rather than sharing a predicate — e.g. three
different BFS/adjacency implementations exist
(`calibrateStructuralFindings:240-269`, `buildWorldLintReport:1957-1966`,
plus `findWorldTravelPath`).

## 10. Production NPC simulation (contrast baseline for §11)

`runLivingWorldTick(world, sess)` (`worlds/app/npc-simulation.js:222-994`)
is what Autonomy Health *does not* call:

- `tickNpcVitals` (`:201-220`): `HordeNpcNeeds.tick`, `HordeNpcHealth.tick`,
  `HordeNpcPersonality.tick`, confirmed-event experience, and
  personality `evaluate`. Needs advance by elapsed world minutes
  (`npc-needs.js:97-182`); health conditions accumulate exposure above
  authored thresholds from need causes and damage/recover general health
  (`npc-health.js:110-221`; default rules e.g. hunger ≥ 65 for 360 min →
  weakness, thirst ≥ 70 for 240 min → dehydration, hygiene ≥ 80 for
  1440 min → illnessRisk). All only on committed state.
- Goals in 10-minute steps (`:846-863`): `selectNpcGoal`,
  `syncNpcActivities`, `decideNpcGoalStep` / `executeNpcGoalStep` via
  the linked-effect reducer, with `worldLinkedMovementVerdict` gating
  movement (knowledge, access, doors, keys). Confirmed steps feed
  `HordeNpcNeeds.applyConfirmed` / `HordeNpcHealth.applyConfirmed` only
  with `{ committed: true, id }` proofs (replay-protected via
  `appliedProofIds`).
- Basic supply: `updateSituationalGoals` (`worlds/npc-goal-actions.js:346-436`)
  creates situational goals when a cause crosses a threshold
  (food hunger ≥ 55, water thirst ≥ 50, sleep fatigue ≥ 60, rest
  physicalExhaustion ≥ 55, hygiene ≥ 60, medical = worst condition
  severity ≥ 20), **only if at least one location declares any supply**
  (`basicSupply` or `environmentProfile.foodAccess/waterAccess > 0`).
  `decideNpcGoalStep` then prefers held/concrete items, then local
  `supply_use`, then a *known* place declaring the supply routed through
  `npcGoalRouteStep` (`:1156-1210`). `supply_use` (registered in
  `effect-registry.js:126-153`) applies fixed relief deltas on commit
  (`npc-simulation.js:596-626`), e.g. food −45 hunger, water −50 thirst,
  sleep −55 fatigue; medical treats the worst condition by 25.
  Abstract food/water come from `environmentProfile` access values;
  concrete supply references an item/interactable entity whose quantity
  is consumed. Supply declarations are editable in
  `worlds/app/editor/locations-ui.js:950-968` and validated in
  `definition.js:544-564` (kinds: food, water, sleep, rest, hygiene,
  medical).
- Schedules: `syncNpcSchedules` (`worlds/app/world-agent.js`) moves NPCs
  to due blocks; goals and player-addressed NPCs defer schedules.
- Background clock: `HordeBackgroundSim.catchUp` (`worlds/background-sim.js:29-53`)
  clones world + session and advances in 60-minute ticks through a
  caller-supplied `advanceActors` callback (wired in
  `worlds/app/session-controller.js:714`); without a callback it is
  clock-only by design.

So the production engine already has: need/health decay, threshold
goals, known-place supply routing, proof-gated relief, and health
consequences. The health check has none of it.

## 11. Preparation: NPC Survival Validation

### Current state (verified)

- **Static coverage: zero.** No check anywhere in the health panel
  inspects `basicSupply`, `environmentProfile.foodAccess/waterAccess`,
  `needProfile`, `healthProfile`, or `npcNeedsEnabled`/`npcHealthEnabled`.
  An author can delete every kitchen and the panel still reports
  "Structure is Healthy".
- **Dynamic coverage in the panel: zero.** Autonomy Health (§7) cannot
  host needs because it has no session/state.
- **But the simulation itself is already proven** — Phase 3.3
  (`worlds/tests/NPC_SURVIVAL_PHASE33_IMPLEMENTATION.md`,
  `worlds/tests/phase33/survival.test.js`) drives the production
  `runLivingWorldTick` on fixture worlds built with the Phase 3.2
  simulation adapter (`buildSimulationContext32` / `buildSession32` +
  `validateWorldData` + `normalizeLivingWorldState`), advancing
  `turnCount` in 60-minute turns (the goal loop inside the tick steps
  in 10-minute increments). Verified results include a 30-day supplied
  household (720 turns, repeated confirmed food/water/sleep/hygiene,
  health > 0), a 7-day boarding school with three NPCs, a blocked-kitchen
  fallback to a reachable well, missing food/water producing health
  consequences, and finite concrete stock depleting to zero without
  regeneration. **What is missing is only the Health Check integration**:
  the panel does not call this machinery, and its fixtures are
  hand-authored, not derived from the author's world.
- Supply model today (per §10): abstract food/water (unbounded, derived
  from access values), abstract/concrete sleep/rest/hygiene/medical.
  Concrete items deplete by quantity; abstract supply never depletes.
  No capacity/occupancy model exists (multiple NPCs may use an abstract
  kitchen simultaneously; concrete stocks are first-come).
- Health consequences exist only in the simulation (§10), never in the
  audit. `bodilyNeeds` has no provider; hygiene recovery exists only
  via the `hygiene` basic supply.

### Required checks, split by kind

**1. Static world validation (deterministic, no LLM, no timeline):**

1. For every NPC with needs/health enabled: at least one supply source
   per required kind (food, water, sleep, rest, hygiene) reachable from
   their start/home/schedule places under authored rules — topology via
   `findWorldTravelPath` with a synthetic session, plus `placeAwareness`
   and `access()` from `HordeWorldLore` (not the no-npcId shortcut).
2. Concrete supply entities exist, are `item`/`interactable`, present at
   the declaring location, and have quantity > 0.
3. `needs`/`health` enabled flags consistent between world and NPC
   profiles; health rules that map to a cause actually tracked by the
   NPC's need profile.
4. Medical: at least one `medical` supply reachable by each NPC whose
   health profile enables conditions that progress (or a finding that
   medical care is intentionally absent).
5. Supply declaration quality: `food`/`water` abstract entries that
   duplicate an `environmentProfile` access value (definition.js already
   rejects this at validation — the audit should only surface it for
   legacy worlds), concrete entries pointing at hidden/unreachable
   entities.

**2. Deterministic long-horizon simulation (no LLM, cloned state):**

1. Build a synthetic session from the world definition exactly as
   `worlds/tests/phase33/survival.test.js` does: `validateWorldData`,
   `normalizeAuthoredWorld`, `buildSession32` equivalent in browser
   terms, `normalizeLivingWorldState`; seed `entityStates` so
   `HordeNpcNeeds.ensure` / `HordeNpcHealth.ensure` initialise.
2. Advance `turnCount` in 60-minute turns and call
   `runLivingWorldTick` per turn (the verified Phase 3.3 pattern;
   24 h = 24, 7 d = 168, 30 d = 720 turns). The UI should offer
   24 h / 7 d and run 30 d on demand only.
3. Record per NPC and horizon: peak cause values, condition onset
   (health rules), `lastSupplyUse` proof count per kind, blocked goals
   (`no_available_supply`, `missing_access_item`, `closed_connection`),
   mortality/incapacitation **only if the profile enables them**,
   concrete stock depletion order (multi-NPC contention emerges
   naturally — no artificial refill).
4. Assert: no cause stays above its worst health-rule threshold for
   longer than the rule's `exposureMinutes` without a confirmed relief;
   report NPCs that survive only because abstract supply is unbounded
   separately from those served by depleting concrete stock.

**Reuse verdict:** reuse the Phase 3.3 harness pattern and
`runLivingWorldTick` + `tickNpcVitals` + `updateSituationalGoals` /
`decideNpcGoalStep` as-is on a *clone* (the `HordeBackgroundSim.tick/catchUp`
clone pattern is the precedent); never mutate `state.editingWorld` or
any live `worldInstances` session. Do **not** extend
`simulateWorldAutonomyHealth` — it has no session and would need to
become a different function. `findWorldTravelPath` with `npcId` +
synthetic session is already the correct reachability predicate; the
`calibrationScheduleRouteGaps` precedent
(`ignoreRequirements: true` for topology-only questions) shows how to
separate "no route exists" from "route blocked by rules". The open
engineering question is extracting a browser-side session builder from
`phase32-simulation-adapter.js` (currently a Node test helper) without
duplicating `buildSession32`.

### Minimal extension proposal for Codex

1. New deterministic function in `worlds/app/calibration.js` (or a
   sibling module wired the same way):
   `simulateWorldSurvival(world, days)` — cloned session via the
   Phase 3.3 builder pattern, §11.2 steps, returns `{ days, findings[],
   stats }` with per-NPC peaks, supply proofs, and blockers. Render as
   a third card next to Autonomy Health; keep Autonomy Health untouched.
   Decide explicitly whether a survival score is shown — the Phase 3.3
   suite asserts outcomes, it does not score them.
2. Static supply findings as a new `report_*` family in
   `calibrateStructuralFindings` (no new score; reuse the existing
   fixable/report split — supply *declarations* are author decisions).
3. Tests in `worlds/tests/` (test branch): reuse the Phase 3.3 fixtures
   and assertions (known kitchen + unknown clinic, kitchen removal,
   concrete depletion, timeline-untouched deep-equal, no LLM calls) and
   add only the panel-integration cases: 24 h run on the author's own
   world definition, and static findings appearing in
   `calibrateStructuralFindings` output.
4. Out of scope, explicitly: economy, farming, supply chains, trade,
   NPC shopping, capacity/occupancy modelling, LLM calls for
   deterministic checks, any change to `npc-needs.js` definitions or
   to the active timeline.

## 12. Gaps summary

- No survival/basic-needs coverage anywhere in the health check
  (static or dynamic) — the largest gap; §11 is the remedy.
- Autonomy Health's name promises simulation; it is a schedule-path
  counter with NPC-blind routing (§7). Either rename it in the UI to
  "Schedule Travel Health" or document the boundary next to the score.
- Three independent reachability/BFS implementations and duplicated
  duplicate-name, dead-end, and secret checks across lint, calibrate,
  and Lore — consolidation would reduce drift but is not required for
  correctness of any single check.
- Directory Health score weights every missing field equally and can
  report 100 on an empty world; treat it as a completeness hint, not a
  quality grade (the UI already says this).
- AI Deep Audit severity is unvalidated and its fixes are only
  whitelist-guarded; it is the sole semantic check and the only one
  that can be wrong in an unobservable way.
- Health-check results are computed from the editor draft only; a
  world can pass every check while its active timeline has NPCs already
  in critical need state — survival validation (§11.2) on a cloned
  *live* session is a possible follow-up, not part of the minimal
  proposal.
