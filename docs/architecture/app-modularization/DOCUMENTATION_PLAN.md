# Phase 10 documentation plan

Phase 10 begins after modularization and product regression acceptance. It creates a GitHub-compatible Markdown wiki for the **whole application**, including systems beyond `app.js`. This is a plan, not a claim that final manuals or screenshots already exist. Public pages use current UI terminology and verified examples; migration audits remain separate historical evidence.

## Proposed repository layout

```text
docs/
  README.md                         Central GitHub navigation index
  getting-started/                  Requirements, install, portable start, first configuration
  user-manual/
    chat-studio/                     Chat, characters, personas, rooms, memory
    living-worlds/                   World creation, play, editor, timelines, recovery
    virtual-humans/                 Human Studio, conversations, media, autonomy
    video-worlds/                   Video sessions and providers
    multiplayer/                    Host/guest setup and troubleshooting
    labs/                           Labs controls and experiments
  developers/
    architecture/                   Shell, ownership, lifecycle and cross-product contracts
    shared-infrastructure/          DB, provider, Bridge, media, events, updates
    chat-studio/                     Chat domain, persistence and public ports
    living-worlds/                   Engine, Turn, Editor, persistence and tests
    virtual-humans/                 Browser/Backend ownership, runtime and tests
    video-worlds/                   Video domain and provider adapters
    multiplayer/                    Relay, host/guest and World integration
    labs/                           Proposal contracts and diagnostics
    integrations/                   Cross-product adapters and DTOs
  tutorials/                        Verified task-oriented examples
  reference/api/                    Public interface reference
  reference/file-formats/           Current and legacy serialized formats
  reference/data-models/            Product DTO and state ownership
  troubleshooting/                  Error signatures and recovery
  assets/screenshots/               Current annotated screenshots
  assets/diagrams/                  Exported diagrams where necessary
  releases/                         Release process and notes
```

The central `docs/README.md` is linked from the repository root `README.md`. Navigation links stay relative for GitHub. Each major product has separate user and developer sections. The existing `docs/worlds/*`, `docs/vh2/*`, help/manual sources and architecture audits are inventoried and consolidated, not duplicated. Permanent public guidance is distinguished from dated audits under `docs/architecture/app-modularization/` and temporary logs under isolated test folders.

## Coverage and verification

User guidance covers installation/system requirements, portable distribution, providers/local models, navigation/settings, six products, ComfyUI/media, memory/context, transfer/backup/recovery, updates and troubleshooting. Developer guidance covers repository setup, Shell/infrastructure/product architecture, modules and public APIs, state/data/lifecycle/persistence, provider and Python/MCP Bridge integration, tests/debugging, contribution workflow and release process. World and VH2 each need separate developer references, with cross-product adapters documented on their own pages.

A Phase 10 acceptance pass should: (1) verify every step in a fresh isolated profile against current UI; (2) capture current screenshots with English annotations; (3) validate commands/examples and data-format samples; (4) check relative links, images and source-module references automatically; (5) verify Mermaid rendering on GitHub; (6) compare in-app help sources with the wiki. Prefer a shared Markdown source or generated in-app help view only after confirming the current help renderer's format and build constraints. The maintenance rule is to update the owner page and API reference in the same package as a behavior or interface change.
