param([switch]$Check, [switch]$Stop)
$ErrorActionPreference = 'Stop'
if ($Check -and $Stop) { throw 'Choose Check or Stop, not both.' }
$nodeExe = (Get-Command node -ErrorAction Stop).Source
$devArgs = @((Join-Path $PSScriptRoot 'scripts/dev-all.mjs'))
if ($Check) { $devArgs += '--check' }
if ($Stop) { $devArgs += '--stop' }
if (-not $Check -and -not $Stop) { $devArgs = @((Join-Path $PSScriptRoot 'scripts/release/launch.mjs'), 'development') }
Push-Location -LiteralPath $PSScriptRoot
try { & $nodeExe @devArgs; $devExit = $LASTEXITCODE }
finally { Pop-Location }
exit $devExit
