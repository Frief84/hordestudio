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
    'living_world_repair_unit_20261112',
    'living_worlds_gameplay_repair_20261113/p1_regression',
    'living_worlds_gameplay_repair_20261113/inventory_identity_regression',
    'living_worlds_gameplay_repair_20261113/container_intent_regression',
    'living_worlds_gameplay_repair_20261113/object_engine_audit'
)
$results = @()
foreach ($name in $names) {
    $file = Join-Path $root "scratch/$name.js"
    $started = Get-Date
    $output = & node $file 2>&1 | Out-String
    $status = $LASTEXITCODE
    $duration = [int]((Get-Date) - $started).TotalMilliseconds
    $log = Join-Path $PSScriptRoot (($name -replace '/', '_') + '.log')
    Set-Content -LiteralPath $log -Value $output -Encoding UTF8
    $results += [pscustomobject]@{
        name = $name
        exitCode = $status
        durationMs = $duration
        log = $log
    }
    Write-Output "$name $(if ($status -eq 0) { 'PASS' } else { 'FAIL' })"
}
$results | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $PSScriptRoot 'regression_results.json') -Encoding UTF8
if ($results.Where({ $_.exitCode -ne 0 }).Count) { exit 1 }
