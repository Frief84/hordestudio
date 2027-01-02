#!/usr/bin/env python3
"""Shared helpers for Phase-3 acceptance harnesses.

Isolation rule: every harness writes only under phase3/results/ (temp dirs
are created inside it and removed). Nothing here touches productive stores,
CONFIG_DIR, or the live browser profile.
"""
import hashlib
import json
import os
import platform
import statistics
import sys
import tempfile
import time
from pathlib import Path

HARNESS_DIR = Path(__file__).resolve().parent
PHASE3_DIR = HARNESS_DIR.parent
AUDIT_DIR = PHASE3_DIR.parent
APP_DIR = AUDIT_DIR.parents[1]  # scratch/database-audit -> app
FIXTURES_DIR = PHASE3_DIR / "fixtures"
RESULTS_DIR = PHASE3_DIR / "results"

if str(APP_DIR) not in sys.path:
    sys.path.insert(0, str(APP_DIR))
if str(PHASE3_DIR) not in sys.path:
    sys.path.insert(0, str(PHASE3_DIR))


def ensure_inside_phase3(path):
    """Refuse any write outside phase3/ (defence against harness bugs)."""
    resolved = Path(path).resolve()
    if not (resolved == PHASE3_DIR.resolve() or PHASE3_DIR.resolve() in resolved.parents):
        raise RuntimeError(f"Refusing to write outside phase3/: {resolved}")
    return resolved


def canonical(value):
    """Mirror of virtual_humans/backend/vh2_runtime.py:encode()."""
    return json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False)


def sha256_hex(value):
    raw = value.encode("utf-8") if isinstance(value, str) else canonical(value).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def load_fixture(name):
    return json.loads((FIXTURES_DIR / name).read_text(encoding="utf-8"))


def load_manifest():
    return load_fixture("expected_hashes.json")


def verify_fixture_hash(name):
    manifest = load_manifest()
    info = manifest["fixtures"][name]
    actual = sha256_hex(load_fixture(name))
    if actual != info["sha256"]:
        raise AssertionError(f"Fixture {name} hash drift: {actual} != {info['sha256']}. Regenerate fixtures.")
    return info


def make_tempdir(prefix="phase3-"):
    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    return tempfile.TemporaryDirectory(dir=RESULTS_DIR, prefix=prefix)


def write_result(name, checks, extra=None):
    """Write results/<name>.json. checks: list of {id, status, detail}."""
    payload = {
        "harness": name,
        "phase": 3,
        "environment": {
            "python": sys.version,
            "platform": platform.platform(),
            "app_dir": str(APP_DIR),
        },
        "status": "PASS" if all(c["status"] == "PASS" for c in checks) else
                  ("SKIP" if all(c["status"] == "SKIP" for c in checks) else "FAIL"),
        "checks": checks,
        "extra": extra or {},
    }
    path = ensure_inside_phase3(RESULTS_DIR / f"{name}.json")
    path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"[{payload['status']}] {name}: {sum(c['status']=='PASS' for c in checks)} pass, "
          f"{sum(c['status']=='FAIL' for c in checks)} fail, {sum(c['status']=='SKIP' for c in checks)} skip -> {path.name}")
    return payload


def check(checks, test_id, condition, detail=""):
    checks.append({"id": test_id, "status": "PASS" if condition else "FAIL", "detail": str(detail)})
    if not condition:
        print(f"  FAIL {test_id}: {detail}")
    return condition


def skip(checks, test_id, reason):
    checks.append({"id": test_id, "status": "SKIP", "detail": str(reason)})
    print(f"  SKIP {test_id}: {reason}")


def timed(fn, reps=5):
    """Median/min of reps, like Phase-1/2 harnesses. Returns ms dict."""
    ts = []
    for _ in range(reps):
        t0 = time.perf_counter()
        fn()
        ts.append((time.perf_counter() - t0) * 1000)
    return {"reps": reps, "median_ms": round(statistics.median(ts), 3),
            "min_ms": round(min(ts), 3), "all_ms": [round(x, 3) for x in ts]}


def expect_raises(exc_types, fn, *args, **kwargs):
    try:
        fn(*args, **kwargs)
    except exc_types as error:
        return error
    except Exception as error:  # wrong exception type: report, do not swallow silently
        raise AssertionError(f"Expected {exc_types}, got {type(error).__name__}: {error}") from error
    raise AssertionError(f"Expected {exc_types}, but call succeeded")
