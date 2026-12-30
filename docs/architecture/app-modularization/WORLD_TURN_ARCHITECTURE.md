# World Turn: current pipeline and proposed contract

## Scope and current steps

`executeWorldTurn` spans `app.js:34399-41388` (6,990 lines) and has 309 directly nested function nodes. Legacy receipt/narration helpers (`app.js:10392-13739`), World session/rules/replay (`:27642-34397`), simulation/Agent (`:44348-48284`) and the existing `worlds/*` Engine also participate. The CSV assigns the parent function to a controller and nested nodes to future ports; no physical split has occurred.

| Stage and source | Inputs → outputs | State/effect and existing authority |
|---|---|---|
| Entry, lock, snapshot (`app.js:34399-34540`, `35750-35805`) | Player command, reroll, World/session → Turn context and abort deadline | `worldTurnInProgress`, persistence fence and pending UI; `captureWorldTurnState` |
| Tick/time/NPC prelude (`:35819-36233`) | Session, command, time → provisional events/time | World time/background modules; canonical setup is restored on failure |
| Context/prompt (`:36233-37833`) | World, ledger, Lore, NPCs, rules → context window/tool request | Reads timeline/provider, no authoritative commit; `worlds/turn-context.js`, World Lore, scene draft |
| Intent/preflight (`:32694-34397`, `34663-35453`) | Immutable player text, places/items/actors → ordered intent or fail-closed result | Model calls/repair; candidate only; `worlds/resolved-intent.js`, object resolution |
| Model transport/stream (`:34586-34661`, `37740-38262`) | Provider/model/schema/signal → stream, JSON or tool call | Network/timeout/audit; `worlds/model-client.js`, `horde-client.js` |
| Envelope/receipt validation (`:10392-11972`, `38263-38477`, `39319-39534`) | Tool/text/action IDs/schema → accepted or rejected receipt | Diagnostics, no uncontrolled commit; `worlds/turn-binding.js`, scene draft, checks |
| Rule/NPC/effect application (`:27969-28888`, `38477-38984`) | Validated action and session → effects/events/receipt | Working State candidate; existing action/effect/goal/perception modules |
| Narration guard (`:35454-35726`, `41422-41977`) | Confirmed effects/evidence → safe display/fallback | Model/UI text has no authority for physical state |
| Candidate commit (`:38263-39339`, `39033-39049`) | Candidate and expected version → persisted/published receipt | IDB shard, World state, then optional file mirror; `persistPreparedWorldTurn` + Working State |
| Recovery/fallback (`:39535-40500`, `41074-41388`) | Error/rejected receipt/snapshot → bounded repair or restored state | Model retry, diagnostic save, UI activation; existing Engine safety limits |
| Display/follow-up (`:40501-41072`) | Confirmed Turn/receipt/media → World view, BGM/TTS, optional Agent/memory | DOM/audio/async jobs outside atomic Turn |
| Replay/reroll/abort (`:32039-32536`, `41074-41388`) | Snapshot/take/signal → restored or new Turn | Timeline materialization, save and UI |

For nondeterministic model output, compare validated receipt, confirmed effect/event, version, persistence and semantic result; exact narration wording is not an appropriate gate. A model proposal is not canonical state (`docs/worlds/ARCHITECTURE.md`).

## Current transaction boundary and open risk

`worldTurnPersistenceFence` stores World ID, manifest, an Instance copy and a `committing` flag (`app.js:35783-35788`). Working State prepares a candidate and checks dirty coverage, invariants and receipt consistency (`worlds/working-state.js:203-218`, `240-355`). `persistPreparedWorldTurn` waits for `saveStateInFlight` and `worldSaveInFlight`, checks `worldStateVersion`, persists through `commitWorldMigrationAware` and only then publishes through `workingState.commit` (`app.js:3520-3544`, `worlds/working-state.js:207-216`). The `.liv_world` file mirror follows at `app.js:3548` and is outside the IDB transaction.

If a linked Turn is not finalized, the error path restores the prior snapshot and records diagnostics (`app.js:41074-41119`). A mirror failure after successful IDB commit/publication can throw before `linkedTurnFinalized` is set (`app.js:39044-39049`). Whether later diagnostic saves make all representations consistent is unproven without targeted failure injection. This is an open risk, not a reproduced defect claim.

```mermaid
sequenceDiagram
  participant UI as Player/UI
  participant Turn as executeWorldTurn
  participant Engine as World Engine
  participant Working as Working State
  participant DB as IndexedDB
  participant Mirror as .liv_world mirror
  UI->>Turn: input or reroll
  Turn->>Turn: lock, snapshot, fence, context
  Turn->>Engine: intent, proposal, binding
  Engine-->>Turn: validated actions and receipt
  Turn->>Working: effects on candidate
  Working->>Working: invariants and receipt check
  Working->>DB: persistPreparedWorldTurn + version check
  DB-->>Working: transaction confirmed
  Working-->>Turn: canonical candidate published
  Turn->>Mirror: update file mirror
  Mirror-->>Turn: success or error
  Turn-->>UI: display or diagnosis
```

## Proposed application boundary

`worlds/application/turn/` owns lifecycle controller, context adapter, direct/model intent, model transport coordination, legacy receipt adapter, commit coordination, recovery and narration guard. Existing `worlds/working-state.js`, `effect-registry.js`, `turn-binding.js`, `scene-draft.js`, `universal-checks.js`, `linked-world-actions.js`, perception and time modules remain the Engine authority. The World repository port should report `committed` and `mirrorStatus` separately after IDB, publication and file mirroring. This is a future contract, not a current storage change. Preserve serialized formats.

The internal cycle `worlds/npc-goal-actions.js:4` → `linked-world-actions.js` → late require back at `linked-world-actions.js:594` must retain Browser/Node timing until a tested injected goal-effect port replaces it. Phase 1 does not touch this cycle or the Turn/commit pipeline.
