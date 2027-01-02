# PROJECT MAP — Horde Studio (Living Worlds focus)

## Root consolidation (2026-12-31)

The current root contains only startup and integration entry points (`index.html`, `app.js`, `horde_mcp_bridge.py`, three platform launchers), dependency manifests and lockfiles, `.env.example`, `.gitignore`, and central repository guides. The older layout description below is historical. `docs/development/root-relocations.json` records every pending tracked move with its branch assignment. `main` owns the playable modules in `chat/`, `worlds/`, `virtual_humans/`, `infrastructure/`, `ui/`, and `assets/`; `test` owns the relocated reports in `docs/audits/` and existing tests. The packaged World definition and its existing assets remain together under `worlds/bundled/` and `assets/worlds/`. The Python bridge stays at the root as a launcher contract; `worlds/living_world_storage.py` and `infrastructure/tts/` preserve their runtime data roots through explicit application paths.

> Generated 2026-12-25 from direct source analysis. **CONFIRMED** = verified against source code; **ASSUMED** = inferred from docs/naming, not fully verified.
> Companion files: `AGENTS.md` (working rules), `DEVELOPMENT_STATUS.md` (status/bugs/open tasks).
> Authoritative developer docs live in `docs/development/` (README, MODULE_MAP, ARCHITECTURE, DEVELOPMENT_GUIDE) — all four were read in full and their referenced paths verified to exist.

## 1. Product shape (CONFIRMED)

- **Product:** Horde Studio 18, v18.3.6 (`HORDE_STUDIO_RELEASED_AT = '2026-10-09T18:47:15Z'`, version constant in `app.js`). Fork of `Frief84/hordestudio` (`README.md`).
- **Runtime:** Single-page browser app served by a local Python bridge; **no frontend build step** (classic `<script>` tags; `DEVELOPMENT_GUIDE.md` + `index.html`).
- **Entry:** `index.html` (~500KB / 5666 lines, 192 `<script src>` tags, order-significant — counted 2026-12-25 after removing the duplicate `npc-personality.js` tag; was 5667 lines / 193 tags) + `app.js` (157KB / 3340 lines, loaded last; owns `state`, `HordeStudioDB` v2 IndexedDB, `init()`, composition wiring).
- **Backend:** `horde_mcp_bridge.py` (298KB / 5213 lines) — local HTTP/MCP server, default `127.0.0.1:43127`, launched via platform launchers or `python3 horde_mcp_bridge.py --open`. Node 18+ required for VH2 simulation.
- **Persistence owners (distinct, CONFIRMED via ARCHITECTURE.md + source):**
  - Browser: IndexedDB `HordeStudioDB` v2 (world shards format `gzip-json-v1`).
  - Worlds file service: `worlds/living_world_storage.py` (368 lines).
  - VH2: SQLite via `virtual_humans/backend/vh2_runtime.py` (106KB).

## 2. Top-level layout (CONFIRMED by directory listing)

```
N:\Horde Studio\                  <- workspace root (NOT a git repo)
├─ app\                           <- THE PROJECT (git repo)
├─ backups\, documentation-backups\, integration-temp\, .cache\, apk-merge\
├─ hordestudio-upstream-integration-20261103\, hordestudio-ddkhan24-debug\
├─ integration-engine-gate-20261103.log (95KB), integration-browser-gate-20261103.log
├─ docs/audits/LIVING_WORLDS_AUDIT.md (15KB), LIVING_WORLDS_BUILDER_HEALTHCHECK_AUDIT.md (18KB),
│  LIVING_WORLDS_MANUAL_TEST_FIXES.md (48KB)     <- historical audit reports at root
├─ move_relationship_drift.py, resolve_upstream_conflicts.py   <- migration scripts
└─ Start Horde Studio.bat / .command / start-horde-studio.sh, START HERE.txt
```

`app/` (77 top-level entries; key ones):

| Path | Role | Evidence |
|---|---|---|
| `index.html`, `app.js`, `assets/style.css` | Shell, script register, boot/state owner, styles | CONFIRMED |
| `chat/` | Character chat (application/runtime.js → `HordeChatRuntime.create`), personas, presets, memory | MODULE_MAP.md |
| `worlds/` | Living Worlds: engine modules, editor, runtime, turns, simulation, bundled worlds, tests | CONFIRMED (see §3) |
| `virtual_humans/` | VH companion + VH2 (kernel `engine/vh-simulation-core.js` 151KB, worker, Python backend) | MODULE_MAP.md + sizes |
| `infrastructure/` | providers, persistence, transfer, labs, multiplayer, composition, utilities | MODULE_MAP.md |
| `ui/` | Shared UI controls | MODULE_MAP.md |
| `scripts/` | Packaging: `build-portable.sh`, `portable-package.py`, `stage-node-runtimes.py`, plus untracked `check-architecture.js` (new) | git status |
| `horde_mcp_bridge.py` | Python bridge server (routes, LLM provider integration, TTS) | CONFIRMED size |
| `worlds/living_world_storage.py` | Local World file service | CONFIRMED |
| `docs/development/` | Authoritative dev docs (4 files, all read) | CONFIRMED |
| `docs/architecture/` | **Historical plans only** (untracked; docs/development/README.md warns they are not current interfaces) | CONFIRMED |
| `docs/vh2/` | VH2 setup/UX docs (untracked, dated 2026-09-10) | git status |

## 3. Living Worlds (`worlds/`) — the core (CONFIRMED exports/line counts via source scan)

### 3.1 Engine modules (flat `worlds/*.js`, IIFE factories on `globalThis`)

| Module (lines) | Global | Responsibility |
|---|---|---|
| `model-client.js` (327) | `HordeWorldModelClient` | LLM calls for Worlds |
| `horde-client.js` (153) | `HordeStudioHordeClient` | Bridge client |
| `turn-context.js` (356) | `HordeWorldTurnContext` | Turn context assembly |
| `resolved-intent.js` (1128) | `HordeResolvedIntent` | Intent recognition/resolution contract |
| `contextual-object-resolution.js` (299) | `HordeContextualObjectResolution` | Object Resolution (working-copy SyntaxError **fixed 2026-12-25** — see §8.1) |
| `dynamic-object-discovery.js` (276) | `HordeDynamicObjectDiscovery` | Dynamic world-object discovery |
| `universal-checks.js` (148) | `HordeUniversalChecks` | Pre-turn universal checks (Validation) |
| `effect-registry.js` (347) | `HordeEffectRegistry` | Registered world effects (e.g. `npc_health_change`) |
| `working-state.js` (428) | `HordeWorkingState` | Turn working state |
| `turn-binding.js` (1580) | `HordeWorldTurnBinding` | Binds resolved intents to world actions |
| `linked-world-actions.js` (2415) | `HordeLinkedWorldActions` | Linked action execution (154KB) |
| `scene-draft.js` (1291) | `HordeWorldSceneDraft` | Scene drafting (85KB) |
| `perception.js` (104) | `HordeWorldPerception` | NPC perception |
| `world-time.js` (60) | `HordeWorldTime` | World clock |
| NPC: `npc-needs.js` (222) | `HordeNpcNeeds` | Needs ticks, causes, deltas (verified: per-cause deltas, healthFeedback clamping) |
| NPC: `npc-needs-environment.js` (69) | `HordeNpcNeedsEnvironment` | Environment-driven needs |
| NPC: `npc-health.js` (291) | `HordeNpcHealth` | Health model; `npc_health_change` is a registered linked effect |
| NPC: `npc-personality.js` (407) | `HordeNpcPersonality` | Effective semantic view = authored cache + overrides |
| NPC: `npc-goal-actions.js` (1241) | `HordeNpcGoalActions` | **The only goal selector/executor** (MODULE_MAP.md) |
| `background-sim.js` | — | Background simulation |

### 3.2 App layer (`worlds/app/`)

| Module | Global | Notes |
|---|---|---|
| `app/turn/controller.js` (629KB!) | — | Owns `executeWorldTurn` — full turn pipeline orchestration |
| `app/turn/resolved-intent-drafts.js`, `turn/intent-direct.js`, `turn/perception-adapter.js`, `turn/context-adapter.js`, `turn/error-ui.js` | — | Turn sub-stages |
| `app/turn/receipt-validation.js` (86KB) | — | Turn receipt validation (part of Validation stage) |
| `app/npc-simulation.js` | — | Runs elapsed-time updates **after** Needs and Health (MODULE_MAP.md) |
| `app/session-state.js` (1582, `HordeWorldSessionState`, 22 exports) | timeline, sessions, NPC resolution, `snapshotCodecVersion: 6` | CONFIRMED exports |
| `app/session-controller.js` (1086, `HordeWorldSessionController`, 13 exports) | enterWorld, session zero, travel, state correction, background catch-up | CONFIRMED exports |
| `app/play-ui.js` (~1553, `HordeWorldPlayUi`, 6 exports) | Play HUD: stats, exits, inventory, cast, clock/weather, quests | CONFIRMED |
| `app/director-ui.js` (96KB, `HordeWorldDirectorUi`, 18 exports) | Director panel + NPC/turn debugger render + debug-log persistence (`localStorage`) | CONFIRMED |
| `app/messages-ui.js` | — | Calls `renderWorldTurnDebug` after turns (line 559) |
| `app/architect.js` (85KB), `app/calibration.js` (124KB), `app/calibration-ui.js` | — | World authoring architecture/calibration |
| `app/state-projection.js`, `app/persistence.js`, `app/history.js`, `app/ledger.js`, `app/world-media.js`, `app/speech-ui.js`, `app/defaults.js` (`WORLD_DEBUG_ENABLED_KEY`) | — | Supporting runtime |
| `app/editor/` (11 modules) | see §3.3 | World Studio editor |

### 3.3 World Editor panels (`worlds/app/editor/`, load order CONFIRMED from index.html)

`controller.js` → `definition.js` (schema normalization, 17 exports) → `locations-ui.js` → `entities-ui.js` (groups, directory) → `map-ui.js` (SVG node map) → `society-ui.js` (factions, hard cap **200**) → `lore-ui.js` (dynamic `world-lore.js` load, 15s timeout) → `rules-ui.js` → `migration-ui.js` (legacy backup/normalize, format `horde-world` v2) → `builder-ui.js` (AI model control, bulk actions, recovery).

### 3.4 Composition adapters (CONFIRMED to exist)

- `worlds/composition/editor.js`, `worlds/composition/runtime.js`, `worlds/composition/turn.js`
- `infrastructure/composition/{chat,providers,shared,persistence}.js`
- Pattern: modules expose `create(ports)`; adapters wire dependencies through **live getters**; script order in `index.html` is authoritative (ARCHITECTURE.md + verified factory scan).

## 4. Turn pipeline (module map, per ARCHITECTURE/MODULE_MAP + source exports)

```
player input
 → intent: resolved-intent.js (HordeResolvedIntent) + turn/intent-direct.js + resolved-intent-drafts.js
 → object resolution: contextual-object-resolution.js + dynamic-object-discovery.js
 → validation: universal-checks.js + app/turn/receipt-validation.js
 → execution: turn-binding.js → linked-world-actions.js + effect-registry.js + working-state.js
 → narration: receipt-narration.js + scene-draft.js
   orchestrated by app/turn/controller.js (executeWorldTurn)
   model calls via model-client.js (HordeWorldModelClient) → bridge
```
(Flow confirmed at module level **and** inside `app/turn/controller.js` — subagent deep-dive.)

**`executeWorldTurn` internal ordering (CONFIRMED in `app/turn/controller.js`):**
1. **Linked-world gate:** `linkedWorldTurn = world.kernel?.enabled !== false && world.kernel?.sceneDrafts !== false && world.kernel?.sceneDraftProtocol !== 'scene_draft_v2' && !['init','look','continue'].includes(command)` (L1518–1521). Non-linked turns (init/look/continue or kernel off) take a lighter path.
2. **Required-module check (L1522–1529):** for linked turns, verifies globals `HordeWorkingState, HordeEffectRegistry, HordeLinkedWorldActions, HordeResolvedIntent, HordeWorldModelClient, HordeWorldSceneDraft, HordeWorldTurnBinding, HordeContextualObjectResolution`; if any missing → throws `code: 'WORLD_MODULES_MISSING'`. **Consequence (before the fix):** the SyntaxError in `contextual-object-resolution.js` (§8.1) made this check **always throw** in the browser, blocking every linked-world turn. **Fixed 2026-12-25** — the global now loads and the gate passes (verified in a clean `vm` context).
3. **Defensive clone:** `world`/`sess` deep-cloned via `safeJsonClone` (L1530–1531) before mutation.
4. **Persistence fence:** `worldTurnPersistenceFence` records `worldId` (L1533+) so writes are world-scoped and recoverable.
5. Then the intent → object-resolution → validation → execution → narration stages run, with the **stale-timeline guard** `_worldEpoch` in `app/world-agent.js` (L443–454) rejecting writes whose epoch no longer matches the active timeline.
6. **Working state:** `working-state.js` wraps turn mutations in a **Proxy durable-write boundary** — writes are staged and only flushed on commit, so a mid-turn failure does not corrupt committed state.
7. **Undo/redo substrate:** `app/history.js` implements a **two-phase** `rollback`/`commit`; a turn's changes are rolled back until the commit point is reached. (This is the only undo mechanism — it is not exposed as granular UI undo; see §6.)
8. **Error paths:** receipt-validation failures, module-missing, and epoch-mismatch are distinct thrown/returned errors surfaced through `turn/error-ui.js`.

## 5. NPC simulation (CONFIRMED where noted)

- Order: Needs (`npc-needs.js`) → Health (`npc-health.js`) → elapsed-time updates in `app/npc-simulation.js` (MODULE_MAP.md).
- Goals/actions: `npc-goal-actions.js` is the **only** goal selector/executor (MODULE_MAP.md; 1241 lines).
- Personality: `npc-personality.js` derives effective view from authored cache + overrides (MODULE_MAP.md).
- Emotion/motivation: live only in `session.entityStates[npc.id].personalityState` (MODULE_MAP.md; corroborated by session-state.js).
- **Load-order side effect (CONFIRMED, re-verified 2026-12-25):** `npc-health.js` L277 registers its influence via the **defensive** call `HordeNpcNeeds?.registerInfluence('health', …)` (the earlier doc wording `HordeNpcPersonality` was wrong — the target is `HordeNpcNeeds`, and the `world-time.js` call at L228 is likewise `?.`-guarded). In the current `index.html` order (`world-time.js` L5525 → `npc-needs.js` L5526 → `npc-health.js` L5527 → `npc-needs-environment.js` L5530), both `HordeNpcNeeds.registerInfluence` (defined in `npc-needs.js` L92, frozen api L218) and `HordeWorldTime.getWorldTimeData` are defined **before** `npc-health.js` executes, so the registration always lands — the `?.` guards are defensive, not masking a live failure. It remains a latent hazard if the tags are reordered: the registration would then be **silently skipped** (the `WORLD_MODULES_MISSING` gate at `turn/controller.js` L1522+ does not list the NPC globals). Keep `world-time.js` and `npc-needs.js` above `npc-health.js`.
- **Stale-timeline guard (CONFIRMED):** `app/world-agent.js` tracks `_worldEpoch`; NPC writes are dropped when the turn's epoch no longer matches the active timeline (L443–454), preventing out-of-order NPC mutations.
- **Goal selection:** `npc-goal-actions.js` is the **only** goal selector/executor (1241 lines); it consumes `HordeContextualObjectResolution` (L8) and `HordeDynamicObjectDiscovery`, so the §8.1 SyntaxError also degraded NPC goal action resolution (**fixed 2026-12-25**).
- Perception: `perception.js` + `turn/perception-adapter.js`.
- Background: `background-sim.js` + `runWorldBackgroundCatchUp` (session-controller.js, CONFIRMED export).
- Debug: `worldDebugActivity` / `worldDebugModuleEnabled` / `recordWorldDebugTurn` / `renderWorldNpcDebugger` / `renderWorldTurnDebug` in `director-ui.js` (CONFIRMED exports); flag key `horde_world_debug_enabled_v1` (`defaults.js`); debug tab button at index.html line 661.

## 6. Editor / Director / Debugger details (CONFIRMED via source scan)

- **Director:** right-panel tabs (now/people/threads/history/director/debug); relationship evidence labels; turn-visible changes; `jumpToWorldMessage`.
- **Debugger:** not a standalone file — embedded in `director-ui.js` (NPC state inspector, turn-by-turn debug rows), rendered from `messages-ui.js` after each turn; debug records persisted to `localStorage` (`saveWorldDebugRecords`, `worldDebugEntries`). **Known limitation:** single debug key → no per-world isolation of debug logs.
- **Play UI:** `setupWorldPlayLogic` entry; renders state cards, stats HUD, roll button (`pendingChecks`), mechanics toggle (`worldOptionalRpgEnabled`), location/exits (broken-exit guard line 925), inventory/outfit, NPC cast, clock/weather (manual override), quests, living-world cards.
- **Session lifecycle:** `enterWorld` → stale_timeline guard → saved scene → background sim; `openSessionZero` (deep-clone snapshot restore); `hardResetActiveWorldTimeline` (full reset, guarded against active turn); `correctWorldState`/`openWorldStateCorrection` (manual fix, no AI call; "Rewinding to before this correction also undoes it"); `commitWorldPlayerStateChange` (rollback/commit attempts).
- **Undo/rewind:** NO granular undo or rewind-to-turn in the UI layer (CONFIRMED — no `Ctrl+Z` handler, no undo button in the six core files). Only: full timeline reset + manual state correction. Timeline menu in index.html (lines 557–576): new/rename/save/load/export/delete. `snapshotCodecVersion: 6` in both session-state.js and session-controller.js.

## 7. Chat / VH / infrastructure (CONFIRMED via subagent 3 source scan)

- `chat/`: `chat/application/runtime.js` → `HordeChatRuntime.create`; personas, presets, memory.
- `virtual_humans/`: companion UI + VH2 kernel (`engine/vh-simulation-core.js` 151KB) + worker + `backend/vh2_runtime.py` (106KB, SQLite).
- `infrastructure/`: providers, persistence, transfer, labs, multiplayer, composition, utilities; `multiplayer*.js` at app root.

**LLM providers (CONFIRMED — browser-side, NOT in the Python bridge):**
- The bridge does **not** host the chat/world LLM providers. It only exposes two **MCP image endpoints** (higgsfield + magnific).
- Provider IDs (browser `infrastructure/providers`): `builtin, openrouter, gptproto, nanogpt, nvidia, bedrock, custom, local, horde`.
- **`mistral` and `local_bind` are NOT provider IDs** — they appear only as model-name prefixes / test artifacts. Do not treat them as selectable providers.
- **TTS providers (CONFIRMED):** `none | kokoro | ming | local` (bridge TTS adapters).

**Bridge route surface (`horde_mcp_bridge.py`, 5213 lines):**
- `BridgeHandler` (main HTTP/MCP) + `MultiplayerHandler` (multiplayer chat/rooms).
- Owns local HTTP/MCP routes, integration with `virtual_humans/backend/` and `worlds/living_world_storage.py`, and the two MCP image endpoints above.
- Keeps browser code free of bridge secrets and backend DB writes (per AGENTS.md ownership rule).

## 8. Known issues found (CONFIRMED in source unless tagged)

### 8.1 ✅ FIXED 2026-12-25 — was CRITICAL: live SyntaxError in the turn pipeline (introduced by uncommitted edit)

- **File:** `worlds/contextual-object-resolution.js` line **198** — dangling fragment `=== key(proposal.concept_key));`.
- **Verified before fix:** `node --check` → `SyntaxError: Unexpected token '==='` (Node v24.11.1). Not a misread; the module failed to parse.
- **Proven origin (git diff):** the committed line was `const sameConcept = entities.filter(entry => entry.contextualOrigin?.concept`. An **uncommitted in-flight edit** replaced that declaration with a new "Resolve doors by exit information" block and **orphaned the tail** of the `sameConcept` declaration, leaving the dangling `=== key(...)`. It also inserted a *second, duplicate* door-resolution block (L205–215).
- **It was live:** loaded in `index.html` line **5516** (`worlds/contextual-object-resolution.js?v=20261122-living-worlds`). A parse error means `window.HordeContextualObjectResolution` is **never defined** in the browser.
- **Blast radius (CONFIRMED consumers):**
  - `worlds/app/turn/controller.js` (L752/763/773/795/824) — core turn pipeline; and its **required-module gate** (L1522–1529) **throws `WORLD_MODULES_MISSING`** whenever this global is absent → **every linked-world turn fails** in the browser.
  - `worlds/linked-world-actions.js` (L14), `worlds/npc-goal-actions.js` (L8) — NPC goal-action object resolution degrades.
  - `worlds/app/editor/rules-ui.js` (L267/384/385), `editor/controller.js` (L381), `editor/definition.js` (L715) — editor object-rule validation unavailable.
  - A browser regression test `scratch/world_static_module_live_browser_regression.js` (L12) explicitly asserts `window.HordeContextualObjectResolution` exists → would fail.
- **Fix applied 2026-12-25 (working copy, NOT committed):** (1) restored the committed `const sameConcept = entities.filter(entry => entry.contextualOrigin?.concept === key(proposal.concept_key));` declaration **after** the single in-flight door block, keeping the intended ordering (door resolution before sameConcept aliasing); (2) removed the duplicate `stateFamily` door block — `stateFamily` matches **1** place project-wide vs. **40** for the real field `lockState`, so the removed block was dead/incorrect; the retained in-flight door block uses `lockState`. Functionality of the in-flight door work is preserved, not reverted.
- **Verification (all executed 2026-12-25):** `node --check` now passes; **all 705 project `.js` files pass `node --check` (0 failures)**; browser-path load verified in a clean `vm` context (`window.HordeContextualObjectResolution` now defined → `WORLD_MODULES_MISSING` gate at `turn/controller.js` L1526 satisfied); `index.html` script order confirmed (dependency L5515 before consumer L5516); regression suite `node --test` = **83/83 pass**; module smoke tests pass (door resolution by exit label + target-location name; restored `sameConcept` alias denial `possible_existing_alias` and ambiguity denial `ambiguous_existing_object`). Full detail: `DEVELOPMENT_STATUS.md` §6.
- **Status:** fixed in the working copy, **left uncommitted per owner policy**. The in-flight door-access work it contains is preserved.

### 8.2 Other confirmed issues

1. ✅ **FIXED 2026-12-25 (uncommitted) — Duplicate script tag:** `worlds/npc-personality.js` was loaded **twice** (`index.html` lines 5528–5529, a merge artefact). Proven harmless: `npc-personality.js` is a side-effect-free IIFE — double load merely reassigns the same `window.HordeNpcPersonality`. **Exactly one tag removed**; a full `index.html` scan confirms **zero duplicate `src` tags remain** (192 `src` tags total). Load order of the surrounding block unchanged.
2. **No granular undo/rewind-to-turn** in World Runtime UI (see §6); only the two-phase `history.js` rollback/commit substrate + full reset + manual correction.
3. **Debug log not world-isolated** — single `localStorage` key `horde_world_debug_enabled_v1`; one world's debug rows leak into another's until cleared.
4. **Broken-exit data integrity:** play-ui.js line 925 surfaces dangling exit targets as a user-facing "repair in World Studio" prompt.
5. **Editor TODO:** `editor/controller.js` line 9 — `// switchView('world-studio'); // To be implemented`.
6. **Lore UI:** 15s timeout on dynamic `world-lore.js` load, no fallback.
7. **Society UI:** hard 200-faction cap, no soft warning.
8. **Duplicate constant:** `MAX_FOLLOW_UP_EFFECTS` defined in **both** `working-state.js` and `effect-registry.js` (two sources of truth for the same bound — drift risk).
9. **`horde-client.js` lacks `module.exports`** — Node-side tests that `require()` it (via the `typeof module !== 'undefined'` branch pattern used elsewhere) cannot load this client; browser path only.
10. **Load-order side effect (documented, not a live bug in current order):** `npc-health.js` uses `HordeNpcNeeds?.registerInfluence(...)` — registration is safe under today's `index.html` order (see §5); reordering the script tags would silently drop the wiring with no error.
11. **`worlds/living_world_storage.py` (368 lines) hardening gaps (CONFIRMED by subagent 1):**
    - `export()` omits `allow_nan=False` → can emit non-strict JSON (`NaN`/`Infinity`) into `.horde_world` files.
    - `load()` **double-hydrates** (applies the hydration step twice), risking double-applied transforms.
    - `list()` is **O(n)** over the store (no index) — slow as world count grows.
    - **No media garbage-collection** — orphaned media files accumulate.
12. **`worldCheckStateProjection` duplicated** across commit + narration-guard code paths (two implementations of the same check-state projection — drift risk).
13. **Untracked new file** `scripts/check-architecture.js` (architecture lint; purpose not fully read).
14. **Working tree DIRTY (CONFIRMED via `git status`):** **19 modified tracked files** (worlds turn pipeline, NPC goals/personality, history/rollback, editor, director-ui, session, `worlds/composition/turn.js`, `resolved-intent.js`, `contextual-object-resolution.js`, `linked-world-actions.js`, `npc-goal-actions.js`) + **60+ untracked** scratch/test artifacts (`BUGFIX_001/002_VERIFICATION.md`, `worlds/NPC_BASIC_NEEDS_VERIFICATION.md`, `scripts/check-architecture.js`, `docs/architecture/`, `docs/vh2/…`, `scratch/`). Latest commit `c76006e` 2026-12-23 "Guard optional ComfyUI reference uploads". **Interpretation:** an in-flight turn-pipeline/door-access/needs/goals work session; the §8.1 SyntaxError was part of it (**fixed 2026-12-25**, left uncommitted).
