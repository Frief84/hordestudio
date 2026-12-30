# Regression and package acceptance strategy

A pre-existing failure is unchanged only when the same case reproduces the same signature **and** no additional state difference. See `BASELINE_FAILURE_CLASSIFICATION.md`. All runs use isolated profiles and fixtures; no paid provider call without specific authorization.

## Gate for each package

1. Syntax-check changed JS and run focused module/API tests. Recount inventory coverage and update moved positions.
2. Run `node scripts/check-engine.js`, `node scripts/check-worlds-browser.js` and affected VH2/UX suites with isolated config and fixtures. Compare exact known failure signatures.
3. Boot the Browser, exercise affected views and view switches; inspect console/network errors and listener counts.
4. Compare before/after IndexedDB, LocalStorage, SessionStorage, World shards, Human timelines and media references in fixtures.
5. Check `index.html` order, Python Bridge static serving and portable **source-tree** inclusion for each new script. Run built ZIP validation at the final distribution gate.
6. Record commit, source copy, Node/Python/Browser versions, commands, exit codes, logs, fixture IDs and state hashes.

## World Turn gate for later Phases 6–7

| Case | Required evidence |
|---|---|
| Success, model/direct intent, tool calls | Equivalent semantic receipt and persisted effects; exact narration wording is not required |
| Invalid action or failed Turn | No candidate published as success; UI/error corresponds to stored version |
| Abort/retry before commit | No orphan save, exactly one restarted Turn and no duplicated effect |
| Quota, tab conflict, concurrent saves | Deterministic version/fence handling; previous version remains readable |
| IDB commit succeeds, file mirror fails | Inject failure and prove DB version, published state and recovery signal; current `app.js:3520-3549` requires a decision before Phase 7 |
| Replay/rewind/reload | Receipt, timeline and displayed state agree; no duplicate effect |
| Real model sample | Separate authorization; compare contracts and semantic result, not exact prose |

## VH2 and distribution gates

Later Human packages cover import/export, existing timeline, conversation/abort, autonomous runtime, memory, photo, audio/TTS, calls, social feed, media integrity, backup/restore, reload and VH2 service using fixtures. Preserve `virtual_humans/{engine,frontend,backend}` contracts. For the final portable distribution, verify every script in HTML and Python routes, present after unpacking, serving HTTP 200 with correct MIME, with no missing assets; verify current supported offline boot and update path. `portable_release_audit` is a synthetic fixture test, not evidence that the current release ZIP starts.

Manual scenarios from `FUNCTIONAL_BASELINE.md` must be run before touching their feature or remain an explicit unfulfilled acceptance gate.

## Independent product gate matrix

| Product | Unit/Engine | Runtime | Browser | Persistence | Integration | Regression |
|---|---|---|---|---|---|---|
| Living Worlds | `scripts/check-engine.js`, World action/receipt fixtures | Time, NPC, Agent and Turn fixtures | `scripts/check-worlds-browser.js` plus affected Editor views | Shard/legacy, commit, quota, mirror and replay fixtures | Python file Bridge and explicit Multiplayer/Labs adapters | Compare 13-suite baseline signatures and state hashes per package |
| Virtual Humans 2 | VH2 Engine/schema fixtures in `scripts/check-vh2.py` | Life/agency/conversation/media service fixtures | VH2 Browser and `scripts/check-vh-ux.py` | Human archive, timeline, reload and service/Browser ownership | Python/VH2 Bridge and explicit cross-product adapters | Compare 85/87 and 13/13 baseline signatures per package |

The names above refer to existing aggregate runners or proposed focused fixture groups. A green aggregate cannot replace a missing persistence or cross-product assertion. New intentional integrations require their own DTO/error/abort test at both owners.
