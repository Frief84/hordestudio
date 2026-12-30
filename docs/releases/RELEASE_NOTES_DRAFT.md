# Horde Studio – Development Update

*Draft — no version number assigned. Development build; verify the engine
gate result in the accompanying change audit before publishing.*

## Highlights

- NPCs now have basic needs (hunger, thirst, rest, comfort, safety, social
  contact, engagement) that grow over world time and can be satisfied by
  confirmed actions — eating, drinking, using facilities or objects that
  were authored to help.
- NPCs plan goals, follow them through known places, and keep an activity
  history showing what they were doing, when it started, and why it changed.
- Health, personality and schedules now feed into the same goal system
  instead of living in separate silos.

## New Features

- **NPC needs & health:** cause-level needs with editor-configurable
  profiles, environmental influence, and health feedback. Effects only apply
  after an action is confirmed in the timeline, and repeated confirmations
  are rejected.
- **NPC goals & activities:** goal hierarchy with subgoals, situational
  goals from need thresholds, interest-driven visits, and a full activity
  lifecycle (pending, active, suspended, blocked, completed, failed,
  abandoned).
- **Smarter navigation:** NPCs route only through places they know, handle
  locked doors and missing keys as recorded blockages, and search known
  places for resources instead of seeing the whole map.
- **NPC debugger & director tools:** inspect needs, health, goals and
  activities per NPC and timeline.
- **World Editor:** configuration for NPC needs, health and goals, plus
  shop stock editing per location.

## Improvements

- Schedules defer to urgent goals and resume afterwards instead of being
  overwritten.
- Need effects from items and interactables are applied once, with proof,
  after the action commits.
- Living Worlds persistence, reload and rewind handling hardened around
  NPC state.
- Performance: bounded goal search and activity benchmarks added for
  1h–72h simulations.

## Bug Fixes

- Gameplay bugfixes 001–009 (arrival, door access, intent resolution,
  observation handling, physical intents) with dedicated regression tests.
- Optional ComfyUI reference uploads no longer break companion photo jobs.
- Linked-world turns no longer fail when a world module failed to load
  silently; duplicate script loads removed.

## World Editor and User Interface

- Location shop stock editor (item, price, quantity, capacity, restock).
- NPC need/health/personality configuration panels.
- Activity and goal inspection in the director/debug views.

## Architecture and Infrastructure

- Clear layering: needs → personality motivations → goal/action engine →
  confirmed linked effects. No parallel need or activity systems.
- Development documentation: architecture, module map, project map and
  phase reports.
- An architecture check script was added (not yet part of the release
  gate).

## Save Games and Compatibility

- New NPC state (needs, goals, activities, health) is created lazily for
  existing timelines; older goal snapshots are migrated on load.
- Worlds without the new fields behave as before. No storage version bump.
- Unverified against a pre-merge save file — test your important worlds
  before relying on this build.

## Testing and Performance

- Engine gate: **153/153 suites passed** on the verified working tree.
- Phase 3 test worlds: 7/7 valid. Phase 3.2 tests: 12/12 passing.
- Additional unit batch (needs, health, personality, debug, bugfixes
  001–009, lifecycle, world validator): 66/66 passing.
- Activity benchmarks run for 1h, 6h, 24h and 72h scenarios.
- Browser and live-model (Ollama/ComfyUI) suites are not part of the
  offline verification above.

## Known Limitations

- Locations have no facility concept yet (kitchens, beds, toilets, clinics
  are not first-class). NPCs satisfy needs through individual items and
  interactables only. A design audit for this is complete; implementation
  is planned, not included.
- NPCs do not buy from shops autonomously yet.
- Facility capacity, restricted-area access and sleep duration are not
  modelled.
- This is a development update, not a stable release. No version number,
  GitHub release or tag has been assigned.
