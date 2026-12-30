# Horde Studio architecture and modularization

## Current decision

This directory records the actual local architecture of Horde Studio and its controlled migration. The immutable Phase 0 source baseline is commit `3f92b1b8f5c2aa0e1bc85b988f2cbff0349201d6`: `app.js` had 4,606,443 on-disk bytes, 68,765 physical lines and 8,156 syntactic function nodes. The first 45-target proposal became 90 targets in Phase 0.1. Phase 0.2 proposed **98 product-owned targets** for one app containing Chat Studio, Living Worlds, Virtual Humans 2, Video Worlds, Multiplayer and Labs. These are planning assignments, not a file quota. Existing World Engine and VH2 trees remain authoritative.

The `FUNCTION_INVENTORY.csv` retains all 8,156 original functions and 14 selected load-time entries, with historical 45/90 assignments and current positions. It also records compatibility adapters and new module helpers. `MODULE_MAPPING.md` retains the 98-target Phase 0.2 proposal; 101 paths were effective after Phase 3 and 103 are in the live register after the two new Phase 4 paths. `MODULE_INTERFACES.md` distinguishes implemented ports from proposals. Static analysis cannot resolve every dynamic call or alias write. Product ownership is in `PRODUCT_BOUNDARIES.md` and `STATE_OWNERSHIP.md`. Module and function lengths are informational measurements, not acceptance limits.

The Phase 0.1 baseline passed Engine 131/131, Worlds Browser 8/13, VH2 85/87 and VH UX 13/13. A revised Life Seed assertion in an **isolated test copy** passes; its full Worlds rerun passes 9/13 with the other four signatures unchanged. The tracked test remains at its original 8/13 baseline behavior. Other failures remain classified, not hidden. Source-only portable verifiers passed with UTF-8; no current release ZIP was verified. See `TEST_BASELINE.md` and `BASELINE_FAILURE_CLASSIFICATION.md`.

Phase 1 extracted validation, shared formatting, Chat Markdown and context controls into five classic-script modules. Phase 2 implements shared notifications, confirmation dialogs, theme presentation and accessibility lifecycle, and extends the existing Chat Markdown module with message formatting. The Shell navigation extraction was deferred to Phase 9 after dependency review. Phase 3 adds the shared value-shapes utility with the original predicate and clone contracts; provider, Bridge, media and memory transport remain with their authoritative owners pending separate equivalence fixtures. See `PHASE_3_WORK_PACKAGES.md` and `PHASE_3_COMPLETION_REPORT.md` for the implemented boundary and gate status. `AGENTS.md` requires English for all new and updated Horde Studio documentation.

Phase 4 has begun with Chat character-library, Persona, Group Chat room UI, session lifecycle and preset model modules, source-rule changes and test fixture repairs. `PHASE_4_WORK_PACKAGES.md` tracks the remaining conversation controller, editor, Chat runtime, Group Chat generation, transfer and settings boundaries. The Phase 4 completion report distinguishes implemented packages from outstanding work; Phase 5 has not begun.

## Documents

| File | Purpose |
|---|---|
| [CURRENT_ARCHITECTURE.md](CURRENT_ARCHITECTURE.md) | Source measurements, boot graph, functional regions and older-document discrepancies |
| [FUNCTION_INVENTORY.csv](FUNCTION_INVENTORY.csv) | Searchable function/callback/load-time register with origin, effects, risk and three target generations |
| [GLOBAL_STATE.md](GLOBAL_STATE.md) | 266 top-level variables and direct read/write evidence |
| [STATE_OWNERSHIP.md](STATE_OWNERSHIP.md) | 47 state roots, writes/aliases and proposed product owners |
| [EVENTS_AND_DOM.md](EVENTS_AND_DOM.md) | Event/timer/observer sites, DOM selectors and script order |
| [PERSISTENCE.md](PERSISTENCE.md) | IDB, Browser storage, World shards/mirror, VH2 service and backup flows |
| [DEPENDENCIES.md](DEPENDENCIES.md) | Observed edges, cycle, integration and Mermaid diagrams |
| [PRODUCT_BOUNDARIES.md](PRODUCT_BOUNDARIES.md) | Six products, permitted cross-product ports and lifecycle |
| [TARGET_ARCHITECTURE.md](TARGET_ARCHITECTURE.md) | Product directory plan, technical form and future Shell |
| [MODULE_MAPPING.md](MODULE_MAPPING.md) | Historical 98-target map and 100 effective Phase 2 target paths |
| [MODULE_INTERFACES.md](MODULE_INTERFACES.md) | Per-target proposed interface, state, init, storage, tests, effort and risk |
| [MIGRATION_PLAN.md](MIGRATION_PLAN.md) | Phase 0.2, authorized low-risk Phase 1 and later sequential phases |
| [PHASE_2_WORK_PACKAGES.md](PHASE_2_WORK_PACKAGES.md) | Phase 2 UI inventory, package boundaries and deferral decisions |
| [PHASE_2_COMPLETION_REPORT.md](PHASE_2_COMPLETION_REPORT.md) | Phase 2 implementation, verification, limitations and readiness decision |
| [PHASE_3_WORK_PACKAGES.md](PHASE_3_WORK_PACKAGES.md) | Repository-wide infrastructure inventory, extraction boundary and deferrals |
| [PHASE_3_COMPLETION_REPORT.md](PHASE_3_COMPLETION_REPORT.md) | Phase 3 utility implementation, verification and readiness decision |
| [PHASE_4_WORK_PACKAGES.md](PHASE_4_WORK_PACKAGES.md) | Phase 4 functional boundaries, tests, rollback and deferred infrastructure dependencies |
| [PHASE_4_COMPLETION_REPORT.md](PHASE_4_COMPLETION_REPORT.md) | Phase 4 implementation and verification status; incomplete work remains explicit |
| [RISK_ASSESSMENT.md](RISK_ASSESSMENT.md) | Critical coupling, compatibility and unresolved edges |
| [BASELINE_FAILURE_CLASSIFICATION.md](BASELINE_FAILURE_CLASSIFICATION.md) | Known failure signatures and migration gate status |
| [TEST_BASELINE.md](TEST_BASELINE.md) | Isolated runner totals and individual World/VH/UX results |
| [TEST_CATALOG.csv](TEST_CATALOG.csv) | Inventory of available audit/test scripts and execution status |
| [FUNCTIONAL_BASELINE.md](FUNCTIONAL_BASELINE.md) | Reproducible product acceptance scenarios and coverage gaps |
| [BASELINE_REPORT.md](BASELINE_REPORT.md) | Commit/hash, loading and packaging baseline |
| [LARGE_MODULE_ANALYSIS.md](LARGE_MODULE_ANALYSIS.md) | Source-line projections and reasons for splitting the old 45-target map |
| [WORLD_TURN_ARCHITECTURE.md](WORLD_TURN_ARCHITECTURE.md) | Turn sequence, commit boundary and mirror recovery risk |
| [WORLD_EDITOR_ARCHITECTURE.md](WORLD_EDITOR_ARCHITECTURE.md) | Draft/definition/view/repository boundaries |
| [VIRTUAL_HUMANS_ARCHITECTURE.md](VIRTUAL_HUMANS_ARCHITECTURE.md) | Browser/Backend ownership inside existing VH2 tree |
| [LIFECYCLE_CONTRACTS.md](LIFECYCLE_CONTRACTS.md) | Boot, initialization, activation, abort and disposal |
| [REGRESSION_STRATEGY.md](REGRESSION_STRATEGY.md) | Package gates and final distribution checks |
| [ARCHITECTURE_RULES.md](ARCHITECTURE_RULES.md) | Dependency, ownership, size, compatibility and English-doc rules |
| [ARCHITECTURE_CHECK_SPEC.md](ARCHITECTURE_CHECK_SPEC.md) | Implemented source-plan checker and historical rule specification |
| [PHASE_0_FINAL_REPORT.md](PHASE_0_FINAL_REPORT.md) | Historical 90-target conditional-ready decision |
| [FINAL_REPORT.md](FINAL_REPORT.md) | Current architecture decision and implementation sequence |
| [COMPLETION_REPORT.md](COMPLETION_REPORT.md) | Delivered Phase 0.2 scope, checks, unchanged source and open gates |
| [DOCUMENTATION_PLAN.md](DOCUMENTATION_PLAN.md) | Phase 10 GitHub wiki, manual coverage and maintenance checks |
| [PHASE_1_READINESS.md](PHASE_1_READINESS.md) | Exact low-risk extraction boundary, hidden dependencies and isolated dry-run evidence |
| [PHASE_1_COMPLETION_REPORT.md](PHASE_1_COMPLETION_REPORT.md) | Actual Phase 1 files, measures, tests, failure classifications and Phase 2 readiness |
| [PHASE_2_WORK_PACKAGES.md](PHASE_2_WORK_PACKAGES.md) | Phase 2 UI inventory, package boundaries, lifecycle gates and deferrals |

## Reading and evidence limits

For decisions, read `FINAL_REPORT.md`, `PRODUCT_BOUNDARIES.md`, `TARGET_ARCHITECTURE.md` and `MIGRATION_PLAN.md`. For a function, search the CSV by name or source line; position distinguishes same-named callbacks. The syntax register is complete for `app.js` function nodes and selected load-time expressions, while dependencies/side effects/ownership are static or architectural inferences. A direct-write count of zero does not establish immutability. Other JavaScript/Python files were analyzed as interfaces, not exhaustively entered into the `app.js` function register.
