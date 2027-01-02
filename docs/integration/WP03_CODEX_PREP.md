# WP03 Codex preparation (AP08)

Prep only — no architecture introduced. Sources: `UPSTREAM_20_0_2_WP01_WP02.md`
§10.2 matrix, §10.8–10.9, §10.16, §10.21. Owners per `docs/development/MODULE_MAP.md`.

## 1. Living Worlds (Scene Controls, Action Binding, multi-step, perception/beliefs, Player View)
- Local: `worlds/app/turn/controller.js` (single validation/effect/commit), `worlds/player-view.js` (read-only cast/exit projection, integrated), `worlds/npc-beliefs.js` (projection from observations, integrated), `worlds/perception.js`, `worlds/app/session-state.js`.
- Upstream: Scene Controls / action binder depend on transport, swimming, encounters and missing turn ports (§10.21).
- Conflict: competing binding/narration paths; views must stay read-only.
- Missing: Scene Controls binding to the one commit path; narration context from Player View.
- Order: bind Scene Controls → one action pipeline → multi-step actions. Tests: resolve-first, atomic persistence, receipt/rollback, player-knowledge provenance (existing browser audits).

## 2. NPC Social/RPG
- Local owner: `advanceNpcGoals` + activity register (`worlds/app/npc-simulation.js`, `worlds/npc-goal-actions.js`, `npc-needs/health/personality.js`, `world-time.js`).
- Upstream: `npc-social.js`/`rpg-simulation.js` separate `lastSocialMinute` tick + resident-minute path inside `runLivingWorldTick` (§10.16).
- Conflict: double minute consumption / bypassing activity register.
- Missing: adapter feeding social motives/proposals into the single goal/activity lifecycle.
- Order: adapter first; no competing tick. Tests: no duplicate minute, goal priority, 1/7/30-day survival.

## 3. Transport / swimming / maps
- Local owner: `worlds/app/travel.js` (authored exits), World Editor maps, Needs/Health/Activity.
- Upstream: `swimming.js` separate `swimState.energy` + `swimPlan`; transport routes, room plans, live maps, encounters.
- Conflict: separate stamina register and leisure planner bypassing activity owner.
- Missing: ability/exhaustion contract on local Needs/Health/Activity; map as projection only.
- Order: travel/activity contract → swimming rework → maps/encounters. Tests: routes/fares, swimming health, map reachability. Bellwether water routes (§10.24) activate only after this.

## 4. TinyBrain 3
- Local: `infrastructure/labs/`, World turn pipeline.
- Upstream: CPU worker, INT8 model, intent modes.
- Facts (§10.21): model hash/license/CPU verified; German commands classify `none` → regular pipeline fallback mandatory; not installed/enabled.
- Missing: Labs registration, worker binding, grounding/transaction tests.
- Order: disabled-by-default Labs entry → binding → German abstention tests. Tests: hash/license, German intents, CPU/RAM/VRAM, fallback.

## 5. Virtual Humans 2
- Local owners: `virtual_humans/backend/vh2_*.py` (transactional SQLite), `virtual_humans/frontend/` photo/call services, `horde_mcp_bridge.py` ElevenLabs route.
- Integrated: photo-intent grammar + separate budgets (§10.18), prompt reference precedence (§10.13), fake ElevenLabs provider (AP06).
- Open: prompt fusion completion, call/dialogue state, life context/calendar, photo transaction gates, full call-voice browser gate.
- Order: finish prompt fusion → call/life gates → ElevenLabs browser gate. Tests: BUGFIX-001/002, budgets, call IDs, Scribe, mic cleanup. No second image pipeline; preserve SAVEPOINT/commit semantics.

## General rules for Codex
No upstream file overwrites, no new state stores, no parallel systems, version stays 18.3.6, no Phase 3.5, no paid API calls. Policy Panic new objects (§10.24) activate only after the §1 action/effect pipeline.
