# Horde Studio — Database Architecture Recommendation

> Recommendation only. **Nothing here is implemented.** Every claim is
> tied to source evidence (`DATABASE_STORAGE_INVENTORY.md`) or a
> reproducible measurement (`DATABASE_BENCHMARK_RESULTS.md`).
> The migration sequence is in `CENTRALIZED_USER_DATA_MIGRATION_PLAN.md`.

## 1. Decision (phased, not a big-bang switch)

**Recommended target: one central local SQLite database behind the
existing Python bridge, with IndexedDB demoted to an offline cache, and
the world-definition file format (`*.horde_world` + `manifest.json`)
preserved as the portable definition/export format.**

That is a *hybrid within SQLite*: normalised tables only for the hot,
queryable facts (NPC observations, relationships, messages/history,
events), JSON payload columns for the long tail of authored/runtime
fields, and content-addressed media files — mirroring the hybrid VH2
already uses (`worlds.state` blob + `entity_views`/`transcript_messages`
projections, `vh2_runtime.py:408-453`), but generalised to the whole app
and, crucially, **delta-updated** instead of rebuilt.

Why this and not a single pure format: the benchmark (§2.3–2.5) shows
normalisation costs write time and bytes, but buys 10–800× on lookups;
JSON blobs are cheap to write but force full serialisation on every
change. A hybrid keeps the write path fast for the 99% of fields nobody
queries and makes the 1% that are searched (memories, relationships,
conversations) indexable. The current code already proves both halves
work: VH2's projection tables work, and the IDB gzip shards prove the
blob format is portable.

## 2. Evaluation against the actual requirements

| Criterion | SQLite (WAL) | PostgreSQL | DuckDB | JSON / files (current bridge) | In-memory only | Hybrid (SQLite + IDB cache) |
|---|---|---|---|---|---|---|
| **Performance (measured)** | Blob write 2.2–32 ms; batched normalised update 0.8–1.9 ms; indexed obs lookup ≤0.06 ms at 1,000 NPCs, 0.027 ms at 10,000 | Not measured (no server available, installs prohibited) — theoretical | Not measured — no server/binary available | Full serialise 13–143 ms; catalog full-parse; base64 round-trips | Linear scans 0.6–17 ms; dict lookup ~0.3 µs | Combines measured strengths |
| **Portability** | Single file, stdlib `sqlite3` — already used, no install | Server process, initdb, port — breaks the one-file launcher (`start-horde-studio.sh` execs `horde_mcp_bridge.py` only) | Single file, but needs a DuckDB binary/wheel in the portable package (staging scripts only stage Node) | Already portable; `.liv_world` ZIP export exists | None — lost on reload | Single file, same launcher |
| **Resource use** | One process (the bridge), WAL + `synchronous=FULL` already tuned in `vh2_runtime.py:487-507` | Extra daemon + RAM | Columnar, good for scans, heavy for point writes | `catalog()` hydrates *all* definitions + media (`living_world_storage.py:300-373`) | Holds *everything* decoded (`state.js:375-406`) | IDB cache can be bounded per campaign |
| **Maintainability** | Schema migrations already exist (`PRAGMA user_version` 0–10, `vh2_runtime.py:398-485`); one owner (`horde_mcp_bridge.py`) | Real migration tooling, but new operational surface | Analytical focus; transactional DML is not its strength | Format churn visible: `DB_VERSION` 1→2 sharding, `WORLD_SHARD_FORMAT`, legacy `worldInstances` fallback | No persistence semantics at all | Reuses VH2 patterns; risk is dual-write during transition (plan §4) |
| **Data security** | File permissions `0o600` already set (`vh2_runtime.py:485`); but API keys are plaintext when `rememberApiKey` — see §4 | Roles, row-level security, TLS built in | File-permissions only | Secrets in sessionStorage by default; mirror is redacted | Secrets in tab memory | Same bridge auth gates as today (§4); secrets vault is a separate workstream |
| **Multi-user** | Single writer + `BEGIN IMMEDIATE`, per-row revision (VH2 `worlds.revision`, IDB `stateRevision`, bridge content-hash revisions) | Row-level security, concurrent writers — the only option that truly fits many simultaneous users | Read-optimised; not a multi-writer OLTP store | Per-browser only; reconcile is fingerprint-based conflict copies | Per tab | Per-user `owner_id` + revision checks; LAN concurrency via the existing bridge locks |
| **FTS / JSON** | FTS5 available in SQLite 3.50.4 (build feature to verify at implementation); `json_extract` already used (`vh2_runtime.py:639`) | Full-text + JSONB, superior | JSON support, OLAP-flavoured | None — grep for `JSON` in Python is `json.loads/dumps` only | None | FTS5 over observations/messages; JSON payloads elsewhere |

**Rejected, with reasons:**

- **PostgreSQL**: no measured benefit for this workload; the app is
  launched by a single Python process with no server provisioning, and
  the portable package stages Node only. Revisit only if a real
  multi-user server deployment (many simultaneous writers, remote
  hosting) becomes a product requirement — then it is a *server*
  decision, not a storage swap.
- **DuckDB**: its strength (columnar OLAP scans) does not match this
  workload (point updates, append-only events, small working sets).
  Adding a binary/wheel to the portable package for an unmeasured
  benefit is not justified. A future *analytics* read-model over an
  exported SQLite snapshot is the only sensible DuckDB use.
- **Pure JSON/file store**: proven costs — full-document rewrite per
  save, `catalog()` full-parse, no query capability, base64 media
  round-trips (§1.7–1.8 of the performance audit).
- **Pure in-memory**: correct as a simulation cache (the tick mutates
  plain objects in `npc-simulation.js`), wrong as a store — it is what
  makes startup load everything and saves clone everything.
- **IndexedDB as the central store**: it is per-origin, per-device, and
  has no indexes (one key-value store, `app.js:4-8`); multi-device
  sharing would require replicating blobs. Keep it as the offline
  cache only (§3).

## 3. Target shape (sketch — not a schema to implement now)

One file, e.g. `CONFIG_DIR/horde-studio.sqlite` (same `CONFIG_DIR`
resolution as `vh2-worlds.sqlite`, `horde_mcp_bridge.py:601-612`),
WAL + `synchronous=FULL` + `foreign_keys=ON`, `user_version` migrations,
`BEGIN IMMEDIATE` write transactions, a monotonic `revision` per mutable
row mirroring the existing three revision schemes (IDB `stateRevision`,
VH2 `worlds.revision`, bridge content-hash).

- **Normalised (hot query paths):** `npcs`, `observations` (index
  `(world_id, npc_id, at)`), `relationships` (PK `(world_id, a_id, b_id)`),
  `messages` (chat + world history, index `(session_id, position)`),
  `events` append-only with triggers (as in VH2), `chat_sessions`,
  `characters`, `personas`, `rooms`, `presets`.
- **JSON payload (long tail):** `worlds(id, owner_id, revision, definition TEXT)`
  for authored definitions, `world_instances(id, world_id, revision,
  state TEXT)` for the remaining runtime aggregate — exactly the VH2
  `worlds` table shape. Normalised rows are *projections* maintained in
  the same transaction (as `commit_event` does for transcript/library),
  updated **delta-only** (benchmark §2.5: 26–325 ms → 1–38 ms).
- **FTS5** (when implemented): virtual tables over `observations.text`
  and `messages.text`, fed by triggers — replaces the O(n·d) cosine /
  lexical scans in `embedding.js` for the keyword path; embeddings stay
  in a blob column until a real ANN need is measured.
- **Media:** keep content-addressed files (`media/<kind>/<sha256>.bin`,
  as in `living_world_storage.py:58-60`) referenced by hash from rows;
  stop embedding base64 data-URLs in JSON payloads on the server side.
- **Users:** `users(id, name, created_at)` + `owner_id` on every mutable
  table; one shared DB file, per-user revision checks. No separate DB
  per user until a security requirement demands it.
- **Bridge as the only writer**: browser code keeps calling bridge
  routes (extend the existing `/living-worlds/*` and `/vh2/*` patterns);
  the browser must not write the SQLite file directly. This preserves
  the AGENTS.md boundary ("Keep browser code free of … backend database
  writes").
- **IDB demoted**: per-campaign offline cache, populated on load,
  invalidated by `revision`; `sessionStorage` API keys stay tab-scoped
  as today. `localStorage` mirror for settings can be dropped once the
  central store is authoritative — it exists only as an eviction
  recovery path (`state.js:753-780`).

## 4. Security constraints (must not be relaxed by centralisation)

- Bridge binds `127.0.0.1:43127` by default (`.env.example`);
  LAN binding (`0.0.0.0`) stays opt-in. Remote access keeps the existing
  VH2 pattern: bearer token ≥ 32 chars, origin allowlist, loopback-only
  routes (`horde_mcp_bridge.py:4475-4483, 5515-5518`) — extend, don't
  weaken, when opening non-VH2 routes.
- API keys: today plaintext in IDB when `rememberApiKey` is on, tab-only
  otherwise. Centralisation must **not** make the default worse: keep
  session-only default, and treat a secrets vault (OS keychain or
  encrypted table with a user passphrase) as a prerequisite for any
  LAN-shared deployment. VH2 provider tables already store `api_key`
  columns (`vh2_flights.py`, `vh2_ticketmaster.py`) — flag, don't copy.
- `*.horde_world` definition exports and `.hordebackup` archives are
  shareable artefacts; keep the credential redaction in
  `redactGlobalSettingsCredentials` (`full-backup.js:218-231`) as the
  contract for any central export.

## 5. What stays unchanged

- `worlds/bundled/*.horde_world` + `manifest.json`: shipped definition
  format, loaded through the existing world loader. Runtime state is
  *not* a `.horde_world` file; definitions remain importable/exportable
  independently of the central store.
- `.liv_world` / `.liv_world.zip`: demote from mirror to **on-demand
  export** (generated from the central store), so existing imports keep
  working without a second primary copy.
- VH2's SQLite file can be migrated into the central DB later, or left
  as a second file behind the same bridge — decide in migration Phase 4;
  do not merge schemas in Phase 1.
- Simulation hot loop stays in-memory in the browser; the DB is the
  commit boundary, not the tick substrate.

## 6. Open decisions (explicitly undecided)

1. FTS5 availability in the shipped Python build (verify `sqlite3` FTS5
   compile option before promising keyword search).
2. Secrets vault design (keychain vs passphrase-encrypted table).
3. Whether VH2 merges into the central DB or stays a second file.
4. Whether chat history normalisation is worth the migration cost, or
   whether `messages` as JSON per session is sufficient at realistic
   chat sizes (benchmark §2.3: blob writes are cheap; only *search*
   needs rows).
5. LAN multi-user: is the target one household PC + phones, or a real
   multi-user server? The latter would reopen the PostgreSQL question.
