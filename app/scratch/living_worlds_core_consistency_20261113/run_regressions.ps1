$ErrorActionPreference = 'Continue'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$names = @(
    'world_resolved_intent_contract_audit',
    'world_intent_reliability_audit',
    'world_linked_execution_audit',
    'world_linked_contract_audit',
    'world_linked_hardening_audit',
    'worlds2_stacked_inventory_regression',
    'worlds2_inventory_consequence_regression',
    'world_physical_reachability_audit',
    'world_npc_goal_actions_audit',
    'world_npc_goal_progress_audit',
    'movement_ledger_stress_test',
    'world_turn_context_audit',
    'world_long_memory_audit',
    'world_general_turn_matrix_audit',
    'world_generalized_response_audit',
    'world_transaction_feedback_audit',
    'world_turn_transaction_audit',
    'world_action_resolution_audit',
    'world_scene_draft_audit',
    'world_scene_items_audit',
    'world_session_boundary_audit',
    'world_speech_contract_regression',
    'world_communication_audit',
    'world_direct_move_contract_regression',
    'world_urgent_deadline_regression',
    'worlds2_check_transaction_regression',
    'worlds2_escort_handoff_regression',
    'worlds2_route_escort_regression',
    'living_worlds_gameplay_repair_20261113/p1_regression',
    'living_worlds_gameplay_repair_20261113/inventory_identity_regression',
    'living_worlds_gameplay_repair_20261113/container_intent_regression',
    'living_worlds_gameplay_repair_20261113/object_engine_audit',
    'living_worlds_core_consistency_20261113/core_consistency_regression',
    'living_worlds_core_consistency_20261113/context_budget_regression'
)
$results = @()
foreach ($name in $names) {
    $started = Get-Date
    $output = & node (Join-Path $root "scratch/$name.js") 2>&1 | Out-String
    $code = $LASTEXITCODE
    $log = Join-Path $PSScriptRoot (($name -replace '/', '_') + '.log')
    Set-Content -LiteralPath $log -Value $output -Encoding UTF8
    $results += [pscustomobject]@{
        name = $name
        exitCode = $code
        durationMs = [int]((Get-Date) - $started).TotalMilliseconds
        log = $log
    }
    Write-Output "$name $(if ($code -eq 0) { 'PASS' } else { 'FAIL' })"
}
$results | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $PSScriptRoot 'regression_results.json') -Encoding UTF8
if ($results.Where({ $_.exitCode -ne 0 }).Count) { exit 1 }
