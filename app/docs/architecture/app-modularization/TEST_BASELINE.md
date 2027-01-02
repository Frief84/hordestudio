# Isolated test baseline

Baseline source: commit `3f92b1b8f5c2aa0e1bc85b988f2cbff0349201d6`, 12 December 2026. All runs used the `git archive` copy at `N:/Horde Studio/integration-temp/architecture-phase0-20261212-3f92b1b8/source` with separate `HORDE_CONFIG_DIR`; no productive profile or save. Local Node/Python, existing Playwright packages and installed Chrome were used with fixtures/mock providers. Logs and machine-readable reports remain in the isolated folder.

## Runner totals

| Command | Baseline result | Meaning |
|---|---:|---|
| `node scripts/check-engine.js` | 131/131 PASS | Offline Engine fixtures |
| `node scripts/check-worlds-browser.js` | 8/13 PASS | Five failures in the tracked baseline; Life Seed expectation corrected only in an isolated copy |
| `python scripts/check-vh2.py --browser --output <isolated>` | 85/87 PASS | VH2, Bridge, Multiplayer, portable fixtures and Browser |
| `python scripts/check-vh-ux.py --output <isolated>` | 13/13 PASS | Additional VH UX Browser cases |
| `python scripts/check-vh2-self-host.py` | FAIL | Repeated `/shutdown` ConnectionResetError |
| `node scripts/check-vh2-self-host-browser.js` | PASS | Self-Host Browser path |
| `python scripts/verify-portable-humans.py .` | PASS with `PYTHONUTF8=1` | Bundled Human catalog/assets in source copy |
| `python scripts/verify-portable-vh2.py . --node <local Node>` | PASS with `PYTHONUTF8=1` | VH2 dependency/timeline source check |
| `scripts/verify-portable-package.py <archive>` | Not run | No current built release ZIP in test copy |

An initial Browser run without `HORDE_BROWSER_EXECUTABLE` failed because Playwright Headless Shell was absent; the reported Browser results use installed Chrome. Initial `EPERM` sandbox attempts and Windows `cp1252` decoding failures were infrastructure issues; reruns with process approval and `PYTHONUTF8=1` succeeded where indicated.

## World Browser suites and Phase 0.2 repeat

| Suite / file | Original result | Current classification |
|---|---|---|
| `worlds_release_edge_browser_audit` / `scratch/worlds_release_edge_browser_audit.js` | FAIL | Unresolved; preserve exact signature |
| `world_scene_draft_browser_audit` / `scratch/world_scene_draft_browser_audit.js` | PASS | Regression reference |
| `world_hosted_replay_audit` / `scratch/world_hosted_replay_audit.js` | FAIL | Unresolved; preserve exact signature |
| `world_check_outcome_contract_browser_audit` / `scratch/world_check_outcome_contract_browser_audit.js` | FAIL | Unresolved; preserve exact signature |
| `worlds2_life_seed_fallback_browser_audit` / `scratch/worlds2_life_seed_fallback_browser_audit.js` | FAIL | Outdated removed-feature assertion; isolated revised focused run PASS; tracked test unchanged |
| `worlds2_resolve_first_browser_audit` / `scratch/worlds2_resolve_first_browser_audit.js` | PASS | Regression reference |
| `worlds2_provider_response_browser_audit` / `scratch/worlds2_provider_response_browser_audit.js` | PASS | Regression reference |
| `worlds2_narrated_check_browser_audit` / `scratch/worlds2_narrated_check_browser_audit.js` | PASS | Regression reference |
| `worlds2_receipt_boundary_browser_audit` / `scratch/worlds2_receipt_boundary_browser_audit.js` | PASS | Regression reference |
| `worlds2_atomic_turn_persistence_browser_audit` / `scratch/worlds2_atomic_turn_persistence_browser_audit.js` | PASS | Regression reference |
| `worlds2_dawn_wait_receipt_browser_audit` / `scratch/worlds2_dawn_wait_receipt_browser_audit.js` | PASS | Regression reference |
| `worlds2_turn_telemetry_browser_audit` / `scratch/worlds2_turn_telemetry_browser_audit.js` | PASS | Regression reference |
| `world_scene_draft_local_provider` / `scratch/world_scene_draft_browser_audit.js` | FAIL | Unresolved; preserve exact signature |

Four original failures remain unresolved: edge narration expected Mara but received “Mara and Ada wait beside you.” (`scratch/worlds_release_edge_browser_audit.js:124`); hosted replay expected `tool_call` but received `undefined` (`scratch/world_hosted_replay_audit.js:48`); a pending check lost its typed outcome contract (`scratch/world_check_outcome_contract_browser_audit.js:18`); local scene-draft invalid correction made 7 calls instead of 6 (`scratch/world_scene_draft_browser_audit.js:224`). Each reproduced its original signature in a focused retry. The original Life Seed test timed out waiting for removed `#sz-life-seed-enabled`; an isolated test-copy revision asserts absence, no provider call and authored relationship preservation, and passes in a focused run. The full 13-suite gate was rerun on the isolated HEAD source copy with the test-copy revision and existing Playwright/Chrome: **9/13 passed**. The tracked test file was restored unchanged after the user limited this task to documentation. The four remaining failures retained the same signatures. Log: `N:/Horde Studio/integration-temp/architecture-phase0-20261212-3f92b1b8/worlds-phase02.log`. A first repeat attempt without `NODE_PATH` failed to load existing Playwright; this was an infrastructure setup issue, not a product result.

## VH2/Bridge/portable suite details

The following are the original individual statuses within the 85/87 aggregate. A passing row is one isolated fixture run; it is a regression reference, not proof of unrelated product behavior.

| Suite / test file | Domain | Original result |
|---|---|---|
| `runtime_discovery` / `scratch/test_runtime_audit.py` | VH2 Runtime/Service | PASS |
| `engine` / `scripts/check-engine.js` | VH2 Runtime/Service | PASS |
| `multiweek` / `scratch/vh2_multiweek_acceptance.js` | VH2 Runtime/Service | PASS |
| `network_multiweek` / `scratch/vh2_network_multiweek_audit.js` | Bridge/Backend | PASS |
| `conversations` / `scratch/vh2_conversations_audit.py` | VH2 Runtime/Service | PASS |
| `saved_gallery` / `scratch/vh_saved_gallery_audit.py` | VH2 Runtime/Service | PASS |
| `weather_context` / `scratch/vh2_weather_context_audit.py` | VH2 Runtime/Service | PASS |
| `participant_setup` / `scratch/vh2_participant_setup_audit.py` | VH2 Runtime/Service | PASS |
| `age` / `scratch/vh2_age_audit.py` | VH2 Runtime/Service | PASS |
| `world_pack_builder` / `scratch/vh_world_pack_builder_audit.py` | VH2 Runtime/Service | PASS |
| `institution_setup` / `scratch/vh2_institution_setup_audit.py` | VH2 Runtime/Service | PASS |
| `geography_service` / `scratch/vh2_geography_service_audit.py` | VH2 Runtime/Service | PASS |
| `location_overlay` / `scratch/vh2_location_overlay_audit.py` | VH2 Runtime/Service | PASS |
| `coordinate_edit` / `scratch/vh2_coordinate_edit_audit.py` | VH2 Runtime/Service | PASS |
| `authored_context` / `scratch/vh2_authored_context_audit.py` | VH2 Runtime/Service | PASS |
| `dialogue_context` / `scratch/vh2_dialogue_context_audit.py` | VH2 Runtime/Service | PASS |
| `dialogue_worker_diagnostic` / `scratch/vh2_dialogue_worker_diagnostic_audit.py` | VH2 Runtime/Service | PASS |
| `authored_profile_contract` / `scratch/vh_authored_profile_contract_audit.js` | VH2 Runtime/Service | PASS |
| `personal_calendar` / `scratch/vh2_personal_calendar_audit.py` | VH2 Runtime/Service | PASS |
| `life_adviser` / `scratch/vh2_life_adviser_audit.py` | VH2 Runtime/Service | PASS |
| `story_service` / `scratch/vh2_story_service_audit.py` | VH2 Runtime/Service | PASS |
| `complete_builder` / `scratch/vh2_complete_builder_audit.py` | VH2 Runtime/Service | PASS |
| `compatibility` / `scratch/vh2_compatibility_audit.py` | VH2 Runtime/Service | PASS |
| `social_awareness` / `scratch/vh2_social_awareness_audit.py` | VH2 Runtime/Service | PASS |
| `social_worker` / `scratch/vh2_social_worker_audit.py` | VH2 Runtime/Service | PASS |
| `weather` / `scratch/vh2_weather_audit.py` | VH2 Runtime/Service | PASS |
| `calls` / `scratch/vh2_calls_audit.py` | VH2 Runtime/Service | PASS |
| `starter_social` / `scratch/vh2_starter_social_audit.py` | VH2 Runtime/Service | PASS |
| `foundation` / `scratch/vh2_foundation_audit.py` | VH2 Runtime/Service | PASS |
| `migration` / `scratch/vh2_migration_audit.py` | VH2 Runtime/Service | PASS |
| `horde_integration` / `scratch/vh2_horde_integration_audit.py` | Bridge/Backend | PASS |
| `dialogue` / `scratch/vh2_dialogue_audit.py` | VH2 Runtime/Service | PASS |
| `conversation_quality` / `scratch/vh2_conversation_quality_audit.py` | VH2 Runtime/Service | PASS |
| `texting` / `scratch/vh2_texting_audit.py` | VH2 Runtime/Service | PASS |
| `provider` / `scratch/vh2_provider_audit.py` | VH2 Runtime/Service | PASS |
| `communication` / `scratch/vh2_communication_audit.py` | VH2 Runtime/Service | PASS |
| `memory` / `scratch/vh2_memory_audit.py` | VH2 Runtime/Service | PASS |
| `media` / `scratch/vh2_media_audit.py` | VH2 Runtime/Service | PASS |
| `transcript` / `scratch/vh2_transcript_audit.py` | VH2 Runtime/Service | PASS |
| `outing_service` / `scratch/vh2_outing_service_audit.py` | VH2 Runtime/Service | PASS |
| `social` / `scratch/vh2_social_audit.py` | VH2 Runtime/Service | PASS |
| `presence_service` / `scratch/vh2_presence_service_audit.py` | VH2 Runtime/Service | PASS |
| `plans_service` / `scratch/vh2_plans_service_audit.py` | VH2 Runtime/Service | PASS |
| `agency_service` / `scratch/vh2_agency_service_audit.py` | VH2 Runtime/Service | PASS |
| `library` / `scratch/vh2_library_audit.py` | VH2 Runtime/Service | PASS |
| `backup` / `scratch/vh2_backup_audit.py` | VH2 Runtime/Service | PASS |
| `npc_service` / `scratch/vh2_npc_service_audit.py` | VH2 Runtime/Service | PASS |
| `population_service` / `scratch/vh2_population_service_audit.py` | VH2 Runtime/Service | PASS |
| `people_service` / `scratch/vh2_people_service_audit.py` | VH2 Runtime/Service | PASS |
| `relationship_lifecycle` / `scratch/vh2_relationship_lifecycle_audit.py` | VH2 Runtime/Service | PASS |
| `gifts` / `scratch/vh2_gifts_audit.py` | VH2 Runtime/Service | PASS |
| `travel_service` / `scratch/vh2_travel_service_audit.py` | VH2 Runtime/Service | PASS |
| `ecosystem` / `scratch/vh2_ecosystem_audit.py` | VH2 Runtime/Service | PASS |
| `workers` / `scratch/vh2_workers_audit.py` | VH2 Runtime/Service | PASS |
| `lifestyle` / `scratch/vh2_lifestyle_audit.py` | VH2 Runtime/Service | PASS |
| `extended_travel` / `scratch/vh2_extended_travel_audit.py` | VH2 Runtime/Service | PASS |
| `reference_studies` / `scratch/vh2_reference_studies_audit.py` | VH2 Runtime/Service | PASS |
| `calendar` / `scratch/vh2_calendar_audit.py` | VH2 Runtime/Service | PASS |
| `player` / `scratch/vh2_player_audit.py` | VH2 Runtime/Service | PASS |
| `history` / `scratch/vh2_history_audit.py` | VH2 Runtime/Service | PASS |
| `delivery_gaps` / `scratch/vh2_delivery_gaps_audit.py` | VH2 Runtime/Service | PASS |
| `realtime` / `scratch/vh2_realtime_audit.py` | VH2 Runtime/Service | PASS |
| `live_clock` / `scratch/vh2_live_clock_audit.py` | VH2 Runtime/Service | PASS |
| `live_data` / `scratch/vh2_live_data_audit.py` | VH2 Runtime/Service | PASS |
| `expression_matrix` / `scratch/vh2_expression_matrix_audit.py` | VH2 Runtime/Service | PASS |
| `flights` / `scratch/vh2_flights_audit.py` | VH2 Runtime/Service | PASS |
| `feed_discovery` / `scratch/vh2_feed_discovery_audit.py` | VH2 Runtime/Service | PASS |
| `open_airports` / `scratch/vh2_open_airports_audit.py` | VH2 Runtime/Service | PASS |
| `flow_overhaul` / `scratch/vh2_flow_overhaul_audit.py` | VH2 Runtime/Service | PASS |
| `vh_release_durability_audit` / `scratch/vh_release_durability_audit.py` | VH2 Runtime/Service | PASS |
| `vh_release_generation_audit` / `scratch/vh_release_generation_audit.py` | VH2 Runtime/Service | PASS |
| `bridge_release_audit` / `scratch/bridge_release_audit.py` | Bridge/Backend | PASS |
| `multiplayer_runtime_audit` / `scratch/multiplayer_runtime_audit.py` | VH2 Runtime/Service | PASS |
| `multiplayer_integrated_ui_audit` / `scratch/multiplayer_integrated_ui_audit.py` | VH2 Runtime/Service | PASS |
| `mcp_bridge_audit` / `scratch/mcp_bridge_audit.py` | Bridge/Backend | PASS |
| `bridge_tls_audit` / `scratch/bridge_tls_audit.py` | Bridge/Backend | PASS |
| `test_stage_node_runtimes` / `scratch/test_stage_node_runtimes.py` | VH2 Runtime/Service | PASS |
| `portable_release_audit` / `scratch/portable_release_audit.py` | Portable/package | PASS |
| `relay_runtime` / `scratch/relay_runtime_audit.js` | VH2 Runtime/Service | PASS |
| `vh_release_remote_persona_browser` / `scratch/vh_release_remote_persona_browser_audit.js` | Browser/VH2 | PASS |
| `human_package_browser` / `scratch/human_package_browser_audit.js` | Browser/VH2 | PASS |
| `social_profile_browser` / `scratch/vh_social_profile_browser_audit.js` | Browser/VH2 | PASS |
| `conversations_export_browser` / `scratch/vh_conversations_export_browser_audit.js` | Browser/VH2 | FAIL |
| `horde_browser` / `scratch/vh2_horde_browser_audit.js` | Browser/VH2 | FAIL |
| `workspace_browser` / `scratch/vh_ux_browser_audit.js` | Browser/VH2 | PASS |
| `master_browser` / `scratch/vh_master_ux_audit.js` | Browser/VH2 | PASS |
| `guided_setup_browser` / `scratch/vh_guided_setup_audit.js` | Browser/VH2 | PASS |

The two failures were `conversations_export_browser`: `page.waitForFunction` timed out after 20 seconds (`scratch/vh_conversations_export_browser_audit.js:25`), twice with the same signature; and `horde_browser`: `scratch/vh2_horde_browser_audit.js` exceeded the 600-second runner limit once. Root causes remain open.

## VH UX suites

| Suite / file | Original result |
|---|---|
| `vh_creation_journey_browser_audit` / `scratch/vh_creation_journey_browser_audit.js` | PASS |
| `vh2_chat_experience_browser_audit` / `scratch/vh2_chat_experience_browser_audit.js` | PASS |
| `vh_accessibility_browser_audit` / `scratch/vh_accessibility_browser_audit.js` | PASS |
| `vh_page_builder_browser_audit` / `scratch/vh_page_builder_browser_audit.js` | PASS |
| `vh_ai_builder_stress_audit` / `scratch/vh_ai_builder_stress_audit.js` | PASS |
| `vh_opening_message_audit` / `scratch/vh_opening_message_audit.js` | PASS |
| `vh_mind_architecture_audit` / `scratch/vh_mind_architecture_audit.js` | PASS |
| `vh_embodiment_access_audit` / `scratch/vh_embodiment_access_audit.js` | PASS |
| `vh_cognition_architecture_audit` / `scratch/vh_cognition_architecture_audit.js` | PASS |
| `vh_partial_builder_browser_audit` / `scratch/vh_partial_builder_browser_audit.js` | PASS |
| `vh_save_paths_audit` / `scratch/vh_save_paths_audit.js` | PASS |
| `vh_feedback_lifecycle_browser` / `scratch/vh_feedback_lifecycle_browser.js` | PASS |
| `vh2_budget_browser_audit` / `scratch/vh2_budget_browser_audit.js` | PASS |

## Self-Host and remaining gates

`scripts/check-vh2-self-host.py` failed twice with `ConnectionResetError`/WinError 10054 while expecting a 404 for `/shutdown` (`:133`). The separate Self-Host Browser gate passed. Source inspection suggests the private remote shutdown route may be serviced contrary to the test expectation (`horde_mcp_bridge.py:4789-4800`); root cause still needs targeted diagnosis. Portable fixture tests passed, but no current release ZIP was built or verified. The `TEST_CATALOG.csv` lists 546 script/audit files and individual execution status; 234 were not run individually. Full manual product use, real model quality and productive data roundtrips were not claimed. See `FUNCTIONAL_BASELINE.md` and `BASELINE_FAILURE_CLASSIFICATION.md`.
