# Dependencies and interfaces — Phase 0.2

## Implemented Phase 4 Chat edges

`index.html` loads `chat/library/library-ui.js` and `chat/personas/personas.js` before `app.js`; `horde_mcp_bridge.py` serves both as JavaScript and the existing `chat/` portable tree includes them. The library adapter supplies Chat state, the current grid and existing save/navigation/editor/presentation functions through named ports. The Persona adapters call pure normalization/prompt exports directly and supply state, DOM, save, image, confirmation and presentation ports for editor functions. Neither module imports another product or creates a static cycle. `scratch/app_source.js` supplies both namespaces to reached VM audit slices. The existing app callable names remain the compatibility edge for direct and cross-product consumers.

`chat/rooms/rooms.js` adds the same classic-script, Bridge and portable route pattern for Group Chat room configuration. Its ports include the existing shared context slider functions, model-settings fetch and a live `isChatBusy()` callback. It imports no provider, World or VH2 internals and adds no static cycle. The old `app.js` names remain the compatibility edge; speaker selection and message orchestration remain with the existing Chat runtime.

`chat/application/sessions.js` receives Chat state, continuity helpers, `saveState`, rendering and prompt through the existing `app.js` adapters. `chat/presets/preset-model.js` receives the built-in catalog and Chat preset state through five adapters; World style consumers still call those names in `app.js`. Both load before `app.js`, have Bridge JavaScript routes and use the existing portable `chat/` tree. They import no World, VH2 or provider internals and add no static cycle. The session module delegates persistence to the current app authority; the preset model has no write or request edge.

## Implemented Phase 2 notification edge

```mermaid
flowchart LR
  HTML[index.html] --> UI[ui/notifications.js]
  UI --> Legacy[app.js showToast adapter]
  Legacy --> Chat[Chat Studio callers]
  Legacy --> Worlds[Living Worlds callers]
  Legacy --> Human[Virtual Humans 2 callers]
  Legacy --> Multiplayer[Multiplayer window.showToast]
```

The call arrows from `Legacy` denote compatibility availability, not imports from the shared UI module into a product. The module has no product dependency. `index.html` loads it before `app.js`; `horde_mcp_bridge.py` registers the static route and the existing `ui` portable tree includes it. `scratch/app_source.js` supplies the Node audit namespace when a lifted app function reaches the adapter.

`ui/dialogs.js` adds the same Shell compatibility edge through `app.js:15782-15784`. It receives a caller-owned callback and `document`; it does not import any product. `index.html` loads it after notifications and before `app.js`; the Bridge route and portable `ui` tree include it. Its two button callbacks are replaced on each open, and `dispose(document)` releases them on explicit teardown. No static cycle was added.

`ui/theme.js` receives settings, theme and default values from `app.js:5990-6005` and writes only CSS properties. It imports no product or repository. The classic script is loaded before `app.js` and has a Bridge route; the existing portable `ui` tree includes it. `scratch/app_source.js` supplies its namespace to Node VM slices only when reached.

The Chat-specific `formatMessageContent` is an additional export of the existing `HordeChatMarkdown` namespace. The adapter at `app.js:8588-8594` passes a Chat character getter, Freaky preset constant and Chat renderer. There is no dependency from shared UI into Chat, no new script/Bridge route and no static cycle. The rendering fixture compared six exact reference strings, and the Chat Browser gate passed 24/24.

`ui/accessibility.js` depends on Browser `document`, `Node`, `CSS`, `MutationObserver`, computed style and timers. It does not import any product. The adapter at `app.js:8579-8581` is synchronous; the classic script loads before `app.js`, has a Python Bridge route and is included by the existing portable `ui` tree. It exposes explicit setup/dispose contracts and adds no static cycle.

The matrix records **observed** static/loading edges, not a complete dynamic call graph. `S` denotes a source/load-order edge, `P` a proposed port, and `?` a runtime edge requiring verification. The current 98-target product map is in `MODULE_MAPPING.md`; the original 45 and refined 90 assignments remain in the CSV for traceability.

## Implemented Phase 1 edges

```mermaid
flowchart LR
  HTML[index.html] --> Shape[Shared shape validation]
  HTML --> Format[Shared formatting]
  Shape --> ChatTransfer[Chat transfer validation]
  Format --> ChatMarkdown[Chat Markdown]
  HTML --> Context[Context controls]
  ChatTransfer --> Legacy[app.js adapters]
  ChatMarkdown --> Legacy
  Context --> Legacy
  Legacy -->|predicate and clone ports| ChatTransfer
  Legacy -->|current model metadata and document| Context
  Legacy --> World[Living Worlds caller]
  Legacy --> Human[VH2 caller]
```

The script order is `shape → Chat transfer → formatting → Chat Markdown → context controls → app.js` (`index.html:5527-5532`). The Chat transfer module receives `isPlainObject` and `safeJsonClone` from `app.js` adapters rather than importing VH2 or persistence internals (`app.js:1842-1981`, `chat/transfer/validation.js:4-9`). The context module receives the current `openRouterModels` value through its adapter (`app.js:5981-5988`, `ui/context-controls.js:34-58`). These are synchronous call ports, not a boot-time cycle: the modules load first, and the adapters call them after app initialization. Python routes are in `horde_mcp_bridge.py:285-290`; portable trees are in `scripts/portable-package.py:12-13`.

```mermaid
flowchart LR
  HTML[index.html] -->|S 5469-5527| App[app.js]
  HTML -->|S| World[worlds/* Engine]
  HTML -->|S| VH[virtual_humans/*]
  HTML -->|S| Other[Video / Multiplayer / Labs]
  App -->|S| State[shared state]
  App -->|S| DB[IndexedDB]
  App -->|S| Bridge[Python Bridge]
  App -->|S| Provider[AI providers / ComfyUI]
  App -->|S| World
  App -->|S| VH
  App -.->|P| Products[Product application ports]
  Products -.->|P| Repositories[Product repositories]
  Repositories --> DB
```

## Dependency matrix

| From → To | Observed relationship | Evidence and proposed boundary |
|---|---|---|
| HTML → World/VH/app.js | Ordered classic-script load | `index.html:5469-5527`; early namespaces must exist before `app.js` evaluation |
| `app.js` → shared `state` | Mutable root across products | `app.js:1547-1667`; 47 directly addressed roots and 1,943 direct property occurrences (`STATE_OWNERSHIP.md`) |
| World Turn → Working State/effects/binding | Domain and commit contract | `app.js:34399-41388`, `worlds/working-state.js:203-218` |
| World commit → IDB → file mirror | Ordered persistence | `app.js:3520-3549`; mirror error after successful commit remains an open test case |
| World Editor → definition/map/lore | Mixed view and data access | `app.js:17680-17801`, `20223`, `22374`; use World commands and snapshots |
| Human UI → VH2 Engine/Backend | Existing product architecture | `app.js:53171-68765`, `virtual_humans/{engine,frontend,backend}`; no parallel Human tree |
| Multiplayer → World actions | Cross-product integration | `app.js:25179-25609`; host uses World command/receipt port, not direct timeline mutation |
| Labs → product context | Cross-product proposal | `app.js:5836-5951`; validate typed proposals at the product boundary |
| New Browser module → HTML/Bridge/portable source | Serving and packaging contract | `index.html`, `horde_mcp_bridge.py:274-442`, `scripts/portable-package.py` |

## Confirmed cycle

`worlds/npc-goal-actions.js:4` has a top-level require of `linked-world-actions`, while `worlds/linked-world-actions.js:594` requires `npc-goal-actions` later in a runtime path. The delayed side appears to make the current load path workable; Browser/Node behavior is not proven for every path. Preserve the cycle's timing until a World-specific test validates an injected goal-action port. This is an internal World cycle, not a World↔VH2 product dependency.

```mermaid
flowchart LR
  Goal[worlds/npc-goal-actions.js] -->|require at line 4| Link[worlds/linked-world-actions.js]
  Link -->|late require at line 594| Goal
  Link -.->|proposed| Port[Goal-action port]
  Port -.-> Goal
```

## Strong coupling and hidden contracts

- 761 function nodes directly read `state`; product ownership is not visible at the declaration (`app.js:1547-1667`). UI and domain code write shared subtrees.
- `saveState`, World-specific queues and file mirroring coordinate through top-level flags (`app.js:3164-3169`, `3412-3639`). Moving one function can change commit ordering.
- `HordeHumanPackage.storageEncode/Decode` participates in generic database paths (`app.js:29`, `281-325`), so codec compatibility spans product storage.
- `state.globalSettings.labs` invokes `window.HordeLabs.normalizeConfig` during evaluation (`app.js:1608`), requiring the present script order.
- `app.js` uses `isPlainObject` from the earlier loaded `virtual_humans/engine/vh-simulation-core.js:6-12` in generic storage and transfer (`app.js:47`, `1843` and many more). This is an existing hidden cross-product global; Phase 1 cannot assume the predicate is locally defined.
- Phase 3 resolves the transfer dependency: `infrastructure/utilities/value-shapes.js` loads before the VH simulation and `app.js`; the VH `isPlainObject` name delegates to it, and shared/Chat transfer adapters receive `HordeValueShapes.isPlainObject` directly. `app.js` keeps the historical global name for its other callers. The clone name similarly delegates to `HordeValueShapes.safeJsonClone` without changing the product stores that call it.
- Classic scripts coexist with the dynamic ES import of `worlds/bgm-player.js` (`app.js:6296`, `19931`, `27071`, `30442`).
- No direct static World→VH2 internal-module import or reverse edge was identified; the shared `app.js`, state, provider and database are still coupling points (`PRODUCT_BOUNDARIES.md`).

## Interface inventory

| Interface | Current entry | Target owner / rule |
|---|---|---|
| Cloud/local text models and Ollama-compatible servers | `app.js:614-1071`, `10368-13882` | Generic model transport with credential/settings port; product prompts remain local |
| Video providers | `app.js:1072-1544`, `video-worlds.js` | Video Worlds owns sessions and assets (`app.js:1655-1659`) |
| ComfyUI/image generation | `app.js:763-878`, `1592-1601`, `58732-60441` | Shared transport/media service; Human/World prompt policy remains product-owned |
| MCP/Python Bridge | `mcpBridgeRequest` at `app.js:879-904`, `horde_mcp_bridge.py:274-442` | Typed Bridge client with explicit timeout/error behavior |
| Living World files | `app.js:3174-3199`, `living_world_storage.py` | Mirror after Browser commit; not another canonical timeline |
| VH2 service | `virtual_humans/frontend/vh2-horde-integration.js`, `horde_mcp_bridge.py:44` | Retain existing Frontend/Backend split |
| Browser APIs | IndexedDB, Storage, Fetch, File/Blob, Compression, Web Audio, Observer, DOM, Idle Callback | Owned by appropriate infrastructure or view module |

## Compatibility and suspected duplication

The legacy `worldInstances` record and `worldInstance:<id>` shards coexist (`app.js:3361-3409`); LocalStorage migration also remains (`app.js:2729-2783`). These are compatibility paths, not proven dead code. Multiple save entry points have different commit requirements. Duplicate object-literal keys `state.globalSettings.evolinkBaseUrl` (`app.js:1569`, `1587`) and `wavespeedBaseUrl` (`:1570`, `1588`) currently have the same values; JavaScript uses the later property. Mark for later review only. Dynamic `window.*` use prevents declaring any function unused from static absence.

Low-coupling first candidates are pure validation/formatting and controls with explicit DOM ports. Medium coupling covers character UI, settings, rooms, memory and media. World Turn/commit, World Editor/Agent/simulation and VH2 runtime/media are high-coupling and require later dedicated gates (`MIGRATION_PLAN.md`).
