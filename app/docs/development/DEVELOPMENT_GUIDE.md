# Development guide

## Run locally

From the repository root, use the platform launcher (`Start Horde Studio.bat`, `Start Horde Studio.command`, or `start-horde-studio.sh`), or run `python3 horde_mcp_bridge.py --open` from `app/`. The Windows launcher prefers a root or app-local `.venv`, then `uv`, then system Python. The bridge defaults to `127.0.0.1:43127`; `.env.example` documents optional settings. A source checkout needs Node.js 18+ for VH2 simulation (or `HORDE_NODE_EXECUTABLE`). Reload the browser after editing classic scripts or styles; there is no frontend build step. Do not launch the UI from a `file:` URL.

## Change an existing feature

1. Find the owning row in [MODULE_MAP.md](MODULE_MAP.md). Read that module, its composition adapter, and direct caller. For shared state or startup, also read the relevant part of [ARCHITECTURE.md](ARCHITECTURE.md).
2. Keep behavior in the owning domain: chat model/session/preset behavior in `chat/`, authored Worlds in `worlds/app/editor/`, World turn semantics in `worlds/` engines and `worlds/app/turn/`, companion behavior in `virtual_humans/`, and common provider/UI infrastructure in `infrastructure/` or `ui/`.
3. Keep changes to persisted shapes, import/export, and recovery coordinated with the owning persistence module. Exercise an isolated fixture for any stateful change; do not use a productive campaign or life as a test database.

## Add a browser module

Choose a domain directory and a small public API, usually `create(ports)` on a named `Horde*` global. Inject the state, service functions, and callbacks it actually needs; use live getter/setter ports when a value changes after startup. Register the factory in `index.html` before its consumers. Add or extend the domain's composition adapter under `infrastructure/composition/`, `worlds/composition/`, or `virtual_humans/composition/`; load the adapter before `app.js`. Wire a setup call from `app.js` only when the module needs startup or UI activation. Check worker scripts separately because they are loaded by callers. Preserve existing compatibility entry points and script order.

## Add a backend route

Put HTTP dispatch in `BridgeHandler` in `horde_mcp_bridge.py`, and put substantial domain behavior in the appropriate backend service: `virtual_humans/backend/vh2_*.py`, `worlds/living_world_storage.py`, or the existing bridge integration. Respect origin and loopback checks, input validation, and response/error conventions. Add separately served frontend/worker files to the bridge static route map. Keep MCP OAuth tokens and SQLite writes in backend code; direct provider keys may be held in browser settings. Match the browser caller's request and response shape.

## Shared state and persistence

`app.js` owns the shared `state`, `loadState()`, save orchestration, and `HordeDB`; `infrastructure/persistence/` adapts shared persistence. World sessions have browser shards and a local file service through `worlds/app/persistence.js`; World turn commits must remain consistent with both. Chat memory lives in `chat/memory/`. VH2 life state lives in backend SQLite through `/vh2/*` routes. Extend only the relevant schema, migration, import/export, and recovery path. Do not store provider credentials in project exports or bundled data.

## Author basic NPC supply

The Locations editor's Supply & commerce tab offers optional basic supply rows for food, water, sleep,
rest, hygiene, and medical care. Food and water in abstract mode write the
existing `environmentProfile.foodAccess` and `waterAccess` values. Other
abstract modes write `basicSupply.<kind> = { mode: 'abstract' }`. Concrete mode
writes `basicSupply.<kind> = { mode: 'concrete', entityId: '<existing id>' }`.
For finite consumables, create an item at that location with a positive
quantity; the NPC takes and consumes units through the existing inventory
reducers. A concrete interactable is reusable and must be located at the
configured place. No supply field is required for older worlds. Keep semantic
environment cache values separate from authored access values: only authored
values grant abstract supply. Phase 3.3 deterministic fixtures and tests live
under `worlds/tests/phase33/`.

## Bundled Worlds and assets

Browser World definitions live in `worlds/bundled/` (with the existing root `worlds/bundled/policy-panic-world.js`); add a new script to `index.html` before World Editor/Runtime registration and keep media under the appropriate `assets/` path. Treat prompts, descriptions, dialogue, and narrative strings as content. VH2 geography packs use `world-packs/catalog.json` and pack JSON files; `virtual_humans/backend/vh2_world_packs.py` handles installed packs. Bundled human assets use `assets/bundled/` and the `virtual_humans/bundled-humans.js`/`virtual_humans/human-package.js` path. Confirm the new path survives portable staging.

## Portable package and checks

`scripts/build-portable.sh` copies explicit root files, stages the `TREES` in `scripts/portable-package.py`, includes pinned Node runtimes, then invokes portable verifiers. Update the explicit root list or tree list when adding a runtime path; check bridge static serving for separately routed files. Keep private state and symlinks out of archives. Use the existing focused check for the touched domain; release workflows in `.github/workflows/` run broader browser, VH2, and package checks. Do not treat historical migration inventories as release gates.

## Branch split and publishing

The shared working tree in `app/` contains the union of both branches.
`main` holds only the playable application; `test` holds only test and
audit material. Never merge `main` and `test`. Publish with the local
sync tool in the workspace root (`../sync-branches.py`); run it from
anywhere with `python ../sync-branches.py <command>` (from `app/`),
or with `python .\sync-branches.py <command>` from the workspace root.
It defaults to this repository and to the local-only assignment store
`<workspace root>/.branch-assignments.json` (`--repo` / `--assignments`
override both).

```powershell
python .\sync-branches.py fetch
python .\sync-branches.py status [--fetch]
python .\sync-branches.py assign <path> main|test
python .\sync-branches.py unassign <path>
python .\sync-branches.py assignments
python .\sync-branches.py check <main|test> [--dry-run]
python .\sync-branches.py pull <main|test> [--dry-run] [--yes]
python .\sync-branches.py commit <main|test> "<message>" [--yes]
python .\sync-branches.py push <main|test> [--dry-run]
```

Assign new files before committing (unassigned files block every
commit); generated artefacts stay local only. Run `check` and
`pull --dry-run` first, then commit and push per branch only (never
forced). The branch-specific `.gitignore` is never auto-committed.

## Conventions and commits

Write developer documentation and source comments in English. Keep public interfaces and data formats stable unless the task calls for a change. Prefer an owning module and explicit port over another global dependency. Document new boundaries, route registration, storage behavior, and packaging requirements here. Before a production commit, inspect `git status`, review the diff and staged paths, run relevant existing checks, and keep scratch files, local databases, secrets, and generated reports out of the commit. The commit message should describe the actual behavior or documentation change; do not mix unrelated work.
# Phase 3.4 World Health Check verification

Run the survival integration check with `node worlds/tests/phase34_survival_browser.test.js`
against the current local bridge. It opens an isolated browser context and uses the
Phase 3.3 fixture Worlds with explicit NPC place knowledge. The production
simulation otherwise treats undeclared supply places as unknown. Use
`node worlds/tests/phase33/survival.test.js` for the established engine fixture
coverage and `node scripts/check-engine.js` for the engine gate.

The local bridge must serve both `/living-worlds/list` and `/living-worlds/catalog`.
Check `/health` after a launcher restart and request each loaded engine script from
the live process. Browser IndexedDB stores are origin scoped; run cross browser
tests in isolated profiles and inspect conflicts before any cleanup. A failed
bridge probe leaves local browser Worlds visible and reports that central sync
did not complete.
