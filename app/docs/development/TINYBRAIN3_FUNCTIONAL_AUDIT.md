# TinyBrain 3 — Functional Audit

Date: 2027-01-02 · App version: 18.3.6 · Local branch: `integration/upstream-20.0.2-wp03` (base `5f7dd5a`)
Upstream: `github.com/ddkhan24/hordestudio`, tag `v20.0.2` (`c734fe6`), cached locally in this checkout's git object store.

Scope of this audit: analysis, local inference tests and documentation only.
No productive module was changed, no new integration was added, no paid API
call was made, no full engine-gate run was executed, and `scratch/database-audit/`
was not touched. Existing measurements in `docs/integration/` and
`docs/development/TINYBRAIN3_ARCHITECTURE.md` (AP28.1/AP28.2) were reused and
re-checked where cheap. The only new test code was a throwaway harness in
`C:\Users\Frieder\AppData\Local\Temp\opencode\` (not committed, not in the repo).

> **Status note:** every local TinyBrain 3 file in this checkout is
> **uncommitted**: `infrastructure/labs/tinybrain3.js`,
> `infrastructure/labs/tinybrain3-provider.js`,
> `infrastructure/labs/tinybrain3-worker.js` and
> `docs/development/TINYBRAIN3_ARCHITECTURE.md` are untracked (`git status`),
> while `horde_mcp_bridge.py`, `index.html`,
> `infrastructure/labs/labs-core.js` and `infrastructure/labs/labs-ui.js`
> carry uncommitted modifications. "Introduced" below therefore means
> *present in the dirty working tree*, not *released*.

---

## 1. Executive summary

TinyBrain 3 ("mini6") is a small, English-only, CPU-only **intent and slot
classifier** — a quantized 6-layer BERT-style encoder with two output heads
(intent label + token roles). It reads one short player sentence and answers
"what kind of action is this, and which words name the place / item / person?"
It does **not** generate text, does not know world state, and does not write
state itself.

Upstream, it was built as a **grounded World-action interpreter**: the
classifier feeds `worlds/action-binding.js`, which re-checks every proposal
against the live exits, items and clothing, and `worlds/app/scene-controls.js`,
which executes 1–3 linked steps in one transaction with rollback, optionally
followed by one narration request. Outside Worlds, upstream uses it only for
fire-and-forget *observation* (diagnostics), never for effect.

In **our local application, that execution layer does not exist**.
`worlds/action-binding.js` and `worlds/app/scene-controls.js` (upstream
executor) are absent; the local `worlds/scene-controls.js` is a different,
read-only room-choice projection. What was integrated instead (AP23/AP28) is a
deliberately narrow adapter that routes the classifier through the existing
Labs `world_micro_frame` task. There, its only real effects are:

1. a **pre-commit movement fallback** — when deterministic parsing finds no
   (or no exact) target, a grounded `travel` candidate can move the player via
   the existing `trustedWorldMicroMove` / `movePlayerAlongWorldPath` path;
2. an **outfit fallback** — a `wear` candidate can trigger the existing
   `applyPlayerOutfitIntent` on the candidate's evidence text;
3. a **private prompt hint** — an accepted candidate (confidence ≥ 0.55) is
   injected into the DM system prompt as "validated classification, not canon".

Everything else the model can do — sequences, `chat` / `human` / `help` /
`editor` modes, `recall`, item/door/social intents — is either discarded by the
adapter or only visible in the prompt hint. NPC behaviour, Personality, Needs,
Goals, Living-World simulation, Virtual Humans 2 and Chat are **not** connected
to TinyBrain 3 locally, and (except for observation-only calls) not upstream
either.

**Verdict:** keep it exactly as narrow as it is — disabled by default,
`world_micro_frame` only, English only, hash-verified local opt-in. It is a
useful but redundant second opinion for single, clearly worded English movement
commands that deterministic parsing missed. It does not measurably save LLM
calls or tokens locally, and it must not be widened (sequences, NPCs, chat/human
modes, state writes) until the missing grounding/execution layer is designed
into the local turn controller. One genuine defect was found and should be
fixed in a follow-up: the Labs capability summary claims 8 micro tasks are
"available" for TinyBrain 3, but `propose()` serves only one of them (§7.3).

---

## 2. What TinyBrain 3 is

### 2.1 Measured identity (not assumed)

Only two upstream artifacts are present locally, both in ignored test material
(`.gitignore:45` ignores `/scratch/`). This audit re-verified both against the
cached upstream tag with `git cat-file`:

| File | Size | SHA-256 | Local vs upstream `v20.0.2` |
| --- | ---: | --- | --- |
| `scratch/wp03-tinybrain/engine.js` | 9,751 B | `6b3c0fd3…706eb` | **byte-identical** |
| `scratch/wp03-tinybrain/model.bin` | 23,000,380 B | `d9141e42…aaa1d10` | **byte-identical** |

`engine.js` is pure JavaScript (no GPU, no worker of its own, no service
calls). Its only entry point is `create(buffer) → { classify(mode, text) }`
(UMD; CommonJS in Node, `globalThis.TinyBrainEngine` in a worker). The
checkpoint header inside `model.bin`, parsed by
`scratch/tinybrain3_measurements.js`, states:

- version 1, token limit **48**, width **384**, **6** encoder layers,
  **12** heads, vocabulary **30,522**, **105** tensors, INT8 weights with FP32
  scales.
- Parameter count is **not stated in the header**. Upstream's
  `docs/development/TINYBRAIN_3.md` claims 22,402,985 parameters for the
  exported file; this audit did not re-derive that number.
- Base model (upstream `scripts/tinybrain/checkpoints.json`, pinned by hash):
  `sentence-transformers/all-MiniLM-L6-v2` revision
  `1110a243…b4d41`. Training: MLX on Apple Silicon, 89,615 synthetic examples
  (upstream claim), 3 epochs, seed 731. Training/evaluation scripts
  (`scripts/tinybrain/*`) are **not** present locally.

### 2.2 Two heads, one input

| Head | Output | Notes |
| --- | --- | --- |
| Intent head | One of **34 labels** | Cutoff **0.88** (`engine.js:4`): below it the engine returns `none` with `reason: 'uncertain'` and score 0. Scores are model outputs; upstream explicitly warns they are **not probability-calibrated** (`TINYBRAIN_3.md`). A score of 1.0 is not a guarantee. |
| Token-role head | Spans per role `outside \| place \| item \| person \| surface \| time \| link` | Spans are **free text**, never canonical IDs. The caller must ground them. |

Input gates (engine `tokenize`): string, ≤ 512 characters, mode must be known,
must contain at least one `a-z` letter, and after NFD diacritic stripping every
letter must be `a-z`. Non-ASCII letters (umlauts, `ß`, …) therefore never reach
the model — the model is effectively **English-only**. Token overflow past 48
tokens returns `none` / `unsupported` instead of truncating (a late negation
must not be cut off). Unknown mode, empty input or > 512 chars → `none` with
`reason: 'unsupported'`, score 0, in ~0 ms.

### 2.3 Modes and labels (from the checkpoint header)

| Mode | Allowed labels |
| --- | --- |
| `world` | travel, look, inspect, wait, take, place, open, close, lock, unlock, ask, invite, offer, recall, wear, remove, sequence, clarify |
| `chat` | remember, correct, forget, recall, photo |
| `human` | photo, call, cancel, quiet, remember, correct, forget, recall |
| `help` | settings, manual, movement, provider |
| `editor` | location, route, character, object |

`sequence` (world mode only): when the intent head predicts `sequence` and the
role head marks 1–2 `link` spans (`and` / `then` / `,` / `;`), the engine splits
the line on those links, re-classifies each clause (each ≤ 17 words, `it` may
only refer to an item introduced in the same line), and returns
`{ label: 'sequence', steps: [...], score: min(all clause scores) }`.
Anything malformed degrades to `clarify`. Sequence classification costs roughly
3–6× a single classification (§8).

### 2.4 What it is not

- **Not generative.** No prose, no chat replies, no narration. `labs-core.js`
  `completeText()` throws for runtime `tinybrain3`
  ("intent classifier, not a conversational model").
- **Not state-aware.** The raw `classify(mode, text)` sees only text. It does
  not know locations, inventory, NPCs, clocks or permissions.
- **Not TinyBrain 1 or 2.** Those are different models in the same Labs menu:
  TinyBrain 1 = SmolLM2-135M (generative, `labs-embedded*.js`),
  TinyBrain 2 = Cactus Needle 2 (45M structured router, `labs-needle*.js`).
  TinyBrain 3 shares only the product name and the "local, narrow, validated
  before use" philosophy.

---

## 3. Why it was introduced

### 3.1 Upstream rationale (ddkhan24, `63e557b` / `c9850f3` / `e9cbdb0`, 2026-12-31)

Upstream's stated problem: short, clearly worded World actions ("I take off my
shirt and walk into the Lobby") are routinely misread by the DM model, and the
exact-command parser only covers a small vocabulary. TinyBrain 3 was trained
specifically for *bounded multi-step World actions and ambiguous movement*,
with hard vetoes (questions, conditions, changed minds, competing directions,
paid exits, combat, clock changes, explicit NPC commands, paragraph-length
plans stay with the DM). The design principle in upstream docs: **the model
proposes, the world decides** — action binding re-checks names, directions and
visible exits; scene controls re-check timeline/state version and execute in
one transaction with rollback; a failed step keeps the draft and never silently
retries through the storyteller. Fresh installs default to TinyBrain 3
`assist`, world-only, with observation switches for the other modes.

### 3.2 Local rationale (AP23, 2027-01-01; AP28.1/AP28.2, 2027-01-02)

The local WP03 integration deliberately did **not** port that design, for
reasons recorded in `docs/integration/WP03_AP23_TINYBRAIN3.md`:

- The local turn controller (`worlds/app/turn/controller.js`) is the single
  owner of turn commits; upstream's scene-controls executor mutates state on
  its own path and would create a competing pipeline.
- The model was not distributed locally and no local `LICENSE.txt` was present
  at that time, so redistribution was blocked pending verification.
- Feeding free-text spans directly into `trustedWorldMicroMove` would be unsafe
  without exact-name grounding and route re-validation.

So AP23 extended only the canonical Labs core (`labs-core.js` runtime enum,
`propose()` gate, `requestStructured()` dispatch, `completeText()` rejection,
`micro` tier), added an adapter (`infrastructure/labs/tinybrain3.js`) and a
disabled-by-default Labs UI entry. AP28.1 documented the architecture from
measured header data; AP28.2 added the local-only runtime: a Web Worker
(`tinybrain3-worker.js`) that fetches engine + model through env-gated bridge
routes, verifies the pinned SHA-256 before creating the engine, and a
main-thread provider (`tinybrain3-provider.js`) that exposes
`window.HordeTinyBrain3Provider.classify(mode, text)` and a `verify()` smoke
test. The model/engine stay in ignored `scratch/`; the upstream engine is not
copied into the product tree.

**License discrepancy found by this audit (no legal assessment made):**
the cached upstream tag *does* contain
`infrastructure/labs/tinybrain/LICENSE.txt` (11,358 B, Apache License text).
The local product tree contains no such file, and no distribution decision has
been made in this checkout. The AP23/AP28 wording "no local `LICENSE.txt` was
present" is accurate for the local tree at the time; it is superseded as a
statement about upstream, but it does not by itself clear redistribution
(attribution, base-model terms, training-data provenance are separate). Per the
task constraints, this audit does not perform a license review.

---

## 4. Inputs and outputs

### 4.1 Raw engine

- **Input:** `classify(mode: string, text: string)` — one line, ≤ 512 chars,
  ≤ 48 tokens, English only (see §2.2). No context, no history, no IDs.
- **Output:** `{ label, score, spans }`, or `{ label: 'sequence', spans: {}, steps, score }`,
  or `{ label: 'none'|'clarify', score, spans, reason? }`.
  `reason` values observed: `uncertain` (below cutoff), `unsupported`
  (tokenizer/mode/length gate). Spans are lower-cased word chunks as written
  in the input.

### 4.2 Local adapter (`infrastructure/labs/tinybrain3.js`)

The adapter is the only local consumer of the engine. Its contract:

- **Entry:** `classifyWorld(envelope, signal)` where `envelope` is built by
  `buildWorldMicroFrameEnvelope()` (`worlds/app/turn/intent-direct.js:465`):
  `text` (≤ 1,400 chars), `currentLocationId`, `currentOutfit`, up to **16**
  locations (current, exits, named mentions, containment parent/children),
  actors (player + up to 10 present NPCs + up to 6 referenced NPCs), and the
  allowed-ID lists. **The provider receives only `text`** — locations are used
  afterwards, locally, for grounding.
- **Pre-gates (before the model is consulted):** empty, > 512 chars, or any
  non-ASCII *letter* → `{ abstained: true, reason: 'unsupported-language' }`
  (`needsAbstention`). No provider installed → `abstained: 'model-not-installed'`.
  ASCII German passes this gate but the engine itself returns `none` (§8).
- **Cutoff:** `CUTOFF = 0.88` in `mapWorldResult`; `none`, `clarify`,
  non-finite or below-cutoff scores → abstain.
- **Mapping** (label → `world_micro_frame` candidate shape; `actorId` always
  `'player'`, `phase` `'intended'`, `durationMinutes` 0):

  | Engine label | Candidate |
  | --- | --- |
  | `travel` | `intent: 'move'`, `phase: 'completed'`, `destinationId` **only** if the first `place` span exactly matches an authored location name (case/diacritic-insensitive); otherwise a safe no-op candidate (`intent: 'other'`, `confidence: 0`) |
  | `look`, `inspect`, `wait` | same-named intent |
  | `wear` | `intent: 'outfit'`, `outfitText` = item span if present in the text |
  | `ask`, `invite`, `offer` | `intent: 'speak'` |
  | `take`, `place`, `open`, `close`, `lock`, `unlock`, `remove` | `intent: 'interact'` |
  | `sequence`, `recall`, anything else | **abstain** (deliberately: multi-step stays with the resolved-intent/scene-controls path; `recall` has no safe local mapping) |

  `evidence` is the first of place/item/person/surface spans that occurs in the
  original text, else the first 220 chars of the text.
- **Validation:** the candidate still passes `labs-tasks.js`
  `world_micro_frame.validate()` — actor/destination/target allowlists and
  evidence-in-text are re-checked there, and `intent: 'other'` with
  `confidence: 0` is explicitly accepted as a *safe no-op* that leaves
  deterministic parsing in control (`labs-tasks.js:308-311`).

### 4.3 What the worker/provider add

- `tinybrain3-worker.js`: fetches `../../labs/tinybrain3/engine.js` then
  `model.bin` from the bridge, `eval`s the engine (UMD → `TinyBrainEngine`),
  SHA-256-checks the **model only** (constant from `EXPECTED_SHA256`, passed
  per message), then `create(buffer)` and serves `{ id, mode, text }` messages.
  Hash mismatch or fetch failure rejects before any classification.
- `tinybrain3-provider.js`: lazy worker creation, 15 s per-call timeout,
  `verify()` = classify `"I go to the market"` and require `travel` ≥ 0.88,
  `dispose()` terminates the worker. `install()` only sets the global; it does
  not enable Labs.
- `horde_mcp_bridge.py:4666`: `/labs/tinybrain3/{engine.js,model.bin}` serves
  only those two fixed filenames from `scratch/wp03-tinybrain/` and only when
  `HORDE_TINYBRAIN3_LOCAL=1`; otherwise 404.

---

## 5. Actual call paths (local)

### 5.1 The one production path

```
World turn (worlds/app/turn/controller.js:1923, 1963)
  └─ requestWorldMicroFrame(world, sess, userInput)        intent-direct.js:511
       ├─ policyFor('worlds') === 'off'  → return null (deterministic only)
       ├─ shadow → fire-and-forget propose, record, return null
       └─ assist/audit → await propose('world_micro_frame', envelope, { mode:'worlds' })
            └─ HordeLabs.propose()                          labs-core.js:387
                 gates, in order: task exists · enabled · policy ≠ off ·
                 runtime tinybrain3 ⇒ task.id === 'world_micro_frame' ·
                 HordeLabsTinyBrain3.classifyWorld exists · tier (micro) ·
                 budget (calls/hour) · cache
                 └─ requestStructured()                     labs-core.js:255
                      └─ HordeLabsTinyBrain3.classifyWorld(envelope, signal)
                           ├─ needsAbstention / no provider → abstain (throw → { ok:false })
                           └─ HordeTinyBrain3Provider.classify('world', text)
                                └─ tinybrain3-worker.js → SHA-256(model) → engine.classify('world', text)
                 └─ task.validate(candidate, envelope)      labs-tasks.js:291
       └─ accepted ? result : null
  └─ controller consumes labsWorldFrame?.candidate:
       ├─ applyUserDirectedMovement(..., candidate)         intent-direct.js:550
       │    └─ trustedWorldMicroMove()                      intent-direct.js:529
       │         requires actorId player, intent move, phase completed,
       │         confidence ≥ 0.72, real findWorldTravelPath route,
       │         evidence re-resolution; negation veto.
       │         Only then overrides deterministic target, and the existing
       │         movePlayerAlongWorldPath() commits. (§6.1)
       ├─ outfit fallback (controller.js:1961, 1998): intent 'outfit',
       │    phase completed, confidence ≥ 0.72 → applyPlayerOutfitIntent(sess, evidence)
       └─ prompt hint (controller.js:2480): accepted candidate with
            confidence ≥ 0.55 → "[PRIVATE MICRO WORLD SENSOR — … NOT CANON]"
            JSON block prepended to the DM system prompt. (§6.3)
```

Reachable only when **all** of these hold: Labs enabled in saved config ·
`runtime === 'tinybrain3'` · `worlds` policy is `shadow`/`assist`/`audit` ·
the session has verified the model this browser session (see §5.2) · budget
not exhausted · input passes the adapter's language/length gates · the model
scores ≥ 0.88 and the span grounds exactly. Default configuration
(`labs-core.js:14-30`): `enabled: false`, `runtime: 'needle'`, all policies
`off` — so by default nothing runs.

### 5.2 Activation path (Labs UI)

`index.html:5565, 5605-5612` + `infrastructure/labs/labs-ui.js`:

1. Select radio `tinybrain3` (not checked by default; `connected` is).
2. Click **"Verify local model (this device)"** → `install()` + `verify()`:
   worker fetches engine/model via the bridge (requires
   `HORDE_TINYBRAIN3_LOCAL=1` and intact `scratch/wp03-tinybrain/`), checks
   the pinned hash, smoke-classifies `"I go to the market"`. Success sets the
   in-memory flag `tinybrain3Verified = true` for **this session only**.
3. Save is blocked while `enabled && runtime === 'tinybrain3' && !tinybrain3Verified`
   (`labs-ui.js:793`). Switching to another runtime disposes the provider and
   clears the flag.

Consequence: the saved config can persist `enabled: true, runtime: 'tinybrain3'`
across reloads, but after a reload the provider is not installed until the
user verifies again; every proposal then abstains as `model-not-installed`
(the adapter is loaded, so `propose()` passes its existence gate and only
fails in `classifyWorld`). This is safe but silent — no UI re-prompts.

### 5.3 Paths that do not exist locally

Verified by searching the whole `app/` tree for `HordeTinyBrain3`,
`HordeLabsTinyBrain3`, `classifyWorld`, `world_micro_frame` and
`HordeLabs.propose` / `labsProposal`:

| Surface | TinyBrain 3 involvement locally |
| --- | --- |
| Chat Library (`chat/application/runtime.js`, `chat/presentation/hud.js`) | **None.** Uses Labs tasks `social_signal`, `status_update` via the configured runtime; `propose()` skips them for `tinybrain3`. |
| Virtual Humans 2 (`virtual_humans/engine/*`, `companion-*`) | **None.** Uses `social_signal`, `memory_relevance`, `human_social_gate`, `life_beat`, `human_contact_gate`, `memory_gate` — all skipped for `tinybrain3`. No `observe()` equivalent exists. |
| Pip / help (`infrastructure/pip/pip-assistant.js`, `labs-ui.js` `pip_route`) | **None.** `completeText()` rejects `tinybrain3`; `pip_route` is skipped by `propose()`. |
| World Editor / AI builder | **None.** No caller. |
| NPC decisions, Personality, Needs, Goals, Beliefs | **None.** `worlds/npc-goal-actions.js`, `npc-needs.js`, `npc-personality.js`, `npc-beliefs.js` contain no Labs/TinyBrain reference; goal selection is deterministic (`selectNpcGoal`, `decideNpcGoalStep`). |
| Multiplayer | **None for TB3.** `infrastructure/multiplayer/multiplayer.js` uses *TinyBrain 2* (`HordeLabsNeedle.completeStructured`) for party review — a different model. |
| Continuity / event lens | **None.** `controller.js:6880` `continuity_sentinel` is `minimumTier: 'small'`; TinyBrain 3 is `micro` and skipped by `propose()` anyway. |

In other words: **outside the Labs surface, TinyBrain 3 is used in exactly one
place** — the world-turn `world_micro_frame` proposal above. The Labs UI
itself is only a configuration surface; it never classifies player text.

---

## 6. Effects when activated

### 6.1 Movement (the only state-changing effect, indirect)

`applyUserDirectedMovement` first runs deterministic parsing
(`extractUserMovementTarget` → `resolveWorldMovementTarget`). The micro
candidate is consulted only afterwards, and overrides the deterministic target
only if there is no deterministic target, or the deterministic target was not
an exact name match and differs from the micro target
(`intent-direct.js:563-568`). `trustedWorldMicroMove` then independently
requires: `actorId === 'player'`, `intent === 'move'`, `phase === 'completed'`,
`confidence ≥ 0.72` (adapter cutoff 0.88 is stricter, so this gate is normally
already passed), a real `findWorldTravelPath` route, and evidence that
re-resolves to the same destination (or the destination name appears in the
evidence). A negation veto (`"I do not … go"`, …) blocks the move when the
deterministic extractor found no affirmative target. Only then does the
pre-existing `movePlayerAlongWorldPath()` commit — travel time, doors,
companions, scene population — exactly as for a deterministic move. The
classifier never writes state itself.

### 6.2 Outfit (indirect, evidence-only)

If the deterministic `applyPlayerOutfitIntent(sess, userInput)` returns null
and the accepted candidate is `intent: 'outfit'`, `phase: 'completed'`,
`confidence ≥ 0.72`, the controller retries with
`applyPlayerOutfitIntent(sess, candidate.evidence)` — i.e. the model only
selects *which short evidence span* to feed the existing deterministic outfit
parser. No outfit field is written by the classifier.

### 6.3 Prompt hint (the only effect for other intents)

For `look` / `inspect` / `wait` / `speak` / `interact` candidates, nothing
pre-commits. The only effect is the JSON hint in the DM system prompt
(`controller.js:2480`), explicitly marked non-canonical, telling the DM to
ignore it on conflict with the player's words or canonical frame. Whether the
DM acts on it is the DM model's decision, as with any hint. In `shadow`
policy even this does not happen: `requestWorldMicroFrame` returns `null`
before the controller, and the proposal is only recorded via
`recordWorldLabsResult` (`worlds/app/turn/model-transport.js:279`).

### 6.4 What activation does not change

- No NPC, clock, quest, inventory, relationship, persistence or save effect
  beyond §6.1–6.2.
- The main narration LLM call still happens for every normal turn; the
  classifier is an additional foreground cost (see §8), not a replacement.
- No `sequence` handling: multi-step lines abstain in the adapter and go
  through the resolved-intent / local `worlds/scene-controls.js` binder and
  the normal turn pipeline, as before.
- The classifier is stateless between calls; no learning, no memory, no
  diagnostics store beyond the generic Labs diagnostics (which record
  task/policy/latency/confidence, no prompt text by default).

---

## 7. Differences vs upstream

| Aspect | Upstream `v20.0.2` | Local (this checkout) |
| --- | --- | --- |
| Shipped files | `infrastructure/labs/tinybrain/{engine.js, model.bin, service.js, worker.js, LICENSE.txt}` (23 MB model in the package) | Model/engine only in ignored `scratch/wp03-tinybrain/`; own adapter + provider + worker in `infrastructure/labs/`; no LICENSE in product tree |
| Default | `enabled: true`, `runtime: 'tinybrain3'`, `tinyBrain3.policy: 'assist'`, `world: true` for **new** configs (`labs-core.js` upstream) | `enabled: false`, `runtime: 'needle'`, all policies `off` |
| Configuration model | Dedicated `tinyBrain3: { policy: shadow\|review\|assist, world, chat, human, help, editor }` | Generic Labs policies only (`chat/worlds/humans: off\|shadow\|assist\|audit`); `configFromForm()` and `normalizeConfig()` drop any `tinyBrain3` sub-object |
| Service | `HordeTinyBrain3` service: `configure/read/observe/enabled/current/snapshot`, generation guard, 6-job cap, 3.2 s ready / 6 s startup timeouts, 10 s retry, last-20 diagnostics | No service. `HordeTinyBrain3Provider.classify` + `verify/dispose`; 15 s timeout; no generation/staleness guard (turn controller's existing flow is used instead) |
| Worker | `importScripts('engine.js')`, fetch `model.bin`, model-hash check; clears `spans` for non-world modes | Fetch engine (no hash check) then model, SHA-256 model check, `eval` engine; returns full result for any mode |
| World execution | `worlds/app/scene-controls.js` + `worlds/action-binding.js`: binding against live exits/items/clothing, 1–3 steps in one transaction with rollback, `Review` mode, automatic only at **≥ 0.99** + first-person + short single clauses, optional one narration request for the saved result | No binding/executor. Adapter → `world_micro_frame` → validator → existing deterministic movement/outfit helpers + prompt hint. Automatic (pre-commit) only via `trustedWorldMicroMove` gates (≥ 0.72, real route, evidence re-resolution); single actions only |
| Non-world modes | `observe('chat'/'human'/'help'/'editor')` fire-and-forget from chat runtime, VH2 conversation, Pip, AI builders — diagnostics only, never effect | Not wired at all |
| Sequences | First-class: engine splitting + binding `plan()` + multi-step execution | Engine splitting exists in the artifact but the adapter **discards** `sequence` |
| Cutoff | Engine 0.88 for review/observation; 0.99 for automatic execution | Adapter 0.88; downstream trusted-move/outfit gates 0.72 (so 0.88 dominates) |
| Tests | `scratch/tinybrain_{audit,browser,sequence}_audit.js`, `scripts/tinybrain/evaluate*.cjs`, gameplay JSON fixtures, live OpenRouter fixtures | `scratch/tinybrain3_audit.js`, `tinybrain3_measurements.js`, `ap23_labs_browser_smoke.js`; no gameplay evaluator, no training/eval scripts |
| Claims | Upstream docs report, e.g., 26/26 singles + 30/30 linked + 38/38 ambiguous on a 140-line regression set, median 247 ms / p95 476 ms live on M5 Pro | No equivalent local claim verified; this audit re-tested a representative subset (§8) |

The local integration is therefore best described as **"upstream's classifier,
our existing micro-frame, none of upstream's execution layer"** — a safety-first
reduction, not a port.

---

## 8. Local inference tests (this audit)

Environment: Node `v24.11.1`, this machine, `scratch/wp03-tinybrain/` as
shipped by upstream. Existing scripts re-run unchanged:

```
node scratch/tinybrain3_measurements.js   → header/config + 17 cases, PASS
node scratch/tinybrain3_audit.js          → PASS (incl. real scratch engine:
                                             pinned hash, English travel, 4× German none)
node --check infrastructure/labs/tinybrain3.js tinybrain3-provider.js
          tinybrain3-worker.js labs-core.js → all parse
```

Plus a throwaway harness (Temp, not in repo) running 43 cases, median of 3
warm runs each, and the adapter + `propose()` chain against the real engine.
Selected results (median ms; score as printed):

### 8.1 World single actions — mostly strong, not uniformly

| Input | Label | Score | Median ms |
| --- | --- | ---: | ---: |
| `I go to the market` | travel, place: market | 0.989 | 180 |
| `I walk into the Lobby` | travel, place: lobby | 1.000 | 167 |
| `I head to the market` | travel, place: market | 0.9999 | 165 |
| `I look around` | look | 0.9999 | 131 |
| `I inspect the painting` | inspect, item: painting | 1.000 | 147 |
| `I take the cup` / `I pick up the blue mug` | take, item: … | 1.000 | 145 / 189 |
| `I put the cup on the table` | place, item+surface | 1.000 | 203 |
| `I wait here` / `I wait 10 minutes` | wait (+ time span) | 0.9999 / 1.000 | 130 / 157 |
| `I open / close / lock / unlock the door` | open/close/lock/unlock, item: door | 0.9997–1.000 | 144–149 |
| `I ask Mara about the keys` | ask, person+item | 0.9998 | 181 |
| `I offer Mara the cup` | offer, person+item | 0.9998 | 163 |
| `I wear the coat` / `I take off my shirt` / `I remove my hat` | wear/remove, item | 0.9999–1.000 | 148–172 |
| `I invite Mara` | **none** (`uncertain`) | 0 | 125 |
| `I recall what happened` | **none** (`uncertain`) | 0 | 151 |

`invite` and `recall` — both in the `world` label list and in
`WORLD_LABELS` — abstain on these natural phrasings. Label coverage in the
header is not evidence of reliable coverage per label.

### 8.2 Negation, prose, ambiguity — correctly held

| Input | Result |
| --- | --- |
| `I do not go to the market` | `none`, 1.000 |
| `I will go to the market later` | `none`, 1.000 |
| `Tell me a story about the market` | `none` (`uncertain`) |
| `I brush the dust off my shirt` | `none`, 0.9994 (no false `remove`) |
| `"I go to the market" she said` | `none`, 1.000 |
| `I go to the market or the station` | `clarify`, 1.000 |

This matches the upstream design goal (vetoes for negation / future /
quotation / alternatives). Note the adapter would abstain on `clarify`
anyway; the upstream binding layer additionally distinguishes direction
conflicts the classifier misses, e.g. `I go east to the Lobby` returns
`travel` 1.000 with place spans `["east", "lobby"]` — the local adapter
takes the *first* span (`east`), fails exact grounding, and emits the
confidence-0 no-op candidate, so no move is proposed. Safe, but the
direction information is lost locally (upstream `action-binding` would
detect the east≠Lobby conflict and ask).

### 8.3 Sequences — engine works, local adapter discards

| Input | Raw engine | Local adapter |
| --- | --- | --- |
| `I go to the market and take the cup` | `sequence` 0.989, 2 steps (553 ms) | abstained |
| `I take off my shirt and walk into the Lobby` | `sequence` 1.000, 2 steps (587 ms) | abstained |
| `I go downstairs, then pick up the blue mug and inspect it` | `sequence` 0.9999, 3 steps incl. pronoun resolution (819 ms) | abstained |

The raw engine's sequence handling (including `it` → `blue mug`) is
genuinely capable on these upstream-style examples. Locally it is
intentionally unusable: `mapWorldResult` returns `null` for `sequence`.

### 8.4 German and other modes — abstention as designed, with weak spots

| Input (mode) | Result |
| --- | --- |
| `Ich gehe zum Bahnhof` (world) | `none` (`uncertain`) |
| `Ich nehme den Becher` (world) | `none`, 0.990 (ASCII — passes adapter pre-gate, engine abstains) |
| `Ich öffne die Tür` (world) | `none` (`uncertain`); adapter abstains *before* the model (non-ASCII) |
| `Ich gehe nach oben und nehme die Tasse` (world) | `none` (`uncertain`) |
| `Forget that last thing` (chat) | `forget`, 0.9826 |
| `Take a photo of me` (chat / human) | `photo`, ~0.999 |
| `Call me` / `Cancel` (human) | `call` / `cancel`, ~0.998 |
| `I remember my birthday is soon` (chat) | `none`, 1.000 — missed |
| `I feel happy today` (chat / human) | `none`, 1.000 |
| `How do I save?` / `Where is the settings page?` (help) | `none`, 0.9228 / 0.9956 — missed |
| `Create a new location called Market` (editor) | `location`, place: market, 0.9999 |
| `Add a character named Mara` (editor) | `character`, person: mara, 0.9998 |
| `I go to the market` (mode `bogus`) | `none` (`unsupported`), 0 ms |

Non-world modes work only on phrasings close to the training templates;
ordinary English (`I remember…`, `How do I save?`) is missed even at high
`none` confidence. This supports the local decision not to wire them.

### 8.5 Adapter + `propose()` chain against the real engine

With `HordeTinyBrain3Provider.classify` stubbed to the real engine:

- `I go to the Market` (envelope with `Market` → id `market`) →
  candidate `{ intent: 'move', destinationId: 'market', phase: 'completed', confidence: 0.989 }`,
  `propose('world_micro_frame')` → `{ ok: true, accepted: true }`
  ("Micro World frame is allowlisted and evidence-grounded.", latency 168 ms).
- `I go to the Nowhere` → raw `none` (`uncertain`) → adapter abstained.
- `I take the cup` → candidate `{ intent: 'interact', confidence: 1.000 }`
  (accepted by the validator, but the controller only pre-commits `move`
  and `outfit` — this one only reaches the prompt hint).
- `I wear the coat` → `{ intent: 'outfit', outfitText: 'coat', phase: 'intended' }`
  — note `phase` is `intended`, so the controller's outfit fallback
  (`phase === 'completed'` required) would **not** fire on this phrasing;
  only the prompt hint would apply. The adapter never produces
  `completed` except for grounded `travel`.
- `I do not go to the market` → abstained. `I go to the market and take the cup` → abstained (sequence).

### 8.6 Performance

| Measurement | This audit (Node 24) | Previous local (AP28.1) | Upstream live (M5 Pro) |
| --- | --- | --- | --- |
| Init (load 23 MB + dequantize) | 84–90 ms, RSS 90 → 137 MB | 78 ms, RSS 79 → 130 MB | not measured separately |
| Single `world` classify (warm, median) | **125–203 ms** (most 130–190) | 127–191 ms | median 247 ms incl. worker startup |
| Sequence (2 clauses) | 553–587 ms | 568 ms | — |
| Sequence (3 clauses) | 819 ms | — | — |
| RSS after load / end of run | 137–141 MB | ~130 MB | ~101 MB additional (test run) |

The worker moves this cost off the main thread, but the foreground
deadline in `labs-core.js` for `tinybrain3` is `max(900 ms, 8 s)` and the
provider timeout is 15 s, so a slow device still blocks the turn for up to
8 s (normally ~0.2 s). Each proposal also counts against the Labs
calls-per-hour budget (`labs-core.js:348`).

---

## 9. Does it help? LLM savings and simulation speed

- **LLM calls / tokens:** No local saving was measured, and the architecture
  makes one unlikely. The classifier runs *before* the DM, and the DM still
  narrates every normal turn; the only possible saving is that a pre-committed
  move/outfit removes one ambiguity from the DM's task, which deterministic
  parsing already does for most phrasings. Upstream's saving claim (held plans
  make no provider call; saved actions narrate once) depends on its
  scene-controls executor, which does not exist locally. `shadow` policy
  spends CPU and budget for diagnostics only.
- **Simulation speed:** TinyBrain 3 *adds* 130–200 ms per world turn when
  enabled (plus first-use worker load of a 23 MB file). It does not speed up
  NPC ticks, needs, goals or the world clock — it never sees them. The only
  plausible speed benefit is a marginal reduction in DM repair/redo turns
  when a move is pre-committed correctly, which has not been measured.
- **Correctness:** On the tested single-action English set it is a strong
  *second opinion*: high scores on canonical phrasings, good vetoes for
  negation/prose/quotation. Its weaknesses (missed `invite`/`recall`,
  direction spans, ASCII German with score 0.99 on `none`, non-world modes)
  are exactly why the adapter's grounding + abstention gates matter. It
  supports the existing deterministic pipeline; it does not replace it.

---

## 10. Findings

1. **Only one real gameplay effect, and it is indirect.** Movement fallback
   (§6.1) and outfit evidence fallback (§6.2), both through pre-existing
   deterministic helpers, plus a prompt hint (§6.3). Everything else is
   observation. This is by design (AP23), but it should be stated plainly:
   locally, TinyBrain 3 is a *tie-breaker for missed movement commands*,
   not a World-action interpreter.
2. **Capability UI overstates availability.** `taskCapabilities()`
   (`labs-core.js:543-554`) marks every `micro` task `available: true` for
   `tinybrain3` (verified by this audit: 8 of 11 tasks), while `propose()`
   serves only `world_micro_frame`. The Labs capability summary therefore
   promises duties the runtime will skip. Fix in a follow-up: make
   `taskCapabilities()` respect the same runtime gate as `propose()`.
3. **No staleness guard locally.** Upstream's service generation/epoch
   checks discard predictions computed against a previous session/state.
   Locally, `requestWorldMicroFrame` is awaited inline in the turn, so this
   is mostly mitigated, but the `shadow` fire-and-forget path and the
   8 s foreground deadline leave a window the upstream design explicitly
   closes. Worth a check before any widening.
4. **Engine integrity relies on the bridge.** The worker hash-checks the
   model but not the engine, which it `eval`s first. Upstream has the same
   property (its `importScripts`). Acceptable for a local-only, env-gated
   file, but it should be recorded: "hash-verified" in the UI means the
   *model*, not the code.
5. **Verification is session-only and silent after reload** (§5.2).
   Users can save `enabled: true` and then get a permanently abstaining
   runtime with no re-prompt. A small status hint would fix the UX.
6. **Weak label coverage is invisible.** `WORLD_LABELS` includes labels the
   model often abstains on (`invite`, `recall` in this audit). The adapter
   correctly abstains, but no diagnostic distinguishes "model missed a
   plausible label" from "input was prose".
7. **Upstream strengths are not reachable locally:** sequences (engine
   works, adapter discards), `Review` mode, binding against live exits/
   items/clothing, single-transaction rollback. Porting any of these is a
   turn-controller design task, not a Labs tweak.

---

## 11. Recommendation

**Keep TinyBrain 3, keep it narrow, and do not widen it in this phase.**

- **Where:** only `world_micro_frame`, only via the existing Labs
  `world_micro_frame` task and the local turn controller's deterministic
  movement/outfit gates. No `chat`/`human`/`help`/`editor` modes, no NPC /
  Personality / Needs / Goals integration, no sequences, no direct state
  writes, no `completeText` use.
- **How:** disabled by default; English only; start in `shadow`, move to
  `assist` only after local verification; keep the pinned SHA-256 model
  check, the 0.88 adapter cutoff, exact-name grounding and the
  `trustedWorldMicroMove` re-validation. Keep the model out of portable
  packages until a distribution decision (including license/attribution
  verification — separate from this audit) is made.
- **Fix first (small, in the next Labs pass):** the `taskCapabilities()`
  overstatement (§10.2) and the post-reload re-verification hint (§10.5).
- **Revisit only with a design:** if upstream-style value (sequences,
  review, fewer DM calls for clear actions) is wanted, first port
  *binding + single-transaction execution* into the local turn controller
  and prove it with gameplay fixtures equivalent to upstream's
  `evaluate-gameplay.cjs` — do not just ship the 23 MB model. The model
  alone, without that layer, adds ~150 ms per turn and changes almost
  nothing.
- **Do not** use TinyBrain 3 to justify touching NPC decision logic,
  Living-World simulation, VH2 life state or Chat memory. Those systems
  have their own deterministic owners and, upstream, TinyBrain 3 was never
  more than an observer there either.

---

## 12. Sources

Local (all paths relative to `app/`):

- `infrastructure/labs/tinybrain3.js` — adapter (cutoff, mapping, abstention)
- `infrastructure/labs/tinybrain3-provider.js`, `tinybrain3-worker.js` — local runtime (AP28.2)
- `infrastructure/labs/labs-core.js:14-30, 228-263, 387-431, 476-480, 533-554` — dispatch/gates
- `infrastructure/labs/labs-tasks.js:247-320` — `world_micro_frame` definition + validator
- `worlds/app/turn/intent-direct.js:465-656` — envelope, request, trusted move, movement
- `worlds/app/turn/controller.js:1923-1963, 2050, 2480-2484` — consumption (move/outfit/hint)
- `infrastructure/labs/labs-ui.js:89-109, 756-793` — activation/verify gate
- `horde_mcp_bridge.py:4666-4673` — env-gated model/engine routes
- `index.html:5565, 5605-5612, 5641-5642` — UI + script order
- `docs/development/TINYBRAIN3_ARCHITECTURE.md` (AP28.1/28.2), `docs/integration/WP03_AP23_TINYBRAIN3.md`
- `scratch/tinybrain3_measurements.js`, `scratch/tinybrain3_audit.js`, `scratch/ap23_labs_browser_smoke.js`

Upstream (`v20.0.2`, via local git objects — no fetch):

- `infrastructure/labs/tinybrain/{engine.js, worker.js, service.js, LICENSE.txt}`
- `worlds/action-binding.js`, `worlds/app/scene-controls.js` (executor)
- `docs/development/TINYBRAIN_3.md`, `docs/user/tinybrain-3.md`
- `scripts/tinybrain/{checkpoints.json, benchmark.json, train.py, export.py}`
- Callers: `chat/application/runtime.js`, `virtual_humans/engine/companion-conversation.js`,
  `virtual_humans/frontend/vh2-horde-integration.js`, `pip-assistant.js`,
  `chat/builder/ai-builder.js`, `worlds/app/editor/builder-ui.js` (`observe()` only)

Test evidence for §8: re-runs of `tinybrain3_measurements.js` and
`tinybrain3_audit.js` on 2027-01-02 (outputs quoted), plus the throwaway
Temp harness (43 cases, median of 3, adapter/propose chain against the real
engine; outputs quoted in §8.1–8.5). No browser run was performed in this
audit; the browser smoke test is the existing
`scratch/ap23_labs_browser_smoke.js` (AP28.2, recorded PASS in
`docs/integration/WP03_OPENCODE_PROGRESS.md`).
