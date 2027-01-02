"""Offline checks for the optional, server-side ElevenLabs adapter."""
import threading
from unittest.mock import patch

from virtual_humans.backend import elevenlabs


class Bridge:
    store_lock = threading.RLock()

    def __init__(self):
        self.data = {}

    def load_store(self):
        return dict(self.data)

    def save_store(self, value):
        self.data = dict(value)


bridge = Bridge()
assert elevenlabs.handle(bridge, {"action": "status"}) == {"source": "none"}
with patch.dict("os.environ", {"ELEVENLABS_API_KEY": ""}):
    assert elevenlabs.handle(bridge, {"action": "saveKey", "apiKey": "synthetic-key"}) == {"source": "device"}
    assert bridge.data["elevenlabsKey"] == "synthetic-key"
    assert "synthetic-key" not in str(elevenlabs.handle(bridge, {"action": "status"}))
    try:
        elevenlabs.handle(bridge, {"action": "speech", "voiceId": "bad/id", "model": "eleven_v3", "text": "Hello"})
        raise AssertionError("Invalid voice ID accepted")
    except elevenlabs.VoiceError:
        pass
    assert elevenlabs.handle(bridge, {"action": "forgetKey"}) == {"source": "none"}
assert "elevenlabsKey" not in bridge.data
print("PASS optional credential isolation and voice ID validation")
