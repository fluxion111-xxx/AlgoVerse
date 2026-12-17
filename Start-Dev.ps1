param([switch]$Check, [switch]$Stop)
$ErrorActionPreference = 'Stop'
& (Join-Path $PSScriptRoot 'scripts/windows/Start-Dev.ps1') @PSBoundParameters
exit $LASTEXITCODE
