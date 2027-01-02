# Horde Studio agent guide

Root consolidation (2027-01-02): Keep launchers at the repository root. Keep `index.html`, `app.js`, the externally used `horde_mcp_bridge.py` entry point, central manifests, lockfiles, and application guides in `app/`. Place product files in their mapped owner under `chat/`, `worlds/`, `virtual_humans/`, `infrastructure/`, `ui/`, or `assets/`. See `docs/development/root-relocations.json` for pending old/new paths and the branch owning each move. The workspace root `sync-branches.py` and its `app/docs/development/` reference copy must have matching SHA-256 hashes. Local-only Scratch inputs are classified without blocking commits.

> **Companion analysis (2026-12-25):** [PROJECT_MAP.md](PROJECT_MAP.md) (structure/ownership) and [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md) (git state, bugfixes, known issues, open tasks).
>
> **⚠ Critical current-state gotchas (verified 2026-12-25):**
> 1. ✅ **Fixed 2026-12-25 (uncommitted):** `worlds/contextual-object-resolution.js` line 198 had a **live SyntaxError** from an uncommitted in-flight edit (`window.HordeContextualObjectResolution` never loaded, `app/turn/controller.js` threw `WORLD_MODULES_MISSING`, **breaking every linked-world turn in the browser**). The module now parses, loads in the browser, and the `WORLD_MODULES_MISSING` gate passes — fix left uncommitted per owner policy. See PROJECT_MAP.md §8.1.
> 2. ✅ **Fixed 2026-12-25 (uncommitted):** `worlds/npc-personality.js` was loaded **twice** in `index.html` (lines 5528–5529) — merge artefact; one tag removed (proven harmless: side-effect-free IIFE), full scan confirms zero duplicate tags remain. Related: `npc-health.js`'s `?.` influence registration is defensive and **active** under the current script order — keep `world-time.js` and `npc-needs.js` **above** `npc-health.js` if you ever reorder tags.
> 3. The working tree is **dirty (19 modified tracked files + 30+ untracked artifacts)** — in-flight turn-pipeline/door-access/needs/goals work. Stage only task files; never bulk-commit or revert without the owner.

Start with [docs/development/README.md](docs/development/README.md), then read only the section of [MODULE_MAP.md](docs/development/MODULE_MAP.md) for the feature you are changing. Use [ARCHITECTURE.md](docs/development/ARCHITECTURE.md) for boot, state, and integration contracts; use [DEVELOPMENT_GUIDE.md](docs/development/DEVELOPMENT_GUIDE.md) for registration and packaging steps. Treat the current source and `index.html` script order as authoritative. Historical plans under `docs/architecture/` are reference material, not current interfaces.

## Ownership and boundaries

- `chat/` owns character chat, sessions, rooms, personas, presets, presentation, and chat memory. `worlds/` owns World Editor definitions, World Runtime state, turns, simulation, and World memory. `virtual_humans/` owns Virtual Humans and VH2 life state. `infrastructure/` owns cross-product persistence, providers, transfers, and composition; `ui/` owns shared controls.
- `app.js` owns the legacy shared bindings, startup, state orchestration, and compatibility entry points. Keep domain rules in their owner. Existing modules expose `create(ports)` factories; composition adapters wire their dependencies through live getters. Preserve those contracts and script order.
- The Python bridge, `horde_mcp_bridge.py`, owns local HTTP/MCP routes and integration with `virtual_humans/backend/` and `worlds/living_world_storage.py`. Keep browser code free of bridge secrets and backend database writes.
- Preserve existing data formats, public behavior, UI, and recovery paths unless the task explicitly changes them. Use isolated fixtures for tests; never write test data to productive worlds, characters, chats, humans, or timelines.

## Working method

1. Locate the owning directory in the module map. Inspect the specific module, its composition adapter, and its direct callers. Avoid loading all of `app.js`, all VH2 files, or unrelated source trees into a limited context window.
2. Before adding a module, identify its owner, public factory or route, state dependencies, load order, and portable package path. Update the developer docs when a boundary or workflow changes.
3. Keep source comments and all new or updated documentation in clear English. Preserve user-facing text, prompt and world content, and third-party notices when doing comment-only work.
4. Check the working tree before staging. Stage only task files, review the staged diff, and follow the requested commit boundary. Do not stage scratch artifacts or historical migration reports.
5. After editing any classic-script module, verify it parses (`node --check <file>`) — a single parse failure in a live-loaded module silently removes its global and breaks every dependent consumer (see the 2026-12-25 `contextual-object-resolution.js` incident).

## Branch workflow (`main` vs `test`)

**Development happens in the shared local project directory**
(`app/`, one working tree containing the union of both branches'
files). The two branches are separate file inventories on the same
remote; no file is maintained in both branches (except the
branch-specific `.gitignore`, which is never auto-committed).
Never use full branch merges between `main` and `test`.

- **`main` is the playable application only**: productive source code,
  playable worlds and runtime resources, root launchers, installation and
  packaging scripts (`scripts/build-portable.sh`,
  `scripts/portable-package.py`, `scripts/portable/*`,
  `scripts/stage-node-runtimes.py`), and the complete user,
  architecture and developer documentation, including the release
  notes and the change table in `docs/releases/`.
- **`test` holds exclusively test and audit material**: automated
  tests (`scratch/`, `worlds/tests/`), test worlds and fixtures,
  test helpers, the engine gate (`scripts/check-engine.js`) and all
  verification scripts (including `scripts/verify-portable-*.py`),
  benchmarks and baselines, historical audit and repair reports, and
  worth-keeping test artefacts. `test` alone is not a runnable app.
- **Publish with the local sync tool** (`sync-branches.py`, kept
  untracked at the repository root, next to `app/`).
  It works on the shared working tree without switching branches:
  - `sync-branches.py fetch` (or `status --fetch`) — fetch both
    `origin/main` and `origin/test` without switching branches;
    `status [--fetch]` gives one overview for both branches
    (ahead/behind, modified, deleted, unassigned new files).
  - New files must be explicitly assigned first:
    `sync-branches.py assign <path> main|test` (see
    `assignments` / `unassign <path>`). The assignment store is
    local only: `<workspace root>/.branch-assignments.json`.
    Unassigned new files block every commit; generated artefacts
    (logs, caches, builds) are detected and stay local only.
  - `sync-branches.py check <branch> [--dry-run]` — conflict check
    between the working tree and `origin/<branch>`; `pull <branch>
    [--dry-run] [--yes]` applies only remote-only changes and
    never overwrites or deletes local work. The branch-specific
    `.gitignore` is never auto-committed or pulled over.
  - `sync-branches.py commit <branch> "<message>" [--yes]` then
    `sync-branches.py push <branch> [--dry-run]` — separate,
    per-branch commit and push, never forced. Productive changes
    go to `main`, test and audit changes go to `test`.
  - **Sync tool: one maintained copy, one reference copy.** The
    workspace-root `sync-branches.py` is the only copy that is ever
    edited or executed. `docs/development/sync-branches.py` (`main`)
    is a versioned reference snapshot for recovery only — never edit
    it directly and never run it. To update it, copy the workspace-root
    file over it, verify the SHA-256 hashes match, then commit it to
    `main` with the sync tool itself. To recover a lost workspace-root
    copy, restore `docs/development/sync-branches.py` (or a timestamped
    backup under `backups/sync-tool/<timestamp>/`, which also carries
    `.branch-assignments.json` and a `SHA256SUMS.txt`) to the workspace
    root, then run `sync-branches.py assignments` to check the restored
    assignment store. The assignment store is local-only state and
    must never be published to either branch.
- **Run tests from the shared working tree** (it already contains
  both inventories at their relative paths), then run the engine
  gate, Phase 3 / Phase 3.2 and benchmarks there. Never weaken a
  test to make it pass.
- **Packaging verification runs from the shared working tree**,
  because `scripts/build-portable.sh` calls the verification
  scripts that live on `test`. The portable package itself must
  contain only the playable application from `main`.
- Keep community release notes in `docs/releases/` plain and free of
  internal function names, file paths and implementation details;
  keep technical evidence in the change-audit appendix.
