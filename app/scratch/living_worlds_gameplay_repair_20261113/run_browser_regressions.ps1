$ErrorActionPreference = 'Continue'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$env:HORDE_BROWSER_EXECUTABLE = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
$env:HORDE_AUDIT_OUTPUT_DIR = $PSScriptRoot
$names = @(
    'world_resolved_intent_browser_audit',
    'worlds2_persistence_browser_audit',
    'worlds2_atomic_turn_persistence_browser_audit',
    'worlds2_negated_movement_receipt_browser_audit',
    'world_npc_goal_tick_browser_audit',
    'world_npc_reactions_browser_audit',
    'world_npc_free_goal_browser_audit',
    'world_linked_chain_browser_audit'
)
$results = @()
foreach ($name in $names) {
    $started = Get-Date
    $output = & node (Join-Path $root "scratch/$name.js") 2>&1 | Out-String
    $status = $LASTEXITCODE
    $log = Join-Path $PSScriptRoot ($name + '.log')
    Set-Content -LiteralPath $log -Value $output -Encoding UTF8
    $results += [pscustomobject]@{
        name = $name
        exitCode = $status
        durationMs = [int]((Get-Date) - $started).TotalMilliseconds
        log = $log
    }
    Write-Output "$name $(if ($status -eq 0) { 'PASS' } else { 'FAIL' })"
}
$results | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $PSScriptRoot 'browser_regression_results.json') -Encoding UTF8
if ($results.Where({ $_.exitCode -ne 0 }).Count) { exit 1 }
