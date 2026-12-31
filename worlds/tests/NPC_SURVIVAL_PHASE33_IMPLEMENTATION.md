# NPC survival Phase 3.3 implementation

**Working tree:** Shared local `app/` directory, uncommitted. Productive source and
regular documentation belong to `main`; this report, fixtures, and tests belong
to `test`. Existing baselines were not changed.

## Implemented behavior

- The Locations editor offers optional abstract or concrete food, water,
  sleep, rest, hygiene, and medical supply. Abstract food and water reuse the
  already-authored `environmentProfile.foodAccess` and `waterAccess` values.
  The remaining abstract services and concrete references use
  `location.basicSupply`. No field is required in an older world. Invalid
  supply names, modes, IDs, and conflicting food/water declarations fail world
  validation.
- When a world declares any basic supply, existing Needs and Health values
  raise six recurring situational Goals. They use the existing selector,
  Activity register, known-place awareness, route and door checks, linked
  action executor, and completion proofs. Goal switching suspends and later
  resumes the prior Activity. No new decision engine, need category, schedule
  rule, database, or stock refill was added.
- Abstract and reusable interactable supply commits the registered
  `supply_use` effect only when the NPC is present and the authored supply is
  available. Concrete item supply uses existing `item_transfer` and
  `item_consume`, including its finite inventory units. Needs and Health
  change only after a committed event through `applyConfirmed`. Medical care
  treats the currently most severe condition by 25 severity points per
  confirmed treatment. It does not heal general health or clear every
  condition at once.
- Director Goal details show the trigger, resource, route candidates,
  availability and blocked reasons. The confirmed event and the NPC's last
  supply use include the chosen kind, location, resource, proof ID, and
  effects. Existing Activity transitions show suspension and resumption.

## Architecture and files

| Area | Files | Decision |
| --- | --- | --- |
| Editor | `worlds/app/editor/controller.js`, `locations-ui.js`, `definition.js` | Optional per-place authoring and validation; existing food/water access fields reused. |
| Linked effects | `worlds/effect-registry.js`, `linked-world-actions.js` | `item_consume` is retained for finite items. `supply_use` is needed for facilities without a consumable item or state-changing interactable transition. The reducer checks local authored supply before committing. |
| NPC runtime | `worlds/npc-goal-actions.js`, `worlds/app/npc-simulation.js` | Need and condition thresholds feed the current situational Goal pool. The ordinary route and executor decide and confirm use. The existing proof APIs apply relief and targeted treatment. |
| Debugger | `worlds/app/director-ui.js` | Reads the existing Goal, route, Activity, event, and NPC state records. |
| Documentation | `docs/development/ARCHITECTURE.md`, `DEVELOPMENT_GUIDE.md` | Describes the configuration and runtime contract. |
| Tests | `worlds/tests/phase33/` and `scratch/world_registered_effect_proxy_audit.js` | Deterministic fixtures, simulation and browser persistence checks, plus the required proxy case for the new reducer. |

## Editor configuration

In a Location's **Supply & commerce** tab, choose None, Abstract, or Concrete for
each basic supply. Concrete asks for the ID of an existing item or
interactable at that location. Items have finite quantities and are taken
and consumed. Interactables remain reusable. The food/water Abstract mode
writes only `environmentProfile.foodAccess` or `waterAccess`; semantic cache
estimates do not grant supply. Sleep, rest, hygiene, and medical Abstract mode
writes `basicSupply.<kind> = { "mode": "abstract" }`. Concrete mode writes
`{ "mode": "concrete", "entityId": "..." }`.

## Verification

| Scenario | Verified result |
| --- | --- |
| Supplied household, 30 days | 720 hourly turns, 491 committed events, health 99.998 at day 30; repeated confirmed food, water, sleep, and hygiene use; rest and medical tested separately when needed. Need relief IDs match committed events without duplicates, and no active Activity stalled for a full day. |
| Rest and care, 3 days | Confirmed rest and medical events. At the first treatment, the sprain's severity fell while an unrelated bruise remained at 40. |
| Concrete facilities, 3 days | Confirmed sleep, rest, hygiene, and medical use through configured interactables. |
| Interrupted long activity, 2 days | Need Activity suspended the long goal and the prior Activity resumed. |
| Boarding school, 7 days | Three NPCs independently ate and drank repeatedly and remained alive. |
| Blocked kitchen, 2 days | The NPC used the reachable well for food and water instead of the locked kitchen. |
| Missing food/water, 5 days | No supply event; blocked need Activity and existing health consequences. |
| Finite concrete stock, 4 days | Exactly three food and three water units consumed; both stocks reached zero without regeneration. |
| Persistence | Node JSON reload produced identical Needs, Health, and event IDs on continuation. Browser IndexedDB save/reload preserved Needs, Health, Activities, and events. Timeline rewind restored the checkpoint, and a second continuation reproduced the same committed event IDs. |
| Previous regressions | Phase 3 strict 7/7, Phase 3.2 12/12, and engine gate 153/153 passed. The new effect's guarded working-state proxy case passed. |

`node worlds/tests/phase33/generate-fixtures.js` reproduces the JSON worlds.
`node worlds/tests/phase33/survival.test.js` runs the deterministic suite.
`node worlds/tests/phase33/persistence-browser.test.js` runs the browser
editor and persistence checks in an isolated browser context.

## Known limitations and remaining errors

- The 30-day survival result applies to the supplied fixture and its authored
  Need/Health profile. Other authored profiles may add pressures outside these
  six services. The test checks confirmed relief and survival for this profile;
  it does not prove survival for every world.
- NPCs do not discover unknown locations. A supply place must be known under
  the existing place-awareness rules. There is no shopping, automatic
  replenishment, or production of finite items.
- Intrinsic survival Goals activate in worlds with an explicit basic supply
  declaration. Worlds with no such declaration retain their prior Goal
  behavior; their existing Needs and Health still advance.
- No remaining test failures were observed in the final suite.

## Final gate

`node scripts/check-engine.js`: **153/153 PASS**. An earlier run reached
152/153 because the new registered effect lacked a case in the existing
working-state proxy audit. That case was added and verified directly before
the complete 153/153 rerun.
