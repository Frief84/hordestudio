# AP23 — TinyBrain 3 (investigation and disabled-by-default integration)

Date: 2027-01-01. Branch: `integration/upstream-20.0.2-wp03`, app version `18.3.6`.
No commits, pushes, merges, version change, portable ZIP, database migration,
Phase 3.5, or paid API calls. `scratch/database-audit/` untouched.

## 1. Investigation: what TinyBrain 3 actually is

Locally only two ignored scratch artifacts existed
(`.gitignore:45` ignores `/scratch/`):

| File | Size | SHA-256 |
| --- | --- | --- |
| `scratch/wp03-tinybrain/engine.js` | 9,751 B | `6b3c0fd3b7e0555b682ef08c7a6c1dfb57bc1d5ba08a5b96d54caa2ccdb706eb` (computed 2027-01-01, not previously pinned) |
| `scratch/wp03-tinybrain/model.bin` | 23,000,380 B | `d9141e4289083aed5bb58cb1bde3d4cbe21430f1fdd24520700c8fb99aaa1d10` (matches `UPSTREAM_20_0_2_WP01_WP02.md:358`) |

`engine.js` is a pure-JS, CPU-only two-head BERT classifier (6 layers,
width 384, INT8 weights with FP32 scales; `engine.js:38-60,97-201`). Its only
entry point is `create(buffer)` → `{ classify(mode, text) }`. Two heads:
intent classification (34 labels) plus token-role spans
(`place|item|person|surface|time|link`). Hard gates: cutoff `0.88`
(`engine.js:4`), input ≤ 512 chars, and the tokenizer rejects any non-`a-z`
letter after NFD diacritic stripping (`engine.js:7-11`) — so umlauts/ß never
reach the model. Modes: `world`, `chat`, `human`, `help`, `editor`.
It returns free-text spans, not canonical IDs.

No worker, service, `LICENSE.txt`, manifest, or UI existed locally, and no
upstream `service.js`/`worker.js` protocol was available. The Apache-2.0
license claim in `UPSTREAM_20_0_2_WP01_WP02.md:358` and the CPU/RSS figures
there rest on a single test-only Node run; they were re-verified only for
classification behaviour (below), not for license or performance.

## 2. Overlap with existing systems (why no parallel engine)

- Existing Labs already has two runtimes: TinyBrain 2 (Cactus Needle 2,
  WASM structured router, `infrastructure/labs/labs-needle*.js`) and
  TinyBrain 1 (SmolLM2-135M, `labs-embedded*.js`), dispatched by
  `infrastructure/labs/labs-core.js` (`enabled:false` by default, all
  policies `off`).
- TinyBrain 3 overlaps in *purpose* only: its `world` labels duplicate
  `world_micro_frame` intents, its `sequence` splitting duplicates the
  resolved-intent/scene-controls multi-step path, and its `chat`/`human`
  modes duplicate `social_signal`/`memory_gate`-style tasks. Feeding its
  free-text spans directly into `trustedWorldMicroMove` would be unsafe:
  canonical-ID grounding and route validation are mandatory.
- Therefore AP23 extends the canonical Labs core only. No new settings
  store, no second intent pipeline, no commit path.

## 3. Integration implemented

- `infrastructure/labs/tinybrain3.js` (new): adapter exposing the pinned
  model ID/SHA-256/cutoff, a conservative non-ASCII abstention gate,
  `mapWorldResult()` (grounded place spans → `destinationId` only on exact
  authored-name match; `sequence`/`recall` deliberately abstain) and
  `classifyWorld()`. It abstains when no verified provider bundle sets
  `window.HordeTinyBrain3Provider`. The model itself is **not** shipped.
- `infrastructure/labs/labs-core.js`: `tinybrain3` added to the runtime
  enum (default stays `needle`); `propose()` serves only
  `world_micro_frame` for it; `requestStructured()` dispatches through the
  adapter and the existing task validator still decides; `completeText()`
  rejects it (classifier only); `capabilityTier` maps it to `micro`.
- `index.html` / `infrastructure/labs/labs-ui.js`: a disabled-by-default
  TinyBrain 3 radio card and setup panel. Enabling it is blocked in the
  save handler until a verified model is distributed.
- `horde_mcp_bridge.py`: static route for `tinybrain3.js`.
  `scripts/build-portable.sh`: includes the adapter.
- `scripts/check-engine.js`: `tinybrain3_audit` suite + syntax check.

## 4. Verification

| Check | Result |
| --- | --- |
| `node --check` tinybrain3.js, labs-core.js, labs-ui.js; `py_compile` bridge | PASS |
| `node scratch/tinybrain3_audit.js` | PASS — config defaults, abstention gate, mapping (grounded travel → `move`/`completed`; ungrounded, below-cutoff, `none`/`clarify`/`sequence`/`recall` → abstain/no-op), no-provider fallback, non-World-task skip, stub-provider accept, German abstention before provider call |
| Same audit, real scratch engine | PASS — pinned SHA-256 matches; `I go to the market` → `travel` ≥ 0.88; all four tested German commands → `none` |
| Full `node scripts/check-engine.js` (package boundary) | PASS — **159/159**, including `tinybrain3_audit` |

Engine tests passing do **not** mean functional browser integration: no
browser run has exercised the TinyBrain 3 radio, because the model is not
distributed and the runtime cannot be enabled. That is intentional and is
recorded as an open deviation in §5.

## 5. Open deviations / not integrated (to be re-checked in AP26)

1. **Model and license not distributed.** No `model.bin` in the product
   tree and no local `LICENSE.txt`; redistribution is blocked until the
   license is verified locally. The adapter is present but inert.
2. **No upstream worker/service protocol** was available locally, so no
   browser worker was invented. A future provider bundle must set
   `window.HordeTinyBrain3Provider.classify(mode, text)` and verify the
   pinned SHA-256 before serving the model.
3. **English only.** German and other non-ASCII input abstains in the
   adapter and, even if it reached the engine, in the tokenizer; the
   regular deterministic pipeline handles it. `sequence` handling stays
   with resolved-intent/scene-controls.
4. **AP22 residuals (pre-existing, checked 2027-01-01):** transport,
   swimming, encounters and room-plan unit tests pass and
   `HordeSwimming.transfer` is wired into `movePlayerAlongWorldPath`
   (`worlds/app/travel.js:922`), but vehicle-cabin boarding/disembarking,
   the encounters UI and the room-plan UI have no production caller yet.
   AP25 (Bellwether water) depends only on the wired swim path, not on
   the vehicle cabin. These remain AP22 follow-ups, not AP23 scope.

## 6. AP22 status note

`worlds/tests/{transport,swimming,encounters,room-plan,npc-social,
scene_controls}.test.js` all pass, and the full engine gate was 158/158
before AP23. The AP22/AP21 work is present in the dirty tree but was not
re-documented in `WP03_CODEX_IMPLEMENTATION_PROGRESS.md`; the residual
caller gaps above are the only known unfinished part.
