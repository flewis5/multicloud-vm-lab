<#
.SYNOPSIS
  8/24 Elite Cloud VM Lab: remove a VM made by deploy.ps1 or deploy.sh on Microsoft Azure.
.DESCRIPTION
  Deletes the whole resource group rg-<name>-uks (or rg-<name>-eus with -Country us): VM, disk, network card, public IP, network security
  group, virtual network, shutdown schedule and backup vault (its backups are deleted first).
  Copyright 2026 Pitch & Create Limited, trading as 8/24 Elite IT Services. All rights reserved.
.EXAMPLE
  ./cleanup.ps1 -Name web-01
.EXAMPLE
  ./cleanup.ps1 -Name web-01 -Country us
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$Name,
    [ValidateSet('uk', 'us')][string]$Country = 'uk',
    [switch]$Yes,
    [switch]$DryRun
)
$ErrorActionPreference = 'Stop'
$Rg = "rg-$Name-$(@{ uk = 'uks'; us = 'eus' }[$Country])"

if ($DryRun) {
    Write-Host "+ Disable soft delete and remove backup data in any Recovery Services vault in $Rg"
    Write-Host "+ Remove-AzResourceGroup -Name $Rg -Force"
    return
}
if (-not (Get-AzContext)) { throw 'Sign in first with: Connect-AzAccount' }
if (-not (Get-AzResourceGroup -Name $Rg -ErrorAction SilentlyContinue)) { throw "Resource group $Rg was not found. Nothing to delete." }
Write-Host "This deletes resource group $Rg and everything in it, including any backups."
if (-not $Yes) {
    $Answer = Read-Host "Type the VM name ($Name) to confirm"
    if ($Answer -ne $Name) { Write-Host 'Cancelled.'; return }
}

# A vault with protected items (or soft-deleted backups) blocks the group delete, so empty it first.
foreach ($Vault in @(Get-AzRecoveryServicesVault -ResourceGroupName $Rg -ErrorAction SilentlyContinue)) {
    try {
        Set-AzRecoveryServicesVaultProperty -VaultId $Vault.ID -SoftDeleteFeatureState Disable | Out-Null
        foreach ($Container in @(Get-AzRecoveryServicesBackupContainer -ContainerType AzureVM -VaultId $Vault.ID)) {
            foreach ($Item in @(Get-AzRecoveryServicesBackupItem -Container $Container -WorkloadType AzureVM -VaultId $Vault.ID)) {
                Disable-AzRecoveryServicesBackupProtection -Item $Item -RemoveRecoveryPoints -VaultId $Vault.ID -Force | Out-Null
            }
        }
    }
    catch { Write-Warning "Could not empty vault $($Vault.Name): $($_.Exception.Message). If the delete fails, remove its backup items in the portal." }
}

Write-Host "Deleting $Rg (this takes a few minutes)..."
Remove-AzResourceGroup -Name $Rg -Force | Out-Null
Remove-Item ".azure-$Name.env" -ErrorAction SilentlyContinue
Write-Host 'Deleted. Check Cost Management over the next day to confirm nothing is still billing.'
