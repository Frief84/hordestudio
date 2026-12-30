# Horde Studio — Development Update

*Draft — no version number has been assigned yet. This is a development
build, not a finished release. The short note on testing near the end
explains what has and has not been checked from a fresh copy of the
project.*

## Overview

This update is mainly about making living worlds feel alive. People in a
world — the non-player characters, or NPCs for short — now have everyday
needs, remember what they were doing, and pursue their own plans instead of
simply following a fixed timetable. Doors, keys, food, beds and other
objects matter more than before, and when something blocks an NPC, the
world usually shows what happened instead of quietly pretending nothing
went wrong.

There are also improvements for world creators: a clearer editor for
daily routines and needs, better shop stock editing, a complete illustrated
manual, music that can differ from room to room, and more reliable speech
and photo creation. Several long-standing problems with travelling,
locked doors, saving and reloading, and connected worlds have been fixed.

Nothing in this update is a finished, stable release. In particular, the
stand-alone portable package has not passed its final checks yet, and a
few automated tests still fail when the project is copied fresh from the
public repository. Both points are listed under Known Limitations.

## What's New

- **A fuller daily life for NPCs.** NPCs can now be hungry, thirsty,
  tired, uncomfortable, unsafe, lonely or bored. These needs grow over
  time and change what an NPC does next. An NPC who is hungry may look
  for food; one who is tired may look for somewhere to rest.
- **Plans that survive interruptions.** NPCs can work through a series of
  steps, pause when something more important comes up, and pick up again
  afterwards. If a plan fails, the world records why — for example, a
  locked door or a missing key — instead of abandoning the plan silently.
- **A clearer picture of what an NPC is doing.** World creators and
  players with the debugging tools open can see an NPC's current needs,
  health, plans and activities, and what changed them.
- **A complete illustrated manual.** Every main part of the program —
  chat, characters, worlds, the world editor, virtual humans, images,
  speech and multiplayer — is now explained in one manual.
- **Music for individual rooms.** Background music can now be set for a
  single room or place, not just for a whole region, with its own volume
  and repeat setting.

## Living Worlds

Living worlds are the worlds where NPCs act on their own between your
turns. The biggest change here is that NPC behaviour is now driven by a
connected system: needs and health influence what an NPC wants to do, the
NPC forms a plan, and only actions that actually happen in the world have
an effect. That means an NPC does not get "better" from eating unless
the eating really takes place, and the same confirmed action is never
counted twice.

NPCs also respect what they know. They travel only through places they
have discovered, and they search known places for things they need
instead of knowing the whole map from the start. When a route is blocked
— a closed door, a locked gate, a missing key — the NPC remembers the
problem, and a creator can see the recorded reason. Escorting a companion
through the world, arriving at a place, and handling locked doors during
travel have been reworked so that the player's and the NPC's view of a
door stay in agreement.

Worlds can also be connected to each other. Actions in one world can
affect another, and a failed or partly completed action now leaves the
world in a consistent state instead of a half-finished one. The checks
for this are stricter than before: a turn that is rolled back restores
the earlier state, including doors and companions.

## NPC Behaviour and Daily Life

Think of an NPC as having a simple day. She wakes up, has breakfast,
walks to work, chats with a neighbour, and goes home in the evening.
Before, the timetable was mostly text. Now the day is made of activities
that can start, pause, resume, be blocked, finish or fail — and the
world remembers the history.

Needs shape the day. A hungry baker may leave the market stall to find
food; a tired guard may try to rest before his next round; someone who
feels unsafe may avoid a dark alley and take a longer, safer route. An
NPC's personality matters too: a sociable character is more likely to
visit friends, while a cautious one prefers familiar places. Health
follows the same logic — neglecting needs for a long time can make an
NPC worse, and eating, resting or using a suitable object can help, but
only when the action really happens.

Schedules still exist, but they no longer override everything. If an
urgent need or an important task appears, the schedule is postponed and
usually resumed afterwards, instead of being silently discarded.

NPCs do not yet understand every kind of place as a special facility.
A kitchen, a bed, a toilet or a clinic are currently just places with
items and objects in them. A design for proper facilities exists, but it
is not implemented yet — see Known Limitations.

## World Editor

World creators get a clearer set of tools for the behaviour described
above:

- Set how hungry, thirsty, tired or lonely an NPC tends to become, and
  which items or objects help with which need.
- Give NPCs health settings, personality traits and daily routines, and
  see how those choices influence their plans.
- Edit what a shop sells in a specific place: the items, their prices,
  how many are in stock, how much stock fits, and how often the shop
  restocks.
- Draw floor plans and mark which connections between places can be
  locked, so locked doors behave consistently in play.
- Inspect an NPC in detail while testing a world: current needs, health,
  plans, activities and the reasons behind changes.

NPCs do not yet buy things in shops on their own. Shops can be stocked
and priced by the creator, but autonomous shopping is still to come.

## Virtual Humans

Virtual humans — the people you can chat with, give a life, a home and
a daily routine — have not changed in appearance in this update, but a
common cause of failed photo creation has been fixed. When a photo was
requested with a reference image that the image service could not use,
the whole job used to fail. It now falls back gracefully, so the photo
is still attempted without the reference instead of failing outright.

In the fresh-copy test described below, all 56 automated checks for
virtual humans passed.

## Gameplay Improvements

- **Doors and keys behave consistently.** Opening, closing, locking and
  unlocking work the same for the player and for NPCs, and the state of
  a door survives saving, reloading and rolling back a turn.
- **Travel is steadier.** Arriving at a place, travelling with a
  companion, and passing through keyed doors have been fixed in several
  places where the world previously got out of sync.
- **Inventory is tracked properly.** Picking things up, using them and
  putting them down now affect the world in a recorded, reversible way,
  including when several similar items are stacked together.
- **Speech is more reliable.** Local speech generation has been
  hardened, including how it behaves while speech is playing, so voices
  are less likely to be cut off or overlap.
- **Multiplayer is easier to set up.** The small relay that connects
  players is now shipped with the portable package, together with a
  setup guide, instead of depending on files in this repository.
- **Background music.** A room can now have its own music, volume and
  repeat setting, and the volume slider previews the change immediately.

## Bug Fixes

- Several gameplay problems numbered 001 to 009 in the project's test
  records — arrival handling, door access, how written actions are
  understood, how observations are handled, and physical actions such
  as pushing or pulling — have been fixed, each with a regression test
  that guards against the problem coming back.
- Linked worlds no longer fail silently when one part of a world did
  not load; the failure is now reported instead of producing a broken
  turn.
- Saved worlds that were created before the new daily-life features
  load again: new information for NPCs is created gradually when needed,
  and older saved plans are converted on load.
- Photo creation with an optional reference image no longer breaks when
  the reference cannot be used (see Virtual Humans).

## Save Games and Reliability

Saved worlds keep working across the changes in this update. Existing
saves do not need to be converted by hand: information about needs,
health and activities is added only when it is first needed, and older
saved plans are migrated when the world is loaded. Worlds that do not
use the new features behave as before.

Saving and reloading have been hardened around NPC state, and rolling
back a turn restores the earlier state more reliably, including doors,
companions and items. Shared storage between browsers has been checked
for version conflicts and deletions, so two browser windows using the
same world are less likely to overwrite each other's changes.

Honest limits: the save format has not been tested against a save file
from before the merge of the upstream version, and the portable package
has not passed its final verification yet. Please test your important
worlds before relying on this build.

## Other Improvements

- The code base has been reorganised into clearer areas — chat, worlds,
  virtual humans, shared infrastructure and interface parts — with
  documentation for developers describing where each part belongs. This
  does not change what players see, but it makes future fixes safer.
- Developer documentation and a module map have been added, and source
  comments have been standardised to English. An architecture check
  script exists, but it is not yet part of the release gate.
- The illustrated manual (see What's New) covers installation, chat,
  characters, presets, worlds, the editor, the world architect, images,
  speech, multiplayer, memory, import and export, settings and
  troubleshooting.

## Known Limitations

- **Not a stable release.** No version number, tag or published release
  has been assigned to this update.
- **The portable package is not verified.** The check that unpacks the
  portable package and tests its launchers and contents still fails.
  The first cause was a test setup that omitted the package's root
  launchers; after correcting the setup, the check instead fails on a
  Windows text-encoding problem in the check itself, and on a later
  step that expects test helpers which are not shipped in the package.
  Until these are fixed, do not rely on a portable build from this
  state.
- **A few automated checks fail from a fresh copy.** Most checks pass,
  including all virtual-human checks, the seven Phase 3 example worlds
  and all twelve Phase 3.2 tests. But the main automated gate reports
  136 of 153 checks passing from a fresh clone: six test helper files
  were never published, and one shared test world was removed during
  the repository cleanup. Three further regression tests need a test
  fixture that is no longer published. On the original working machine
  these files are still present, which is why the checks passed there.
  The code under test is not affected, but a fresh copy cannot
  reproduce the full result until the missing helpers are published or
  the checks are changed to not need them.
- **No proper facilities yet.** Kitchens, beds, toilets and clinics
  are not treated as special places. NPCs satisfy their needs through
  individual items and objects only. The design for facilities is
  complete; the implementation is planned, not included.
- **NPCs do not shop autonomously**, and some everyday details — such
  as how full a facility is, restricted areas, and how long sleep
  lasts — are not modelled yet.
- **Browser and live-model checks are not part of the offline
  verification.** Tests that need a real browser or a running local
  language or image model were not run for this draft; their status is
  therefore not claimed here.
- **Pre-merge saves are untested**, as noted under Save Games and
  Reliability.

## What's Next

Planned, but not yet available in this build:

- Proper facilities for places, so kitchens, beds and similar places
  help NPCs in a structured way.
- NPCs buying from shops on their own.
- A verified portable package, once the packaging checks described
  above pass from a fresh copy.
- Publishing or removing the missing test helpers so that the full
  automated gate can pass from a fresh clone.
- Browser and live-model test runs before any stable release claim.
