# World Editor data and UI boundaries

The first `features/worlds/editor.js` target would have held 1,484 nodes and 10,553 unique source lines. Main Editor code is at `app.js:16665-24809`; earlier block assignment also included Calibration and World memory (`:50414-53170`). The current proposal places Editor application files under existing `worlds/`. `state.editingWorld` is a mutable draft (`app.js:17567-17801`), `state.worlds` the library, and `state.worldInstances` active timelines (`:1547-1667`). They need separate writers.

| Domain | Current function/evidence | Proposed owner and Engine contract |
|---|---|---|
| Lifecycle/metadata/save/import | `setupWorldStudioLogic`, `openWorldStudio`, `saveWorld`, `setupWorldImport` (`app.js:16787-17410`, `17567-17801`) | `worlds/application/editor/controller.js`; validate draft before repository save |
| Definition/IDs/schema | `upgradeWorldSchemaData`, `normalizeWorldDirectoryData`, `uniqueWorldRecordId` (`:19075-19481`) | `editor/definition.js`; reuse existing schema/ID rules |
| Locations/regions/travel | `createWorldLocationRecord`, `syncExitConnection`, `renderWorldLocations` (`:17864-18853`, `19559-21006`) | `editor/locations-ui.js` and World travel logic; no rule duplication in HTML handlers |
| Map | `buildSemanticWorldGraph`, `renderSemanticWorldMap` (`:21156-22155`) | `editor/map-ui.js`; keep `assets/worlds/map-editor.js` authoritative |
| NPCs/items/entities | `addWorldEntity`, `renderWorldEntities`, `worldStudioItemPlacement` (`:21008-21038`, `22167-23222`) | `editor/entities-ui.js`; distinguish definition from timeline entity state |
| Factions/society | `renderWorldFactions`, `renderWorldSandboxStudio` (`:23227-23720`) | `editor/society-ui.js`; runtime simulation remains World-owned elsewhere |
| Lore/media | `renderWorldLore`, `generateWorldStructure`, `renderWorldVisuals` (`:18868-19052`, `23725-24178`) | `editor/lore-ui.js`, World media; reuse `assets/worlds/world-lore*.js` |
| Rules/RPG/quests/schedules | `saveWorldGameRuleControls`, `renderWorldStudioStartingQuests`, `renderWorldStudioStats` (`:24180-24808`) | `editor/rules-ui.js`; runtime uses `worlds/universal-checks.js` |
| Architect/Calibration | `app.js:48285-51374`, `51539-52315` | Separate World Architect/Calibration application modules; output draft before authorized save |
| Migration/audit UI | `wireWorldMigrationControls`, `renderWorldAudit` (`:51382-52315`) | `editor/migration-ui.js`/Calibration UI; preview before timeline migration |
| Episodic World memory | `app.js:52320-53170` | World memory owner, not Editor |

`saveWorld` reads DOM fields, normalizes `w.worldAgent`, `w.kernel`, rules and HUD, mutates the draft and triggers storage (`app.js:17680-17801`). `renderWorldLocations` and `renderWorldEntities` call `normalizeAuthoredWorld(world)` during rendering (`:20220-20225`, `22371-22378`), so current rendering can mutate a draft. A later split must preserve the observable timing until explicit tests justify changing it. `saveWorldGameRuleControls` writes form values directly into `world.gameRules` (`:24502-24555`). The long renderers (`:20220-21006`, `22371-23222`) need distinct projection, DOM and edit-command steps.

```mermaid
flowchart LR
  UI[Editor view] --> Command[Editor commands]
  Command --> Draft[Isolated World draft]
  Command --> Validate[Existing schema/rule validation]
  Validate --> Repo[World repository]
  Draft --> Project[Read-only view projection]
  Project --> UI
  Engine[worlds/* Engine] --> Validate
  Map[assets/worlds/map-editor.js] --> Command
  Lore[assets/worlds/world-lore.js] --> Command
```

Proposed `WorldEditorPort.open(worldId)` returns an isolated draft. `apply(command,payload)` edits only that draft and returns validation/revision; `preview()` reads it; `save(expectedRevision)` commits through the World repository; `discard()` drops the draft. Existing formats and canonical World/Timeline rules remain. Later acceptance needs create/edit/delete, regions/locations/exits, doors/keys, NPC/items, rules/checks, quests/schedules, Lore/Map/media, import/export and timeline references in isolated fixtures. ID rename/session reference migration (`app.js:19606-19730`) requires data assertions, not only UI checks.
