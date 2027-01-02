# WP03 final acceptance review — 2027-01-02

## Decision

**Local technical acceptance: YES (AP27–AP37). Publication preparation:
ready for separate `main` and `test` commit/push review, subject to the
final sync-tool dry run described below.** The inherited
161/161 Engine Gate and earlier checks remain valid. Targeted tests now pass
for VH2 full-backup download and restore and for Policy Panic archive updates.
The remaining TinyBrain 3 linked-turn browser and persistence path has also
passed with the pinned local engine and model in an isolated profile.
The broad VH2 audit initially exposed incorrect settings navigation, then a
slow archive pack on the full fixture. After correcting both paths, the broad
audit passed, as did a separate end-to-end backup and restore test.
No commit,
push, merge, version change, portable ZIP, database migration or paid API
call was made. Files under `scratch/database-audit/` were not edited; AP31
assigned its retained audit inputs to `test` in the local assignment store.
The subsequent local publication approval restored Ren's 38 `main`
assignments and classified the two pinned TinyBrain runtime artifacts as
`main`. Existing license and origin records were retained without a new
rights review.

## Starting point and work completed

AP27–AP34 retain the statuses and evidence in `WP03_LOCAL_FINALIZATION.md`:
AP27, AP28, AP29, AP30, AP32 and AP34 passed. AP33's two earlier browser
harness limits were closed by the focused persistence and VH2 audits recorded
below; its functional status is now passed. AP31's 87 remaining paths are now
assigned to `test` or explicitly excluded; its eight public World archives
passed. Those
functional gates were not rerun here. AP35 and AP36 passed as recorded below.
AP37 closes local technical acceptance with the new TinyBrain browser
persistence check and focused branch assignments.

The OpenCode handoff recorded an Engine Gate of 161/161 twice, 1/7/30-day
survival plus Health Check and abort, eight public Worlds, and a Labs browser
smoke. It also recorded two failing browser audits, missing vehicle chat
dispatch, a Policy Panic bundle revision question and 125 unassigned paths.
Those historical results are not represented as a new acceptance run.

This review changed:

- `worlds/app/persistence.js`: removes separately stored `mediaAssets` before
  bridge definition serialization and fingerprinting, consistent with the
  existing IndexedDB World manifest. This fixes a real save failure for
  non-JSON media handles exposed by the corrected browser fixture.
- `scratch/worlds2_persistence_browser_audit.js`: models the real bridge
  list, catalog, save, load and revision responses. It measures World writes
  apart from bridge-ledger bookkeeping and checks the local non-overwrite
  behavior for an inactive bundled World. Assertions for scoped writes,
  compressed history, reload and receipt durability remain active.
- `worlds/app/session-controller.js`, `worlds/app/turn/controller.js` and
  `worlds/composition/{runtime,turn}.js`: route grounded vehicle chat
  commands through the existing vehicle mutation and save/rollback owner.
  Boarding and onward service validate authored exits, requirements,
  destination, route cost and fare. Continuation resolves a canonical target
  from the current stop instead of trusting an absent `action.target` field.
  Chat user actions are saved with their origin. No new transport engine or
  parallel vehicle state was introduced.
- `scratch/wp03_ap29_vehicle_test.js` and
  `scratch/wp03_vehicle_chat_browser_audit.js`: cover chat boarding, fares,
  blocked early disembark, continuation and final disembark in the factory
  and real browser.
- `docs/development/{MODULE_MAP,ARCHITECTURE}.md`: records the owner and
  persistence boundary above.
- `scripts/portable-package.py`: reads the committed `main` tree for
  runtime provenance. The shared integration checkout can keep a different
  `HEAD` while the sync tool advances `main`; using `HEAD` would then omit
  newly committed public Worlds and modules from staging.
- `scratch/vh2_horde_browser_audit.js`: exercised the backup action through
  the real Data & Backup UI and added failure diagnostics. The Asset bible
  `Reference label` step was reached and passed without product changes.
- AP35: the audit now opens the real Settings dialog before selecting Data &
  Backup. The existing large-archive packer no longer allocates a Blob to
  measure every string or reserializes each nested JSON subtree for every
  parent. The export path shows its current stage and retains the download
  object URL for 60 seconds. The broad VH2 audit downloaded the backup; a
  focused browser audit restored a full `.hordebackup` into a separate fixture.
- AP36: Policy Panic remains a standalone archive in the shared manifest.
  Its `bundledId` is now `policy-panic-v5`. The common included-World loader
  uses compact shipped-field fingerprints to merge later archive revisions
  into unchanged fields while retaining user edits, play state, and deletion
  receipts. No product World generator or Policy Panic branch was added.
- AP37: `scratch/wp03_tinybrain_browser_persistence_audit.js` exercised the
  real local worker and pinned model in a browser. Labs verification and
  review approval led to one linked World turn through the normal validator;
  the Market location and turn receipt persisted in IndexedDB and survived
  reload. Reload cleared the in-memory model verification while retaining
  the saved opt-in setting. No external model request was made.

## Functional status and architecture

| Area | Status in this review | Evidence or limit |
| --- | --- | --- |
| World persistence, scoped saves, reload | Implemented and browser tested | Corrected browser audit passes. The real-bridge survival runner previously passed. |
| Vehicle chat boarding, onward ride, disembark | Implemented and browser tested | Factory and browser tests pass; same session controller and vehicle trip state as UI. |
| Vehicle UI, encounters, room plan, swimming | Implemented; previously tested | AP29/34 evidence; no new encounter, room-plan or swimming implementation in this review. |
| NPC social, routines, Needs, Personality, Goals | Gate tested | 161/161 Engine Gate, including NPC activity and social audits. No new NPC clock or social state added. |
| Scene Controls, Action Binding, live maps | Gate tested | 161/161 Engine Gate; no new owner added. |
| Eight standalone public Worlds | Archive parsing tested here | `wp03_public_worlds_test.js` passes 8/8. Existing installations are not overwritten. |
| VH2 Asset bible reference label | Browser step tested | The full audit advanced beyond `Reference label` without a product patch. The earlier visibility failure is not reproduced. |
| VH1/VH2 calls and voice controls | Browser tested | Offline fixture covers microphone, Scribe review, library, playback, mobile, recovery and hang-up. No paid provider request. |
| VH2 full backup | Passed in broad and focused browser audits | The broad audit downloaded the larger fixture after archive-packer optimization. The focused audit inspected the ZIP and VH2 checkpoint and completed a full restore into a separate local fixture. |
| Labs / TinyBrain 3 | Linked-turn persistence browser tested | Earlier classifier and Labs smoke checks pass. The new isolated browser test verifies the local worker/model, a reviewed bound action, persisted World location and receipt, reload, and verification reset. Disabled by default; local opt-in remains hash gated. |
| Policy Panic bundle revision for existing installations | Passed in focused browser audit | v4 to v5 adds new authored objects while preserving a user-edited name. Replacing the same archive with changed content updates unchanged fields; a deleted World stays deleted. |

Living Worlds and VH2 remain separate. The only new dispatch uses their
existing owners. TinyBrain 3 can bind grounded World actions into the existing
linked-turn transaction after local verification and review. Its `chat`,
`human`, `help` and `editor` capabilities are not wired.
The earlier license and origin documentation remains as the record of the
local review state. Publication classification follows the local approval
given for this preparation; no new rights assessment was performed.

Remaining documented differences from upstream: the local NPC social owner
does not implement upstream's separate item-dispute custody ledger; custody
remains with the effect registry and goal actions. TinyBrain's non-World
classifier modes remain deliberately unwired. Live
ElevenLabs billing/provider behavior was not tested because paid calls were
out of scope; the offline call UI path passed.

## Tests run in this review

| Check | Result |
| --- | --- |
| `node --check` on changed classic scripts | Passed |
| `node scratch/worlds2_persistence_browser_audit.js` | Passed: scoped writes, compression, inactive World preservation and reload |
| `node scratch/world_vehicle_session_audit.js` | Passed: chat route, fare, stop timing, continuation and disembark |
| `node --test worlds/tests/transport.test.js` | 3/3 passed |
| `node scratch/wp03_vehicle_chat_browser_audit.js` | Passed: real browser chat and cabin state |
| `node scratch/wp03_public_worlds_test.js` | 8/8 archives passed |
| `node scratch/tinybrain3_audit.js` | Passed, including pinned local hash |
| `node scratch/ap23_labs_browser_smoke.js` | Passed in a real browser; activation blocked without verified local model |
| `node scratch/vh_call_voice_wp03_browser_audit.js` | Passed in a real browser with local fixture |
| `node scratch/vh2_horde_browser_audit.js` | Passed after correcting Settings navigation and the archive-packer bottleneck; includes full-backup download on the larger fixture. Earlier diagnostic runs found the invisible button and a pack still processing after 120 seconds. |
| `node scratch/wp03_vh2_full_backup_audit.js` | Passed: visible UI button, download, ZIP/VH2 checkpoint inspection, and full restore into a second isolated fixture. |
| `node scratch/wp03_policy_panic_update_audit.js` | Passed: v4 to v5 merge, user edit retention, same-file revision update, and deletion receipt. Only Policy Panic was loaded. |
| `node --check scratch/wp03_tinybrain_browser_persistence_audit.js` | Passed. |
| `node scratch/wp03_tinybrain_browser_persistence_audit.js` | Passed: real local model verification, review-approved linked turn, one model call, saved location and receipt, reload, verification reset. |
| `node --check` on the changed persistence and transfer scripts | Passed (each file checked separately). |
| `node scripts/check-engine.js` | 161/161 passed |
| Portable stager syntax and `tracked_paths` probe | Passed: 486 committed `main` runtime paths, manifest present, no `scratch/` path |

Browser tests used isolated fixtures and local bridge mocks. The VH2 audit
used its local service fixture. No external provider call was used. The
survival simulation was not repeated because these changes do not alter the
NPC simulation tick or time advancement.

## Backup format and access

Settings → Data & Backup → Export Full Backup downloads a `.hordebackup` ZIP.
The existing archive stores browser characters, chats, settings, Worlds,
play states and recovery snapshots, Virtual Human profiles and timelines,
separately stored chat/video media, and a ZIP transfer checkpoint for each
linked VH2 service life. Credentials are redacted; active playtest data is
excluded. Settings → Data & Backup → Restore Backup reads the same
archive, validates it, restores VH2 checkpoints into the local service, and
then replaces browser data. The focused test completed this restore on an
isolated second service and browser profile.

## Repository and portable review

The local branch-assignment store assigns the new transport owner,
WP03 integration documents and TinyBrain functional/action notes to `main`,
and reusable WP03 browser/engine tests, including the AP35–AP37 acceptance
tests, to `test`. AP31 assigns 47 retained database audit inputs to `test`;
its 19 generated results and 21 other local WP03 paths are excluded by the
sync tool. The 38 Ren paths (37 bundle files plus the README image) have
been restored to `main` after local approval. The pinned TinyBrain engine
and model were copied to `infrastructure/labs/tinybrain3-runtime/` and
assigned to `main` as runtime dependencies. The ignored scratch copies stay
local. Files under `scratch/database-audit/`
were not edited. No Kokoro voices, unrelated models, virtual environments, caches,
credentials or user data were assigned. Existing dependency manifests and
lockfiles remain. Two existing Engine SHA-256 lines in the AP23 and TinyBrain
architecture documents were corrected to match the verified bytes and the
pinned adapter constant; license and origin statements were retained.

`scripts/build-portable.sh` copies the root runtime files, lockfiles and
manifest; `scripts/portable-package.py` stages only committed `main` runtime
paths from named trees and excludes `scratch/`, private settings, databases and
generated data. This includes the standalone `.horde_world` files, Ren's
runtime bundle, and the TinyBrain engine/model after they are committed on
`main`. Scratch copies cannot enter this staging. The README image is a
repository presentation asset, outside the portable runtime trees. A new
portable ZIP was not built. Release staging must still be verified after
all approved `main` files are committed, because uncommitted new files are
excluded by design.

### AP31 disposition of the 87 paths

| Disposition | Count | Paths |
| --- | ---: | --- |
| `main` | 0 | No productive files remained in this inventory. |
| `test` | 47 | Database audit plans, benchmark and probe code, acceptance contracts, fixtures and harness. |
| Excluded | 40 | 19 generated database results; 21 screenshots, local TinyBrain binaries, cached upstream inputs and one-time WP03 helpers. |
| Unresolved | 0 | All 87 paths have a repository disposition. |

AP31 originally revoked the earlier `main` assignments for 37 Ren bundle
files and the Ren README image. This preparation restored all 38. The sync
tool's local-only rule for the ignored scratch TinyBrain copies remains;
the product runtime copies are assignable to `main`. No commit, push or
Portable ZIP was made.

## Open work and release recommendation

AP35–AP37 are locally accepted on the targeted evidence above. **WP03 is
locally technically releasable.** `main` contains the playable WP01–WP03
implementation, bundled Ren assets, TinyBrain runtime and maintained user,
architecture and developer documentation. `test` contains the assigned
automated tests, fixtures, benchmarks and audit evidence. The branch split
uses the local assignment store; `.gitignore` remains branch-specific and
uncommitted. `sync-branches.py status` reports zero unassigned new files;
`check main --dry-run` and `check test --dry-run` report zero conflicts and
zero remote-only changes against the local origin refs. Both branches are
zero commits ahead/behind those refs. The sync-tool copies have matching
SHA-256 hashes. Ren and TinyBrain product paths are not Git-ignored; the
scratch originals remain local-only. The portable stager reads committed
`main` runtime trees, so its final contents must be checked after the
approved commits. **No technical blocker for the separate commits and
pushes remains in the reviewed local state.** Recheck remote state before
push. No commit, push, version change or portable creation was performed here.
