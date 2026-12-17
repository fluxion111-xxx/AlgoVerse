param([switch]$Check, [switch]$Stop)
$ErrorActionPreference = 'Stop'
if ($Check -and $Stop) { throw 'Choose Check or Stop, not both.' }
$nodeExe = (Get-Command node -ErrorAction Stop).Source
$projectRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
$devArgs = @((Join-Path $projectRoot 'scripts/dev-all.mjs'))
if ($Check) { $devArgs += '--check' }
if ($Stop) { $devArgs += '--stop' }
if (-not $Check -and -not $Stop) { $devArgs = @((Join-Path $projectRoot 'scripts/release/launch.mjs'), 'development') }
Push-Location -LiteralPath $projectRoot
try { & $nodeExe @devArgs; $devExit = $LASTEXITCODE }
finally { Pop-Location }
exit $devExit
