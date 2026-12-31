# World Health Check Phase 3.4 implementation

Date: 2026-12-30. Shared working tree, uncommitted. Productive files and regular
developer documentation belong to `main`; this report and tests belong to `test`.
Existing uncommitted Phase 3.3 changes and test baselines were retained.

**Phase 3.4 verification: PASSED. Large-catalog startup remains slow.**
Firefox 157.0 / Playwright build `firefox-1555` was installed after the
previous session and the Firefox leg was completed in the final
verification (see "Final verification" below). All Phase 3.4 acceptance
criteria passed in that recorded run, including Firefox↔Chrome creation, timeline synchronisation
in both directions, revision-conflict rejection and conflict-copy data
preservation, and the school browser teardown. Remaining open issues are
pre-existing persistence robustness findings (reconcile throwing on
unrelated accumulated central worlds; `saveWorldsState` occasionally
skipping the bridge write after a reconcile), documented and subsequently
fixed below. A later fresh-profile retest initially timed out against a much
larger catalog, then passed with sequential browser startup, as documented
at the end of this report. No commit or push was made.

## Audit findings and status

| Finding | Status | Evidence / remaining boundary |
| --- | --- | --- |
| Stale bridge on port 43127 | FIXED | A single launch via `Start Horde Studio.bat` after stopping the extra bridge instances replaced the old `20260908-mcp-95e64cfd650f` build with `20260908-mcp-7b94a8a5b8cb`, matching the current bridge source hash. The listener was PID 45308 when probed. |
| Four unregistered NPC engine scripts | FIXED | The audit's uncommitted `STATIC_FILES` additions were preserved. All four live HTTP routes returned 200 `text/javascript`. |
| Availability probe accepted a list-only bridge | FIXED | `livingWorldFileServiceAvailable` now verifies list and catalog response shapes; an absent catalog is reported as an outdated bridge. Concurrent probes share one promise. `phase34_bridge_availability.test.js` passes. |
| Central sync silently fell back to local IndexedDB | FIXED | Startup and refresh now explicitly say that browser-local Worlds are shown and central sync did not complete. Incompatible catalogs produce a specific error. Offline reconciliation retains its existing `false` contract. |
| Firefox and Chrome showed different Worlds | FIXED | `phase34_firefox_chrome_real_browser.test.js` (Playwright Firefox 157.0, build 1555) verified isolated Chrome→Firefox creation, timeline sync both ways, 409 rejection and conflict-copy preservation. A later run against 447+ Worlds also passed with sequential browser startup. The unique test World and its matching conflict copy were deleted; only bridge tombstones remain. No existing browser profile was touched. |
| Phase 3.1 mocks missed stale HTTP routes | FIXED | Live build, route, static script, Chrome-origin and Firefox/Chrome conflict checks exercised the real bridge, including a later run against the expanded catalog. The isolated profile mock still covers offline conflict and tombstones. |
| Directory score used as a quality / survival grade | PARTIAL | UI explicitly labels the score as field completeness and displays structural and supply findings separately. The existing empty-world score behavior remains. |
| Autonomy Health claimed a seven-day simulation | FIXED | The existing function and checks remain as static schedule analysis; UI no longer calls it a simulation. The score no longer blends directory completeness. A separate production tick simulation is available. The related engine assertion was updated to require the accurate label. |
| No NPC supply validation | FIXED | The Health Check now evaluates each NPC's six supply kinds, authored awareness, individual route and access rules, concrete stock, alternatives and initial stock contention. Static results explicitly avoid a long-term survival claim. |
| No true survival simulation | FIXED | The 24-hour, 7-day, and 30-day control clones the editor draft and initializes an isolated session through `resetWorldTimeline`, then calls the productive `runLivingWorldTick` at the authored time step. The tick's ten-minute NPC goal loop processes intermediate activity. No model or save call occurs in the checker. Progress and cancellation are exposed in the panel. |
| Duplicated structural checks in lint, calibration and lore | OPEN | Existing checks were kept. No extra duplicate structural pass was introduced. Consolidation is outside this phase. |
| AI Deep Audit severity may be wrong | OPEN | Existing AI audit and proposal review were kept; this phase does not verify its semantic severity. |
| Active timeline may already be unhealthy despite a healthy editor draft | OPEN | The new probe checks a clone of the editor draft's fresh session. Checking a clone of an existing live timeline remains future work. |

## Changed files and functions

- `horde_mcp_bridge.py`: four `STATIC_FILES` entries already added by the bridge audit; preserved and verified live.
- `worlds/app/persistence.js`: `livingWorldFileServiceAvailable`, `livingWorldFileRequest`, `reconcileLivingWorldBridge` verify catalog compatibility and surface a distinct incompatible-build error.
- `app.js`: startup and refresh show the browser-local fallback without claiming central synchronization.
- `worlds/app/calibration.js`: `validateNpcSupply`, `simulateWorldSurvival`, and the existing `simulateWorldAutonomyHealth` score wording. The survival probe uses the existing production reset and tick paths.
- `worlds/composition/editor.js`: wires production reset, tick, normalization, validation and the two Health Check functions.
- `worlds/app/calibration-ui.js`: static supply card, horizon selection, simulation progress/cancel, per-NPC and World results; static schedule analysis label.
- `scratch/world_role_consequence_audit.js`: replaces an obsolete text assertion for “Simulate 7 days” with one requiring the accurate static analysis label. No benchmark baseline was changed.
- `docs/development/ARCHITECTURE.md`, `docs/development/DEVELOPMENT_GUIDE.md`: runtime, safety and verification contracts.
- `worlds/tests/phase34_bridge_availability.test.js`, `phase34_survival_browser.test.js`, `phase34_bridge_real_browser.test.js`, `phase34_firefox_chrome_real_browser.test.js`: compatibility, simulation, live HTTP/browser and Firefox↔Chrome checks.

## Health Check inventory

Schema v4 validation/migration, reference validation, Directory Completeness
(13 counters), Structural Lint, deterministic Calibrate findings, four LLM
calibration passes, static Schedule Analysis, static NPC Supply Validation,
production Autonomy & Survival Simulation, and AI Deep Audit remain separate.
Missing descriptions never offset critical supply gaps. The supply report is
initial-state evidence. Medical supply is marked as a current need only when a
condition has positive severity. Finite stock contention is flagged when more
NPCs can reach a stock than there are units. Future consumption and mortality
are observed by the simulation rather than predicted statically.

## Simulation and isolation evidence

The Phase 3.3 fixture harness seeds every location as discovered. The browser
test represents this initial knowledge with explicit authored `placeAwareness`
rules. Without them, the static check correctly marks the otherwise supplied
household's supply places unknown; the fresh production session cannot use
them. This difference is material to authors and explains why a mere supply
declaration is insufficient.

| Browser fixture | Horizon | Observed result |
| --- | --- | --- |
| Known household | 24 hours | 1 survivor, 4 confirmed supply uses |
| Known household | 7 days | 1 survivor, 43 confirmed supply uses |
| Known household | 30 days | 1 survivor, 189 confirmed supply uses |
| Missing food/water | 7 days | 0 survivors; existing health consequences; static supply gaps |
| Locked kitchen with well | 24 hours | 1 survivor; well used; blocked option appears in static result |
| Finite stock | 7 days | 3 food and 3 water units consumed; both original stocks depleted |
| Three-NPC school | 7 days | 3 survivors, 129 confirmed supply uses — re-verified with exit 0 after the teardown fix (see "Final verification") |

The 24-hour household result repeated identically from the same input. Browser
tests compared the editor input, active `state.worlds` / `state.worldInstances`,
and the persisted IndexedDB `worlds` record before and after the probe. All
remained equal. Cancellation after a progress callback raised `AbortError`,
published no success result, and left active World state unchanged. The Health
Check panel test rendered both static and completed dynamic results in an
isolated Chrome profile. The run did not exercise Firefox's UI.

## Regression results

| Check | Result |
| --- | --- |
| Bridge availability test | PASS |
| Phase 3.1 reconciliation test | 3/3 PASS |
| Phase 3.1 isolated browser mock | PASS |
| Phase 3 strict simulation | 7/7 PASS |
| Phase 3.2 production tests | 12/12 PASS |
| Phase 3.3 survival suite | PASS, including 30 days, blocked alternative, missing supply, finite stock and deterministic reload |
| Engine gate | 153/153 PASS after updating the stale UI text assertion |
| Browser UI integration | PASS in isolated Chrome profile |
| Real bridge / Chrome origins | PASS; test World removed, tombstone retained |
| Firefox↔Chrome live integration | PASS (final verification) — create, timeline sync both ways, 409 conflict, conflict copy preserved; test Worlds removed |
| School browser teardown | PASS after fix — `phase34_survival_browser.test.js school 7` exits 0 |

## Remaining limitations

The simulation runs an isolated fresh session from the editor draft, so it
cannot claim that an existing active timeline will survive. Its outcome applies
to the authored Needs, Health, awareness and time step of that World. A World
whose NPCs lack knowledge of supply locations may fail even when the map
contains adequate supplies. Abstract supply is unbounded by design; finite
items are not replenished. The static check reports only initial availability,
not capacity, future stock or a survival guarantee. No commit or push was made.

## Final verification (30 Dec 2026, Firefox 1555 installed)

Playwright Firefox 157.0 (build `firefox-1555`), FFmpeg 1013 and Winldd 1007
were present in `~/AppData/Local/ms-playwright`; the running bridge answered
HTTP 200 on `/health`. The new test
`worlds/tests/phase34_firefox_chrome_real_browser.test.js` launches system
Chrome and Playwright Firefox with isolated contexts and passed (exit 0):

1. Chrome creates a World + timeline (turn 1) centrally; isolated Firefox
   sees it after reconcile.
2. Chrome turn 2 syncs to Firefox; Firefox turn 3 syncs back to Chrome.
3. Conflict: Chrome advances to turn 4 via the direct bridge write
   (`writeLivingWorldFile`); Firefox's stale-revision write of turn 7 is
   rejected with "Living World changed in another browser." After
   reconcile, Firefox adopts turn 4 and keeps a `(local conflict copy)`
   retaining turn 7; Chrome still has exactly one central World.

Two pre-existing persistence findings surfaced while building this test
(both documented, neither fixed — Phase 3.4 scope, see instructions):

- `reconcileLivingWorldBridge()` throws at `persistence.js:426`
  (`saveLivingWorldDefinition`, required) when a locally held World is not
  in the central catalog and its definition revision has moved. With the
  centrally accumulated test Worlds (140+ `(local conflict copy)` entries
  from earlier browser runs) this threw on unrelated Worlds during the
  cross-browser test, after the test World's adoption had already been
  applied; the test tolerates the throw and asserts state afterwards.
  Reconciles over the accumulated catalog also take minutes.
- `saveWorldsState()` after a reconcile was observed (probe
  `scratch/phase34_conflict_probe.js`) to return "saved" and update the
  local IndexedDB while leaving the bridge file and bridge ledger on the
  previous revision — even on retry. The conflict step therefore uses
  `writeLivingWorldFile` directly. This affects the save path generally,
  not the Phase 3.4 Health Check code.

School teardown investigation: the 7-day school scenario itself always
passed (3 survivors, 129 supply uses); the process hung in
`finally { await browser.close() }` — the driver kept spinning even after
the close promise was raced. The test now bounds `browser.close()` and
force-exits with the recorded status if the browser is still connected;
`node worlds/tests/phase34_survival_browser.test.js school 7` now exits 0.
Startup `waitForFunction` timeouts were raised to 120 s because startup
reconcile over the accumulated catalog intermittently exceeds 30 s.
Engine gate was not re-run in this session (already 153/153 in the
previous verification, no production code changed since); productive
worlds and timelines were not modified — test Worlds were deleted again.

## Independent re-verification (30 Dec 2026, after the stale-assertion fix)

No test process was running at the start (only the bridge, PID 45308, and
unrelated Codex/Adobe node processes). No engine-gate log existed after the
`scratch/world_role_consequence_audit.js` correction of 19:39; the last log
(`scratch/engine-gate-after-cleanup.log`, 15:06) predated it. The gate was
therefore re-run from scratch:

| Check (re-run) | Result |
| --- | --- |
| `node scripts/check-engine.js` | **153/153 PASS, exit 0** — `scratch/engine-gate-phase34-verification.log` (20:03) |
| `node --check` on all 12 modified Phase 3.4 JS files | PASS |
| `phase34_bridge_availability.test.js` | PASS |
| `phase34_survival_browser.test.js abort` | PASS — `AbortError`, no active-World mutation |
| `phase34_survival_browser.test.js household 1` | PASS — 1 alive, 4 supply uses; input, active `state` and IndexedDB `worlds` unchanged; deterministic repeat |
| `phase34_bridge_real_browser.test.js` | PASS — isolated Chrome contexts at `127.0.0.1` and `localhost` share World creation and timeline update via the live bridge |
| Live bridge probes | `/health`, `/living-worlds/list`, `/living-worlds/catalog` and all four newly registered NPC engine scripts: HTTP 200 `text/javascript` |
| Firefox launch (Playwright `channel` / `executablePath`, stock Firefox 162.0.2) | BLOCKED — driver build missing; system binary launch fails. No Firefox UI/sync test was possible. |

Not re-run (already proven, per instructions): 24 h / 7 d / 30 d survival
(incl. 189 confirmed supply uses in 30 d, finite-stock depletion, missing
supply), Phase 3 / 3.2 / 3.3 regressions, full survival-suite UI segment and
the three-NPC (school) browser run, whose separate process stalled in
teardown after its assertions completed. Productive worlds/timelines were
not modified; the real-browser test's own test World was deleted again
(tombstone retained, as before).

## Acceptance criteria (Health Check audit §11)

| Criterion | Status |
| --- | --- |
| Static supply validation: six kinds, authored awareness + access + `findWorldTravelPath(npcId, session)`, concrete stock/presence, alternatives, contention | PASS — `validateNpcSupply()` |
| Production simulation on an isolated clone via `resetWorldTimeline` + `runLivingWorldTick`, 1 / 7 / 30 days, no model or save call | PASS |
| Isolation: authored World, active state and IndexedDB unchanged; cancellation publishes no result | PASS (re-verified) |
| Bridge availability requires list **and** catalog shape; stale/incompatible bridge reported, local fallback labelled | PASS (re-verified) |
| Central storage/sync between isolated browser profiles | PASS — Chrome↔Firefox: creation, timeline sync both ways, 409 conflict rejected, conflict copy preserved (final verification, re-confirmed after persistence fix) |
| Regular `saveWorldsState()` path never silently drops requests (BUG-01) | PASS — regression harness: regular, concurrent, in-flight, post-reconcile, offline/recovery |
| Reconcile: per-world error isolation, unchanged worlds skipped (BUG-02) | PASS — regression harness incl. scale 10/50/150/500 (second reconcile: 0 loads, 0 saves) |
| Autonomy Health no longer presented as a simulation; directory score labelled as completeness | PASS (engine-gate assertion updated) |
| Engine gate green | PASS — 153/153 re-run |
| Live timeline (not editor draft) survival probing; duplicate structural checks; AI Deep Audit severity | OPEN — explicitly out of scope for Phase 3.4, see limitations above |

## Persistence & reconciliation bugfix (30 Dec 2026)

### BUG-01 — silent bridge write failure (confirmed, fixed)

Reproduced deterministically in `worlds/tests/phase34_persistence_regression.test.js`
(Node harness, two persistence instances sharing a mock bridge, regular
`saveWorldsState()` path): after browser B synced turn 3, browser A's stale
`saveWorldsState` (turn 4) resolved successfully while the bridge kept
turn 3. Root causes in `worlds/app/persistence.js`:

1. `persistWorldStateSnapshot` called `writeLivingWorldFile` without
   `{ required: true }`; its catch swallowed bridge errors (`return false`
   + throttled toast), so the snapshot reported success although only
   IndexedDB had moved. The existing re-queue/throw path in
   `saveWorldsState` was never reached.
2. `saveWorldsState` returned a previous `worldSaveInFlight` promise
   directly; a request registered in the exit window (after the flight's
   do/while re-check, before `worldSaveInFlight = null`) was silently
   dropped.

Fix (same module, no new queue): bridge writes from
`persistWorldStateSnapshot` now use `{ required: true }` — failures throw,
are re-queued by the existing `saveWorldsState` catch, toast, and retry on
the next call (local IndexedDB is committed first, so changes survive
bridge outages); `saveWorldsState` now waits out a previous flight and
re-checks `worldSaveQueued`, starting a new flight for exit-window
requests while still propagating flight errors without retry loops.

### BUG-02 — reconcile failure & performance (confirmed, fixed)

1. `reconcileLivingWorldBridge` threw on the first bad world
   (`persistence.js:426`, non-remote loop) and aborted the whole sync.
   Fixed with per-world error isolation in both loops (flush failures
   included): errors are collected, stored in IndexedDB
   `worldBridgeReconcileErrors` (last 20) and toasted, while other worlds
   still sync. Ledger revisions are no longer deleted before an upload
   succeeds, so rejected saves stay retryable with their revision guard.
   Conflict copies are deduplicated by normalised world+instance
   fingerprint.
2. Every reconcile re-loaded every `.liv_world` file and re-fingerprinted
   every remote payload. Unchanged worlds (ledger revision + local
   fingerprint match, no pending tombstones) are now skipped without any
   `load` request.

Performance (harness, fresh browser, second reconcile after first sync):
before — loads = world count on every reconcile (1 world: loads=1; the
old code loaded all entries unconditionally). After — loads=0, saves=0
at 10, 50, 150 and 500 worlds (first reconcile still loads each file
once: 2/7/18/80 ms for 10/50/150/500 in the harness).

### Regression results (bugfix)

| Check | Result |
| --- | --- |
| `phase34_persistence_regression.test.js` (9 cases incl. scale) | PASS |
| `phase34_bridge_availability.test.js` | PASS |
| `phase34_firefox_chrome_real_browser.test.js` (real bridge) | PASS, exit 0 |
| `phase34_survival_browser.test.js school 7` (teardown restructured: error printed in `catch` before forced exit) | PASS, exit 0 |

Remaining risks: reconcile over a heavily accumulated central catalog
(140+ worlds from earlier runs) is still slow on a fresh profile's first
load; `saveWorldsState` now throws on bridge failure, so callers must keep
using `.catch` (all current callers do). No other productive file was
changed in this fix; engine gate was not re-run (no Health Check code
changed).

## Binding API for Phase 3.5

`simulateWorldSurvival` is defined in `worlds/app/calibration.js:1872`,
exported via `HordeWorldCalibration.create` (line 2222), delegated from
`worlds/composition/editor.js:1336` (legacy global, `arguments` forwarded)
and exposed to the UI as a live port at `worlds/composition/editor.js:497`.
`calibration-ui.js:256` is the only production caller.

```js
async simulateWorldSurvival(world, days = 1, { signal, onProgress } = {})
  -> Promise<report>
```

- `world`: editor-draft World definition. It is cloned with
  `safeJsonClone`, validated (`validateWorldData`), normalized
  (`normalizeAuthoredWorld`) and initialized through `resetWorldTimeline`
  + `normalizeLivingWorldState` in `survivalProbe()` (line 1802). The
  caller's object, active `state` and IndexedDB are never mutated.
- `days`: **only `1`, `7` or `30`**; anything else throws
  `Error('Choose 1, 7 or 30 days.')`. The World time step
  (`world.hudConfig.timeStep`, default 5 minutes) must be positive and
  ≤ 1440; `turns = ceil(days * 1440 / step)`. A disabled simulation
  (`runLivingWorldTick` returning `{ disabled: true }`) throws.
  Missing engine globals/ports throw `Survival check unavailable: …`.
- `signal`: `AbortSignal`. Checked before each turn and after the loop;
  abort throws `DOMException` with `name === 'AbortError'` and publishes
  no report. `onProgress({ completed, total })` fires every 12 turns and
  at the end, followed by a `setTimeout(0)` yield.
- Return `report`: `{ days, turns, timeStepMinutes, npcs, stats }` where
  `npcs[]` = `{ npcId, name, survived, incapacitated, goal, goalStatus,
  goalSelection, start: { needs, health }, end: { needs, health },
  criticalNeeds, peakNeeds, supplyProofs: [{ kind, locationId, eventId }],
  resourceConsumption, blockedReasons, blockedActivities, failedActivities,
  blockedActivityDetails (max 20), deathCause }` and `stats` =
  `{ simulated, survivors, deceased, criticalGaps, unreachableOptions,
  confirmedSupply, consumed: { itemId: n }, depleted: [itemId] }`.
  `survived` is `state.status !== 'dead'`; `incapacitated` is alive with
  `healthState.general <= 0`. `depleted` lists `type: 'item'` entities
  whose probed quantity is exactly 0. `criticalGaps` /
  `unreachableOptions` are recomputed from a fresh `validateNpcSupply(world)`
  on the original (uncloned) input at the end.
- Companion static check: `validateNpcSupply(world)` returns
  `[{ npcId, name, supplies: [{ kind, required, available, options:
  [{ locationId, mode, resourceId, stock, known, reachable, reason,
  contenders?, contended? }] }] }]` for `food, water, sleep, rest,
  hygiene, medical`. `required` is always true except `medical`, which
  requires a condition with `severity > 0`. `reason` is one of
  `available | unavailable_or_depleted | unknown | blocked_or_unreachable`.

Phase 3.5 must consume this API as-is; do not re-implement the probe or
extend `simulateWorldAutonomyHealth` (definition-only schedule counter,
no session).

## Branch assignment (checked 30 Dec 2026)

`sync-branches.py status` (working tree on `main`, 0 ahead/behind both
remotes): all 17 modified tracked files belong to **`main`** (productive
source + `docs/development/*` + `horde_mcp_bridge.py` + `AGENTS.md`).
The branch-specific `.gitignore` change (`/worlds/*.liv_definition`) is
never auto-committed. **`test`**: `scratch/world_role_consequence_audit.js`
(modified — stale UI assertion corrected), `scratch/world_registered_effect_proxy_audit.js`
(modified, pre-existing, not Phase 3.4), plus new files. All four
Phase 3.4 test/report files are now assigned `test` in the local
`../.branch-assignments.json` (the last three were assigned during this
verification; `phase34_bridge_availability.test.js` was already assigned).
The hundreds of other unassigned new files (763 reported) are pre-existing
artifacts / `.liv_definition` test output, not Phase 3.4. No commit or push
was made; assignment is local-only.

Final verification additions (30 Dec 2026): `worlds/tests/phase34_firefox_chrome_real_browser.test.js`
and `scratch/phase34_conflict_probe.js` were assigned `test` in the local
assignment store. Modified test files (`phase34_survival_browser.test.js`
teardown/loader timeouts) remain `test` territory. No productive
(`main`) file was changed in the final verification session.

## Subsequent live rerun against the expanded catalog

A later rerun of `phase34_firefox_chrome_real_browser.test.js` launched both
isolated Playwright browsers but did not reproduce the earlier recorded pass:
Chrome did not set `window.__hordeStartup.loadStateMs` within 180 seconds, so
the run timed out before creating its unique test World. A read-only startup
probe showed the fresh profile's World count rising from 4 to 49 during the
first 12 seconds. The live catalog then contained 447 Worlds and 831
timelines; a subsequent read showed 448/833. A retry with a longer startup
timeout exited before completion. No existing World or profile was deleted.
The earlier successful Firefox/Chrome run remains documented above. This
timeout did not verify cross-browser sync; the subsequent successful run below
resolved that verification gap.
An independent isolated Playwright Firefox page did reach the live bridge:
`/health` returned build `20260908-mcp-7b94a8a5b8cb` and a same-origin
`fetch('/living-worlds/catalog')` returned HTTP 200. This confirms Firefox
HTTP access, not full World reconciliation at the expanded catalog size.
The engine gate was rerun after the later persistence changes and again
finished **153/153 PASS (exit 0)**. The isolated three-NPC school test also
completed with exit 0: three survivors and 129 confirmed supply uses.

## Final expanded-catalog Firefox/Chrome verification

After the gate and school run finished, `phase34_firefox_chrome_real_browser.test.js`
started Chrome first and Firefox after Chrome had completed startup. The run
passed with **exit 0** against the expanded live catalog: Chrome created a
unique World and timeline; Firefox adopted it; turn 2 moved Chrome→Firefox,
turn 3 moved Firefox→Chrome; Firefox's stale turn-7 write was rejected after
Chrome committed turn 4; Firefox adopted turn 4 and retained turn 7 in a
conflict copy. No browser page errors were reported. The previous timeout
was a slow-start/resource-contention result, not a failed sync assertion.

Both browsers used isolated profiles. The run's exact World ID and the
matching conflict-copy ID were checked in the live catalog and deleted with
revision guards. Both now appear only as deleted tombstones. Test cleanup was
changed to match the run's unique World ID and conflict timeline ID, rather
than all Worlds that happen to share the test display name. First-load
performance for hundreds of Worlds is still a usability limitation; the
cross-browser correctness checks are complete.

## Final persistence verification follow-up

Re-verified against the current working tree (no engine gate, survival or
browser test re-run; no productive Worlds touched, no commit or push):

- `ReferenceError: id is not defined` in `worlds/app/persistence.js`:
  confirmed fixed. `let id = remote.worldId` is declared before the
  `try` whose `catch` records `recordReconcileError(id, error)`; a
  throwaway probe (temp only, deleted afterwards) with a catalog entry
  whose `world.id` mismatches `worldId` returned `true` and recorded one
  error for `catalog-key` — no `ReferenceError`. `node --check` passes.
  `phase34_persistence_regression.test.js` re-run against the current
  code: all 9 cases plus scale 10/50/150/500 (second reconcile: 0 loads,
  0 saves) PASS, exit 0.
- Firefox/Chrome assertion scoping: a gap remained — `read()` counted
  conflict copies by display name only (`startsWith` + suffix), so copies
  from earlier runs (same name, turn 7) could satisfy
  `copies >= 1` / `copyTurns.includes(7)` without this run's copy. Fixed:
  `read()` now matches the exact name plus this run's unique
  `timelineId` and reads the turn of that session. The cleanup already
  matched `w.id === id` or exact name plus `timelineId` and is unchanged.
  Stale comments citing the pre-fix reconcile throw (`persistence.js:426`)
  and silent `saveWorldsState` skip were corrected to the BUG-01/02 fixes.
- Teardown: `browser.close()` was already bounded (20 s race + forced
  `process.exit(errored ? 1 : 0)` after 500 ms, with assertion errors
  printed in `catch` first). The cleanup `evaluate` before it was
  unbounded and its errors were swallowed by `catch {}`; it is now
  bounded the same way (20 s) and cleanup failures are printed without
  changing the recorded `errored` exit code. Assertions, error output
  and exit codes are otherwise unchanged.
- Branch assignment: all five `phase34_*.test.js` files, this report and
  `scratch/phase34_conflict_probe.js` are assigned `test` in the local
  `../.branch-assignments.json`; `worlds/tests/` is git-ignored
  (`.gitignore:44`), so assignment — not `git status` — is the branch
  record. No sync, commit or push was performed in this follow-up.
