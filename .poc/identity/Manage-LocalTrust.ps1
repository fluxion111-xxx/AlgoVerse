[CmdletBinding()]
param([ValidateSet('Inspect', 'Install', 'Remove')][string]$Action = 'Inspect')
$ErrorActionPreference = 'Stop'
$expectedSha256 = '406A4422105EC503CA880C3B8A3AA04CC5CA5648BA9DC1C911836C109D561387'
$expectedThumbprint = '8706E08DE1FF9467EDE621D7C994BC9BAE9530F1'
$publicCaPath = Join-Path $PSScriptRoot 'evidence/tls-ca-public.crt'
$certificate = [System.Security.Cryptography.X509Certificates.X509Certificate2]::CreateFromPem(
  [System.IO.File]::ReadAllText($publicCaPath)
)
$actualSha256 = [Convert]::ToHexString([System.Security.Cryptography.SHA256]::HashData($certificate.RawData))
if ($actualSha256 -ne $expectedSha256 -or $certificate.Thumbprint -ne $expectedThumbprint) {
  throw 'The public CA differs from the reviewed P2-A certificate. No trust changes made.'
}
if ($certificate.Subject -ne 'CN=AlgoVerse P2A Synthetic Local CA' -or $certificate.HasPrivateKey) {
  throw 'Expected the reviewed public CA certificate only.'
}
$storePath = "Cert:\CurrentUser\Root\$expectedThumbprint"
$present = Test-Path -LiteralPath $storePath
if ($Action -eq 'Install') {
  if ([DateTime]::Now -lt $certificate.NotBefore -or [DateTime]::Now -ge $certificate.NotAfter) {
    throw 'The CA is outside its validity interval.'
  }
  # Protect only this POC's two generated TLS private keys. Do not read key contents.
  $currentSid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
  $allowedSids = @($currentSid,
    [System.Security.Principal.SecurityIdentifier]::new('S-1-5-32-544'),
    [System.Security.Principal.SecurityIdentifier]::new('S-1-5-18'))
  foreach ($keyName in @('ca.key', 'server.key')) {
    $keyPath = Join-Path $PSScriptRoot "private/tls/$keyName"
    $fileSecurity = Get-Acl -LiteralPath $keyPath
    $allowedValues = @($allowedSids | ForEach-Object { $_.Value })
    $unexpectedRules = @($fileSecurity.Access | Where-Object {
      $_.AccessControlType -ne [System.Security.AccessControl.AccessControlType]::Allow -or
      $_.FileSystemRights -ne [System.Security.AccessControl.FileSystemRights]::FullControl -or
      $_.IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value -notin $allowedValues
    })
    if ($fileSecurity.AreAccessRulesProtected -and $fileSecurity.Access.Count -eq 3 -and $unexpectedRules.Count -eq 0) {
      continue
    }
    # Preserve ownership and audit rules. Only replace the generated key's DACL.
    $fileSecurity.SetAccessRuleProtection($true, $false)
    foreach ($rule in @($fileSecurity.Access)) { $fileSecurity.RemoveAccessRuleSpecific($rule) }
    foreach ($sid in $allowedSids) {
      $fileSecurity.AddAccessRule([System.Security.AccessControl.FileSystemAccessRule]::new(
        $sid, [System.Security.AccessControl.FileSystemRights]::FullControl,
        [System.Security.AccessControl.AccessControlType]::Allow
      ))
    }
    Set-Acl -LiteralPath $keyPath -AclObject $fileSecurity
  }
  if (-not $present) {
    Import-Certificate -FilePath $publicCaPath -CertStoreLocation 'Cert:\CurrentUser\Root' | Out-Null
  }
}
if ($Action -eq 'Remove' -and $present) {
  # Exact reviewed thumbprint only. Never enumerate or remove other certificates.
  # The PowerShell certificate provider rejects non-interactive user-root removal.
  & certutil.exe -f -user -delstore Root $expectedThumbprint | Out-Null
  if ($LASTEXITCODE -ne 0 -or (Test-Path -LiteralPath $storePath)) {
    throw 'The reviewed P2-A CA could not be removed. Check the user root store.'
  }
}
[pscustomobject]@{
  Action = $Action
  Store = 'CurrentUser/Root'
  Subject = $certificate.Subject
  Sha256 = $actualSha256
  Thumbprint = $expectedThumbprint
  Trusted = Test-Path -LiteralPath $storePath
  ValidUntil = $certificate.NotAfter.ToUniversalTime().ToString('o')
}
