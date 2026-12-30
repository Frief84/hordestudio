# NPC Activity — Phase 3.2: Codex handoff

**Date:** 2026-12-29
**Status:** Preparation complete. Six importable test worlds, a
deterministic adapter, a deterministic test suite and a benchmark
preparation were created. **No production engine code was changed.** Four
of six worlds pass the adapter's strict assertions, two fail on two
documented engine gaps (need-rule consume completion under
schedule/personality interference, and schedule-vs-goal travel
arbitration). Phase 3 still passes 7/7 in strict mode.

This document is the single handoff source for Phase 3.2. Raw reports:
`app/scratch/phase32-run1/`, `app/scratch/phase32-run2/`,
`app/scratch/phase32-benchmark/`.

## 1. What was checked (targeted, not a full re-audit)

Source files inspected: `AGENTS.md`, `docs/development/MODULE_MAP.md`,
`docs/development/ARCHITECTURE.md`, `NPC_ACTIVITY_SYSTEM_AUDIT.md`,
`NPC_ACTIVITY_PHASE3_PREPARATION.md`, `NPC_ACTIVITY_PHASE3_VERIFICATION.md`,
`NPC_SCHEDULE_SYSTEM_AUDIT.md`,
`worlds/tests/NPC_ACTIVITY_BENCHMARK.md`,
`docs/audits/world-editor-phase31-implementation-2026-12-29.md`, and the
directly relevant code: `worlds/npc-goal-actions.js`,
`worlds/app/npc-simulation.js`, `worlds/app/world-agent.js`,
`worlds/npc-needs.js`, `worlds/npc-personality.js`,
`worlds/app/society.js`, `worlds/app/editor/definition.js`,
`worlds/effect-registry.js`, `worlds/linked-world-actions.js`,
`worlds/tests/phase3-simulation-adapter.js`,
`worlds/tests/phase3-lifecycle.test.js`,
`worlds/tests/verifyActivityState.js`,
`worlds/tests/npc-activity-fulltick-benchmark.js`.

### 1.1 Existing and verified

| Area | Status | Evidence |
|---|---|---|
| Activity lifecycle register | Implemented, verified | `syncNpcActivities` (`worlds/npc-goal-actions.js:267`); stable `activity:<npc>:<goalId>:<recurrence>` IDs, seven statuses, transitions with reasons, `elapsedActiveMinutes`, completion proof. `phase3-lifecycle.test.js` covers all seven statuses. |
| Goal selection (single selector) | Implemented, verified | `selectNpcGoal` (`npc-goal-actions.js:540`): priority, urgency, deadline boost, priority rules, motivation boost, risk penalty, missing-skill penalty, blocked/dependency penalties, switch margin / commitment. |
| Need rules (situational goals) | Implemented, partially verified | `updateSituationalGoals` (`npc-goal-actions.js:345`): trigger re-arming increments `goalRecurrenceCount` after the need drops below the threshold; abandonment when the trigger ends. Phase 3 recurring world completes hunger cycles (personality off, single rule, no schedule). |
| Needs tick and confirmed effects | Implemented, verified | `worlds/npc-needs.js:97,183`: rates per hour (`elapsed / 60 * rate`), presence reduces loneliness, `applyConfirmed` rejects uncommitted/duplicate proofs. |
| Schedules | Implemented, verified with limits | `syncNPCSchedules` (`worlds/app/world-agent.js:771`): selects the last due block for the world day (`isScheduleBlockForWorldDay`), weekday/weekend/named days, yesterday fallback, `isValidScheduleTime` filtering. Movement goes through `startNpcJourney` / `advanceNpcJourney` (authored travel times persist across ticks; untimed edges complete immediately) — **no teleport**. Arbitration: pinned / following-player NPCs and receipt/goal `currentActivityUntilTurn` protect the activity label, but a due block still starts a journey when the NPC is elsewhere. |
| Personality, interests, motivation | Implemented, verified with limits | `worlds/npc-personality.js`: `semantic()` merges a validated `semanticProfile` cache with author `semanticOverrides` (no LLM needed for overrides); `evaluate()` scores goals from needs, health, emotions, interests/preferences and relationship standing (`score * 0.05`), feeds half the motivation score into `selectNpcGoal`. Personality also *creates* free situational goals such as "Obtain food" / "Obtain a drink" (origin `goal_pool`), which complete by taking an item — see gap 1. |
| Skills | Gate only | `missingGoalSkills` (`npc-goal-actions.js:27`): checks `npc.skills`, `npc.capabilities`, `state.skills` against `requiredSkills` (per goal definition, **not inherited by subgoals**). Penalty −100 per missing skill; `decideNpcGoalStep` returns `null`. No skill level or progression state exists anywhere. |
| Relationships (data) | Implemented, verified | `world.relationships` (`{a, b, label, score, reason}`) normalized by `normalizeWorldRelationships`, seeded into `session.npcRelationships` by `seedRelationshipsFromWorld`. Priority rules with `source: 'relationship'` read the score (`priorityRuleScore`). Personality emotion/motivation use relationship standing. |
| Social execution | Partial | `npcGoalOptions` offers `give` to present actors and `knowledge_share` (registry); NPC goal execution emits `dialogue` events when NPCs are co-located. No relationship-driven seeking, avoidance, helping or joint-activity agreement exists. |
| Free activity choice | Partial | After authored/need goals, `decideNpcGoalStep` falls back to exact named targets, verb matching (`take/gather/eat/drink/...`) and known-place search. Ambiguous prose waits for the World Agent (`goalWaitStatus`). `goalStatus: 'waiting'` is converted to `'active'` in `npc-simulation.js:422`, so a justified-wait state is not observable in the register. |
| Rest / sleep | Partial | `rest/fatigue` need rules work through `npcActivityRules` with `interactable_transition` on a bed (`properties.needEffects`). Schedule blocks can label "Rest" but do not reduce fatigue. No sleep state exists. |
| Resources | Partial | Items have finite `quantity`; taking expands into suffixed instances (`food_2`, ...). Consumption is a linked `item_consume` effect. World item stock is not exposed in the harness session, so depletion is not measurable from reports. No regeneration mechanism exists. |
| Persistence / rewind | Implemented (Phase 3) | `activityRegister` lives in ordinary timeline `entityStates`; browser audit `scratch/world_npc_activity_persistence_browser_audit.js` passed in Phase 3. Not re-run in this preparation (browser, out of scope for the deterministic adapter). |
| Engine gate | 153/153 (Phase 3.1 report) | Not re-run in full; the Phase 3 strict adapter check was re-run during this preparation and still passes 7/7 (see §5). |

### 1.2 Missing (Phase 3.2 / Phase 4 scope)

1. **Need-rule consume completion under interference** — see §3.1.
2. **Schedule-vs-goal travel arbitration** — see §3.2.
3. **Justified waiting** — no waiting state in the activity register.
4. **Skill progression / training** — no level state, no training effect.
5. **Relationship-driven activity choice** — no seeking/avoidance/help/joint
   agreement (Phase 4).
6. **Missed-appointment record** — a deadline failure is recorded as
   `goalStatus: 'failed'` on the goal; there is no schedule-miss ledger.
   The school world demonstrates the failure, not a dedicated miss record.
7. **Free-choice / leisure measurement** — the register does not record
   whether a personal goal was freely chosen or schedule-driven.
8. **Opportunity evaluation** — `reactionRules` add goal-pool entries from
   witnessed observations; no spontaneous opportunity scoring exists.
9. **Resource regeneration** — finite stocks only.

## 2. Flexible daily routines — scenario preparation

The six worlds exercise the required scenarios with existing data only:

| Scenario | World / evidence | Result |
|---|---|---|
| Regular routine | Inn, village, household schedules | PASS — schedule observations for ≥2 NPCs in inn/village; followed ticks counted in `scheduleEvidence`. |
| Strong hunger interrupts planned activity | Household, inn, longterm hunger rules (priority 90) | Need-rule goals are created and suspend personal goals; **completion via consume fails** in household/longterm (gap 1). |
| Exhaustion -> rest | Household/longterm `fatigue` rule, bed interactable | Rule created; bed transition is a registered option. Completion not demonstrated in the 6h/24h runs (fatigue rule competes with hunger/thirst). |
| Urgent personal goal outranks less important one | Workshop (skilled vs unskilled), school (deadline) | PASS — skill gate and deadline failure behave as authored. |
| Blocked path: wait with reason or alternative | School (locked classroom, key in yard), Phase 3 blocked/alternative worlds | PASS — blocked steps recorded; Ada fails the deadline and visits the yard; alternative route via yard exists. |
| Missed appointment recorded | School Ada `deadlineTurn: 12` | PASS — `goalStatus: 'failed'` with `goalResolvedTurn`. No dedicated schedule-miss record (gap 6). |
| Free time by interest | Household/village `semanticOverrides` interests | UNVERIFIED as interest-driven choice — personality-derived goals appear, but the adapter does not retain per-tick `goalSelection` factors. |
| Completed daily tasks -> own next occupation | Inn 24h, village 24h (benchmark) | Observed: NPCs keep acting after personal goals complete (confirmed actions continue). Whether the next activity is "chosen" is not recorded. |
| New opportunity evaluated spontaneously | — | NOT IMPLEMENTED (gap 8). `reactionRules` are the only observation-driven entry point. |
| Recurring daily routine next day | Longterm (168h) | FAIL — see §3.2. The hunger-only variant investigation completed two cycles before schedule interference stopped later cycles. |

**Direct location changes by schedules?** No. `syncNPCSchedules` uses
`startNpcJourney`, which builds a travel path, stores a `journey`, and
`advanceNpcJourney` moves the NPC leg by leg when travel time elapses.
Untimed edges complete immediately inside the same call, which *looks*
instantaneous in reports but still goes through the journey interface.
Goal-driven movement uses the linked `actor_move` executor. No schedule
code writes `entityStates[].location` directly except journey arrival.

## 3. Engine gaps found by the Phase 3.2 fixtures

### 3.1 Need-rule consume completion (`goal_action_blocked`)

In every Phase 3.2 world, the hunger need-rule goal (`item_consume`,
`need_at_most` completion) ends `blocked` with
`goalBlockedReason: 'goal_action_blocked'`, while the NPC keeps taking
food units into inventory. The same adapter completes the Phase 3
recurring-needs world (single hunger rule, personality off, no schedule,
start 00:00, personal goal "Cook food"). Investigation results:

- Removing personality alone did not fix the household/longterm runs.
- Removing all but the hunger rule made two take+consume cycles complete,
  then schedule interference stopped later cycles (§3.2).
- The linked reducer matches consume by item name/id
  (`itemMatches`, `worlds/linked-world-actions.js:20`), so the suffixed
  instance ids are not obviously the cause.
- The blocked step's detailed reason (`result.detail` in
  `executeNpcGoalStep`, `npc-goal-actions.js:1750`) is **not stored** in
  `goalActionProgress`; only the generic `goal_action_blocked` survives.
  Codex should record the detail and isolate whether the consume fails
  because of competing goals switching the selector between take and
  consume, the `lastAction` guard, or witness requirements.

Acceptance: in `npc-activity-phase32-household.json` (6h) and
`npc-activity-phase32-longterm.json` (24h, hunger-only variant), the
hunger need-rule goal completes at least twice with `need_at_most`
proofs and the hunger cause falls below 45 after each completion.

### 3.2 Schedule-vs-goal travel arbitration (ping-pong)

When a goal route needs two legs (bedroom -> hall -> kitchen) and the
due schedule block is the bedroom, `syncNPCSchedules` (called after each
tick) starts a journey back to the bedroom after the goal's first leg.
The NPC alternates hall/bedroom for hundreds of ticks and never reaches
the kitchen. The `currentActivityUntilTurn` guard only protects the
activity label, not travel. `scheduleEvidence` in the adapter measures
this: longterm 168h — 1320 due ticks, 1227 followed, 93 deviated.

Acceptance: a goal travelling to a destination is not re-routed by a
due schedule block until the journey completes or the goal is suspended
for a recorded reason; `p32.longterm.hunger-recurrence` and
`p32.longterm.new-instances` pass at 24h and 168h.

### 3.3 Recurrence and history (what works)

Where cycles do complete, the register creates a new instance per
recurrence (`activity:<npc>:<goalId>:1`, `:2`, ...) and keeps completed
entries. Benchmark evidence: personality-derived "Obtain food" goals
completed with recurrences 0..98 in inn 24h and 0..57 in school 24h
(distinct instance ids). This proves the instance mechanism, but those
goals complete by *taking*, not by satisfying a need — do not cite them
as need recurrence. Need-rule recurrence is demonstrated only by the
Phase 3 recurring world.

## 4. Prepared test worlds

All worlds use only production data structures (`locations`, `entities`,
`longTermGoals`, `schedule` with `days`, `needProfile` with per-hour
rates, `npcActivityRules`, `relationships`, `semanticOverrides`,
`skills`/`requiredSkills`). No invented fields. All six pass
`validateWorldData` (Node factory and, by construction, the browser
validator's same factory), `normalizeAuthoredWorld`, and
`normalizeLivingWorldState`.

| World | File | Focus | Default hours | Adapter result |
|---|---|---|---|---|
| Household | `app/worlds/tests/phase32/npc-activity-phase32-household.json` | Needs, sleep, meals, leisure, interests, relationships | 6 | FAIL (1: need-rule completion) |
| School | `app/worlds/tests/phase32/npc-activity-phase32-school.json` | Lessons, learning, missed deadline, locked door + key | 6 | PASS |
| Workshop | `app/worlds/tests/phase32/npc-activity-phase32-workshop.json` | Work, personal project, resources, skills | 6 | PASS |
| Inn | `app/worlds/tests/phase32/npc-activity-phase32-inn.json` | Several NPCs, different activities and working hours | 6 | PASS |
| Village | `app/worlds/tests/phase32/npc-activity-phase32-village.json` | Daily routines, movement, social encounters, opportunities | 6 | PASS |
| Long-term | `app/worlds/tests/phase32/npc-activity-phase32-longterm.json` | Recurring activities over seven simulated days | 168 | FAIL (3: recurrence completions) |

Personality differences: household/village/school/workshop/inn enable
`settings.npcPersonality`; longterm does not (its first run showed
personality-derived goals dominating the need rules). Interests are
authored as `semanticOverrides` (production author-override path, no
LLM). Need rates are per hour, calculated from start value, threshold
and confirmed delta −45, following the Phase 3 rate correction.

## 5. Test fixtures, helpers and executable commands

New files (all untracked, no production code touched):

- `app/worlds/tests/phase32/*.json` — six worlds above.
- `app/worlds/tests/phase32-simulation-adapter.js` — deterministic
  adapter. Reuses `scratch/app_source.js` `buildContext` with the same
  stubs as the Phase 3 adapter; seeds relationships through production
  `seedRelationshipsFromWorld`; adds schedule evidence
  (`scheduleObservations`, `scheduleEvidence`) and action-ledger
  participants. Exports `runWorld`, `buildSimulationContext32`,
  `evaluatePhase32Assertions`.
- `app/worlds/tests/phase32/phase32.test.js` — 10 deterministic
  `node:test` tests, including pinned GAP tests.
- `app/worlds/tests/phase32-benchmark.js` — benchmark preparation,
  durations 1/6/24h for five worlds and 1/6/24/72/168h for longterm;
  writes only to `app/scratch/phase32-benchmark/`.

Commands (from `N:\Horde Studio\app`):

```powershell
# Validator (Node factory, production validateWorldData)
node -e "const fs=require('fs'); const {createWorldDefinition}=require('./worlds/tests/world-definition.js'); const d=createWorldDefinition(); for(const f of fs.readdirSync('worlds/tests/phase32').filter(x=>x.endsWith('.json'))){ d.validateWorldData(JSON.parse(fs.readFileSync('worlds/tests/phase32/'+f,'utf8')), f); console.log('OK',f); }"

# Adapter: all six worlds (diagnostic exit 0; strict exits 1 on any FAIL)
node worlds/tests/phase32-simulation-adapter.js --all --out-dir scratch/phase32-run1
node worlds/tests/phase32-simulation-adapter.js --all --strict --out-dir scratch/phase32-strict

# Single world
node worlds/tests/phase32-simulation-adapter.js --world npc-activity-phase32-school.json --hours 6 --out scratch/phase32-probe-school.json

# Deterministic tests
node --test --test-isolation=none worlds/tests/phase32/phase32.test.js

# Benchmark preparation (19 runs, ~2-3 minutes)
node worlds/tests/phase32-benchmark.js

# Regression: Phase 3 strict adapter still passes
node worlds/tests/phase3-simulation-adapter.js --all --strict --out-dir scratch/phase32-check-phase3
```

## 6. Actual results and exit codes

Recorded 2026-12-29 on this machine (Node v24.11.1):

```
node worlds/tests/phase32-simulation-adapter.js --all --out-dir scratch/phase32-run1   EXIT 0 (diagnostic)
  household 6h:  FAIL [PASS=13, FAIL=1]   (need-rule completion)
  school    6h:  PASS [PASS=12]
  workshop  6h:  PASS [PASS=11]
  inn       6h:  PASS [PASS=13]
  village   6h:  PASS [PASS=14]
  longterm 168h: FAIL [PASS=8, FAIL=3]    (recurrence completions)

node --test --test-isolation=none worlds/tests/phase32/phase32.test.js   EXIT 0
  10 tests, 10 pass, 0 fail (duration ~25 s)

node worlds/tests/phase32-benchmark.js   EXIT 0
  19 runs; PASS: school 6h/24h, workshop 1/6/24h, inn 1/6/24h, village 1/6/24h
  FAIL: household 1/6/24h, school 1h (deadline not yet expired at 1h),
        longterm 1/6/24/72/168h (schedule arbitration)

node worlds/tests/phase3-simulation-adapter.js --all --strict --out-dir scratch/phase32-check-phase3   EXIT 0
  7/7 Phase 3 worlds PASS (regression check)

Reproducibility: scratch/phase32-run1 vs scratch/phase32-run2 —
7/7 reports IDENTICAL after excluding runtimeMs, averageTickMs and the
runtimeMs value embedded in the sim.runs evidence string. COMPARE_EXIT 0.
```

Benchmark headline numbers (from
`app/scratch/phase32-benchmark/phase32-benchmark-summary.json`):

| Run | Instances | Completed | Blocked | Runtime |
|---|---|---|---|---|
| household 24h | 34 | 24 | 2 | 29,723 ms |
| school 24h | 80 | 74 | 2 | 18,868 ms |
| workshop 24h | 111 | 104 | 4 | 11,382 ms |
| inn 24h | 109 | 101 | 3 | 48,671 ms |
| village 24h | 100 | 91 | 6 | 64,142 ms |
| longterm 168h | 5 | 1 | 0 | 51,868 ms |

Runtime is machine-dependent and superlinear in some worlds (inventory
hoarding from repeated takes inflates `goalStepKey`); do not treat it as
a deterministic metric. Completed counts in personality-enabled worlds
are dominated by personality-derived "Obtain food" take-goals, not by
need-rule completions (see §3.1/§3.3).

## 7. Benchmark metric definitions

Defined in `worlds/tests/phase32-benchmark.js` (`METRIC_DEFINITIONS`)
and applied by `deriveMetrics` from recorded state only:

- **Activities** — register instances, started, completed (proof
  required), blocked/failed/abandoned (final status), interrupted
  (transitions to `suspended`), resumed (`suspended -> active`),
  switches (`activitySwitches`).
- **Recurrence** — completed situational entries grouped by goal text
  with distinct recurrence values and distinct instance ids.
- **Schedule** — distinct schedule observations; due/followed/deviated/
  travelling ticks classified by `currentActivitySource` against the
  production day filter. Yesterday-fallback blocks count as due.
- **Autonomy** — deviation ticks and switches. Per-tick
  `goalSelection` candidates are not retained, so deliberate-choice
  ranking is UNVERIFIED.
- **Needs** — final causes; threshold rises from `needHistory`
  (sampled every 12 ticks / 1 hour, plus turn 1).
- **Motivation** — register transition reasons only. Goal-selection
  factor scores are not retained; ranking is UNVERIFIED.
- **Leisure** — completed personal register entries. Free vs
  schedule-driven is not distinguished.
- **Interruption** — suspended/resumed transitions; blocked action
  steps per NPC.
- **Skills** — `null`. No skill level/progression state exists.
- **Resources** — final inventory only. World stock depletion is
  UNVERIFIED (harness session does not expose it).
- **Social** — committed ledger events of type `dialogue`,
  `interaction`, `relationship` or with ≥2 participants. Dialogue
  events are emitted by the existing goal executor on co-location;
  they are not relationship-driven choices.
- **Inactivity** — idle ticks (no committed own event) and
  active/blocked snapshots. Justified waiting is not distinguishable
  from stall (no waiting state in the register).
- **Performance** — wall-clock runtime / average tick, this machine
  only.

Existing baselines were not touched: no file under
`worlds/tests/*.json` baseline or `worlds/tests/fixtures/` was modified,
and benchmark output lives only in `app/scratch/phase32-benchmark/`.

## 8. Relationship system preparation (no logic implemented)

Integration points for Phase 4, all existing:

- Data: `world.relationships` -> `session.npcRelationships`
  (`worlds/app/society.js:45,55`); `relationshipKey` sorts the pair.
- Priority rules: `priorityRuleScore` with `source: 'relationship'`
  (`worlds/npc-goal-actions.js:128`) — a goal can already be boosted
  or penalised by a named NPC's score.
- Motivation/emotion: `worlds/npc-personality.js` adds
  `score * 0.05` to motivation and derives affection/gratitude
  responses from confirmed relationship events.
- Selector: `selectNpcGoal` is the only decision point; a Phase 4
  relationship factor belongs in its score/factors (recorded in
  `goalSelection.candidates`), not in a second selector.
- Executor: `give` / `knowledge_share` options already target present
  actors (`npcGoalOptions`); joint activities would need a new
  registered effect or a shared goal definition — do not invent one in
  preparation.
- World Editor: `worlds/app/editor/society-ui.js` and
  `entities-ui.js` author relationships.

Acceptance scenarios for Phase 4 (not implemented, not tested):
seek a liked person, avoid a distrusted person, help a trusted person,
decline a joint activity, agree a joint activity. Each needs a
committed-event proof and a selector factor, and must not force
employment of all NPCs.

## 9. Acceptance criteria for Codex

1. `phase32-simulation-adapter.js --all --strict` exits 0, including
   longterm 168h (fixes §3.1 and §3.2, or a documented world-level
   authoring fix that makes the need-rule cycles complete without
   disabling the schedule).
2. `phase32.test.js` passes with the GAP tests converted to positive
   assertions (need-rule completion, schedule arbitration).
3. `phase32-benchmark.js` exits 0; need-rule recurrence shows
   completed situational entries with recurrence ≥ 1 and distinct
   instance ids in the longterm 24h and 168h runs.
4. Persistence: extend the Phase 3 browser audit to a Phase 3.2 world
   (reload + rewind + continuation, no duplicate committed event ids,
   no re-execution of confirmed steps).
5. No regressions: Phase 3 strict adapter 7/7, full engine gate
   153/153, existing baselines byte-identical.
6. Every new metric in §7 that was `null`/UNVERIFIED either becomes
   measurable from recorded state or stays documented as missing.
7. No endless repetition of failed actions: blocked consume steps must
   not re-take inventory units indefinitely (hoarding guard or
   back-off), and no unconfirmed location changes.

## 10. Boundaries respected

- New files only: `worlds/tests/phase32/*.json`,
  `worlds/tests/phase32-simulation-adapter.js`,
  `worlds/tests/phase32/phase32.test.js`,
  `worlds/tests/phase32-benchmark.js`, this document.
- No production engine code, no existing tests, no baselines, no
  Git operations, no live-LLM tests, no placeholders, no hypothetical
  results. Pre-existing uncommitted Phase 3/3.1 modifications in the
  working tree were left untouched.
