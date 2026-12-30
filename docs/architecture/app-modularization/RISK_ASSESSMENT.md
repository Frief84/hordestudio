# Risks, baseline failures and open questions

## Phase 2 UI extraction risks

Shared notifications, confirmation dialogs, theme application and accessibility are now product-independent modules. Their remaining app-level adapters preserve existing callers; `multiplayer.js` still resolves `window.showToast` dynamically. The Chat message formatter receives a getter and renderer callback from Chat rather than reading shared state inside the module. All eight new app-level adapters must remain until callers migrate. The classic script order, four added Bridge routes and portable `ui` tree are runtime requirements. The architecture checker records the two pre-existing static cycles and flags newly added cycles or cross-product imports. Dynamic namespace calls and changes in third-party browser behavior still require runtime gates.

The old accessibility setup added duplicate document click/keydown listeners on repeated calls. The new per-document binding prevents that duplication and exposes `dispose(document)`. App Shell navigation still coordinates World audio/BGM, Chat selection, World/Human/Multiplayer rendering and Human capability updates inside `switchView`; splitting only its short `onclick` setup would add ports without reducing this coupling. It is deferred to Phase 9. World Editor, World Turn/commit, persistence and VH2 runtime remain outside Phase 2.

## Phase 1 implementation risks and classification

The legacy `app.js` names are compatibility adapters for callers not yet migrated (`app.js:1842-1981`, `app.js:5981-5988`, `app.js:8587-8734`). They must remain until later packages replace each caller. Classic-script order and five Python static routes are now runtime requirements (`index.html:5527-5532`, `horde_mcp_bridge.py:285-290`); portable packaging includes the `chat`, `infrastructure` and `ui` source trees (`scripts/portable-package.py:12-13`). The VM audit loader resolves only namespaces reached by a slice (`scratch/app_source.js:340-365`), preventing the earlier `world_graph_consistency_audit` realm mismatch.

An additional `world_context_budget_browser_audit` fails at its `small` scenario Turn acceptance assertion on both Phase 1 and an untouched `HEAD` fixture with the same signature (`scratch/world_context_budget_browser_audit.js:219`); it is classified as pre-existing and does not block the unrelated context-slider extraction. The full baseline World Browser and VH2 red signatures remain separate. No Phase 1 implementation changes World Turn, World persistence or VH2 runtime internals.

The Phase 0.1 baseline had 5/13 failing World Browser suites and 2/87 failing VH2 suites; an isolated revision of the Life Seed test passes after matching the requested removal; the tracked test remains unchanged. Four other World signatures, the VH2 export timeout, the integrated Browser timeout and the repeated Self-Host `/shutdown` reset remain classified in `BASELINE_FAILURE_CLASSIFICATION.md`. They are not migration regressions by default, but affected paths cannot be declared green without investigation. The 98 target paths are proposals; dynamic calls and aliases can alter a package boundary.

## Assessed risks

| Risk | Source evidence | Possible effect | Required later control |
|---|---|---|---|
| World commit ordering | `persistPreparedWorldTurn` waits for saves, checks version and persists candidate (`app.js:3520-3549`) | Lost/partial Turn or broken replay | Preserve one commit port; quota/conflict/failure-injection tests before extraction |
| File mirror after confirmed IDB commit | Mirror follows publication (`app.js:3520-3549`) | Ambiguous recovery if mirror throws | Test mirror failure and distinguish committed state from mirror status |
| Shard/legacy migration | `worldInstanceIndex`, `worldInstance:<id>`, legacy key and quota fallback (`app.js:3361-3409`) | Older timelines fail to load | Old-format fixtures, transaction and index checks |
| Competing saves | App/World queues and flags (`app.js:3164-3169`, `3552-3639`) | Later write replaces newer state | Product repository ownership and concurrent-save tests |
| Classic script order | 59 scripts, Labs during state initialization (`index.html:5469-5527`, `app.js:1608`) | Failure before `init` | Explicit dependency list and Browser/offline boot after each script package |
| Boot call before later declarations | `init().catch` at `app.js:43363-43368` precedes VH2 code | Changed await/load timing reads incomplete bindings | Register all ports before boot; Browser timing test |
| Static routes/source package | `horde_mcp_bridge.py:274-442`, `scripts/portable-package.py` | Developer boot works but distributed path 404s | Verify HTML, Bridge route and portable source tree per package; ZIP at final gate |
| World internal Browser/Node cycle | `worlds/npc-goal-actions.js:4` ↔ `worlds/linked-world-actions.js:594` | Partially initialized export | Preserve late require until dedicated World test supports injected port |
| Generic `isPlainObject` from VH2 global | `virtual_humans/engine/vh-simulation-core.js:6-12` defines it; `app.js:47`, `1843` and many paths consume it | Generic validation may fail if loaded independently or before VH2 | Preserve the existing classic load dependency in Phase 1; plan a separately tested shared predicate later |
| Dynamic globals/alias mutation | `window.Horde*`, dynamic BGM import (`app.js:1608`, `6296`), 83 state aliases | Missing runtime dependency | Instrument affected callers and observe state identity |
| Repeated UI registration | `init` binds `messages-container` (`app.js:6026`) | Duplicate actions/provider calls | Idempotent mount/unmount and listener-count test |
| Human runtime state | Human Engine/storage/conversation/UI occupy `app.js:53171-68765` | Race among reply, photo, audio and save | Product commands, timeline snapshots, vertical migration only later |
| Credential lifetime | SessionStorage and optional IDB (`app.js:2729-2823`, `3424-3437`) | Accidental persistence or missing key | Settings port and reload/private-session tests |
| Outdated documentation | September audit says 50,329 lines; current baseline 68,765 | Wrong implementation priorities | Cite current source and date per decision |

## Unresolved or dynamic edges

Static AST completeness covers the 8,156 function nodes but not a full runtime call graph. Computed properties, string-built calls and cross-file `window.*` exports need focused tests. The two `run-autonomy-health-btn` bindings are in exclusive render branches (`app.js:51952`, `51995`), so they do not prove a duplicate-listener bug. A top-level `const` can contain mutable nested objects. Potentially unused functions and legacy paths are marked only; no deletion is justified by static absence. Model narration, NPC autonomy and Human interaction quality were not fully live validated by this architecture audit.

## Decisions before critical packages

1. Name the single writer and command interface for each `state` subtree (`STATE_OWNERSHIP.md`).
2. Define authoritative World state after IDB success, mirror failure, quota and concurrent tab conflict (`PERSISTENCE.md`).
3. List public `window.Horde*` names needed by Browser, Node and the distributed source tree.
4. Adopt native ES Modules only for a tested subgraph; a whole-app conversion is unsupported by current evidence.
5. Resolve or isolate affected red test signatures before World Turn, Human export or VH2 service extraction.
