# TinyBrain 3 — Architecture, Use and Local Activation (AP28.1 / AP28.2)

> Historical AP28.1/AP28.2 snapshot. The current opt-in linked World action
> path, review mode, engine-code hash check, and gameplay boundaries are
> documented in [TINYBRAIN3_ACTION_INTEGRATION.md](TINYBRAIN3_ACTION_INTEGRATION.md).

Branch: `integration/upstream-20.0.2-wp03`. App version `18.3.6`. Status after
AP28.2: **disabled by default; locally activatable only after an explicit,
hash-verified opt-in against local-only files. Not distributed, not in any
portable package, license unverified.**

## 1. What the model is (measured, not assumed)

Only two upstream artifacts exist locally, both ignored test material
(`.gitignore` ignores `/scratch/`):

| File | Size | SHA-256 (verified 2027-01-02) |
| --- | --- | --- |
| `scratch/wp03-tinybrain/engine.js` | 9,751 B | `6b3c0fd3b7e0555b682ef08c7a6c1dfb57bc1d5ba08a5b96d54caa2ccdb706eb` |
| `scratch/wp03-tinybrain/model.bin` | 23,000,380 B | `d9141e4289083aed5bb58cb1bde3d4cbe21430f1fdd24520700c8fb99aaa1d10` |

`engine.js` is a pure-JS, CPU-only two-head BERT classifier
(`create(buffer)` → `{ classify(mode, text) }`, UMD, no worker/service of its
own). The checkpoint header inside `model.bin` (parsed by
`scratch/tinybrain3_measurements.js`) states: version 1, token limit 48,
width 384, 6 encoder layers, 12 heads, vocab 30,522, 105 tensors, INT8
weights with FP32 scales. Parameter count is **not stated in the header and
was not derived** — treat it as unknown (the file is 23 MB; the upstream
"23 MB" figure in `docs/integration/UPSTREAM_20_0_2_WP01_WP02.md` matches the
file size, nothing more).

Two heads: (1) intent label, cutoff 0.88 (`engine.js:4`);
(2) token-role spans `outside|place|item|person|surface|time|link`.
34 labels total. Modes and their allowed labels (from the header):

| Mode | Allowed labels |
| --- | --- |
| `world` | travel, look, inspect, wait, take, place, open, close, lock, unlock, ask, invite, offer, recall, wear, remove, sequence, clarify |
| `chat` | remember, correct, forget, recall, photo |
| `human` | photo, call, cancel, quiet, remember, correct, forget, recall |
| `help` | settings, manual, movement, provider |
| `editor` | location, route, character, object |

Inputs: ≤ 512 chars, ≤ 48 tokens; tokenizer strips diacritics (NFD) and
rejects tokens with non-`a-z` letters, so it is effectively English-only.
Output spans are free text, **not** canonical IDs. `sequence` output is split
only on `link` spans (`and`/`then`/`,`/`;`) and re-classified per clause.

**Unknown / not evidenced locally:** origin/training data, license (no
`LICENSE.txt` exists anywhere in the checkout), parameter count, supported
languages beyond English, GPU support (none in code — pure JS CPU loops).

## 2. Where it is wired (actual load / call path)

```mermaid
flowchart TD
    Player["Player text (worlds/app/turn/intent-direct.js)"] --> Env["buildWorldMicroFrameEnvelope()<br/>allowlist: actors / locations / targets"]
    Env --> Req["requestWorldMicroFrame()"]
    Req -->|policy off| Det["Deterministic pipeline only"]
    Req -->|shadow| Prop["HordeLabs.propose('world_micro_frame')<br/>recorded only, returns null"]
    Req -->|assist| Prop
    Prop --> Core["infrastructure/labs/labs-core.js<br/>requestStructured(): runtime tinybrain3<br/>only world_micro_frame; others skipped"]
    Core --> Adapter["infrastructure/labs/tinybrain3.js<br/>classifyWorld()"]
    Adapter -->|non-ASCII / >512 / empty| Abstain1["abstain: unsupported-language"]
    Adapter -->|no verified provider| Abstain2["abstain: model-not-installed"]
    Adapter --> Provider["window.HordeTinyBrain3Provider.classify('world', text)<br/>(AP28.2 local worker provider)"]
    Provider --> Worker["infrastructure/labs/tinybrain3-worker.js<br/>SHA-256 check, then engine.classify"]
    Worker --> Map["mapWorldResult(): 0.88 cutoff, exact<br/>authored-name grounding, sequence/recall abstain"]
    Map -->|candidate| Validate["labs-tasks.js world_micro_frame.validate()<br/>allowlist + evidence-in-text"]
    Validate -->|accepted| Trusted["trustedWorldMicroMove(): route + evidence<br/>re-resolution, then movePlayerAlongWorldPath"]
    Validate -->|rejected| Det
    Abstain1 & Abstain2 & Det --> Fallback["Deterministic parsing / model turn"]
```

Key facts: the classifier never commits state. `labs-core.propose()` gates
TinyBrain 3 to `world_micro_frame` only (`labs-core.js:397`), `completeText()`
rejects it (classifier, not a generator), and the Labs UI save handler blocks
enabling until the local provider has verified the pinned hash. The local
path is manual and opt-in (see §5); by default `window.HordeTinyBrain3Provider`
is unset and every proposal abstains.

## 3. Influence matrix (actual integration, not model capability)

| Area | Influence | Evidence |
| --- | --- | --- |
| Player actions / command recognition | **Indirect** — candidate for `world_micro_frame` only; deterministic parsing and `trustedWorldMicroMove` remain authoritative | `labs-tasks.js:247`, `intent-direct.js:511-547` |
| NPC decisions, Goals, Activity | **None** | No caller passes NPC text to the adapter |
| Personality, Needs, Health | **None** | No integration |
| Perception, Beliefs | **None** | No integration |
| Relationships / social interaction | **None** | `chat`/`human` modes are not wired to any task |
| Movement, transport, navigation | **Indirect** — only via a grounded `travel` candidate re-validated against the real route | `tinybrain3.js:85-93`, `trustedWorldMicroMove` |
| World clock / simulation | **None** | Classifier is stateless; no clock writes |
| Dialogue / narrative generation | **None** | `completeText()` rejects TinyBrain 3 |
| Virtual Humans 2 / Chat | **None** | `human`/`chat` modes unrouted |
| LLM calls / prompt creation | **Potential saving only in Assist** — one `world_micro_frame` proposal per turn; no measured LLM saving (the main model still narrates) | `requestWorldMicroFrame` |
| Persistence / state changes | **None directly** — any move goes through the existing commit path | `applyUserDirectedMovement` |

Model capability vs. integration: `chat`, `human`, `help`, `editor` modes and
`sequence` splitting exist in the engine but are **intended, not integrated**.
Decision authority stays with the deterministic pipeline, the task validator,
and the turn controller.

## 4. Comparison with neighbours

| System | What it does | Relation to TinyBrain 3 |
| --- | --- | --- |
| Deterministic parsing (`intent-direct.js`) | Exact/regex + fuzzy location resolution, always on | Authoritative; TinyBrain 3 is only a proposal source |
| Labs / Needle 2 (`labs-needle*.js`) | 45M structured router for all Labs tasks | Overlaps on `world_micro_frame`; TinyBrain 3 is narrower (world actions only) |
| TinyBrain 1 (SmolLM2-135M) | Generative legacy runtime | Overlap only in purpose; TinyBrain 3 cannot generate text |
| Local Ollama / connected LLM | All Labs tasks, generative | TinyBrain 3 could spare at most one structured proposal per turn; the narrative LLM call is unaffected |
| NPC decision logic (`npc-goal-actions.js`) | Goal selection/execution | No overlap — TinyBrain 3 never sees NPC input |

Conclusion: TinyBrain 3 is a redundant-but-cheaper signal for one intent
class, not a replacement for any owner. Broader integration (chat/human
modes, sequences) is **not** justified by the measurements below.

## 5. AP28.2 local runtime (implemented)

- `infrastructure/labs/tinybrain3-worker.js` — worker: fetches the engine
  and model from bridge routes `/labs/tinybrain3/engine.js` and
  `/labs/tinybrain3/model.bin`, verifies the pinned SHA-256 with
  `crypto.subtle` **before** creating the engine, then serves
  `classify(mode, text)` over messages. Hash mismatch or fetch failure
  rejects the worker; nothing is classified.
- `infrastructure/labs/tinybrain3-provider.js` — main-thread provider:
  lazily creates the worker, exposes `window.HordeTinyBrain3Provider.classify`,
  15 s timeout, `verify()` (hash + smoke classify `I go to the market`),
  `dispose()` on disable/runtime switch. Installing the provider does not
  enable Labs.
- `horde_mcp_bridge.py` — the two `/labs/tinybrain3/*` routes serve only the
  two fixed scratch files and only when `HORDE_TINYBRAIN3_LOCAL=1`; otherwise
  404. No external API, no network. Portable staging never includes
  `scratch/` (`scripts/portable-package.py:17`), and neither the worker nor
  the provider is added to `scripts/build-portable.sh`.
- Labs UI: TinyBrain 3 stays default-off. A "Verify local model (this
  device)" button in the TinyBrain 3 panel runs the provider verification;
  Save with the runtime enabled is blocked until verification succeeds in
  this browser session. Failure shows the reason and leaves Labs off.
- The upstream engine code is **not copied into the product tree**; it stays
  in ignored `scratch/`. Local use and publication rights are separate:
  the model/engine must not be committed to `main` or shipped until a
  license is verified locally.

## 6. Measured behaviour (2027-01-02, Node 24, this machine)

Reproduce: `node scratch/tinybrain3_measurements.js` (scratch artifact only).

- Init (load 23 MB + dequantize): **78 ms**; process RSS 79 MB → 130 MB.
- Single `world` classify: **127–191 ms** (9 cases). `sequence` with two
  clauses: **568 ms** (re-classifies each clause).
- English singles: travel 0.989, look 0.9999, take 1.0, wait 0.9999,
  ask 0.9998, open 1.0, wear 0.9999, inspect 1.0 — all above the 0.88 cutoff.
- German: `Ich öffne die Tür` → `none` (uncertain), `Ich gehe zum Bahnhof` →
  `none` (uncertain), ASCII `Ich nehme den Becher` → `none` score 0.99.
  The adapter abstains on non-ASCII before calling the model; German input
  never reaches the model through the adapter.
- Negation / prose: `I do not go to the market` → `none` 1.0;
  `Tell me a story about the market` → `none` (uncertain).
- Other modes abstain on ordinary input (`chat` "I feel happy today" → `none`;
  `help` "How do I save?" → `none` 0.9228).
- Missing/corrupt model: the worker rejects before classification (unit
  covered by `tinybrain3_audit` stub-provider path and the bridge gate;
  live hash-mismatch path is exercised only by tampering the scratch file).

No LLM-call or token saving was measured — the saving is theoretical and
limited to one structured proposal per world turn in Assist policy.

## 7. Assessment

Concrete value: a fast, offline, English-only first guess for single world
actions, usable only where a grounded route already exists. It does not
improve German handling, multi-step actions, NPC behaviour, dialogue, or
persistence. Risks: ~130–190 ms CPU per classification (a worker avoids UI
jank), false-positive moves if grounding were ever loosened, and an
unverified license. Recommendation: keep it **optional, disabled by default,
world-micro-frame only**. Do not assign it sequence handling, NPC decisions,
chat/human modes, or state writes. Revisit only if a license is verified
and a wider caller set is explicitly designed.
