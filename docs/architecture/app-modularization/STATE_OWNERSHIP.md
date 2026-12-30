# State ownership and direct property access

Phase 0.1 Acorn AST analysis of unchanged `app.js`: 47 directly addressed first-level `state` properties or dynamic roots, 83 direct alias bindings, 1,943 direct property occurrences and 439 direct write occurrences. The first audit counted 761 function nodes reading the `state` identifier. Local variables named `state` were excluded conservatively. All counts are static lower bounds, not runtime frequencies.

Phase 1 did not move any persistent `state` root or change save formats. The shared shape module receives the existing `isPlainObject` predicate through `app.js:1842-1860`; Chat validators receive that predicate and `safeJsonClone` through `app.js:1862-1981`. Context controls receive `openRouterModels` at call time through `app.js:5986-5988`, so catalog refreshes remain visible without granting the module ownership of the catalog. The module owns only its listener `WeakMap` (`ui/context-controls.js:60-83`), which is runtime-only and disposable.

Phase 2 notification ownership: `ui/notifications.js:4-24` owns only temporary Toast DOM nodes and timer handles. The caller passes the document; no `state` property, product internal or persisted record is read or written. `app.js:15462-15464` is a compatibility call port. The pre-existing `isPlainObject` dependency on the VH simulation script remains a shared-infrastructure debt; this UI package does not change it.

Phase 3 ownership: `infrastructure/utilities/value-shapes.js` owns only pure synchronous functions. It stores a per-call `Set` while cloning and releases it on return or error. It has no application state, cache, persistent data, request, timer or listener. The VH predicate and app clone names remain thin callable adapters; app transfer ports now use the shared implementation directly. Product stores and serialization boundaries remain with their existing owners.

Phase 4 Chat library and Persona modules receive the existing `state` object through their `app.js` adapter ports. They mutate only Chat-owned character, library-filter, active-selection and Persona fields, and invoke the existing `saveState` callback. No new mutable root, repository, schema or storage location was introduced. Persona prompt text remains Chat-owned while existing cross-product callers retain the callable adapter. Full state migration remains a separate package.

The Phase 4 room module receives the same Chat-owned `state.rooms`, `state.editingRoom`, `state.chats`, `state.activeRoomId` and `state.activeCharId` references through its adapter port. It delegates save to the existing `saveState` function. `isChatBusy()` reads live generation flags from `app.js` before confirmed deletion; it does not own those flags or cancel a request. No World/VH2 state is accessed.

The Phase 4 session module receives the existing Chat-owned `state.chats`, `state.activeSessionId` and character/room selection references. It preserves legacy session repair, continuity assignment and greeting insertion through the existing helper ports, then delegates persistence to `saveState`. It does not own generation flags, storage schemas or another product's state.

The Phase 4 preset model reads the existing built-in preset catalog and `state.systemPresets` through ports. It writes no state or storage. World style consumers retain the existing `app.js` adapters; the module does not read or write World state.

`ui/dialogs.js:4-38` owns only a per-document record of its current OK/Cancel handlers. The confirm callback remains with the caller and may issue product commands; the dialog module does not inspect or mutate product state. The record is runtime-only and released by `dispose(document)`. The module does not persist data.

`ui/theme.js:4-33` owns no mutable application state. The existing `app.js` adapters read `state.globalSettings`, `state.theme` and `THEME_DEFAULTS` at call time and pass those values to the module. Only CSS custom properties on the supplied document root are written; there is no persistence access or lifecycle resource.

The Chat presentation extension at `chat/presentation/markdown.js:56-92` receives the current active character through an `app.js` getter callback. It reads `activePresetId`, `hideTopLines` and `hideBottomLines` only from that Chat-owned record. It does not mutate the character or message, and it has no storage or DOM access. The Freaky preset renderer remains an injected Chat callback.

`ui/accessibility.js:4-148` owns a `WeakMap` of per-document observer, click/keydown handlers, focus-before-modal reference and pending zero-delay timers. This state exists only while the UI document is mounted; `dispose(document)` releases it. It reads DOM attributes and focus, and writes accessible labels, roles, tab indices and focus exactly as the former app implementation. It does not access product state or storage. The former app globals `accessibilityObserver` and `focusBeforeModal` were removed.

## Proposed write ownership

`state` remains a compatibility surface during migration. Each mutable product subtree gets one owner and narrow commands; readers receive snapshots where possible. Abort controllers, timers, database handles and transactions remain controlled runtime objects. A new universal mutable `AppContext.state` tree is excluded. The owners below are **proposals**, not restrictions enforced by current code.

| Property | Owner | direct readers / direct writers | Write evidence | Persistence / lifetime | Proposed interface |
|---|---|---:|---|---|---|
| `[dynamic]` | unclear: dynamic access | 1 / 2 | `app.js:15671`, `app.js:15675` | undetermined; unclear | `review manually` |
| `activeCharId` | Chat/character repository | 35 / 7 | `app.js:6333`, `app.js:6447`, `app.js:6797`, `app.js:6812` | runtime/save through repository; durable or edit session | `chatSnapshot, commitChat, editCharacter` |
| `activeCompanionId` | Human repository | 52 / 6 | `app.js:56815`, `app.js:56817`, `app.js:56839`, `app.js:61467` | runtime/legacy; durable or view | `humanSnapshot, commitHumanTurn` |
| `activePersonaId` | Persona repository | 26 / 6 | `app.js:2752`, `app.js:2867`, `app.js:2931`, `app.js:16248` | IndexedDB; durable | `listPersonas, selectPersona` |
| `activeRoomId` | Room repository | 36 / 3 | `app.js:6448`, `app.js:6798`, `app.js:16653` | runtime; durable or view | `listRooms, saveRoom` |
| `activeSessionId` | Chat/character repository | 8 / 8 | `app.js:2610`, `app.js:2865`, `app.js:2921`, `app.js:8412` | IndexedDB; durable or edit session | `chatSnapshot, commitChat, editCharacter` |
| `activeVideoWorldId` | Video-World repository | 2 / 1 | `app.js:2889` | IndexedDB; durable | `videoSnapshot, saveVideoWorld` |
| `activeWorldId` | World repository | 99 / 4 | `app.js:2870`, `app.js:2886`, `app.js:17826`, `app.js:30155` | IndexedDB/draft; durable or edit session | `worldSnapshot, commitPreparedTurn, editWorld` |
| `apiKey` | Settings/credential port | 15 / 3 | `app.js:2733`, `app.js:2801`, `app.js:14513` | SessionStorage; IDB opt-in only; tab/optionally durable | `getCredential, setCredential` |
| `bedrockApiKey` | Settings/credential port | 12 / 3 | `app.js:2742`, `app.js:2817`, `app.js:14535` | SessionStorage; IDB opt-in only; tab/optionally durable | `getCredential, setCredential` |
| `characters` | Chat/character repository | 52 / 13 | `app.js:2614`, `app.js:2755`, `app.js:2756`, `app.js:2862` | IndexedDB; durable or edit session | `chatSnapshot, commitChat, editCharacter` |
| `chatContinuities` | Chat/character repository | 11 / 6 | `app.js:2609`, `app.js:2864`, `app.js:7711`, `app.js:7727` | IndexedDB; durable or edit session | `chatSnapshot, commitChat, editCharacter` |
| `chats` | Chat/character repository | 44 / 15 | `app.js:2608`, `app.js:2757`, `app.js:2758`, `app.js:2863` | IndexedDB; durable or edit session | `chatSnapshot, commitChat, editCharacter` |
| `companions` | Human repository | 21 / 4 | `app.js:56765`, `app.js:56828`, `app.js:56836`, `app.js:57139` | IndexedDB/VH2 service; durable or view | `humanSnapshot, commitHumanTurn` |
| `companionThreads` | Human repository | 4 / 8 | `app.js:56700`, `app.js:56707`, `app.js:56730`, `app.js:56766` | runtime/legacy; durable or view | `humanSnapshot, commitHumanTurn` |
| `companionTimelines` | Human repository | 11 / 6 | `app.js:56646`, `app.js:56767`, `app.js:56810`, `app.js:56829` | IndexedDB/VH2 service; durable or view | `humanSnapshot, commitHumanTurn` |
| `customApiKey` | Settings/credential port | 11 / 3 | `app.js:2744`, `app.js:2820`, `app.js:14541` | SessionStorage; IDB opt-in only; tab/optionally durable | `getCredential, setCredential` |
| `customHeaders` | Settings/credential port | 8 / 3 | `app.js:2745`, `app.js:2822`, `app.js:14591` | SessionStorage; IDB opt-in only; tab/optionally durable | `getCredential, setCredential` |
| `editingChar` | Chat/character repository | 52 / 37 | `app.js:4881`, `app.js:5330`, `app.js:5331`, `app.js:5332` | runtime/save through repository; durable or edit session | `chatSnapshot, commitChat, editCharacter` |
| `editingCompanionId` | Human repository | 122 / 5 | `app.js:56831`, `app.js:56840`, `app.js:57144`, `app.js:57219` | runtime/legacy; durable or view | `humanSnapshot, commitHumanTurn` |
| `editingLoreIdx` | Chat/character repository | 3 / 3 | `app.js:7400`, `app.js:7407`, `app.js:7426` | runtime/save through repository; durable or edit session | `chatSnapshot, commitChat, editCharacter` |
| `editingRoom` | unclear: dynamic access | 7 / 5 | `app.js:16437`, `app.js:16468`, `app.js:16469`, `app.js:16537` | undetermined; unclear | `review manually` |
| `editingWorld` | World Editor | 139 / 38 | `app.js:4878`, `app.js:16682`, `app.js:17017`, `app.js:17018` | IndexedDB/draft; durable or edit session | `worldSnapshot, commitPreparedTurn, editWorld` |
| `evolinkApiKey` | Settings/credential port | 9 / 3 | `app.js:2736`, `app.js:2805`, `app.js:14519` | SessionStorage; IDB opt-in only; tab/optionally durable | `getCredential, setCredential` |
| `falApiKey` | Settings/credential port | 14 / 4 | `app.js:2738`, `app.js:2809`, `app.js:14525`, `app.js:14838` | SessionStorage; IDB opt-in only; tab/optionally durable | `getCredential, setCredential` |
| `generatedChar` | UI/Builder-Session | 2 / 2 | `app.js:5290`, `app.js:5762` | no direct persistence; View-runtime | `viewSnapshot, dispatchUICommand` |
| `generatedWorld` | UI/Builder-Session | 4 / 2 | `app.js:5522`, `app.js:5794` | no direct persistence; View-runtime | `viewSnapshot, dispatchUICommand` |
| `globalSettings` | Settings/Labs-Repository | 358 / 138 | `app.js:823`, `app.js:837`, `app.js:838`, `app.js:851` | IndexedDB; durable | `settingsSnapshot, updateSettings` |
| `gptprotoApiKey` | Settings/credential port | 12 / 3 | `app.js:2735`, `app.js:2803`, `app.js:14516` | SessionStorage; IDB opt-in only; tab/optionally durable | `getCredential, setCredential` |
| `hordeApiKey` | Settings/credential port | 9 / 3 | `app.js:2743`, `app.js:2818`, `app.js:14538` | SessionStorage; IDB opt-in only; tab/optionally durable | `getCredential, setCredential` |
| `hotapiApiKey` | Settings/credential port | 10 / 4 | `app.js:2739`, `app.js:2811`, `app.js:14528`, `app.js:14865` | SessionStorage; IDB opt-in only; tab/optionally durable | `getCredential, setCredential` |
| `labsDiagnostics` | Settings/Labs-Repository | 4 / 3 | `app.js:2836`, `app.js:5838`, `app.js:5852` | IndexedDB (max. 100); dauerhaft | `settingsSnapshot, updateSettings` |
| `libFilter` | UI/Builder-Session | 12 / 4 | `app.js:6254`, `app.js:6259`, `app.js:6517`, `app.js:6525` | no direct persistence; View-runtime | `viewSnapshot, dispatchUICommand` |
| `nanogptApiKey` | Settings/credential port | 10 / 3 | `app.js:1028`, `app.js:2740`, `app.js:2813` | SessionStorage; IDB opt-in only; tab/optionally durable | `getCredential, setCredential` |
| `nvidiaApiKey` | Settings/credential port | 12 / 3 | `app.js:2741`, `app.js:2815`, `app.js:14532` | SessionStorage; IDB opt-in only; tab/optionally durable | `getCredential, setCredential` |
| `personas` | Persona repository | 37 / 6 | `app.js:2640`, `app.js:2751`, `app.js:2866`, `app.js:2930` | IndexedDB; durable | `listPersonas, selectPersona` |
| `regexScripts` | Settings/Labs-Repository | 8 / 3 | `app.js:2874`, `app.js:9342`, `app.js:14686` | IndexedDB; durable | `settingsSnapshot, updateSettings` |
| `rooms` | Room repository | 22 / 5 | `app.js:2643`, `app.js:2868`, `app.js:16511`, `app.js:16513` | IndexedDB; durable bzw. View | `listRooms, saveRoom` |
| `systemPresets` | Settings/Labs-Repository | 5 / 4 | `app.js:2696`, `app.js:2873`, `app.js:13995`, `app.js:17160` | IndexedDB; durable | `settingsSnapshot, updateSettings` |
| `theme` | Settings/Labs-Repository | 8 / 6 | `app.js:2604`, `app.js:2869`, `app.js:6226`, `app.js:6229` | IndexedDB; durable | `settingsSnapshot, updateSettings` |
| `videoWorlds` | Video-World repository | 4 / 2 | `app.js:2612`, `app.js:2887` | IndexedDB; durable | `videoSnapshot, saveVideoWorld` |
| `videoWorldSessions` | Video-World repository | 4 / 2 | `app.js:2613`, `app.js:2888` | IndexedDB; durable | `videoSnapshot, saveVideoWorld` |
| `view` | UI/Builder-Session | 22 / 1 | `app.js:6293` | no direct persistence; View-runtime | `viewSnapshot, dispatchUICommand` |
| `wavespeedApiKey` | Settings/credential port | 9 / 3 | `app.js:2737`, `app.js:2807`, `app.js:14522` | SessionStorage; IDB opt-in only; tab/optionally durable | `getCredential, setCredential` |
| `worldInstances` | World repository | 38 / 12 | `app.js:2611`, `app.js:2885`, `app.js:17221`, `app.js:17228` | IndexedDB shards + file mirror; durable or edit session | `worldSnapshot, commitPreparedTurn, editWorld` |
| `worldRecoverySnapshots` | World repository | 9 / 8 | `app.js:2877`, `app.js:2878`, `app.js:3315`, `app.js:3543` | IndexedDB/draft; durable or edit session | `worldSnapshot, commitPreparedTurn, editWorld` |
| `worlds` | World repository | 111 / 26 | `app.js:2657`, `app.js:2875`, `app.js:2954`, `app.js:2967` | IndexedDB/draft; durable or edit session | `worldSnapshot, commitPreparedTurn, editWorld` |

## Deep mutation, aliases and dynamic keys

The 83 bindings below are review points, not 83 confirmed mutations. Follow an alias through nested callbacks and asynchronous paths before cutting off legacy state access.

| Alias | State path | Binding | umgebende Funktion ab Line |
|---|---|---:|---:|
| `settings` | `state.globalSettings` | `app.js:779` | `app.js:778` |
| `settings` | `state.globalSettings` | `app.js:800` | `app.js:799` |
| `messages` | `state.chats.[dynamic]` | `app.js:2914` | `app.js:2712` |
| `liveInstance` | `state.worldInstances.[dynamic]` | `app.js:3527` | `app.js:3520` |
| `g` | `state.generatedChar` | `app.js:5329` | `app.js:5133` |
| `g` | `state.generatedWorld` | `app.js:5576` | `app.js:5133` |
| `current` | `state.editingWorld` | `app.js:5577` | `app.js:5133` |
| `g` | `state.generatedWorld` | `app.js:5604` | `app.js:5133` |
| `current` | `state.editingWorld` | `app.js:5605` | `app.js:5133` |
| `previous` | `state.globalSettings.pip` | `app.js:5884` | `app.js:5844` |
| `previousView` | `state.view` | `app.js:6290` | `app.js:6289` |
| `config` | `state.editingChar.chatHud` | `app.js:6673` | `app.js:6670` |
| `meter` | `state.editingChar.chatHud.meters.[dynamic]` | `app.js:6694` | `app.js:6670` |
| `c` | `state.editingChar` | `app.js:7266` | `app.js:7265` |
| `entry` | `state.editingChar.lorebook.[dynamic]` | `app.js:7394` | `app.js:7393` |
| `c` | `state.editingChar` | `app.js:7541` | `app.js:7540` |
| `continuity` | `state.chatContinuities.[dynamic]` | `app.js:7716` | `app.js:7709` |
| `currentSessId` | `state.activeSessionId.[dynamic]` | `app.js:8401` | `app.js:8343` |
| `sessionId` | `state.activeSessionId.[dynamic]` | `app.js:8509` | `app.js:8490` |
| `provider` | `state.globalSettings.ttsProvider` | `app.js:15066` | `app.js:14483` |
| `previous` | `state.globalSettings.ttsProvider` | `app.js:15109` | `app.js:14483` |
| `previous` | `state.globalSettings.mingModel` | `app.js:15123` | `app.js:14483` |
| `r` | `state.editingRoom` | `app.js:16476` | `app.js:16412` |
| `r` | `state.editingRoom` | `app.js:16543` | `app.js:16533` |
| `world` | `state.editingWorld` | `app.js:16796` | `app.js:16787` |
| `world` | `state.editingWorld` | `app.js:16841` | `app.js:16787` |
| `sourceWorld` | `state.editingWorld` | `app.js:16914` | `app.js:16787` |
| `world` | `state.editingWorld` | `app.js:16988` | `app.js:16787` |
| `world` | `state.editingWorld` | `app.js:17022` | `app.js:16787` |
| `world` | `state.editingWorld` | `app.js:17031` | `app.js:16787` |
| `world` | `state.editingWorld` | `app.js:17038` | `app.js:16787` |
| `world` | `state.editingWorld` | `app.js:17049` | `app.js:16787` |
| `world` | `state.editingWorld` | `app.js:17062` | `app.js:16787` |
| `w` | `state.editingWorld` | `app.js:17578` | `app.js:17567` |
| `w` | `state.editingWorld` | `app.js:17681` | `app.js:17680` |
| `deletedWorldId` | `state.editingWorld.id` | `app.js:17807` | `app.js:17803` |
| `deletedWorldName` | `state.editingWorld.name` | `app.js:17808` | `app.js:17803` |
| `world` | `state.editingWorld` | `app.js:17897` | `app.js:17896` |
| `world` | `state.editingWorld` | `app.js:18859` | `app.js:18856` |
| `liveWorld` | `state.editingWorld` | `app.js:18901` | `app.js:18868` |
| `world` | `state.editingWorld` | `app.js:18919` | `app.js:18918` |
| `world` | `state.editingWorld` | `app.js:19427` | `app.js:19426` |
| `world` | `state.editingWorld` | `app.js:19454` | `app.js:19453` |
| `world` | `state.editingWorld` | `app.js:19992` | `app.js:19991` |
| `world` | `state.editingWorld` | `app.js:20221` | `app.js:20220` |
| `w` | `state.editingWorld` | `app.js:21069` | `app.js:21068` |
| `world` | `state.editingWorld` | `app.js:22158` | `app.js:22157` |
| `world` | `state.editingWorld` | `app.js:22372` | `app.js:22371` |
| `world` | `state.editingWorld` | `app.js:23238` | `app.js:23237` |
| `world` | `state.editingWorld` | `app.js:23257` | `app.js:23256` |
| `world` | `state.editingWorld` | `app.js:23486` | `app.js:23485` |
| `world` | `state.editingWorld` | `app.js:23519` | `app.js:23518` |
| `world` | `state.editingWorld` | `app.js:23780` | `app.js:23779` |
| `world` | `state.editingWorld` | `app.js:23798` | `app.js:23797` |
| `world` | `state.editingWorld` | `app.js:23829` | `app.js:23828` |
| `world` | `state.editingWorld` | `app.js:23860` | `app.js:23859` |
| `world` | `state.editingWorld` | `app.js:24045` | `app.js:24043` |
| `world` | `state.editingWorld` | `app.js:24098` | `app.js:24097` |
| `w` | `state.editingWorld` | `app.js:24181` | `app.js:24180` |
| `world` | `state.editingWorld` | `app.js:24249` | `app.js:24248` |
| `world` | `state.editingWorld` | `app.js:24264` | `app.js:24263` |
| `w` | `state.editingWorld` | `app.js:24620` | `app.js:24619` |
| `backupWorldId` | `state.activeWorldId` | `app.js:26976` | `app.js:26913` |
| `inst` | `state.worldInstances.[dynamic]` | `app.js:27484` | `app.js:26913` |
| `inst` | `state.worldInstances.[dynamic]` | `app.js:27763` | `app.js:27762` |
| `inst` | `state.worldInstances.[dynamic]` | `app.js:27769` | `app.js:27768` |
| `inst` | `state.worldInstances.[dynamic]` | `app.js:29426` | `app.js:29424` |
| `inst` | `state.worldInstances.[dynamic]` | `app.js:30454` | `app.js:30452` |
| `provider` | `state.globalSettings.ttsProvider` | `app.js:31415` | `app.js:31414` |
| `provider` | `state.globalSettings.ttsProvider` | `app.js:31503` | `app.js:31502` |
| `world` | `state.editingWorld` | `app.js:48006` | `app.js:48005` |
| `world` | `state.editingWorld` | `app.js:49152` | `app.js:49151` |
| `world` | `state.editingWorld` | `app.js:49202` | `app.js:49201` |
| `world` | `state.editingWorld` | `app.js:49248` | `app.js:49247` |
| `world` | `state.editingWorld` | `app.js:49349` | `app.js:49348` |
| `world` | `state.editingWorld` | `app.js:50218` | `app.js:50217` |
| `world` | `state.editingWorld` | `app.js:51823` | `app.js:51822` |
| `world` | `state.editingWorld` | `app.js:52146` | `app.js:52145` |
| `store` | `state.companionTimelines.[dynamic]` | `app.js:56607` | `app.js:56604` |
| `store` | `state.companionTimelines.[dynamic]` | `app.js:57170` | `app.js:57148` |
| `previousEditing` | `state.editingCompanionId` | `app.js:57194` | `app.js:57176` |
| `sessions` | `state.companionTimelines.[dynamic].sessions` | `app.js:57196` | `app.js:57176` |
| `settings` | `state.globalSettings` | `app.js:60200` | `app.js:60191` |

## Competing writers and lifetime

- `state.worldInstances` is touched by Turn, Editor/Import, Tick, Save/Restore and the file mirror. A World repository must own persistent writes and the versioned `commitPreparedTurn` boundary (`app.js:3520-3549`).
- `state.companions` and `companionTimelines` are read or changed by Studio, Conversation, Agency, photo/audio and the VH2 Bridge (`app.js:56366-56821`, `57247-58731`). Browser ownership and VH2 service ownership require explicit DTOs.
- `state.globalSettings` and credentials are shared by views, providers and background services; credential lifetime is tab-scoped or explicitly durable (`app.js:2729-2823`, `3424-3437`).
- `view`, `libFilter`, `editing*` and `generated*` are mostly view/draft state. Persist only keys that the current snapshot actually writes (`app.js:3423-3456`).
- `worldTurnInProgress`, `worldTurnPersistenceFence`, `worldSave*`, `generationController` and `activeCompanionCall` live outside `state` and have different lifecycle owners (`GLOBAL_STATE.md`, `LIFECYCLE_CONTRACTS.md`).

## Static limits

Alias resolution across functions and asynchronous callbacks is incomplete without runtime instrumentation. Each migration package must observe state identity, commits and events in isolated fixtures. The 266 top-level bindings remain catalogued in `GLOBAL_STATE.md`.
