"""Keep browser World module tags reachable through the local bridge allowlist."""
import ast
import re
from pathlib import Path


APP_DIR = Path(__file__).resolve().parents[1]
bridge = ast.parse((APP_DIR / "horde_mcp_bridge.py").read_text(encoding="utf-8"))
static_files = next(
    ast.literal_eval(node.value)
    for node in bridge.body
    if isinstance(node, ast.Assign)
    and any(isinstance(target, ast.Name) and target.id == "STATIC_FILES"
            for target in node.targets)
)
html = (APP_DIR / "index.html").read_text(encoding="utf-8")
scripts = re.findall(r'<script\s+src="([^"]+)"', html)
world_scripts = ["/" + source.split("?", 1)[0]
                 for source in scripts if source.startswith("worlds/")]

for route in world_scripts:
    assert route in static_files, f"World script missing from bridge allowlist: {route}"
    assert (APP_DIR / static_files[route][0]).is_file(), f"World script missing on disk: {route}"

assert world_scripts.index("/worlds/contextual-object-resolution.js") < world_scripts.index(
    "/worlds/linked-world-actions.js")
print(f"PASS {len(world_scripts)} World browser scripts have local server routes")
