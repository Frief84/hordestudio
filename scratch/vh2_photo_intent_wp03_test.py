from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from virtual_humans.backend import vh2_photo_intent as intent


def test_photo_intent():
    cases = (
        ("send me a photo", "explicit"),
        ("do not send me a photo", "none"),
        ("did you take a photo", "none"),
        ("photo album", "ambiguous"),
        ("show me another angle", "ambiguous"),
    )
    for text, expected in cases:
        assert intent.classify(text) == expected, text
    assert intent.capture_type("full body portrait", "front_camera_selfie") == "personal_photograph"
    assert intent.capture_type("mirror selfie") == "mirror_selfie"
    # Explicit fusion: player request is the base; model detail appends only
    # when it adds a framing/clothing/pose cue, capped at 600 chars.
    assert intent.merge_explicit_scene("send me a photo on the beach", "wearing a red dress, smiling") == "send me a photo on the beach wearing a red dress, smiling"
    assert intent.merge_explicit_scene("send me a photo", "at the recorded location") == "send me a photo"
    assert intent.merge_explicit_scene("send me a photo on the beach", "send me a photo on the beach") == "send me a photo on the beach"
    long_base = "x" * 590
    assert intent.merge_explicit_scene(long_base, "wearing a red dress") == long_base
    assert intent.capture_type(intent.merge_explicit_scene("send me a photo", "mirror selfie"), "front_camera_selfie") == "mirror_selfie"


if __name__ == "__main__":
    test_photo_intent()
    print("Passed photo intent, negation, ambiguity, capture precedence and explicit fusion.")
