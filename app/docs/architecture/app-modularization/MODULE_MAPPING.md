# Function-to-module mapping — Phase 0.2

All 8,156 original function nodes and 14 load-time entries remain in `FUNCTION_INVENTORY.csv`. `Origin position` preserves their baseline location and `Position` records the current location. The Phase 3 register marked 26 compatibility adapters and had 8,211 rows; Phase 4 additions are recorded in the live CSV. `Phase 0 target` is the original 45-target proposal; `Phase 0.1 target` preserves the 90-target refinement; `Proposed target` is the current product-boundary assignment. `Migration status` distinguishes planned, extracted, replaced and implemented entries. A target path is still a proposal unless its package passes the acceptance gate.

Phase 4 has implemented `chat/library/library-ui.js` for `setupLibraryFilters` and `renderLibrary`, `chat/personas/personas.js` for the five Persona top-level functions, `chat/rooms/rooms.js` for four room configuration/library functions, `chat/application/sessions.js` for four Chat session lifecycle functions, and `chat/presets/preset-model.js` for five preset catalog/ordering/sampling functions. Their nested callbacks moved with the parent implementations. The original callable names remain adapters in `app.js`; the inventory records the current module positions and preserves original positions and historical target columns. The earlier assignment of `setupLibraryFilters` to `ui/theme.js` was corrected to Chat library ownership. Conversation view wiring, character/preset editing, Group speaker/message orchestration and other Chat, transfer and settings targets remain proposals until their own packages pass.

The two new implemented Phase 4 paths for sessions and the preset model bring the live `Proposed target` path count to 103. The 100-row Phase 2 aggregate table below is historical; the live CSV records current locations and targets.

Phase 1 implements five of the 98 targets: `infrastructure/transfer/shape-validation.js`, `chat/transfer/validation.js`, `ui/formatting.js`, `chat/presentation/markdown.js` and `ui/context-controls.js`. Phase 2 adds the implemented `ui/notifications.js` target; the original 98-target proposal remains traceable in the table below. `validateLorebook` moved to shared shape validation because both Chat and Living Worlds call it; this corrects the Phase 0.2 Chat-only proposal. Remaining target paths are planned. Original source anchors in the representative column are historical; use the CSV `Position` field for current lines.

Phase 0.2 proposed targets: **98**. Phase 2 ownership decisions add `ui/dialogs.js` and `ui/notifications.js`, giving **100 effective target paths** in the refreshed table below. The increase from 90 reflects product ownership of World, Human, Chat, shared shape validation, presentation and accessibility. It is not a requirement to create every file at once.

Phase 3 adds one implemented effective path, `infrastructure/utilities/value-shapes.js`, for the original VH `isPlainObject` and app `safeJsonClone` implementations. The effective set is now **101 paths**; the table below remains the historical Phase 2 aggregate of 100 paths. `FUNCTION_INVENTORY.csv` records the two extracted original app nodes, the app clone adapter, the VH predicate adapter and the shared predicate implementation. Removing the clone body shifted 7,899 later `app.js` current positions by 12 lines; `Origin position`, callback names and historical target columns remain unchanged. Other suggested infrastructure paths remain proposals only.

Phase 2 implemented mapping: `showToast` has an authoritative implementation at `ui/notifications.js:6-16`, a timer callback at lines 11-14, and a legacy adapter at `app.js:15462-15464`. `dispose` at lines 18-24 is new. The historical `ui/feedback.js` target remains in the table for its other responsibilities; notification rendering is now separately owned. The current effective target set is 100 paths. The original `Phase 0 target` and `Phase 0.1 target` columns are unchanged.

`showConfirmModal` now has its authoritative implementation at `ui/dialogs.js:6-30` and a legacy adapter at `app.js:15782-15784`. Its original OK and Cancel callbacks map to `ui/dialogs.js:20-26`; `dispose` at lines 32-38 is new. The proposed `ui/dialogs.js` target is now implemented. The effective target set remains 100 paths.

`applyGlobalStyles` and `applyTheme` now delegate from `app.js:5990-5992` and `app.js:6003-6005` to `ui/theme.js:4-33`. The default theme object and settings editor stay in `app.js`; the module receives narrow value ports. The proposed `ui/theme.js` target is now implemented. The effective target set remains 100 paths.

`formatMessageContent` now delegates from `app.js:8588-8594` to the existing `chat/presentation/markdown.js:56-92`; its active-character lookup remains a narrow callback in the adapter. This reuses the already implemented Chat Markdown module and does not add a `chat/presentation/messages-ui.js` file. The proposed file remains a potential future split only if the presentation module grows beyond a cohesive size; no current need was found.

`enhanceAccessibility`, `getVisibleDialog` and `setupAccessibility` now delegate from `app.js:8579-8581` to `ui/accessibility.js:6-137`. Fourteen nested original functions/callbacks have current module locations in the inventory; `dispose` at lines 139-148 is new. The former app-level observer and focus variables have become private per-document binding state in the module. The proposed `ui/accessibility.js` target is now implemented.

| Proposed target | Function nodes | Load-time entries | Representative existing function |
|---|---:|---:|---|
| `app.js` | 30 | 2 | `schedulePostStartupWork` (`app.js:5953-5973`) |
| `chat/application/chat-controller.js` | 43 | 0 | `setupChatLogic` (`app.js:8343-8488`) |
| `chat/application/chat-ui.js` | 24 | 0 | `chatHudId` (`app.js:6539-6542`) |
| `chat/application/media.js` | 54 | 0 | `chatInteractionKey` (`app.js:7922-7924`) |
| `chat/characters/editor-ui.js` | 78 | 5 | `setupStudioTabs` (`app.js:6705-6721`) |
| `chat/context/context.js` | 116 | 0 | `getAllPresets` (`app.js:1672-1676`) |
| `chat/library/library-ui.js` | 19 | 0 | `renderLibrary` (`app.js:6406-6535`) |
| `chat/memory/chat-memory.js` | 42 | 0 | `newChatMemoryId` (`app.js:7645-7648`) |
| `chat/personas/personas.js` | 30 | 0 | `normalizePersona` (`app.js:16194-16208`) |
| `chat/presentation/markdown.js` | 10 | 0 | `parseHordeMarkdown` (`app.js:8890-8925`) |
| `chat/presentation/messages-ui.js` | 19 | 0 | `formatMessageContent` (`app.js:8939-8974`) |
| `chat/rooms/rooms.js` | 28 | 0 | `setupRoomsLogic` (`app.js:16412-16531`) |
| `chat/transfer/validation.js` | 24 | 0 | `validateCharacterData` (`app.js:1873-1927`) |
| `core/settings/settings-ui.js` | 139 | 0 | `activateSettingsSection` (`app.js:14285-14305`) |
| `core/transfer/archive.js` | 28 | 0 | `exportNexus` (`app.js:13884-13893`) |
| `core/transfer/workspace-validation.js` | 32 | 0 | `validateBackupData` (`app.js:2277-2489`) |
| `infrastructure/ai/provider-client.js` | 91 | 0 | `isLocalProvider` (`app.js:618-620`) |
| `infrastructure/ai/vector-memory.js` | 29 | 1 | `namespace` (`app.js:392-397`) |
| `infrastructure/persistence.js` | 128 | 2 | `compressWorldShard` (`app.js:20-25`) |
| `infrastructure/transfer/shape-validation.js` | 7 | 0 | `requirePlainObject` (`app.js:1842-1844`) |
| `multiplayer/application/app-adapter.js` | 75 | 0 | `multiplayerSources` (`app.js:25179-25196`) |
| `ui/accessibility.js` | 21 | 0 | `enhanceAccessibility` (`app.js:8763-8833`) |
| `ui/context-controls.js` | 9 | 0 | `updateContextSliderUI` (`app.js:6073-6101`) |
| `ui/event-bindings.js` | 31 | 1 | `<callback:document.addEventListener@4606>` (`app.js:4606-4614`) |
| `ui/dialogs.js` | 5 | 0 | `showConfirmModal` (implemented Phase 2) |
| `ui/notifications.js` | 4 | 0 | `showToast` (implemented Phase 2) |
| `ui/feedback.js` | 48 | 2 | `window.onerror` (`app.js:3744-3753`) |
| `ui/formatting.js` | 6 | 0 | `escapeHTML` (`app.js:8727-8731`) |
| `ui/navigation.js` | 16 | 0 | `setupNavigation` (`app.js:6265-6287`) |
| `ui/theme.js` | 18 | 0 | `applyGlobalStyles` (`app.js:6130-6135`) |
| `video-worlds/application/video-generation.js` | 39 | 0 | `normalizedVideoProviderId` (`app.js:1118-1120`) |
| `virtual_humans/engine/companion-agency.js` | 140 | 0 | `companionMediaFingerprint` (`app.js:54140-54150`) |
| `virtual_humans/engine/companion-context.js` | 120 | 0 | `companionMoodDescription` (`app.js:54843-54849`) |
| `virtual_humans/engine/companion-conversation.js` | 33 | 0 | `sendCompanionMessage` (`app.js:58297-58724`) |
| `virtual_humans/engine/companion-memory.js` | 9 | 0 | `upsertCompanionMemory` (`app.js:54750-54777`) |
| `virtual_humans/engine/companion-model.js` | 75 | 0 | `normalizeCompanionEmbodimentProfile` (`app.js:53187-53189`) |
| `virtual_humans/engine/companion-tool-contract.js` | 32 | 0 | `<callback:COMPANION_EMOTIONS.map@55611>` (`app.js:55611-55611`) |
| `virtual_humans/engine/companion-turn.js` | 69 | 0 | `splitCompanionReplyIntoBubbles` (`app.js:57254-57279`) |
| `virtual_humans/frontend/companion-always-on.js` | 55 | 0 | `companionAlwaysOnClientId` (`app.js:67894-67900`) |
| `virtual_humans/frontend/companion-audio.js` | 81 | 0 | `companionTTSModelFallback` (`app.js:60472-60477`) |
| `virtual_humans/frontend/companion-builder.js` | 77 | 0 | `companionBuilderSystemPrompt` (`app.js:63954-64044`) |
| `virtual_humans/frontend/companion-calls.js` | 16 | 0 | `appendCompanionCallLine` (`app.js:68591-68598`) |
| `virtual_humans/frontend/companion-composer.js` | 16 | 0 | `setupCompanionComposer` (`app.js:68466-68583`) |
| `virtual_humans/frontend/companion-image-provider.js` | 59 | 0 | `gptProtoImageReferenceProfile` (`app.js:58801-58827`) |
| `virtual_humans/frontend/companion-library.js` | 115 | 0 | `companionInitials` (`app.js:61244-61246`) |
| `virtual_humans/frontend/companion-media-jobs.js` | 61 | 0 | `applyCompanionSocialPostCommit` (`app.js:57895-57939`) |
| `virtual_humans/frontend/companion-model-settings.js` | 115 | 0 | `companionModelSupportsReasoning` (`app.js:62947-62952`) |
| `virtual_humans/frontend/companion-photo-service.js` | 160 | 0 | `companionPhotoLocationReference` (`app.js:59379-59391`) |
| `virtual_humans/frontend/companion-social.js` | 125 | 0 | `companionSocialPanelKey` (`app.js:66122-66125`) |
| `virtual_humans/frontend/companion-storage.js` | 55 | 0 | `captureCompanionRuntime` (`app.js:56368-56391`) |
| `virtual_humans/frontend/companion-studio-controller.js` | 119 | 0 | `setupCompanionsLogic` (`app.js:64618-65480`) |
| `virtual_humans/frontend/companion-studio.js` | 106 | 0 | `openCompanionStudio` (`app.js:62067-62072`) |
| `virtual_humans/frontend/companion-thread.js` | 169 | 0 | `companionExperiencePreset` (`app.js:65484-65492`) |
| `virtual_humans/frontend/companion-transfer.js` | 49 | 0 | `blobToDataUrl` (`app.js:56857-56871`) |
| `virtual_humans/transfer/validation.js` | 15 | 0 | `validateCompanionData` (`app.js:1929-1965`) |
| `worlds/application/architect.js` | 176 | 0 | `normalizeBuilderEntityLocations` (`app.js:1781-1796`) |
| `worlds/application/calibration-ui.js` | 87 | 0 | `wireCalibrationControls` (`app.js:51539-51661`) |
| `worlds/application/calibration.js` | 272 | 0 | `estimateWorldPromptTokens` (`app.js:49441-49469`) |
| `worlds/application/director-ui.js` | 149 | 0 | `resetWorldInsightFilters` (`app.js:25728-25738`) |
| `worlds/application/economy.js` | 35 | 0 | `normalizeShopStock` (`app.js:44147-44160`) |
| `worlds/application/editor/controller.js` | 160 | 1 | `setupWorldsLogic` (`app.js:16666-16679`) |
| `worlds/application/editor/definition.js` | 125 | 0 | `validateWorldPathways` (`app.js:5092-5131`) |
| `worlds/application/editor/entities-ui.js` | 189 | 0 | `addWorldEntity` (`app.js:21008-21034`) |
| `worlds/application/editor/locations-ui.js` | 272 | 0 | `ensureWorldDirectoryState` (`app.js:19559-19565`) |
| `worlds/application/editor/lore-ui.js` | 76 | 0 | `ensureWorldLoreModules` (`app.js:23725-23741`) |
| `worlds/application/editor/map-ui.js` | 116 | 0 | `formatWorldMapType` (`app.js:21100-21110`) |
| `worlds/application/editor/migration-ui.js` | 11 | 0 | `downloadLegacyWorldBackup` (`app.js:51382-51400`) |
| `worlds/application/editor/rules-ui.js` | 92 | 0 | `addWorldStat` (`app.js:24180-24191`) |
| `worlds/application/editor/society-ui.js` | 112 | 0 | `factionRelationLabel` (`app.js:23227-23235`) |
| `worlds/application/file-bridge.js` | 17 | 0 | `livingWorldFileServiceAvailable` (`app.js:3175-3187`) |
| `worlds/application/history.js` | 81 | 0 | `worldDebugEnabled` (`app.js:26189-26192`) |
| `worlds/application/ledger.js` | 52 | 0 | `normalizeWorldLedgerEntry` (`app.js:13367-13378`) |
| `worlds/application/memory/episodic.js` | 74 | 0 | `redactPrivateWhispers` (`app.js:52320-52354`) |
| `worlds/application/messages-ui.js` | 44 | 0 | `renderWorldPlayerMessageHtml` (`app.js:31555-31567`) |
| `worlds/application/npc-simulation.js` | 95 | 0 | `isNpcPinned` (`app.js:44116-44118`) |
| `worlds/application/persistence.js` | 40 | 0 | `worldPersistenceManifest` (`app.js:1773-1779`) |
| `worlds/application/play-ui.js` | 186 | 0 | `setupWorldPlayLogic` (`app.js:26913-27640`) |
| `worlds/application/quests.js` | 64 | 0 | `questTextKey` (`app.js:28893-28895`) |
| `worlds/application/rules/check-ui.js` | 30 | 0 | `openWorldCheckModal` (`app.js:24821-24857`) |
| `worlds/application/rules/runtime-config.js` | 104 | 0 | `rollSecureDie` (`app.js:24811-24819`) |
| `worlds/application/session-controller.js` | 135 | 0 | `correctWorldState` (`app.js:24859-24897`) |
| `worlds/application/session-state.js` | 151 | 0 | `removeWorldTimelineOwnedContent` (`app.js:27642-27659`) |
| `worlds/application/society.js` | 242 | 0 | `normalizeWorldRelationship` (`app.js:44357-44366`) |
| `worlds/application/speech-ui.js` | 60 | 0 | `worldSpeakerAliases` (`app.js:31128-31146`) |
| `worlds/application/starter-worlds.js` | 27 | 0 | `createThronefallSandboxWorld` (`app.js:3782-3953`) |
| `worlds/application/state-projection.js` | 64 | 0 | `getLocationRef` (`app.js:43372-43389`) |
| `worlds/application/transfer/validation.js` | 30 | 0 | `validateWorldData` (`app.js:2061-2273`) |
| `worlds/application/travel.js` | 144 | 0 | `createWorldLocationRecord` (`app.js:17864-17880`) |
| `worlds/application/turn/commit.js` | 206 | 0 | `applyWorldEntityPatches` (`app.js:11974-12006`) |
| `worlds/application/turn/context-adapter.js` | 190 | 0 | `resolveWorldActorId` (`app.js:10513-10518`) |
| `worlds/application/turn/controller.js` | 101 | 0 | `worldContinuationMessages` (`app.js:1452-1467`) |
| `worlds/application/turn/intent-direct.js` | 233 | 0 | `worldDraggedCompanionIntent` (`app.js:32897-32912`) |
| `worlds/application/turn/intent-model.js` | 81 | 0 | `interpretWorldAction` (`app.js:34663-35453`) |
| `worlds/application/turn/model-transport.js` | 53 | 0 | `extractInlineWorldStatePayload` (`app.js:10392-10442`) |
| `worlds/application/turn/narration-guard.js` | 235 | 0 | `scrubNarrativeArtifacts` (`app.js:12433-12481`) |
| `worlds/application/turn/receipt-validation.js` | 132 | 0 | `recoverActorScopedWorldAttempt` (`app.js:10794-10812`) |
| `worlds/application/turn/recovery.js` | 135 | 0 | `<callback:receiptValidationFeedback.slice().map@39545>` (`app.js:39545-39547`) |
| `worlds/application/weather.js` | 3 | 0 | `getWorldWeather` (`app.js:43820-43840`) |
| `worlds/application/world-agent.js` | 167 | 0 | `normalizeWorldAgentConfig` (`app.js:47116-47124`) |
| `worlds/application/world-media.js` | 32 | 0 | `normalizeWorldPresentation` (`app.js:4450-4479`) |

The load-time `state` object stays in `app.js` as a **temporary compatibility host** while product repositories take ownership of its subtrees; the future Shell does not own mutable product state. The `init().catch(...)` load-time call also belongs to the Shell (`app.js:43363-43368`).

## Reading the inventory

Nested functions can have a proposed owner different from their still-monolithic parent. That is a planned split, not an implemented extraction. The CSV retains origin positions until the relevant package moves them; a package then records new file/line positions and the old location in a dedicated origin column. Dynamic calls and mutable aliases require package-level review. Product contracts and permitted cross-product edges are in `PRODUCT_BOUNDARIES.md`.
