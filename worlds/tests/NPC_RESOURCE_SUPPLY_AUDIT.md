# Phase 3.3 — NPC Resource and Facility Audit

Audit only. No productive code was changed, no tests or test worlds were
created, and no baseline was modified. Working tree: branch `main`
(shared tree also containing `test` inventory), audited 2026-12-30.
This report belongs to branch `test` (`worlds/tests/`); it is **not**
committed or pushed.

Companion (not replaced): `NPC_LOCATION_FACILITIES_AUDIT.md` covers
place-level facilities only. This audit additionally covers inventory
consumption, knowledge/perception, navigation, economy/stock refill,
editor configuration, schedules, and different world sizes.

## 1. Executive conclusion

NPCs can only self-supply through **individual, author-tagged items or
interactables** whose `properties.needEffects` (or `healthEffects`)
reduce a need after a committed effect. There is:

- **no facility system** — no `facilities` field, no facility
  vocabulary, no editor control, no goal branch that travels to a place
  *because* it provides food, water, sleep, hygiene, medicine or rest;
- **no abstract/external supply** — no "kitchen restocks itself", no
  tap, well, pantry or inn rule that creates food/water without an
  authored consumable entity;
- **no NPC shopping** — shops exist as data and refill, but only the
  player buys, through model/session transactions;
- **no discovery of supply places** — routing is restricted to places
  the NPC already knows (`placeAwareness`); unknown facilities are
  never found.

The minimal extension (Section 7) reuses the existing need → situational
goal → route → committed effect → `applyConfirmed` → `need_at_most`
completion pipeline and adds only a location supply declaration plus a
confirmed supply-use effect. No parallel resource system, database,
decision engine or economy simulation is required.

## 2. Existing systems (verified, with references)

### 2.1 Needs and Needs Environment

- `worlds/npc-needs.js:4–11` — six categories, cause-level values:
  `sustenance` (hunger, thirst), `rest` (fatigue, physicalExhaustion,
  mentalExhaustion), `comfort` (cold, heat, hygiene, bodilyNeeds,
  pain), `safety`, `social`, `engagement`. Covers every audited need
  except a distinct toilet/hygiene split (`bodilyNeeds` and `hygiene`
  are separate causes under `comfort`).
- `worlds/npc-needs.js:60–182` (`ensure`, `tick`) — decay per elapsed
  world minute, idempotent per minute, influence providers registered
  via `registerInfluence`. Tick creates no goals/activities. Called
  from `worlds/app/npc-simulation.js:202` (health at `:204`).
- `worlds/npc-needs.js:183–217` (`applyConfirmed`) — only accepts
  `{committed: true, id}` proofs, rejects replay via `appliedProofIds`
  (last 200). This is the single legitimate need-reduction path.
- `worlds/npc-needs-environment.js:4–5, 42–64` (`influence`) — optional
  `location.environmentProfile` / dynamic `locationStates` profile /
  cached semantic result. It only *modulates decay passively* while the
  NPC is already present: cold/heat, dirty, noisy, unsafe, low
  privacy/social/intellectual stimulation worsen causes; high
  `restfulness > 70` slightly slows fatigue. **`waterAccess` and
  `foodAccess` are validated but have no effect.** `acceptSemanticResult`
  (line 28) has no model caller connected. Environment input never
  moves an NPC and never reduces hunger/thirst.

### 2.2 Goals and Activity Lifecycle

- `worlds/npc-goal-actions.js:346–436` (`updateSituationalGoals`) —
  turns authored `world.npcActivityRules` into runtime goals when
  `state.needState.causes[need][cause]` (or category total) reaches
  `trigger.atLeast`. Rule shape is validated in
  `worlds/app/editor/definition.js:568–596`: `trigger`, `resource`
  (need only, no facility), `completion` must be `need_at_most` with a
  lower value. Max 20 rules. When the trigger clears and a completion
  proof exists, the goal completes; otherwise it is abandoned (line
  378–386). Re-arming resets the goal when the trigger returns
  (line 401–425).
- `worlds/npc-goal-actions.js:475+` (`selectNpcGoal`) — merges authored
  primary, short/long-term, personality and situational goals,
  respecting `goalAutonomy` (`paused` returns null).
- `worlds/npc-goal-actions.js:267–345` (`syncNpcActivities`) — mirrors
  goal states into `session.entityStates[npc].activityRegister`
  (pending/active/suspended/blocked/completed/failed/abandoned,
  elapsed active minutes, transitions, `completionProof`). Activities
  are goal-derived; no separate activity engine exists.
- `worlds/npc-goal-actions.js:1512–1548` (`goalCompletionProof`) —
  `need_at_most` is evaluated **only after** the linked executor
  commits (`npc-simulation.js:624–633`).

### 2.3 Inventory and Item Consumption

- Inventory: `session.entityStates[npc].inventory` (IDs/names) +
  `world.entities` of `type: 'item'`. `worlds/npc-goal-actions.js:885–894,
  915–940` (`npcGoalOptions`) offers `item_transfer` take/give/put-down
  for locally present, reachable, unhidden, unexpired items (container/
  blocker state checked).
- Consumption: `worlds/effect-registry.js:99–116` — `item_consume` NPC
  candidates are generated **only for items with
  `properties.npcConsumable === true`** (ownership checked). The
  generic option loop at `npc-goal-actions.js:961–971` surfaces them.
- Confirmed application: `worlds/app/npc-simulation.js:582–596` —
  after a committed `item_consume` **or** `interactable_transition`,
  `properties.needEffects` → `HordeNpcNeeds.applyConfirmed` and
  `properties.healthEffects` → `HordeNpcHealth.applyConfirmed`, with
  the committed event ID as proof. `interactable_transition` is
  generated from `entity.interactable.transitions` at
  `npc-goal-actions.js:941–957` (local, reachable, current-state match).
- **Not editor-exposed:** no editor control writes `needEffects`,
  `healthEffects` or `npcConsumable` (grep in `worlds/app/editor/`:
  no matches). These are data-only authoring hooks, reachable only by
  hand-editing world definitions/JSON or bundled-world source.

### 2.4 Interactables and Location Properties

- Interactables: `type: 'interactable'` entities with
  `interactable.initialState` / `transitions`, plus exit `doorId` /
  `requiredItem` / `lockState` / `allowCheckUnlock`. Doors are handled
  in option generation (`npc-goal-actions.js:868–883`) and routing
  (`:1023–1056`).
- Location properties actually used at runtime: `exits`, `shop`,
  `environmentProfile` (needs environment only), `placeAwareness`,
  `discoverableItems`, `discoveryPolicy`, `population` / `food` /
  `simulateSettlement` (settlement stats, see 2.6). `definition.js`
  does **not** normalize or validate `environmentProfile` (no matches).
  There is no facility/supply field of any kind.

### 2.5 NPC Knowledge and Perception

- `assets/worlds/world-lore.js:294–318` (`placeAwareness`) — known iff:
  visited (`session.placeDiscoveries`), currently there, place-access
  grant, authored `placeAwareness.npcs/factions` rule, or routine
  (start/home location or a schedule block location). Awareness is
  independent of entry rights.
- `worlds/npc-goal-actions.js:47–51` (`knowsNpcPlace`) delegates to the
  `knowsPlace` context supplied by `worlds/app/npc-simulation.js:365–367`
  (`HordeWorldLore.placeAwareness`). Fallback without context: current
  location or `placeDiscoveries`.
- Perception: `worlds/perception.js` pushes `observations` into entity
  state; `worlds/app/npc-simulation.js:370–387` adds witnessed local
  item observations for `item_transfer` candidates. `knowledge_share`
  (`effect-registry.js:126+`) and `spreadWorldKnowledge`
  (`npc-simulation.js:929`) move facts between NPCs, but nothing
  publishes "this room has food/water/sleep" — no such fact exists.
- Dynamic object discovery (`worlds/dynamic-object-discovery.js`,
  `contextual-object-resolution.js`) infers object candidates from room
  prose for player/world-agent proposals; it does not create supply
  and does not teach NPCs facility knowledge.

### 2.6 Navigation and Reachability

- `worlds/npc-goal-actions.js:977–1072` (`npcGoalRouteStep`) — cost-ordered
  BFS over exits, **only through known places** (`:1022`). Closed doors
  require a local key (`item_transfer`) and/or `interactable_transition`
  to `open` as the first step; failure records
  `state.goalRoute = {status:'blocked', blockedReason:
  'missing_access_item' | 'closed_connection'}` (`:1037–1051`).
- `worlds/npc-goal-actions.js:1073–1098` (`npcGoalSearchStep`) — searches
  *known* places for `inventory_contains` / `confirmed_event` goals only.
- Reachability filters: `properties.reachable !== false` and runtime
  `entityStates[id].reachable !== false` for anchors/interactables;
  hidden/expired/container/blocker checks for items. No global "find
  nearest facility" query exists because no facility index exists.

### 2.7 Economy and Existing Resource Mechanisms

- `worlds/app/economy.js:4–32` (`normalizeShopStock`) — per-location
  `shop[]` entries: `item, price, basePrice, quantity, maxQuantity,
  regenPerTurn`. Seeded/synced into `session.economy.markets`
  (`seedMarketsFromWorld`, `syncMarketsWithWorldShops` — only *new*
  entries are added; play state is preserved).
- Refill: `worlds/app/npc-simulation.js:914–925` — when
  `modules.commerce` is on and not a clock-catch-up pass, each market
  stock with `regenPerTurn > 0` grows up to `maxQuantity` per turn.
  This is the only bounded-stock + refill mechanism in the codebase.
- Purchases: player only. `npc-simulation.js:979–987` injects market
  text into the player-facing prompt; `worlds/app/session-state.js:1146+`
  applies model transaction updates to stock. **NPC goal decisions
  never read `session.economy.markets`, never pay, never take shop
  stock.** Shop item names are free text, not linked to `needEffects`
  items. `worlds/app/travel.js:880` has an `unpriced_route_cost` guard;
  there is no NPC currency/budget model to spend.
- Faction `resources` (`economy.js:90`) and settlement `food`
  (`worlds/app/society.js:211–219, 1439–1449`) are abstract statistics
  affecting wealth/unrest/growth — **not** consumed by `npc-needs`.

### 2.8 World Editor

- Locations: `worlds/app/editor/locations-ui.js` edits exits, child
  places, and the shop grid (item/price/quantity/maxQuantity/
  regenPerTurn, lines 953–1082). No environment-profile editor, no
  facility/supply editor.
- Entities: `worlds/app/editor/entities-ui.js` edits NPC
  `needProfile` (line 318–362), world needs/health toggles
  (line 767), goals, schedule, inventory names. No `needEffects`,
  `healthEffects`, `npcConsumable`, interactable-effect editor.
- World/rules: `worlds/app/editor/rules-ui.js:263–336` edits
  `npcActivityRules` as a raw JSON textarea — functional but not
  form-based. `worlds/app/editor/controller.js:32` defaults
  `npcNeedsEnabled` / `npcHealthEnabled` to `true`.
- Definition validation: `definition.js` validates `npcActivityRules`
  (above) and entity goals; locations are normalized generically
  (`normalizeBuilderEntityLocations`). No supply configuration is
  validated anywhere.

### 2.9 Schedules and Recurring Activity

- `worlds/app/world-agent.js:776–930` (`syncNpcSchedules`) — picks the
  latest due block (daily default, or `days`-restricted weekly blocks),
  starts a journey via `startNpcJourney`, or sets
  `currentActivity` / `currentActivitySource = 'schedule'`.
- Arbitration: narrative pins, player-addressed NPCs, journeys and
  **active goals defer the schedule** (`:847–876`); goal actions clear
  a schedule activity for the turn (`npc-simulation.js:597–604`).
  Schedules are descriptive text + destination only — they never
  satisfy a need. A "sleep at 22:00" block moves the NPC; fatigue is
  only passively slowed if the room has `restfulness > 70`.
- Recurring needs are handled by goal re-arming (2.2), not schedules.

## 3. Decision process, traced through productive code

1. **Detecting need:** `npc-needs.js` `tick` advances causes; no
   threshold logic lives there. Detection is solely
   `updateSituationalGoals` comparing cause/category values against
   authored `npcActivityRules.trigger.atLeast`.
2. **Knowing where to satisfy it:** the NPC does not. The rule carries
   only `resource.need` (and optionally cause). `decideNpcGoalStep`
   (`npc-goal-actions.js:1119–1165`) looks, in order: (a) local
   `item_consume` with matching negative `needEffects`; (b) local
   `interactable_transition` with matching `needEffects`; (c) local
   `item_transfer` take of a matching item; (d) a *witnessed/told*
   observation naming a matching item, routed via `npcGoalRouteStep`;
   (e) a search over known places, arriving locally and re-deciding.
   Place *names* are only matched as substrings of the goal text
   (`:985–990`). There is no facility lookup.
3. **Self-discovery:** none for supply. `placeAwareness` learns from
   visits, grants, authored rules and routines; `npcGoalSearchStep`
   visits known places but never learns new ones. An NPC can never
   discover an unknown kitchen, well or clinic.
4. **Selection among known options:** local options first (first match
   in `npcGoalOptions` order), then observed items, then known-place
   search in world order — no distance/cost/quality comparison beyond
   the route BFS cost. Alternative *items* are tried via the blocked-key
   filter (`decideNpcGoalStep:1103–1110`) and new-observation re-arming
   (`updateSituationalGoals:392–399`).
5. **Locked rooms / missing items / empty stocks:** locked doors →
   `goalRoute.blockedReason` (`missing_access_item` /
   `closed_connection`), goal becomes `blocked`
   (`npc-simulation.js:560–577`) and can re-arm on new observations.
   Missing items → search exhausts known places, then returns to the
   search origin (`npc-goal-actions.js:1160–1164`). Empty shop stock →
   **not handled at all** (shops are never consulted). No fallback
   between "consume item" and "go elsewhere" beyond (d)/(e).
6. **Alternatives:** partially — next suitable local item/interactable,
   or another known place in search order. No ranked alternatives, no
   facility fallback, no degradation (e.g. "drink from any source").
7. **Confirmation of satisfaction:** only the committed linked effect
   triggers `applyConfirmed` with the event ID as proof
   (`npc-simulation.js:582–596`); `goalCompletionProof` then checks
   `need_at_most` after commit; `updateSituationalGoals` marks the goal
   completed when the trigger clears and a proof exists. Uncommitted
   narration never changes needs. Gap: completion is evaluated after
   *any* committed step, and `need_at_most` is a state check, so a goal
   can complete on a decay/influence dip without a supply action if a
   proof from an earlier step exists — in practice the proof is only
   recorded from the last committed step, but the check is not tied to
   the specific supply effect.
8. **Resumption of previous activity:** there is no activity stack.
   The previous goal remains in `goalStates`/`goalPool` and can be
   re-selected by `selectNpcGoal`; `activityRegister` records a
   suspended → active transition ("resumed after interruption",
   `npc-goal-actions.js:318–321`). Schedule blocks resume via
   `syncNpcSchedules` once the deferring goal action's
   `currentActivityUntilTurn` lapses. This is best-effort, not a
   guaranteed return-to-previous-activity contract.

## 4. Supply matrix

Legend: SUPPORTED = autonomous, confirmed satisfaction exists today.
PARTIAL = data field / passive modulation / manual authoring only.
MISSING = no mechanism.

| Need / activity | Possible supply | Status | Basis |
|---|---|---|---|
| Hunger | Kitchen, canteen, food stores | **PARTIAL** | Only via `npcConsumable` item with `needEffects` (or interactable). No place-level eating. |
| Thirst | Tap, well, drinks | **PARTIAL** | Same item/interactable path only. `waterAccess` validated, unused. |
| Sleep | Bed, bedroom | **PARTIAL** | `restfulness` slows fatigue decay only. No sleep action, no confirmed recovery. |
| Rest / recovery | Seating, rest rooms | **PARTIAL** | Passive `restfulness` only. |
| Hygiene | Bathroom, shower | **PARTIAL** | Low `cleanliness` worsens hygiene; no recovery action. |
| Toilet | Toilet | **MISSING** | `comfort.bodilyNeeds` cause exists; no provider or action reduces it. |
| Health | Medication, medical facilities | **PARTIAL** | `healthEffects` items/interactables and `npc_health_change` effect only. No place-level treatment. |
| Social | Common rooms, other NPCs | **PARTIAL** | Presence reduces `social.loneliness` in tick (`npc-needs.js:144–149`); `socialStimulation` modulates. No goal to seek company. |
| Entertainment | Books, games, leisure | **MISSING** | `engagement` decay only; `intellectualStimulation` modulates. No entertainment action. |
| Learning | Library, school | **MISSING** | No learning effect, goal type or place semantics. |
| Training | Gyms, training equipment | **MISSING** | No training effect; `physicalExhaustion` only decays/grows. |

Data fields that look like supply but do nothing for needs: location
`environmentProfile` (`foodAccess`/`waterAccess`), location
`population`/`food` settlement stats, shop stock. These are not
supply mechanisms — see 2.1/2.7.

## 5. World sizes

| World | What works today | What breaks / is missing |
|---|---|---|
| Single house | Needs tick, situational goals, local items/interactables if hand-authored with `needEffects`. | No kitchen/tap/bed semantics; author must create one consumable item per need and place it. No discovery. |
| Boarding school, kitchen + canteen | Shop stock with `regenPerTurn` refills (player-facing only). | NPCs cannot eat from canteen; no mealtime supply; schedules move but do not feed. |
| Inn | As above; `shop` (bread, ale) data exists in bundled worlds (e.g. `worlds/bundled/vaelora.js:11`). | Guests/staff cannot autonomously buy or consume; no sleep/hygiene/toilet supply. |
| Village with agriculture + trade | Settlement `food` statistic + society effects; market stock regen. | No production chain, supplier, or NPC purchasing; agriculture is prose/stat only. |

Conclusion: small worlds must **not** be forced to model farms,
suppliers, production chains or waterworks. The existing shop model
already demonstrates the right abstraction pattern — an authored,
bounded, auto-refilling stock — but it is player-only and name-based.
Abstract external supply (e.g. "this kitchen is always supplied") is
therefore the correct minimal model, with optional bounded stock only
where the author wants scarcity.

## 6. Gaps summary

- **Missing:** facility/supply vocabulary on locations; editor UI;
  `needEffects`/`healthEffects`/`npcConsumable` editor; goal branch
  selecting a known, reachable supply location; confirmed supply-use
  effect; NPC shopping; supply discovery; stock awareness by NPCs;
  sleep/hygiene/toilet/entertainment/learning/training actions.
- **Present but not connected:** `environmentProfile` (`foodAccess`,
  `waterAccess`, `restfulness`); shop `regenPerTurn` refill; settlement
  `food`; `knowledge_share` / `spreadWorldKnowledge`; `npcActivityRules`
  JSON editing; schedule blocks naming rooms.
- **Present and usable (data-only):** `needEffects` /
  `healthEffects` on items and interactables; `npcActivityRules`
  (validated, works via raw JSON in the rules editor).

## 7. Minimal architecture proposal

Reuse only: needs, situational goals, `npcGoalRouteStep`,
`npcGoalOptions`, linked effects, `applyConfirmed`,
`goalCompletionProof`, `activityRegister`, `placeAwareness`,
persistence of `entityStates` (supply state, if any, in existing
session state — no new storage).

1. **Data (one optional field):** `location.supply: string[]` from a
   fixed, genre-neutral vocabulary: `food`, `drinking_water`, `sleep`,
   `rest`, `hygiene`, `toilet`, `medical_care`, `entertainment`.
   Normalize/dedupe in `definition.js`; absent = today's behaviour.
   Optional derivation default (no authoring needed): a location with
   `environmentProfile.foodAccess > 0` counts as `food`, `waterAccess
   > 0` as `drinking_water`. Do **not** extend `environmentProfile`
   into an action system.
2. **Editor:** one checkbox group in `locations-ui.js` next to the shop
   editor. No per-item configuration, no new panel. Kitchen =
   `food` + `drinking_water`; inn = `sleep`, `rest`, `food`,
   `drinking_water`, `hygiene`, `toilet`; clinic = `medical_care`.
3. **Confirmed effect:** one new linked effect `supply_use` with
   payload `{ actor_id, location_id, supply }`, registered in
   `effect-registry.js` with an `npcAction` (local-only, only when the
   NPC is at a location declaring the supply). Applied in
   `worlds/app/npc-simulation.js` next to the existing
   `item_consume` / `interactable_transition` branch: fixed
   per-supply delta table → `HordeNpcNeeds.applyConfirmed`
   (`medical_care` additionally → `HordeNpcHealth.applyConfirmed`),
   proof = committed event ID. This preserves the proof/replay
   invariant. Duration via existing `activityDurationMinutes` on the
   goal (sleep ≫ drink), not via a new timer.
4. **Goal branch:** in `updateSituationalGoals` (or a sibling
   provider), when a mapped need/cause crosses its threshold and no
   suitable local item exists, create the situational goal with
   `resource: { need, cause, supply }`. In `decideNpcGoalStep`, after
   the existing consume/interact/take order, pick a *known* location
   declaring `supply` and route with the existing `npcGoalRouteStep`
   (knowledge, doors, keys unchanged), then emit `supply_use` on
   arrival. `syncNpcActivities` needs no change.
5. **Abstract external supply / small worlds:** default `supply` is
   unbounded (no stock, no supplier, no production chain). Bounded
   scarcity is an *optional* second step reusing the shop pattern
   (`quantity`/`maxQuantity`/`regenPerTurn` on the supply entry, refilled
   in the existing `npc-simulation.js:914–925` loop) — only if an
   implementation task explicitly wants it. NPC shopping stays out of
   scope; facilities replace it for basic needs.
6. **Explicitly out of scope:** parallel resource system, new
   database, separate NPC decision engine, mandatory economy
   simulation, facility-level access rules (reuse exits/doors first),
   capacity/occupancy, learning/training semantics (vocabulary can
   grow later without schema change).

Touch points for a later task: `definition.js` (normalize),
`locations-ui.js` (checkboxes), `npc-goal-actions.js` (goal + step
branch), `effect-registry.js` + `linked-world-actions.js` (new effect),
`npc-simulation.js` (confirmed application), tests. No changes to
`npc-needs.js` definitions, `npc-needs-environment.js` semantics, or
persistence format (authored field only; runtime state stays in
existing `entityStates`/`activityRegister`).

## 8. Impact on editor, runtime, persistence

- **World Editor:** one optional multi-select; legacy worlds unchanged.
- **Runtime:** new goal branch only fires when a need threshold is
  crossed *and* a known supply location exists; otherwise behaviour is
  identical to today. No new tick cost beyond existing goal selection.
- **Persistence:** authored `location.supply` is plain world JSON;
  no session migration, no schema version bump. `needState` /
  `activityRegister` already persist via existing session saves.
- **Compatibility:** `supply` absent → no change. `environmentProfile`
  derivation, if implemented, must remain a read-only default, never
  a write-back.

## 9. Preparation for a later Codex implementation task

Suggested task order (each independently verifiable):

1. `definition.js` + `locations-ui.js`: normalize `location.supply`,
   checkbox group, legacy-world round-trip test.
2. `effect-registry.js` + `linked-world-actions.js`: `supply_use`
   schema, local-only `npcAction`, reducer acceptance at own location.
3. `npc-goal-actions.js`: situational goal `resource.supply` +
   decide-branch after consume/interact/take, using `npcGoalRouteStep`.
4. `npc-simulation.js`: confirmed application of the fixed delta
   table via `applyConfirmed` (proof = event ID); verify
   `need_at_most` completion and re-arming.
5. Tests: unknown-place not routed to; locked door blocks with
   `missing_access_item`; no double-apply on replay; sleep duration;
   legacy world without `supply` unchanged.

Acceptance criteria to carry into the task: an NPC with hunger ≥
threshold and no consumable item travels to a *known* kitchen and the
need falls only after the committed `supply_use`; unknown kitchens are
never used; no change to `npc-needs.js` definitions; engine gate and
Phase-3/3.2 validations still pass.

## 10. Verification status

Documentation only. No productive code, tests, test worlds or
baselines were changed. All statements above were checked against the
local working tree (file/line references in the text). A prior
facilities audit (`NPC_LOCATION_FACILITIES_AUDIT.md`) reached the same
core conclusion; this report independently re-verified the need,
goal, consumption, economy and schedule paths and extends it with
knowledge/navigation, world-size and Codex-task sections.
