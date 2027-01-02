# NPC Health verification

Date: 2026-12-17. Browser: locally installed Chrome supplied to Playwright through `HORDE_BROWSER_EXECUTABLE`. The browser tests use isolated storage and an in-memory static-file route.

## Measured results

| Check | Expected | Observed |
| --- | --- | --- |
| World default weakness threshold | Edited value 60 survives save/reload | 60 |
| NPC weakness exposure duration | Edited value 120 minutes survives save/reload | 120 minutes |
| Sustained hunger | Weakness after duration; no immediate damage | Severity 2 after 240 minutes |
| Hunger pressure satisfied | Condition remains, then recovers | Severity 2, then 1.033 after 60 more minutes |
| Confirmed damage | General health decreases by 20 once | 99.989 → 79.989; replay rejected |
| Save/reload | Health and wound retained | General health 79.989; wound severity 25 retained |
| NPC profile edit | Recovery setting changes without resetting timeline | Recovery multiplier 3; timeline state unchanged |
| Second timeline | Fresh health independent of first timeline | New timeline 100; original 79.989 |
| Director | Health, cause, exposure and recovery visible | Rendered; no browser page errors |

The raw measurements and Director text are in `C:/Users/Frieder/.codex/visualizations/2026/12/17/01a285ca-8730-7313-9954-0bf96bf6ab04/health-browser-results.json`. Screenshots: `health-editor.png` and `health-director.png` in the same visualization directory.

## Automated checks

- `node --test --test-isolation=none worlds/tests/npc-health.test.js worlds/tests/npc-needs.test.js`: 21 passing, including sustained exposure, thresholds, recovery, resistance, immunity, confirmed effects, replay protection, stat reuse, playable exclusion, timeline copies, snapshots and cyclic rule rejection.
- `node worlds/tests/npc-health-browser.test.js`: passed using Chrome, with real Editor input, world and NPC profile persistence, World Runtime advancement, Director rendering, profile edit and reload.
- `node worlds/tests/npc-needs-browser.test.js`: passed with the new Health module loaded.
- Existing NPC goal priority, linked action and progress audits: passed.
- Existing `living_worlds_editor_regression.js`: passed.
- `node scripts/check-architecture.js`: 0 new errors; four review findings include the pre-existing linked-action cycle and the static analyzer's unresolved browser-runtime helper path.
- `git diff --check` and JavaScript syntax checks: passed.

## Remaining limits

The broad `scripts/check-engine.js` runner could not start child Node processes in the restricted environment (`spawnSync ... EPERM`); targeted suites above ran directly. A provider-backed gameplay test was unavailable: the local bridge at `127.0.0.1:43127` did not respond, and the isolated browser route cannot reach the configured cloud model. The isolated browser test does not demonstrate a full provider-generated health receipt. General effect coverage is through the typed `npc_health_change` operation and authored consumables; other linked effects require explicit authored health operations rather than health inference. Health-to-Needs influence offsets prevent feedback amplification and are reduced when a confirmed Need effect lowers pressure; long-running balance tuning is still needed.
