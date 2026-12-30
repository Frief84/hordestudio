# Phase 1 implementation completion report

Date: 13 December 2026. Scope: the three authorized Phase 1 packages only. The original source baseline is commit `3f92b1b8f5c2aa0e1bc85b988f2cbff0349201d6`. All implementation changes remain uncommitted. No Phase 2 code, version change, release ZIP, publication, push or merge was performed.

## Package results

| Package | Result | Extracted implementation and preserved call path |
|---|---|---|
| 1.1 Transfer validation | Accepted | `requirePlainObject`, `requireString`, `requireSafeId`, `requireArray` and `validateLorebook` moved to `infrastructure/transfer/shape-validation.js:4-33`; character, preset and room validators moved to `chat/transfer/validation.js:6-89`. Their original names remain as `app.js:1842-1981` adapters. World, Human and backup validators remain in their current owner. |
| 1.2 Formatting and Markdown | Accepted | `escapeHTML`, `cssUrl`, `cssColor` and `displayInitials` moved to `ui/formatting.js:4-30`; `parseHordeMarkdown` and `extractDirectorNotes` moved to Chat-owned `chat/presentation/markdown.js:4-54`. The original names remain at `app.js:8587-8734`. Existing output, escaping, classes and stored message content are unchanged. |
| 1.3 Context controls | Accepted | `updateContextSliderUI` and `configureContextSliderForModel` moved to `ui/context-controls.js:4-58`; `app.js:5981-5988` passes the current document and model metadata. `init` delegates the three slider bindings at `app.js:5977`. The module's `WeakMap` guards repeated binding and exposes unbinding at `ui/context-controls.js:60-83`. |

Blocked Phase 1 packages: none. The unrelated pre-existing World audit failures remain classified below and did not block these scoped packages.

`validateLorebook` changed its proposed owner from Chat transfer to shared transfer shape validation because Living Worlds also calls it. This is a mapping correction, not a format change. The original `isPlainObject` and `safeJsonClone` implementations remain in place and are passed as explicit function ports to validators. The Chat module does not import VH2 internals. Shared formatting is separate from Chat Markdown. No World Turn, World persistence or VH2 runtime code was restructured.

## Files and integration

New runtime modules: `infrastructure/transfer/shape-validation.js`, `chat/transfer/validation.js`, `ui/formatting.js`, `chat/presentation/markdown.js`, `ui/context-controls.js`. New tests: `scratch/formatting_module_audit.js`, `scratch/context_controls_audit.js`.

Modified tracked source and test files: `app.js`, `index.html`, `horde_mcp_bridge.py`, `scripts/portable-package.py`, `scripts/check-engine.js`, `scratch/app_source.js`, `scratch/engine_audit.js`. `index.html:5527-5532` loads the five classic scripts in dependency order before `app.js`. `horde_mcp_bridge.py:285-290` serves each path with JavaScript MIME type. `scripts/portable-package.py:12-13` stages the `infrastructure`, `chat` and `ui` trees; the existing launcher continues to start that Bridge. Node relative `require()` paths and Browser namespaces were checked. No release archive was built or verified.

Updated architecture records: `README.md`, `CURRENT_ARCHITECTURE.md`, `FUNCTION_INVENTORY.csv`, `GLOBAL_STATE.md`, `STATE_OWNERSHIP.md`, `EVENTS_AND_DOM.md`, `PERSISTENCE.md`, `DEPENDENCIES.md`, `TARGET_ARCHITECTURE.md`, `MODULE_MAPPING.md`, `MODULE_INTERFACES.md`, `MIGRATION_PLAN.md`, `PHASE_1_READINESS.md` and `RISK_ASSESSMENT.md`. The Phase 0.2 `COMPLETION_REPORT.md` remains a historical report. The 45-target and 90-target columns remain intact.

## Measurements and inventory

| `app.js` measure | Before | After Phase 1 | Change |
|---|---:|---:|---:|
| On-disk bytes | 4,606,443 | 4,596,048 | −10,395 |
| Physical lines | 68,765 | 68,562 | −203 |
| Acorn function nodes | 8,156 | 8,130 | −26 |

The before byte count reflects the original CRLF working file; the normalized Git blob is 4,537,678 bytes. Five new module files total 15,867 bytes. This phase reduces the central file's responsibilities and makes dependencies explicit; it does not claim a net reduction in all JavaScript bytes.

The function register contains all 8,156 original function nodes and 14 load-time entries, plus 16 legacy adapters and 11 new module helper nodes: 8,197 rows across 98 targets. Of the original nodes, 40 are marked `extracted`, two former `init` callbacks are marked `replaced by binder`, and the remaining 8,128 are still `planned`. `Origin position` and the historical 45/90 target columns preserve the baseline. `Position` records the current module or shifted `app.js` location. All planned targets outside the five Phase 1 modules remain proposals.

## Verification and failure classification

| Check | Result |
|---|---|
| Baseline Engine | 131/131 passed before extraction. |
| Package 1.1 Engine | 131/131 passed; the World graph audit passed with selective VM module loading. |
| Package 1.2 Engine | 131/131 passed after separating Chat Markdown from shared formatting. |
| Final Engine | **133/133 passed**, including both new module contract suites. |
| Chat Browser | **24/24 passed** after each relevant extraction and at final integration. |
| Browser boot/interface smoke | Passed: five namespaces, validation, escaping, Markdown classes, model limit, slider step/value and no page errors. |
| Human package Browser | Passed with isolated fixtures and archive roundtrip checks. |
| VH user-experience Browser | **13/13 passed**, matching the documented baseline. Test-generated screenshots/results under `docs/vh2/` were restored to their previously clean working-file form. |
| Python Bridge | All five new routes returned JavaScript from a temporary Bridge with isolated `HORDE_CONFIG_DIR`. |
| JS/Python syntax and portable source inclusion | Passed for new modules, `app.js`, Bridge and packaging configuration. `chat`, `infrastructure` and `ui` trees are included. |
| Tracked Worlds Browser | **8/13**, exactly the documented baseline. The same five suites failed; no formerly passing suite changed result. The local-provider supplementary failure retained its `invalid correction must stop after one retry` / `7 !== 6` signature. |
| Additional World context-budget Browser | Failed at `scratch/world_context_budget_browser_audit.js:219` with `{"scenario":"small","calls":1,"inputRetained":true}` on both Phase 1 and an untouched `HEAD` source fixture. Classified as pre-existing, outside the slider extraction. |
| Optional standalone audits outside the gates | `cross_mode_ux_audit` expects a World entity-type source string absent from `HEAD:app.js`; it failed before package 1.2 and is an outdated static assertion. `ashlyn_archive_audit` could not start because `Ashlyn Reynolds.horde_human` is absent from the checkout and `HEAD`; it is a missing fixture, not a validation result. |

The intentionally removed Life Seed UI control was not restored. The tracked outdated Life Seed assertion remains one of the baseline World failures. The Phase 1 VM audit loader now adds only namespaces referenced by its selected `app.js` functions (`scratch/app_source.js:340-365`), resolving the earlier isolated 130/131 World graph mismatch without weakening assertions. `scratch/engine_audit.js` tests the real formatting module rather than an obsolete source slice. Detailed command logs and the untouched `HEAD` comparison fixture are under `N:/Horde Studio/integration-temp/`.

The full 87-check VH2 acceptance runner was not repeated for this scoped extraction. Its historical 85/87 baseline remains documented in `TEST_BASELINE.md`; the affected archive browser path, the 13 VH UX browser checks and all Engine suites were run here. The launcher scripts were checked to retain their existing Bridge command, and an isolated Bridge instance served the new paths. No Portable ZIP build or ZIP verification was attempted.

## Remaining interfaces, risks and next phase

The 16 legacy `app.js` names are still required by unmigrated callers. `isPlainObject` remains supplied by the existing VH simulation script, `safeJsonClone` remains in `app.js`, and `openRouterModels` remains an `app.js` catalog; these are passed through explicit ports. Script order, Bridge routes and portable tree inclusion are acceptance requirements for future changes. Existing local helpers in Labs and historical test fixtures were not folded into Phase 1. Dynamic callers beyond static searches remain a general later-migration risk.

Each package can be reverted independently by restoring its `app.js` bodies and removing its own module, HTML tag, Bridge route and test-loader entry. The shared `ui` packaging tree must remain while either 1.2 or 1.3 is installed. No storage schema, model prompt, UI layout or productive user data was changed. Browser suites ran in isolated storage/configurations. A World Browser audit rewrote a tracked telemetry fixture and the VH UX suite generated tracked documentation artifacts; test-generated tracked changes were restored after their runs, leaving only intended Phase 1 edits.

Phase 1 is accepted for its scoped packages. Phase 2 can be planned against the implemented ports and updated inventory. Its product-specific acceptance must still account for the documented World and VH2 baseline failures. Critical World Turn/commit, persistence and VH2 runtime restructuring remain outside this phase. Phase 10 remains the final documentation and release phase for the whole application.
