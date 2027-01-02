# Phase 3.3: Location Facilities Audit

Audit date: 2026-12-30. Audit only — no productive implementation in this task.
Scope: `worlds/npc-needs-environment.js`, `worlds/npc-needs.js`,
`worlds/npc-goal-actions.js`, `worlds/app/editor/locations-ui.js`,
`worlds/app/editor/definition.js`, `worlds/app/economy.js`, the existing
Inventory / Interactable system and the Activity Lifecycle.
Method: source inspection against the local working tree (HEAD `c76006e`
plus uncommitted changes); no behaviour was changed for this audit.

## Executive conclusion

No location-facility system exists. There is no `facilities` field, no
facility vocabulary, no facility selector in the editor, and no goal or
activity that travels to a place *because* the place provides food, water,
sleep, rest, hygiene, toilet use, medical care or entertainment.

What exists is a partial, item- and object-centred substitute:

- Needs decay over world time and can be reduced by *confirmed* effects of
  consumed items or interactable transitions that carry authored
  `properties.needEffects` (and, for health, `properties.healthEffects`).
- `npcActivityRules` can turn a need threshold into a situational goal, and
  the goal engine already consumes, takes and uses local resources, searches
  known places, and routes through known, access-checked exits.
- Location `environmentProfile` values only *modulate* need decay passively
  while the NPC is already there; they never attract the NPC.

The minimal extension therefore reuses all four layers and adds only:
(1) a small facility vocabulary + `location.facilities` data field with
editor support, (2) a mapping facility → need/cause + a confirmed
facility-use effect, and (3) one facility-aware goal branch that picks a
known, reachable facility location and uses the existing route / activity /
confirmation machinery. No new backend, database, economy simulation or
parallel system is needed.

## 1. Needs (`worlds/npc-needs.js`)

- Six need categories with cause-level values: `sustenance` (hunger, thirst),
  `rest` (fatigue, physicalExhaustion, mentalExhaustion), `comfort`
  (cold, heat, hygiene, bodilyNeeds, pain), `safety`, `social`, `engagement`
  (`definitions`, lines 4–11). This already covers every requested facility
  target except a distinct toilet/hygiene split (both map to `comfort`).
- `tick()` advances causes by elapsed world minutes, applies registered
  influence providers, and is idempotent per minute. `applyConfirmed()`
  (lines 183–217) only accepts a committed proof with a stable ID, rejects
  replay, and records the proof ID. `registerInfluence()` allows optional
  providers without stopping the tick on provider errors.
- `tick()` / `applyConfirmed()` deliberately create neither goals nor
  activities (see `worlds/NPC_BASIC_NEEDS_IMPLEMENTATION.md`).

## 2. Environment input (`worlds/npc-needs-environment.js`)

- Optional semantic environment input: 11 numeric fields (0–100) plus
  `temperature` (`safety, privacy, restfulness, socialStimulation,
  intellectualStimulation, cleanliness, lighting, noise, shelter,
  waterAccess, foodAccess`).
- Precedence in `resolve()`: confirmed dynamic `locationState.
  environmentProfile` > authored `location.environmentProfile` > cached
  semantic result. `acceptSemanticResult()` validates and caches by a
  signature of description / conditions; **no model caller is connected**.
- `influence()` only *increases* or slightly decreases decay for
  `comfort`, `rest`, `safety`, `social`, `engagement` (e.g. high
  `restfulness` slows fatigue, low `cleanliness` worsens hygiene). It never
  reduces `sustenance` (hunger/thirst), never represents sleep, toilet,
  medical care or entertainment as an action, and never moves the NPC.
  `waterAccess` / `foodAccess` are accepted and validated but have **no
  effect** in `influence()`.

## 3. Goals and Activity Lifecycle (`worlds/npc-goal-actions.js`)

- `updateSituationalGoals()` (line 346) turns `world.npcActivityRules`
  (`trigger: { need, cause?, atLeast }` → goal) into runtime goals when a
  need/cause threshold is crossed, and completes/abandons them when the
  trigger clears. This is the natural hook for facility goals.
- `selectNpcGoal()` (line 475) merges authored, personality, situational and
  pool goals, respecting `goalAutonomy` (low/medium/high/paused).
- `decideNpcGoalStep()` (line 1100) already handles `definition.resource.need`:
  consume a suitable `item_consume`, use a suitable `interactable_transition`,
  take a suitable item, route to an observed resource, or search known
  places. Suitability is `properties.needEffects` with a negative delta for
  the need/cause — i.e. today, "eating" requires an individual food item
  with authored effects.
- `npcGoalRouteStep()` (line 977) is a cost-ordered search through places
  the NPC knows (`knowsNpcPlace`), honouring door / `requiredItem` /
  `unlockedExits` access and returning only registered linked options
  (`actor_move`, `interactable_transition`, `item_transfer`). Blocked routes
  record `goalRoute` with `missing_access_item` / `closed_connection`.
- `syncNpcActivities()` (line 267) mirrors goal states into
  `state.activityRegister` with statuses pending/active/suspended/blocked/
  completed/failed/abandoned, elapsed active minutes, progress and
  transition history, driven by confirmed events. The lifecycle itself is
  goal-driven; a facility goal needs no new lifecycle.
- Confirmation: `worlds/app/npc-simulation.js` (around line 584) applies
  `needEffects` / `healthEffects` via `HordeNpcNeeds.applyConfirmed` /
  `HordeNpcHealth.applyConfirmed` **only** after a committed
  `item_consume` or `interactable_transition` step. Other effect types have
  no confirmed need/health application.

## 4. Editor, definition, economy (`locations-ui.js`, `definition.js`, `economy.js`)

- `locations-ui.js` edits per-location fields including `shop` stock
  (item/price/quantity/maxQuantity/regenPerTurn, lines 953–1082). There is
  no environment-profile editor and no facility UI. `definition.js` does
  not normalize or validate `environmentProfile` or any facility field
  (grep: no matches); location normalization is generic
  (`normalizeBuilderEntityLocations`, line 849).
- `economy.js` normalizes `location.shop`, seeds and syncs
  `session.economy.markets` from world shops. It is a stock/price model
  only: no buying, payment or consumption path is wired into NPC goal
  decisions, and NPCs do not shop autonomously. Facility design must not
  depend on this.
- Bundled worlds (e.g. `worlds/bundled/vaelora.js`) carry location `shop`
  and `food` numbers as settlement statistics, not as usable facilities.

## 5. Inventory and Interactable system

- Inventory is per-NPC `state.inventory` (item IDs/names) plus world
  `entities` of type `item`; `npcGoalOptions()` (line 858) generates
  `item_transfer` / `item_consume` options, including instanced items
  (`resourceId.startsWith(item.id + '_')`).
- Interactables are world entities whose transitions generate
  `interactable_transition` options (line 954) and are gated by
  `requiredSkills` (checked in `decideNpcGoalStep`, line 1112) and door /
  access state in routing. A facility use can therefore be modelled as an
  authored interactable *or* as a new confirmed effect type — the former
  needs no engine change at all but requires per-room authoring, which is
  exactly what facilities should avoid.
- Dynamic object discovery (`worlds/dynamic-object-discovery.js`) infers
  object families from room text (kitchen → food, etc.) but produces
  interactable candidates, not need satisfaction.

## 6. Facility-by-facility gap analysis

| Requested facility | Need / cause today | Existing behaviour | Gap |
|---|---|---|---|
| Food | `sustenance.hunger` | Only via item with `needEffects`, or interactable with `needEffects` | No place-level "eat here" |
| Drinking water | `sustenance.thirst` | Same item/interactable path only | No place-level "drink here" |
| Sleep | `rest.fatigue` (+ exhaustion) | `environmentProfile.restfulness` only slows fatigue decay | No sleep activity / confirmed recovery |
| Rest | `rest.*` | Same as sleep, passive only | No rest activity |
| Hygiene | `comfort.hygiene` | Low `cleanliness` worsens; no recovery path except items/interactables | No place-level hygiene use |
| Toilet | `comfort.bodilyNeeds` | Cause exists, no provider or action reduces it | Largest single gap: cause is unreachable by any facility |
| Medical care | health (`npc-health.js`), `comfort.pain` | Only `healthEffects` on items/interactables, or `npc_health_change` operation | No place-level treatment |
| Entertainment | `engagement.*`, `social.*` | Only `restfulness`/`socialStimulation` passive modulation | No place-level entertainment activity |

## 7. Minimal extension (no implementation in this task)

1. **Data (smallest possible):** `location.facilities: string[]` drawn from
   a fixed, genre-neutral vocabulary: `food`, `drinking_water`, `sleep`,
   `rest`, `hygiene`, `toilet`, `medical_care`, `entertainment`.
   Normalize + validate in `definition.js` (drop unknown values, dedupe);
   legacy worlds without the field behave exactly as today. Optionally
   derive a default from `environmentProfile` (`foodAccess > 0` → `food`,
   `waterAccess > 0` → `drinking_water`) so existing worlds gain the
   behaviour without re-authoring.
2. **Editor:** one multi-select / checkbox group in `locations-ui.js`
   next to the shop editor. No new panels, no per-item configuration.
   Kitchen = `food` + `drinking_water`; inn = `sleep`, `rest`, `food`,
   `drinking_water`, `hygiene`, `toilet`; clinic = `medical_care`.
3. **Confirmed effect:** one new linked effect type, e.g.
   `facility_use` with payload `{ facility, location_id }`, handled in
   `worlds/app/npc-simulation.js` next to the existing `item_consume` /
   `interactable_transition` branch, mapping the facility to the need/cause
   delta table (and `HordeNpcHealth` for `medical_care`) via
   `applyConfirmed` with the committed event ID as proof. This preserves
   the "only confirmed effects change needs" invariant and replay guard.
   Alternative with zero new effect types: synthesize a facility
   interactable per location at runtime — rejected as less clean because
   it pollutes the world entity list and editor.
4. **Goal branch:** in `updateSituationalGoals()` (or a sibling facility
   provider), when a mapped need/cause crosses a threshold and no suitable
   inventory item exists, create a situational goal
   (`resource: { need, cause, facility }`). In `decideNpcGoalStep()` add a
   facility branch *before* the generic search: pick known, routeable
   facility locations (reuse `npcGoalRouteStep` with the facility location
   as override target, so knowledge and door/key access checks apply
   unchanged), then emit `facility_use` once present. `syncNpcActivities`
   needs no change — the goal already becomes an activity.
5. **Inventory precedence:** keep the current consume/take/use-item order
   first; facilities are the fallback when the NPC carries nothing suitable
   (and, for `sleep`/`rest`, when the current location lacks the facility).
   Shop/economy remains untouched.

Estimated touch points: `definition.js` (normalize), `locations-ui.js`
(UI), `npc-goal-actions.js` (goal + step branch), `npc-simulation.js`
(confirmed application), one effect-type registration in the linked-action
layer, plus tests. No changes to `npc-needs.js` definitions, no new
module, no storage migration beyond an optional field, no backend.

## 8. Risks and open questions

- **Duration / rate:** facility use should have a duration (sleep ≫ drink).
  `activityDurationMinutes` on the goal definition already exists; rates
  must be defined per facility, not per world.
- **Capacity / concurrency:** not modelled today (occupancy is only used
  for social presence). Defer; document as limitation.
- **Access granularity:** routing checks doors/keys, but a facility could
  be restricted (e.g. private bedroom). Reuse `requiredItem` / exit
  checks first; a facility-level `access` field is a Phase 3.4 candidate.
- **Genre neutrality:** vocabulary must stay abstract (`food`, not
  `bread`); genre-specific flavour stays in descriptions/prompts.
- **Do not** implement facilities as `environmentProfile` influences —
  that is passive decay modulation, not confirmed satisfaction, and would
  bypass the proof/replay guarantees of `applyConfirmed`.

## 9. Verification status

- This audit is documentation only. No productive code was changed.
- Existing regression evidence at audit time: Phase-3 world validation
  7/7 (`worlds/tests/runPhase3Validations.js`) and Phase-3.2 unit tests
  12/12 (`worlds/tests/phase32/phase32.test.js`); engine-gate result is
  recorded in the accompanying release documents.
