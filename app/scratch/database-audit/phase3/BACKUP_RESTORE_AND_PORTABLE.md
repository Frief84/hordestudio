# Backup, Restore and Portable Compatibility

Phase 3 pins the backup/restore and portability contracts that the
central store must keep. It does not change any backup code.

## 1. What a full backup must contain

`.hordebackup` (ZIP, `horde-large-archive` kind `full-backup`) is
generated from live state by `exportFullBackup`
(`infrastructure/transfer/full-backup.js:298-375`) and validated by
`validateBackupData` (`:4-216`) before import. Completeness is
defined by the fixture manifest (`fixtures/expected_hashes.json`):
every domain in matrix DOM rows with counts equal to the source,
including chat assets and companion video assets read individually,
and one VH2 transfer checkpoint per life found in
`companionTimelines[*].sessions[*].vh2`.

Export guards (unchanged contract): refuse while a chat/world/
companion/video turn is in flight, wait for pending saves, and
re-check `stateRevision` before and after packing. A stale export
must not be downloaded.

## 2. Validation and restore atomicity

Import (`importFullBackup`, `:377-518`) validates everything first,
restores VH2 service lives first (never overwriting existing lives;
an unchanged retry may finish an interrupted restore), then commits
browser state in **one** revision-checked `saveState` transaction.
On failure, live browser data is unchanged (in-memory state is
restored from the `previous` snapshot). Unfinished video jobs are
marked `unknown` on restore so they are not auto-submitted again.

Phase-3 status: the fixture-level contract (format/version, caps,
counts, redaction, emergency flag) is probed by
`harness/test_backup_and_archive_contract.py` and the real
`large-archive` pack/unpack round-trip by
`harness/test_archive_roundtrip.js`. The real `validateBackupData`
and the browser restore path are **PENDING** (BKP-02/03/04) — they
need a browser harness loading the real factory, which does not
exist yet. Do not treat the fixture probes as proof of the validator.

## 3. Secrets

`redactGlobalSettingsCredentials` (`full-backup.js:218-231`) deletes
`localApiKey`, `embeddingApiKey`, `localTtsApiKey`,
`localImageApiKey`, `labs.apiKey`, and blanks VH2 self-host
`accessToken`s. Phase 3 asserts this on the fixture (BKP-06/07).
The same redaction contract applies to any future export generated
from the shared store, and to `*.horde_world` definition exports.
The shared store itself must not gain plaintext keys by default
(SEC-01); `rememberApiKey` becomes a secrets-vault feature.

## 4. SQLite-level backups

For the central store, the proven pattern is VH2's: online backup
(`sqlite3` backup API) or `VACUUM INTO` after
`wal_checkpoint(TRUNCATE)`, then `PRAGMA integrity_check`. Phase 3
probes both the integrity and the row-count equality of a backup
copy (SQL-15/16) on the reference schema. A backup file must be
usable without its `-wal`/`-shm` sidecars. VH2 lives keep their own
checkpoint transfer format (`horde-vh2-transfer-checkpoint`,
`virtual_humans/backend/vh2_backup.py`); a central backup alone is
not a VH2 backup until the Phase-9 merge gate.

## 5. Portable installation

- **No state in the package.** `scripts/portable-package.py`
  excludes `*.sqlite`, `*.sqlite-wal`, `*.sqlite-shm`, `*.db`,
  `*.liv_world`, `.env`, and `scratch/`. PORT-01 re-checks this on a
  staged archive; `scripts/verify-portable-package.py` already
  asserts the layout/launcher routing and is the model for that
  check.
- **`CONFIG_DIR` holds the data, not the app folder.**
  `horde_mcp_bridge.py:601-608` resolves `HORDE_CONFIG_DIR` else
  `%APPDATA%\Horde Studio` / `~/Library/Application Support/Horde Studio`
  / `$XDG_CONFIG_HOME/horde-studio`. The shared store lives there
  (like `vh2-worlds.sqlite`), so moving the portable folder does
  not move user data. PORT-02 proves relocation with an isolated
  `HORDE_CONFIG_DIR` (the pattern `verify-portable-package.py:125`
  already uses).
- **Stdlib only.** The shared store uses Python stdlib `sqlite3`;
  the launcher remains a single Python entry point plus staged
  Node for the VH2 kernel. PORT-03 gates on zero new dependencies.
- **Fresh copy starts empty and imports.** A portable copy without
  `CONFIG_DIR` data must start with an empty store and restore all
  domains from a pre-migration `.hordebackup` (PORT-04), including
  VH2 lives via checkpoint restore, never by editing the SQLite
  file directly.
