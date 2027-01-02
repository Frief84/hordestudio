# Horde Studio — Server-Side Simulation Feasibility (Phase 2)

> **Assessment only. No code was moved.** Builds on the Phase-1
> inventory (browser owns almost all simulation; VH2 is the
> exception). Companion: `SHARED_PERSISTENCE_ARCHITECTURE.md`,
> `DATABASE_IMPLEMENTATION_ROADMAP.md` Phase 10.
> Evidence tags: **[Measured]** = Phase-2 execution,
> **[Code finding]** = source read, **[Assumption]** = judgement.

## 1. Current state: who runs what

| Area | Simulation / state mutation | Model calls | Persistence commit | Device independence today |
|---|---|---|---|---|
| Living Worlds (turns, NPCs, society, factions, economy) | **Browser**: `worlds/app/turn/controller.js` (turn pipeline), `worlds/app/npc-simulation.js` (`runLivingWorldTick`), `worlds/app/society.js`, `worlds/app/session-state.js` | Browser → provider directly (`HordeWorldModelClient.json`, `controller.js:247-259`) or `requestHordeCompletion` | Browser → IDB, then bridge mirror (`persistPreparedWorldTurn`, `persistence.js:667-697`) | **No.** State, tick and model calls live in the open tab. Closing the tab stops the world. |
| VH1 companions | **Browser**: `virtual_humans/engine/companion-*.js` (context, conversation, memory, turn), agency ticks in browser | Browser → provider | Browser → IDB (`saveVirtualHumansState`) | **No.** |
| VH2 lives | **Server**: Python `WorldService` (`virtual_humans/backend/vh2_runtime.py`) drives a Node kernel subprocess (`vh2-kernel-worker.js`, `vh2_runtime.py:512-526`); background `tick()` thread every 5 s, dialogue thread every 1 s (`:1522-1538`) | Server-side via dialogue queue / provider store | Server → `vh2-worlds.sqlite` (`commit_event`) | **Yes (loopback or token-gated remote)** — the proven pattern for this whole report. |
| Chat | **Browser**: `chat/application/runtime.js` (9 `saveState()` sites) | Browser → provider | Browser → IDB | **No.** |
| Video worlds | Browser UI; media bytes in `CONFIG_DIR/video-world-media/` | Browser → provider | IDB + bridge media dir | **No.** |
| Multiplayer | **Host browser authoritative**: host model resolves rounds, validates proposals before commit (`infrastructure/multiplayer/application.js:215-237`) | Host browser → provider | Host IDB; relay transports proposals | **Partial.** Non-host clients depend on the host tab; relay (`multiplayer-relay/worker.js`) is transport only. |
| TTS / media rendering | Bridge-local services (Kokoro/Ming, image executors) | Local/remote providers via bridge | Bridge files / VH2 jobs | **Yes** (already server-side). |

## 2. What "device-independent" actually requires

Moving persistence alone does **not** make simulation
device-independent. Three things must move together, or none
of them delivers the goal:

1. **Authoritative state + commit boundary** — the store must
   be the single authority (roadmap Phases 4–9). Today the
   browser *is* the authority for worlds/VH1/chat.
2. **Deterministic tick scheduling** — something must advance
   time when no tab is open (VH2's `jobs` + `tick()` thread,
   `vh2_runtime.py:1139-1167`, is the working example:
   `MAX_BATCH` quanta per pass, per-world backoff on error,
   atomic per-world transactions).
3. **Model-call boundary** — narration/dialogue still need an
   LLM. Who holds the API key decides where the call can run.
   Today keys live in browser `sessionStorage` by default
   (opt-in IDB) — a server-side call needs a secrets vault
   (architecture §6), which is a prerequisite, not a detail.

Rendering, input, local audio playback and provider-*free*
presentation can stay in the browser indefinitely. The
feasibility question is only about 1–3.

## 3. Feasibility per domain

### 3.1 Living Worlds — feasible, medium-high effort

**Favourable evidence:**

- The core simulation modules are DOM-free. [Code finding]
  `worlds/app/npc-simulation.js`: 0 `document`/`window`/
  `localStorage`/`indexedDB`/`fetch` hits; `worlds/app/society.js`:
  0; `worlds/turn-context.js`: 0; `worlds/app/session-state.js`:
  4 (minor). The UI/IO shell is `worlds/app/turn/controller.js`
  (29 hits across the four files, concentrated there).
- Modules are `create(ports)` factories with live-getter
  composition — the same decoupling VH2's kernel uses.
- Tick cost is not the blocker. [Measured] drift + scaffolding:
  47.2 ms at 5,000 NPCs at fixed density, 0.57 ms for 1,000 NPCs
  in one capped room (`js_phase2.json`). Full-tick cost (goals,
  society, knowledge) is unmeasured (§6 of validation) but
  [Assumption] model latency dominates a turn regardless.
- Context assembly is pure: `turn-context.js` header states
  "Pure context selection. No providers, persistence, or state
  mutation." It can run anywhere.
- The commit boundary already exists in extractable form:
  `persistPreparedWorldTurn` (clone → revision-checked write →
  bridge mirror) and the `worldTurnPersistenceFence`.

**Blockers / work:**

- **Classic-script loading.** Worlds modules are IIFE globals
  (`globalThis.HordeWorldNpcSimulation = { create }`), not
  CommonJS. Unlike VH2's kernel engines (`require('./…')`,
  `vh2-kernel-worker.js:6-32`), they cannot be `require`d by a
  Node worker today. Options: (a) a worker bootstrap that
  `eval`s the scripts in `index.html` order into a sandbox
  context (precedent: browser harnesses load them via
  `scratch/browser_test_harness.html`); (b) convert the sim
  subset to CommonJS exports (large, risky, WP03-adjacent);
  (c) keep the tick in the browser and move only persistence
  (fails requirement 2). Option (a) is the low-risk first step
  and should be prototyped in scratch before any commitment.
- **Port graph size.** `npc-simulation.js` calls ~30 ports
  (`sessionNpcs`, `buildNpcLocationIndex`, `stableWorldRoll`,
  `runSocietySimulationTick`, `spreadWorldKnowledge`, …) plus
  `globalThis.HordeNpcNeeds/Health/Personality/GoalActions`.
  A server worker must instantiate the full composition, not
  just one module. [Measured] Phase 2 stubbed ~15 ports to
  exercise the tick body — a worker needs all of them, plus
  the `HordeNpc*` engines.
- **Model calls stay at the boundary.** The turn pipeline
  interleaves simulation, receipt validation and narration
  (`controller.js` model calls at `:428`, `:492`, `:1203`,
  `:1457`, …). Server-side, the worker must call the provider
  through the bridge (secrets vault) or accept a browser-supplied
  narration and commit only the validated state. The second
  option keeps keys client-side but reintroduces a split
  commit — viable only with the `commands` idempotency pattern.
- **Multi-tab / multi-device conflicts** are solved today by
  IDB `stateRevision` checks (`app.js:307-317`). Server-side
  they become per-row `revision` checks (shared store) — same
  idea, already designed.

### 3.2 VH1 companions — feasible, similar shape, no proof yet

Companion engines are also `create(ports)` classic scripts
(`virtual_humans/engine/companion-context.js:3`, etc.) with
minor DOM/storage hits (6 across `companion-*.js`).
[Code finding] No server-side VH1 engine exists; VH2's kernel
is a *separate* simulation, not a port of VH1 (its own
docstring: "this is not a VH1 save migrator",
`vh2-kernel-worker.js:1-4`). VH1 server-side therefore needs
its own worker bootstrap like §3.1(a), plus the secrets-vault
decision for dialogue generation. Nothing measured in Phase 2
covers VH1 tick cost; do not assume it matches worlds.

### 3.3 Chat — feasible, low simulation risk

Chat has no autonomous tick; "server-side" means: authoritative
session/message store (roadmap Phase 6) + provider calls
through the bridge. The risk is entirely the secrets decision
and the streaming UX (browser currently streams provider
responses; a bridge proxy must preserve streaming or accept
non-streaming chat). Deterministic state mutation is trivial
compared with worlds.

### 3.4 Multiplayer — feasible only with a host replacement

Today the host browser is the authority and the relay is
transport. Device-independent multiplayer means the bridge
(bridge-side) becomes the host: it validates proposals
(currently `application.js:215-237` logic) and commits. That
is a re-hosting of existing validation code, not new
simulation — but it depends on the worlds/chat server-side
work first and on a LAN/remote auth model beyond the current
loopback-only room creation (`horde_mcp_bridge.py:5335-5338`).
[Assumption] Medium effort after Phases 6–8; do not start
before them.

### 3.5 Already server-side — keep, generalise

VH2 tick/jobs/dialogue workers, TTS, image rendering, maps
budget. The shared `jobs` + `commands` kernel (§4 of the
architecture report) is what worlds/VH1 should adopt, not a
new scheduler.

## 4. What must move vs what can stay

| Component | Move server-side? | Why |
|---|---|---|
| World/NPC/society tick, scheduled events, consequences | **Yes** | Requirement 2 (time advances with no tab open); DOM-free core. |
| Turn receipt validation / state-commit validation | **Yes** | Must be atomic with the store write; browser-side validation alone is advisory. |
| Context assembly (`turn-context.js`) | **Yes, with the tick** | Pure function; server-side it can query indexes instead of rescanning history. |
| Narration / dialogue generation | **Only with secrets vault** | Keys are browser session-scoped by design today. |
| VH2 kernel + dialogue queue | **Already there** | Template; do not move. |
| Rendering, input, audio playback, local provider model loading UI | **No** | Presentation only. |
| `localStorage`/`sessionStorage` UI state | **No** | Session concerns. |
| Provider calls for local models (Ollama etc.) | **Optional** | Local provider already runs on the host machine; browser→host calls work on LAN. Server-side adds nothing unless keys move. |

## 5. Recommended sequence (track, not a promise)

1. **Scratch prototype:** Node worker bootstrap loading
   `npc-simulation.js` + `society.js` + `session-state.js` +
   `turn-context.js` in `index.html` order, running
   `runLivingWorldTick` on a synthetic world (Phase-2 harness
   extended). Exit: tick output identical to browser harness
   on the same fixture. *No productive code touched.*
2. **Secrets-vault decision** (architecture §8.3). Without it,
   stop at "persistence + tick server-side, narration
   browser-side with idempotent commit" — a real, usable
   middle state.
3. **Worlds tick server-side** behind a flag, IDB as cache,
   bridge commit via shared store (roadmap Phases 7 + 10).
   Acceptance: world advances (jobs) with all browsers closed;
   closing/reopening a tab shows the advanced state; tick
   cost within 2× of the browser harness on the same fixture.
4. **VH1 worker** using the same bootstrap pattern.
5. **Multiplayer host** re-hosted on the bridge.

## 6. Not feasible / unproven (documented)

- **Full-turn server-side cost** (goals/society/knowledge +
  receipts + narration): not measured in Phase 2; only the
  stripped tick body was exercised. Do not quote §3.1 tick
  numbers as turn costs.
- **Classic-script worker bootstrap**: not prototyped in
  Phase 2 (feasibility assessment only). The DOM-free evidence
  supports it; the port graph is the risk.
- **Server-side model calls without a secrets vault**:
  infeasible without weakening the current session-only key
  default. Any proposal that stores plaintext keys server-side
  by default is rejected.
- **PostgreSQL/multi-user server**: out of scope until a
  multi-user requirement exists (architecture §8.4).
- **Real-time presence / live clock for worlds**: VH2's live
  clock (`wallAnchor`/`simAnchor`, `jobs`) has no worlds
  equivalent today; designing it is part of step 3, not
  assumed away.

## 7. Bottom line

Device-independent simulation is **proven for one domain**
(VH2) and **plausible for worlds** because the deterministic
core is already DOM-free and pure. The blockers are not
performance — the measured tick and commit costs are tens of
milliseconds — but (a) loading classic-script engines in a
worker, (b) the secrets-vault decision for model calls, and
(c) the persistence authority move. Persistence first
(roadmap Phases 4–9), simulation second (Phase 10). Reversing
that order would put a fast tick on a store nobody owns.
