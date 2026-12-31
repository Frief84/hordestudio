# Repository finalization report

Status: in progress, 2026-12-31. Personal acceptance pending. The old workspace must be retained.

## WP01 — Acceptance and remaining findings

The existing practical checks are accepted: Chat and Living Worlds passed; Virtual Humans 2 passed 29/29 browser checks; the engine gate, survival simulations, and Chrome/Firefox persistence passed. See `ROOT_CONSOLIDATION_REPORT_20261231.md` and `worlds/tests/LIVING_WORLDS_LIVE_RUNTIME_AUDIT.md` for scope and evidence. No full gate or survival simulation was repeated during finalization.

The latent `resolveWorldExitTarget` defect is still present in the `HordeWorldResolvedIntentDrafts.create` wiring in `worlds/composition/turn.js`; its call site is `worlds/app/turn/resolved-intent-drafts.js`. It is documented in the Living Worlds audit, section 11. It is an engine defect reserved for later work, not an observed relocation regression. No engine fix was made.

The VH2 acceptance recorded zero page errors and zero failed requests. Its three console resource errors were HTTP 401, 409, and 400. The report explains the 401 (unused OpenRouter catalog without credentials) and 409 (Kokoro not selected before the reversible test switch). The saved result contains no request URL for the 400; its cause remains unverified. No blocking relocation regression was demonstrated.

## WP02 — File inventory and branch ownership

The shared working tree uses `N:\Horde Studio\sync-branches.py` and the local-only `N:\Horde Studio\.branch-assignments.json`. Its versioned reference copy is `docs/development/sync-branches.py`; their SHA256 hashes match. The tool now skips hashing files already identified as untracked generated or local-only data, so a locked Playwright profile no longer prevents inventory. Its classification test passed. The reported initial 17 unassigned files were classified individually: eight retained test/audit sources were assigned to `test`; nine generated screenshots or local diagnostics were classified as generated/local-only. The sync status then reported zero unassigned paths.

`main` owns application source, launchers, manifests and lockfiles, public bundled worlds and media, and product/developer documentation. `test` owns tests, fixtures, audit reports, and verification tools. `.gitignore` is branch-specific. The relocation manifest has 52 entries: 33 for `main`, 19 for `test`; every target exists and every old root path is absent. Eight historical ZIPs tracked on `test` were moved individually to a SHA256-verified local backup at `N:\Horde Studio\backups\repository-finalization-20261231\tracked-test-zips\`; they will be removed from the `test` tip. They remain in older Git history because no history rewrite or force push is authorized.

The planned main tree contained 804 files and no excluded runtime, model, profile, or ZIP path. The planned test tree, after removing historical ZIPs, contained 998 files. The content scan found no private-key header or matching GitHub, OpenAI, or AWS token. Generic credential-assignment expressions in existing application/test code were reviewed as scanner candidates; no credential was established by that scan.

## WP03 — Root and portable ZIP

The root relocation manifest was checked against the working tree. Targeted `node --check` and Python syntax checks passed for changed boot/runtime files. The existing portable build script now writes its archive to the project root.

- Archive: `N:\Horde Studio\app\Horde-Studio-v18.3.6-portable.zip`
- Size: 525,679,224 bytes
- SHA256: `62c10953317d5d3e010eb00b4574e9037381831571ed72af1ceec33d1e9cc380`
- Verification: archive CRC/integrity, public world and bundled media provenance, reference closure, launchers, VH2 dependency closure, timeline boot/replay, and isolated packaged bridge HTTP boot all passed via `scripts/verify-portable-package.py` and its child checks.

The ZIP is local-only and is ignored by the main branch.

## WP04 — Publication

Remote `origin` is `https://github.com/Frief84/hordestudio.git`. `upstream` and `apk` were not written. A fresh fetch found `main` and `test` up to date; dry-run checks reported zero conflicts and zero remote-only changes. No merge or force push was used.

- Main application/layout commit: `76a443f0019e2ff7a5bdec58ed241d77c31a06ba`
- Main branch ignore configuration: `047e84e` (full hash pending)
- Main sync-reference update: `406c6a12e1d4216c5739ad92e3c2a2f546a5de69`
- Test commits and remote verification: pending.

## WP05 — Local data backup

The eight removed test ZIPs and their hashes are listed in `N:\Horde Studio\backups\repository-finalization-20261231\tracked-test-zips\manifest.json`. Full local-state and unique-worktree backup: pending. No expressly deleted world data was restored.

## WP06 — Workspace rebuild

Pending remote verification and full backup. The old workspace will be renamed and preserved, never deleted by this work.

## WP07 — Smoke checks

Pending the rebuilt workspace. Only short smoke checks are planned.

## Open limitations

- Latent door-action port defect and other engine findings in the Living Worlds audit remain for later work.
- The VH2 HTTP 400 console resource response has no recorded URL and remains unclassified.
- Old published history may still contain the eight historical test ZIPs; the new branch tip will exclude them.
