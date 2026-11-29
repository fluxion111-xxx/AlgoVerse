param([Parameter(Mandatory=$true)][string]$Path)
$ErrorActionPreference = 'Stop'
# A Node process can inherit PowerShell 7's module search path. Pin the native
# Windows PowerShell module instead of discovering an incompatible copy.
Import-Module (Join-Path $PSHOME 'Modules/Microsoft.PowerShell.Security/Microsoft.PowerShell.Security.psd1') -ErrorAction Stop
$currentSid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$allowed = @($currentSid, 'S-1-5-18', 'S-1-5-32-544')
$entries = @((Get-Acl -LiteralPath $Path).Access)
$unsafe = @($entries | Where-Object {
  $_.AccessControlType -ne 'Allow' -or $_.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value -notin $allowed
})
if ($entries.Count -lt 1 -or $unsafe.Count -gt 0) { throw 'Private backup ACL is broader than expected.' }
Write-Output '{"restricted":true}'
