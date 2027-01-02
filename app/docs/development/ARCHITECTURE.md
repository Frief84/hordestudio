# Application architecture

WP03 vehicle commands are recognized before a World model turn. The existing
transport parser grounds them in authored exits or the current cabin trip;
the session controller performs validated mutations and saves them through
the same rollback wrapper used by the vehicle UI. World definitions sent to
the local file bridge omit separately stored `mediaAssets`, matching the
IndexedDB World manifest and avoiding JSON serialization of media handles.
Portable tree staging reads the local committed `main` ref because the shared
integration checkout can have a different `HEAD` after branch-sync commits.

Horde Studio is a browser application served by a local Python HTTP/MCP bridge. The main UI uses classic scripts and shared global bindings, with domain factories created through composition adapters. There is no frontend compilation step. Node.js is used by VH2 simulation workers and release tooling. Browser state and local backend state have separate owners.

The repository root contains `index.html`, `app.js`, `horde_mcp_bridge.py`, the three platform launchers, dependency manifests and lockfiles, `.env.example`, `.gitignore`, and central repository documentation. Shared browser code lives in `infrastructure/` and `ui/`; domain code lives in `chat/`, `worlds/`, and `virtual_humans/`. Styles and the favicon live in `assets/`. Test and audit code belongs to `test` even when its files share this working tree.

## Startup and module loading

`Start Horde Studio.bat`, `Start Horde Studio.command`, and `start-horde-studio.sh` launch `horde_mcp_bridge.py --open`. The bridge serves `index.html`, static assets, API routes, and the separate `virtual_humans/frontend/vh2.html` workspace. Opening `index.html` directly bypasses required services.

`index.html` is the browser script register. Its order is significant: shared product scripts and VH engines load first; World engine helpers and bundled World definitions precede World Editor and Runtime modules; chat, shared UI, provider, and persistence modules follow; `infrastructure/composition/`, `worlds/composition/`, and `virtual_humans/composition/` wire factories near the end; `app.js` loads last. Workers are loaded by their callers, not by the page. A new classic script must load before its consumer and before its composition adapter.

`app.js` retains the application shell and compatibility bindings after modularization. It defines `HordeDB`, the shared `state`, storage/load orchestration, HTTP/provider helpers still used by ports, navigation and setup functions, and legacy entry points. Its `init()` loads saved state, attaches domain UI and event handlers, starts optional runtimes, renders the library, then schedules background work. It should not become the home for new domain rules.

## Factories, state, and boundaries

Most extracted browser modules expose a named global API with `create(ports)` (some also support CommonJS for tooling). The composition files provide live getter/setter ports from `app.js` and other modules, lazily cache instances, and preserve legacy function names. Read the owning factory and adapter together before changing a port. These adapters are wiring, not a second implementation of product behavior.

`state` in `app.js` is the shared application snapshot. Domain modules receive access through ports; they own interpretation of their own records. `HordeDB` persists browser state in IndexedDB. World timelines also use sharded browser records and the local `worlds/living_world_storage.py` file service; migration and recovery are coordinated by `worlds/app/persistence.js` and `infrastructure/persistence/state.js`. Chat continuity/episodic memory lives under `chat/memory/`; World memory under `worlds/memory/`. VH2 life and conversations use the Python SQLite service in `virtual_humans/backend/`, accessed over bridge routes. Do not equate browser and backend saves or write one product's schema from another.

## Domain integration

### NPC activity lifecycle

`worlds/npc-goal-actions.js` is the single selector and action proposal path.
World Editor authored long-term definitions and runtime situational definitions
share `entityStates[npcId].goalStates` and stable IDs. Subgoals use `goalParentId`
and `goalDependencies`; a proposed plan has no effect until the existing linked
action executor commits it. Selection combines configured priority rules,
needs, personality risk, known adverse events, and authored `requiredSkills`.
Unavailable skills block a plan step. The selector retains suspended snapshots
and reactivates them after a competing goal completes. `worlds/app/npc-simulation.js`
applies confirmed need effects and uses the existing World Agent proposal port.
The bounded Director trace shows candidates, blockages, plans, and committed
events. Phase 3 adds `entityStates[npcId].activityRegister`: one stable activity
ID per NPC, goal ID, and recurrence. `syncNpcActivities` derives the seven
lifecycle statuses from the goal selector, records simulated active minutes,
progress, confirmed event IDs, completion proof, and every transition reason.
The register is part of the ordinary timeline state, so save, reload, and
rewind use existing session persistence. It cannot apply world effects.
Basic NPC survival uses the same situational goal pool, selector, activity
register, known-place routing, and linked action executor. An authored
`environmentProfile.foodAccess` or `waterAccess` above zero explicitly enables
abstract food or water at that location. Other abstract facilities use the
optional `location.basicSupply` map. Concrete entries reference an existing
item or interactable by ID. Items pass through `item_transfer` and
`item_consume`, so finite quantities decrease in the existing inventory state.
Reusable interactables and abstract facilities pass through the registered
`supply_use` effect, which checks presence and availability before a committed
event can provide proof to `NpcNeeds.applyConfirmed` or targeted
`NpcHealth.applyConfirmed` treatment. No supply is inferred from prose or
semantic environment caches. Existing worlds without an explicit supply
declaration keep their previous goal behavior.
`npc-simulation.js` records directly visible local items through the existing
knowledge port, executes known-place searches, and gates authored activity
durations on simulated time. The Director exposes the register and transition
trace. Schedule synchronization keeps its existing arbitration and can run
alongside the lifecycle. Relationship driven choices and social cooperation
remain later work. See `worlds/tests/NPC_ACTIVITY_BENCHMARK.md` for evidence.

- **Chat:** `chat/application/` runs messages and sessions; `chat/characters/`, `chat/personas/`, `chat/presets/`, and `chat/rooms/` own their records and UI. Provider calls and common presentation facilities are shared through ports.
- **Worlds:** `worlds/app/editor/` owns authoring; `worlds/app/` owns play UI, session state, and World-specific persistence. `worlds/app/turn/` coordinates one turn. Engine files in `worlds/` resolve intent, validate linked actions and effects against working state, and support perception, time, and simulation. Turn narration must follow validated/committed outcomes. Bundled Worlds register from `worlds/bundled/`.
- **Living Worlds NPC personality:** Authored persona, background, goals, settings, and the validated semantic cache live on the World entity definition. `worlds/npc-personality.js` derives a read-only effective semantic view from that cache and author overrides; changes to source text make the cache stale. The Editor requests a second model verdict for each semantic candidate; author overrides take precedence in the effective view. Emotion, motivation, and development data live only in `session.entityStates[npc.id].personalityState`, so normal timeline persistence, snapshots, and branching own them. `worlds/app/npc-simulation.js` runs elapsed-time updates after Needs and Health. `worlds/npc-goal-actions.js` remains the goal selection and action boundary; it assigns stable `goalId` values and stores independent snapshots in `session.entityStates[npc.id].goalStates[goalId]`, migrating legacy text keys when selecting goals. Confirmed effects and their event IDs prove goal completion. Personality contributes scores and subjective risk, but never changes Needs, Health, movement, or resources. The World Editor uses `HordeWorldModelClient.json` only for author-triggered semantic interpretation. Debug records use the existing bounded Director trace.
- **Virtual Humans:** `virtual_humans/engine/companion-*` and `frontend/companion-*` implement the browser companion experience. VH2 uses `engine/vh2-*`, `frontend/vh2*`, and the `backend/vh2_*` service for persistent life simulation, media, providers, and calls. The browser and backend communicate through explicit bridge routes; the VH2 worker can use Node.js.
- **Multiplayer:** `infrastructure/multiplayer/multiplayer.js` and `infrastructure/multiplayer/multiplayer-engine.js` implement the client and turn engine, `infrastructure/multiplayer/application.js` adapts shared state, and the bridge and `multiplayer-relay/worker.js` serve LAN/relay paths. The host owns canonical campaign state.
- **Media and providers:** `infrastructure/providers/` owns catalogs and provider settings. `worlds/video-worlds.js` owns Video Adventures, while `virtual_humans/frontend/` and `worlds/app/` own product-specific media UI. The bridge handles MCP/OAuth, local speech, external media proxy routes, and provider jobs. Direct provider keys can live in browser settings; MCP OAuth tokens stay in the bridge.

## Packaging and current constraints

`scripts/build-portable.sh` stages root runtime files, `scripts/portable-package.py` copies named runtime trees, `scripts/stage-node-runtimes.py` includes verified Node binaries, and portable verifiers check the staged app. New runtime paths must be accounted for in these lists and in the bridge's static route map when served separately. Private settings, databases, logs, and scratch content are excluded.

The architecture still has broad shared globals, a large `app.js`, script-order coupling, and many live getter/setter ports. World and VH2 persistence have distinct recovery paths. Existing cross-module cycles and compatibility bindings are intentional constraints for changes here; follow the current interfaces rather than assuming an idealized layered design.
# World Health Check survival validation (Phase 3.4)

The World Editor keeps directory completeness, reference validation, structural lint,
schedule analysis, static NPC supply validation, production tick simulation, and AI
Deep Audit as separate checks. Directory readiness measures filled fields and is not
a survival score. The former Autonomy Health card is a static schedule analysis.

Static supply validation runs against an isolated initial session and uses the
authored NPC place awareness plus `findWorldTravelPath` with the NPC ID and session.
It checks declared food, water, sleep, rest, hygiene, and medical supply, concrete
stock, and competing NPC access. A reachable option is only an initial condition;
future survival requires simulation.

The survival check clones the editor draft, initializes it through the production
timeline reset path, and advances `runLivingWorldTick` at the authored World time
step. The tick itself processes NPC Goals at ten minute intervals during longer
turns. The checker reads committed supply and consume events and NPC state; it
never saves the probe session or calls a model. Cancellation discards the probe
without publishing a completed result. NPCs must actually know supply locations
under the normal place awareness rules; merely declaring a resource does not
make it discoverable.
