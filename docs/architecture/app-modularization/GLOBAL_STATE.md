# Global variables and state ownership

Phase 0 baseline: `app.js` declares **266 top-level variables** and **1,397 top-level functions**. The `state` root begins at `app.js:1547` and mixes Chat, Worlds, Video Worlds, Human, settings and UI state. The original snapshot is assembled at `app.js:3412`. The table below counts direct AST references in function bodies; a zero write count does not prove that nested objects are immutable. The deeper analysis of 47 `state` roots, 83 aliases, 1,943 direct property occurrences and 439 direct writes is in `STATE_OWNERSHIP.md`.

Phase 1 leaves the persistent `state` root untouched. `isPlainObject` from the existing VH simulation script is passed explicitly to shared shape validation (`app.js:1842-1860`); `safeJsonClone` is passed to the Chat validation factory (`app.js:1862-1981`). The runtime model catalog `openRouterModels` remains in `app.js:4542` and is passed as a current value to context controls (`app.js:5986-5988`). The context module owns only its listener `WeakMap` (`ui/context-controls.js:60-83`). Counts in this document remain Phase 0 measurements.

## State model and ownership

| State group | Definition | Readers/writers | Lifetime and proposed owner |
|---|---|---|---|
| `state.*` | [`app.js:1547`](../../../app.js#L1547) | 761 direct function readers; many property writers | partly IndexedDB and partly UI runtime; future product stores and explicit commit APIs |
| `HordeDB` | [`app.js:51`](../../../app.js#L51) | 43 direct function readers | IndexedDB connection, revision and conflict state; `infrastructure/persistence.js` |
| `worldTurnInProgress`, `worldMutationInProgress`, `worldTurnPersistenceFence` | [`app.js:606`](../../../app.js#L606), [`app.js:610`](../../../app.js#L610), [`app.js:611`](../../../app.js#L611) | World controller and storage paths | runtime only; a World Turn coordinator |
| `worldSave*`, `saveState*`, `persistedWorldInstanceIds` | [`app.js:3164`](../../../app.js#L3164), [`app.js:3588`](../../../app.js#L3588), [`app.js:18`](../../../app.js#L18) | Save/migration paths | runtime only; persistence queue |
| `generationController`, `worldGenController` | [`app.js:604`](../../../app.js#L604), [`app.js:1545`](../../../app.js#L1545) | Chat/World cancellation | runtime only; separate Turn controllers |
| `worldLoadWarnings`, `lastPersistedWorldManifests` | [`app.js:1670`](../../../app.js#L1670), [`app.js:1669`](../../../app.js#L1669) | Load/backup logic | runtime metadata; World repository |
| `activeCompanionCall`, Companion UI states | [`app.js:68587`](../../../app.js#L68587), [`app.js:61242`](../../../app.js#L61242) | Human call/UI paths | runtime only; Human UI/calls |

## Complete top-level variable register

Every syntactically top-level variable in the baseline is listed. Local variables are captured per function in `FUNCTION_INVENTORY.csv`; they are not independent global state. Direct read/write counts are static lower bounds.

| Name | Type | Definition | Readers | direct writers | Reading domains | Writing domains |
|---|---|---:|---:|---:|---|---|
| `DB_NAME` | `const` | [`app.js:4`](../../../app.js#L4) | 2 | 0 | Persistence, Settings |  |
| `DB_VERSION` | `const` | [`app.js:7`](../../../app.js#L7) | 1 | 0 | Persistence |  |
| `STORE_NAME` | `const` | [`app.js:8`](../../../app.js#L8) | 8 | 0 | Persistence |  |
| `WORLD_SHARD_FORMAT` | `const` | [`app.js:9`](../../../app.js#L9) | 2 | 0 | Persistence |  |
| `SETTINGS_MIRROR_KEY` | `const` | [`app.js:10`](../../../app.js#L10) | 2 | 0 | Persistence |  |
| `HORDE_STUDIO_VERSION` | `const` | [`app.js:13`](../../../app.js#L13) | 2 | 0 | UI and feedback |  |
| `HORDE_STUDIO_RELEASED_AT` | `const` | [`app.js:14`](../../../app.js#L14) | 1 | 0 | UI and feedback |  |
| `HORDE_STUDIO_RELEASE_API` | `const` | [`app.js:15`](../../../app.js#L15) | 1 | 0 | UI and feedback |  |
| `HORDE_STUDIO_RELEASES_URL` | `const` | [`app.js:16`](../../../app.js#L16) | 2 | 0 | UI and feedback |  |
| `worldMediaDirty` | `let` | [`app.js:17`](../../../app.js#L17) | 15 | 15 | Loading and migration, World Persistence, World media, Settings | Loading and migration, World Persistence, World media, Settings |
| `persistedWorldInstanceIds` | `let` | [`app.js:18`](../../../app.js#L18) | 6 | 4 | World Persistence | World Persistence |
| `HordeDB` | `const` | [`app.js:51`](../../../app.js#L51) | 43 | 0 | Memory, Media and video, Import validation, Loading and migration |  |
| `HordeVectorMemory` | `const` | [`app.js:383`](../../../app.js#L383) | 19 | 0 | Loading and migration, Application Core, Character Studio, Memory |  |
| `generationController` | `let` | [`app.js:604`](../../../app.js#L604) | 20 | 2 | Character Studio, Chat media, Chat, Presentation | Chat media, Prompt and context |
| `chatTurnInProgress` | `let` | [`app.js:605`](../../../app.js#L605) | 11 | 1 | Character Studio, Chat, Presentation, Prompt and context | Prompt and context |
| `worldTurnInProgress` | `let` | [`app.js:606`](../../../app.js#L606) | 33 | 1 | Settings, World Editor, World Play and Engine, World Agent | World Play and Engine |
| `worldPendingTurnUI` | `let` | [`app.js:607`](../../../app.js#L607) | 3 | 2 | World Play and Engine | World Play and Engine |
| `WORLD_PLAYER_INPUT_FIDELITY` | `const` | [`app.js:608`](../../../app.js#L608) | 1 | 0 | World Play and Engine |  |
| `WORLD_PLAYER_INPUT_NOTATION` | `const` | [`app.js:609`](../../../app.js#L609) | 1 | 0 | World Play and Engine |  |
| `worldMutationInProgress` | `let` | [`app.js:610`](../../../app.js#L610) | 28 | 5 | Settings, World Editor, World Play and Engine, World Agent | World Play and Engine, World Agent |
| `worldTurnPersistenceFence` | `let` | [`app.js:611`](../../../app.js#L611) | 4 | 1 | World Persistence, World Play and Engine | World Play and Engine |
| `lastPresetContextWarningKey` | `let` | [`app.js:612`](../../../app.js#L612) | 0 | 0 |  |  |
| `HORDE_MCP_BRIDGE_DEFAULT` | `const` | [`app.js:647`](../../../app.js#L647) | 4 | 0 | AI providers, Loading and migration, Settings |  |
| `HORDE_MCP_PROVIDERS` | `const` | [`app.js:648`](../../../app.js#L648) | 6 | 0 | Settings, Virtual Humans Photos, Virtual Humans Studio |  |
| `TEXT_PROVIDER_IDS` | `const` | [`app.js:936`](../../../app.js#L936) | 5 | 0 | AI providers, Settings, Virtual Humans Data Model, Virtual Humans Studio |  |
| `VIDEO_PROVIDER_IDS` | `const` | [`app.js:1077`](../../../app.js#L1077) | 1 | 0 | Media and video |  |
| `VIDEO_MODEL_FALLBACKS` | `const` | [`app.js:1078`](../../../app.js#L1078) | 2 | 0 | Media and video, Virtual Humans Chat |  |
| `videoModelCatalogCache` | `const` | [`app.js:1115`](../../../app.js#L1115) | 1 | 0 | Media and video |  |
| `companionVideoObjectUrls` | `const` | [`app.js:1116`](../../../app.js#L1116) | 1 | 0 | Media and video |  |
| `worldGenController` | `let` | [`app.js:1545`](../../../app.js#L1545) | 2 | 1 | World Play and Engine | World Play and Engine |
| `state` | `let` | [`app.js:1547`](../../../app.js#L1547) | 761 | 0 | Memory, AI providers, Media and video, World Turn and AI |  |
| `lastPersistedWorldManifests` | `let` | [`app.js:1669`](../../../app.js#L1669) | 6 | 5 | Loading and migration, World Persistence, World Editor | Loading and migration, World Persistence, World Editor |
| `worldLoadWarnings` | `const` | [`app.js:1670`](../../../app.js#L1670) | 3 | 0 | Loading and migration, World Editor |  |
| `VH2_FULL_BACKUP_CHECKPOINT_MIME` | `const` | [`app.js:2275`](../../../app.js#L2275) | 2 | 0 | Import validation, Settings |  |
| `VH2_FULL_BACKUP_CHECKPOINT_LIMIT` | `const` | [`app.js:2276`](../../../app.js#L2276) | 2 | 0 | Import validation, Settings |  |
| `saveStateInFlight` | `let` | [`app.js:3159`](../../../app.js#L3159) | 9 | 1 | Living World file Bridge, World Persistence, Persistence, Settings | Persistence |
| `saveStateQueued` | `let` | [`app.js:3160`](../../../app.js#L3160) | 3 | 2 | Persistence, Settings | Persistence |
| `saveStateAllWorldInstancesQueued` | `let` | [`app.js:3161`](../../../app.js#L3161) | 2 | 2 | Persistence | Persistence |
| `saveStateReplaceWorldLibraryQueued` | `let` | [`app.js:3162`](../../../app.js#L3162) | 2 | 2 | Persistence | Persistence |
| `saveStateAssetRecordsQueued` | `let` | [`app.js:3163`](../../../app.js#L3163) | 2 | 1 | Persistence | Persistence |
| `worldSaveInFlight` | `let` | [`app.js:3164`](../../../app.js#L3164) | 7 | 1 | Living World file Bridge, World Persistence, Settings, World Editor | World Persistence |
| `worldSaveQueued` | `let` | [`app.js:3165`](../../../app.js#L3165) | 3 | 2 | World Persistence, Settings | World Persistence |
| `worldSaveActiveRequested` | `let` | [`app.js:3166`](../../../app.js#L3166) | 2 | 2 | World Persistence | World Persistence |
| `worldSaveRequestedIds` | `let` | [`app.js:3167`](../../../app.js#L3167) | 3 | 1 | World Persistence | World Persistence |
| `worldMigrationDeferred` | `let` | [`app.js:3168`](../../../app.js#L3168) | 3 | 2 | World Persistence | World Persistence |
| `worldMigrationNoticeShown` | `let` | [`app.js:3169`](../../../app.js#L3169) | 1 | 1 | World Persistence | World Persistence |
| `livingWorldFileService` | `let` | [`app.js:3170`](../../../app.js#L3170) | 1 | 1 | Living World file Bridge | Living World file Bridge |
| `livingWorldFileCheckedAt` | `let` | [`app.js:3171`](../../../app.js#L3171) | 1 | 1 | Living World file Bridge | Living World file Bridge |
| `livingWorldFileWrites` | `const` | [`app.js:3172`](../../../app.js#L3172) | 1 | 0 | Living World file Bridge |  |
| `livingWorldFileWarningAt` | `let` | [`app.js:3173`](../../../app.js#L3173) | 1 | 1 | Living World file Bridge | Living World file Bridge |
| `virtualHumanSaveInFlight` | `let` | [`app.js:3277`](../../../app.js#L3277) | 4 | 1 | Persistence, Settings | Persistence |
| `virtualHumanSaveScope` | `let` | [`app.js:3278`](../../../app.js#L3278) | 3 | 2 | Persistence, Settings | Persistence |
| `pendingWorldSnapshotBackups` | `const` | [`app.js:3281`](../../../app.js#L3281) | 5 | 0 | World Persistence, World Editor, World Play and Engine |  |
| `_lastErrorToast` | `let` | [`app.js:3743`](../../../app.js#L3743) | 1 | 1 | UI and feedback | UI and feedback |
| `STARTER_CHARACTERS` | `const` | [`app.js:3760`](../../../app.js#L3760) | 1 | 0 | Loading and migration |  |
| `STARTER_WORLDS` | `const` | [`app.js:4240`](../../../app.js#L4240) | 2 | 0 | Loading and migration |  |
| `LEGACY_PINNED_STARTER_CHARACTER_MODELS` | `const` | [`app.js:4351`](../../../app.js#L4351) | 1 | 0 | Characters |  |
| `LEGACY_PINNED_STARTER_WORLD_MODELS` | `const` | [`app.js:4355`](../../../app.js#L4355) | 1 | 0 | Characters |  |
| `WORLD_MEDIA_SCHEMA_VERSION` | `const` | [`app.js:4446`](../../../app.js#L4446) | 1 | 0 | World Editor |  |
| `WORLD_MEDIA_ASSET_LIMIT` | `const` | [`app.js:4447`](../../../app.js#L4447) | 3 | 0 | Import validation, World media |  |
| `WORLD_MEDIA_ASSET_BYTES_LIMIT` | `const` | [`app.js:4448`](../../../app.js#L4448) | 2 | 0 | Import validation, World media |  |
| `views` | `const` | [`app.js:4582`](../../../app.js#L4582) | 2 | 0 | Navigation |  |
| `navBtns` | `const` | [`app.js:4602`](../../../app.js#L4602) | 2 | 0 | Navigation |  |
| `charGrid` | `const` | [`app.js:4603`](../../../app.js#L4603) | 2 | 0 | Chat Library |  |
| `openRouterModels` | `let` | [`app.js:4620`](../../../app.js#L4620) | 18 | 4 | AI providers, UI and events, UI context controls, Character Studio | AI providers, UI and events, Settings, World Editor |
| `modelCatalogSource` | `let` | [`app.js:4622`](../../../app.js#L4622) | 4 | 4 | AI providers, UI and events, Settings, World Editor | AI providers, UI and events, Settings, World Editor |
| `modelCatalogFetchedAt` | `let` | [`app.js:4623`](../../../app.js#L4623) | 2 | 1 | UI and events, World Architect | UI and events |
| `hordePrimaryStateLoaded` | `let` | [`app.js:5975`](../../../app.js#L5975) | 2 | 1 | Application Core, World State | Application Core |
| `THEME_DEFAULTS` | `const` | [`app.js:6137`](../../../app.js#L6137) | 4 | 0 | Loading and migration, UI context controls |  |
| `CHAT_MEMORY_VERSION` | `const` | [`app.js:7640`](../../../app.js#L7640) | 4 | 0 | Memory, Chat |  |
| `CHAT_MEMORY_TYPES` | `const` | [`app.js:7641`](../../../app.js#L7641) | 2 | 0 | Memory, World Editor |  |
| `CHAT_MEMORY_STATUSES` | `const` | [`app.js:7642`](../../../app.js#L7642) | 1 | 0 | Memory |  |
| `chatMemoryMigrationDirty` | `let` | [`app.js:7643`](../../../app.js#L7643) | 5 | 5 | Loading and migration, Memory | Loading and migration, Memory |
| `chatPendingAttachments` | `const` | [`app.js:7917`](../../../app.js#L7917) | 3 | 0 | Chat media, Prompt and context |  |
| `chatWebSearchBySession` | `const` | [`app.js:7918`](../../../app.js#L7918) | 3 | 0 | Chat media, Prompt and context |  |
| `chatImageModeBySession` | `const` | [`app.js:7919`](../../../app.js#L7919) | 4 | 0 | Chat media, Prompt and context |  |
| `chatAssetObjectUrls` | `const` | [`app.js:7920`](../../../app.js#L7920) | 2 | 0 | Chat media |  |
| `accessibilityObserver` | `let` | [`app.js:8760`](../../../app.js#L8760) | 1 | 1 | Presentation | Presentation |
| `focusBeforeModal` | `let` | [`app.js:8761`](../../../app.js#L8761) | 2 | 1 | Presentation | Presentation |
| `HORDE_IMMERSION_DIRECTIVE` | `const` | [`app.js:9387`](../../../app.js#L9387) | 2 | 0 | Prompt and context, World Play and Engine |  |
| `HORDE_NARRATIVE_RULES` | `const` | [`app.js:9399`](../../../app.js#L9399) | 2 | 0 | Prompt and context, World Play and Engine |  |
| `SLOP_SUBSTITUTIONS` | `const` | [`app.js:9429`](../../../app.js#L9429) | 1 | 0 | Prompt and context |  |
| `ENGINE_STATE_KEYS` | `const` | [`app.js:10376`](../../../app.js#L10376) | 6 | 0 | World Turn and AI, World Play and Engine |  |
| `WORLD_TURN_EVENT_TYPES` | `const` | [`app.js:10506`](../../../app.js#L10506) | 1 | 0 | World Turn and AI |  |
| `WORLD_RESTRAINT_REPAIR_RULE` | `const` | [`app.js:10511`](../../../app.js#L10511) | 1 | 0 | World Play and Engine |  |
| `WORLD_LEDGER_HOT_LINES` | `const` | [`app.js:13406`](../../../app.js#L13406) | 1 | 0 | World Turn and AI |  |
| `WORLD_LEDGER_HOT_CHARS` | `const` | [`app.js:13407`](../../../app.js#L13407) | 1 | 0 | World Turn and AI |  |
| `SETTINGS_SECTION_LABELS` | `const` | [`app.js:14273`](../../../app.js#L14273) | 1 | 0 | Settings |  |
| `activeSettingsSection` | `let` | [`app.js:14283`](../../../app.js#L14283) | 3 | 1 | Settings | Settings |
| `worldVisualModelSearchRenderId` | `let` | [`app.js:18866`](../../../app.js#L18866) | 1 | 1 | World Editor | World Editor |
| `WORLD_STUDIO_PAGE_SIZE` | `const` | [`app.js:19054`](../../../app.js#L19054) | 1 | 0 | World Editor |  |
| `WORLD_DIRECTORY_DEPTHS` | `const` | [`app.js:19055`](../../../app.js#L19055) | 5 | 0 | World Editor, World Play and Engine, World Calibration |  |
| `WORLD_SCHEMA_VERSION` | `const` | [`app.js:19056`](../../../app.js#L19056) | 7 | 0 | Import validation, Loading and migration, World Editor |  |
| `WORLD_SCHEMA_LABEL` | `const` | [`app.js:19057`](../../../app.js#L19057) | 2 | 0 | World Editor |  |
| `WORLD_TRAVEL_MODES` | `const` | [`app.js:19058`](../../../app.js#L19058) | 2 | 0 | World Editor |  |
| `worldRecordInspector` | `const` | [`app.js:19073`](../../../app.js#L19073) | 13 | 0 | World Editor |  |
| `worldStudioListState` | `const` | [`app.js:19552`](../../../app.js#L19552) | 12 | 0 | World Editor |  |
| `WORLD_MAP_TYPES` | `const` | [`app.js:21098`](../../../app.js#L21098) | 3 | 0 | World Editor |  |
| `worldLoreContextSnapshots` | `const` | [`app.js:23722`](../../../app.js#L23722) | 4 | 0 | World Editor, World Play and Engine |  |
| `worldLoreLoading` | `let` | [`app.js:23723`](../../../app.js#L23723) | 2 | 2 | World Editor | World Editor |
| `pendingWorldStructureSync` | `let` | [`app.js:23743`](../../../app.js#L23743) | 2 | 1 | World Editor | World Editor |
| `pendingWorldStructureSyncWorld` | `let` | [`app.js:23744`](../../../app.js#L23744) | 2 | 1 | World Editor | World Editor |
| `worldStructureSyncRevision` | `let` | [`app.js:23745`](../../../app.js#L23745) | 3 | 2 | World Editor | World Editor |
| `worldLoreGeneration` | `let` | [`app.js:23812`](../../../app.js#L23812) | 4 | 1 | World Editor | World Editor |
| `linkedWorldHeldCheckRolls` | `const` | [`app.js:25017`](../../../app.js#L25017) | 2 | 0 | World Play and Engine |  |
| `multiplayerHubTypee` | `let` | [`app.js:25176`](../../../app.js#L25176) | 4 | 1 | World Play and Engine | World Play and Engine |
| `multiplayerHubTransport` | `let` | [`app.js:25177`](../../../app.js#L25177) | 4 | 2 | World Play and Engine | World Play and Engine |
| `worldStatusTab` | `let` | [`app.js:25611`](../../../app.js#L25611) | 5 | 1 | World Play and Engine | World Play and Engine |
| `worldHistoryPage` | `let` | [`app.js:25612`](../../../app.js#L25612) | 5 | 4 | World Play and Engine | World Play and Engine |
| `WORLD_HISTORY_PAGE_SIZE` | `const` | [`app.js:25613`](../../../app.js#L25613) | 2 | 0 | World Play and Engine |  |
| `WORLD_MESSAGE_WINDOW_SIZE` | `const` | [`app.js:25614`](../../../app.js#L25614) | 5 | 0 | World Play and Engine |  |
| `WORLD_MESSAGE_WINDOW_MAX` | `const` | [`app.js:25615`](../../../app.js#L25615) | 2 | 0 | World Play and Engine |  |
| `WORLD_MODEL_ATTEMPT_LIMIT` | `const` | [`app.js:25616`](../../../app.js#L25616) | 1 | 0 | World Play and Engine |  |
| `worldMessageWindow` | `let` | [`app.js:25617`](../../../app.js#L25617) | 10 | 3 | World Play and Engine | World Play and Engine |
| `worldDebugSelectedNpcId` | `let` | [`app.js:26001`](../../../app.js#L26001) | 3 | 1 | World Play and Engine | World Play and Engine |
| `WORLD_DEBUG_ENABLED_KEY` | `const` | [`app.js:26184`](../../../app.js#L26184) | 2 | 0 | World Play and Engine |  |
| `WORLD_DEBUG_LIMIT` | `const` | [`app.js:26185`](../../../app.js#L26185) | 3 | 0 | World Play and Engine |  |
| `WORLD_DEBUG_ACTIVITY_LIMIT` | `const` | [`app.js:26186`](../../../app.js#L26186) | 2 | 0 | World Play and Engine |  |
| `WORLD_DEBUG_ACTIVITY_BYTES` | `const` | [`app.js:26187`](../../../app.js#L26187) | 1 | 0 | World Play and Engine |  |
| `worldDebugActiveTrace` | `let` | [`app.js:26188`](../../../app.js#L26188) | 4 | 1 | World Play and Engine, World Simulation | World Play and Engine |
| `worldDebugSelectedTurnKey` | `let` | [`app.js:26328`](../../../app.js#L26328) | 7 | 5 | UI and feedback, World Play and Engine | UI and feedback, World Play and Engine |
| `WORLD_RULE_MODULE_KEYS` | `const` | [`app.js:27903`](../../../app.js#L27903) | 4 | 0 | Import validation, World Editor, World Play and Engine |  |
| `WORLD_OPTIONAL_RPG_MODULE_KEYS` | `const` | [`app.js:27917`](../../../app.js#L27917) | 3 | 0 | World Play and Engine |  |
| `WORLD_RULE_PROFILES` | `const` | [`app.js:27921`](../../../app.js#L27921) | 6 | 0 | Import validation, World Editor, World Play and Engine |  |
| `QUEST_STATUSES` | `const` | [`app.js:28890`](../../../app.js#L28890) | 2 | 0 | World Play and Engine |  |
| `QUEST_OBJECTIVE_TYPES` | `const` | [`app.js:28891`](../../../app.js#L28891) | 3 | 0 | World Editor, World Play and Engine |  |
| `WORLD_SPEECH_VERBS` | `const` | [`app.js:31126`](../../../app.js#L31126) | 2 | 0 | World Play and Engine |  |
| `worldSpeechRun` | `let` | [`app.js:31328`](../../../app.js#L31328) | 5 | 2 | World Editor, World Play and Engine | World Play and Engine |
| `worldLocalTTS` | `const` | [`app.js:31375`](../../../app.js#L31375) | 3 | 0 | World Editor, World Play and Engine |  |
| `WORLD_SNAPSHOT_CHECKPOINT_INTERVAL` | `const` | [`app.js:32076`](../../../app.js#L32076) | 2 | 0 | World Play and Engine |  |
| `worldSnapshotMaterializationCache` | `const` | [`app.js:32077`](../../../app.js#L32077) | 1 | 0 | World Play and Engine |  |
| `WORLD_TAKE_METADATA_FIELDS` | `const` | [`app.js:32350`](../../../app.js#L32350) | 2 | 0 | World Play and Engine |  |
| `WORLD_TURN_MAX_DURATION_MS` | `const` | [`app.js:33372`](../../../app.js#L33372) | 1 | 0 | World Play and Engine |  |
| `WORLD_ACTION_OUTCOME_STATUSES` | `const` | [`app.js:33471`](../../../app.js#L33471) | 1 | 0 | World Play and Engine |  |
| `PRESENCE_VERBS` | `const` | [`app.js:41407`](../../../app.js#L41407) | 1 | 0 | World Play and Engine |  |
| `ELSEWHERE_MARKERS` | `const` | [`app.js:41410`](../../../app.js#L41410) | 1 | 0 | World Play and Engine |  |
| `NAME_TITLES` | `const` | [`app.js:41414`](../../../app.js#L41414) | 3 | 0 | World Play and Engine, World State |  |
| `PERSON_ATTRIBUTES` | `const` | [`app.js:41420`](../../../app.js#L41420) | 1 | 0 | World Play and Engine |  |
| `OUTFIT_CHANGE_PATTERNS` | `const` | [`app.js:41663`](../../../app.js#L41663) | 1 | 0 | World Narration |  |
| `OUTFIT_REMOVAL_PATTERN` | `const` | [`app.js:41676`](../../../app.js#L41676) | 1 | 0 | World Narration |  |
| `OUTFIT_CLAUSE_START` | `const` | [`app.js:41687`](../../../app.js#L41687) | 1 | 0 | World Narration |  |
| `OUTFIT_NEXT_ACTION` | `const` | [`app.js:41697`](../../../app.js#L41697) | 1 | 0 | World Narration |  |
| `CHECK_GUARDED_ACTION_FIELDS` | `const` | [`app.js:42169`](../../../app.js#L42169) | 5 | 0 | World Play and Engine, World State |  |
| `WORLD_ENGINE_DEADLINE_META` | `const` | [`app.js:43476`](../../../app.js#L43476) | 3 | 0 | World State |  |
| `WORLD_WEEKDAYS` | `const` | [`app.js:43784`](../../../app.js#L43784) | 5 | 0 | World Editor, World State |  |
| `WORLD_WEATHER_TYPES` | `const` | [`app.js:43808`](../../../app.js#L43808) | 2 | 0 | World Play and Engine, World Simulation |  |
| `FACTION_STATUSES` | `const` | [`app.js:44241`](../../../app.js#L44241) | 2 | 0 | World Editor, World Economy |  |
| `RELATIONSHIP_CAP` | `const` | [`app.js:44355`](../../../app.js#L44355) | 2 | 0 | World Simulation |  |
| `WORLD_KNOWLEDGE_SOURCES` | `const` | [`app.js:44725`](../../../app.js#L44725) | 1 | 0 | World Simulation |  |
| `WORLD_CONSEQUENCE_STATES` | `const` | [`app.js:44726`](../../../app.js#L44726) | 1 | 0 | World Simulation |  |
| `LIVING_ROOM_CAP` | `const` | [`app.js:45960`](../../../app.js#L45960) | 1 | 0 | World Simulation |  |
| `LIVING_GOSSIP_ITEMS` | `const` | [`app.js:46002`](../../../app.js#L46002) | 1 | 0 | World Simulation |  |
| `LIVING_GOSSIP_ROOMS` | `const` | [`app.js:46003`](../../../app.js#L46003) | 2 | 0 | World Simulation |  |
| `FACTION_ALLY_AT` | `const` | [`app.js:46115`](../../../app.js#L46115) | 3 | 0 | World Editor, World Simulation |  |
| `FACTION_HOSTILE_AT` | `const` | [`app.js:46116`](../../../app.js#L46116) | 3 | 0 | World Editor, World Simulation |  |
| `FACTION_WAR_AT` | `const` | [`app.js:46117`](../../../app.js#L46117) | 3 | 0 | World Simulation |  |
| `FACTION_AMBIENT_FLOOR` | `const` | [`app.js:46118`](../../../app.js#L46118) | 1 | 0 | World Simulation |  |
| `FACTION_PAIR_CAP` | `const` | [`app.js:46119`](../../../app.js#L46119) | 1 | 0 | World Simulation |  |
| `WORLD_AGENT_FIELDS` | `const` | [`app.js:47110`](../../../app.js#L47110) | 1 | 0 | World Agent |  |
| `WORLD_ARCHITECT_OPERATION_TYPES` | `const` | [`app.js:48289`](../../../app.js#L48289) | 2 | 0 | World Architect |  |
| `WORLD_ARCHITECT_POLICIES` | `const` | [`app.js:48295`](../../../app.js#L48295) | 1 | 0 | World Architect |  |
| `WORLD_ARCHITECT_MAP_TYPES` | `const` | [`app.js:48296`](../../../app.js#L48296) | 1 | 0 | World Architect |  |
| `WORLD_ARCHITECT_EXACT_TYPES` | `const` | [`app.js:48868`](../../../app.js#L48868) | 4 | 0 | World Architect |  |
| `STRUCTURED_PARAM_FLAGS` | `const` | [`app.js:50098`](../../../app.js#L50098) | 2 | 0 | World Simulation, World Calibration |  |
| `REASONING_PARAM_FLAGS` | `const` | [`app.js:50103`](../../../app.js#L50103) | 1 | 0 | World Calibration |  |
| `STRUCTURED_MIN_OUTPUT_TOKENS` | `const` | [`app.js:50107`](../../../app.js#L50107) | 1 | 0 | World Calibration |  |
| `CALIBRATION_PASSES` | `const` | [`app.js:50288`](../../../app.js#L50288) | 5 | 0 | World Editor |  |
| `SOCIETY_PAIR_CAP` | `const` | [`app.js:50310`](../../../app.js#L50310) | 1 | 0 | World Calibration |  |
| `SOCIETY_SMALL_CAST` | `const` | [`app.js:50314`](../../../app.js#L50314) | 1 | 0 | World Calibration |  |
| `CALIBRATION_BATCH_SIZES` | `const` | [`app.js:50424`](../../../app.js#L50424) | 1 | 0 | World Editor |  |
| `calibrationPassState` | `let` | [`app.js:51379`](../../../app.js#L51379) | 5 | 3 | World Editor | World Editor |
| `worldMigrationPreviewState` | `let` | [`app.js:51380`](../../../app.js#L51380) | 2 | 2 | World Editor | World Editor |
| `AI_AUDIT_FIELD_WHITELIST` | `const` | [`app.js:52034`](../../../app.js#L52034) | 1 | 0 | World Editor |  |
| `memoryConsolidationJobs` | `const` | [`app.js:52485`](../../../app.js#L52485) | 2 | 0 | World Editor |  |
| `currentVectorTab` | `let` | [`app.js:52708`](../../../app.js#L52708) | 7 | 4 | World Editor | World Editor |
| `currentEpisodicStore` | `let` | [`app.js:52709`](../../../app.js#L52709) | 3 | 1 | World Editor | World Editor |
| `COMPANION_SLEEP_ARCHETYPES` | `const` | [`app.js:53175`](../../../app.js#L53175) | 1 | 0 | Virtual Humans Data Model |  |
| `COMPANION_REGULATION_PROFILES` | `const` | [`app.js:53176`](../../../app.js#L53176) | 3 | 0 | Virtual Humans Data Model, Virtual Humans Studio |  |
| `COMPANION_CONFLICT_RECOVERY` | `const` | [`app.js:53177`](../../../app.js#L53177) | 3 | 0 | Virtual Humans Data Model, Virtual Humans Studio |  |
| `COMPANION_ALCOHOL_PATTERNS` | `const` | [`app.js:53178`](../../../app.js#L53178) | 3 | 0 | Virtual Humans Data Model, Virtual Humans Studio |  |
| `COMPANION_LIBIDO_BASELINES` | `const` | [`app.js:53179`](../../../app.js#L53179) | 3 | 0 | Virtual Humans Data Model, Virtual Humans Studio |  |
| `COMPANION_DESIRE_PATTERNS` | `const` | [`app.js:53180`](../../../app.js#L53180) | 3 | 0 | Virtual Humans Data Model, Virtual Humans Studio |  |
| `COMPANION_SEXUAL_CONFIDENCE` | `const` | [`app.js:53181`](../../../app.js#L53181) | 3 | 0 | Virtual Humans Data Model, Virtual Humans Studio |  |
| `COMPANION_SEXUAL_RISK` | `const` | [`app.js:53182`](../../../app.js#L53182) | 3 | 0 | Virtual Humans Data Model, Virtual Humans Studio |  |
| `COMPANION_BODY` | `const` | [`app.js:53183`](../../../app.js#L53183) | 11 | 0 | Virtual Humans Data Model, Virtual Humans Studio, Virtual Humans Chat UI |  |
| `COMPANION_COGNITION` | `const` | [`app.js:53184`](../../../app.js#L53184) | 11 | 0 | Virtual Humans Data Model, Virtual Humans Engine, Virtual Humans Studio, Virtual Humans Chat UI |  |
| `COMPANION_MIND` | `const` | [`app.js:53185`](../../../app.js#L53185) | 22 | 0 | Virtual Humans Data Model, Virtual Humans Engine, Virtual Humans Studio, Virtual Humans Chat UI |  |
| `COMPANION_EMOTION_EXPRESSION` | `const` | [`app.js:53235`](../../../app.js#L53235) | 3 | 0 | Virtual Humans Data Model, Virtual Humans Studio |  |
| `COMPANION_RUMINATION_STYLES` | `const` | [`app.js:53236`](../../../app.js#L53236) | 3 | 0 | Virtual Humans Data Model, Virtual Humans Studio |  |
| `COMPANION_REACTION_TIMING` | `const` | [`app.js:53237`](../../../app.js#L53237) | 3 | 0 | Virtual Humans Data Model, Virtual Humans Studio |  |
| `COMPANION_EMOTIONAL_GRANULARITY` | `const` | [`app.js:53238`](../../../app.js#L53238) | 3 | 0 | Virtual Humans Data Model, Virtual Humans Studio |  |
| `COMPANION_EMOTION_INTENSITIES` | `const` | [`app.js:53239`](../../../app.js#L53239) | 1 | 0 | Virtual Humans Engine |  |
| `COMPANION_EMOTION_DYADS` | `const` | [`app.js:53249`](../../../app.js#L53249) | 1 | 0 | Virtual Humans Engine |  |
| `COMPANION_PHOTO_STYLES` | `const` | [`app.js:53265`](../../../app.js#L53265) | 3 | 0 | Virtual Humans Data Model, Virtual Humans Photos, Virtual Humans Studio |  |
| `COMPANION_PHOTO_CAPTURE_POLICIES` | `const` | [`app.js:53302`](../../../app.js#L53302) | 3 | 0 | Virtual Humans Data Model, Virtual Humans Engine, Virtual Humans Studio |  |
| `COMPANION_SOCIAL_CONTENT_TYPES` | `const` | [`app.js:53667`](../../../app.js#L53667) | 3 | 0 | Virtual Humans Data Model, Virtual Humans Chat UI |  |
| `COMPANION_SILENCE_STAGE_ORDER` | `const` | [`app.js:54474`](../../../app.js#L54474) | 2 | 0 | Virtual Humans Engine |  |
| `COMPANION_SHORT_TERM_LIMIT` | `const` | [`app.js:54747`](../../../app.js#L54747) | 2 | 0 | Virtual Humans Engine |  |
| `COMPANION_CONSOLIDATE_CHUNK` | `const` | [`app.js:54748`](../../../app.js#L54748) | 1 | 0 | Virtual Humans Engine |  |
| `COMPANION_CONNECTION_LABELS` | `const` | [`app.js:54898`](../../../app.js#L54898) | 1 | 0 | Virtual Humans Engine |  |
| `COMPANION_CONVERSATION_SCHEMA` | `const` | [`app.js:55555`](../../../app.js#L55555) | 0 | 0 |  |  |
| `COMPANION_TURN_COMMIT_TOOL` | `const` | [`app.js:55562`](../../../app.js#L55562) | 3 | 0 | Virtual Humans Engine, Virtual Humans Chat, Virtual Humans Audio |  |
| `COMPANION_OBSERVER_COMMIT_TOOL` | `const` | [`app.js:55840`](../../../app.js#L55840) | 1 | 0 | Virtual Humans Chat |  |
| `COMPANION_STATE_TOOL` | `const` | [`app.js:55856`](../../../app.js#L55856) | 1 | 0 | Virtual Humans Audio |  |
| `COMPANION_SEND_PHOTO_TOOL` | `const` | [`app.js:55922`](../../../app.js#L55922) | 0 | 0 |  |  |
| `COMPANION_SEND_VOICE_TOOL` | `const` | [`app.js:55944`](../../../app.js#L55944) | 0 | 0 |  |  |
| `COMPANION_SHARE_LINK_TOOL` | `const` | [`app.js:55957`](../../../app.js#L55957) | 0 | 0 |  |  |
| `COMPANION_SOCIAL_POST_TOOL` | `const` | [`app.js:55974`](../../../app.js#L55974) | 1 | 0 | Virtual Humans Chat UI |  |
| `COMPANION_WEB_SEARCH_TOOL` | `const` | [`app.js:55995`](../../../app.js#L55995) | 2 | 0 | Prompt and context, Virtual Humans Engine |  |
| `COMPANION_TOOLS` | `const` | [`app.js:56006`](../../../app.js#L56006) | 1 | 0 | Virtual Humans Engine |  |
| `companionReplyInFlight` | `const` | [`app.js:56669`](../../../app.js#L56669) | 5 | 0 | Settings, Virtual Humans Persistence, Virtual Humans Chat, Virtual Humans Chat UI |  |
| `companionReplyJobsInFlight` | `const` | [`app.js:56673`](../../../app.js#L56673) | 2 | 0 | Virtual Humans Chat, Virtual Humans Chat UI |  |
| `companionExportTargetId` | `let` | [`app.js:57052`](../../../app.js#L57052) | 3 | 2 | Virtual Humans Persistence | Virtual Humans Persistence |
| `companionObserverQueues` | `const` | [`app.js:57458`](../../../app.js#L57458) | 3 | 0 | Virtual Humans Chat, Virtual Humans Chat UI |  |
| `companionClipRequestFeedback` | `const` | [`app.js:58187`](../../../app.js#L58187) | 3 | 0 | Virtual Humans Chat, Virtual Humans Chat UI |  |
| `COMPANION_IMAGE_MODEL_FALLBACK` | `const` | [`app.js:58734`](../../../app.js#L58734) | 1 | 0 | Virtual Humans Photos |  |
| `COMPANION_IMAGE_MODEL_FALLBACKS` | `const` | [`app.js:58735`](../../../app.js#L58735) | 1 | 0 | Virtual Humans Photos |  |
| `FAL_IMAGE_MODELS` | `const` | [`app.js:58742`](../../../app.js#L58742) | 1 | 0 | Virtual Humans Photos |  |
| `GPTPROTO_IMAGE_MODELS` | `const` | [`app.js:58747`](../../../app.js#L58747) | 3 | 0 | Virtual Humans Photos |  |
| `NANOGPT_SINGLE_REFERENCE_MODELS` | `const` | [`app.js:58875`](../../../app.js#L58875) | 1 | 0 | Virtual Humans Photos |  |
| `NANOGPT_MULTI_REFERENCE_MODELS` | `const` | [`app.js:58879`](../../../app.js#L58879) | 1 | 0 | Virtual Humans Photos |  |
| `companionOutputModelCache` | `const` | [`app.js:58918`](../../../app.js#L58918) | 1 | 0 | Virtual Humans Photos |  |
| `companionImageEndpointCache` | `const` | [`app.js:58919`](../../../app.js#L58919) | 1 | 0 | Virtual Humans Photos |  |
| `companionImageModelCatalog` | `let` | [`app.js:58920`](../../../app.js#L58920) | 5 | 3 | Virtual Humans Photos, Virtual Humans Studio | Virtual Humans Photos, Virtual Humans Studio |
| `COMPANION_IMAGE_PARAMETER_DEFS` | `const` | [`app.js:58922`](../../../app.js#L58922) | 3 | 0 | Virtual Humans Photos, Virtual Humans Studio |  |
| `COMPANION_PHOTO_CAPTURE_TYPES` | `const` | [`app.js:59277`](../../../app.js#L59277) | 1 | 0 | Virtual Humans Photos |  |
| `COMPANION_TTS_MODEL_FALLBACK` | `const` | [`app.js:60444`](../../../app.js#L60444) | 1 | 0 | Virtual Humans Audio |  |
| `COMPANION_TTS_MODEL_FALLBACKS` | `const` | [`app.js:60445`](../../../app.js#L60445) | 1 | 0 | Virtual Humans Audio |  |
| `GPTPROTO_TTS_MODEL_FALLBACK` | `const` | [`app.js:60449`](../../../app.js#L60449) | 2 | 0 | Virtual Humans Audio |  |
| `NANOGPT_TTS_MODEL_FALLBACK` | `const` | [`app.js:60456`](../../../app.js#L60456) | 2 | 0 | Virtual Humans Audio |  |
| `LOCAL_TTS_MODEL_FALLBACK` | `const` | [`app.js:60463`](../../../app.js#L60463) | 2 | 0 | Virtual Humans Audio |  |
| `localTTSModelCache` | `let` | [`app.js:60470`](../../../app.js#L60470) | 2 | 2 | Settings, Virtual Humans Audio | Settings, Virtual Humans Audio |
| `COMPANION_TTS_PROVIDER_OPTION_DEFS` | `const` | [`app.js:60528`](../../../app.js#L60528) | 1 | 0 | Virtual Humans Audio |  |
| `companionTTSModelCatalog` | `let` | [`app.js:60538`](../../../app.js#L60538) | 5 | 1 | Virtual Humans Audio, Virtual Humans Studio | Virtual Humans Studio |
| `companionActiveAudio` | `let` | [`app.js:61033`](../../../app.js#L61033) | 8 | 7 | Settings, Virtual Humans Audio, Virtual Humans Calls UI | Virtual Humans Audio, Virtual Humans Calls UI |
| `companionTextModelCatalog` | `let` | [`app.js:62925`](../../../app.js#L62925) | 14 | 2 | Virtual Humans Engine, Virtual Humans Library, Virtual Humans Studio | Virtual Humans Library, Virtual Humans Studio |
| `companionTextModelCatalogProvider` | `let` | [`app.js:62926`](../../../app.js#L62926) | 1 | 1 | Virtual Humans Library | Virtual Humans Library |
| `companionAllParamsUnlocked` | `let` | [`app.js:62927`](../../../app.js#L62927) | 3 | 1 | Virtual Humans Studio | Virtual Humans Studio |
| `COMPANION_MODEL_PRESETS` | `const` | [`app.js:62929`](../../../app.js#L62929) | 1 | 0 | Virtual Humans Studio |  |
| `COMPANION_PARAMETER_FIELDS` | `const` | [`app.js:62936`](../../../app.js#L62936) | 2 | 0 | Virtual Humans Studio |  |
| `companionCapabilityRefreshes` | `const` | [`app.js:63281`](../../../app.js#L63281) | 2 | 0 | Virtual Humans Studio |  |
| `companionMcpToolCatalog` | `const` | [`app.js:63321`](../../../app.js#L63321) | 4 | 0 | Virtual Humans Photos, Virtual Humans Studio |  |
| `COMPANION_MCP_PROMPT_KEYS` | `const` | [`app.js:63322`](../../../app.js#L63322) | 4 | 0 | Virtual Humans Photos, Virtual Humans Studio |  |
| `COMPANION_MCP_REFERENCE_KEYS` | `const` | [`app.js:63325`](../../../app.js#L63325) | 4 | 0 | Virtual Humans Photos, Virtual Humans Studio |  |
| `companionImageCapabilityRenderId` | `let` | [`app.js:63816`](../../../app.js#L63816) | 1 | 1 | Virtual Humans Studio | Virtual Humans Studio |
| `COMPANION_BUILDER_FIELDS` | `const` | [`app.js:63942`](../../../app.js#L63942) | 1 | 0 | Virtual Humans Studio |  |
| `VH_DRAFT_COMPLETION_SECTIONS` | `const` | [`app.js:64372`](../../../app.js#L64372) | 1 | 0 | Virtual Humans Studio |  |
| `DEFAULT_DRAFT_COMPLETION_SECTIONS` | `const` | [`app.js:64385`](../../../app.js#L64385) | 2 | 0 | Virtual Humans Studio |  |
| `companionSocialTab` | `let` | [`app.js:66015`](../../../app.js#L66015) | 5 | 2 | Virtual Humans Chat, Virtual Humans Chat UI | Virtual Humans Chat, Virtual Humans Chat UI |
| `companionSocialPanelVisibility` | `const` | [`app.js:66016`](../../../app.js#L66016) | 4 | 0 | Virtual Humans Chat, Virtual Humans Chat UI |  |
| `companionAgencyInFlight` | `const` | [`app.js:67198`](../../../app.js#L67198) | 5 | 0 | Settings, Virtual Humans Persistence, Virtual Humans Chat UI |  |
| `companionEnvironmentInFlight` | `const` | [`app.js:67199`](../../../app.js#L67199) | 2 | 0 | Virtual Humans Chat UI |  |
| `companionAgencyTimer` | `let` | [`app.js:67200`](../../../app.js#L67200) | 1 | 1 | Virtual Humans Chat UI | Virtual Humans Chat UI |
| `companionWorldRouteInFlight` | `const` | [`app.js:67489`](../../../app.js#L67489) | 1 | 0 | Virtual Humans Chat UI |  |
| `companionSocialChunkInFlight` | `const` | [`app.js:67502`](../../../app.js#L67502) | 1 | 0 | Virtual Humans Chat UI |  |
| `companionAlwaysOnTimer` | `let` | [`app.js:67892`](../../../app.js#L67892) | 1 | 1 | Virtual Humans Chat UI | Virtual Humans Chat UI |
| `companionPhotoInFlight` | `const` | [`app.js:68210`](../../../app.js#L68210) | 1 | 0 | Virtual Humans Chat UI |  |
| `companionSocialPhotoInFlight` | `const` | [`app.js:68211`](../../../app.js#L68211) | 1 | 0 | Virtual Humans Chat UI |  |
| `companionPhotoQueues` | `const` | [`app.js:68242`](../../../app.js#L68242) | 2 | 0 | Virtual Humans Chat UI |  |
| `COMPANION_EMOJI` | `const` | [`app.js:68457`](../../../app.js#L68457) | 1 | 0 | Virtual Humans Chat UI |  |
| `companionPlayerRecorder` | `let` | [`app.js:68458`](../../../app.js#L68458) | 3 | 2 | Virtual Humans Chat UI | Virtual Humans Chat UI |
| `companionPlayerRecordingStream` | `let` | [`app.js:68459`](../../../app.js#L68459) | 2 | 2 | Virtual Humans Chat UI | Virtual Humans Chat UI |
| `companionPlayerRecordingTimer` | `let` | [`app.js:68460`](../../../app.js#L68460) | 2 | 2 | Virtual Humans Chat UI | Virtual Humans Chat UI |
| `activeCompanionCall` | `let` | [`app.js:68587`](../../../app.js#L68587) | 7 | 2 | Virtual Humans Calls UI | Virtual Humans Calls UI |
| `companionCallTimer` | `let` | [`app.js:68588`](../../../app.js#L68588) | 2 | 2 | Virtual Humans Calls UI | Virtual Humans Calls UI |
| `_activeCallUtterance` | `let` | [`app.js:68589`](../../../app.js#L68589) | 3 | 3 | Virtual Humans Calls UI | Virtual Humans Calls UI |

## Shared write paths and order

- External scripts load first (`index.html:5469-5527`); `state.globalSettings.labs` calls `window.HordeLabs.normalizeConfig` during evaluation (`app.js:1608`).
- `loadState` opens `HordeDB`, loads keys and migrates older records (`app.js:2712-2920`) before `init` binds UI and starts deferred work (`app.js:5977-6053`).
- `persistStateSnapshot`, `persistWorldStateSnapshot`, `persistPreparedWorldTurn` and `saveState` touch overlapping World data (`app.js:3412-3615`). Queue, revision and commit ordering are part of the future repository contract.
- Play, Editor, Agent, Tick and Import all reach World session data. The authoritative prepared-turn boundary is `persistPreparedWorldTurn` (`app.js:3520-3549`).

## Static limits

`window.*`, `globalThis.*`, computed properties, reflection and string-built names cannot be fully resolved through direct identifier analysis. Mutable aliases can change a top-level `const` object. Browser and Python Bridge storage paths are separated in `PERSISTENCE.md`; ownership must be verified with focused runtime tests during extraction.
