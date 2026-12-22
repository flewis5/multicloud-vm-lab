<#
.SYNOPSIS
  8/24 Elite Cloud VM Lab: remove a VM made by deploy.ps1 or deploy.sh on Google Cloud.
.DESCRIPTION
  Deletes the VM and its boot disk, the schedules and any snapshots they made, the firewall rules,
  Cloud NAT and router, the static IP, the subnet and the VPC network.
  Copyright 2026 Pitch & Create Limited, trading as 8/24 Elite IT Services. All rights reserved.
.EXAMPLE
  ./cleanup.ps1 -Name web-01
.EXAMPLE
  ./cleanup.ps1 -Name web-01 -Country us   # only needed when the .gcp-web-01.env file is missing
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$Name,
    [string]$Project,
    [string]$Zone,
    [ValidateSet('uk', 'us')][string]$Country = 'uk',
    [switch]$Yes,
    [switch]$DryRun
)
$ErrorActionPreference = 'Stop'
$State = ".gcp-$Name.env"
$Values = @{}
if (Test-Path $State) {
    foreach ($Line in Get-Content $State) { if ($Line -match '^([A-Z_]+)=(.*)$') { $Values[$Matches[1]] = $Matches[2].Trim() } }
}
else {
    # No state file: use the names deploy.ps1 always uses.
    $Values = @{ NET = "$Name-net"; SUBNET = "$Name-subnet"; ROUTER = "$Name-router"; ADDRESS = "$Name-ip"; SCHEDULE = "$Name-schedule"; SNAPSHOTS = "$Name-daily-backup" }
}
if (-not $Project) { $Project = $Values['PROJECT'] }
function Quiet([string[]]$Cmd) {
    # Output of a command with its errors hidden; Windows PowerShell 5.1 would otherwise stop on them.
    $Old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    try { $Out = & $Cmd[0] $Cmd[1..($Cmd.Count - 1)] 2>$null } finally { $ErrorActionPreference = $Old }
    return (($Out | Out-String).Trim())
}
if (-not $Project -and -not $DryRun) { $Project = Quiet @('gcloud', 'config', 'get-value', 'project') }
if (-not $Project) { $Project = 'your-project-id' }
if (-not $Zone) { $Zone = $Values['ZONE'] }
if (-not $Zone) { $Zone = @{ uk = 'europe-west2-b'; us = 'us-central1-a' }[$Country] }
$Region = $Values['REGION']
if (-not $Region) { $Region = @{ uk = 'europe-west2'; us = 'us-central1' }[$Country] }
if (-not $Zone.StartsWith("$Region-")) { $Region = $Zone.Substring(0, $Zone.LastIndexOf('-')) }
$Rules = @($Values['RULE_ADMIN'], $Values['RULE_WEB']) | Where-Object { $_ }
if (-not (Test-Path $State)) { $Rules = @("$Name-allow-iap", "$Name-allow-admin", "$Name-allow-web") }
$P = @("--project=$Project", '--quiet')

function Invoke-Step([string[]]$Cmd) {
    # Run a cleanup step; a missing resource is not an error.
    if ($DryRun) { Write-Host ('+ ' + ($Cmd -join ' ')); return }
    $Old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    try { & $Cmd[0] $Cmd[1..($Cmd.Count - 1)] 2>&1 | Out-Host } finally { $ErrorActionPreference = $Old }
    if ($LASTEXITCODE -ne 0) { Write-Host "Skipped (not found or already deleted): $($Cmd -join ' ')" }
}

Write-Host "This deletes VM $Name in $Zone and everything deploy made for it in project $Project."
if (-not $DryRun -and -not $Yes) {
    $Answer = Read-Host "Type the VM name ($Name) to confirm"
    if ($Answer -ne $Name) { Write-Host 'Cancelled.'; return }
}

Invoke-Step (@('gcloud', 'compute', 'instances', 'delete', $Name, "--zone=$Zone", '--delete-disks=all') + $P)
if ($Values['SCHEDULE']) { Invoke-Step (@('gcloud', 'compute', 'resource-policies', 'delete', $Values['SCHEDULE'], "--region=$Region") + $P) }
if ($Values['SNAPSHOTS']) {
    Invoke-Step (@('gcloud', 'compute', 'resource-policies', 'delete', $Values['SNAPSHOTS'], "--region=$Region") + $P)
    if (-not $DryRun) {
        $Snaps = @((Quiet @('gcloud', 'compute', 'snapshots', 'list', "--project=$Project", "--filter=sourceDisk~/disks/$Name`$", '--format=value(name)')) -split '\s+' | Where-Object { $_ })
        if ($Snaps.Count) { Invoke-Step (@('gcloud', 'compute', 'snapshots', 'delete') + $Snaps + $P) }
    }
    else { Write-Host "+ gcloud compute snapshots delete <each snapshot of disk $Name>" }
}
foreach ($R in $Rules) { Invoke-Step (@('gcloud', 'compute', 'firewall-rules', 'delete', $R) + $P) }
if ($Values['ROUTER']) { Invoke-Step (@('gcloud', 'compute', 'routers', 'delete', $Values['ROUTER'], "--region=$Region") + $P) }
if ($Values['ADDRESS']) { Invoke-Step (@('gcloud', 'compute', 'addresses', 'delete', $Values['ADDRESS'], "--region=$Region") + $P) }
if ($Values['SUBNET']) { Invoke-Step (@('gcloud', 'compute', 'networks', 'subnets', 'delete', $Values['SUBNET'], "--region=$Region") + $P) }
if ($Values['NET']) { Invoke-Step (@('gcloud', 'compute', 'networks', 'delete', $Values['NET']) + $P) }
if (-not $DryRun) { Remove-Item $State -ErrorAction SilentlyContinue }
Write-Host 'Done. The IAM grant for instance schedules was left in place, as other schedules may use it.'
