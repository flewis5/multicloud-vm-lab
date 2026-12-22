<#
.SYNOPSIS
  8/24 Elite Cloud VM Lab: deploy a VM on Microsoft Azure with the Az PowerShell module, in UK South (London)
  or East US (Virginia).
.DESCRIPTION
  Builds the network security group first, with only the rules the workload needs, so no port is ever
  open to the whole internet. Adds tags, auto-shutdown at 19:00 local time (London or US Eastern) when the workload is not 24/7,
  the NVIDIA driver on GPU sizes and Azure Backup for business servers. It creates billable resources:
  run ./cleanup.ps1 -Name <vm-name> when you finish.
  Copyright 2026 Pitch & Create Limited, trading as 8/24 Elite IT Services. All rights reserved.
.EXAMPLE
  ./deploy.ps1 -Workload web
.EXAMPLE
  ./deploy.ps1 -Workload design -Tier starter -DryRun
.EXAMPLE
  ./deploy.ps1 -Workload web -Country us
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][ValidateSet('web', 'dev', 'biz', 'desk', 'design', 'airun', 'aitrain')][string]$Workload,
    [ValidateSet('uk', 'us')][string]$Country = 'uk',
    [ValidateSet('starter', 'recommended', 'performance')][string]$Tier = 'recommended',
    [ValidateSet('linux', 'windows')][string]$OS,
    [ValidatePattern('^[a-z][a-z0-9-]{1,40}[a-z0-9]$')][string]$Name,
    [ValidateSet('myip', 'secure')][string]$Access,
    [switch]$NoPublicIp,
    [switch]$Spot,
    [switch]$Yes,
    [switch]$DryRun
)
$ErrorActionPreference = 'Stop'

# Workload table: sizes for starter, recommended and performance, with Linux list prices
# (US$ an hour, checked 4 December 2026) in UK South (RatesUk) and East US (RatesUs).
$Table = @{
    web     = @{ OS = 'linux';   Sched = 'always'; Disk = 30;  Sku = 'Premium_LRS';     Web = $true;  Backup = $false; Gpu = $false; Access = 'myip';   Name = 'web-01';      Sizes = 'Standard_B1ms', 'Standard_B2s', 'Standard_D4s_v5'; RatesUk = 0.0236, 0.0472, 0.222; RatesUs = 0.0207, 0.0416, 0.192 }
    dev     = @{ OS = 'linux';   Sched = 'office'; Disk = 30;  Sku = 'StandardSSD_LRS'; Web = $false; Backup = $false; Gpu = $false; Access = 'myip';   Name = 'dev-01';      Sizes = 'Standard_B1s', 'Standard_B2s', 'Standard_B2ms'; RatesUk = 0.0118, 0.0472, 0.0944; RatesUs = 0.0104, 0.0416, 0.0832 }
    biz     = @{ OS = 'windows'; Sched = 'always'; Disk = 128; Sku = 'Premium_LRS';     Web = $false; Backup = $true;  Gpu = $false; Access = 'secure'; Name = 'app-01';      Sizes = 'Standard_D4s_v5', 'Standard_E4s_v5', 'Standard_E8s_v5'; RatesUk = 0.222, 0.296, 0.592; RatesUs = 0.192, 0.252, 0.504 }
    desk    = @{ OS = 'windows'; Sched = 'office'; Disk = 128; Sku = 'Premium_LRS';     Web = $false; Backup = $false; Gpu = $false; Access = 'secure'; Name = 'jump-01';     Sizes = 'Standard_B2ms', 'Standard_D4s_v5', 'Standard_D8s_v5'; RatesUk = 0.0944, 0.222, 0.444; RatesUs = 0.0832, 0.192, 0.384 }
    design  = @{ OS = 'windows'; Sched = 'office'; Disk = 256; Sku = 'Premium_LRS';     Web = $false; Backup = $false; Gpu = $true;  Access = 'secure'; Name = 'design-01';   Sizes = 'Standard_NV6ads_A10_v5', 'Standard_NV12ads_A10_v5', 'Standard_NV36ads_A10_v5'; RatesUk = 0.5675, 1.135, 4.0; RatesUs = 0.454, 0.908, 3.2 }
    airun   = @{ OS = 'linux';   Sched = 'always'; Disk = 256; Sku = 'Premium_LRS';     Web = $true;  Backup = $false; Gpu = $true;  Access = 'myip';   Name = 'ai-run-01';   Sizes = 'Standard_NC4as_T4_v3', 'Standard_NC24ads_A100_v4', 'Standard_NC40ads_H100_v5'; RatesUk = 0.615, 4.591, 8.725; RatesUs = 0.526, 3.673, 6.98 }
    aitrain = @{ OS = 'linux';   Sched = 'burst';  Disk = 500; Sku = 'Premium_LRS';     Web = $false; Backup = $false; Gpu = $true;  Access = 'myip';   Name = 'ai-train-01'; Sizes = 'Standard_NC8as_T4_v3', 'Standard_NC24ads_A100_v4', 'Standard_ND96isr_H100_v5'; RatesUk = 0.88, 4.591, 122.9; RatesUs = 0.752, 3.673, 98.32 }
}
$W = $Table[$Workload]
$T = @{ starter = 0; recommended = 1; performance = 2 }[$Tier]
if (-not $OS) { $OS = $W.OS }
if (-not $Access) { $Access = $W.Access }
if (-not $Name) { $Name = $W.Name }
$C = @{
    uk = @{ Location = 'uksouth'; Suffix = 'uks'; TzId = 'GMT Standard Time'; TzName = 'London time' }
    us = @{ Location = 'eastus'; Suffix = 'eus'; TzId = 'Eastern Standard Time'; TzName = 'US Eastern time' }
}[$Country]
$Rates = if ($Country -eq 'us') { $W.RatesUs } else { $W.RatesUk }
$Size = $W.Sizes[$T]; $Rate = $Rates[$T]; $Disk = $W.Disk
if ($OS -eq 'windows') {
    if ($Name.Length -gt 15) { throw 'Windows computer names can be at most 15 characters.' }
    if ($Size -eq 'Standard_B1s') { throw 'Windows needs at least 2 GB of RAM. Use -Tier recommended.' }
    if ($Disk -lt 128) { $Disk = 128 }
}
if ($NoPublicIp) { $Access = 'secure' }
$InboundAdmin = $Access -eq 'myip'
$AdminPort = 22; $Proto = 'ssh'
if ($OS -eq 'windows') { $AdminPort = 3389; $Proto = 'rdp' }
$Hours = @{ always = 730; office = 220; burst = 40 }[$W.Sched]
$Rg = "rg-$Name-$($C.Suffix)"; $Location = $C.Location
if ($OS -eq 'windows') { $Image = @('MicrosoftWindowsServer', 'WindowsServer', '2022-datacenter-azure-edition'); $AdminUser = 'azureadmin' }
elseif ($W.Gpu) { $Image = @('Canonical', '0001-com-ubuntu-server-jammy', '22_04-lts-gen2'); $AdminUser = 'azureuser' } # most widely validated with the NVIDIA driver extension
else { $Image = @('Canonical', 'ubuntu-24_04-lts', 'server'); $AdminUser = 'azureuser' }

function Show([string]$Text) { Write-Host "`n== $Text" -ForegroundColor Cyan }
function Step([string]$Display, [scriptblock]$Action) {
    # Run one step, or print what it would do in dry-run mode.
    if ($DryRun) { Write-Host "+ $Display"; return $null }
    & $Action
}

# ---------- checks ----------
if (-not $DryRun) {
    if (-not (Get-Module -ListAvailable -Name Az.Compute)) { throw 'Install the Az module first: Install-Module Az -Scope CurrentUser' }
    $Ctx = Get-AzContext
    if (-not $Ctx) { throw 'Sign in first with: Connect-AzAccount' }
    $Owner = $Ctx.Account.Id
}
else { $Owner = 'you@example.com' }
$MyIp = '203.0.113.25'
if ($InboundAdmin -and -not $DryRun) {
    $MyIp = (Invoke-RestMethod -Uri 'https://api.ipify.org').ToString().Trim()
    if ($MyIp -notmatch '^\d+\.\d+\.\d+\.\d+$') { throw 'Could not work out your public IP. Use -Access secure instead.' }
}
$Tags = @{ project = $Workload; owner = $Owner; 'created-by' = 'cloud-vm-lab' }

Show 'Plan'
$WinNote = ''; if ($OS -eq 'windows') { $WinNote = ' plus the Windows licence' }
Write-Host ("  Workload:   {0} ({1} tier), {2}" -f $Workload, $Tier, $OS)
Write-Host ("  Size:       {0} in {1}, about US`${2} an hour on Linux list price" -f $Size, $Location, $Rate)
$GbpNote = ''; if ($Country -eq 'uk') { $GbpNote = ' (about {0}{1:N2} at 0.75 to the dollar)' -f [char]0x00A3, ($Rate * $Hours * 0.75) }
Write-Host ("  Hours:      about {0} a month, so roughly US`${1:N2}{2} for compute{3}" -f $Hours, ($Rate * $Hours), $GbpNote, $WinNote)
Write-Host ("  Disk:       {0} GB {1}" -f $Disk, $W.Sku)
if ($InboundAdmin) { Write-Host "  Admin:      $Proto from $MyIp only" } else { Write-Host '  Admin:      Azure Bastion (no admin port open)' }
if ($NoPublicIp) { Write-Host '  Public IP:  none (no internet access for updates unless you add a NAT gateway)' }
elseif ($W.Web -or $InboundAdmin) { Write-Host '  Public IP:  yes' }
else { Write-Host '  Public IP:  yes, outbound only: no inbound rule' }
if ($W.Web) { Write-Host '  Web ports:  80 and 443 open to everyone' } else { Write-Host '  Web ports:  closed' }
if ($W.Sched -eq 'always') { Write-Host '  Shutdown:   none (runs 24/7)' } else { Write-Host "  Shutdown:   every day at 19:00 $($C.TzName)" }
Write-Host "  Spot:       $([bool]$Spot)"
Write-Host "  Group:      $Rg (delete it with ./cleanup.ps1 -Name $Name$(if ($Country -eq 'us') { ' -Country us' }))"
if ($W.Gpu) { Write-Host '  GPU quota on new subscriptions is often 0: request it under Quotas > Compute first.' -ForegroundColor Yellow }
if (-not $DryRun -and -not $Yes) {
    $Answer = Read-Host 'Create these billable resources? [y/N]'
    if ($Answer -notmatch '^(y|yes)$') { Write-Host 'Cancelled.'; return }
}

# Credentials: Windows uses a password you choose. Linux signs in with an SSH key only.
if (-not $DryRun) {
    if ($OS -eq 'windows') {
        if ($env:ADMIN_PASSWORD) { $Secure = ConvertTo-SecureString $env:ADMIN_PASSWORD -AsPlainText -Force }
        else { $Secure = Read-Host "Password for $AdminUser (12+ characters, mix of cases, numbers and symbols)" -AsSecureString }
        $Cred = New-Object System.Management.Automation.PSCredential ($AdminUser, $Secure)
        if ($Cred.GetNetworkCredential().Password.Length -lt 12) { throw 'The password must be at least 12 characters.' }
    }
    else {
        $KeyPath = Join-Path $HOME '.ssh/cloud-vm-lab'
        if (-not (Test-Path "$KeyPath.pub")) {
            New-Item -ItemType Directory -Path (Split-Path $KeyPath) -Force | Out-Null
            Write-Host 'Creating an SSH key. Choose a passphrase, or press Enter twice for none.'
            & ssh-keygen -t ed25519 -f $KeyPath -C "cloud-vm-lab-$Name"
            if ($LASTEXITCODE -ne 0) { throw 'ssh-keygen failed. Install the OpenSSH client and try again.' }
        }
        $PubKey = (Get-Content "$KeyPath.pub" -Raw).Trim()
        # Password sign-in is switched off below, so this random password is never used.
        $Random = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 24 | ForEach-Object { [char]$_ }) + '!a1'
        $Cred = New-Object System.Management.Automation.PSCredential ($AdminUser, (ConvertTo-SecureString $Random -AsPlainText -Force))
    }
}

# ---------- build ----------
try {
    Show 'Resource group'
    Step "New-AzResourceGroup -Name $Rg -Location $Location -Tag (project, owner, created-by)" { New-AzResourceGroup -Name $Rg -Location $Location -Tag $Tags -Force | Out-Null }

    Show 'Network: virtual network, network security group and network card'
    $Rules = @()
    if ($InboundAdmin) {
        $Rules += Step "New-AzNetworkSecurityRuleConfig -Name allow-$Proto-from-my-ip -Priority 1000 -SourceAddressPrefix $MyIp/32 -DestinationPortRange $AdminPort -Access Allow" {
            New-AzNetworkSecurityRuleConfig -Name "allow-$Proto-from-my-ip" -Description 'Admin from one IP' -Access Allow -Protocol Tcp -Direction Inbound -Priority 1000 `
                -SourceAddressPrefix "$MyIp/32" -SourcePortRange '*' -DestinationAddressPrefix '*' -DestinationPortRange $AdminPort }
    }
    if ($W.Web) {
        $Rules += Step 'New-AzNetworkSecurityRuleConfig -Name allow-web -Priority 1010 -SourceAddressPrefix Internet -DestinationPortRange 80,443 -Access Allow' {
            New-AzNetworkSecurityRuleConfig -Name 'allow-web' -Description 'Website' -Access Allow -Protocol Tcp -Direction Inbound -Priority 1010 `
                -SourceAddressPrefix 'Internet' -SourcePortRange '*' -DestinationAddressPrefix '*' -DestinationPortRange 80, 443 }
    }
    $Nsg = Step "New-AzNetworkSecurityGroup -Name $Name-nsg -SecurityRules <$($Rules.Count) rules>" {
        $Params = @{ ResourceGroupName = $Rg; Location = $Location; Name = "$Name-nsg"; Tag = $Tags; Force = $true }
        if ($Rules.Count) { $Params.SecurityRules = $Rules }
        New-AzNetworkSecurityGroup @Params }
    $Vnet = Step "New-AzVirtualNetwork -Name $Name-vnet -AddressPrefix 10.0.0.0/16 (subnet default 10.0.0.0/24)" {
        $Subnet = New-AzVirtualNetworkSubnetConfig -Name 'default' -AddressPrefix '10.0.0.0/24'
        New-AzVirtualNetwork -ResourceGroupName $Rg -Location $Location -Name "$Name-vnet" -AddressPrefix '10.0.0.0/16' -Subnet $Subnet -Tag $Tags -Force }
    $Pip = $null
    if (-not $NoPublicIp) {
        $Pip = Step "New-AzPublicIpAddress -Name $Name-ip -Sku Standard -AllocationMethod Static" {
            New-AzPublicIpAddress -ResourceGroupName $Rg -Location $Location -Name "$Name-ip" -Sku Standard -AllocationMethod Static -Tag $Tags -Force }
    }
    $Nic = Step "New-AzNetworkInterface -Name $Name-nic (with the NSG$(if (-not $NoPublicIp) { ' and public IP' }))" {
        $Params = @{ ResourceGroupName = $Rg; Location = $Location; Name = "$Name-nic"; SubnetId = $Vnet.Subnets[0].Id; NetworkSecurityGroupId = $Nsg.Id; Tag = $Tags; Force = $true }
        if ($Pip) { $Params.PublicIpAddressId = $Pip.Id }
        New-AzNetworkInterface @Params }

    Show 'Virtual machine (this takes 1 to 3 minutes)'
    Step "New-AzVMConfig -VMName $Name -VMSize $Size -SecurityType TrustedLaunch$(if ($Spot) { ' -Priority Spot -MaxPrice -1 -EvictionPolicy Deallocate' }), then New-AzVM" {
        $ConfigParams = @{ VMName = $Name; VMSize = $Size; SecurityType = 'TrustedLaunch' }
        if ($Spot) { $ConfigParams.Priority = 'Spot'; $ConfigParams.MaxPrice = -1; $ConfigParams.EvictionPolicy = 'Deallocate' }
        $Vm = New-AzVMConfig @ConfigParams
        # Secure Boot off on Linux GPU VMs so the NVIDIA kernel driver can load; the virtual TPM stays on.
        $Vm = Set-AzVMUefi -VM $Vm -EnableVtpm $true -EnableSecureBoot (-not ($W.Gpu -and $OS -eq 'linux'))
        if ($OS -eq 'windows') {
            $Vm = Set-AzVMOperatingSystem -VM $Vm -Windows -ComputerName $Name -Credential $Cred -ProvisionVMAgent -EnableAutoUpdate
        }
        else {
            $Vm = Set-AzVMOperatingSystem -VM $Vm -Linux -ComputerName $Name -Credential $Cred -DisablePasswordAuthentication
            $Vm = Add-AzVMSshPublicKey -VM $Vm -KeyData $PubKey -Path "/home/$AdminUser/.ssh/authorized_keys"
        }
        $Vm = Set-AzVMSourceImage -VM $Vm -PublisherName $Image[0] -Offer $Image[1] -Skus $Image[2] -Version 'latest'
        $Vm = Set-AzVMOSDisk -VM $Vm -Name "$Name-osdisk" -CreateOption FromImage -DiskSizeInGB $Disk -StorageAccountType $W.Sku -DeleteOption Delete
        $Vm = Add-AzVMNetworkInterface -VM $Vm -Id $Nic.Id -DeleteOption Delete
        $Vm = Set-AzVMBootDiagnostic -VM $Vm -Enable
        New-AzVM -ResourceGroupName $Rg -Location $Location -VM $Vm -Tag $Tags | Out-Null
    }

    if ($W.Sched -ne 'always') {
        Show "Auto-shutdown at 19:00 $($C.TzName)"
        Step 'Register-AzResourceProvider -ProviderNamespace Microsoft.DevTestLab, then New-AzResource Microsoft.DevTestLab/schedules' {
            Register-AzResourceProvider -ProviderNamespace Microsoft.DevTestLab | Out-Null
            $VmId = (Get-AzVM -ResourceGroupName $Rg -Name $Name).Id
            $Props = @{
                status               = 'Enabled'; taskType = 'ComputeVmShutdownTask'
                dailyRecurrence      = @{ time = '1900' }; timeZoneId = $C.TzId
                notificationSettings = @{ status = 'Disabled'; timeInMinutes = 30 }
                targetResourceId     = $VmId
            }
            New-AzResource -ResourceGroupName $Rg -ResourceType 'Microsoft.DevTestLab/schedules' -ResourceName "shutdown-computevm-$Name" `
                -Location $Location -Properties $Props -Force | Out-Null
        }
    }

    if ($W.Gpu) {
        Show 'NVIDIA driver (5 to 15 minutes)'
        if ($OS -eq 'windows') { $Ext = 'NvidiaGpuDriverWindows'; $Ver = '1.4' } else { $Ext = 'NvidiaGpuDriverLinux'; $Ver = '1.6' }
        Step "Set-AzVMExtension -Publisher Microsoft.HpcCompute -ExtensionType $Ext -TypeHandlerVersion $Ver" {
            Set-AzVMExtension -ResourceGroupName $Rg -VMName $Name -Location $Location -Name $Ext -Publisher 'Microsoft.HpcCompute' `
                -ExtensionType $Ext -TypeHandlerVersion $Ver | Out-Null }
    }

    if ($W.Backup) {
        Show 'Backup (Recovery Services vault, daily default policy)'
        Step "New-AzRecoveryServicesVault -Name $Name-vault, then Enable-AzRecoveryServicesBackupProtection -Policy DefaultPolicy" {
            $Vault = New-AzRecoveryServicesVault -ResourceGroupName $Rg -Name "$Name-vault" -Location $Location
            $Policy = Get-AzRecoveryServicesBackupProtectionPolicy -Name 'DefaultPolicy' -VaultId $Vault.ID
            Enable-AzRecoveryServicesBackupProtection -ResourceGroupName $Rg -Name $Name -Policy $Policy -VaultId $Vault.ID | Out-Null }
    }
}
catch {
    Write-Host "`nSomething failed: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "Fix it and run deploy.ps1 again, or remove what was created with: ./cleanup.ps1 -Name $Name$(if ($Country -eq 'us') { ' -Country us' })"
    throw
}

# ---------- connect ----------
Show 'Done'
$Ip = '198.51.100.23'
if (-not $DryRun -and $Pip) { $Ip = (Get-AzPublicIpAddress -ResourceGroupName $Rg -Name "$Name-ip").IpAddress }
if ($InboundAdmin -and $OS -eq 'linux') { Write-Host "Connect: ssh -i ~/.ssh/cloud-vm-lab $AdminUser@$Ip" }
elseif ($InboundAdmin) { Write-Host "Connect: mstsc /v:$Ip   (user $AdminUser)" }
else {
    Write-Host "Connect: Azure portal > Virtual machines > $Name > Connect > Connect via Bastion, user $AdminUser."
    Write-Host '         The Bastion Developer tier is free where offered; Basic and Standard are billed by the hour.'
}
if ($W.Web) { Write-Host "Website: http://$Ip once your web server is installed." }
if ($W.Gpu -and $OS -eq 'linux') { Write-Host 'Check the GPU after the driver finishes: nvidia-smi' }
Write-Host "Remove everything when you finish: ./cleanup.ps1 -Name $Name$(if ($Country -eq 'us') { ' -Country us' })"
