[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$profilePath = Join-Path $PSScriptRoot 'private/chrome-p2a'
$candidates = @(
  (Join-Path $env:ProgramFiles 'Google/Chrome/Application/chrome.exe'),
  (Join-Path ${env:ProgramFiles(x86)} 'Google/Chrome/Application/chrome.exe'),
  (Join-Path $env:LOCALAPPDATA 'Google/Chrome/Application/chrome.exe')
)
$chromePath = $candidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (-not $chromePath) { throw 'Chrome was not found in the standard installation directories.' }
if (-not (Test-Path -LiteralPath 'Cert:\CurrentUser\Root\8706E08DE1FF9467EDE621D7C994BC9BAE9530F1')) {
  throw 'P2-A CA is not trusted by this Windows user. Review Manage-LocalTrust.ps1 first.'
}
# This persistent, dedicated profile has no certificate-error or remote-debug flags.
# It is intentionally visible so the user can complete the acceptance workflow.
Start-Process -FilePath $chromePath -ArgumentList @(
  ('--user-data-dir="' + $profilePath + '"'),
  '--no-first-run', '--no-default-browser-check',
  'https://app.p2a.localhost:3443',
  'https://chat.p2a.localhost:3443/login',
  'https://chat.p2a.localhost:3443/p2a-check/'
)
