# Virtual Humans 2 product architecture

## Current boundary and decision

The former `features/humans/*` proposal would have created a second Human architecture next to `virtual_humans/{engine,frontend,backend}`. VH Engine/Frontend scripts already load in `index.html:5487-5504`; Python imports the VH2 Backend at `horde_mcp_bridge.py:44-46`. `app.js:53171-68765` still contains Browser Companion model, runtime, conversation, storage, media and UI. `virtual_humans/frontend/vh2-horde-integration.js` bridges app and service. The September source-layout report (`docs/vh2/source-layout-20260920/README.md`) confirms the existing move. Future app-level Human code belongs in this established tree; no new parallel Engine or root relocation is proposed.

| Responsibility | Existing source/example | Proposed owner and boundary |
|---|---|---|
| Model/normalization | `normalizeCompanion`, mind/message profiles (`app.js:53187-54134`) | `virtual_humans/engine/companion-model.js`; existing `vh-life-schema.js` remains VH2 Life-data authority |
| Mood/silence/agency | `applyCompanionSilenceProgress`, `processCompanionAgency` (`:54193-54744`, `67258-67890`) | `engine/companion-agency.js`; Backend owns service Life ticks |
| Memory/context | `consolidateCompanionMemory`, `buildCompanionContextPacket` (`:54745-55552`) | `engine/companion-memory.js`, `companion-context.js`; one Timeline truth |
| Tool/reply contract | `companionToolsFor`, protocol/output limits (`:55553-56365`) | `engine/companion-tool-contract.js`; provider transport through generic client |
| Browser timeline/storage | `ensureCompanionTimelineStore`, `loadCompanionsState` (`:56366-56855`) | `frontend/companion-storage.js` adapter; service worlds stay in Backend |
| Archive/import/export | `buildCompanionArchivePayload`, `restoreCompanionArchive` (`:56857-57246`) | `frontend/companion-transfer.js`; reuse `human-package.js` and VH2 archive |
| Conversation/Turn | `repairCompanionTurnCommit`, `sendCompanionMessage` (`:57247-57893`, `58297-58731`) | `engine/companion-turn.js`, `companion-conversation.js`; UI consumes confirmed reply/error |
| Social/video jobs | `applyCompanionSocialPostCommit`, `submitCompanionVideoJob` (`:57895-58289`) | `frontend/companion-media-jobs.js`; separate from text commit |
| Images/photos | `getCompanionOutputModels`, `requestCompanionPhoto` (`:58732-60411`) | `frontend/companion-image-provider.js`, `companion-photo-service.js`; World visuals at `:60313-60440` belong to Worlds |
| Audio/TTS | `generateOpenRouterSpeech`, `speakCompanionLine` (`:60442-61241`) | `frontend/companion-audio.js`; reuse existing audio Bridges |
| Library/Studio/Builder | `renderCompanionsGrid`, `setupCompanionsLogic` (`:61242-65481`) | focused `frontend/companion-*` view/controller files |
| Thread/social/composer/calls | `renderCompanionThread`, `startCompanionCall` (`:65482-68765`) | `frontend/companion-thread/social/composer/calls.js` owners |
| Always-on service | `setupCompanionAlwaysOnRuntime` (`:67894-68208`) | `frontend/companion-always-on.js` Bridge adapter; Backend owns service state |

`state.companions` holds definitions, `state.companionTimelines` Browser timelines and `state.companionThreads` a legacy path (`app.js:1661-1664`, `56366-56821`). VH2 service worlds are separate. A Human repository must distinguish Browser and Backend ownership; synchronization uses explicit Bridge commands, never object sharing.

```mermaid
flowchart TD
  Shell[Application Shell] --> UI[virtual_humans/frontend/companion-*]
  UI --> Engine[virtual_humans/engine/companion-*]
  Engine --> Existing[Existing vh-* / vh2-* Engine]
  UI --> BrowserRepo[Browser Human repository]
  UI --> Adapter[vh2-horde-integration.js]
  BrowserRepo --> IDB[(IndexedDB Human records)]
  Adapter --> Bridge[Python Bridge]
  Bridge --> Backend[virtual_humans/backend/*]
  Backend --> Service[(VH2 service data)]
```

Conversation/media jobs own abort controllers and IDs; a late response after view change may complete only its original timeline/Turn (`app.js:58297-58724`, `59912-60311`). Agency and always-on timers must not duplicate on remount (`:68140-68208`). `endCompanionCall` stops speech/audio/timers and records the confirmed transcript (`:68728-68765`). These are later VH2 lifecycle gates, not Phase 1 extraction targets. Existing red VH2 export and Self-Host signatures are classified in `BASELINE_FAILURE_CLASSIFICATION.md`.
