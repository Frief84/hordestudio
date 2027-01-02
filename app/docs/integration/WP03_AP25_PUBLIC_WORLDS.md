# AP25 — Bellwether, Vaelora, Policy Panic (public worlds)

Date: 2027-01-01. Branch: `integration/upstream-20.0.2-wp03`, app version `18.3.6`.
No commits, pushes, merges, version change, portable ZIP, database migration,
Phase 3.5, or paid API calls. `scratch/database-audit/` untouched.

## Format preserved

The standalone `.horde_world` files (plain JSON, `_format: horde-world`,
`_version: 2`) and the separate `worlds/bundled/manifest.json`
(`starter`/`included`) are unchanged in structure. No upstream JS factory
was copied into `worlds/bundled/`, `scratch/wp03_build_public_worlds.js`
was not re-run (it regenerates four archives wholesale), and
`worlds/living_world_storage.py` (`.liv_world` handling) was not touched.
Loader non-overwrite behaviour is preserved: starters seed only missing
ids, included worlds install once per `bundledId`; therefore existing
installs keep their seeded copies and the new content reaches fresh
installs. `policy-panic-v4` was deliberately not bumped — re-offering to
existing installs would need a separate migration decision.

## Changes (`scratch/wp03_ap25_patch.js`, idempotent)

- **Bellwether**: added the two upstream water places verbatim
  (`bw_pool_lanes`, `bw_lake_shallows`: `mapWater`, `mapGlyph: swimmer`,
  `explicitAccessOnly`, return swim exits), `mapTerrain` on `bw_pool` /
  `bw_lakepark`, the four `mode: swim` exits, and `actionRules.water`
  mirroring the active Heron Lake flags. Swim travel uses the single
  existing movement path (`movePlayerAlongWorldPath` → `swimTransfer`
  wet state, `worlds/app/travel.js:922`); NPC exertion goes through
  Needs as in AP22. The 56 local residence additions and the six local
  residence exit lists are untouched.
- **Policy Panic**: appended the seven upstream `bp_*` entities verbatim
  (interactables with closed↔open transitions, items with container/anchor
  relations), added `goalActionSteps`/`goalCompletion` only for
  `npc_gloria`, `npc_mara`, `npc_wade` (local NPC prose/goals preserved),
  and added upstream `perception`, `perceptionRules` and
  `actionRules: {unified, minutes: 1}` (consumed by `worlds/perception.js`
  and `worlds/npc-goal-actions.js` / `linked-world-actions.js`).
- **Vaelora**: no change. Local content is the richer/authoritative one
  (same 30 places / 16 entities; only the local Alder→Thorn King's Ruins
  exit and intentional start/speech differences remain).

## Verification

| Check | Result |
| --- | --- |
| `node scratch/wp03_ap25_patch.js` (twice) | PASS, idempotent; Bellwether 301 places, Policy Panic 15 entities |
| `node scratch/wp03_public_worlds_test.js` | PASS 8/8 archives |
| `node scratch/wp03_compare_existing_worlds.js` | Bellwether `onlyUpstream []`; Policy Panic 15/15 entities, 23/23 places, remaining diffs only local exits/speechStyle/prose; Vaelora unchanged shape |
| `node --test worlds/tests/{transport,swimming,encounters,room-plan}.test.js` | PASS 11/11 |
| `node scratch/world_swimming_audit.js`, `node scratch/world_transport_audit.js` | PASS |
| `node scratch/wp03_world_loader_browser_audit.js` (fresh profile) | PASS — all 8 archives load; user edit and deleted included world survive reload |

Known limitation: vehicle-cabin boarding/disembarking and the encounters /
room-plan UIs still have no production caller (AP22 residuals, documented
in `WP03_AP23_TINYBRAIN3.md` §5). Bellwether water does not depend on the
vehicle cabin; Policy Panic content depends only on the wired
linked-action/goal-step paths. Ren publication rights remain unverified
(local use only, as before).
