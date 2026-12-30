# Incremental migration plan — Phase 0.2

Phase 2 has a detailed UI inventory, extraction order, lifecycle contract and deferral decisions in [PHASE_2_WORK_PACKAGES.md](PHASE_2_WORK_PACKAGES.md). That plan was written before Phase 2 production changes. Notifications, confirmation dialogs, theme presentation, accessibility and Chat message formatting have been implemented; Shell navigation is deferred to Phase 9. Phase 3 inventory and the scoped value-shapes extraction are in [PHASE_3_WORK_PACKAGES.md](PHASE_3_WORK_PACKAGES.md); higher-risk infrastructure candidates are explicitly deferred pending equivalence fixtures. Phase 4 packages and concrete dependencies are in [PHASE_4_WORK_PACKAGES.md](PHASE_4_WORK_PACKAGES.md). The Phase 0.2 table below remains the historical roadmap; actual results are recorded in the phase completion reports. Complete functional areas may be moved largely unchanged into large cohesive modules. Internal optimization and subdivision may follow the primary functional migration; no line or function-length threshold blocks extraction.

## Scope and gate

Phase 0 measured the code; Phase 0.1 refined the 45-target proposal to 90; Phase 0.2 assigned six product owners and proposed 98 targets. Phase 1, scoped Phase 2 UI packages, scoped Phase 3 utility packages, and the Phase 4 Chat library, Persona, room UI, session lifecycle and preset model modules are implemented in source. Their gates and decisions are recorded in the corresponding completion reports. `FUNCTION_INVENTORY.csv` is the node-level assignment; `MODULE_INTERFACES.md` separates implemented ports from proposals. The baseline and known failures are recorded in `TEST_BASELINE.md` and `BASELINE_FAILURE_CLASSIFICATION.md`.

Each package records its source functions, new file, public port, caller set, baseline SHA, tests and rollback. Preserve data schemas, IDs, prompts, provider routes, DOM IDs, event names, credentials policy and update behavior. Use a legacy wrapper until callers are verified. No package writes productive worlds, characters, chats, humans or timelines. New scripts require HTML order, Python static-route and portable source-tree checks. Build/release ZIP verification belongs to the final distribution gate, not to every extraction.

| Package | Source and proposed owner | Prerequisite | Acceptance and rollback | Estimated effort / risk |
|---|---|---|---|---|
| 0.2 Product boundaries and English documentation | Docs, inventory and `AGENTS.md`; no `app.js` change | Phase 0.1 baseline | 98 targets cover all 8,170 entries; docs and diagrams consistent; revert documentation independently | 2–5 days, low |
| 1a Generic and Chat validation | `app.js:1842-1871`, Chat validators in `app.js:1757-2490` → `infrastructure/transfer/shape-validation.js`, `chat/transfer/validation.js`; keep World/Human/backup validators with their owners for later | Isolated legacy and negative fixtures; dependency order | Same error text and DTO acceptance/rejection; syntax, boot, import fixtures; revert namespace, wrappers and script references together | 2–4 days, medium |
| 1b Formatting/Markdown | `escapeHTML`, `parseHordeMarkdown` and related pure formatting nodes from `app.js` → `ui/formatting.js`; Chat message composition stays Chat-owned | Rendering and XSS fixtures | Equivalent Markdown/escaping, no new script errors; revert one script/wrapper package | 1–3 days, low |
| 1c Context controls | Context slider/model UI functions from `app.js:6072-6263` → `ui/context-controls.js` with explicit model metadata port | DOM ready and model metadata supplied | Slider bounds, change events, no stacked listeners on remount; revert one script/wrapper package | 1–3 days, low |
| 2 UI and Chat presentation | Navigation, feedback, library, character UI, personas, rooms | Phase 1 plus lifecycle ports | View switching, CRUD, reload, listener counts, product isolation | 12–20 days, medium/high |
| 3 Shared transport and product memory/media | Provider, Bridge, generic DB services; product-specific media and memory remain in product trees | Settings/abort and asset ports | Local/cloud/offline/timeout, asset roundtrip; separately reversible by service | 12–20 days, high |
| 4 Chat Studio and workspace transfer | Chat controller, prompt context, archives/settings | Phases 2–3 | Chat/group chat, reroll/abort, old backup roundtrip, credential lifetime | 15–24 days, high |
| 5 Living Worlds Editor/application boundary | Definition/editor views, Architect, Calibration, World media/file bridge | Phases 2–4; World repository DTO | Each editor tab, save/reload/import, map IDs, offline bridge; one subpackage per view/service | 18–30 days, high |
| 6 World state/simulation | Session, time, NPC, economy, agent and rules adapters | World Working State and ownership tests | Deterministic ticks, replay/rewind, no competing shard writer | 18–30 days, high |
| 7 World Turn and persistence | Context/intent, receipt/narration/recovery, then commit/store in separate serial packages | Stable phases 3, 5, 6; red baseline signatures resolved or isolated | Full World turn gate, failure injection, quota/version/mirror cases, live model sample; revert each boundary separately | 25–40+ days, critical |
| 8 VH2 runtime and application | Human model/storage, conversation/media, then views inside existing `virtual_humans/` | Provider, storage, lifecycle ports and VH2 gates | Import/export, timeline replay, always-on service, photos/audio/calls, VH UX | 30–50 days, high |
| 9 Shell reduction | Remaining `app.js` boot and compatibility adapters | All feature owners have stable ports | Complete engine/browser/Bridge/source-package gates, offline boot, update path, refreshed inventory | 5–10 days, high |
| 10 Final distribution and documentation | User/developer guides, full source package/release validation | Phases 1–9 accepted | Portable ZIP once at distribution gate, startup and all product smoke paths, English docs and architecture register | Estimate after implementation; see `DOCUMENTATION_PLAN.md` |

The day ranges are planning estimates, not commitments. Current World and VH2 red signatures must not be hidden by accepting unrelated expected failures. `BASELINE_FAILURE_CLASSIFICATION.md` gives their status. An isolated copy of the outdated Life Seed test was corrected to the requested behavior; its focused and full Worlds reruns pass, leaving four original signatures (9/13 total). The tracked test remains unchanged.

## Ordering and rollback

```mermaid
flowchart LR
  P0[0.2 Boundaries and baseline] --> P1a[1a Validation]
  P0 --> P1b[1b Formatting]
  P0 --> P1c[1c Context controls]
  P1a --> P2[2 UI/Chat presentation]
  P1b --> P2
  P1c --> P2
  P2 --> P3[3 Shared transport]
  P3 --> P4[4 Chat Studio]
  P4 --> P5[5 World Editor]
  P5 --> P6[6 World state]
  P6 --> P7[7 World Turn/commit]
  P3 --> P8[8 VH2]
  P2 --> P8
  P7 --> P9[9 Shell]
  P8 --> P9
  P9 --> P10[10 Distribution/docs]
```

Stop and revert the affected package if a pre-existing record loads differently, a World Turn reports success before confirmed commit, an archive loses assets, a provider request duplicates, or a new script cannot be served. A failing unrelated baseline test retains its exact signature; a changed signature is investigated. The World commit and VH2 runtime packages stay after Phase 1 because they span state, persistence and asynchronous side effects (`WORLD_TURN_ARCHITECTURE.md`, `VIRTUAL_HUMANS_ARCHITECTURE.md`).
