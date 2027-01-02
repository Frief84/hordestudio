# Architecture rules for migration packages

These rules govern migration packages; they do not imply that current code already complies. `AGENTS.md` requires English for all new and updated Horde Studio documentation and source documentation comments. Functional separation, product ownership, explicit interfaces, behavior preservation and data compatibility govern extraction. Module and function lengths are informational measurements only.

| Area | Rule and evidence |
|---|---|
| Ownership | Each file has one primary owner and a documented public port (`MODULE_INTERFACES.md`). Six products own their domain state/rules (`PRODUCT_BOUNDARIES.md`). |
| File size | Record physical lines for migration progress. Size does not block extraction or require subdivision. |
| Function size | Record size where useful; preserve existing cohesive implementations during the primary migration. Internal optimization may follow later. |
| Globals | New mutable top-level/`window` state needs a justified compatibility interface. No new universal mutable state root. |
| State writes | One owner per mutable subtree (`STATE_OWNERSHIP.md`); other modules use snapshots and commands. |
| Interfaces | Cross-module calls use named ports with DTO, error, abort and side-effect contracts. Cross-product use goes through an adapter. |
| Dependencies | Avoid new cycles. Preserve the existing World NPC cycle until its separate runtime gate proves an alternative. No direct World↔VH2 internal dependency. |
| Persistence | Preserve World version check, fence and commit order (`app.js:3520-3549`; `worlds/working-state.js:203-218`). UI never writes shards directly. |
| UI/Engine | Views render and issue commands; Engines contain reusable rules and do not read DOM nodes. |
| Lifecycle | The installer removes its listeners, observers and timers; reinitialization is idempotent. Long-lived product services outlive views deliberately. |
| Compatibility | Pure extraction preserves formats, IDs, event/DOM names, API routes, prompts and observable behavior. Contract changes need a separate decision. |
| Tests | Apply `REGRESSION_STRATEGY.md`; compare existing failures by exact signature and state effect. |
| Documentation | Update inventory, interfaces and overview in the same package. All new/updated docs and code documentation comments are English. |
| Browser delivery | Register new scripts in HTML order, Bridge static routing and portable source tree. Build a ZIP at the final distribution gate. |

An exception records owner, concrete dependency or contract constraint, risk, test evidence and review date. It never waives persistence or compatibility requirements. The Phase 0/0.1 note that no `AGENTS.md` existed is historical: Phase 0.2 added one at `app/AGENTS.md`.
