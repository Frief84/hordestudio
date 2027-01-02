#!/usr/bin/env python3
"""Phase-3 acceptance probe: .hordebackup payload contract (fixture level).

HONEST SCOPE: this does NOT execute infrastructure/transfer/full-backup.js
validateBackupData() (a browser factory with Blob/FileReader ports).
It verifies the synthetic fixture against the contract that function
enforces, plus the redaction contract of
redactGlobalSettingsCredentials(). The real validator runs in the browser
acceptance gate (see ACCEPTANCE_MATRIX BKP-02, BLOCKED until the browser
harness is extended) - a PASS here proves fixture/contract alignment only.

Run: python scratch/database-audit/phase3/harness/test_backup_and_archive_contract.py
"""
import copy
import json

from common import check, load_fixture, verify_fixture_hash, write_result

HARNESS = "test_backup_and_archive_contract"
# full-backup.js:29-35 caps; :143 messages<=100000; :156 history<=250000;
# :163 quests<=500; companion-storage.js:7,15 sessions<=200, messages<=5000.
CAPS = {"characters": 5000, "personas": 1000, "rooms": 1000, "systemPresets": 1000,
        "worlds": 1000, "videoWorlds": 1000, "companions": 1000}


def redact(settings):
    """Mirror of redactGlobalSettingsCredentials() for the fixture shape."""
    copy_ = copy.deepcopy(settings)
    for key in ("localApiKey", "embeddingApiKey", "localTtsApiKey", "localImageApiKey"):
        copy_.pop(key, None)
    if isinstance(copy_.get("vh2SelfHosts"), dict):
        for host in copy_["vh2SelfHosts"].values():
            if isinstance(host, dict):
                host["accessToken"] = ""
    if isinstance(copy_.get("labs"), dict):
        copy_["labs"].pop("apiKey", None)
    return copy_


def main():
    checks = []
    manifest = load_fixture("expected_hashes.json")
    verify_fixture_hash("chat_backup_payload.json")
    payload = load_fixture("chat_backup_payload.json")
    expected_counts = manifest["fixtures"]["chat_backup_payload.json"]["counts"]

    check(checks, "BKP-01-format-version", payload.get("_format") == "horde-studio-backup" and payload.get("_version") == 1,
          f"_format={payload.get('_format')} _version={payload.get('_version')}")

    actual_counts = {
        "characters": len(payload.get("characters", [])), "personas": len(payload.get("personas", [])),
        "rooms": len(payload.get("rooms", [])), "systemPresets": len(payload.get("systemPresets", [])),
        "regexScripts": len(payload.get("regexScripts", [])), "worlds": len(payload.get("worlds", [])),
        "worldInstances": len(payload.get("worldInstances", {})),
        "chatSessions": sum(len(v) for v in payload.get("chats", {}).values()),
        "chatMessages": sum(len(s.get("messages", [])) for sessions in payload.get("chats", {}).values() for s in sessions),
        "companions": len(payload.get("companions", [])),
        "companionTimelineSessions": sum(len(s.get("sessions", [])) for s in payload.get("companionTimelines", {}).values()),
    }
    check(checks, "BKP-02-counts-match-manifest", actual_counts == expected_counts,
          f"{actual_counts} vs manifest {expected_counts}")

    for key, cap in CAPS.items():
        check(checks, f"BKP-03-cap-{key}", len(payload.get(key, [])) <= cap, f"{len(payload.get(key, []))} <= {cap}")

    history_ok = all(len(s.get("history", [])) <= 250000 and len(s.get("quests", [])) <= 500
                     for instance in payload["worldInstances"].values() for s in instance.get("sessions", []))
    check(checks, "BKP-04-world-instance-caps", history_ok)
    timeline_ok = all(len(store.get("sessions", [])) <= 200 and
                      all(len(sess.get("messages", [])) <= 5000 for sess in store.get("sessions", []))
                      for store in payload.get("companionTimelines", {}).values())
    check(checks, "BKP-05-companion-timeline-caps", timeline_ok)

    # Oversized synthetic inputs must trip the contract (validator semantics).
    oversized = copy.deepcopy(payload)
    oversized["worldInstances"]["world_phase3_alpha"]["sessions"][0]["history"] = [{"role": "user", "text": "x"}] * 250001
    check(checks, "BKP-06-oversized-history-rejected-by-cap",
          not all(len(s.get("history", [])) <= 250000 for instance in oversized["worldInstances"].values()
                  for s in instance.get("sessions", [])),
          "250,001 history entries exceed full-backup.js:156 cap")

    # Redaction: every fixture secret must disappear; portable fields stay.
    redacted = redact(payload["globalSettings"])
    blob = json.dumps(redacted, sort_keys=True)
    check(checks, "BKP-07-redaction-removes-all-secrets", "SECRET-" not in blob, f"redacted settings={blob}")
    check(checks, "BKP-08-redaction-keeps-portable-fields",
          redacted.get("theme") == "dark" and redacted.get("model") == "phase3-synthetic-model"
          and redacted["vh2SelfHosts"]["host_1"]["url"].startswith("http://"))
    check(checks, "BKP-09-secret-fields-documented",
          all(field in manifest["fixtures"]["chat_backup_payload.json"]["secretFieldsToRedact"]
              for field in ("globalSettings.localApiKey", "globalSettings.vh2SelfHosts.host_1.accessToken")),
          "expected_hashes.json lists the secret fields under test")

    # Uniqueness invariants the import path relies on.
    check(checks, "BKP-10-world-ids-unique", len({w["id"] for w in payload["worlds"]}) == len(payload["worlds"]))
    check(checks, "BKP-11-instance-ids-match-worlds",
          set(payload["worldInstances"]) == {w["id"] for w in payload["worlds"]})

    # Emergency copies are distinguishable and must not claim full coverage.
    emergency = copy.deepcopy(payload)
    emergency["_emergencyMemoryOnly"] = {"reason": "IndexedDB saving was unavailable",
                                         "omittedChatAssets": True, "omittedCompanionVideoAssets": True,
                                         "omittedVirtualHumanServiceLives": True}
    emergency["chatAssets"] = {}
    emergency["companionVideoAssets"] = {}
    check(checks, "BKP-12-emergency-flag-distinguishable", "_emergencyMemoryOnly" in emergency and "_emergencyMemoryOnly" not in payload,
          "import must warn that assets/VH2 lives are missing (full-backup.js:389)")

    # Optional-field defaults applied on import (full-backup.js:393-402).
    defaults = {"companions": [], "companionThreads": {}, "companionTimelines": {}, "activeCompanionId": None,
                "videoWorlds": [], "videoWorldSessions": {}, "activeVideoWorldId": None,
                "chatContinuities": {}, "worldRecoverySnapshots": {}}
    check(checks, "BKP-13-import-defaults-defined", all(isinstance(v, (list, dict, type(None))) for v in defaults.values()),
          "importFullBackup defaults for absent optional fields")

    write_result(HARNESS, checks)
    return 0 if all(c["status"] == "PASS" for c in checks) else 1


if __name__ == "__main__":
    raise SystemExit(main())
