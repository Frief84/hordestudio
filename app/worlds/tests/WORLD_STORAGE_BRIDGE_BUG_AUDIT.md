# World Storage Bridge Bug Audit

- Date: 2026-12-30
- Scope: Phase 3.1 central, browser-independent Living World storage.
  Symptoms: HTTP 400 on `npc-health.js`, `npc-personality.js`,
  `npc-needs-environment.js`; HTTP 404 on
  `GET http://127.0.0.1:43127/living-worlds/catalog`;
  `Unknown Living World endpoint`; `Living World bridge reconciliation failed`
  (`app.js:1659/1661`) and `Living World bridge refresh failed`
  (`app.js:1701/1703`).
- Method: live HTTP probes against `127.0.0.1:43127`, source inspection of
  `horde_mcp_bridge.py`, `living_world_storage.py`, `worlds/app/persistence.js`,
  `app.js`, `index.html`, `Start Horde Studio.bat`; process inspection.
  No world, browser profile, timeline, or IndexedDB data was deleted or
  modified. No regression suites were run.
- Branch: reports belong to branch `test` (`worlds/tests/`). Not committed
  or pushed. One permitted source fix is applied and left uncommitted
  (see §5).

## Verdict

Two independent defects, either of which breaks the reported symptoms:

1. **The bridge process serving port 43127 is stale.** Its `/health` build
   `20260908-mcp-95e64cfd650f` does not match the hash computed from the
   current `app/horde_mcp_bridge.py` (`1D9D87FF32BF` before this audit's fix;
   `7B94A8A5B8CB` after). The running copy has neither the
   `/living-worlds/catalog` route nor the `npc-*.js` static registrations
   that the current frontend expects. Relaunching the launcher would have
   replaced it (`horde_mcp_bridge.py:5519-5550` compares build hashes and
   calls `/shutdown`), but nothing has restarted it since the source moved.
2. **The current source itself was missing four `STATIC_FILES` entries**
   (`worlds/npc-needs.js`, `npc-health.js`, `npc-personality.js`,
   `npc-needs-environment.js`). Every other one of the 192 local `<script>`
   tags in `index.html` resolves via `STATIC_FILES` or `STATIC_MEDIA_ROOTS`.
   Fixed in this audit (uncommitted, `main` branch, see §5). A restart is
   still required for the fix to take effect.

The central-storage design itself (disk files + revision-checked
reconciliation) is present and internally consistent; the Phase 3.1 tests
pass because they mock the bridge or test the store class directly, so they
cannot see either defect (§4).

## 1. Live evidence (2026-12-30)

All probes used `Origin: http://127.0.0.1:43127` unless noted.

| Request | Status | Body / note |
|---|---|---|
| `GET /health` | 200 | `"build": "20260908-mcp-95e64cfd650f"`, `appInstance c7a33b36cc99b361` |
| `GET /living-worlds/catalog` | **404** | `{"error": "Unknown Living World endpoint."}` |
| `GET /living-worlds/list` | 200 | 5+ timelines, e.g. `Haus am Apfelbaum – NPC-Testwelt` |
| `GET /worlds/npc-health.js` | **400** | `{"error": "'Unknown MCP provider.'"}`, `application/json` |
| `GET /worlds/npc-personality.js` | **400** | same body |
| `GET /worlds/npc-needs-environment.js` | **400** | same body |
| `GET /worlds/npc-needs.js` | **400** | same body (also unregistered; browser cache may have masked it) |
| `GET /worlds/world-time.js` | 200 | `text/javascript`, ETag `18e04591ffb29b3c-c9b`, `Cache-Control: private, max-age=0, must-revalidate` |
| `GET /worlds/npc-goal-actions.js` | (registered) | present in `STATIC_FILES` |
| `GET /living-worlds/catalog`, `Origin: http://localhost:43127` | 403 | `{"error": "Living World files are local-only."}` |
| `GET /living-worlds/nope` | 404 | same as catalog — indistinguishable from a missing route |

Consequences chain:

- `livingWorldFileServiceAvailable()` (`worlds/app/persistence.js:168-180`)
  probes only `/living-worlds/list`, which the stale bridge still serves,
  so the service reports **available**.
- `reconcileLivingWorldBridge()` (`persistence.js:284`) then requests
  `catalog` via `livingWorldFileRequest()`, which throws on non-2xx
  (`persistence.js:185-189`, the reported stack lines). `init()`
  (`app.js:1659-1663`) and the focus/30 s refresh (`app.js:1697-1708`)
  catch it and fall back to the browser's IndexedDB copy.
- The four unregistered modules never execute in a fresh browser, so
  `window.HordeNpcNeeds`, `HordeNpcHealth`, `HordeNpcPersonality`, and
  `HordeNpcNeedsEnvironment` are undefined. Downstream code guards with
  `?.` (e.g. `npc-health.js:277`, `npc-simulation.js:201-219`), so the
  failure is silent degradation (no needs/health/personality ticks), not a
  crash — and the `?.` influence registration in `npc-health.js` is
  inert without `npc-needs.js`.

## 2. Running bridge: process, version, start path, launcher

- Listener: exactly one process on `127.0.0.1:43127` — PID 45992,
  `C:\Users\Frieder\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe`,
  command line `horde_mcp_bridge.py --open` (relative path, so the
  working directory is not exposed by `Win32_Process`; the parent chain is
  a `.venv\Scripts\python.exe` shim, PID 36460). A second identical chain
  (PIDs 18620 → 42628) exists but does not hold the port — consistent with
  the launcher's replacement logic having already displaced one instance,
  or with a shim waiting on the child.
- The launcher `Start Horde Studio.bat` prefers `app/.venv\Scripts\python.exe`,
  then `uv`, then system Python, all with `cd /d "%~dp0"` and
  `horde_mcp_bridge.py --open`. The observed interpreter path indicates
  launch through the venv shim (whose real interpreter resolves to the
  Codex runtime) from a directory containing a `horde_mcp_bridge.py` —
  **not proven to be `N:\Horde Studio\app`**, because the build hash
  matches no `horde_mcp_bridge.py` found anywhere under
  `N:\Horde Studio` (32 copies hashed, none `95e64cfd650f`). The file
  that produced the running process has since been edited, or it was
  launched from a temporary/deleted copy. `BRIDGE_BUILD`
  (`horde_mcp_bridge.py:159`) is a SHA-256 prefix of the file bytes at
  import time, so this is conclusive staleness, not a version-label issue.
- `APP_DIR` is `Path(__file__).resolve().parent` and
  `LIVING_WORLD_STORE = LivingWorldStore(APP_DIR / "worlds")`
  (`horde_mcp_bridge.py:67-68`). **If the bridge is started from a
  different checkout, it reads/writes that checkout's `worlds/*.liv_*`
  files** — a second, structural way for two browsers (or two launches)
  to see different worlds even with a healthy catalog route.

## 3. Frontend/backend agreement

| Contract | Frontend (`worlds/app/persistence.js`, `app.js`) | Backend (current source) | Live |
|---|---|---|---|
| `GET /living-worlds/list` | probe + migration | `horde_mcp_bridge.py:4684` | works |
| `GET /living-worlds/catalog` | `persistence.js:284` | `horde_mcp_bridge.py:4686` → `living_world_storage.py:300 catalog()` | **404 (stale)** |
| `GET /living-worlds/load` | `persistence.js:340` | `:4688` | untested live |
| `POST /living-worlds/save`, `save-definition`, `delete-*`, `import-preview`, `delete` | `persistence.js:31,59,100,231` | `do_POST` `:4940-4977` | untested live |
| `STATIC_FILES` for `npc-*.js` | `index.html:5533-5536` | missing (fixed, §5) | **400** |

Why 400 and not 404 for the JS modules: `serve_app_file()` returns `False`
for unregistered paths (`horde_mcp_bridge.py:4605-4642`), `do_GET` then
falls through to `provider_from_path()`, which raises
`KeyError("Unknown MCP provider.")` (`:4657-4661`), mapped to HTTP 400 by
the `except (KeyError, ValueError)` handler (`:4919-4920`). There is no
generic static-file fallback by design (`:568-570`: never expose arbitrary
files from the app directory).

Origin / loopback: `kokoro_local_allowed()` (`:4440-4444`) requires a
loopback client **and** `Origin` netloc == `Host` netloc. A browser
opened at `http://localhost:43127` makes same-origin `fetch()` calls with
`Host: localhost:43127`, which matches — but any request mixing the two
names (verified: `Origin: localhost`, `Host: 127.0.0.1`) is rejected 403.
`127.0.0.1` and `localhost` are **different origins** with separate
IndexedDB; `allowed_origins()` accepts both hostnames, but that only
affects CORS, not the storage split. Always use one canonical URL.

Cache: registered files are re-read from disk on every request with an
mtime+size ETag and `max-age=0, must-revalidate` (`serve_cached_app_file`,
`:4569-4603`), so browser HTTP cache cannot serve a stale copy of a
registered module. The observed 400s are not a cache artefact; conversely,
a cached *absence* cannot occur. The three reported modules have no
`?v=` query string (`index.html:5534-5536`), but the query is stripped
before lookup (`do_GET` uses `parsed.path`), so that is cosmetic.

## 4. Central storage and sync (design, as implemented)

- **Authoritative store:** `living_world_storage.py` `LivingWorldStore`
  rooted at `APP_DIR/worlds`: one `<sha256(worldId\0timelineId)>.liv_world`
  per timeline plus `*.liv_definition`, `*.liv_world.deleted` tombstones,
  content-addressed media under `worlds/media/`. Saves are atomic
  (`_atomic_write`) and compare-and-swap on a SHA-256 revision
  (`save` `:375`, `save_definition`, `delete_*`); stale writers get
  `RevisionConflict` ("changed in another browser").
- **Browser layer:** `worlds/app/persistence.js`.
  - `loadState()` runs first (IndexedDB, sharded `worldInstance:<id>`,
    legacy `worldInstances` fallback); reconciliation only *then* merges
    the bridge catalog into the in-memory state and re-saves if changed
    (`reconcileLivingWorldBridge`, `:279-419`). On bridge failure the app
    deliberately continues on the browser cache (toast in `app.js:1662`).
  - Writes go IndexedDB first (`persistWorldStateSnapshot`, `:550-585`),
    then mirror only the active/requested timelines to the bridge
    (`writeLivingWorldFile`, `:215-255`); non-required mirror failures are
    logged/toasted, not fatal. The disk mirror is never read at startup
    except through the catalog reconciliation.
  - Each browser profile keeps a private `worldBridgeLedger`
    (definitions/timelines: revision + SHA-256 fingerprint) and
    `worldBridgePendingDeletes` / `worldBridgeConflicts` in IndexedDB.
    Divergence is detected by comparing local fingerprints against the
    ledger; a divergent local copy is preserved as a "(local conflict
    copy)" world or in `worldBridgeConflicts`, never overwritten silently.
  - `migrateMissingLivingWorldFiles()` (`:257-277`) backfills timelines
    that exist only in IndexedDB (gated on `/living-worlds/list`).
- **Sync triggers:** startup, window `focus`, every 30 s
  (`app.js:1707-1708`). No push subscription; a second browser sees a
  change only on its next trigger, and a change made while its bridge
  call fails stays local until then.
- **Why Firefox/Chrome differ today:** with the catalog 404, reconciliation
  aborts before any merge; both browsers keep their own IndexedDB copies
  and their own ledgers. The `.liv_world` files on disk are only written
  on successful saves and are not consulted at load. The divergence is a
  symptom of the stale bridge, not evidence that the storage layer itself
  is browser-specific.
- **Repository separation:** `main`/`test` are file inventories on one
  shared working tree (`app/`), published only via the external
  `sync-branches.py`. The bridge and storage code live on `main`; Phase
  3.1 tests live on `test`. The shared-tree workflow does not by itself
  cause divergence, but it makes it easy to run a bridge from a checkout
  whose `worlds/` inventory differs from the one the browser profile was
  last reconciled against. Current checkout state: branch `main`,
  10 modified tracked files (none of them `horde_mcp_bridge.py` before
  this audit), `sync-branches.py status` reported both branches 0 ahead /
  0 behind with unassigned new files (pre-existing, untouched).

### Why the tests did not catch this

- `worlds/tests/phase31_bridge_reconcile.test.js` implements an in-memory
  fake bridge that *defines* a `catalog` route (lines 17-20) — it tests
  the frontend merge logic against an idealised server, never the real
  Python handler.
- `worlds/tests/phase31_bridge_storage_test.py` instantiates
  `LivingWorldStore` directly on a temp dir and calls `store.catalog()`
  (line 17) — it tests the store class, not HTTP routing or
  `STATIC_FILES`.
- No test asserts that every `<script src>` in `index.html` is served by
  the bridge. The audit's static check (192 local script tags) is the
  missing gate; `git log -S "npc-health" -- horde_mcp_bridge.py` is empty,
  i.e. the registration was never added when the modules were wired into
  `index.html` (catalog route itself arrived in `3a872f9`).

## 5. Fix applied (simple, proven)

`horde_mcp_bridge.py` `STATIC_FILES`: added the four missing entries
(`worlds/npc-needs.js`, `npc-health.js`, `npc-personality.js`,
`npc-needs-environment.js`) next to `worlds/npc-goal-actions.js`.
Verified: `python -m py_compile horde_mcp_bridge.py` passes; the static
scan now shows no `worlds/*` gaps (remaining entries resolve through
`STATIC_FILES.update` single-quoted block or `STATIC_MEDIA_ROOTS`).
**Uncommitted** (`main`); the live bridge still returns 400/404 until it
is restarted — the build hash changed again, so the next launcher run
will detect the mismatch and replace the stale process via `/shutdown`
(`horde_mcp_bridge.py:5538`) instead of reusing it.

No other source was changed. In particular the catalog route, revision
logic, and reconciliation code were **not** modified.

## 6. Required operator action (not performed by this audit)

1. Close/quit the current bridge window and start Horde Studio again via
   `Start Horde Studio.bat` from `N:\Horde Studio\app` (the canonical
   checkout). Do not start it from `backups/`, `hordestudio-*`, or
   `integration-temp/` copies.
2. Verify: `GET /health` build becomes `7B94A8A5B8CB` (or whatever hash
   the then-current file has); `GET /living-worlds/catalog` returns 200;
   the four `worlds/npc-*.js` URLs return 200 `text/javascript`.
3. Open the app at exactly one origin (`http://127.0.0.1:43127` as the
   launcher prints) in both browsers, wait for one focus/30 s refresh,
   and confirm identical world lists. Expect possible "(local conflict
   copy)" worlds if the two profiles genuinely diverged while the bridge
   was down — that is the designed recovery path, not data loss.

## 7. Residual risks / handover to Codex

- **No live HTTP test** covers bridge routing or `STATIC_FILES` coverage.
  Add a `test`-branch gate that starts the bridge (or imports the handler
  table) and asserts: (a) every local `<script src>` in `index.html`
  returns 200; (b) `/living-worlds/catalog` returns 200 with the
  `worlds`/`timelines`/`deletedTimelines` shape. Do not run this against
  the user's live port.
- **Stale-process detection is opt-in**: `main()` only replaces a stale
  bridge when a launcher re-runs. Consider documenting (or surfacing in
  the UI) the `/health` build check, since `BRIDGE_BUILD` changes with
  every bridge edit and a long-lived process silently keeps old routes.
- **No active-world sync on push**: a second browser can be up to one
  focus/30 s poll behind. Acceptable for local use; do not promise
  real-time sync.
- **Two launcher chains were present**; confirm only one bridge instance
  is expected to survive (the other parent/shim should exit with its
  child). Investigate only if a second listener appears.
- Nothing in this audit authorises deleting `.liv_world` files,
  tombstones, or IndexedDB data. Conflict copies are recoverable
  material, not garbage.
