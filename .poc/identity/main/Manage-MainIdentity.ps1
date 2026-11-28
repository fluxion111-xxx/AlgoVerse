param([ValidateSet('Start','Rollback','Status')][string]$Action = 'Status')
$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../..'))
Push-Location -LiteralPath $projectRoot
function Invoke-DockerChecked([string[]]$DockerArguments) {
  & docker @DockerArguments
  if ($LASTEXITCODE -ne 0) { throw 'The isolated Docker operation failed.' }
}
try {
  if ($Action -eq 'Status') {
    Invoke-DockerChecked @('ps','--filter','name=algoverse-identity-p2a','--format','table {{.Names}}\t{{.Status}}\t{{.Ports}}')
    exit
  }
  if ($Action -eq 'Start') {
    & node .poc/identity/main/prepare.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Existing isolated configuration could not be prepared.' }
    Invoke-DockerChecked @('compose','-f','.poc/identity/compose.yaml','-f','.poc/identity/compose.main.yaml','config','--quiet')
    Invoke-DockerChecked @('compose','-f','.poc/identity/compose.yaml','-f','.poc/identity/compose.main.yaml','build','app')
  }
  Invoke-DockerChecked @('cp','.poc/identity/main/configure-keycloak.sh','algoverse-identity-p2a-keycloak-1:/tmp/p2a-main-configure.sh')
  $configureMode = if ($Action -eq 'Start') { 'apply' } else { 'rollback' }
  Invoke-DockerChecked @('exec','algoverse-identity-p2a-keycloak-1','sh','/tmp/p2a-main-configure.sh',$configureMode)
  if ($Action -eq 'Start') {
    Invoke-DockerChecked @('compose','-f','.poc/identity/compose.yaml','-f','.poc/identity/compose.main.yaml','up','-d','--no-deps','app','librechat','gateway')
  } else {
    Invoke-DockerChecked @('compose','-f','.poc/identity/compose.yaml','up','-d','--no-deps','app','librechat','gateway')
  }
} finally { Pop-Location }
