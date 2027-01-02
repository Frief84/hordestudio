# Adapter Contract: Re-running Phase-3 Criteria Against the Real Store

Phase 3 harnesses are written so the future implementation can be
gated on the same criteria without rewriting the assertions. Two
kinds of harness exist; they plug in differently.

## 1. Real-code probes (already executable)

These load productive code and pin current behaviour. The future
implementation must keep them passing, or record a deliberate,
reviewed behaviour change in the matrix:

- `harness/test_living_world_store.py` (LWS-*) — `LivingWorldStore`.
- `harness/test_vh2_contract.py` (VH2-*) — real `WorldService`.
- `harness/test_archive_roundtrip.js` (ARC-*) — real
  `human-package.js` / `large-archive.js`.
- `harness/test_browser_idb_acceptance.js` (BID-*) — real `HordeDB`
  in an isolated profile.

If a future change legitimately changes one of these behaviours
(e.g. definition-save ordering), update the harness *and* the
matrix row in the same commit, with the reason recorded. Never
weaken a check to make it pass.

## 2. Reference-only probe (contract, not implementation)

`harness/test_sqlite_contract_probe.py` (SQL-*) implements the
smallest schema satisfying the contract. It must **not** be imported
by productive code. The real store replaces it behind the same
intent surface:

| Reference function | Real-store obligation |
|---|---|
| `connect()` pragmas (WAL, FULL, FK, busy_timeout, auto_vacuum before first WAL) | Bridge `get_persistence_service()` connect helper; same pragma set |
| `migrate()` version gate | `user_version` migration runner; refuse unknown versions, preserve file |
| `write_record(expected_revision)` | Every bridge write route; `BEGIN IMMEDIATE` + revision check, `Conflict` on stale |
| `idempotent_command(key, body, handler)` | `commands` table on every retryable endpoint; fingerprint = SHA-256(canonical body) |
| `project_full` / `project_delta` | Projection maintenance in the same transaction as the blob write; empty delta = 0 writes; unknown path = full rebuild |
| Crash subprocess tests | Re-run against the real DB file with `os._exit` before/after commit; `integrity_check` = ok |
| Concurrency threads | Re-run with two bridge connections; second writer fails cleanly, retry with fresh revision succeeds |

The adapter is a thin test-side shim: it maps the reference
functions onto bridge HTTP routes (or, for VH2-adjacent checks, the
real `WorldService`), uses the same `fixtures/` and
`fixtures/expected_hashes.json`, and writes results with the same
check IDs. If the real store cannot satisfy a check, the check is a
finding — not a reason to edit the reference probe to match.

## 3. Fixtures are the shared vocabulary

`fixtures/generate_fixtures.py` (seed 42) produces the only
synthetic data any acceptance harness may use. A future harness
that needs a new domain must add it to the generator and regenerate
`expected_hashes.json`; hand-edited fixtures invalidate the manifest
hash check in `common.verify_fixture_hash`.

## 4. Isolation rules (non-negotiable)

- All writes under `phase3/results/`; `common.ensure_inside_phase3`
  refuses anything else. Temp dirs are created inside `results/`
  and removed.
- Browser harnesses use a fresh persistent profile under
  `results/` and a static file server only — no bridge, no
  productive profile.
- VH2 harnesses point `WorldService` at a temp DB only.
- No test data in productive worlds, characters, chats, humans, or
  timelines (AGENTS.md).
