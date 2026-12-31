# Repository finalization report

Status: repository finalization and final-path smoke checks verified on 2026-12-31. Personal functional acceptance pending. The old workspace remains fully retained at its timestamped backup path.

## Accepted prior work

The existing Chat, Living Worlds, VH2 (29/29), engine, survival, and browser persistence results from the earlier reports are accepted. No full engine gate, survival run, or live model test was repeated. OpenCode's original-world backup and adapted regression fixture were taken over. The short regression suites passed 9/9; the fixture stock script and its opt-in browser authoring section also passed in the rebuilt workspace.

## World architecture and current branch tips

The one-time six-world cleanup and its fixed private world ID were removed from `app.js`; ordinary Storage Bridge reconciliation remains. The four public bundled definitions now reside in separate `.horde_world` files under `worlds/bundled/`, listed by `manifest.json` and fetched at startup. The former executable world-definition modules and the targeted Policy Panic migration were removed. The private original remains a local `.liv_definition` with its `.liv_world` timeline and media. Four public files served HTTP 200 after startup; the local bridge catalog served six active definitions and one timeline. The fixture has remapped location/entity IDs and no original media.

- `main` commit / `origin/main`: `5f7dd5a600b9314db5c8da161b69671624e8d7e1`; tree: `ef47f2e9aba9097ef9c4a2e777f238bf5b11c4e9`.
- `test` privacy/fixture commit: `4b693dea5638cf54d6e3b01089a6f5535ef7a625`; tree at that commit: `da6cd16e7bda6a98571e1d9229eddf40a86196a1`. The published report is a later `test`-only commit; its tip is verified by the final sync status.
- Local and remote branch hashes and tree hashes matched after fetch. The sync tool reported zero unassigned paths. There were no merges, force pushes, history rewrites, or upstream writes.
- Historical private content remains reachable in older published commits by design. The current tips exclude the original definition, portraits, timeline, prior private exports, and raw P4.3b model records. All four public game worlds and their media remain on `main`; the anonymized fixture is on `test` only.

## Backups and local data

- Private original and ten media files: `N:\Horde Studio_back\backups\submission-vault-private-20261231` — all 12 manifest hashes verified.
- Project/local-state backup: `N:\Horde Studio_back\backups\repository-finalization-20261231\local-state` — all 326 manifest hashes verified. The browser export in `browser/horde_backup_2026-12-31.hordebackup` passed ZIP CRC. The earlier Chrome profile-copy directory contains no files; the browser export is the usable Chrome backup.
- Private raw P4.3b records removed from the current `test` tip: `N:\Horde Studio_back\backups\repository-finalization-20261231\private-test-records` (27 files with SHA256 manifest). Historical test ZIPs remain separately backed up under `tracked-test-zips`.
- Additional integration worktree: `N:\Horde Studio_back\hordestudio-integration-20261225` retained; its 97 tracked changes are backed up as a binary patch at `N:\Horde Studio_back\backups\repository-finalization-20261231\integration-worktree`. Other registered worktrees were left in place.
- Local restored data in the new workspace: nine definition records (six active, three deletion tombstones), one timeline, 23 referenced media files, and TTS selection. Tombstones were preserved to avoid reviving deleted worlds. The current VH2 SQLite database passed `quick_check` and was retained in its existing AppData location; its verified backup also remains available. The private original loaded with 11 locations and four timeline history entries.
- Firefox profile data were not read, copied, or changed during this continuation. An earlier incomplete Firefox backup reports access errors and is not used. Port `43127` and origin `http://127.0.0.1:43127` remain the same, and the original workspace remains intact. No manual Firefox export is required for this path-preserving rebuild.

## Rebuilt workspace and final-path smoke checks

The clean fork `main` was cloned and installed at `N:\Horde Studio\app`. The user moved the entire old workspace root to `N:\Horde Studio_back` and preserved the original project at `N:\Horde Studio_back\app-preserved-20261231-2230`. The published `test` inventory was materialized beside `main` without checkout or merge using the existing assignment store and sync tool. `upstream` points to the original repository and was not written. Python media dependencies were installed from `uv.lock` offline; lockfile-matched Playwright 1.64.1 packages were reused from the old workspace. No models were downloaded.

Bridge health, public world HTTP loading, local catalog, private timeline load, VH2 status, and isolated Chrome navigation through Chat Library, Worlds and VH2 passed. The browser found four public worlds and zero page errors. The isolated browser blocked write-capable Living World routes, so it did not alter productive worlds. The sync status showed zero unassigned paths and 34 local-only restored files.

## Portable ZIP

`N:\Horde Studio\app\Horde-Studio-v18.3.6-portable.zip` is local only. It is 523,749,058 bytes, SHA256 `03c8d1d2eebbfca7ab6344d4a965cbfba37f50302c76d01d6b371fc731f5f376`. The existing build and verification tools passed archive CRC, public world and media completeness, dependency closure, timeline boot/replay, launchers, and isolated packaged bridge boot. The ZIP contains all four public world files and excludes the private original, test fixture, tests, audit reports, and local media.

## Final path, worktrees, and limitations

The user's move retained the entire old root under `N:\Horde Studio_back`. The rebuilt application, both local branch inventories, assignment store, and sync tool are now under `N:\Horde Studio`, with the application at the required `app` path. The six old registered worktrees remain attached to the preserved old repository. Their `.git` pointers and the old repository's worktree metadata were repaired and verified with `git worktree list`; the integration worktree still has its 97 unique tracked changes. Original pointer contents were backed up at `N:\Horde Studio\worktree-link-repair-20261231`. The new repository uses its own Git metadata.

The final-path smoke check repeated bridge health, public world file serving, private definition and timeline loading, VH2 status, isolated Chrome navigation, and the nine short regression tests. The four workspace-root files (`Start Horde Studio.bat`, `start-horde-studio.sh`, `Start Horde Studio.command`, `START HERE.txt`) were placed beside `app`. The three launchers match the verified versioned copies under `app/scripts/portable/`; the local start guide describes this prepared workspace. The Windows root batch launcher was executed and returned HTTP 200 for `/health` and the public world manifest before controlled shutdown. The macOS and Linux launchers were checked for correct routing to `app` but not executed on Windows. The browser authoring section also passed. There were zero browser page errors and zero unassigned paths. The final ZIP's SHA256 was unchanged by the path switch. Local and remote branch tips and tree hashes were rechecked after the report publication.

The latent door-action port defect and the earlier unexplained VH2 HTTP 400 response remain documented for later work. Old published history still contains previously published private content because history rewriting was prohibited. Absolute `source` paths in older local backup manifests refer to the former workspace root; the backup files and relative SHA256 entries remain intact under `N:\Horde Studio_back\backups`.
