# Repository finalization report

Status: publication and temporary rebuild verified on 2026-12-31. Final workspace path switch is blocked by Windows access denial; personal acceptance pending. The old workspace has not been deleted or altered for the rebuild.

## Accepted prior work

The existing Chat, Living Worlds, VH2 (29/29), engine, survival, and browser persistence results from the earlier reports are accepted. No full engine gate, survival run, or live model test was repeated. OpenCode's original-world backup and adapted regression fixture were taken over. The short regression suites passed 9/9; the fixture stock script and its opt-in browser authoring section also passed in the rebuilt workspace.

## World architecture and current branch tips

The one-time six-world cleanup and its fixed private world ID were removed from `app.js`; ordinary Storage Bridge reconciliation remains. The four public bundled definitions now reside in separate `.horde_world` files under `worlds/bundled/`, listed by `manifest.json` and fetched at startup. The former executable world-definition modules and the targeted Policy Panic migration were removed. The private original remains a local `.liv_definition` with its `.liv_world` timeline and media. Four public files served HTTP 200 after startup; the local bridge catalog served six active definitions and one timeline. The fixture has remapped location/entity IDs and no original media.

- `main` commit / `origin/main`: `5f7dd5a600b9314db5c8da161b69671624e8d7e1`; tree: `ef47f2e9aba9097ef9c4a2e777f238bf5b11c4e9`.
- `test` privacy/fixture commit: `4b693dea5638cf54d6e3b01089a6f5535ef7a625`; tree at that commit: `da6cd16e7bda6a98571e1d9229eddf40a86196a1`. The published report is a later `test`-only commit; its tip is verified by the final sync status.
- Local and remote branch hashes and tree hashes matched after fetch. The sync tool reported zero unassigned paths. There were no merges, force pushes, history rewrites, or upstream writes.
- Historical private content remains reachable in older published commits by design. The current tips exclude the original definition, portraits, timeline, prior private exports, and raw P4.3b model records. All four public game worlds and their media remain on `main`; the anonymized fixture is on `test` only.

## Backups and local data

- Private original and ten media files: `N:\Horde Studio\backups\submission-vault-private-20261231` — all 12 manifest hashes verified.
- Project/local-state backup: `N:\Horde Studio\backups\repository-finalization-20261231\local-state` — all 326 manifest hashes verified. The browser export in `browser/horde_backup_2026-12-31.hordebackup` passed ZIP CRC. The earlier Chrome profile-copy directory contains no files; the browser export is the usable Chrome backup.
- Private raw P4.3b records removed from the current `test` tip: `N:\Horde Studio\backups\repository-finalization-20261231\private-test-records` (27 files with SHA256 manifest). Historical test ZIPs remain separately backed up under `tracked-test-zips`.
- Additional integration worktree: `N:\Horde Studio\hordestudio-integration-20261225` retained; its 97 tracked changes are backed up as a binary patch at `N:\Horde Studio\backups\repository-finalization-20261231\integration-worktree`. Other registered worktrees were left in place.
- Local restored data in the temporary new workspace: nine definition records (six active, three deletion tombstones), one timeline, 23 referenced media files, and TTS selection. Tombstones were preserved to avoid reviving deleted worlds. The current VH2 SQLite database passed `quick_check` and was retained in its existing AppData location; its verified backup also remains available. The private original loaded with 11 locations and four timeline history entries.
- Firefox profile data were not read, copied, or changed during this continuation. An earlier incomplete Firefox backup reports access errors and is not used. Port `43127` and origin `http://127.0.0.1:43127` remain the same, and the original workspace remains intact. No manual Firefox export is required for this path-preserving rebuild.

## Temporary rebuilt workspace and smoke checks

The clean fork `main` was cloned to `N:\Horde Studio\app-rebuilt-20261231-2230`. The published `test` inventory was materialized beside `main` without checkout or merge using the existing assignment store and sync tool. `upstream` points to the original repository and was not written. Python media dependencies were installed from `uv.lock` offline; lockfile-matched Playwright 1.64.1 packages were reused from the old workspace. No models were downloaded.

Bridge health, public world HTTP loading, local catalog, private timeline load, VH2 status, and isolated Chrome navigation through Chat Library, Worlds and VH2 passed. The browser found four public worlds and zero page errors. The isolated browser blocked write-capable Living World routes, so it did not alter productive worlds. The sync status showed zero unassigned paths and 34 local-only restored files.

## Portable ZIP

`N:\Horde Studio\app-rebuilt-20261231-2230\Horde-Studio-v18.3.6-portable.zip` is local only. It is 523,749,058 bytes, SHA256 `03c8d1d2eebbfca7ab6344d4a965cbfba37f50302c76d01d6b371fc731f5f376`. The existing build and verification tools passed archive CRC, public world and media completeness, dependency closure, timeline boot/replay, launchers, and isolated packaged bridge boot. The ZIP contains all four public world files and excludes the private original, test fixture, tests, audit reports, and local media.

## Remaining block and limitations

Windows returns `Access to the path 'N:\Horde Studio\app' is denied` for renaming the old root, even after the user closed Explorer/editor/terminal windows, OpenCode and Horde processes were stopped, and an elevated retry was made. Rename probes elsewhere succeeded. Therefore the required timestamped old-workspace path and final `N:\Horde Studio\app` replacement have **not** been completed. The old workspace remains at its original path; no deletion or replacement was attempted. The new ZIP is in the temporary new workspace until the path switch is possible. External worktree `.git` links must be repaired after a future rename because they currently point to `app/.git`.

The latent door-action port defect and the earlier unexplained VH2 HTTP 400 response remain documented for later work. No unrelated engine changes were made.
