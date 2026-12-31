"""Exercise the real local Living World HTTP routes with isolated storage."""

import http.client
import json
from pathlib import Path
import sys
import tempfile
import threading
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import horde_mcp_bridge as bridge
from worlds.living_world_storage import LivingWorldStore


class LivingWorldHttpTests(unittest.TestCase):
    def test_save_load_export_import_and_local_access(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as folder:
            previous = bridge.LIVING_WORLD_STORE
            bridge.LIVING_WORLD_STORE = LivingWorldStore(Path(folder))
            server = bridge.ThreadingHTTPServer(("127.0.0.1", 0), bridge.BridgeHandler)
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                port = server.server_port
                origin = f"http://127.0.0.1:{port}"

                def request(method, path, body=None, bad_origin=False):
                    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
                    headers = {"Origin": "http://evil.invalid" if bad_origin else origin}
                    if body is not None:
                        headers["Content-Type"] = "application/json"
                    conn.request(method, path, body=body, headers=headers)
                    result = conn.getresponse()
                    status, data = result.status, result.read()
                    conn.close()
                    return status, data

                payload = {"world": {"id": "w1", "name": "World", "locations": []},
                           "timeline": {"id": "s1", "name": "First", "history": [], "turnCount": 3}}
                status, _ = request("POST", "/living-worlds/save", json.dumps(payload).encode())
                self.assertEqual(status, 200)
                status, data = request("GET", "/living-worlds/list")
                self.assertEqual(status, 200)
                self.assertEqual(json.loads(data)["timelines"][0]["timelineId"], "s1")
                status, data = request("GET", "/living-worlds/load?worldId=w1&timelineId=s1")
                self.assertEqual(status, 200)
                self.assertEqual(json.loads(data)["timeline"]["turnCount"], 3)
                status, archive = request("GET", "/living-worlds/export?worldId=w1&timelineId=s1")
                self.assertEqual(status, 200)
                conn = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
                conn.request("POST", "/living-worlds/import-preview", body=archive,
                             headers={"Origin": origin, "Content-Type": "application/zip"})
                response = conn.getresponse()
                self.assertEqual(response.status, 200)
                self.assertEqual(json.loads(response.read())["timeline"]["turnCount"], 3)
                conn.close()
                self.assertEqual(request("GET", "/living-worlds/list", bad_origin=True)[0], 403)
            finally:
                server.shutdown()
                server.server_close()
                thread.join(timeout=5)
                bridge.LIVING_WORLD_STORE = previous


if __name__ == "__main__":
    unittest.main()
