<#
.SYNOPSIS
  8/24 Elite Cloud VM Lab: remove an instance made by deploy.ps1 or deploy.sh on AWS.
.DESCRIPTION
  Terminates the instance (its root volume goes with it), then deletes the schedules, the snapshot
  policy and its snapshots, the VPC endpoints, the security groups and the key pair. The shared IAM
  roles (cloud-vm-lab-ssm, cloud-vm-lab-scheduler) are kept for next time.
  Copyright 2026 Pitch & Create Limited, trading as 8/24 Elite IT Services. All rights reserved.
.EXAMPLE
  ./cleanup.ps1 -Name web-01
.EXAMPLE
  ./cleanup.ps1 -Name web-01 -Country us   # only needed when the .aws-web-01.env file is missing
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$Name,
    [ValidateSet('uk', 'us')][string]$Country = 'uk',
    [switch]$Yes,
    [switch]$DryRun
)
$ErrorActionPreference = 'Stop'

function Quiet([string[]]$Cmd) {
    # Output of a command with its errors hidden; Windows PowerShell 5.1 would otherwise stop on them.
    $Old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    try { $Out = & $Cmd[0] $Cmd[1..($Cmd.Count - 1)] 2>$null } finally { $ErrorActionPreference = $Old }
    return (($Out | Out-String).Trim())
}
function Invoke-Step([string[]]$Cmd) {
    # Run a cleanup step; a missing resource is not an error.
    if ($DryRun) { Write-Host ('+ ' + ($Cmd -join ' ')); return }
    $Old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    try { & $Cmd[0] $Cmd[1..($Cmd.Count - 1)] 2>&1 | Out-Host } finally { $ErrorActionPreference = $Old }
    if ($LASTEXITCODE -ne 0) { Write-Host "Skipped (not found or already deleted): $($Cmd -join ' ')" }
}

$State = ".aws-$Name.env"
$Lines = @(); if (Test-Path $State) { $Lines = Get-Content $State }
function Values([string]$Key) { @($Lines | Where-Object { $_ -like "$Key=*" } | ForEach-Object { $_.Substring($Key.Length + 1).Trim() } | Where-Object { $_ }) }
$Region = @(Values 'REGION') | Select-Object -Last 1
if (-not $Region) { $Region = @{ uk = 'eu-west-2'; us = 'us-east-1' }[$Country] }
$env:AWS_REGION = $Region; $env:AWS_DEFAULT_REGION = $Region
$Iid = @(Values 'IID') | Select-Object -Last 1
$Sg = @(Values 'SG') | Select-Object -Last 1
$EpSg = @(Values 'EPSG') | Select-Object -Last 1
$Dlm = @(Values 'DLM') | Select-Object -Last 1
$Endpoints = @(Values 'ENDPOINT')
$Schedules = @(Values 'SCHEDULE'); if (-not $Schedules.Count) { $Schedules = @("$Name-stop", "$Name-start") }

if (-not $DryRun) {
    if (-not (Get-Command aws -ErrorAction SilentlyContinue)) { throw 'The AWS CLI is not installed.' }
    if (-not $Iid) {
        $Found = Quiet @('aws', 'ec2', 'describe-instances', '--filters', "Name=tag:Name,Values=$Name", 'Name=tag:created-by,Values=cloud-vm-lab',
            'Name=instance-state-name,Values=pending,running,stopping,stopped', '--query', 'Reservations[].Instances[].InstanceId', '--output', 'text')
        $Ids = @($Found -split '\s+' | Where-Object { $_ })
        if ($Ids.Count -gt 1) { throw "More than one instance is called $Name. Delete them in the console." }
        if ($Ids.Count -eq 1) { $Iid = $Ids[0] }
    }
    if (-not $Sg) { $Sg = Quiet @('aws', 'ec2', 'describe-security-groups', '--filters', "Name=group-name,Values=$Name-sg", '--query', 'SecurityGroups[0].GroupId', '--output', 'text'); if ($Sg -eq 'None') { $Sg = '' } }
}
if (-not $Iid) { $Iid = ''; if (-not $DryRun) { Write-Host "No running or stopped instance called $Name was found; cleaning up the rest." } }

Write-Host "This terminates $(if ($Iid) { $Iid } else { '<instance>' }) ($Name) and deletes what deploy made for it in $Region."
if (-not $DryRun -and -not $Yes) {
    $Answer = Read-Host "Type the instance name ($Name) to confirm"
    if ($Answer -ne $Name) { Write-Host 'Cancelled.'; return }
}

if ($Iid -or $DryRun) {
    $Target = $(if ($Iid) { $Iid } else { '<instance-id>' })
    Invoke-Step @('aws', 'ec2', 'terminate-instances', '--instance-ids', $Target, '--query', 'TerminatingInstances[0].CurrentState.Name', '--output', 'text')
    Write-Host 'Waiting for the instance to terminate (a minute or two)...'
    Invoke-Step @('aws', 'ec2', 'wait', 'instance-terminated', '--instance-ids', $Target)
}
foreach ($S in $Schedules) { Invoke-Step @('aws', 'scheduler', 'delete-schedule', '--name', $S) }
if ($Dlm) {
    Invoke-Step @('aws', 'dlm', 'delete-lifecycle-policy', '--policy-id', $Dlm)
    if (-not $DryRun) {
        $Snaps = @((Quiet @('aws', 'ec2', 'describe-snapshots', '--owner-ids', 'self', '--filters', "Name=tag:cloud-vm-lab-backup,Values=$Name", '--query', 'Snapshots[].SnapshotId', '--output', 'text')) -split '\s+' | Where-Object { $_ })
        foreach ($Snap in $Snaps) { Invoke-Step @('aws', 'ec2', 'delete-snapshot', '--snapshot-id', $Snap) }
    }
    else { Write-Host "+ aws ec2 delete-snapshot --snapshot-id <each snapshot tagged cloud-vm-lab-backup=$Name>" }
}
foreach ($Ep in $Endpoints) { Invoke-Step @('aws', 'ec2', 'delete-vpc-endpoints', '--vpc-endpoint-ids', $Ep, '--output', 'text') }
if ($Endpoints.Count -and -not $DryRun) { Write-Host 'Waiting for the VPC endpoints to be removed...'; Start-Sleep -Seconds 60 }
if ($EpSg) { Invoke-Step @('aws', 'ec2', 'delete-security-group', '--group-id', $EpSg) }
if ($Sg) { Invoke-Step @('aws', 'ec2', 'delete-security-group', '--group-id', $Sg) }
Invoke-Step @('aws', 'ec2', 'delete-key-pair', '--key-name', "$Name-key", '--output', 'text')
if (-not $DryRun) { Remove-Item $State -ErrorAction SilentlyContinue }
if (Test-Path "$Name-key.pem") { Write-Host "The private key file $Name-key.pem is still here: delete it once you no longer need it." }
Write-Host 'Done. Check Billing > Bills over the next day to confirm nothing is still running.'
