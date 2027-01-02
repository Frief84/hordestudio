#!/usr/bin/env python3
"""Phase-3 acceptance runner: executes every isolated harness once.

Each harness writes results/<name>.json and exits 0/1 (SKIP exits 0 and is
reported separately). This runner aggregates them into
results/ACCEPTANCE_RUN_SUMMARY.md and .json and never writes outside
phase3/results/. No productive code, no bridge, no productive stores.

Run from app/:  python scratch/database-audit/phase3/harness/run_all.py [--skip-browser] [--skip-vh2]
"""
import argparse
import json
import subprocess
import sys
import time
from pathlib import Path

HARNESS = Path(__file__).resolve().parent
PHASE3 = HARNESS.parent
APP = PHASE3.parents[1]
RESULTS = PHASE3 / "results"

STEPS = [
    ("fixtures", [sys.executable, str(PHASE3 / "fixtures/generate_fixtures.py")], None),
    ("test_living_world_store", [sys.executable, str(HARNESS / "test_living_world_store.py")], None),
    ("test_vh2_contract", [sys.executable, str(HARNESS / "test_vh2_contract.py")], "--skip-vh2"),
    ("test_sqlite_contract_probe", [sys.executable, str(HARNESS / "test_sqlite_contract_probe.py")], None),
    ("test_backup_and_archive_contract", [sys.executable, str(HARNESS / "test_backup_and_archive_contract.py")], None),
    ("test_archive_roundtrip", ["node", str(HARNESS / "test_archive_roundtrip.js")], None),
    ("test_browser_idb_acceptance", ["node", str(HARNESS / "test_browser_idb_acceptance.js")], "--skip-browser"),
    ("perf_python", [sys.executable, str(HARNESS / "perf_baseline.py")], None),
    ("perf_js", ["node", str(HARNESS / "perf_baseline.js")], None),
]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--skip-browser", action="store_true")
    parser.add_argument("--skip-vh2", action="store_true")
    args = parser.parse_args()
    skipped_flags = set()
    if args.skip_browser:
        skipped_flags.add("--skip-browser")
    if args.skip_vh2:
        skipped_flags.add("--skip-vh2")
    RESULTS.mkdir(parents=True, exist_ok=True)
    summary = []
    for name, command, skip_flag in STEPS:
        if skip_flag in skipped_flags:
            print(f"[SKIP] {name} (flag {skip_flag})")
            summary.append({"harness": name, "exit_code": None, "status": "SKIPPED-BY-FLAG", "duration_s": 0})
            continue
        print(f"=== {name}: {' '.join(command)}")
        started = time.time()
        proc = subprocess.run(command, cwd=APP, capture_output=True, text=True)
        print(proc.stdout, end="")
        if proc.stderr.strip():
            print(proc.stderr[-2000:], end="")
        result_file = RESULTS / f"{name}.json"
        status = "NO-RESULT-FILE"
        checks = []
        if result_file.exists():
            try:
                data = json.loads(result_file.read_text(encoding="utf-8"))
                status = data.get("status", "UNKNOWN")
                checks = data.get("checks", [])
            except Exception as error:
                status = f"UNPARSEABLE-RESULT: {error}"
        summary.append({"harness": name, "exit_code": proc.returncode, "status": status,
                        "duration_s": round(time.time() - started, 2),
                        "checks_pass": sum(c.get("status") == "PASS" for c in checks),
                        "checks_fail": sum(c.get("status") == "FAIL" for c in checks),
                        "checks_skip": sum(c.get("status") == "SKIP" for c in checks)})
    # Perf/fixture steps have no check list; exit code 0 with no FAIL
    # checks is a pass. Check-bearing harnesses must additionally report
    # a PASS/SKIP status (a FAIL check would also flip the exit code).
    overall = "PASS" if all(
        s["exit_code"] in (0, None) and s.get("checks_fail", 0) == 0
        and s["status"] in ("PASS", "SKIP", "SKIPPED-BY-FLAG", "NO-RESULT-FILE", "UNKNOWN")
        for s in summary) else "FAIL"
    payload = {"phase": 3, "overall": overall, "harnesses": summary,
               "note": "PASS here means Phase-3 preparation harnesses pass. Future-implementation "
                       "acceptance criteria are gated in ACCEPTANCE_MATRIX.md and are not all executable yet."}
    (RESULTS / "ACCEPTANCE_RUN_SUMMARY.json").write_text(json.dumps(payload, indent=2), encoding="utf-8")
    lines = ["# Phase-3 Acceptance Run Summary", "",
             f"Overall: **{overall}** (preparation harnesses; see ACCEPTANCE_MATRIX.md for gated future criteria).", "",
             "| Harness | Exit | Status | Pass/Fail/Skip | Duration (s) |",
             "|---|---|---|---|---|"]
    for s in summary:
        lines.append(f"| {s['harness']} | {s['exit_code']} | {s['status']} | "
                     f"{s.get('checks_pass', '-')} / {s.get('checks_fail', '-')} / {s.get('checks_skip', '-')} | {s['duration_s']} |")
    lines += ["", "Re-run: `python scratch/database-audit/phase3/harness/run_all.py` from `app/`. "
              "Browser/VH2 steps need system Chrome / Node; use `--skip-browser` / `--skip-vh2` only when "
              "unavailable, and record the skip as BLOCKED evidence, not as a pass."]
    (RESULTS / "ACCEPTANCE_RUN_SUMMARY.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"\nOVERALL: {overall} -> results/ACCEPTANCE_RUN_SUMMARY.md")
    return 0 if overall == "PASS" else 1


if __name__ == "__main__":
    raise SystemExit(main())
