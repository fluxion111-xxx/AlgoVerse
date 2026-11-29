[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$identityPath = Split-Path $PSScriptRoot -Parent
$localPath = Join-Path $env:LOCALAPPDATA 'AlgoVerse/P2A-mkcert'
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User
$allowed = @($sid, [Security.Principal.SecurityIdentifier]::new('S-1-5-32-544'),
  [Security.Principal.SecurityIdentifier]::new('S-1-5-18'))

function Protect-Directory([string]$path) {
  $item = Get-Item -LiteralPath $path
  if (-not $item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    throw 'Expected a real local directory.'
  }
  $acl = [Security.AccessControl.DirectorySecurity]::new()
  $acl.SetAccessRuleProtection($true, $false)
  foreach ($principal in $allowed) {
    $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($principal,
      [Security.AccessControl.FileSystemRights]::FullControl,
      [Security.AccessControl.InheritanceFlags]'ContainerInherit,ObjectInherit',
      [Security.AccessControl.PropagationFlags]::None, [Security.AccessControl.AccessControlType]::Allow))
  }
  [IO.FileSystemAclExtensions]::SetAccessControl($item, $acl)
}

# Files outside the workspace contain the signing key. Only this project-specific
# subtree is created/protected. No existing user files are moved or deleted.
$vendorPath = Join-Path $env:LOCALAPPDATA 'AlgoVerse'
if (-not (Test-Path -LiteralPath $vendorPath)) { $null = New-Item -ItemType Directory -Path $vendorPath }
if ((Get-Item -LiteralPath $vendorPath).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Unexpected linked parent.' }
foreach ($path in @($localPath, (Join-Path $localPath 'tools'), (Join-Path $localPath 'ca'), (Join-Path $localPath 'edge'))) {
  if (-not (Test-Path -LiteralPath $path)) { $null = New-Item -ItemType Directory -Path $path }
  Protect-Directory $path
}

$baselinePath = Join-Path $identityPath 'private/mkcert-baseline.json'
if (-not (Test-Path -LiteralPath $baselinePath)) {
  if (Test-Path 'Cert:\CurrentUser\Root\8706E08DE1FF9467EDE621D7C994BC9BAE9530F1') { throw 'Old P2-A CA is still installed.' }
  $services = @(docker inspect algoverse-identity-p2a-app-1 algoverse-identity-p2a-keycloak-1 algoverse-identity-p2a-librechat-1 algoverse-identity-p2a-postgres-1 algoverse-identity-p2a-mongodb-1 algoverse-identity-p2a-gateway-1 algoverse-librechat-poc-api-1 --format '{{.Name}}|{{.State.Status}}|{{.State.StartedAt}}|{{.RestartCount}}')
  if ($LASTEXITCODE -ne 0) { throw 'Cannot snapshot existing services.' }
  $baseline = [pscustomobject]@{ RecordedAt = [DateTime]::UtcNow.ToString('o'); UserSid = $sid.Value;
    UserRoots = @(Get-ChildItem Cert:\CurrentUser\Root | ForEach-Object Thumbprint | Sort-Object -Unique);
    MachineRoots = @(Get-ChildItem Cert:\LocalMachine\Root | ForEach-Object Thumbprint | Sort-Object -Unique);
    Services = $services }
  [IO.File]::WriteAllText($baselinePath, ($baseline | ConvertTo-Json -Depth 4))
} else {
  $baseline = Get-Content -Raw -LiteralPath $baselinePath | ConvertFrom-Json
  if ($baseline.UserSid -ne $sid.Value) { throw 'Baseline belongs to another Windows user.' }
}

$binary = Join-Path $localPath 'tools/mkcert-v1.4.4-windows-amd64.exe'
$download = 'https://github.com/FiloSottile/mkcert/releases/download/v1.4.4/mkcert-v1.4.4-windows-amd64.exe'
# Corroborated by ScoopInstaller/Extras bucket/mkcert.json; not a publisher signature.
$expectedHash = 'D2660B50A9ED59EADA480750561C96ABC2ED4C9A38C6A24D93E30E0977631398'
if (-not (Test-Path -LiteralPath $binary)) { Invoke-WebRequest -Uri $download -OutFile $binary -TimeoutSec 45 }
if ((Get-Item -LiteralPath $binary).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Linked binary rejected.' }
$actualHash = (Get-FileHash -LiteralPath $binary -Algorithm SHA256).Hash
if ($actualHash -ne $expectedHash) { throw 'Downloaded executable hash does not match reviewed v1.4.4.' }
$version = (& $binary -version | Out-String).Trim()
if ($LASTEXITCODE -ne 0 -or $version -ne 'v1.4.4') { throw 'Unexpected mkcert version.' }

$oldCaRoot = $env:CAROOT
$oldStores = $env:TRUST_STORES
try {
  $env:CAROOT = Join-Path $localPath 'ca'
  $env:TRUST_STORES = 'system'
  $leafPath = Join-Path $localPath 'edge/server.pem'
  $keyPath = Join-Path $localPath 'edge/server-key.pem'
  if ((Test-Path -LiteralPath $leafPath) -ne (Test-Path -LiteralPath $keyPath)) { throw 'Incomplete leaf material; review required.' }
  if (-not (Test-Path -LiteralPath $leafPath)) {
    # Generating without -install creates materials only; it does not add trust.
    & $binary -cert-file $leafPath -key-file $keyPath portal-so.p2a.localhost chat-so.p2a.localhost
    if ($LASTEXITCODE -ne 0) { throw 'mkcert generation failed.' }
  }
  $ca = [Security.Cryptography.X509Certificates.X509Certificate2]::CreateFromPem(
    [IO.File]::ReadAllText((Join-Path $env:CAROOT 'rootCA.pem')))
  $leaf = [Security.Cryptography.X509Certificates.X509Certificate2]::CreateFromPem([IO.File]::ReadAllText($leafPath))
  $state = [pscustomobject]@{ PreparedAt = [DateTime]::UtcNow.ToString('o'); UserSid = $sid.Value;
    LocalPath = $localPath; Binary = $binary; BinarySha256 = $actualHash; Version = $version;
    CaThumbprint = $ca.Thumbprint; CaSha256 = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($ca.RawData));
    LeafThumbprint = $leaf.Thumbprint; LeafSha256 = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($leaf.RawData));
    CaNotAfter = $ca.NotAfter.ToUniversalTime().ToString('o'); LeafNotAfter = $leaf.NotAfter.ToUniversalTime().ToString('o') }
  [IO.File]::WriteAllText((Join-Path $identityPath 'private/mkcert-state.json'), ($state | ConvertTo-Json))
  $evidence = [pscustomobject]@{ PreparedAt = $state.PreparedAt; Version = $version; Download = $download;
    BinarySha256 = $actualHash; HashCorroboration = 'https://raw.githubusercontent.com/ScoopInstaller/Extras/master/bucket/mkcert.json';
    PublisherSignatureVerified = $false; CaThumbprint = $state.CaThumbprint; CaSha256 = $state.CaSha256;
    LeafSha256 = $state.LeafSha256; Hosts = @('portal-so.p2a.localhost','chat-so.p2a.localhost');
    CaNotAfter = $state.CaNotAfter; LeafNotAfter = $state.LeafNotAfter;
    CaKeyOutsideWorkspace = $true; PrivateKeysPrinted = $false; TrustStoreChanged = $false;
    DatabasesChanged = $false; BrowserVerified = $false }
  [IO.File]::WriteAllText((Join-Path $identityPath 'evidence/mkcert-preparation.json'), ($evidence | ConvertTo-Json -Depth 4))
  $evidence | ConvertTo-Json -Depth 4
} finally { $env:CAROOT = $oldCaRoot; $env:TRUST_STORES = $oldStores }
