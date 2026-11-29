[CmdletBinding()]
param([ValidateSet('Inspect','Install','Remove')][string]$Action = 'Inspect')
$ErrorActionPreference = 'Stop'
$identityPath = Split-Path $PSScriptRoot -Parent
$state = Get-Content -Raw -LiteralPath (Join-Path $identityPath 'private/mkcert-state.json') | ConvertFrom-Json
$baseline = Get-Content -Raw -LiteralPath (Join-Path $identityPath 'private/mkcert-baseline.json') | ConvertFrom-Json
$userSid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
if ($state.UserSid -ne $userSid -or $baseline.UserSid -ne $userSid) { throw 'Must run as the original Windows user.' }
$caPath = Join-Path $state.LocalPath 'ca/rootCA.pem'
$ca = [Security.Cryptography.X509Certificates.X509Certificate2]::CreateFromPem([IO.File]::ReadAllText($caPath))
if ($ca.Thumbprint -ne $state.CaThumbprint -or
    [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($ca.RawData)) -ne $state.CaSha256 -or $ca.HasPrivateKey) {
  throw 'Public CA differs from the prepared fingerprint.'
}
if ($state.CaThumbprint -in $baseline.UserRoots) { throw 'Target existed before this test; review required.' }
$storePath = "Cert:\CurrentUser\Root\$($state.CaThumbprint)"
if ($Action -eq 'Install') {
  if ([DateTime]::Now -lt $ca.NotBefore -or [DateTime]::Now -ge $ca.NotAfter) { throw 'CA outside validity interval.' }
  if ((Get-FileHash -LiteralPath $state.Binary -Algorithm SHA256).Hash -ne $state.BinarySha256) { throw 'mkcert binary changed.' }
  $oldCaRoot = $env:CAROOT; $oldStores = $env:TRUST_STORES
  try {
    $env:CAROOT = Join-Path $state.LocalPath 'ca'; $env:TRUST_STORES = 'system'
    if (-not (Test-Path -LiteralPath $storePath)) {
      & $state.Binary -install
      if ($LASTEXITCODE -ne 0) { throw 'mkcert installation did not complete.' }
    }
  } finally { $env:CAROOT = $oldCaRoot; $env:TRUST_STORES = $oldStores }
  if (-not (Test-Path -LiteralPath $storePath)) { throw 'Current-user root import not confirmed.' }
}
if ($Action -eq 'Remove' -and (Test-Path -LiteralPath $storePath)) {
  # Exact fingerprint only, rather than mkcert's serial-number based uninstaller.
  & certutil.exe -user -delstore Root $state.CaThumbprint
  if ($LASTEXITCODE -ne 0 -or (Test-Path -LiteralPath $storePath)) { throw 'Removal not confirmed; use the visible user certificate manager.' }
}
$userRoots = @(Get-ChildItem Cert:\CurrentUser\Root | ForEach-Object Thumbprint | Sort-Object -Unique)
$machineRoots = @(Get-ChildItem Cert:\LocalMachine\Root | ForEach-Object Thumbprint | Sort-Object -Unique)
$added = @($userRoots | Where-Object { $_ -notin $baseline.UserRoots })
$removed = @($baseline.UserRoots | Where-Object { $_ -notin $userRoots })
$trusted = Test-Path -LiteralPath $storePath
$machineUnchanged = @(Compare-Object $baseline.MachineRoots $machineRoots).Count -eq 0
$record = [pscustomobject]@{ CheckedAt = [DateTime]::UtcNow.ToString('o'); Action = $Action;
  Thumbprint = $state.CaThumbprint; Sha256 = $state.CaSha256; Trusted = $trusted; Store = 'CurrentUser/Root';
  UserRootsAdded = $added; UserRootsRemoved = $removed; MachineRootSetUnchanged = $machineUnchanged;
  RollbackPending = $trusted -or $added.Count -ne 0 -or $removed.Count -ne 0 -or -not $machineUnchanged;
  BrowserVerified = $false; DatabaseChanges = $false }
[IO.File]::WriteAllText((Join-Path $identityPath 'evidence/mkcert-trust-status.json'), ($record | ConvertTo-Json -Depth 4))
$record | ConvertTo-Json -Depth 4
if (-not $machineUnchanged -or $removed.Count -ne 0 -or @($added | Where-Object { $_ -ne $state.CaThumbprint }).Count) {
  throw 'Unexpected trust-store changes; no other roots were modified by this script.'
}
