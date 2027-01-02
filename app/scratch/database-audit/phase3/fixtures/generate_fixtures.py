#!/usr/bin/env python3
"""Generate deterministic, synthetic Phase-3 fixtures. No productive data.

Run from app/:  python scratch/database-audit/phase3/fixtures/generate_fixtures.py
Writes only into this fixtures/ directory. Seed 42 everywhere, so the
expected_hashes.json manifest is reproducible byte-for-byte.

Shapes are grounded in the current code, not invented:
  * world definition:  worlds/bundled/*.horde_world  (_format=horde-world, _version=2)
  * world instance:    worlds/app/session-state.js defaults + full-backup.js
                       validateBackupData worldInstances rules (history, quests,
                       entityStates, playerStats/playerState, checkHistory)
  * chat backup:       infrastructure/transfer/full-backup.js inMemoryBackupPayload
                       (_format=horde-studio-backup, _version=1) and the secret
                       fields redacted by redactGlobalSettingsCredentials()
  * VH1 timelines:     virtual_humans/frontend/companion-storage.js caps
                       (sessions<=200, messages<=5000/session)
  * media:             virtual_humans/human-package.js storageEncode threshold
                       (data-URL strings >= 65536 chars become Blobs)
"""
import base64
import hashlib
import json
import random
from pathlib import Path

HERE = Path(__file__).resolve().parent
TEXT = "The market bell rings and Mara buys bread while rain falls on the cobbles. "
RNG = random.Random(42)


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False)


def sha256_hex(value):
    if isinstance(value, str):
        raw = value.encode("utf-8")
    else:
        raw = canonical(value).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def data_url(mime, raw):
    return f"data:{mime};base64," + base64.b64encode(raw).decode("ascii")


def write(name, value):
    path = HERE / name
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return path


def main():
    # --- world definition (horde-world v2, as shipped in worlds/bundled/) ---
    world_definition = {
        "_format": "horde-world",
        "_version": 2,
        "id": "world_phase3_alpha",
        "name": "Phase3 Synthetic Alpha",
        "description": "Synthetic acceptance fixture. No productive data.",
        "banner": "",
        "dmPrompt": "Narrate the market district.",
        "activePresetId": "preset_phase3_1",
        "model": "phase3-synthetic-model",
        "temp": 0.7,
        "maxTokens": 1024,
        "contextSize": 4096,
        "startLocationId": "room_market",
        "intro": "The market bell rings.",
        "locations": [
            {"id": "room_market", "name": "Market", "description": "Stalls and bells.",
             "exits": ["room_door"]},
            {"id": "room_door", "name": "Door Lane", "description": "A narrow lane.",
             "exits": ["room_market"]},
        ],
        "entities": [
            {"id": "npc_000001", "type": "npc", "name": "Mara", "location": "room_market"},
            {"id": "npc_000002", "type": "npc", "name": "Jonas", "location": "room_door"},
            {"id": "item_bread", "type": "item", "name": "Bread", "location": "room_market"},
        ],
        "lorebook": [{"id": "lore_1", "title": "Market Bell", "text": "The bell marks the hour."}],
        "authorNote": "Phase-3 fixture.",
        "hudConfig": {"stats": [{"id": "gold", "name": "Gold", "value": 12}]},
        "gameRules": {"modules": {"livingWorld": True, "relationships": True}},
        "mediaAssets": [],  # definition exports strip mediaAssets (worldRecordsForPersistence)
    }

    # --- world instance shard: one session covering every preservation domain ---
    entity_states = {}
    for i in range(1, 4):
        entity_states[f"npc_00000{i}"] = {
            "location": "room_market" if i != 2 else "room_door",
            "active": True,
            "goal": "find work" if i == 1 else "return home",
            "mood": i - 2,
            "observations": [
                {"id": f"obs_{i}_0", "text": TEXT + f"({i}:0)", "at": 0, "actor": "npc_000001"},
                {"id": f"obs_{i}_1", "text": TEXT + f"({i}:1)", "at": 1, "actor": "npc_000002"},
            ],
            "inventory": ["item_bread"] if i == 1 else [],
        }
    session = {
        "id": "sess_phase3_1",
        "name": "Phase3 Session 1",
        "activeSessionId": "sess_phase3_1",
        "turnCount": 3,
        "playerLocation": "room_market",
        "history": [
            {"id": "m0", "role": "user", "text": TEXT + "0", "sceneMemory": {"receiptId": "r0", "turn": 0}},
            {"id": "m1", "role": "dm", "text": TEXT + "1", "sceneMemory": {"receiptId": "r1", "turn": 1}},
            {"id": "m2", "role": "user", "text": TEXT + "2", "sceneMemory": {"receiptId": "r2", "turn": 2}},
        ],
        "entityStates": entity_states,
        # undirected pair, sorted ids (relationshipKey, worlds/app/society.js:1731)
        "npcRelationships": {"npc_000001|npc_000002": {"score": 3, "label": "acquaintance"}},
        "quests": [{
            "id": "quest_1", "title": "Buy bread", "description": "Mara needs bread.",
            "giver": "npc_000001", "status": "active", "completionNote": "",
            "objectives": [{"id": "obj_1", "text": "Visit the market", "type": "visit",
                           "target": "room_market", "expected": "1", "status": "active",
                           "required": 1, "current": 0}],
            "rewards": {"items": ["item_bread"], "stats": {}, "stat_changes": {}, "factionReputation": []},
            "rewardReceipt": "",
        }],
        "inventory": ["item_bread"],
        "ledger": "Bought bread for 1 gold.",
        "ledgerRevision": 1,
        "scheduledEvents": [{"id": "evt_1", "at": 600, "kind": "market_open", "text": "Market opens."}],
        "factions": [{"id": "faction_market", "name": "Market Guild", "reputation": 2}],
        "economy": {"currency": "gold", "markets": {"room_market": {"bread": 1}}},
        "livingWorldActivity": {"turn": 3, "events": 0, "goals": 0},
        "locationStates": {"room_market": {"visited": True}},
        "playerStats": {"gold": 11},
        "playerState": {"status": "active", "defeatCount": 0, "conditions": []},
        "checkHistory": [{"id": "chk_1", "turn": 1, "kind": "perception", "success": True}],
        "goals": [{"id": "goal_1", "label": "find work", "status": "planned", "stepIndex": 0, "steps": []}],
    }
    world_instance = {"sessions": [session], "activeSessionId": "sess_phase3_1"}

    # --- media: one small, one >64 KiB data-URL (storageEncode threshold) ---
    media_small = {"name": "small.png", "mime": "image/png", "dataUrl": data_url("image/png", b"phase3-synthetic-png-bytes")}
    large_raw = bytes((i * 31 + 7) % 256 for i in range(70_000))  # deterministic, not random noise
    media_large = {"name": "large.bin", "mime": "image/png",
                   "dataUrl": data_url("image/png", large_raw),
                   "decodedBytes": len(large_raw)}
    assert len(media_large["dataUrl"]) >= 65536, "large fixture must cross the storageEncode threshold"

    # --- full-backup payload (validateBackupData shape; secrets marked) ---
    backup_payload = {
        "_format": "horde-studio-backup",
        "_version": 1,
        "_exportedAt": "2027-01-01T00:00:00.000Z",
        "globalSettings": {
            "localApiKey": "SECRET-local-must-be-redacted",
            "embeddingApiKey": "SECRET-embedding-must-be-redacted",
            "localTtsApiKey": "SECRET-tts-must-be-redacted",
            "localImageApiKey": "SECRET-image-must-be-redacted",
            "labs": {"apiKey": "SECRET-labs-must-be-redacted", "enabled": True},
            "vh2SelfHosts": {"host_1": {"url": "http://127.0.0.1:43127", "accessToken": "SECRET-host-token"}},
            "theme": "dark", "model": "phase3-synthetic-model",  # portable, keep
        },
        "characters": [{"id": "char_1", "name": "Mara", "avatar": ""}],
        "chats": {"char_1": [{"id": "chat_1", "title": "Phase3 chat",
                              "messages": [{"role": "user", "content": TEXT + "0"},
                                           {"role": "assistant", "content": TEXT + "1"}]}]},
        "chatContinuities": {"char_1": {"records": [{"text": TEXT + "memory", "embedding": [0.1, 0.2, 0.3]}]}},
        "activeSessionId": "chat_1",
        "personas": [{"id": "persona_1", "name": "Player", "text": "Phase3 player.", "color": "#336699"}],
        "activePersonaId": "persona_1",
        "rooms": [{"id": "room_1", "name": "General", "topic": "Phase3"}],
        "theme": "dark",
        "systemPresets": [{"id": "preset_phase3_1", "name": "Phase3 preset", "data": {"temperature": 0.7}}],
        "regexScripts": [{"id": "regex_1", "name": "Phase3 regex", "find": "bell", "replace": "bell"}],
        "worlds": [world_definition],
        "worldInstances": {"world_phase3_alpha": world_instance},
        "worldRecoverySnapshots": {},
        "activeWorldId": "world_phase3_alpha",
        "videoWorlds": [], "videoWorldSessions": {}, "activeVideoWorldId": None,
        "companions": [{"id": "comp_1", "name": "Alex", "mood": "calm"}],
        "companionThreads": {},
        "companionTimelines": {"comp_1": {"activeSessionId": "ct_1", "sessions": [{
            "id": "ct_1", "name": "Phase3 timeline",
            "messages": [{"id": "cm0", "role": "user", "text": TEXT + "0"},
                         {"id": "cm1", "role": "assistant", "text": TEXT + "1"}],
            "runtime": {"memory": {"longTerm": [{"text": TEXT + "kept"}]}, "lifeEvents": []},
        }]}},
        "activeCompanionId": "comp_1",
    }
    # Secrets that must never survive redaction/export into the central store.
    secret_fields = ["globalSettings.localApiKey", "globalSettings.embeddingApiKey",
                     "globalSettings.localTtsApiKey", "globalSettings.localImageApiKey",
                     "globalSettings.labs.apiKey", "globalSettings.vh2SelfHosts.host_1.accessToken"]

    edge_cases = [
        {"id": "duplicate-world-id", "description": "Same world id, different definition: must conflict, not overwrite silently."},
        {"id": "stale-revision", "description": "Write with expected_revision < current: must be rejected, live data unchanged."},
        {"id": "unknown-delta-path", "description": "Delta path not in projection map: fall back to full rebuild, never silently drop."},
        {"id": "idempotency-same", "description": "Same command key + same fingerprint: return stored response, no second effect."},
        {"id": "idempotency-different", "description": "Same command key + different fingerprint: Conflict, no effect."},
        {"id": "unsafe-key", "description": "Keys __proto__/prototype/constructor in imported JSON: reject."},
        {"id": "non-finite-number", "description": "NaN/Infinity in canonical encode: reject (allow_nan=False)."},
        {"id": "wrong-format-version", "description": "_format/_version mismatch in backup or .liv_world: reject before touching live data."},
        {"id": "corrupt-gzip-shard", "description": "gzip-json-v1 shard that does not decompress/parse: reject, keep last good state."},
        {"id": "missing-media", "description": "Media manifest entry without bytes / hash mismatch: reject import."},
        {"id": "unknown-user-version", "description": "SQLite user_version not in known chain: refuse to open, preserve file."},
        {"id": "empty-delta", "description": "No-op commit: zero projection writes, revision still advances only if caller commits."},
        {"id": "unicode-and-empty", "description": "Unicode text, empty strings, empty arrays: round-trip exactly."},
    ]

    write("world_definition.json", world_definition)
    write("world_instance.json", world_instance)
    write("media_small.json", media_small)
    write("media_large.json", media_large)
    write("chat_backup_payload.json", backup_payload)
    write("edge_cases.json", edge_cases)

    def counts_for_backup(payload):
        return {
            "characters": len(payload.get("characters", [])),
            "personas": len(payload.get("personas", [])),
            "rooms": len(payload.get("rooms", [])),
            "systemPresets": len(payload.get("systemPresets", [])),
            "regexScripts": len(payload.get("regexScripts", [])),
            "worlds": len(payload.get("worlds", [])),
            "worldInstances": len(payload.get("worldInstances", {})),
            "chatSessions": sum(len(v) for v in payload.get("chats", {}).values()),
            "chatMessages": sum(len(s.get("messages", [])) for sessions in payload.get("chats", {}).values() for s in sessions),
            "companions": len(payload.get("companions", [])),
            "companionTimelineSessions": sum(len(s.get("sessions", [])) for s in payload.get("companionTimelines", {}).values()),
        }

    session_counts = {
        "history": len(session["history"]),
        "entityStates": len(session["entityStates"]),
        "observations": sum(len(st.get("observations", [])) for st in session["entityStates"].values()),
        "npcRelationships": len(session["npcRelationships"]),
        "quests": len(session["quests"]),
        "questObjectives": sum(len(q.get("objectives", [])) for q in session["quests"]),
        "goals": len(session["goals"]),
        "scheduledEvents": len(session["scheduledEvents"]),
        "factions": len(session["factions"]),
        "checkHistory": len(session["checkHistory"]),
        "inventory": len(session["inventory"]),
    }
    manifest = {
        "generatedBy": "fixtures/generate_fixtures.py",
        "seed": 42,
        "fixtures": {
            "world_definition.json": {"sha256": sha256_hex(world_definition), "id": world_definition["id"],
                                      "entities": len(world_definition["entities"]),
                                      "locations": len(world_definition["locations"])},
            "world_instance.json": {"sha256": sha256_hex(world_instance), **session_counts},
            "media_small.json": {"sha256": sha256_hex(media_small), "dataUrlLength": len(media_small["dataUrl"])},
            "media_large.json": {"sha256": sha256_hex(media_large), "dataUrlLength": len(media_large["dataUrl"]),
                                 "decodedBytes": media_large["decodedBytes"]},
            "chat_backup_payload.json": {"sha256": sha256_hex(backup_payload), "counts": counts_for_backup(backup_payload),
                                         "secretFieldsToRedact": secret_fields},
            "edge_cases.json": {"sha256": sha256_hex(edge_cases), "cases": len(edge_cases)},
        },
        "canonicalEncoding": "json.dumps(sort_keys=True, separators=(',',':'), allow_nan=False) (vh2_runtime.encode)",
    }
    write("expected_hashes.json", manifest)
    print("WROTE fixtures + expected_hashes.json")
    for name, info in manifest["fixtures"].items():
        print(f"  {name}: sha256={info['sha256'][:16]}...")


if __name__ == "__main__":
    main()
