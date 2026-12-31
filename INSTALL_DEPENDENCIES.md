# Dependency installation

Python 3.11–3.13 is required. The bridge and launchers use the standard
library. From a fresh checkout, `uv run horde_mcp_bridge.py` creates the base
environment. Without uv, use `python -m venv .venv` and run the bridge with
that environment's Python. Optional media handling uses `uv sync --extra media`.

Kokoro is installed from `requirements-tts-kokoro.txt` into its own environment
only when selected in the app. Its voice and model files are downloaded then,
not during normal installation. Ming also uses the existing on-demand installer
and the requirements supplied with its pinned inference source. Legacy Kokoro support
can be installed with `uv sync --extra tts-legacy`. Documentation builds use
`uv sync --extra build`; test tools use `uv sync --extra test`.

Browser tests need Node 24 and `npm ci`; Playwright's browser binaries are
installed separately with `npx playwright install chromium` when needed.
The portable application bundles its required Node executables and does not
need npm or browser test packages to run.
