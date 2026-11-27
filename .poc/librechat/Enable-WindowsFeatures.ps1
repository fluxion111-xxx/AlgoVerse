$ErrorActionPreference = 'Stop'
$pocStatus = Join-Path $PSScriptRoot 'windows-features.json'
try {
    $pocResults = @()
    foreach ($pocFeature in @('VirtualMachinePlatform', 'Microsoft-Windows-Subsystem-Linux')) {
        $pocResult = Enable-WindowsOptionalFeature -Online -FeatureName $pocFeature -All -NoRestart
        $pocState = Get-WindowsOptionalFeature -Online -FeatureName $pocFeature
        $pocResults += [pscustomobject]@{
            Feature = $pocFeature
            State = $pocState.State.ToString()
            RestartNeeded = $pocResult.RestartNeeded
        }
    }
    $pocResults | ConvertTo-Json | Set-Content -LiteralPath $pocStatus -Encoding utf8
} catch {
    [pscustomobject]@{ Error = $_.Exception.Message } | ConvertTo-Json | Set-Content -LiteralPath $pocStatus -Encoding utf8
    exit 1
}
