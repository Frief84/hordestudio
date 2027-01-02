# Lifecycle and boot contracts

The table below remains a proposal for later modules; the implemented contracts are specified here. `index.html` loads classic scripts in order before `app.js`; app initialization binds shared UI. Product domains should initialize, activate/deactivate, test and dispose independently without breaking long-lived World/Human services. `HordeContextControls.bindContextSliderListeners(document)` is idempotent and `unbindContextSliderListeners(document)` removes its three element listeners (`ui/context-controls.js:60-83`).

`chat/application/sessions.js` is called through four `app.js` adapters. Each factory call binds the current state and helper ports for one synchronous session read or asynchronous create/rename operation. It owns no listener, timer or observer and needs no disposal. `saveState` completion still precedes `renderChat` in create/rename paths.

`chat/presets/preset-model.js` is called through five `app.js` adapters. Each call reads the current catalog and preset state; the module owns no listener, timer, observer, request or storage handle and needs no disposal. Preset editor and import handler lifecycles remain with the existing app setup.

| Implemented UI module | Owned resource | Setup/repeat and cleanup contract |
|---|---|---|
| `ui/notifications.js:4-24` | Temporary Toast nodes and their 3-second timers | Each call creates one Toast; timers remove it. `dispose()` cancels pending timers and removes owned nodes. No mount hook is needed. |
| `ui/dialogs.js:4-38` | Current OK/Cancel `onclick` handlers per document | Opening replaces handlers, preventing stacking. `dispose(document)` clears only handlers still owned by this module. The caller retains command ownership. |
| `ui/theme.js:4-33` | No persistent resource | Each call writes the same CSS custom properties from supplied values. No artificial lifecycle method. |
| `chat/presentation/markdown.js:56-92` | No persistent resource | Pure Chat markup output from supplied content and Chat-owned ports. No artificial lifecycle method. |
| `ui/accessibility.js:4-148` | Per-document observer, click/keydown listeners, focus reference and pending timers | `setupAccessibility(document)` enhances labels on repeat but binds resources once. `dispose(document)` disconnects, removes and cancels all owned resources; a later setup remounts cleanly. |

```mermaid
flowchart TD
  HTML[index.html ordered scripts] --> Exports[World and VH2 exports registered]
  Exports --> App[app.js loaded]
  App --> DOM[DOM ready]
  DOM --> DB[HordeDB load and legacy migration]
  DB --> Settings[Settings and credentials]
  Settings --> Repos[Chat / World / Human repositories]
  Repos --> Controllers[Product controllers]
  Controllers --> View[Active view mount]
  View --> Jobs[Background services / optional Bridge]
```

| Module type | Proposed contract | Resource owner | Repeated call/error behavior |
|---|---|---|---|
| Pure validation/normalization | Deterministic call; no `init` | No timers/listeners | Same result for same input; typed validation error |
| Infrastructure/repository | `init({storage,config})`, snapshot/commands, `dispose` | DB connection and save queue | Idempotent init or explicit already-initialized error; never two queues |
| Provider/Bridge/media | Request with `AbortSignal`, `dispose` | In-flight requests, pollers, media handles | Defined cancellation; no duplicate non-idempotent POST |
| Product controller | `init({repository,modelClient,events})`, optional runtime `reset` | Turns and transactions | One coordinated turn per session; reset never deletes durable data |
| View | `mount(root,ports)`, `unmount()` | DOM listeners, observers, UI timers | Repeat mount cannot stack handlers; unmount does not wait indefinitely on network |
| World Turn | `executeTurn({sessionId,input,signal})`, abort/recovery through commit port | Working State, lock/fence, model request | Abort discards candidate before commit; confirmed commit needs recovery, not invisible reversal |
| VH2 runtime | start/pause/abort/dispose per Backend contract | Autonomous ticks, audio, calls and feed pollers | View switch releases UI resources but retains timeline and long-lived services |

A listener is removed by its installer. `EVENTS_AND_DOM.md` records 244 direct event/timer/observer sites. Turn controllers own their abort controllers; the model client accepts a signal but does not create a new Turn. Persistence continues after view unmount until a pending commit resolves or reports failure. A global `dispose` on every pure helper would be an empty interface.

The Phase 3 value-shapes utility is synchronous and owns no asynchronous resource. Each clone call owns its local cycle-detection `Set`; concurrent product calls cannot cancel or mutate each other through this module. Provider requests, streams, Bridge operations, media jobs and memory indexing retain their existing resource owners because those paths were not extracted.

Phase 4 Chat library and Persona modules retain the existing per-element `onclick`, `oninput`, `onchange` and `onblur` assignment behavior. Repeated setup replaces handlers; render-created cards and list items own their handlers until their DOM nodes are removed. Neither module creates timers, observers, streams, requests or abort controllers. Their `saveState` callbacks retain the existing asynchronous persistence ordering and error behavior. Chat generation, streaming and background product services remain under their existing owners.

The room module likewise assigns the existing tab/editor handlers and creates participant/list/lore DOM handlers with their nodes. Repeated setup replaces element handler properties; rendering removes old nodes. The room module owns no timer, observer, stream or request. It checks live Chat busy state only at the deletion confirmation callback and leaves Chat generation and other product services running.

`state.globalSettings.labs` reads `window.HordeLabs` during evaluation (`app.js:1608`). The optional `worlds/bgm-player.js` import happens later (`app.js:6296`). New scripts must satisfy HTML order, Bridge static routing (`horde_mcp_bridge.py:274-442`) and portable source inclusion (`scripts/portable-package.py`). A new release ZIP is checked at the final distribution gate rather than after every package.
