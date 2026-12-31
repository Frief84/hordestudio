# NPC Activity Phase 3.2 implementation report

**Date:** 2026-12-30  
**Working tree:** Current local, uncommitted development state. No commit or reset.

## Changes

- `worlds/effect-registry.js` now generates `item_consume` options for the exact
  held instance ID. A pickup from finite stock splits `food` into `food_2`;
  consuming `food` previously failed in the linked reducer with
  `item_not_held_or_present`. `worlds/npc-goal-actions.js` matches split IDs to
  their authored resource definition. `worlds/app/npc-simulation.js` applies
  need and health effects only after the linked result is confirmed. The
  concrete reducer reason is retained in `goalActionProgress.blockedDetail`.
- Situational recurrence clears per-run action and event state. Completed
  Activity instances retain their own IDs, transitions and completion proofs.
  A trigger ending after a confirmed consume cannot turn that completed
  instance into an abandoned one.
- `worlds/app/world-agent.js` defers authored schedule travel while an active
  selected goal owns a route. Journey advancement, normal schedule travel and
  explicit timeline schedule overrides still use the existing path. The
  schedule block, actual goal, reason, and attendance outcomes are stored in
  the NPC timeline state. Matching planned activity adds a small factor in the
  existing goal selector. There is no separate decision engine.
- The existing Director debugger shows planned and actual activities, ranked
  goal factors, Activity progress and duration, wait reasons, blocked details,
  schedule decisions and recent schedule outcomes.
- A known place matching a personality interest can enter the existing goal
  pool as a low-priority recurring free-time visit. The NPC must know the place
  and complete it through confirmed movement. If no eligible goal exists, the
  selector records a wait reason and creates no physical event.
- The Phase 3.2 adapter records authored item stock and confirmed consume
  events. Its household assertion now checks historical completed Activity
  proof, since a recurring goal can correctly be pending at the end of a run.
  The twelve deterministic tests include held split item, free-time visit and
  intentional wait regressions.
- The browser persistence audit now runs the Phase 3.2 long-term world through
  12 hours, saves and reloads it, continues to 24 hours, checks unique committed
  event IDs, rewinds, and checks that the Activity register is restored.

## Verification

| Check | Result |
|---|---|
| Six Phase 3.2 worlds, strict default durations (6/6/6/6/6/168 h) | 6/6 PASS |
| Phase 3.2 deterministic tests | 12/12 PASS |
| Previous Phase 3 worlds, strict | 7/7 PASS |
| Two deterministic Phase 3.2 runs | Identical final state for all six worlds, including schedule state and finite resource stock |
| Browser persistence, reload, rewind, continuation | PASS; no duplicate committed event IDs |
| Engine gate | 153/153 PASS on the final production code |

Reports: `scratch/phase32-final-verified-a/`, `scratch/phase32-final-verified-b/`,
`scratch/phase32-final-verified-phase3/`, and `scratch/phase32-phase32-final-benchmark/`.

## Benchmark comparison

The prepared scenario plan has 19 runs: 1/6/24 hours for household, school,
workshop, inn and village; 1/6/24/72/168 hours for the long-term world. All ran
without test errors. Short runs retain some scenario-level FAIL statuses because
their time-dependent conditions have not occurred yet: household 1 h, school
1 h, and long-term 1/6 h. At each world's default acceptance duration,
all strict assertions pass.

| World | Duration | Completed activities, prepared → current | Runtime ms, prepared → current |
|---|---:|---:|---:|
| Household | 24 h | 24 → 56 | 29,723 → 8,404 |
| School | 24 h | 74 → 20 | 18,868 → 3,471 |
| Workshop | 24 h | 104 → 23 | 11,382 → 2,082 |
| Inn | 24 h | 101 → 60 | 48,671 → 7,240 |
| Village | 24 h | 91 → 36 | 64,142 → 10,067 |
| Long-term | 168 h | 1 → 59 | 51,868 → 19,846 |

The lower completion counts in some worlds reflect fewer repeated take goals;
these counts alone do not measure quality. In the 168-hour long-term run, Cyra
has 22 completed hunger Activity instances with distinct IDs, 183 confirmed
actions, zero blocked action steps, and no held inventory at the end. Food
stock falls from 100 to 72, with 28 confirmed consume events; water falls from
100 to 82, with 18 confirmed consume events. The 24-hour long-term run has two
completed hunger instances and food stock 96/100 with four confirmed consumes.
Finite stocks were not regenerated. Wall-clock times vary by machine and load;
existing baselines and performance limits were not edited.

The Activity register retains interruption and resumption transitions in the
household (31 and 30 over 24 hours). Schedule deviation ticks in the long-term
world are 25 over 168 hours; the selected goal and reason are now in timeline
state. The final long-term state records 11 attended and two missed prior
schedule blocks; the household 6-hour state includes a postponed block. The
benchmark's old deviation metric still treats a goal action at the
scheduled location as a deviation and can overcount meaningful departures.
Idle ticks include justified waiting and periods with no available action; they
do not alone prove a stalled NPC.

## Remaining limitations

- Schedule matching contributes to goal score and route arbitration, but
  schedule blocks without a corresponding goal are still handled by the
  existing schedule fallback. A unified ranked candidate for every schedule
  block is not implemented. Attendance history records attended, postponed and
  missed blocks; it does not apply consequences or reliably distinguish an
  intentional cancellation from a missed block.
- Configured goals, need rules, personality-derived motivations and known-place
  interest visits work through the goal selector. Other leisure and social
  pursuits still require configured goals or rules. Deliberate idleness has a
  recorded reason but no separately scored or completed idle Activity.
- The benchmark still has no skill progression metric, which belongs to a
  later phase. Social event counts do not prove reciprocal relationship
  decisions. Physical and mental exhaustion are separate causes from the
  fixture's fatigue relief and can remain high in the long-term world.
