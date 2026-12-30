# Phase 2 completion report — UI modularization and lifecycle

Status: implementation and scoped verification on 13 December 2026. Phase 3 was not started. The assessment at the end distinguishes migration regressions from the documented product baselines.

## Starting state and scope

Phase 1 was present and uncommitted. The tracked starting working tree already contained changes to `app.js`, `horde_mcp_bridge.py`, `index.html`, `scratch/app_source.js`, `scratch/engine_audit.js`, `scripts/check-engine.js` and `scripts/portable-package.py`; the five Phase 1 modules and architecture documents were also present. No reset, commit, push or merge was performed. Unrelated development files and productive user data were not changed. The Phase 1 baseline was 4,596,048 on-disk bytes, 68,562 physical lines and 8,130 syntactic function nodes in `app.js`, with 8,197 inventory rows, 16 compatibility adapters and 98 proposed target paths. Baseline gates were Engine 133/133, Chat Browser 24/24, Worlds Browser 8/13, VH UX 13/13 and full VH2 85/87 (historical).

`PHASE_2_WORK_PACKAGES.md` was written before Phase 2 production changes. It classifies shared UI, Shell, Chat, Living Worlds, VH2, Video Worlds, Multiplayer and Labs ownership, source dependencies and test coverage. Each implemented package retained a callable `app.js` adapter and was verified before the next extraction. The architecture checker baseline was captured from the Phase 1 working tree, not from HEAD.

## Package decisions and implemented interfaces

| Package | Result and changed implementation | Public interface and resource owner | Focused evidence |
|---|---|---|---|
| 2.0 Architecture guard | Implemented `scripts/check-architecture.js` and `PHASE_2_ARCHITECTURE_BASELINE.json` before extraction. | Read-only CLI with baseline comparison and strict new-error gate. | Final source-plan result: 98 JS files, 68 HTML scripts, 149 static edges, two pre-existing cycles, zero new errors and reviews. |
| 2.1a Notifications | Extracted `showToast` to `ui/notifications.js:6-16`; legacy adapter at `app.js:15462-15464`. | `showToast(msg,type,document)` and `dispose()`. Module owns temporary Toast nodes and 3-second timers; no product state. | Exact DOM and Toast screenshot hash, module timer/cleanup audit, Engine 134/134. |
| 2.1b Confirmation dialogs | Extracted `showConfirmModal` to `ui/dialogs.js:6-30`; adapter at `app.js:15782-15784`. | Same argument order plus optional document port; `dispose(document)` releases owned OK/Cancel handlers. No product state. | Cancel/confirm, 280-character wide class, repeated opening and exact dialog screenshot hash; Engine 135/135 and Chat Browser 24/24. |
| 2.2a Theme presentation | Extracted `applyGlobalStyles` and `applyTheme` to `ui/theme.js:4-33`; adapters at `app.js:5990-6005`. | Caller passes settings, theme, defaults and document. Module owns no persistent resource or state. | All 22 CSS custom properties matched the isolated Browser reference; Engine 136/136 and Chat Browser 24/24. |
| 2.2b Chat message formatting | Added `formatMessageContent` to the existing `chat/presentation/markdown.js:56-92`; adapter at `app.js:8588-8594`. | Content, role, streaming flag and narrow Chat character/preset-renderer ports; returns markup. No storage, DOM listener or global state read inside the module. | Six exact reference outputs covering role, streaming, hidden lines and Freaky preset; Engine 137/137 and Chat Browser 24/24. A separate `messages-ui.js` file was unnecessary. |
| 2.1c Accessibility | Extracted `enhanceAccessibility`, `getVisibleDialog`, `setupAccessibility` to `ui/accessibility.js:6-137`; adapters at `app.js:8579-8581`. | Idempotent `setupAccessibility(document)` and `dispose(document)` own one observer, click/keydown listeners, focus reference and pending timers per document. No product state. | Focus movement, Escape dismissal/restoration and Toast/dialog screenshot hashes matched reference; repeated setup added zero handlers versus two of each before. Lifecycle cleanup/remount audit passed. Final Engine 138/138 in the full VH2 run. |
| 2.3a Shell navigation | Deferred to Phase 9 Shell consolidation. | Existing `setupNavigation` uses replacing `onclick` assignments; `switchView` remains a mixed product coordinator. A small isolated binding module would add ports without reducing its central coupling. | Repeated setup and 21 Browser transitions across seven Shell views passed. |

No World Editor, World Turn, commit, persistence, provider infrastructure or VH2 runtime function was moved. No storage format, model prompt, UI layout or product data was changed. The existing Living Worlds and VH2 trees remain separate. Shared UI modules do not import product internals. Chat message presentation remains under `chat/`.

## Files and reference migration

New production files: `ui/notifications.js`, `ui/dialogs.js`, `ui/theme.js`, `ui/accessibility.js`. The existing `chat/presentation/markdown.js` was extended. Modified integration files: `app.js`, `index.html`, `horde_mcp_bridge.py`, `scratch/app_source.js`, `scratch/engine_audit.js`, `scripts/check-engine.js`. The Phase 1 `scripts/portable-package.py` change was preserved; its existing `ui` and `chat` tree entries include the Phase 2 files, so no additional package rule was needed. New focused audits are `scratch/notifications_module_audit.js`, `scratch/dialogs_module_audit.js`, `scratch/theme_module_audit.js`, `scratch/chat_message_format_module_audit.js` and `scratch/accessibility_module_audit.js`. `scripts/check-architecture.js` is new. One-off reference, measurement and HTTP probes and detailed logs are under `N:/Horde Studio/integration-temp/` and are not runtime dependencies.

The legacy names remain callable. `multiplayer.js` still uses the dynamic `window.showToast` surface; direct app callers still use the same signature. The VM audit loader supplies each reached module namespace. Four new ordered HTML tags load before `app.js`, and four new Python Bridge static routes serve the same source bytes. The reused Chat Markdown module needed no new script or route. Repository-wide tracked source references were captured before extraction and after each relevant package under `integration-temp/phase2-ui-references-*.log`; the final search also covered untracked production modules in `phase2-ui-production-references-final.log`. Inaccessible unrelated `scratch/tmp*` folders were excluded; tracked audit references were separately searched and their loaders updated. Obsolete implementations and direct calls were replaced only at the chosen boundaries. No new import cycle or direct cross-product import was found.

## Measurements and inventory

| Measure | Phase 1 starting state | Phase 2 state | Change |
|---|---:|---:|---:|
| `app.js` on-disk bytes | 4,596,048 | 4,585,950 | −10,098 |
| `app.js` physical lines | 68,562 | 68,358 | −204 |
| `app.js` Acorn function nodes | 8,130 | 8,114 | −16 |
| `app.js` top-level variables | 266 | 264 | −2 |
| `app.js` direct DOM calls | 2,834 | 2,814 | −20 |
| `app.js` event/timer/observer sites | 236 | 231 | −5 |
| Compatibility adapters | 16 | 24 | +8 |
| New production modules since Phase 0 | 5 | 9 | +4 |
| Production JavaScript bytes in measurement scope | 10,301,767 | 10,305,745 | +3,978 |
| Function inventory entries | 8,197 | 8,208 | +11 |
| Effective target paths | 98 | 100 | +2 |

The inventory preserves all 8,170 historical rows (8,156 function nodes plus 14 load-time entries), original positions and 45/90 target mappings. Current positions, implemented ownership, compatibility status, remaining callers and focused coverage were updated for the extracted nodes and new helpers. `MODULE_MAPPING.md` retains the historical 98-target proposal and now counts the 100 effective paths. The documentation validator reported zero issues across 8,208 rows, 8,170 historical rows, 100 target paths and 100 aggregate mapping rows. The line reduction is a byproduct of cohesive ownership; total JavaScript grew slightly because explicit contracts and cleanup were added.

## Verification and failure classification

The first four package Engine gates passed 134/134, 135/135, 136/136 and 137/137. After accessibility extraction, the first 138-suite run reached 137/138 because `scratch/engine_audit.js` asserted that an accessibility source string still lived in `app.js`. The assertion was redirected to the actual `ui/accessibility.js` source and additionally checks the adapter; its behavioral expectation was retained. The focused Engine audit then passed 27/27, and the full VH2 runner's Engine gate passed **138/138**. This was a structural test-loader incompatibility, not an observed application regression. The isolated UI probes report no page errors, identical Toast/dialog screenshot hashes and the documented focus behavior. Chat Browser passed 24/24 after each relevant shared or Chat package. The Python Bridge HTTP probe returned all five affected module files byte-for-byte; source packaging includes `ui` and `chat`. No release ZIP was built or verified.

Worlds Browser finished **8/13** with the same five failing suite names and signatures as the Phase 1 baseline: NPC narration text, hosted replay `tool_call`, pending-check outcome, outdated removed Life Seed control and local-provider retry count. All eight formerly passing suites still passed. The test-generated `scratch/living_worlds_snapshot_20261113/telemetry_diagnostic.json` was confirmed clean at the start and restored alone after the audit. The removed Life Seed control was not recreated.

The full VH2 acceptance runner executed 87 checks: **86/87 passed**. `conversations_export_browser` passed in this run after its historical timeout. `horde_browser` printed its passing UI assertions but the process exceeded the existing 600-second runner limit, the same failure class as the Phase 0/1 baseline; it is **not reported as passed**. The aggregate Engine check within this run passed 138/138. The runner used temporary service databases and an isolated result directory. Product quality with live providers and a rebuilt Portable ZIP was not tested.

VH UX finished **13/13**, matching the documented baseline. Its 17 test-generated tracked screenshots/result files under `docs/vh2/` were confirmed clean before the gate and restored individually afterward. The full VH2 runner also produced untracked `docs/vh2/guided-setup-20260910/` and `docs/vh2/master-ux-20260910/` output. Their prior untracked state was not recorded, so they were left in place rather than deleting potentially pre-existing user files.

The VH2 Self-Host Python backend gate failed again with `ConnectionResetError: [WinError 10054]` in the `/shutdown` check, matching the documented baseline signature. The independent Self-Host Browser gate passed. The Windows launcher contract audit passed with a temporary fixture. Browser startup, repeated navigation (21 transitions across seven views), focus behavior, cancellation/confirm paths and the source-only architecture gate passed. No live provider call was made in these fixtures.

## Architecture findings, remaining risks and rollback

The architecture checker compares the accepted Phase 1 source baseline with the current tree. Its two existing static cycles (World NPC actions and a VH2 internal group) and existing large-file findings remain review items; it found no new static cycle, cross-product import, undocumented adapter, missing script, Bridge route, portable-tree entry or unexpected top-level binding. It is a source-plan guard: computed dynamic calls, runtime aliasing, Python-generated routes and a built ZIP need their separate checks. The final `app.js` is still large; `switchView`, Chat editors and mixed product renderers remain Shell/product migration work. `isPlainObject` remains supplied by the VH simulation script to generic validation and is a documented shared-infrastructure debt. Twenty-four legacy adapters remain until callers can migrate in later phases.

Each package is independently reversible by restoring only its original `app.js` body and inventory ownership, then removing that package's module export, HTML tag, Bridge route, VM loader entry and focused audit. The Chat package reverses its additional export from the existing Markdown module. No rollback was needed for application behavior. The first Engine accessibility failure was resolved solely by updating the test's source location assertion. Existing World and VH2 product failures are tracked separately and do not indicate migration regressions in these UI packages.

## Readiness decision

**CONDITIONAL READY FOR PHASE 3.** All implemented Phase 2 packages passed their focused behavior and lifecycle checks, and the final Engine, Chat Browser and VH UX gates passed. No unresolved demonstrated migration regression remains. The pre-existing World failures, VH2 integrated-browser timeout, Self-Host backend reset, deferred Shell navigation consolidation, untracked test output and dynamic dependency limits remain explicit constraints. A fresh Portable ZIP build and archive verification belong to the next release process. Phase 3 requires its own authorization; this report does not begin it. Phase 10 remains the final full-application documentation and release phase.
