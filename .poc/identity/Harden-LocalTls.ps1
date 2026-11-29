[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'

# Only the existing P2-A certificate directory. Never read private-key contents.
$tlsPath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot 'private/tls'))
$tlsDirectory = Get-Item -LiteralPath $tlsPath
if (-not $tlsDirectory.PSIsContainer -or ($tlsDirectory.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
  throw 'Expected the existing, non-linked P2-A TLS directory.'
}
$children = @(Get-ChildItem -LiteralPath $tlsPath -Force)
if (@($children | Where-Object { $_.PSIsContainer -or ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) }).Count) {
  throw 'Unexpected directory or link in TLS storage. No permissions changed.'
}
$expected = @('ca.crt','ca.key','ca.srl','leaf.ext','server.crt','server.csr','server.key')
if (@(Compare-Object ($expected | Sort-Object) ($children.Name | Sort-Object)).Count) {
  throw 'TLS file inventory changed. Review before changing permissions.'
}
$currentSid = [Security.Principal.WindowsIdentity]::GetCurrent().User
$allowed = @($currentSid,
  [Security.Principal.SecurityIdentifier]::new('S-1-5-32-544'),
  [Security.Principal.SecurityIdentifier]::new('S-1-5-18'))
$targets = @($tlsDirectory) + $children
$baselinePath = Join-Path $PSScriptRoot 'private/tls-permissions-before-continuous.json'
if (-not (Test-Path -LiteralPath $baselinePath)) {
  $baseline = [pscustomobject]@{
    RecordedAt = [DateTime]::UtcNow.ToString('o')
    UserSid = $currentSid.Value
    Targets = @($targets | ForEach-Object {
      [pscustomobject]@{ Path = $_.FullName; Sddl = (Get-Acl -LiteralPath $_.FullName).Sddl }
    })
  }
  [IO.File]::WriteAllText($baselinePath, ($baseline | ConvertTo-Json -Depth 4))
} else {
  $baseline = Get-Content -Raw -LiteralPath $baselinePath | ConvertFrom-Json
  if ($baseline.UserSid -ne $currentSid.Value) { throw 'Baseline belongs to another Windows user.' }
}

foreach ($target in $targets) {
  # Build an access-only descriptor. Copying Get-Acl's whole descriptor through
  # Set-Acl can request SACL privileges; ownership and audit policy must stay unchanged.
  $acl = if ($target.PSIsContainer) {
    [Security.AccessControl.DirectorySecurity]::new()
  } else { [Security.AccessControl.FileSecurity]::new() }
  $acl.SetAccessRuleProtection($true, $false)
  foreach ($sid in $allowed) {
    $inheritance = if ($target.PSIsContainer) {
      [Security.AccessControl.InheritanceFlags]'ContainerInherit, ObjectInherit'
    } else { [Security.AccessControl.InheritanceFlags]::None }
    $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new(
      $sid, [Security.AccessControl.FileSystemRights]::FullControl,
      $inheritance, [Security.AccessControl.PropagationFlags]::None,
      [Security.AccessControl.AccessControlType]::Allow))
  }
  [IO.FileSystemAclExtensions]::SetAccessControl($target, $acl)
  $actual = Get-Acl -LiteralPath $target.FullName
  $unexpected = @($actual.Access | Where-Object {
    $_.IsInherited -or $_.AccessControlType -ne [Security.AccessControl.AccessControlType]::Allow -or
    $_.FileSystemRights -ne [Security.AccessControl.FileSystemRights]::FullControl -or
    $_.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value -notin $allowed.Value
  })
  if (-not $actual.AreAccessRulesProtected -or $actual.Access.Count -ne 3 -or $unexpected.Count) {
    throw 'TLS permission verification failed; do not import the CA.'
  }
}
[pscustomobject]@{ Hardened = $true; Objects = $targets.Count; PrivateKeyContentsRead = $false; TrustStoreChanged = $false }
