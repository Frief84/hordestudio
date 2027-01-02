# TinyBrain 3 World action integration

Status: local, opt-in. The model and engine remain in ignored `scratch/` files;
this change does not package or publish either artifact. License review remains
separate work.

## Runtime and player flow

- Labs remains disabled by default. TinyBrain 3 acts only when Labs is enabled,
  its runtime is selected, the Worlds policy is `assist`, and both local hashes
  have been verified in the current browser session. A reload clears that
  verification. The saved enabled setting is shown as inactive until the player
  verifies again. Ordinary World processing continues in the meantime.
- The linked World turn controller asks Labs for one English action prediction
  before its regular intent-model call. Labs applies its existing hourly call
  budget and records a diagnostic without storing the player text. `shadow`
  and `off` never submit model actions. Unlinked turns keep the existing
  `world_micro_frame` movement and hint path.
- The classifier can propose one action or a sequence of two or three actions.
  Each proposal is grounded against current exits, items, inventory,
  interactables, and anchors. It is converted to the existing
  `resolved_intent_v1` format. This code has no state-writing API.
- Review is the default TinyBrain 3 action mode. It displays the bound clauses
  and asks whether to submit them to the normal World validator. Declining
  continues with regular intent processing. The optional automatic mode only
  submits proposals with a score of at least 0.99 and strict first-person
  clause wording; other proposals still require review.
- The controller runs its existing source coverage, semantic validation,
  draft binding, effect validation, and linked action execution. The existing
  working-state transaction owns persistence and rollback. A rejected
  TinyBrain proposal is retried through the regular interpreter. The
  classifier cannot commit movement, inventory, doors, time, or outfit state.

## Gameplay effect and boundaries

The action path can resolve exact English travel, look/inspect, explicit
duration waits, taking a loose item, placing a held item on a registered
surface, and registered open/close/lock/unlock transitions. A sequence may
combine supported steps; taking an item and then placing it can refer to that
same item through `it`. The linked engine still decides whether each step
succeeds. It applies the sequence within one turn transaction. A validation,
commit, or persistence error rolls that transaction back; a blocked game
action remains an ordinary recorded outcome. There is no second TinyBrain
execution path.

Ambiguous names, inaccessible or charged routes, hidden or contained items,
unsupported punctuation or language, speculative or negated requests, weak
scores, and unsupported labels use regular processing. Clothing changes,
social actions, recall, and more complex placement are intentionally left to
the existing interpreter because the classifier does not provide enough
grounded detail for the local action contract. The local action path does not
connect to NPC decisions, Needs, Personality, Goals, Chat, or VH2.

## Integrity and verification

The worker checks the pinned SHA-256 of `engine.js` before evaluating it, then
checks the pinned SHA-256 of `model.bin` before creating the classifier. The
Labs verification button smoke-classifies an English travel command and keeps
verification in memory only. A changed engine or model fails closed.

Focused checks: `node --check` on the changed classic scripts; the existing
`scratch/tinybrain3_audit.js`; real-engine classification and local binding for
travel, take, open, take-then-place, travel-then-look, negation, and German;
`HordeResolvedIntent.validate` and scene-draft source coverage for the bound
examples; capability/default-config checks; and a worker test confirming that
a tampered engine is rejected before evaluation. No paid API was called.

The focused AP37 browser test `scratch/wp03_tinybrain_browser_persistence_audit.js`
passes with the real local worker and pinned model: a review-approved linked
travel action commits through the ordinary World turn, persists the location
and receipt in IndexedDB, and survives reload. The saved opt-in setting
remains, while session-only model verification resets after reload. Review
uses a browser confirmation dialog; it shows the proposed clauses but does
not offer clause editing.
