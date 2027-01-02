# Phase 4.1 development report and acceptance

## Architecture and implementation

The before-change analysis is in [PHASE_4_1_BASELINE.md](PHASE_4_1_BASELINE.md). The implementation extends the existing NPC definition, timeline `entityStates`, goal selector, World Agent proposal channel, Effect Registry, linked reducer, Director, and history snapshots. It does not add a parallel goal engine. Phase 5 has not started.

- The World Editor exposes multiple long-term goals in the existing primary-goal field, preserves structured Goal Pool metadata, and accepts `Goal | every N turns` for recurring pool entries. Validation covers both authored lists, recurrence bounds, explicit IDs, and plan limits.
- Goal snapshots in the existing `goalStates` map use instance IDs. Authored source slots, structured pool IDs, runtime reactions, generated goals, and plan children retain separate identities even when descriptions match. Legacy text-keyed snapshots migrate. Selection, proposal binding, progress, retries, Director rendering, and save/load use those IDs. A goal description is display text, not its identity.
- The existing selector ranks authored, pool, generated, need, and health goals with Personality motivation and local evidence. It prefers an actionable plan child when its parent is active and can switch to a stronger situational goal. Plan state persists through interruption.
- The World Agent sees authored and runtime goals, Personality, emotions, obligations, motivations, health, needs, memories, relationships, schedule, inventory, and known local options. It may propose a situational goal without a player command or a bounded hierarchy through `npc_goal_actions`. A proposal changes intentions only. The existing linked action path performs and confirms physical changes.
- A plan has at most five children per proposal, 20 runtime pool entries, and depth four. Dependencies point to earlier children. Revision retains completed children and their proof, abandons only the blocked unfinished suffix, and replaces that suffix. The parent completes after all required children have confirmed linked effects. Failed actions mark the child blocked and make it available for revision.
- Authored prose beats are certified only by a matching confirmed Effect Registry action and resulting world state. The proof records event ID, effect type, target, and beat on the selected goal and applicable ancestors. One pickup cannot complete a compound pickup-and-travel goal. Unmatched prose and unconfirmed model progress claims do not advance a goal; both `progress_change` and `goal_progress_change` are rejected.
- Recurring need/health motivations reopen when their motivation returns; structured pool entries reopen after their configured turn interval. Manual Dossier goal changes record `author_override`, including an explicit manual completion marker. The Director and debug stream show identity, hierarchy, dependencies, revision, proof, and override origin.
- `scratch/browser_runtime.js` uses a local Chrome installation when Playwright Chromium is unavailable on Windows.
- The general World Agent browser smoke exposed an unavailable `sessionLocations` module port in its goal-directed movement branch. That branch now reads locations from the existing session world view, and duplicated movement handling was removed.

## Verification

### Automated engine tests

The combined `npc-goal-hierarchy.test.js`, `npc-personality.test.js`, `npc-needs.test.js`, `npc-health.test.js`, and `npc-debug.test.js` suite passed **52/52** on 2026-12-23. Goal-specific cases cover identical descriptions with distinct IDs and snapshots, bounded and acyclic hierarchy, blocked-plan revision with completed-child retention, linked inventory and movement proof, compound-goal non-completion after only one effect, authored beat certification, parent completion after ordered children, timeline snapshot isolation, and recurrence. Syntax checks and `git diff --check` passed.

### Interactive gameplay with a connected provider

`npc-goal-multiround-provider-browser.test.js` passed in local Chrome with a real Ollama `qwen2.5:14b-instruct-q4_K_M` provider connection (five provider calls, no page errors). The test created its world in the World Editor and exercised the running World UI over multiple turns. The model proposed `take Copper key` and then `go to Garden`; linked `item_transfer` and `actor_move` events completed the children and certified both authored parent beats. After a confirmed danger observation, the NPC independently pursued `Take Apple`, then resumed the Garden child and completed the original parent. The model subsequently developed another situational goal through `npc_goal_updates`, and its linked action committed with an event ID. No direct player command caused these NPC goals.

In a separate timeline, the Garden route was blocked after the key child completed. The model revised the plan through Shed and then Garden. The key child and its proof were retained, the blocked unfinished child was abandoned, the two replacement children completed through linked movement events, and the parent resolved with all three child event IDs. The test also inspected the Director/debug proof, verified the recurring Goal Pool entry through the Editor and its runtime reopening, and verified a manual goal edit as `author_override`.

The same browser test reloaded a saved session and recovered the completed parent and proof. A second timeline had no copied plan or key. Message delete, message edit, and undo each restored the earlier location, inventory, and plan state. Adjacent Chrome regression fixtures `npc-personality-browser.test.js`, `npc-debug-browser.test.js`, `npc-health-browser.test.js`, and `bugfix-002-browser.test.js` also passed after the integration.

The general `npc-goal-provider-browser.test.js` smoke reran after the movement fix: three provider calls, no page exception and no World Agent runtime exception. Its first model reply had no usable JSON, illustrating the provider-output limit below; later turns continued. The focused multi-round acceptance test passed again after this fix.

### Complete simulation-tick performance

`npc-goal-fulltick-performance-browser.test.js` ran ten complete `runLivingWorldTick` calls in Chrome with 500 NPCs. Median tick time was **239.4 ms**, p95 and maximum **265.6 ms**; 1,500 goal snapshots were present and there were no page errors. This measures the local complete tick without remote model latency or disk save time. The five-child, 20-entry, and depth-four bounds have rejection tests; this larger fixture checks runtime growth and tick cost.

## Acceptance and limits

Phase 4.1 is **accepted for the tested architecture and gameplay path**. The previously recorded blockers—description-key collisions, unverified beat progress, missing situational development, blocked-plan revision, recurring authoring, Author Override visibility, browser fallback, multi-round provider gameplay, persistence/rollback, and full-tick measurement—have been addressed and verified above.

Provider output remains nondeterministic: a malformed or ungrounded proposal is rejected and may require another provider call. Authored goal IDs are stable for their source slots; reordering authored list entries can change those slot IDs. The performance figure is from one local Chrome fixture and excludes model and storage latency. These limits do not bypass linked effect proof or the plan bounds.
