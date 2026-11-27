$ErrorActionPreference = 'Stop'
$pocLog = Join-Path $PSScriptRoot 'wsl-install.log'
try {
    & "$env:SystemRoot\System32\wsl.exe" --install --no-distribution --no-launch *> $pocLog
    $pocExit = $LASTEXITCODE
    Add-Content -LiteralPath $pocLog -Value "WSL_INSTALL_EXIT_CODE=$pocExit" -Encoding utf8
    exit $pocExit
} catch {
    $_.Exception.Message | Add-Content -LiteralPath $pocLog -Encoding utf8
    exit 1
}
