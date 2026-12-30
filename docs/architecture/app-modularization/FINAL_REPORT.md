# Final architecture decision report — Phase 0.2

## Current structure

Horde Studio is one Browser application with 59 ordered classic scripts before the 4,606,443-byte, 68,765-line `app.js` (`index.html:5469-5527`). The file contains 8,156 syntactic function nodes, 266 top-level variables and broad Chat, World, Human, Video, Multiplayer, settings, provider, storage and UI responsibilities (`CURRENT_ARCHITECTURE.md`). Existing World Engine and VH2 Engine/Frontend/Backend trees are already authoritative; the application is partly modular. The Python/MCP Bridge and IndexedDB serve as shared technical infrastructure.

## Main complexity

The 6,990-line `executeWorldTurn` (`app.js:34399-41388`) combines context, model calls, validation, effects, commit, recovery and presentation. The mutable `state` root (`app.js:1547-1667`) is read by 761 function nodes and spans products. Multiple save paths and queues (`app.js:3164-3639`) share World/Human data, and the boot call before later declarations (`app.js:43363-43368`) relies on current asynchronous timing. World Editor and VH2 application UI each span thousands more lines. Dynamic globals and 83 direct state aliases limit what static analysis can prove.

## Architecture decision

Retain one app and define six independently owned products: Chat Studio, Living Worlds, Virtual Humans 2, Video Worlds, Multiplayer and Labs. Consolidate app-level World code under existing `worlds/` and Human code under existing `virtual_humans/`, without parallel engines. Product repositories own persistent writes; shared infrastructure supplies generic DB, provider, Bridge and media transport. Cross-product behavior uses named DTO/command adapters, including Multiplayer→World and Labs→product proposals (`PRODUCT_BOUNDARIES.md`). The revised map proposes 98 targets, up from 90 and the original 45; all 8,156 functions and 14 load-time entries remain individually assigned in `FUNCTION_INVENTORY.csv`.

Classic scripts with scoped namespaces and explicit ports are the safest early extraction form because they match current HTML, Python routing, Browser/Node dual exports and the portable source tree. Native ES Modules can coexist selectively, as `worlds/bgm-player.js` already demonstrates (`app.js:6296`). No new framework, build system or storage format is justified. The future `app.js` coordinates boot, registration, lifecycle and top-level errors (`TARGET_ARCHITECTURE.md`).

## Sequence, effort and verification

Phase 0.2 documents product ownership and English architecture rules. A later low-risk Phase 1 would comprise generic/Chat validation, formatting/Markdown and context controls in separate reversible packages; the user directed this task to finish with Phase 0.2 documentation. Later phases move UI/Chat, shared transport, World Editor, World state/simulation, World Turn/commit, VH2 application/runtime and finally Shell reduction; critical World and Human runtime migration remains later (`MIGRATION_PLAN.md`). Planning ranges are 2–4 days for validation, 1–3 for formatting and 1–3 for controls; World Turn is 25–40+ days and VH2 is 30–50 days, subject to unresolved gates.

Each package must preserve existing public behavior, serialized formats, IDs, event names, routes, prompts and credential policy. Use isolated fixtures and compare baseline failure signatures. Check HTML script order, Python static serving and portable source inclusion for new modules; build/release ZIP validation is a final distribution gate. Revert the affected package if boot, record loading, commit semantics, asset roundtrip or provider invocation changes. `REGRESSION_STRATEGY.md` defines tests and `BASELINE_FAILURE_CLASSIFICATION.md` distinguishes known failures from migration regressions.

## Evidence limits and pending decisions

The Life Seed audit was outdated relative to the requested removal; a revised **isolated test copy** passes focused and full Worlds runs (9/13 overall), while the tracked test stays unchanged. Four World Browser signatures and VH2 export/integrated Browser/Self-Host signatures still need targeted triage. The `/shutdown` reset is likely a current service defect, not merely a test mismatch, but root cause is not yet fixed. World mirror failure after confirmed IDB commit needs explicit recovery testing. Static analysis cannot resolve every dynamic call, alias write or seemingly unused function. These constraints block a claim of full green regression, not the documented product-boundary decision.

At this point the architecture is a decision basis. **No Phase 1 source function was extracted:** `app.js` remains 4,606,443 bytes and 68,765 lines, with the original Git blob. The user restricted the assignment to Phase 0.2 and documentation; generated unreferenced module files and the tracked test change were removed/restored. The isolated Phase 1 dry run found source-extraction audit coupling and is not an accepted implementation (`PHASE_1_READINESS.md`). No Phase 2 work was performed.

The definitive scope and verification record for this documentation-only delivery is in `COMPLETION_REPORT.md`.
