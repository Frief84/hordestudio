# Historical Phase 0 and 0.1 decision

**Status on 12 December 2026: CONDITIONAL READY for the low-risk Phase 1 packages only.** This is the preserved historical decision before Phase 0.2 product separation; its 90-target file map has since been refined to 98. It did not authorize World Turn, World Editor, VH2 runtime or persistence extraction. At that point no productive source was restructured.

| Decision question | Phase 0/0.1 finding |
|---|---|
| Was the first target architecture suitable? | Hybrid technique yes; 45 targets too coarse. The proposed Turn controller would hold 19,818 unique source lines, Editor 10,553 (`LARGE_MODULE_ANALYSIS.md`). |
| What changed in 0.1? | World Turn/Editor split by concern; Multiplayer, episodic memory, World visuals and starter worlds moved out of incorrect block assignments; Human targets moved into existing VH tree. |
| How many targets? | 90 including `app.js`, with all 8,156 functions and 14 load-time entries assigned. Phase 0.2 later proposes 98 product-owned targets. |
| Biggest remaining function? | `executeWorldTurn` still 6,990 lines (`app.js:34399-41388`); nested target assignment does not physically split it. |
| Structures to retain? | Existing World Engine, VH2 Engine/Frontend/Backend, Map/Lore modules and Browser/Node dual exports. |
| World Turn boundary? | App orchestrates context, intent, transport, receipt, narration, recovery and commit; World Engine owns rules. `persistPreparedWorldTurn` and Working State versioning remain authoritative. |
| State evidence? | 47 direct state roots, 1,943 property occurrences, 439 writes and 83 aliases (`STATE_OWNERSHIP.md`); aliases remain incomplete. |
| Main risks? | Large Turn, shared mutable state, save queues/fence, mirror after IDB, dynamic calls, internal World require cycle, HTML/Bridge/portable source graph. |
| Baseline tests? | Engine 131/131, Worlds Browser 8/13, VH2 85/87, VH UX 13/13. Self-Host Backend repeated `/shutdown` reset; Self-Host Browser passed. See `TEST_BASELINE.md`. |
| Low-risk start? | Validation, Markdown/formatting and context controls with precise adapters and targeted regression. |

The source matched `HEAD:app.js` Git blob `55950771ab538f4f32c1def6ecc9ddf7176f3e9f` (4,606,443 bytes, 68,765 lines). The old red Browser signatures were repeated rather than suppressed. Portable Human and VH2 source verifiers passed with UTF-8; a current release ZIP was not tested. Full manual product use, real model quality and dynamic alias resolution remained open. Phase 0.2 has since classified the obsolete Life Seed expectation and proposed independent product owners (`PRODUCT_BOUNDARIES.md`, `BASELINE_FAILURE_CLASSIFICATION.md`). This report remains historical evidence, not the current migration plan.
