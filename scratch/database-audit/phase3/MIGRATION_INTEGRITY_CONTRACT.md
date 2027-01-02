# Migration Integrity Contract: IndexedDB → SQLite

This contract fixes, before any implementation, what "lossless" means
for the migration described in `../CENTRALIZED_USER_DATA_MIGRATION_PLAN.md`
and refined in `../SHARED_PERSISTENCE_ARCHITECTURE.md`. It does not
re-describe the inventory (Phase 1) or the measurements (Phase 2).

## 1. Domain manifest (one authority per datum)

Every migratable domain has exactly one source and one target. A
domain is migrated only when its row in this manifest is complete.
Domains not listed (video worlds, embedding caches, diagnostics,
debug records, multiplayer campaign lists, session secrets) are
explicitly **not** migrated as authorities — see
`../SHARED_PERSISTENCE_ARCHITECTURE.md` §2 and matrix DOM-10.

| Domain | Source (today) | Target (after migration) | Cache after migration |
|---|---|---|---|
| World definitions | IDB `worlds` + bridge `.liv_definition` | shared store `world_definitions` | IDB manifest only |
| World instances / timelines | IDB `worldInstance:<id>` gzip shards | shared store `world_instances` (blob + projections) | active instance only |
| Observations / events | `entityStates[].observations`, `sess.history` | normalised `observations` / `events` projections | working window |
| Chat sessions / messages | IDB `chats`, `chatContinuities` | normalised `messages` + FTS5, `chat_sessions` payload | recent session |
| Characters, personas, rooms, presets, regex | IDB wholesale arrays | one table per kind, JSON payload | yes, revision-invalidated |
| VH1 companions / timelines | IDB `companions` / `companionTimelines` | shared store `companions`, messages | active timeline |
| VH2 lives | `vh2-worlds.sqlite` | unchanged until Phase-9 merge gate | none (HTTP only) |
| Media bytes | IDB Blobs / data-URLs, bridge `media/*.bin` | content-addressed `CONFIG_DIR/media/<kind>/<sha256>.bin` | transition only |
| Settings (non-secret) | IDB `globalSettings` + localStorage mirror | shared store `settings` | dropped after 2 clean restarts |
| Secrets | sessionStorage (default) / IDB if `rememberApiKey` | **session only**; `rememberApiKey` → secrets vault | never in shared store |

## 2. Verification per record

For every record, in this order:

1. **Capture source manifest first.** Before any write, record per
   domain: record count, byte size, `stateRevision` /
   `databaseIdentity`, and SHA-256 of the canonical encoding of each
   record. Canonical encoding is the shared `encode()`
   (`sort_keys=True`, compact separators, `allow_nan=False` —
   `vh2_runtime.py:91-92`); Phase-3 fixtures pin this with
   `fixtures/expected_hashes.json`.
2. **Hash check.** SHA-256(canonical source) == SHA-256(stored data)
   for 100% of records. Any mismatch: the record stays in the source,
   the domain aborts, and the failure is reported by record id.
   No "best effort" partial domain.
3. **Count check.** Counts per domain (including nested counts:
   sessions, history, observations, relationships, quests, objectives,
   messages) equal source counts exactly. Duplicates count as
   failures, never as "extra".
4. **Structural checks.** Unsafe keys (`__proto__`, `prototype`,
   `constructor`) rejected; non-finite numbers rejected; caps from
   `full-backup.js` / `companion-storage.js` enforced server-side too
   (matrix DOM-05/06/09, BKP-04/05).
5. **`PRAGMA integrity_check` = ok** after every migration batch and
   at domain completion.

## 3. Revisions and conflicts during migration

- The migration writes with an explicit `expected_revision` per record
  (the source revision captured in step 1). A concurrent browser write
  between capture and write must produce a `Conflict`, not an
  overwrite; the domain is re-captured, not forced.
- New rows start at revision 1. Updates are monotonic. A re-run of the
  migration over an already-migrated record with identical data must
  be a no-op (no revision bump, no duplicate — IDEM-03).
- Legacy bridge revisions (content-hash of `.liv_world` file) are
  translated at the bridge boundary only; the store keeps one
  monotonic integer revision per row (Phase 2 §2.2.5).

## 4. Tombstones, deletes, and the two-restart gate

- Deletes are tombstones first (`.liv_world.deleted` precedent,
  `living_world_storage.py:467-485`). Physical removal of source
  records happens only in roadmap Phase 9.
- No source record is deleted until **two consecutive clean restarts
  plus one export-from-central** hash-match the pre-migration
  `.hordebackup` (roadmap rule 0.5). The export must be generated
  from the new authority, not copied from the source.
- Rollback is an authority switch (feature flag), never a deletion:
  central rows written by a rolled-back phase are ignored, not
  removed.

## 5. Crash during migration

Migration is resumable per domain and idempotent per record:

- A manifest of completed domains/records is persisted *inside the
  transaction* that completes each record batch, so a crash cannot
  leave a record migrated but unrecorded.
- Killing the process mid-domain (matrix TX-06) leaves either the old
  authority fully intact for that domain or the new domain fully
  migrated; re-running the migration converges to the same final
  counts/hashes.
- A crash before commit discards the batch (TX-03); a crash after
  commit keeps it (TX-04). Both are proven on the reference probe
  today (SQL-17..20); the adapter harness must re-prove them against
  the real store with a kill-at-domain-boundary injection.

## 6. What must survive, field by field

Acceptance fixtures (`fixtures/world_instance.json`) pin the
preservation surface: sessions, history (with `sceneMemory`), all
`entityStates` fields (location, goal, mood, observations, inventory),
`npcRelationships` (sorted-id pairs), quests + objectives + rewards,
`inventory`, `ledger`, `scheduledEvents`, `factions`, `economy`,
`playerStats`, `playerState`, `checkHistory`, `goals`.
Chat: sessions, messages, continuities, `activeSessionId`.
Reference data: characters, personas, rooms, presets, regex, theme,
non-secret settings. Secrets are preserved only in the sense of
§1: they must **not** arrive in the store.

## 7. Authority audit (post-migration check)

After each authority switch, a key audit asserts that IndexedDB
contains no authoritative record for migrated domains (only bounded,
revision-invalidated cache entries and the explicitly non-migrated
domains). This audit is the OFF-01 gate; it does not exist yet and
is part of the implementation phase.
