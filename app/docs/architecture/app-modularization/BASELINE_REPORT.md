# Phase 0 local baseline

This report records the source state before Phase 0.2. Tests used a `git archive` copy of `HEAD` in `N:/Horde Studio/integration-temp/architecture-phase0-20261212-3f92b1b8/source`, with a separate `HORDE_CONFIG_DIR`; no productive profile or timeline was used.

| Property | Observation / evidence |
|---|---|
| Branch | `main` (`git branch --show-current`) |
| Commit | `3f92b1b8f5c2aa0e1bc85b988f2cbff0349201d6`, “Fix Living Worlds NPC arrival and goal regressions”, 12 Dec 2026 14:16:18 CET |
| Tracked changes before task | None (`git status --short --untracked-files=no`) |
| Existing untracked architecture docs | `docs/architecture/app-modularization/` from initial analysis |
| Other untracked work | Existing scratch files and images were left untouched |
| Code version | `18.3.6`; release date `2026-10-09T18:47:15Z` (`app.js:13-14`) |
| `app.js` | 4,606,443 bytes, 68,765 physical lines, SHA-256 `3FDAE2F3C3B7FA5AC0AF4AFC9E91338C43339925A41DC8AA2181A53709B64F34` |
| Git blob identity | `git hash-object app.js` = `git rev-parse HEAD:app.js` = `55950771ab538f4f32c1def6ecc9ddf7176f3e9f` |
| AST inventory | 8,156 function nodes, 266 top-level variables, 2,839 direct DOM selectors, 244 direct event/timer/observer calls |

The original inventory has 8,156 functions and 14 selected load-time entries. `Phase 0 target` preserves the first 45-target proposal, `Phase 0.1 target` the 90-target refinement and `Proposed target` the current 98-target product map.

## Runtime and source packaging

`index.html:5469-5527` loads 59 ordered classic scripts, ending with `app.js`; `worlds/bgm-player.js` is dynamically imported (`app.js:6296`). Python has 146 distinct explicit `STATIC_FILES` routes (`horde_mcp_bridge.py:274-442`) and limited `STATIC_MEDIA_ROOTS` (`:443-450`); two `serve_app_file` paths use that allowlist (`:3834-3862`, `4113-4149`). `scripts/portable-package.py:12-46` copies public trees, including World, VH2, bundled assets and deployment files. The portable ZIP verifier checks archive layout, HTML references, startup scripts and HTTP serving when a built archive exists (`scripts/verify-portable-package.py:18-130`). New source files need HTML, Bridge and source-tree coverage. ZIP creation is reserved for the final distribution gate.

## Existing modules and limits

The ordered scripts include Labs/Pip/help, RPG, Multiplayer, Video Worlds, VH2 Engine/Frontend and World Engine/Lore/Map. Browser/Node World modules and `virtual_humans/{engine,frontend,backend}` are established boundaries (`index.html:5487-5526`). Automated passes prove only their fixtures and assertions. Full manual use, real model quality, private Browser profiles and productive campaigns were neither modified nor claimed green; see `TEST_BASELINE.md` and `FUNCTIONAL_BASELINE.md`.
