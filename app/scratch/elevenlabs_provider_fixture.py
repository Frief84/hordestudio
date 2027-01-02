"""Offline ElevenLabs transport for the isolated VH2 browser server only.

The production adapter retains validation, credential handling, and response
normalization. Installing this fixture replaces only its outbound transport.
Unknown requests fail closed instead of reaching a provider.
"""
import base64
from urllib.parse import parse_qs, urlsplit

from virtual_humans.backend import elevenlabs


FAKE_MP3 = (b"\xff\xfb\x90\x00" + bytes(413)) * 40


def fake_request(bridge, key, path, payload=None, *, audio=False, content_type="application/json"):
    assert key == "fixture_key", "Only the synthetic test credential is allowed"
    parsed = urlsplit(path)
    if parsed.path == "/v2/voices":
        token = parse_qs(parsed.query).get("next_page_token", [""])[0]
        if token:
            assert token == "2"
            return {"voices": [{"voice_id": "B2", "name": "Synthetic Voice B2"}], "has_more": False}
        return {"voices": [{"voice_id": "A1", "name": "Synthetic Voice A1"}],
                "has_more": True, "next_page_token": "2"}
    if parsed.path.startswith("/v1/text-to-speech/"):
        assert audio and payload["text"] and payload["model_id"] in elevenlabs.MODELS
        return FAKE_MP3
    if parsed.path == "/v1/text-to-voice/design":
        assert payload["voice_description"]
        encoded = base64.b64encode(FAKE_MP3).decode("ascii")
        return {"previews": [{"generated_voice_id": f"fake-preview-{n}",
                              "audio_base_64": encoded} for n in range(1, 4)]}
    if parsed.path == "/v1/text-to-voice":
        assert payload["generated_voice_id"].startswith("fake-preview-")
        return {"voice_id": "saved03", "name": payload["voice_name"]}
    if parsed.path == "/v1/speech-to-text":
        assert content_type.startswith("multipart/form-data; boundary=")
        assert isinstance(payload, bytes) and b"Content-Disposition: form-data" in payload
        return {"text": "Test microphone transcript."}
    raise AssertionError(f"Unexpected ElevenLabs fixture request: {parsed.path}")


def install():
    elevenlabs._request = fake_request
