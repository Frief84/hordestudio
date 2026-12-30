# Current architecture of Horde Studio

Baseline: local source at commit `3f92b1b8f5c2aa0e1bc85b988f2cbff0349201d6` on 12 December 2026. The code, not older reports, is the source of truth. The analysis covers `app.js`, the scripts loaded by `index.html`, World and VH2 trees, the Python Bridge, portable packaging and existing audits.

Phase 1 implementation delta (13 December 2026): `app.js` now contains legacy adapters for 16 extracted functions and delegates context listener setup to a shared module. Five modules load before `app.js` at `index.html:5527-5532`. The Phase 0 measurements below remain historical; current size, lines, function count and test outcomes are in `PHASE_1_COMPLETION_REPORT.md`. World Turn, persistence and VH2 runtime remain in their previous architecture.

## Measurement and method

| Measure | Observed value |
|---|---:|
| `app.js` size | 4,606,443 bytes |
| Physical lines | 68,765 |
| Lines with JavaScript tokens | 62,269 |
| Top-level AST statements | 1,676 |
| Top-level bindings | 1,663, including 266 variables |
| Local/nested variable declarators | 12,211 |
| Function nodes | 8,156: 1,403 declarations, 6,726 arrows, 27 expressions |
| Async function nodes | 464 |
| Class declarations | 0 |
| Object expressions | 6,205; these are not 6,205 global objects |
| Direct DOM selector calls | 2,839 |
| Direct event/timer/observer calls | 244 |
| External script tags in `index.html` | 59 |

Acorn parsed the unchanged file as `sourceType: script`, `ecmaVersion: latest`. The 8,156 functions and 14 selected load-time expressions/objects are individually listed in `FUNCTION_INVENTORY.csv`. Counts are syntax counts, not execution frequency. Object modules include `HordeDB` (`app.js:51`) and `HordeVectorMemory` (`app.js:383`); there is no top-level ES import and no class declaration.

## Boot and runtime

`index.html:5469-5527` loads 59 classic scripts, ending with `app.js`. Labs, RPG, Multiplayer, Video Worlds, World Engine and VH2 scripts appear earlier. Python serves allowed static paths from `horde_mcp_bridge.py:274-442` and limited media roots at `:3834-3854`, `:4113-4149`. The launcher starts that Bridge (`../Start Horde Studio.bat:5-24`).

`state` is a broad mutable root (`app.js:1547-1667`). `loadState` opens IndexedDB, loads data and migrates legacy formats (`app.js:2712-2920`). `init` awaits it, binds views and starts background work (`app.js:5977-6069`); `schedulePostStartupWork` waits until after initial rendering (`app.js:5953-5972`). The boot call `init().catch(...)` occurs at `app.js:43363-43368`, before later VH2 declarations in the same classic script. It currently works because the first `await loadState()` yields while the rest of the script finishes evaluation. This is a critical load-order contract.

```mermaid
flowchart TD
  HTML[index.html: ordered classic scripts] --> Existing[Existing World, VH2, Video, Multiplayer, Labs modules]
  Existing --> App[app.js]
  App --> Load[loadState]
  Load --> DB[HordeDB / IndexedDB]
  Load --> Init[init]
  Init --> UI[UI bindings and render]
  Init --> Jobs[Deferred/background jobs]
  App --> Bridge[Python Bridge]
  Bridge --> Files[World files and VH2 service]
```

## Functional regions in `app.js`

| Region | Source span | Main responsibility |
|---|---|---|
| Storage/load/migration | `app.js:1-381`, `1547-3741` | IndexedDB, snapshots, World shards, queues and file mirror |
| Memory/providers/video | `app.js:382-1546`, `7636-8341` | Embedding cache, model/video transport and Chat assets |
| Shell/Chat Studio | `app.js:4581-10367` | DOM binding, boot, library, character UI, Chat and prompts |
| World Turn and AI contract | `app.js:10368-13882`, `24810-41653` | Tool/receipt validation, Turn, narration, commit, recovery |
| Settings/transfer/personas/rooms | `app.js:13883-16664` | Backups, settings, persona and group Chat lifecycle |
| World Editor/Architect/Calibration | `app.js:16665-24809`, `48285-53170` | World definitions, rules, Builder and analysis |
| World state/simulation | `app.js:41654-48284` | Session projections, time, economy, NPCs and World Agent |
| Virtual Humans 2 | `app.js:53171-68765` | Human model, runtime, storage, conversation, media and UI |

`executeWorldTurn` alone spans 6,990 lines (`app.js:34399-41388`) with 309 directly nested function nodes; `processStructuredActions` spans 1,071 lines (`app.js:42216-43286`). Their decision, validation, commit, recovery and UI phases need explicit contracts before physical extraction.

## Existing independent systems

The World Engine already defines Working State, effects, binding, intent, scene, time and NPC contracts under `worlds/` (`index.html:5510-5525`, `docs/worlds/ARCHITECTURE.md`). `worlds/bgm-player.js` is dynamically imported (`app.js:6296`). VH2 already has `engine/`, `frontend/` and `backend/` (`index.html:5487-5504`, `docs/vh2/source-layout-20260920/README.md`). `multiplayer.js`, `multiplayer-engine.js`, `video-worlds.js`, `rpg-mechanics.js`, `labs-*.js` and `assets/worlds/*` are active in the boot graph. The target architecture retains these authorities.

## Repeated flows

1. Read `state`, render a view, handle an event, mutate data, then call `saveState` or a specific save (`app.js:5977-6039`, `3412-3463`).
2. World Turn: user input → context and model proposal → binding/validation → Working State → confirmed commit/persistence → display (`app.js:3520-3549`, `36657-38995`).
3. Background World ticks and agents touch the same timeline (`app.js:44348-48284`).
4. VH2 conversation, photos and audio connect app state to existing Frontend/Backend services (`app.js:56366-61241`).

## Documentation discrepancies and limits

`docs/critical-engine-audit-2026-09-06.md` described a 50,329-line September file; the current baseline has 68,765 lines. Its risks are historical, not automatically current defects. `docs/worlds/ARCHITECTURE.md` agrees with the current Working State/commit boundary (`app.js:3520-3549`). `docs/vh2/source-layout-20260920/README.md` documents the already completed VH source layout, so a second generic Human tree would conflict with current code. The root `README.md:328` summarizes `app.js` as State/UI/Chat/Worlds/Simulation but omits its current large VH2 and Video sections.

Static inventory cannot prove whether dynamic `window.*` calls are used or unused. Computed selectors, reflection, cross-file callbacks and Backend behavior need package-level runtime tests. No function is identified for deletion on static absence alone.
