# Functional reference scenarios

These are reproducible acceptance scenarios, not a claim that every product path was manually exercised. `A` = automated fixture coverage, `F` = a fixture failed, `O` = open/manual coverage missing. A green Engine test alone does not establish a complete Browser path. Details and exact failure signatures: `TEST_BASELINE.md`, `BASELINE_FAILURE_CLASSIFICATION.md`. For later manual checks, use an isolated Browser profile and fixture copy, capture starting/final snapshots and console/network logs, and compare receipts/state differences rather than exact model prose.

| Domain / scenario | Reproducible action and acceptance criterion | Phase 0 evidence |
|---|---|---|
| Core boot, initialization, existing data | Open fixture profile, visit main views, reload; IDs/views stable with no JS error | O; Browser suites exercise boot indirectly |
| Core navigation, settings, offline Bridge | Switch views, save settings, disable Bridge, restart; bounded initialization and clear error | O |
| Update and portable startup | Start newly unpacked test package; inspect update detection and script loading | O; synthetic portable fixture only |
| Characters CRUD/import/export | Create/edit/delete fixture character and export roundtrip; IDs/assets/lore consistent | O |
| Chat create/continue/edit/reroll/abort | Fixture provider; exactly one message or reroll, no half-save after abort, consistent reload | O |
| Group Chat/personas/rooms/lorebooks | Start multi-character room with persona; context/participants persist after reload | O |
| Chat memory/context/model/media | Switch provider, attach asset, verify context and exported/reloaded references | O; partial Engine fixtures only |
| World create/edit/load/Map | Edit fixture location/connection, export and reload; IDs/rules stable | O |
| World Architect/Calibration | Build/calibrate fixture; checkpoint, report and draft agree | O; selected audits in VH2 gate |
| World timeline/new/resume/action | Snapshot before Turn; compare receipt/version and timeline after reload | A/F; original Worlds Browser gate 8/13 |
| NPC autonomy/companions/carry | Deterministic NPC fixture; check intent, position and relationship after Turn | A/F; edge audit failed |
| Travel/pathfinding/doors/keys | Allowed and blocked routes; no forbidden move and receipt explains rule | Partial A; manual matrix O |
| Inventory/RPG/combat/check/quest | Legal/illegal actions; effect only after confirmed Turn | A/F; typed-outcome audit failed |
| Time/weather/economy/factions | Advance time/background tick; compare state and NPC/faction receipt | Partial A |
| World Agent/narration/replay/rewind | Semantic receipt/narration; replay/reload without duplicate effect | F; hosted-replay audit failed |
| World Abort/commit failure/recovery | Abort before commit; inject quota/version/file-mirror failure; no ambiguous published version | Partial A; mirror injection O |
| Human create/edit/Library/Studio | Edit Human fixture; Library/Studio reload without loss | O; VH Browser audits separate |
| Human conversation/runtime/autonomy/timeline/memory | Fixture provider/clock; one conversation/tick event and stable reload | Partial A; VH2 suites |
| Human photo/audio/TTS/calls/social feed | Generate/abort fixture media; verify refs, call end and feed after reload | Partial A; VH2 suites |
| Human import/export/backup/VH2 Backend | Roundtrip package in isolated DB and restart service; IDs/assets match | Partial A; VH2 suites |
| IDB/LocalStorage/SessionStorage/World legacy | Compare snapshots, migration and reload without format change | Partial A; productive roundtrip O |
| `.liv_world`/backups/media | Mirror/restore fixture into empty profile; compare hashes/references | Partial A; mirror injection O |
| Tabs/quota/save errors/abort | Two isolated fixture tabs; inject conflict/quota and verify version/recovery | Partial A; full Browser case O |

Before migration of a product path, run or explicitly retain its open scenario as a package acceptance condition. An isolated revised Life Seed audit passes the requested removed-feature behavior; the tracked test and its original baseline remain unchanged. Other red World signatures remain classified separately.
