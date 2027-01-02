# Phase 3 completion report — shared infrastructure

Work completed 13–14 December 2026. Scope: repository-wide infrastructure inventory and two low-risk foundational utility packages. Phase 4 has not started. No commit, push, merge, version change, release ZIP, UI redesign, prompt change or productive data migration was performed.

## Starting state and recoverable reference

The accepted Phase 2 implementation was uncommitted. Tracked modifications were `app.js`, `horde_mcp_bridge.py`, `index.html`, `scratch/app_source.js`, `scratch/engine_audit.js`, `scripts/check-engine.js` and `scripts/portable-package.py`. Required untracked production modules under `chat/`, `infrastructure/` and `ui/`, the architecture records and checker, and the two pre-existing untracked VH2 test-output directories were present. None was reset or discarded. The base commit remains `3f92b1b8f5c2aa0e1bc85b988f2cbff0349201d6`.

Before production edits, `N:/Horde Studio/backups/phase3-reference-20261213/` captured a binary tracked diff, required untracked production modules, architecture records, status and a SHA-256 manifest. The normalized patch passed `git apply --check --cached` against the untouched index. Seven tracked source files were also reconstructed from the base commit and patch in `accepted-tracked-source/`; comparison with the final tree showed only the Phase 3 changes listed below. The snapshot README documents recovery. It excludes profiles, databases, credentials and unrelated scratch/VH2 test outputs.

The Phase 2 reference measured `app.js` at 68,358 physical lines, 4,585,950 bytes, 8,114 Acorn function nodes, 264 top-level variables, 2,814 direct DOM calls and 231 event/timer/observer sites. It recorded 24 adapters, nine new production modules since Phase 0, 10,305,745 production JavaScript bytes, 8,208 inventory entries and 100 effective target paths. The Engine reference was 138/138, Chat Browser 24/24, Worlds Browser 8/13, full VH2 86/87 and VH UX 13/13. The Self-Host backend reset was already present.

## Inventory and work-package decisions

`PHASE_3_WORK_PACKAGES.md` records authoritative provider, model-discovery, World transport, Python Bridge/MCP, ComfyUI/media, memory, transfer, configuration and diagnostics implementations across JavaScript and Python; it lists consumers, ports, state, external dependencies, async and error/cancellation behavior, persistence, coverage and migration risk. The actual existing code takes precedence over the illustrative target tree. No empty provider, Bridge, media, memory, storage or diagnostics module was created.

| Package | Result | Boundary |
|---|---|---|
| 3.0 inventory and reference | Complete | Source and gate reference captured before production edits. |
| 3.1a plain-object predicate | Complete | Original implementation moved from the VH simulation to `infrastructure/utilities/value-shapes.js`; the VH `isPlainObject` name remains a thin delegate. Shared and Chat transfer ports now receive the shared predicate directly. |
| 3.1b JSON clone | Complete | Original recursive implementation moved from `app.js` into the same cohesive utility; `app.js` retains the `safeJsonClone(value)` adapter. Chat transfer receives both shared functions through its existing `create` contract. |
| 3.2 provider infrastructure | Deferred, high risk | Existing `app.js`, World model client, AI Horde adapter and VH2 Python provider service retain authority. Eight text-provider and five video-provider IDs, modality-specific catalogs and local adapters need payload/auth/stream/retry fixtures before transport migration. |
| 3.3 Bridge and MCP | Deferred, high risk | Existing frontend requests, hosted/local selection and Python routes retain authority. The Self-Host rejected-POST reset blocks affected extraction. |
| 3.4 ComfyUI and media | Deferred, high risk | Existing optional workflow settings, media jobs and product asset ownership remain intact; no automatic connection or generation was added. |
| 3.5 technical memory | Deferred, high risk | Existing Chat, World and VH2 memory semantics and stores remain independent; no common mutable memory engine or schema was introduced. |
| 3.6 configuration and diagnostics | Deferred, medium risk | Existing settings formats, defaults, storage and telemetry remain unchanged; broader settings work belongs to Phase 4. |

## Implemented architecture and public contract

```mermaid
flowchart LR
  U[infrastructure/utilities/value-shapes.js] --> V[Virtual Humans simulation adapter]
  U --> A[app.js clone adapter and transfer ports]
  A --> S[infrastructure/transfer/shape-validation.js]
  A --> C[chat/transfer/validation.js]
```

`HordeValueShapes` is a frozen classic-script and Node API with `isPlainObject(value)` and `safeJsonClone(value)`. The predicate preserves cross-realm object detection. The clone preserves `toJSON`, sparse arrays, unsupported values, non-finite numbers, forbidden keys and the exact BigInt/cycle errors. It has no persistent or shared mutable state, network request, timer, observer, cancellation or retry; each invocation owns only a temporary cycle-detection `Set`. It requires no configuration and reports no credentials. The existing VH and app callable names stay available to all legacy callers; removal requires verified caller migration. `MODULE_INTERFACES.md` gives the detailed security and limitation contract.

New production file: `infrastructure/utilities/value-shapes.js`. Modified production files: `app.js`, `virtual_humans/engine/vh-simulation-core.js`, `index.html`, `horde_mcp_bridge.py`. Test integration: `scratch/app_source.js`, `scripts/check-engine.js`, new `scratch/value_shapes_contract_audit.js` and `scratch/value_shapes_route_audit.py`; `scripts/check-architecture.js` extends source-plan checks. `scripts/portable-package.py` already stages the complete `infrastructure/` tree, so no packaging rule changed. The new script precedes the VH simulation and `app.js`; the Python Bridge serves its exact bytes with JavaScript MIME type.

## Verification and existing failures

All fixture tests used Node 24.11.1, Python 3.13.15 and installed Chrome at `C:/Program Files/Google/Chrome/Application/chrome.exe`, isolated Browser state and temporary Bridge configurations. Browser commands set `HORDE_BROWSER_EXECUTABLE` to that Chrome path; Python Browser runners also set `PYTHONUTF8=1`. The Engine, Browser and Bridge subprocess gates ran with process-launch permission because sandboxed child spawning returned `EPERM`; the first sandboxed Engine attempt was an infrastructure failure, not a test result. No paid provider request or productive profile was used. Exact commands (after those environment settings where applicable) and results:

| Command | Result |
|---|---|
| `node scratch/value_shapes_contract_audit.js` | Pass before and after each utility extraction; cross-realm, malformed values, `toJSON`, unsafe keys, cycle/BigInt/getter errors and VH delegate equality. |
| `node scripts/check-engine.js` before changes | 138/138. |
| `node scripts/check-engine.js` after 3.1a | First run 133/138: five VM audits evaluated the moved predicate without loading its module. `scratch/app_source.js` loader was corrected; the affected focused audits passed, then the full gate passed 139/139. This was an audit-loader source-location issue, not an observed browser behavior change. |
| `node scripts/check-engine.js` after 3.1b | 139/139. |
| `node scratch/chat_release_browser_audit.js` | 24/24; streaming, JSON fallback, errors, cancellation, concurrent sends, navigation and storage fixture checks. |
| `node N:/Horde Studio/integration-temp/phase2_navigation_probe.cjs N:/Horde Studio/integration-temp/phase3-navigation.json` | Pass: Browser startup, repeated navigation and one active view through 21 transitions across seven Shell views; no page errors. |
| `node scripts/check-worlds-browser.js` | 8/13; all eight accepted passing suites still pass. The five failures retain their Phase 2 signatures: NPC narration, hosted `tool_call`, pending-check outcome, outdated Life Seed selector and local retry `7 !== 6`. |
| `python scripts/check-vh-ux.py --output N:/Horde Studio/integration-temp/phase3-vhux-output` | 13/13. Seventeen generated tracked screenshot/result files were restored to their previously clean state; the two pre-existing untracked VH2 output directories were preserved. |
| `python scratch/value_shapes_route_audit.py` | Pass: isolated local Bridge returned identical utility bytes and JavaScript MIME type. |
| `node scripts/check-vh2-self-host-browser.js` | Pass, 21 checks with temporary hosts. |
| `python scripts/check-vh2-self-host.py` | Existing WinError 10054 at `/shutdown` remains; the tracked test and Bridge implementation were not changed. |
| `node scratch/nanogpt_provider_audit.js` | Pass, 19 provider/source contract checks. |
| `python scratch/vh_comfy_references_audit.py` | Pass, five isolated ComfyUI reference transport fixtures. |
| `node scratch/cloud_text_provider_audit.js` | Fails on an outdated static assertion requiring only four provider IDs. The accepted Phase 2 snapshot already contains eight IDs and lacks the expected source string; this is pre-existing audit drift, not a Phase 3 provider change. |
| `python scripts/check-vh2.py --browser --output N:/Horde Studio/integration-temp/phase3-vh2-full-output` | 84/87. All service, provider, memory, media, portable, relay and other Browser rows passed except `mcp_bridge_audit` (Windows `icacls` decode), `conversations_export_browser` (20-second video metadata timeout) and `horde_browser` (600-second process timeout after its UI assertions printed). The machine-readable report and per-suite logs are in the isolated output directory. |
| `python scratch/mcp_bridge_audit.py` with `PYTHONUTF8=0` | 49/49. The full runner's `PYTHONUTF8=1` caused Python to decode localized `icacls` output as UTF-8; the audit's temporary ACL fixture and all Bridge/MCP assertions pass with Windows-native decoding. No Bridge implementation change was made. |
| `node scratch/vh_conversations_export_browser_audit.js` | Focused retry reproduced the same historical line-25 video metadata timeout. An isolated diagnostic copy found the video element present with `videoWidth=0`, `readyState=0`, `networkState=3` and Chrome `DEMUXER_ERROR_COULD_NOT_OPEN` for the generated tiny WebM. The save confirmation appeared; the fixture video could not be demuxed. |
| Isolated diagnostic copy of `scratch/vh2_horde_browser_audit.js` | Printed all UI assertions, entered `finally`, then remained at `await browser.close()`. It never reached fixture-server termination. A 300-second diagnostic watchdog observed two child-process handles and six sockets before terminating its own fixture servers. This localizes the historical suite timeout to Playwright/Chrome cleanup with open process/socket resources, not to a failing UI assertion; the tracked test and its 600-second limit are unchanged. |
| `node scripts/check-architecture.js --baseline docs/architecture/app-modularization/PHASE_2_ARCHITECTURE_BASELINE.json --strict` | 99 JavaScript source files, 69 HTML scripts, 150 static edges, the same two cycles, zero new errors and zero new reviews. Baseline manifest unchanged. |

The Self-Host backend reset was reproduced with the original test. An isolated diagnostic copy with no `/shutdown` body advanced past that assertion and then reset on the next rejected POST carrying a body. `remote_surface_allowed()` responds before `do_POST()` consumes a rejected body, which explains the Windows reset more directly than a shutdown process or incorrect 404 expectation. This functional correction is separate from the architectural extraction and remains open; no test was weakened. The full VH2 integrated-browser audit printed all its passing UI assertions but failed the existing 600-second process limit. The isolated cleanup probe stopped at browser.close() for 300 further seconds with child-process and socket handles still open. The suite is not counted as passed, and its tracked timeout was not raised.

Other Phase 2 classifications remain historical unless exercised here: the World context-budget discrepancy, missing optional archive fixtures and outdated static source assertions. The VH2 conversations-export video timeout passed once in Phase 2 and recurred in this run with the older failure signature. The cloud-provider audit result above is another concrete instance of static assertion drift; its expected four-ID source string is absent from the accepted Phase 2 snapshot. No new application failure has been attributed to the utility extraction.

Provider and media contracts were not migrated: authentication headers, model discovery, request payloads, streaming, context limits, tool-call transport, retries and cancellation remain in their accepted implementations. The Engine provider/media/memory fixtures, Chat Browser acceptance, World model-client audits and VH2 provider/Bridge/media/memory suites are the non-regression evidence; live model quality and paid endpoints are unverified. Product-specific memory decisions, persistence and prompts remain unchanged. No new automatic retries, external diagnostics or telemetry were added. Static checks do not prove dynamic call graphs or runtime cancellation; fixture and Browser gates cover selected behavior.

## Measurements, packaging and documentation

The Phase 2 measurement script was rerun on the final source. `app.js` now has 68,346 physical lines (−12), 4,585,103 bytes (−847), 8,113 Acorn function nodes (−1), 264 top-level variables, 2,814 direct DOM calls and 231 event/timer/observer sites. The measured production JavaScript total is 10,306,408 bytes (+663) across 100 files. There are ten new production modules since Phase 0 and 26 compatibility adapters. `FUNCTION_INVENTORY.csv` has 8,211 rows; all 8,170 historical entries retain their original names, positions and Phase 0/0.1 assignments. The two extracted original app nodes and two adapters are recorded; 7,899 later `app.js` current positions shifted by 12 lines. The effective target set is 101 paths.

Infrastructure still in `app.js` includes provider IDs/authentication and base URL selection (`:618-1052`), Bridge request handling (`:866-919`), media and ComfyUI workflow configuration (`:718-861` and product media paths), model discovery/cache (`:4530-4578`, `:58603` onward), embedding/vector cache (`:383-599`), Chat memory (`:7468-7717`) and diagnostics/settings access. `worlds/model-client.js` and VH2 Python/frontend services remain separate authorities. The new statically resolved product-to-infrastructure edge is VH simulation → value shapes; `app.js` and transfer validators use the classic namespace/ports, which the static graph does not count. Two existing static cycles remain, with zero new ones. The app still has a legacy global `isPlainObject` call surface via the VH delegate outside the migrated transfer ports; its implementation is now shared, and later caller migration is a documented compatibility task.

The architecture checker validates the shared module's HTML order, Bridge route, portable tree, public namespace/Node export, documented interface, adapter, static import direction, duplicate namespace, size and cycle findings. It cannot certify all semantic duplicates, computed imports or a built archive. The utility route was verified at runtime. The portable source plan includes the new file through the existing `infrastructure/` tree, and existing launch commands are unchanged. No release ZIP was built or published.

Architecture records, mapping, state ownership, dependencies, lifecycle, persistence and the inventory were updated in English. The historical target tables remain identified as proposals. Provider, Bridge, media, memory and broader settings extraction remain documented future work rather than falsely claimed implemented modules.

## Rollback and readiness

Rollback is package-specific in an isolated copy: restore the accepted VH predicate body or app clone body from the reference snapshot, restore the previous transfer ports, then remove the utility script tag, Bridge route, VM loader/audit registration and module only when no remaining consumer needs it. The source snapshot and its normalized patch reconstruct the accepted Phase 2 reference without touching productive data. Do not remove the two untracked VH2 test-output directories during rollback.

**CONDITIONAL READY FOR PHASE 4.** The implemented Phase 3 utility passes deterministic, Engine, Chat, World and VH UX checks without a demonstrated newly introduced regression. Phase 4 work that depends on a shared provider or Bridge client must first establish the deferred request-equivalence and lifecycle fixtures. The existing Self-Host backend reset, five World Browser failures, VH2 integrated-browser timeout, intermittent conversations video fixture, full-runner MCP encoding issue and lack of live/ZIP verification remain explicit conditions. Phase 4 was not started.
