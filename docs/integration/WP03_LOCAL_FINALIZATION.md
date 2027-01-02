# WP03 — Local Finalization AP27–AP34 (2027-01-02)

AP35–AP37 subsequently closed the backup and Policy Panic residuals below.
See `WP03_FINAL_ACCEPTANCE.md` for the current local technical decision and
`WP03_OPENCODE_PROGRESS.md` for the focused verification. The status in this
AP27–AP34 record is historical.

## Subsequent Codex acceptance review (2027-01-02)

See `WP03_FINAL_ACCEPTANCE.md` for exact files, tests and remaining paths.
The scoped World persistence browser audit now passes after a contract-aware
bridge mock and a production fix that excludes separate media assets from
file-bridge definitions. Vehicle chat now uses the existing session-controller
mutation/save/rollback path. A new real-browser chat test covers boarding,
continuation and disembark. Full Engine Gate: **161/161** after these changes;
public archives 8/8; Labs browser smoke passed. The VH2 browser audit
advanced past the Asset bible `Reference label` step without a product patch,
but its later full-backup download step remains unresolved. Policy Panic
existing-install revision handling remains open. This review is therefore
**not a final local acceptance**. No release operation was performed.
The portable stager now reads the committed `main` inventory rather than the
integration checkout's `HEAD`; syntax and a read-only 486-path probe passed.
The VH1/VH2 call-voice browser audit also passed with an offline fixture.
The branch-assignment store has 88 remaining unassigned paths, itemized in
the final report; 66 belong to the separate untouched database audit.

Branch: `integration/upstream-20.0.2-wp03`, HEAD `5f7dd5a`, app `18.3.6`.
No commits, pushes, merges, version change, portable ZIP, database migration,
Phase 3.5, or paid API calls. `scratch/database-audit/` untouched
(`git status`: 0 changes there). Working tree remains the source of truth:
67 modified + 119 untracked entries at finalization.

## Status AP27–AP34

| AP | Status | Evidence |
| --- | --- | --- |
| AP27 | PASSED | Grep stocktake: AP26 deviations 1–7 confirmed; AP22 residuals confirmed (no production caller for `prepare/board/disembarkVehicleTrip`, `beginEncounter`, `roomPlan`). |
| AP28.1 | PASSED | `docs/development/TINYBRAIN3_ARCHITECTURE.md`; measured header + timings from `scratch/tinybrain3_measurements.js`. |
| AP28.2 | PASSED | Local-only worker/provider, hash-before-classify, bridge env gate verified (off→404, on→200), UI verify gate, default off. |
| AP29 | PASSED | Exit-click vehicle boarding/disembark/continuation + encounter/room-plan UI via existing owners. See §2. |
| AP30 | PASSED | NPC social/scene-controls + VH2 audits re-run PASS; no VH2 files changed. |
| AP31 | PARTIAL | 8/8 worlds PASS; AP25 patch idempotent. 125 pre-existing unassigned files remain (owner decision; commits blocked by design). |
| AP32 | PASSED | Survival runner on real bridge PASS; no external API needed for the new paths. |
| AP33 | PARTIAL | 10 targeted suites PASS; two pre-existing harness defects re-confirmed, not weakened. See §4. |
| AP34 | PASSED | Engine gate **161/161** (run twice); survival 1/7/30 + Health Check + abort PASS; Labs browser smoke PASS. |

## 1. Changes

### TinyBrain 3 (AP28.1/AP28.2)

- `docs/development/TINYBRAIN3_ARCHITECTURE.md` — architecture, Mermaid call
  path, influence matrix, comparison, measured behaviour, assessment.
  Key measured facts (Node 24, this machine): 6 layers / width 384 / 30,522
  vocab / 105 tensors / 23,000,380 B, pinned SHA-256 verified; init 78 ms;
  single `world` classify 127–191 ms, two-clause `sequence` 568 ms; RSS
  79 → ~130 MB. German → `none`; negation → `none`. Parameter count,
  training data, and license: **unknown** (no `LICENSE.txt` in checkout).
- `infrastructure/labs/tinybrain3-worker.js` (new, own code) — fetches
  engine+model from bridge routes, verifies SHA-256 before `create()`.
- `infrastructure/labs/tinybrain3-provider.js` (new) — lazy Worker,
  `window.HordeTinyBrain3Provider.classify`, 15 s timeout, `verify()`,
  `dispose()`. Installing it does not enable Labs.
- `horde_mcp_bridge.py` — `/labs/tinybrain3/{engine.js,model.bin}` in
  `BridgeHandler.serve_app_file` only: fixed filenames under ignored
  `scratch/wp03-tinybrain/`, only when `HORDE_TINYBRAIN3_LOCAL=1`, else 404
  (traversal → 404, probed). Static entries for worker/provider.
- `infrastructure/labs/labs-ui.js` + `index.html` — "Verify local model
  (this device)" button; Save with TinyBrain 3 enabled blocked until a
  successful verification in this session; switching runtimes disposes the
  provider. Default stays off.
- `scratch/tinybrain3_audit.js` — added stub-Worker provider test.
  `scratch/tinybrain3_measurements.js`, `scratch/ap23_labs_browser_smoke.js`
  updated. `scripts/check-engine.js` — worker/provider syntax checks.
- **Not done by design:** upstream engine code was *not* copied into the
  product tree; the model was not distributed, committed, or staged into a
  portable package (`scratch/` is excluded from portable staging).
  Do not commit `tinybrain3-worker.js`/`tinybrain3-provider.js` to `main`
  until a license is verified — assignment (local store only) is not
  publication.

### Living Worlds / Transport (AP29)

- `worlds/app/session-controller.js` — `boardVehicleThroughExit` (vehicle
  exits board a clock-bound cabin trip instead of instant
  `movePlayerAlongWorldPath`), `disembarkVehicle`, `continueVehicleRide`;
  all inside `attemptWorldStateMutation` + `saveWorldsState` + rollback,
  same discipline as ordinary travel. Exported and delegated in
  `worlds/composition/runtime.js`.
- `worlds/app/play-ui.js` + `index.html` — status-panel sections:
  Vehicle (status, Get out, Stay aboard continuations), Room Plan
  (read-only `HordeWorldPlayerView.roomPlan`), Sparring
  (`HordeWorldEncounters.beginEncounter`/`performEncounterAction` with the
  real `rollSecureDie` dice owner, via mutation wrapper).
- Tests: `worlds/tests/transport.test.js` (+1 continuation test),
  `scratch/wp03_ap29_vehicle_test.js` + gate wrapper
  `scratch/world_vehicle_session_audit.js` (161st suite).
- Residual: chat `parseVehicleCommand`/`parseVehicleCommandWithSpeech`
  still have no caller; chat travel to a vehicle exit moves instantly via
  the leg path. Cabin trips are reachable via exit click / vehicle panel.

## 2. Locally usable functions (evidence)

| Function | How to use locally | Evidence |
| --- | --- | --- |
| TinyBrain 3 classification | Bridge with `HORDE_TINYBRAIN3_LOCAL=1` → Labs → TinyBrain 3 → Verify → enable (Shadow/Assist) | Audit + measurements + bridge probe + browser smoke |
| Vehicle cabin trips | Click a vehicle exit (bus/taxi/train/boat/ferry/car) | `world_vehicle_session_audit`, transport tests |
| Disembark / onward ride | Vehicle panel at the stop | Same tests |
| Sparring bouts | Status panel → Sparring → Spar with … | encounters tests + play-ui wiring |
| Room plan | Status panel → Room Plan | room-plan test (read-only, knowledge-gated) |
| Swimming, Bellwether water, Policy Panic objects | Play as before (AP25) | Public worlds 8/8, swimming/transport audits |
| NPC social / routines | Existing NPC simulation | npc_social 7/7, gate |
| VH2 calls / photo fusion | VH2 workspace (fake provider offline) | AP24 audits re-run §3 |

## 3. Test results

- Engine gate: **161/161** (twice; second run after the bridge-handler fix).
- Survival: `python scratch/wp03_survival_bridge_runner.py` — 1/7/30 days,
  World Health Check (static+dynamic), abort — **PASS**, exit 0.
- Browser: `node scratch/ap23_labs_browser_smoke.js` — **PASS** (verify
  fails gracefully without a bridge; enable blocked).
- Targeted: transport/encounters/room-plan/swimming 12/12; npc-social +
  scene_controls 7/7; 10 AP32/AP33 suites PASS; `vh2_calls_audit` 2/2;
  photo-intent PASS; ElevenLabs offline PASS (`PYTHONPATH=.`).
- Bridge probe: env off → 404 ×3; env on → 200 engine (9,751 B) + model
  (23,000,380 B); traversal → 404.

## 4. Remaining errors / integration gaps

1. `scratch/vh2_horde_browser_audit.js` — pre-existing, non-gate: stops at
   Asset-bible `Reference label` input (resolved but not visible).
   Re-confirmed unchanged; not weakened. VH2 behaviour covered by
   call-voice + Python audits.
2. `scratch/worlds2_persistence_browser_audit.js` — pre-existing harness
   defect (mocks only file routes; bridge probes 404). Save/load evidenced
   by the real-bridge survival runner instead.
3. TinyBrain 3 license + training origin unknown; model not distributable.
   `chat`/`human`/`help`/`editor` modes and `sequence` remain unintegrated
   by design (see architecture doc §7).
4. Chat vehicle commands (`parseVehicleCommand`) unused; instant-leg travel
   still works.
5. Policy Panic `bundledId` not bumped (existing installs keep seeded copy);
   Ren publication rights unverified — local only.
6. 125 pre-existing unassigned files block any future commit via
   `sync-branches.py` (includes `scratch/database-audit/`, left untouched).

## 5. Codex-only residual tasks (prioritized, evidenced)

1. **Asset-bible Reference label visibility** (`vh2_horde_browser_audit`):
   product vs. fixture — investigate `getByLabel('Reference label')`
   visibility in the VH2 reference UI; do not weaken the audit.
2. **`worlds2_persistence_browser_audit` bridge-mode variant**: mock the
   `/living-worlds/*` probes or run against a real bridge like the survival
   runner.
3. **Chat vehicle-command integration**: route `parseVehicleCommand` /
   `withSpeech` into the turn pipeline (draft/effect/commit) so chat boarding
   uses cabins instead of instant legs — turn-pipeline risk, needs Codex
   review.
4. **TinyBrain 3 license decision**: obtain/verify a license for
   `engine.js` + `model.bin` before any `main` commit or portable inclusion.
5. **Policy Panic `bundledId` migration decision** for existing installs.

No other Codex work is outstanding from AP27–AP34. Stop and await release.
