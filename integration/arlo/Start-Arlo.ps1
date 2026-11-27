param([switch]$Rollback, [switch]$ReloadConfig)
$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
$env:ALGOVERSE_PROJECT_ROOT = $projectRoot.Replace('\', '/')
$baseCompose = Join-Path $projectRoot '.poc/librechat/runtime/compose.yaml'
$overlayCompose = Join-Path $PSScriptRoot 'compose.yaml'
$dockerCommand = Get-Command docker -ErrorAction SilentlyContinue
$dockerExe = if ($dockerCommand) { $dockerCommand.Source } else { Join-Path $env:LOCALAPPDATA 'Programs/DockerDesktop/resources/bin/docker.exe' }
if (!(Test-Path -LiteralPath $dockerExe)) { throw 'Docker CLI unavailable. Start Docker Desktop first.' }
if (!(Test-Path -LiteralPath $baseCompose)) { throw 'The existing POC runtime is required. No database or secrets will be created automatically.' }
if (!$Rollback -and !(Test-Path -LiteralPath (Join-Path $PSScriptRoot 'shell/filter.conf'))) { throw 'Run node integration/arlo/build-navigation.mjs while the site is available.' }
$composeArgs = @('compose', '-f', $baseCompose)
if (!$Rollback) { $composeArgs += @('-f', $overlayCompose) }
& $dockerExe @composeArgs config --quiet
if ($LASTEXITCODE -ne 0) { throw 'Compose validation failed.' }
if ($Rollback) {
  # Stop only the gateway. Never remove a container's data volumes.
  & $dockerExe compose -f $baseCompose -f $overlayCompose stop arlo-gateway
  if ($LASTEXITCODE -ne 0) { throw 'Gateway stop failed.' }
}
& $dockerExe @composeArgs up -d
if ($LASTEXITCODE -ne 0) { throw 'Start failed. Existing volumes are preserved.' }
if ($ReloadConfig -and !$Rollback) {
  & $dockerExe @composeArgs restart api
  if ($LASTEXITCODE -ne 0) { throw 'Application reload failed. Existing volumes are preserved.' }
  $ready = $false
  $deadline = (Get-Date).AddSeconds(45)
  while ((Get-Date) -lt $deadline) {
    try { $health = Invoke-WebRequest -Uri 'http://127.0.0.1:3087/health' -UseBasicParsing -TimeoutSec 2; $ready = $health.StatusCode -eq 200 } catch { $ready = $false }
    if ($ready) { break }
    Start-Sleep -Milliseconds 500
  }
  if (!$ready) { throw 'Application health check timed out. Existing volumes are preserved.' }
  & $dockerExe @composeArgs restart arlo-gateway
  if ($LASTEXITCODE -ne 0) { throw 'Gateway reload failed. Existing volumes are preserved.' }
}
Write-Host $(if ($Rollback) { 'POC configuration restored at http://localhost:3087. To restore old AlgoVerse chat, set ALGOVERSE_ARLO_BACKEND=legacy and restart Next.' } else { 'Native Arlo: http://localhost:3088. AlgoVerse: http://127.0.0.1:3000/ai-tutor' })
