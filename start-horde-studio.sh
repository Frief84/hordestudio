#!/usr/bin/env sh
set -eu
PACKAGE_DIR=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
cd "$PACKAGE_DIR/app"
if [ -x "$PACKAGE_DIR/.venv/bin/python" ]; then
    exec "$PACKAGE_DIR/.venv/bin/python" horde_mcp_bridge.py --open
fi
if [ -x .venv/bin/python ]; then
    exec .venv/bin/python horde_mcp_bridge.py --open
fi
if command -v uv >/dev/null 2>&1; then
    exec uv run horde_mcp_bridge.py --open
fi
if command -v python3 >/dev/null 2>&1; then
    exec python3 horde_mcp_bridge.py --open
fi
if command -v python >/dev/null 2>&1; then
    exec python horde_mcp_bridge.py --open
fi
echo "Python 3 is required. Install it or use uv." >&2
exit 1
