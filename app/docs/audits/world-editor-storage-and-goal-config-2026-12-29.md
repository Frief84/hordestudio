# World Editor storage and NPC goal configuration — audit for Codex

Date: 2026-12-29. Scope: `N:\Horde Studio\app` only. No production code was
changed for this audit; this file is the only new artifact. Line numbers are
working-copy line numbers.

## Status caveat — read first

The working tree is dirty. The goal-selection findings below describe the
**uncommitted working copy**, not the last commit. `git status --short`
reported these relevant files as modified: `worlds/npc-goal-actions.js`
(894 insertions / 73 deletions vs HEAD), `worlds/app/editor/entities-ui.js`,
`worlds/app/editor/definition.js`, `worlds/app/npc-simulation.js`,
`worlds/app/society.js`, `horde_mcp_bridge.py`. Unmodified (committed):
`app.js`, `worlds/app/persistence.js`, `infrastructure/persistence/state.js`,
`living_world_storage.py`.

One consequence matters: in the working copy, `selectNpcGoal` includes
`shortTermGoals`/`longTermGoals` unconditionally
(`worlds/npc-goal-actions.js:464-477`). In HEAD they were gated on
`personalityActive`. `git diff` confirms this change is uncommitted. Do not
cite the older `worlds/PHASE_4_1_BASELINE.md` statement that long-term goals
only apply when Personality is eligible — it describes HEAD, not the working
copy.

## Verification actually run

- `node --test worlds/tests/npc-goal-hierarchy.test.js worlds/tests/npc-personality.test.js worlds/tests/world_validator.test.js` — **36 pass, 0 fail**.
- `node worlds/tests/phase3-lifecycle.test.js` — **PASS**.
- `node --check` on `worlds/app/editor/entities-ui.js`,
  `worlds/npc-goal-actions.js`, `worlds/app/persistence.js` — OK.
- `python -m py_compile living_world_storage.py horde_mcp_bridge.py` — OK.
- Browser/Playwright goal tests
  (`npc-goal-provider-browser.test.js`, `npc-goal-multiround-provider-browser.test.js`,
  `npc-goal-fulltick-performance-browser.test.js`) were **not** executed in
  this audit; their existence is reported, not their current pass state.

---

# A. Storage — why Firefox and Chrome can show different Living Worlds

## Short answer

Divergence is expected by design, not a sync bug. The browser's IndexedDB is
the **only authoritative, read-at-startup store**. The `.liv_world` files on
disk are a **write-only mirror**: they are written after IndexedDB commits,
but `loadState` never reads them back. Firefox and Chrome each have a
separate IndexedDB profile, so each browser seeds, edits and plays its own
copy of the world library. The shared disk files do not heal the difference.

## A.1 Actual storage locations

### World definitions (authored)

| Where | Key / path | Notes |
|---|---|---|
| IndexedDB `HordeStudioDB` v2, single object store `state` | key `worlds` (array) | `app.js:4-10` (`DB_NAME`, `DB_VERSION = 2`, `STORE_NAME = 'state'`), written via `HordeDB.setMultiple` (`app.js:286+`), loaded in `loadState` (`infrastructure/persistence/state.js:388`). |
| Same IndexedDB | key `worldMediaAssets` (map worldId → assets) | Media is split out of the `worlds` record by `worldPersistenceManifest` (`worlds/app/persistence.js:35-41`, sets `mediaAssets: []`), written only when `worldMediaDirty`. Re-attached on load (`state.js:392-397`). |
| Disk mirror (write-only) | `app/worlds/<sha256(worldId + NUL + timelineId)>.liv_world` + `app/worlds/media/{images,audio,other}/<sha256>.bin` | `horde_mcp_bridge.py:68` (`LIVING_WORLD_STORE = LivingWorldStore(APP_DIR / "worlds")`), filename in `living_world_storage.py:48-50`. Written by `writeLivingWorldFile` (`worlds/app/persistence.js:100-132`) after IndexedDB commits. Never read at startup. |

### Imported worlds

Imports land in the same IndexedDB `worlds` record after validation
(`validateWorldData`, `worlds/app/editor/definition.js:492`), but the file
mirror behaviour differs by import kind:

- `.liv_world.zip` / `.horde_world` via `import-preview`:
  `importLivingWorldState` (`worlds/app/editor/controller.js:1165-1212`)
  saves to IndexedDB, then calls `writeLivingWorldFile(..., { required: true })`
  and rolls the in-memory import back if either fails.
- `.horde_campaign` JSON/ZIP: `saveState()`, then `writeLivingWorldFile` for
  every timeline (`controller.js:1317-1327`).
- Plain `.horde_world` / `.json` definition import (`controller.js:1340-1376`):
  **`saveState()` only — no `.liv_world` file is written.** The mirror appears
  only on a later editor save or timeline save.

Import identity: campaign imports always get a fresh
`world_<timestamp>` id (`controller.js:1313`); definition imports keep the
original id only when it reconnects orphaned runtime state (`:1352-1353`),
otherwise a fresh `world_<timestamp>`.

### Play state and timelines

| Where | Key / path | Notes |
|---|---|---|
| IndexedDB `state` | `worldInstanceIndex` + `worldInstance:<worldId>` shards | Shards are gzip-compressed JSON (`gzip-json-v1`, `worlds/app/persistence.js:4-33`, `app.js:291-301`). Legacy fallback: single `worldInstances` map (`persistence.js:210-218, 234-254`). |
| IndexedDB `state` | `worldSnapshotBackup:*`, `worldRecoverySnapshots`, `activeWorldId` | Recovery snapshots keep the last 30 manifests (`persistence.js:183-187`). |
| Disk mirror | one `<sha256>.liv_world` **per timeline** (world + timeline object, media extracted to content-addressed files) | `living_world_storage.py:221-234`. `livingWorldFileWorld` (`persistence.js:79-98`) strips locations/entities whose `sessionOrigin` belongs to a different timeline. |

Commit order is deliberate: `persistPreparedWorldTurn`
(`persistence.js:322-352`) commits through `workingState.commit` into
IndexedDB first, then mirrors the file (non-required). `persistWorldStateSnapshot`
(`persistence.js:285-320`) writes IndexedDB, then mirrors only the active /
requested worlds. Editor `saveWorld` (`controller.js:806-836`) does
`saveState()` → `verifyWorldPersisted` (read-back comparison,
`persistence.js:43-51`) → mirror **all** timelines of the world (failure is
reported but does not undo the IndexedDB save).

### Bundled / shipped worlds

- `STARTER_WORLDS` = Thronefall/Vaelora, Bellwether 2005, Aldenmere
  (`app.js:1232-1236`, factories in `worlds/bundled/vaelora.js`,
  `worlds/bundled/bellwether-2005.js`, `worlds/bundled/aldenmere.js`;
  loaded by `index.html:5538-5540`).
- Showcase world Policy Panic: `globalThis.HORDE_INCLUDED_WORLDS` from
  `policy-panic-world.js` (`index.html:5478`).
- The JS files themselves are identical for every browser. The **installed
  copies** are cloned into IndexedDB on first seed (`state.js:466-484` for
  starters, `:500-568` for included worlds) and then upgraded/backfilled
  additively (`:577-646`, `:649+`). Receipts `globalSettings.seededWorldIds`
  and `globalSettings.includedWorldReceipts` prevent re-seeding after a
  deliberate deletion — and also prevent a deleted starter from coming back.
  So two browsers legitimately hold differently edited copies.
- `world-packs/*.json` is **not** a Living World store: it serves VH2 region
  packs via `/vh2/world-packs` (`horde_mcp_bridge.py:4806`,
  `virtual_humans/frontend/vh-workspace.js:1552-1556`).

### IndexedDB vs LocalStorage vs SessionStorage

| Store | World-related content | Authority |
|---|---|---|
| IndexedDB `HordeStudioDB` v2, store `state` | Everything world-shaped: `worlds`, `worldInstance*`, `worldMediaAssets`, `worldRecoverySnapshots`, `activeWorldId`, plus chat/characters/settings/keys. `HordeDB` also stores `stateRevision` and `databaseIdentity` and conflicts on cross-tab revision mismatch (`app.js:47-162`). | **Authoritative.** |
| LocalStorage | Only: `horde_settings_mirror_v1` (credential-free settings recovery mirror, `state.js:793-820`), `horde_world_debug_enabled_v1` + `horde_world_debug_npc_*` + per-world/timeline debug records (`worlds/app/defaults.js:62`, `worlds/app/director-ui.js:681,749,1049-1063`), legacy `horde_characters` / `horde_chats` / `horde_global_settings` / `horde_api_key` which are migrated into IndexedDB and deleted (`state.js:242-301`). | Recovery/debug only. **No world definitions or timelines.** |
| SessionStorage | API keys `horde_*_api_key` (tab-scoped; persisted to IndexedDB only with `rememberApiKey`, `state.js:686-696`), multiplayer session keys. | Tab-scoped. **No world data.** |

### Bridge-based file storage

Routes (`horde_mcp_bridge.py`): `GET /living-worlds/list|load|export`
(`:4678-4691`), `POST /living-worlds/save|import-preview|delete`
(`:4929-4951`). All require `kokoro_local_allowed()` — loopback client and
`Origin` host equal to `Host` (`:4440-4444`), so a static `index.html` opened
without the bridge cannot write files. `livingWorldFileServiceAvailable()`
(`worlds/app/persistence.js:53-65`) probes `/living-worlds/list` and caches a
negative answer for 5 seconds. Store root is `APP_DIR / "worlds"`.

## A.2 Why Firefox and Chrome diverge — concrete causes

1. **Origin + profile isolation.** IndexedDB/LocalStorage/SessionStorage are
   scoped to (scheme, host, port) and browser profile. The launcher opens
   `http://127.0.0.1:43127/` (`horde_mcp_bridge.py:5525, 5549-5551`), but
   `localhost:43127` is a *different origin* — and the bridge comment at
   `:5507-5510` explicitly documents that a moving port looked exactly like
   "every World had reset". Firefox and Chrome never share IndexedDB.
2. **Files are write-only.** `loadState` reads IndexedDB only; the only
   file→browser path is the manual "Load .liv_world file…" prompt
   (`controller.js:1239-1253`) or an explicit file import. Startup
   `migrateMissingLivingWorldFiles` (`app.js:1693`, `persistence.js:134-154`)
   copies IndexedDB → files **only for missing files**, and aborts entirely if
   any existing file is damaged. It never imports or reconciles files.
3. **First-run seeding differs.** A fresh profile gets starter worlds cloned
   from the bundled JS; an existing profile gets additive backfills that fill
   only *missing* fields (e.g. starter `goalSteps`/`goalPool` grafted only
   where the stored entity has none, `state.js:588-645`). Edits in one browser
   never propagate to the other.
4. **File mirror can be stale or absent.** `writeLivingWorldFile` failures
   are non-fatal outside import/`saveActiveLivingWorldFile` (`persistence.js:118-131`),
   definition-only imports write no file, and `persistWorldStateSnapshot`
   mirrors only active/requested worlds. A newer IndexedDB in one browser
   plus an older `.liv_world` is a normal state, not corruption.
5. **Quota / eviction is browser-specific.** `navigator.storage.persist()`
   is requested once and its result ignored (`app.js:1653-1654`); there is no
   persistence-status UI or fallback. Quota failures surface as toasts
   (`persistence.js:312-314`) and the v1→v2 shard migration can defer to the
   legacy `worldInstances` format (`persistence.js:256-283`).
6. **No conflict UI between the two stores.** `docs/LIVING_WORLD_FILE_FORMAT.md:41`
   states the file store does not reconcile with a browser copy; loading a
   file on id/name collision imports an independent copy via `confirm()`
   (`controller.js:1181-1186`). A user sees "different worlds" with no
   indication which copy is newer.

## A.3 Findings / gaps (storage)

- **F-A1 — No startup reconciliation.** Files written by Chrome are invisible
  to a fresh Firefox profile except through manual load/import. This is the
  main answer to the user's question; it should be documented in user-facing
  text, not "fixed" by auto-importing (that would risk overwriting local edits).
- **F-A2 — `deleteWorld` silently leaves files when the bridge is down.**
  `controller.js:866-876` only deletes `.liv_world` files if
  `livingWorldFileServiceAvailable()` is true; otherwise the files remain
  with no warning, while IndexedDB deletion succeeds.
- **F-A3 — `LivingWorldStore.export()` omits `allow_nan=False`.**
  `living_world_storage.py:292` vs `save()` at `:223` which sets it. Exported
  ZIPs can contain non-strict JSON (`NaN`/`Infinity`).
- **F-A4 — `load()` validates twice.** `_read()` calls `_hydrate_document`
  and discards the result (`living_world_storage.py:252`), then `load()`
  hydrates again (`:255-258`). Hydration is pure, so nothing is
  double-applied — this corrects the PROJECT_MAP §8.2.11 wording — but the
  first pass is wasted work and a maintenance trap.
- **F-A5 — `list()` is O(n) full parse.** It globs and JSON-parses every
  `*.liv_world` on each call (`living_world_storage.py:260-276`), used by the
  availability probe, startup migration and import conflict check.
- **F-A6 — No media garbage collection.** Deleting a timeline removes only
  its `.liv_world` file; shared media is intentionally retained
  (`living_world_storage.py:278-286`, `docs/LIVING_WORLD_FILE_FORMAT.md:9`).
  Orphaned media accumulates without bound.
- **F-A7 — No browser/profile indicator.** Nothing in the UI shows which
  origin/profile holds the authoritative copy or whether the file mirror is
  newer or older than IndexedDB. A read-only "storage status" panel would
  close the diagnostic gap without touching the two-store design.

---

# B. NPC goal configuration

## B.0 Consumers at a glance

- **Only selector/executor:** `worlds/npc-goal-actions.js` —
  `selectNpcGoal` (`:454-763`), `goalDefinition` (`:213-249`),
  `syncNpcActivities` (`:263-340`), `materializeAuthoredSubgoals`
  (`:417-453`), `goalCompletionProof` (`:1418-1498`).
- **Timeline seeding/normalization:** `normalizeLivingWorldState`
  (`worlds/app/society.js:786-849`) — copies authored values into
  `session.entityStates[npc.id]` **once**; later edits mostly do not propagate.
- **Tick driver:** `worlds/app/npc-simulation.js:392-394` (select + sync
  activities), deadline fail at `:477-490`, dependency block at `:448-452`.
- **Prompt-only consumer:** `worlds/app/world-agent.js:99-104` sends
  `npc.goal` + `longTermGoals` + `shortTermGoals` as `personal_goals` and
  `goalPool` + runtime pool as `goal_pool` to the model. It uses goal *text*
  only; metadata (priority, significance, …) is not sent.
- **Personality:** `worlds/npc-personality.js:320-329` scores authored goals
  by *text overlap* with profile categories/observations/news. It never reads
  `priority`, `significance`, `difficulty`, `deadlineTurn` or `urgency`.
  Its `score * 0.5` becomes `motivationBoost` in the selector (`:621-622`).
- **Scoring formula** (`npc-goal-actions.js:659-663`):
  `score = priority + urgency*0.6 + deadlineBoost + priorityRules.score
  + motivationBoost + significance*0.3 + progress*0.04 + (current ? 8 : 0)
  + planContinuationBoost(25) − riskPenalty − missingSkills*100 − blocked*120
  − dependencyBlocked*200 − nonExecutable*12`.
  Only the first 20 candidate definitions are ranked (`:548`).
  Switching needs `winner.score ≥ current.score + switchMargin` (default 4,
  Personality setting) and respects `goalCommitmentUntil` (`:716-727`).

## B.1 Field-by-field

### Primary goals — `entity.goal` (legacy `entity.agenda`)

- **Editor:** `worlds/app/editor/entities-ui.js:703-704` — one textarea
  "Primary goals, one per line". Handler `:1260-1272`: **first line →
  `ent.goal`**, remaining lines → `ent.longTermGoals` (preserving existing
  object definitions keyed by exact goal text). The JSON textarea is rewritten
  from the same data.
- **Stored:** `npc.goal` string (plus stale `npc.agenda` if it existed —
  the handler writes only `goal`; `goal || agenda` precedence in consumers).
- **Consumers:** `goalDefinition` primary branch (`:235-238`) returns
  `{priority: npc.goalPriority ?? 50, urgency: npc.goalUrgency,
  motivation: npc.goalMotivation, priorityRules: npc.goalPriorityRules,
  actionSteps: npc.goalActionSteps, completion: npc.goalCompletion}`;
  `selectNpcGoal` adds a primary candidate unless a `longTermGoals` entry has
  identical text (`authoredPrimary`, `:488-491`); `society.js:787-798`
  seeds `entityStates.goal` from it on first initialization only.
- **Decision effect:** real. Priority default 50 (vs 45 long-term, 40 pool,
  55 short-term), and its `actionSteps`/`completion` drive execution.
  `npc.goalPriority`, `npc.goalUrgency`, `npc.goalMotivation`,
  `npc.goalPriorityRules`, `npc.goalActionSteps`, `npc.goalCompletion` are
  validated (`definition.js:691-696`) and consumed, but **have no editor UI**
  — reachable only via import or direct data editing.
- **Activity lifecycle:** seeds the initial `goalStatus: 'active'` activity.
- **Empty/missing:** no primary candidate; long-term/short-term/pool still
  compete. `society.js` sets no initial `entityStates.goal`.
- **Tests:** `npc-goal-hierarchy.test.js` fixture uses `goal` + one
  `longTermGoals` string; no editor-handler test.

### Long-term goal definitions (JSON) — `entity.longTermGoals[]` (string | object)

- **Editor:** `entities-ui.js:717-720` — raw JSON textarea, `onchange`
  handler `:1273-1288`. Its own validation is only: array ≤ 19, objects,
  non-empty string `goal`, optional string `id`. It does **not** enforce the
  `definition.js` ranges (priority/significance 0–100) or subgoal rules.
  The `saveWorld` path (`controller.js:781-815`) calls
  `normalizeAuthoredWorld` + `verifyWorldPersisted`, not `validateWorldData`
  — so the JSON handler is effectively the editor gate.
- **Stored:** strings or objects with `id`, `goal`, `priority`,
  `significance`, `urgency`, `difficulty`, `deadlineTurn`, `completion`,
  `requiredSkills`, `targetId`, `steps`, `actionSteps`, `priorityRules`,
  `subgoals`, `recurring`/`recurrenceAfterTurns`, `autonomy`, … (all pass
  through spread in `selectNpcGoal:467-473`).
- **Decision effect:** real for `priority` (default 45), `urgency`,
  `deadlineTurn`, `significance` (+0.3 each), `difficulty` (risk penalty
  only), `requiredSkills` (−100 per missing skill), `priorityRules`,
  `completion`, `actionSteps`. **Dead or near-dead:** per-definition
  `autonomy` (`:754` `state.goalAutonomy ||=` — `state.goalAutonomy` is
  always set by `normalizeLivingWorldState`, so this never fires);
  `targetId` (validated at `definition.js:625-626`, **no consumer found** in
  `npc-goal-actions.js`); per-definition `steps`
  (`:756` `state.goalSteps ||=` — `goalSteps` is always an array after
  normalization, `society.js:821`, so this never fires either).
- **Activity lifecycle:** `deadlineTurn` → `failed` in ranking (`:590-599`);
  `completion` → `completed` only via confirmed linked effect
  (`goalCompletionProof:1418-1465`); `subgoals` → children in runtime pool
  (see below).
- **Empty/missing:** no long-term candidates. JSON `[]` leaves `ent.goal`
  untouched (handler sets `ent.longTermGoals = []` and rewrites the primary
  textarea from `ent.goal`).
- **Tests:** `npc-goal-hierarchy.test.js:26` (long-term survives selection
  without Personality), `:33` (skills), `:84` (subgoals), `phase3-lifecycle.test.js:50-56`
  (per-definition `deadlineTurn`). No test for editor JSON validation,
  `significance`, `urgency`, `priorityRules`, `autonomy`, `targetId`,
  `steps`.

### Short-term goals — `entity.shortTermGoals[]` (strings only)

- **Editor:** Personality section, `entities-ui.js:182`, written as newline
  strings via the personality-list handler (`:214-215`, max 20).
- **Stored:** strings. `definition.js:608-609` rejects object entries
  (calls `requireString` for `shortTermGoals`).
- **Decision effect:** candidates with **fixed priority 55**, id generated by
  `goalSlotId(npc.id, 'short_term', index)` (`:465-466`). No priority,
  deadline, significance or completion can be expressed.
- **Activity lifecycle:** same generic status mirror; no special handling.
- **Empty/missing:** no short-term candidates; no other effect.
- **Tests:** none specifically for short-term selection/priority. (Personality
  tests exercise short-term only as text for motivation matching.)

### Goal Pool — `entity.goalPool[]` (string | object)

- **Editor:** `entities-ui.js:733-735` — newline textarea rendering only
  `goal` + `| every N turns` recurrence. Handler `:1298-1313` preserves
  existing object fields via a Map keyed by **exact goal text**, resets
  `recurring` when the suffix is removed, and converts a renamed goal into a
  plain string (or a bare `{goal, recurring, recurrenceAfterTurns}` object) —
  **all other metadata (id, priority, difficulty, significance, subgoals,
  completion, actionSteps, priorityRules) is silently dropped on rename.**
- **Stored:** strings or objects. Validation `definition.js:697-734` checks
  id uniqueness, `recurring`, `recurrenceAfterTurns`, `priority`/`urgency`/
  `difficulty` 0–100, `actionSteps`, `completion`, `priorityRules` —
  **not** `significance`, `subgoals`, `deadlineTurn`, `targetId`.
- **Decision effect:** real for `priority` (ranking default **40**),
  `urgency`, `difficulty`, `recurrenceAfterTurns` (+ `recurring`: completed
  goals reopen after the interval, `:571-587`), `completion`, `actionSteps`,
  `priorityRules`, `requiredSkills`. Subgoals on pool entries are
  **never materialized** — `materializeAuthoredSubgoals` is called with
  `personalGoals` only (`:478`), i.e. short-term + long-term + developed.
- **Activity lifecycle:** runtime pool is the same pool that receives
  subgoals, situational and reaction goals (`:184-206, 407-414`), capped at
  20 entries.
- **Empty/missing:** no authored-pool candidates; runtime pool unaffected.
- **Tests:** `npc-goal-hierarchy.test.js:60` (pool difficulty/risk),
  `:158` (duplicate texts keep distinct generated ids), `:377` (recurrence),
  `npc-personality.test.js:223-251` (pool priority vs primary). The only
  editor touch is a locator fill in `npc-goal-multiround-provider-browser.test.js:60`;
  metadata preservation on rename is **untested**.

### Difficulty (0–100) — `entity.goalDifficulty` + per-definition `difficulty`

- **Editor:** `entities-ui.js:739-742, 1314-1318` — number input, display
  default 50, clamped 0–100 on change, non-numeric → 50.
- **Stored:** entity-level for the primary goal; per-goal inside
  long-term/pool objects.
- **Decision effect:** **risk penalty only**:
  `max(fear, injury, knownRisk) * difficulty / 100 * riskWeight * riskDisposition`
  (`:650-651`). `riskWeight` is `personality.config(...).weights.risk` when
  Personality is eligible, **0 otherwise** (`:624`) — with Personality off,
  difficulty has *no* ranking effect at all. Scoring fallback is
  `definition.difficulty ?? (primary ? npc.goalDifficulty : null) ?? 0`
  (`:627`), while the winner's stored `state.goalDifficulty` defaults to 50
  (`:753`) and `society.js` seeds 50 on first init — so for a primary goal
  without an authored difficulty, scoring uses 0 but stored state shows 50.
- **Activity lifecycle:** none directly (no progress-speed effect anywhere;
  `npc-simulation.js` has no `goalDifficulty` reference).
- **Empty/missing:** see above — scoring 0, stored 50. **Post-creation
  edits do not propagate:** `society.js:816` clamps the existing
  `entState.goalDifficulty` and never re-reads `npc.goalDifficulty`
  (only first init at `:790` does).
- **Tests:** `npc-personality.test.js:159-171, 213-222` (fear/injury risk
  penalty with Personality on). No test for Personality-off, entity-level
  edit after session creation, or per-definition vs entity precedence.

### Deadline turn — `entity.goalDeadlineTurn` + per-definition `deadlineTurn`

- **Editor:** `entities-ui.js:744-749, 1319-1323` — optional number, empty
  deletes the field. Hint says "Miss it and the agenda fails."
- **Stored:** entity-level (primary only) and per-goal inside definitions.
- **Decision effect — split verdict:**
  - *Per-definition* `deadlineTurn`: **works.** Ranking marks the goal
    `failed` when `turn > deadlineTurn` (`:590-599`), `deadlineBoost`
    rewards near deadlines (`:603-605`), winner assignment stores
    `state.goalDeadlineTurn` (`:761`).
  - *Entity-level* `entity.goalDeadlineTurn`: **dead.** `goalDefinition`'s
    primary branch omits it (`:235-238`), ranking only reads
    `definition.deadlineTurn`, and `society.js:786-849` never copies
    `npc.goalDeadlineTurn` into `entityStates`. `npc-simulation.js:478`
    checks `entState.goalDeadlineTurn`, which can only arrive via a
    per-definition winner (`:761`), a reaction rule (`:205`), or a model
    `npc_goal_updates` entry with relative `deadline_in_turns`
    (`session-state.js:1447-1449`).
- **Activity lifecycle:** expired definition → activity `failed`
  (`syncNpcActivities` mirrors `goalStatus`).
- **Empty/missing:** no expiry, no deadline boost.
- **Tests:** `phase3-lifecycle.test.js:50-56` covers the per-definition
  field only. The editor's entity-level field is **untested and, per above,
  ineffective** — this is the clearest "field exists but does nothing"
  finding in the audit.

### Priority — authored `priority` + computed `goalPriority`

- **Editor:** no structured field. Only inside the long-term JSON
  (hint at `entities-ui.js:720`) and invisibly inside pool objects.
  `npc.goalPriority` / `npc.goalUrgency` have **no editor UI at all**.
- **Stored:** per-definition `priority`/`urgency`; entity-level
  `goalPriority`/`goalUrgency` for the primary goal; timeline-computed
  `state.goalPriority` = the score (overwrites the authored meaning — see
  `director-ui.js:464-465` which displays `saved.goalPriority ?? authored?.priority`).
- **Defaults:** primary 50, long-term 45, short-term 55 (fixed), pool 40,
  materialized subgoal 60 (`:602, 470, 465, 446`).
- **Decision effect:** the base of the score formula (B.0). Urgency adds
  `* 0.6`; `priorityRules` add matched weights.
- **Activity lifecycle:** indirect only — determines which goal becomes
  `active` and when a switch is allowed.
- **Empty/missing:** source defaults above; urgency 0.
- **Tests:** covered indirectly (`npc-goal-hierarchy.test.js:33, 158`,
  `npc-personality.test.js:223-251`). No test for editor JSON priority
  range enforcement (handler does not check 0–100).

### Significance — per-definition `significance` (0–100)

- **Editor:** JSON only (`entities-ui.js:720` hint).
- **Stored:** long-term/pool objects. Validated for long-term
  (`definition.js:620-622`) but **not validated for pool entries**.
- **Decision effect:** `score += clamp(significance ?? 0) * 0.3`
  (`:658-660`), max +30. Not used by Personality scoring.
- **Activity lifecycle:** indirect only.
- **Empty/missing:** 0 (no boost). Out-of-range pool values are clamped at
  runtime, not rejected.
- **Tests:** none found for `significance`.

### Autonomy — `entity.goalAutonomy` + per-definition `autonomy`

- **Editor:** `entities-ui.js:706-713` — select `paused | low | medium |
  high` (missing renders as `medium`).
- **Stored:** entity-level; per-definition inside JSON/pool objects.
- **Decision effect:** only `paused` does anything: `selectNpcGoal` returns
  `null` (`:456`) and `npc-simulation.js:402-412` suspends the active goal.
  **No distinct behaviour was found for `low`, `medium` or `high`** in
  `npc-goal-actions.js` or `npc-simulation.js` — they are labels. Per-definition
  `autonomy` is unreachable (`:754` `||=` after normalization always set it).
  Entity-level edits after a timeline's first initialization do not
  propagate (`society.js:791-792` first-init only; `:817` preserves the
  existing state value). Model `npc_goal_updates` autonomy
  (`session-state.js:1453`) is a separate runtime path, not the editor.
- **Activity lifecycle:** `paused` → selection stops, activity `suspended`.
- **Empty/missing:** `medium`.
- **Tests:** none for low/medium/high distinction, per-definition autonomy,
  or post-creation editor edits.

### Subgoals — `subgoals[]` inside long-term definitions (nested, max depth 4, ≤ 5 per parent)

- **Editor:** JSON only. `definition.js:631-665` validates: depth < 4,
  ≤ 5 children, `dependsOn` positions must be `< childIndex`, duplicate /
  cyclic goal texts rejected, child `id`/`completion`/`requiredSkills` checked.
  (Note: the editor JSON `onchange` checks none of this.)
- **Stored:** authored under `longTermGoals` objects only (in practice;
  pool subgoals are validated nowhere and materialized nowhere).
- **Decision effect:** `materializeAuthoredSubgoals` (`:417-453`) copies
  children into the **runtime** `state.goalPool` with `parentId`,
  `dependsOn` remapped from sibling positions to child ids, priority
  default 60, `goalPlanDepth`. Unmet dependencies: −200 score and
  `blocked` / `awaiting_subgoal_dependency` in `npc-simulation.js:448-452`.
  Parent completion requires *all* children `completed` with a proof
  (`goalCompletionProof:1423-1426`, `completeParentFromConfirmedChildren:1559-1584`).
  Continuing a plan child gives +25 (`:656-657`).
- **Activity lifecycle:** children are separate activities keyed by their
  own goal id; parent activity completes only after all children complete
  with confirmed events.
- **Empty/missing:** parent completes via its own `completion` /
  `actionSteps` / beats only.
- **Tests:** `npc-goal-hierarchy.test.js:84-105, 314-352` — stable ids,
  ordered dependencies, parent completion, snapshot restore. Good coverage
  of the engine; **no editor round-trip test**.

### Supplementary fields (JSON-only, needed for §C preservation)

- **Beats** — `entity.goalSteps` (editor `entities-ui.js:727-731`, one per
  line; `society.js:795-806` seeds them for the primary goal only):
  prose milestones confirmed only by matching committed effects
  (`confirmNpcGoalBeat:1502-1533`); all confirmed + named targets covered →
  `all_confirmed_beats` completion proof (`:1466-1476`). Per-goal `steps`
  arrays are effectively dead (see Long-term section).
- **`completion`** — rule objects (`all`/`any`, `actor_location`,
  `inventory_contains`, `exit_open`, `need_at_most`, `confirmed_event`).
  If a rule exists and does not match, proof is `null` — the goal cannot
  complete by fallback (`:1464-1465`). If no rule exists, legacy fallbacks
  apply (all-confirmed-beats, final authored step, simple item/location
  name matching). Primary fallback uses `npc.goalCompletion`
  (`:1420-1421`).
- **`actionSteps`** — authored executable steps (`{label, effect, payload}`,
  types `item_transfer`, `interactable_transition`, `actor_move` or
  registry `npcAction` effects, `definition.js:676-689`). Presence makes a
  goal `executable` in scoring (`:614`) and drives `npc-simulation.js:454-508`.
- **`priorityRules`** — `{source: need|personality|relationship|obligation|
  motivation|known_news|time_window, key, weight ±50, atLeast?, fromMinute?,
  toMinute?}` scored in `priorityRuleScore:111-152`; `local_danger` is
  explicitly unsupported. Editor: JSON only.
- **`requiredSkills`** — −100 per missing skill in scoring
  (`:652, 662`), `decideNpcGoalStep` returns `null` with `missing_skills`
  (`npc-goal-hierarchy.test.js:33-57` covers this).

## B.2 Are Primary Goals and Long-term Goal Definitions merged or competing?

**Competing sources that merely look merged in the UI.**

- Storage is split: `ent.goal` (first line) vs `ent.longTermGoals`
  (remaining lines / JSON objects). The two textareas are kept in sync by
  the handlers (`entities-ui.js:1266-1268, 1283-1284`), but they write
  different fields with different semantics.
- Runtime treats them as distinct candidate sources with different
  defaults (primary 50 / `npc.goalPriority` vs long-term 45 /
  `entry.priority`), different initialisation (primary seeds
  `entityStates.goal` once; long-term goals are pure candidates), and a
  dedup rule: if a long-term entry's text equals `npc.goal`, the primary
  candidate is dropped and the long-term version wins (`:488-491`) — taking
  its priority and losing `npc.goalPriority`/`goalUrgency`/`goalCompletion`/
  `goalActionSteps`. `goalDefinition` resolves by `state.goalId` first
  (`:214-232`), then primary, then long-term — so the "same" goal text can
  resolve to different definitions depending on timeline state.
- Editing is asymmetric and lossy in one direction: editing the Primary
  textarea preserves long-term *objects* only when the goal text is
  unchanged (Map keyed by text, `:1263-1265`); renaming a line demotes the
  object to a bare string. The JSON direction preserves `ent.goal` as a
  separate field but accepts shapes `validateWorldData` would reject.
- Candidate ordering also matters: `definitions` are built
  primary → authored pool → runtime pool → personal (short/long-term) →
  derived, then truncated to 20 (`:490-494, 548`) — a large pool can crowd
  long-term goals out of ranking entirely.

No merging, deduplication beyond the single `authoredPrimary` text check,
or canonical goal identity exists. The only stable identity mechanism is
an explicit `id` on object entries; string entries get positional hash ids
(`goalSlotId`, `:42-43`) that change when the list is reordered or an
entry is inserted — orphaning their `goalStates` snapshots.

## B.3 Missing functionality (goal configuration)

1. Entity-level `goalDeadlineTurn` from the editor does nothing (see Deadline).
2. `low`/`medium`/`high` autonomy are labels; only `paused` acts. Per-definition
   `autonomy`, `targetId`, per-goal `steps` are stored but unused.
3. Editor has no UI for `goalPriority`, `goalUrgency`, `goalMotivation`,
   `goalPriorityRules`, `goalActionSteps`, `goalCompletion` (primary goal)
   or for `significance`, `urgency`, `priorityRules`, `completion`,
   `requiredSkills`, `actionSteps`, `subgoals` except via raw JSON.
4. Goal Pool textarea hides and (on rename) destroys all metadata except
   goal text and recurrence; Goal Pool subgoals are inert.
5. Post-creation editor edits to `goalDifficulty`/`goalAutonomy` do not
   propagate to existing timelines (`society.js` first-init only), while
   long-term/pool edits do (re-read every selection). This asymmetry is
   invisible in the UI.
6. Test gaps: no editor-handler tests for any goal field; no tests for
   `significance`, `urgency`, `priorityRules`, `targetId`, entity-level
   deadline/difficulty/autonomy edits, pool metadata preservation, or JSON
   range validation. Browser goal tests exist but were not run here.

---

# C. UI improvement proposal (for Codex — no engine changes)

Goal: replace the manual JSON textarea and the overlapping line-textareas
with structured editors, **without changing the data model, schema version,
or any engine behaviour**, and without migrating or deleting existing
worlds. Everything below is presentation and editing only; consumers in
§B stay untouched.

## C.1 Proposed layout (one "Goals" section per NPC)

1. **Primary goal** — one text field bound to `ent.goal`, badged as
   "starting goal (timeline begins with this)". Keep `ent.agenda` as a
   read-only legacy note if present; never write it.
2. **Long-term goals** — repeatable cards bound to `ent.longTermGoals`:
   goal text, optional `id` (shown once assigned; editing it is allowed but
   warns that timeline state is keyed by id), `priority` (0–100, placeholder
   "45"), `significance` (0–100, placeholder "—"), `difficulty` (0–100),
   `deadlineTurn` (absolute turn, empty = none), `urgency` (0–100),
   `requiredSkills` (tag input), `completion` builder (see C.2),
   `actionSteps` (see C.2), `steps` (one-per-line beats), `subgoals`
   (nested cards, see C.3). Add/remove/reorder buttons.
3. **Short-term goals** — plain list editor (strings), with a hint that
   priority is fixed at 55 and no metadata is supported by the engine.
4. **Goal Pool** — repeatable cards bound to `ent.goalPool` with the same
   fields as long-term goals, plus `recurring` toggle and
   `recurrenceAfterTurns`. **Rename must preserve all other fields** — key
   the draft by array position/id, never by goal text (fixes the current
   `entities-ui.js:1298-1313` loss).
5. **NPC-level** — keep the existing Autonomy select and Difficulty /
   Deadline inputs, but correct their hints to match reality: Difficulty
   affects risk scoring only (and only with Personality enabled);
   Autonomy `low`/`medium`/`high` currently behave identically — either
   label it "Paused is the only active setting today" or leave the select
   and add the hint. Do **not** invent new autonomy semantics in a UI task.
6. **Advanced (JSON) per goal** — a collapsible raw-JSON view of the
   *single* goal object (replaces the global JSON textarea). It preserves
   unknown keys verbatim, validates with the same rules as
   `validateWorldData` (extract/reuse the goal validation from
   `definition.js:603-734` rather than duplicating ranges), and on parse
   error keeps the previous valid object (current behaviour at
   `entities-ui.js:1273-1288`).
7. **Duplicate guard** — when a long-term goal's text equals the primary
   goal, show the current dedup rule ("the long-term definition wins;
   primary priority/completion are ignored") so the competing-source
   behaviour in §B.2 is at least visible. Do not merge the fields.

## C.2 Completion and action-step builders

- Completion: type select covering exactly the types `goalCompletionProof`
  already understands (`actor_location` → location picker by id;
  `inventory_contains` → item picker; `exit_open` → door id;
  `need_at_most` → need + optional cause + value; `confirmed_event` →
  event type + optional target; `all`/`any` → nested rule lists).
  Anything else (unknown types/keys) falls back to the per-goal raw-JSON
  view and is preserved untouched.
- Action steps: `label` text + effect-type select limited to the validated
  set (`item_transfer`, `interactable_transition`, `actor_move`, plus
  registry `npcAction` effects from `HordeEffectRegistry`) with the
  corresponding payload fields. Keep the existing `validateGoalActions`
  rules (`definition.js:676-689`).

## C.3 Subgoals

- Nested cards under a long-term goal only (pool subgoals are inert in the
  engine — either hide them or mark them "not yet honoured by the engine";
  do not silently accept them).
- `dependsOn` as checkboxes over *earlier sibling* cards (mirrors the
  `position < childIndex` validation); depth limit 3 below the parent and
  ≤ 5 children per parent, enforced inline.
- Subgoal fields: text, optional id, priority (default 60 shown as
  placeholder), completion, requiredSkills, nested subgoals.

## C.4 Preservation requirements (must hold for every control)

- Explicit `id`s are never regenerated on rename, reorder, or save. String
  entries become objects only when the user edits metadata; assign an id
  once, then keep it.
- `dependsOn` is stored as sibling *positions* in authored data; the UI
  may display ids but must write positions back.
- `completion`, `actionSteps`, `priorityRules`, `requiredSkills`, `steps`,
  `recurring`/`recurrenceAfterTurns`, `targetId`, and all unknown keys
  survive every edit and reorder.
- No schema-version bump, no format change, no migration of existing
  worlds, no deletion of fields the UI does not model.
- Inline validation uses the same limits as `validateWorldData`
  (≤ 20 long-term/short-term, ≤ 19 objects in the old JSON handler becomes
  ≤ 20 like the validator, ≤ 20 pool, ≤ 5 subgoals, depth < 4). Invalid
  input blocks save and keeps the last valid value.

## C.5 Tests Codex should add with the UI change

- Round-trip: rename/reorder a long-term and pool goal → id, priority,
  significance, completion, subgoals, dependsOn all preserved.
- Invalid JSON in Advanced view → previous object retained, error shown.
- Duplicate id rejected; subgoal dependency on a later sibling rejected.
- Duplicate primary/long-term text → dedup warning shown, storage split
  (`ent.goal` vs `ent.longTermGoals`) unchanged.
- Existing engine suites still pass unchanged:
  `node --test worlds/tests/npc-goal-hierarchy.test.js worlds/tests/npc-personality.test.js worlds/tests/world_validator.test.js`
  and `node worlds/tests/phase3-lifecycle.test.js`.

## C.6 Explicitly out of scope

New engine systems, new completion types, autonomy semantics for
`low`/`medium`/`high`, merging primary and long-term storage, wiring
`goalDeadlineTurn`/`targetId`/per-goal `steps` into the engine, schema
migrations, and any change to `goalSlotId` hashing. If the owner wants the
dead fields in §B.3 fixed, that is a separate engine task with its own
tests — the UI proposal above must not pretend they work.
