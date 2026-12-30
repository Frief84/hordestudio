# Target architecture — Phase 0.2

Phase 1 implements five targets from the 98-target proposal: shared shape validation and formatting, Chat transfer validation and Markdown, and shared context controls. Phase 2 adds `ui/notifications.js`, `ui/dialogs.js`, `ui/theme.js` and `ui/accessibility.js`, and extends the existing Chat Markdown module with message formatting. Phase 3 adds `infrastructure/utilities/value-shapes.js` as one implemented path; provider, Bridge, media and memory transport remain with their current authorities. Phase 3 had 101 effective paths; the two new Phase 4 session and preset paths bring the current register to 103. The original 98-target proposal and 45/90 historical mappings remain traceable. The rest of this document remains a proposal for later phases. The implemented ports and current status are in `MODULE_INTERFACES.md` and the phase completion reports.

Phase 4 has implemented Chat library, Persona, room UI, session lifecycle and preset model modules without changing rendered controls or styles. The HTML currently has 73 classic source scripts before the versioned `app.js` script. These modules are partial progress toward the functional ownership in this target, not completion of Chat runtime, transfer or settings extraction. `PHASE_4_COMPLETION_REPORT.md` records their exact status.

## Decision and evidence

Keep Horde Studio as one application with six independently owned product domains: Chat Studio, Living Worlds, Virtual Humans 2, Video Worlds, Multiplayer and Labs. The 90-target Phase 0.1 proposal is retained in the function inventory as history. The current **98-target proposal** follows product ownership; it is a planning map, not a file quota. All 8,156 function nodes and 14 load-time entries have a proposed target in `FUNCTION_INVENTORY.csv` and an aggregate row in `MODULE_MAPPING.md`.

The Phase 0.2 boot snapshot loaded 59 classic scripts before `app.js` (`index.html:5469-5527` at that time); the current count is recorded above. World Engine modules under `worlds/` and VH2 modules under `virtual_humans/` already exist. The target consolidates app-level World and Human code around these trees. It does not duplicate their engines. Shared `state` and full-save paths are major ownership barriers; their historical Phase 0.2 source positions are retained in the function inventory. `executeWorldTurn` remains a critical decomposition candidate.

```text
app/
  app.js                            Application Shell, boot and lifecycle
  core/                             Settings, workspace transfer and update coordination
  infrastructure/                   Database primitives, provider/Bridge transport, generic codecs
  chat/                             Chat Studio, characters, rooms, personas, prompts, memory, UI
  worlds/                           Existing World Engine plus application/, editor/, turn/ adapters
  virtual_humans/                   Existing engine/, frontend/, backend/ plus focused adapters
  video-worlds/                     Video Worlds application adapters
  multiplayer/                      Multiplayer application adapters around existing engine
  labs/                             Existing Labs scripts and narrow Shell adapter
  ui/                               Shared accessible controls, theme and formatting
  assets/                           Existing authored assets and World maps/lore
```

The complete per-file specification is in `MODULE_INTERFACES.md`. It lists proposed public ports, current internal anchors, state/dependencies, initialization, storage, tests, effort and risk for every target. `PRODUCT_BOUNDARIES.md` defines permitted product interactions; `STATE_OWNERSHIP.md` lists the 47 observed state roots and intended writers.

## Dependency direction

```mermaid
flowchart TD
  Shell[app.js Shell] --> Chat[Chat Studio]
  Shell --> World[Living Worlds]
  Shell --> Human[Virtual Humans 2]
  Shell --> Video[Video Worlds]
  Shell --> Multi[Multiplayer]
  Shell --> Labs[Labs]
  Chat --> Infra[Shared infrastructure]
  World --> Infra
  Human --> Infra
  Video --> Infra
  Multi --> Infra
  Labs --> Infra
  Multi --> WPort[World command/receipt port]
  WPort --> World
  Labs --> PPort[Product proposal adapter]
  PPort --> World
  PPort --> Human
```

A product can request a service from shared infrastructure; infrastructure cannot decide a product's simulation, prompt or persistence policy. Cross-product use goes through a named adapter and DTO. World and VH2 internal modules have no direct dependency on each other. The Shell owns activation and high-level errors, while a repository owns each product's persistent writes.

## Future role of `app.js`

After later phases, `app.js` should register modules, establish dependency order, initialize the Shell, activate/deactivate products, coordinate global lifecycle and report unhandled failures. It may retain short compatibility adapters until all callers are migrated. Product rules, World commit semantics, Human runtime, view-specific DOM logic and product storage writes belong to their owners. Current `app.js:5953-6070` is the boot anchor, not a ready-made clean Shell.

## Technical form

| Form | Current fit | Decision |
|---|---|---|
| Classic scripts with scoped `window.Horde*` namespaces and explicit ports | Matches the existing HTML order, Python static allowlist and Browser/Node dual exports in World modules | Use for early, individually reversible packages. Minimize new globals: one namespace per boundary, legacy wrappers only where needed. |
| Native ES Modules | Supported selectively by the current dynamic import of `worlds/bgm-player.js` (`app.js:6296`), but broad conversion changes load timing, export access and test setup | Use later for isolated modules once Browser, Bridge and portable source packaging verify the exact path. |
| Namespace-only organization inside `app.js` | Preserves current loading but leaves source size and merge contention essentially unchanged | Transitional compatibility mechanism, not the end state. |
| New framework or build system | No observed requirement: current plain scripts and dual exports already cover Browser and Node | Do not add for this migration. |

Every new browser module requires an HTML script reference in dependency order, a Python `STATIC_FILES` entry or approved static route (`horde_mcp_bridge.py:274-442`), and inclusion in the portable source tree (`scripts/portable-package.py`). A new release ZIP is **not** required after each package; the affected boot/routes and the final distribution gate are. Persistent formats, IDs, exports, import/export behavior and update paths remain compatible.

## Size and review limits

The former `turn-controller.js` target would have held 2,370 nodes and 19,818 unique source lines; the former `editor.js` target 1,484 nodes and 10,553 lines (`LARGE_MODULE_ANALYSIS.md`). The 98 targets divide those responsibilities, but nested nodes still reside inside their large parent functions until real extraction. These historical measurements do not impose size limits. A complete functional area may be moved into a large cohesive module during the primary migration; later internal subdivision is optional.

## Limits

Static target assignment cannot prove dynamic calls, closure capture, alias mutation or runtime independence. Exact exports and call sites must be confirmed package by package. The existing cycle among World action modules is internal to Living Worlds and is not solved by moving `app.js` code (`DEPENDENCIES.md`).
