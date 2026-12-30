# NPC activity benchmark

## Phase 3 results (2026-12-29)

The seven prepared test worlds pass
`node worlds/tests/phase3-simulation-adapter.js --all --strict`. The separate
`phase3-lifecycle.test.js` checks all seven lifecycle statuses, including
deadline failure, trigger abandonment, and a blocked activity released through
the production exit-unlock interface. The time-dependent world enables the
existing schedule sync and authors a 60-minute situational activity; its
schedule block is observed and completion follows 65 simulated minutes.
`compare-phase3-runs.js` verifies all eight reports from two complete runs
field by field after excluding runtime values. The persistence browser audit
checks the activity register across IndexedDB reload, timeline rewind, and
continued simulation. The full-tick runner now reports register-derived
started, completed, and blocked activity counts under metrics version 5;
baseline files are unchanged. Phase 3 reports also contain active and blocked
tick snapshots, transition counts, elapsed minutes, progress, switches, and
reason frequencies. Confirmed action counts and goal counts remain distinct.

The recurring world now authors 100 units of food for its finite 72-hour
scenario. The engine does not create replacement food. Free-form goal progress
without an authored duration or step total uses confirmed steps as provisional
progress below 100 until a completion proof exists.

The benchmark uses the current world definition format and the production
`npc-goal-actions` selector and linked action executor. It has no model calls,
fixed five-minute world ticks, fixed entity and goal IDs, and no separate action
reducer. The harness supplies time, initial state, and controlled external events.
Only committed effects and resulting state count as completed actions or goals.

Import either JSON world under `fixtures/` through World Studio's **Import
World** command. `npc-activity-world.json` is the route and obstacle fixture;
`npc-activity-needs-world.json` is the v1 need fixture;
`npc-activity-multineed-world.json` adds hunger, thirst and rest rules in v2.
`npc-activity-multineed-world-v3.json` adds explicit open, closed and locked
doors while retaining v2 as a separate comparison scenario. The delayed-door
scenario is also importable as `npc-activity-delayed-door-world.json`.

From the project directory:

```powershell
node worlds/tests/npc-activity-benchmark.js --hours 1 --out worlds/tests/activity-report.json --baseline worlds/tests/npc-activity-baseline-v1.json
node worlds/tests/npc-activity-benchmark.js --hours 6 --npc cyra
node worlds/tests/npc-activity-benchmark.js --hours 24
node worlds/tests/npc-activity-benchmark.js --hours 72
node worlds/tests/npc-activity-needs-benchmark.js --hours 1 --scenario v2 --npc daro --out worlds/tests/rest-report.json
node worlds/tests/npc-activity-needs-benchmark.js --hours 1 --long-term --external need_appears --out scratch/npc_activity_interruption.json
node worlds/tests/npc-activity-fulltick-benchmark.js --hours 1 --out worlds/tests/fulltick-1h.json
node worlds/tests/npc-activity-fulltick-benchmark.js --hours 72 --out worlds/tests/fulltick-72h.json
node worlds/tests/npc-activity-fulltick-benchmark.js --hours 24 --scenario delayed-door --out scratch/npc_activity_delayed_door_24h.json
node worlds/tests/npc-activity-fulltick-benchmark.js --hours 72 --scenario delayed-door --out scratch/npc_activity_delayed_door_72h.json
node worlds/tests/npc-goal-fulltick-performance-browser.test.js --out scratch/npc_activity_browser_performance.json
node scripts/check-engine.js
```

The unchanged route baseline is `npc-activity-baseline-v1.json`: 5 confirmed
actions, 5 completed goals, 43 idle NPC ticks in one simulated hour. The
post-change v1 result is 11 actions, 8 goals, 37 idle NPC ticks. Runtime fields
are observational and vary by machine. `npc-activity-comparison-v1.json`
stores the baseline and post-change core metrics together. The separate need baseline
`npc-activity-needs-baseline-v1.json` records zero need goals before the
need-rule implementation; the post-change v1 run records one completed need
goal after a confirmed pickup and consumption. V2 scenarios were added after
that baseline and must be compared only with future v2 reports.

The route scenario exercises four NPCs, a key, a locked door, an open alternate
route, known-place search, and persisted goal snapshots. The need scenarios
exercise configured need triggers, resource actions, goal completion after a
confirmed need change, goal abandonment after an external resolution, and
resumption of a competing personal goal. The 1-, 6-, 24- and 72-hour runs are
automatic. Scenario and metric versions are explicit in the route and full-tick
reports. The full-tick runner executes the existing `runLivingWorldTick` for
all four NPCs and records the committed event ledger, goal proofs, need values,
locations, tick timings, and a short decision trace. In its one-hour run, 16
events are committed and 11 goals finish with committed event proofs. Full-tick
scenario v1 reports are retained; scenario v2 uses the expanded door fixture.
Scenario v3 (`delayed-door`) adds an NPC with a long-term destination behind
a locked connection. A controlled event opens it at tick 576 (48 simulated
hours). The 24-hour report retains the unmet goal in the closet; the 72-hour
report contains a committed move and matching completion proof. This scenario
does not modify the v1 baseline or v2 standard fixture.
Historical metric version 4 added per-NPC action-step, suspension, resumption, subgoal,
idle-streak, repeated-blockage, goal-trigger, completion-time, plan-revision,
location, need, health, motivation, emotion, inventory, and decision fields. Reports
for all four durations are saved in `scratch/npc_activity_route_{1,6,24,72}h.json`
and `scratch/npc_activity_fulltick_{1,6,24,72}h.json`. Activity lifecycle
counts were `null` in version 4, before Phase 3 defined their IDs and
boundaries; committed engine events are counted as action steps. The original v1 baseline
and metric definition remain unchanged. The new fields are derived from
committed events and end-of-tick goal snapshots; a zero value cannot prove a
missing transition within a tick. The focused need test `need_appears` checks
the long-term → situational → long-term transition explicitly.

Browser persistence uses `node scratch/world_npc_activity_persistence_browser_audit.js`.
It compares IndexedDB records with reloaded NPC activity, goal hierarchy,
progress, blockage, and alternative proposal, then calls the production
timeline rollback and compares the restored state. This requires local Chrome.
Live World Agent planning uses
`$env:HORDE_TEST_MODEL='qwen2.5:14b'; $env:HORDE_PLAN_ONLY='1';
node worlds/tests/npc-goal-multiround-provider-browser.test.js` with local
Ollama for a bounded plan-proposal check. Without `HORDE_PLAN_ONLY`, the same
test also covers several model-generated goals, execution, reload and plan
revision. It is optional and separate from the deterministic gate.

This is a focused integration benchmark, not full coverage of all requested
NPC activities. It does not measure social activity, skill learning, or
multi-day resource replenishment. The route and isolated need runners
drive the production goal/action module directly; the full-tick runner drives
the existing background simulation. Runtime timing cannot be treated as a
deterministic metric.
