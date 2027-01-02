# Product boundaries — Phase 0.2

Status: architecture decision for the current migration, not a claim that the proposed files already exist. The Phase 0.1 proposal contained 90 targets. The current function inventory proposes **98 targets**, including the Application Shell. The increase assigns transfer validation, presentation and accessibility to explicit owners. All 8,156 function nodes and 14 load-time entries retain their original and Phase 0.1 targets in the CSV.

## Unified application, independent products

```mermaid
flowchart TD
  S[Application Shell] --> C[Chat Studio]
  S --> W[Living Worlds]
  S --> V[Virtual Humans 2]
  S --> D[Video Worlds]
  S --> M[Multiplayer]
  S --> L[Labs]
  C --> I[Shared infrastructure]
  W --> I
  V --> I
  D --> I
  M --> I
  L --> I
  W -.-> X[Explicit integration adapter]
  V -.-> X
```

The products remain in one application and distribution. The Shell owns navigation, registration, startup ordering and cross-product coordination. A product owns its data, state mutations, prompts, runtime and UI. Shared infrastructure owns transport, low-level database access, configuration, credentials, event delivery and generic utilities. It must not decide World or Human simulation outcomes.

| Product | Existing authoritative code | Proposed application boundary | State/persistence owner | Public integration contract |
|---|---|---|---|---|
| Chat Studio | `app.js` chat, characters, personas, rooms, memory; `human-package.js` for package format | `chat/application`, `chat/characters`, `chat/personas`, `chat/rooms`, `chat/context`, `chat/memory`, `chat/presentation`, `chat/transfer` | Chat/character repository; currently shared `state.chats`, `characters`, `rooms`, `personas` | `openChat`, `chatSnapshot`, `send/abort`, character/room import-export DTOs |
| Living Worlds | `worlds/*.js`, `assets/worlds/*`, World sections of `app.js` | `worlds/application/{turn,editor,rules,memory}` plus focused runtime/UI files; existing `worlds/*.js` remains Engine authority | World repository and versioned Working State; `state.worlds`, `worldInstances`, World shards and `.liv_world` mirror | `openWorld`, `worldSnapshot`, `executeTurn`, `commitPreparedTurn`, World-media and transfer DTOs |
| Virtual Humans 2 | `virtual_humans/{engine,frontend,backend}`, Human sections of `app.js` | additional `virtual_humans/engine`, `frontend`, `transfer` adapters; no `features/humans` tree | Human repository and VH2 service; `state.companions`, `companionTimelines`, service worlds | `openHuman`, `humanSnapshot`, `send/abort`, media jobs, checkpoint transfer |
| Video Worlds | `video-worlds.js` and app-level video provider helpers | `video-worlds/application` around existing script | Video-World repository; `state.videoWorlds`, `videoWorldSessions` | video session commands and asset receipts |
| Multiplayer | `multiplayer.js`, `multiplayer-engine.js`, relay and app-level hub | `multiplayer/application` around existing protocol/engine | Multiplayer session owner; shared World edits only through World commands | host/guest session and action adapter with explicit receipt/version |
| Labs | `labs-*.js`, Pip and app-level setup | existing Labs files plus a documented Shell adapter in a later package | Labs configuration owner; no direct World/Human state write | typed proposal/diagnostic events, accepted effect through product command |

## Living Worlds and VH2 independence

There is no identified direct static import from `worlds/*.js` into `virtual_humans/*` or the reverse. This is a **static observation**, not proof of total runtime independence. Both products currently meet inside `app.js`, the shared `state` tree, provider/Bridge access and generic IndexedDB. `virtual_humans/frontend/vh2-horde-integration.js:1-38` calls app-level Human save and settings functions; it explicitly avoids a full Studio save because that would clone unrelated Worlds/media. This is evidence that the present full-state save is an unwanted coupling. `app.js:29-325` uses `HordeHumanPackage` in the generic storage codec, while World shard handling is adjacent. The migration must split product repositories without changing serialized formats.

| Existing cross-product edge | Classification and evidence | Required boundary |
|---|---|---|
| Generic `app.js` validation reads VH2 global `isPlainObject` | Proven: `virtual_humans/engine/vh-simulation-core.js:6-12` declares the global function before `app.js` loads; `app.js` calls it in persistence and transfer (`app.js:47`, `1843`) and hundreds of other paths. | Treat it as a legacy compatibility edge. A future shared predicate needs equivalent cross-realm semantics and separate VH2 approval; Phase 1 must preserve current behavior and document the dependency. |
| World and Human UI share navigation and `state` | Proven: `app.js:1547-1667`, `5977-6070`, World sections `16665-53170`, Human sections `53171-68765` | Shell activates views; repositories expose snapshots/commands. No cross-product object mutation. |
| World and Human storage share low-level DB and full-save paths | Proven: `app.js:20-381`, `2491-3741`, VH2 adapter `virtual_humans/frontend/vh2-horde-integration.js:1-38` | shared DB connection and transaction primitives; World/Human repositories own records and commit semantics. |
| Product model requests share provider configuration and transport | Proven: `app.js:614-1071`, World model client `worlds/model-client.js`, VH2 Bridge client | provider port accepts product-neutral request/abort metadata; prompts and decisions remain within products. |
| World media/voice and Human media/voice share Browser/Bridge services | Proven by World speech/media and Human photo/audio sections (`app.js:31125-32037`, `58732-61241`) | media asset service returns opaque references; product owns prompts, consent, transcript and lifetime. |
| Multiplayer hosts World actions | Proven by app adapter `app.js:25179-25609` and `multiplayer-engine.js` | host issues World commands; World repository alone mutates timeline and returns receipt. |
| Labs proposals influence product contexts | Proven by `app.js:5836-5951` and `state.globalSettings.labs` initialization (`app.js:1608`) | Labs returns typed proposals; product validator accepts/rejects before any state change. |

No direct World-to-VH internal-module edge is allowed in new code. An intentional integration must name the caller, owner, DTO, error/abort behavior and test in `MODULE_INTERFACES.md`. Product-specific prompts and simulation rules never enter shared infrastructure. The existing cycle between `worlds/npc-goal-actions.js` and `worlds/linked-world-actions.js` remains within the World product and needs its existing runtime contract checked before a later refactor.

## Product lifecycle

```mermaid
stateDiagram-v2
  [*] --> Registered
  Registered --> Initialized: init(infrastructure ports)
  Initialized --> Active: activate(view/context)
  Active --> Initialized: deactivate(view)
  Initialized --> Disposed: dispose
  Active --> Disposed: abort and dispose
```

`init` prepares product repositories and essential background services. `activate` mounts a view and binds its listeners. `deactivate` removes view listeners and stops view-owned media; it **does not stop** a committed World background task or a VH2 always-on service simply because navigation changed. `dispose` stops product-owned timers, abortable model requests and service connections, then releases resources after pending persistence operations resolve or report failure. Each product defines idempotent initialization and a reset contract for test fixtures; reset cannot delete persisted user data. The Shell can report a failed product initialization while unrelated products remain usable, provided shared infrastructure itself is healthy.

Current `index.html:5469-5527` eagerly loads 59 classic scripts. Loading product runtime on demand is a **future option**, not a Phase 1 change. It requires verified public entry points, HTML/Bridge routing, portable inclusion, initialization timing and tests for always-on behavior while the view is inactive. The existing `worlds/bgm-player.js` dynamic import shows that selective loading is technically possible (`app.js:6296`), but does not establish that all products can be lazy-loaded safely.

## Directory decision

```text
app/
  app.js                         future Shell; remains a compatibility host during migration
  core/                          Shell-facing settings, workspace transfer and update coordination
  infrastructure/                generic DB, provider, Bridge, media and event transport
  chat/                          Chat Studio domain, transfer and presentation
  worlds/                        existing World Engine plus application/, editor/ and turn/ adapters
  virtual_humans/                existing engine/, frontend/, backend/ plus transfer/
  video-worlds/                  application adapters around existing video-worlds.js
  multiplayer/                   application adapters around existing multiplayer scripts
  labs/                          existing Labs scripts and later narrow adapters
  ui/                            reusable controls, accessibility, theme and formatting
  assets/                        existing authored and bundled assets
```

The precise proposed file paths are in `FUNCTION_INVENTORY.csv` and `MODULE_MAPPING.md`. Directory movement is deferred to separately accepted packages. No new framework, build system or database is justified. The product graph, lifecycle and test gates become binding architecture checks; `ARCHITECTURE_CHECK_SPEC.md` remains a specification rather than an implemented tool.

## Acceptance for Phase 0.2

Product owners and cross-product edges are explicit; the prior 90-target plan remains traceable; the new 98-target proposal does not copy existing World/VH Engine modules; current failures are classified without being hidden; Phase 1 is limited to validation, formatting and context controls. Later phases require their own gates and authorization.
