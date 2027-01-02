# Private World Regression Fixture — Anonymization Report

Date: 2026-12-31. The current private original definition, timeline, and ten original media assets are retained only in the local Storage Bridge and in the verified backup at `N:\Horde Studio\backups\submission-vault-private-20261231`. The backup manifest records exact filenames, sizes, and SHA-256 values locally. The source files were not edited.

The published test fixture is `worlds/tests/fixtures/world_engine_regression_fixture.horde_world`. It has a neutral world ID and name, 11 locations, four adult NPCs, and 28 items. One NPC was converted from female to male; all NPC identities, prose, and goals were rewritten. All original location, entity, and media IDs were remapped. Original portraits, backgrounds, map skin, timeline, sessions, history, memories, and debug records are absent. The fixture has no embedded or referenced original media. It keeps the exit, door, key, stock, access, starting-location, and rules structure needed by the regression tests.

The existing fixture validator and the two bugfix suites passed together: **9/9 tests**. The Node stock portion of `scratch/world_submission_vault_regression.js` also passed. The browser authoring section passed during the OpenCode handover with `HORDE_FIXTURE_BROWSER=1`; it has not yet been rerun in the rebuilt workspace. No live model or full engine gate was repeated.

The historical private exports and raw model records were removed from the current `test` inventory. Previously published commits remain unchanged, so their historical contents remain reachable. The separate local backup retains the original and the previously published copies.
