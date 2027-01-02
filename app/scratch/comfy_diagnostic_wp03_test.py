import json
import os
from pathlib import Path
import sys
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import horde_mcp_bridge as bridge


def test_sanitized_diagnostic():
    prior = os.environ.get("HORDE_COMFY_DIAGNOSTIC_LOG_DIR")
    try:
        os.environ["HORDE_COMFY_DIAGNOSTIC_LOG_DIR"] = str(Path(__file__).resolve().parent)
        writes = []
        with patch.object(Path, "mkdir"), patch.object(Path, "write_text", lambda path, text, **kwargs: writes.append((path, text))):
            bridge.log_comfy_diagnostic("rejected", {
                "1": {"class_type": "CLIPTextEncode", "inputs": {"text": "private prompt secret-key"}},
                "2": {"class_type": "LoadImage", "inputs": {"image": "data:image/png;base64,PRIVATE"}},
            }, 400)
            assert len(writes) == 1
            raw = writes[0][1]
            assert "private prompt" not in raw and "PRIVATE" not in raw and "base64" not in raw
            record = json.loads(raw)
            assert record["status"] == 400
            assert record["nodeTypes"] == {"CLIPTextEncode": 1, "LoadImage": 1}
    finally:
        if prior is None:
            os.environ.pop("HORDE_COMFY_DIAGNOSTIC_LOG_DIR", None)
        else:
            os.environ["HORDE_COMFY_DIAGNOSTIC_LOG_DIR"] = prior


if __name__ == "__main__":
    test_sanitized_diagnostic()
    print("Passed optional ComfyUI structural diagnostics without prompt or image data.")
