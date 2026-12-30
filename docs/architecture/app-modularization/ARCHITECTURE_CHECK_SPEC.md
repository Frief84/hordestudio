# Specification for `scripts/check-architecture.js`

## Phase 2 implementation status

`scripts/check-architecture.js` is now implemented as a read-only source-plan checker using only Node built-ins. Run `node scripts/check-architecture.js --baseline docs/architecture/app-modularization/PHASE_2_ARCHITECTURE_BASELINE.json --strict`; `--json <path>` writes a detailed report. The baseline was captured from the accepted Phase 1 working tree before Phase 2 production extraction: 94 production JavaScript files, 64 HTML script references, 149 statically resolved module edges, two existing cycles and no new errors. Historical file-size review findings remain in that unchanged baseline manifest but are no longer emitted. The World NPC cycle and a VH2 internal cycle are recorded as baseline findings, not new Phase 2 violations.

The checker verifies implemented `ui/`, `chat/` and shared transfer module files, HTML order, Bridge routes, portable trees, frozen namespace/Node exports and interface documentation. It also checks inventory adapters, new top-level `app.js` names, static relative imports/cycles, direct cross-product imports and direct shared-state writes. Source line counts remain informational JSON output and never produce findings. Dynamic calls, namespace aliases, Python-generated routes and a built release archive cannot be proven statically and remain review items or external gates. This checker does not require the separate SillyTavern Acorn installation. Source-only checks do not claim portable ZIP verification.

Phase 4 session extraction extends the direct namespace adapter scan to `async function` declarations. This keeps the original `createNewSession` and `renameCurrentSession` async signatures while requiring their inventory entries just like synchronous adapters.

At Phase 2 completion the strict comparison reported 98 JavaScript source files, 68 HTML scripts, 149 static edges, the same two cycles, zero newly introduced errors and zero new reviews. It recognized all 24 recorded compatibility adapters. The separate inventory/document validator checked 8,208 rows, all 8,170 historical entries, 100 effective targets and 100 aggregate mapping rows with no issues. The checker treats a changing line count on the already large `app.js` as the same baseline size finding; the file still exceeds the review threshold. The Python Bridge HTTP probe and Browser gates provide runtime evidence beyond this static check.

Phase 3 extends the same baseline comparison to `infrastructure/utilities/` classic modules, checks that the value-shapes script precedes both the VH simulation and `app.js`, rejects statically resolved infrastructure-to-product imports, and rejects duplicate `Horde*` public namespaces among known shared modules. The app adapter check filters the inventory to `app.js` adapters; the separate VH global predicate adapter is documented but not falsely treated as an app function. The Phase 2 baseline manifest is unchanged. Duplicate service semantics behind different names, computed paths, request counts, cancellations and resource cleanup still require runtime evidence.

The following table is the original Phase 0.2 rule specification. The implemented source checker covers the subset described above. It produces deterministic JSON findings and never modifies production source. Inputs are the workspace, baseline manifest, `index.html`, `horde_mcp_bridge.py`, `scripts/portable-package.py`, `FUNCTION_INVENTORY.csv` and `MODULE_INTERFACES.md`. The active CLI is `node scripts/check-architecture.js [--baseline <json>] [--json <path>] [--strict]`; `--write-baseline <path>` is used only when intentionally recording a new baseline. A ZIP input remains a future distribution check. Findings have rule ID, severity, file, detail and a baseline flag; new enforced errors exit 1.

| Rule | Technique | Limit |
|---|---|---|
| A01 File size | Historical rule, retired in Phase 4; line counts are informational only | No size threshold or required subdivision |
| A02 Function size | Historical proposal, not an implemented acceptance rule | No function-length threshold |
| A03 Module graph | Static require/import/import() literals and known namespaces; strongly connected components | Dynamic names become `unknown`, never automatically acyclic |
| A04 New globals | Compare top-level bindings and `window.Horde*` assignments to baseline | Existing globals are baseline, not a blanket allowance |
| A05 Browser registration | Check HTML `src` and literal dynamic imports for path/order | Mark conditional imports explicitly |
| A06 Bridge static route | Read Python `STATIC_FILES` literals and updates | Dynamic Python routes need manual verification |
| A07 Package tree | Compare source-tree manifest and optional built archive to HTML graph | Without archive, report only source-plan coverage |
| A08 Public API | Compare documented exports/namespaces to AST and baseline | Runtime-generated properties require separate checks |
| A09 Boundaries | Engine without DOM, UI without DB commit, World writes through commit port, no view-level provider fetch | Heuristics create review findings with evidence-based exceptions |
| A10 State ownership | Map direct writes/mutations to owner or adapter | Aliases, dynamic keys and async chains remain open analysis |
| A11 Product edges | Reject new direct World↔VH2 internal imports or product-specific rules in infrastructure | Integration adapters and DTOs require documented exceptions |

First run against the Phase 0 commit and record existing findings individually. Then apply strict rules to changed files/new edges without suppressing new cases. Parser errors and unknown dynamic edges cannot count as a pass. Reference values are 59 classic scripts (`index.html:5469-5527`) and 146 distinct Bridge static routes (`horde_mcp_bridge.py:274-442`), not permanent hard-coded limits. A ZIP input is optional until the final distribution gate.
