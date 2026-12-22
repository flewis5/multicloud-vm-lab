<#
.SYNOPSIS
  8/24 Elite Cloud VM Lab: deploy a VM on Google Cloud from PowerShell, in europe-west2 (London) or us-central1 (Iowa).
.DESCRIPTION
  The same build as deploy.sh, using the gcloud CLI from PowerShell 5.1 or 7. The VM gets its own VPC
  network, so the default network's open SSH and RDP rules never apply. Admin access is through IAP or
  from your IP only, private VMs get Cloud NAT for updates, and GPU VMs use the Deep Learning VM image
  or RTX Virtual Workstation. It creates billable resources: run ./cleanup.ps1 -Name <vm-name> when you finish.
  Copyright 2026 Pitch & Create Limited, trading as 8/24 Elite IT Services. All rights reserved.
.EXAMPLE
  ./deploy.ps1 -Workload dev -Tier starter
.EXAMPLE
  ./deploy.ps1 -Workload airun -Project my-project-id -DryRun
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
    [string]$Project,
    [string]$Zone,
    [switch]$Spot,
    [switch]$Yes,
    [switch]$DryRun
)
$ErrorActionPreference = 'Stop'

# Prices: Linux list price, US$ an hour, checked 4 December 2026, in europe-west2 (RatesUk) and us-central1 (RatesUs).
$Table = @{
    web     = @{ OS = 'linux';   Sched = 'always';  Disk = 30;  DiskType = 'pd-balanced'; Web = $true;  Backup = $false; Public = $true;  Access = 'myip';   Name = 'web-01';      Sizes = 'e2-small', 'e2-medium', 'n2-standard-4'; RatesUk = 0.021584, 0.043168, 0.250248; RatesUs = 0.016753, 0.033506, 0.194236 }
    dev     = @{ OS = 'linux';   Sched = 'evening'; Disk = 30;  DiskType = 'pd-standard'; Web = $false; Backup = $false; Public = $true;  Access = 'myip';   Name = 'dev-01';      Sizes = 'e2-micro', 'e2-medium', 'e2-standard-2'; RatesUk = 0.010792, 0.043168, 0.086336; RatesUs = 0.008376, 0.033506, 0.067011 }
    biz     = @{ OS = 'windows'; Sched = 'always';  Disk = 128; DiskType = 'pd-balanced'; Web = $false; Backup = $true;  Public = $false; Access = 'secure'; Name = 'app-01';      Sizes = 'n2-standard-4', 'n2-highmem-4', 'n2-highmem-8'; RatesUk = 0.250248, 0.337576, 0.675152; RatesUs = 0.194236, 0.262028, 0.524056 }
    desk    = @{ OS = 'windows'; Sched = 'office';  Disk = 128; DiskType = 'pd-balanced'; Web = $false; Backup = $false; Public = $false; Access = 'secure'; Name = 'jump-01';     Sizes = 'e2-standard-2', 'n2-standard-4', 'n2-standard-8'; RatesUk = 0.086336, 0.250248, 0.500496; RatesUs = 0.067011, 0.194236, 0.388472 }
    design  = @{ OS = 'windows'; Sched = 'office';  Disk = 256; DiskType = 'pd-balanced'; Web = $false; Backup = $false; Public = $false; Access = 'secure'; Name = 'design-01';   Sizes = 'g2-standard-4', 'g2-standard-8', 'g2-standard-16'; RatesUk = 0.804789, 0.971925, 1.306195; RatesUs = 0.706832, 0.853624, 1.147208 }
    airun   = @{ OS = 'linux';   Sched = 'always';  Disk = 256; DiskType = 'pd-balanced'; Web = $true;  Backup = $false; Public = $true;  Access = 'myip';   Name = 'ai-run-01';   Sizes = 'g2-standard-4', 'g2-standard-8', 'a2-ultragpu-1g'; RatesUk = 0.804789, 0.971925, 6.526873; RatesUs = 0.706832, 0.853624, 5.068798 }
    aitrain = @{ OS = 'linux';   Sched = 'burst';   Disk = 500; DiskType = 'pd-balanced'; Web = $false; Backup = $false; Public = $true;  Access = 'myip';   Name = 'ai-train-01'; Sizes = 'g2-standard-8', 'a2-ultragpu-1g', 'a3-highgpu-8g'; RatesUk = 0.971925, 6.526873, 100.918071; RatesUs = 0.853624, 5.068798, 88.49 }
}
$W = $Table[$Workload]
$T = @{ starter = 0; recommended = 1; performance = 2 }[$Tier]
if (-not $OS) { $OS = $W.OS }
if (-not $Access) { $Access = $W.Access }
if (-not $Name) { $Name = $W.Name }
$C = @{
    uk = @{ Region = 'europe-west2'; Zones = @('europe-west2-b', 'europe-west2-a', 'europe-west2-c'); Tz = 'Europe/London'; TzName = 'London time' }
    us = @{ Region = 'us-central1'; Zones = @('us-central1-a', 'us-central1-b', 'us-central1-c'); Tz = 'America/New_York'; TzName = 'US Eastern time' }
}[$Country]
$Rates = if ($Country -eq 'us') { $W.RatesUs } else { $W.RatesUk }
$Size = $W.Sizes[$T]; $Rate = $Rates[$T]; $Disk = $W.Disk
$Gpu = $Size -match '^(g2|a2|a3)-'
if ($OS -eq 'windows') {
    if ($Size -eq 'e2-micro') { throw 'Windows needs at least 2 GB of RAM. Use -Tier recommended.' }
    if ($Disk -lt 128) { $Disk = 128 }
    if ($Gpu -and $Size -notmatch '^g2-') { throw 'Windows GPU workstations here use G2 (NVIDIA L4) machine types. Use -Tier starter or recommended.' }
}
if (-not $W.Public) { $Access = 'secure' }
$AdminPort = 22; if ($OS -eq 'windows') { $AdminPort = 3389 }
$Hours = @{ always = 730; evening = 220; office = 220; burst = 40 }[$W.Sched]
$Region = $C.Region
$Zones = $C.Zones; if ($Zone) { $Zones = @($Zone) }
$Net = "$Name-net"; $Subnet = "$Name-subnet"
if ($OS -eq 'windows') { $ImgFamily = 'windows-2022'; $ImgProject = 'windows-cloud' }
elseif ($Gpu) { $ImgFamily = 'common-cu129-ubuntu-2404-nvidia-580'; $ImgProject = 'deeplearning-platform-release' }
else { $ImgFamily = 'ubuntu-2404-lts-amd64'; $ImgProject = 'ubuntu-os-cloud' }

function Show([string]$Text) { Write-Host "`n== $Text" -ForegroundColor Cyan }
function Format-Cmd([string[]]$Cmd) { ($Cmd | ForEach-Object { if ($_ -match '[\s*?()]') { "'$_'" } else { $_ } }) -join ' ' }
function Run([string[]]$Cmd) {
    # Run a CLI command and stop on failure, or print it in dry-run mode.
    if ($DryRun) { Write-Host ('+ ' + (Format-Cmd $Cmd)); return }
    & $Cmd[0] $Cmd[1..($Cmd.Count - 1)]
    if ($LASTEXITCODE -ne 0) { throw "This command failed: $(Format-Cmd $Cmd)" }
}
function Quiet([string[]]$Cmd) {
    # Output of a command with its errors hidden; Windows PowerShell 5.1 would otherwise stop on them.
    $Old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    try { $Out = & $Cmd[0] $Cmd[1..($Cmd.Count - 1)] 2>$null } finally { $ErrorActionPreference = $Old }
    return (($Out | Out-String).Trim())
}
function Capture([string]$Placeholder, [string[]]$Cmd) {
    if ($DryRun) { Write-Host ('+ ' + (Format-Cmd $Cmd)); return $Placeholder }
    $Out = & $Cmd[0] $Cmd[1..($Cmd.Count - 1)]
    if ($LASTEXITCODE -ne 0) { throw "This command failed: $(Format-Cmd $Cmd)" }
    return (($Out | Out-String).Trim())
}

# ---------- checks ----------
if (-not $DryRun) {
    if (-not (Get-Command gcloud -ErrorAction SilentlyContinue)) { throw 'The Google Cloud CLI is not installed. See https://cloud.google.com/sdk/docs/install' }
    $Account = Quiet @('gcloud', 'config', 'get-value', 'account')
    if (-not $Account) { throw 'Sign in first with: gcloud auth login' }
    if (-not $Project) { $Project = Quiet @('gcloud', 'config', 'get-value', 'project') }
    if (-not $Project) { throw 'Set a project with -Project or: gcloud config set project PROJECT_ID' }
    if ($Gpu -and $OS -eq 'linux') {
        # Deep Learning VM image families change with each CUDA release: pick the newest Ubuntu 24.04 one.
        $Newest = Quiet @('gcloud', 'compute', 'images', 'list', '--project=deeplearning-platform-release', '--no-standard-images',
            '--filter=family~^common-cu[0-9]+-ubuntu-2404-nvidia', '--sort-by=~creationTimestamp', '--limit=1', '--format=value(family)')
        if ($Newest) { $ImgFamily = $Newest }
    }
}
else { $Account = 'you@example.com'; if (-not $Project) { $Project = 'your-project-id' } }
$Owner = (($Account -split '@')[0]).ToLower() -replace '[^a-z0-9_-]', '-'
$MyIp = '203.0.113.25'
if ($Access -eq 'myip' -and -not $DryRun) {
    $MyIp = (Invoke-RestMethod -Uri 'https://api.ipify.org').ToString().Trim()
    if ($MyIp -notmatch '^\d+\.\d+\.\d+\.\d+$') { throw 'Could not work out your public IP. Use -Access secure instead.' }
}

Show 'Plan'
Write-Host "  Project:    $Project"
Write-Host "  Workload:   $Workload ($Tier tier), $OS"
Write-Host ("  Size:       {0} in {1}, about US`${2} an hour on Linux list price" -f $Size, $Region, $Rate)
$GbpNote = ''; if ($Country -eq 'uk') { $GbpNote = ' (about {0}{1:N2} at 0.75 to the dollar)' -f [char]0x00A3, ($Rate * $Hours * 0.75) }
Write-Host ("  Hours:      about {0} a month, so roughly US`${1:N2}{2} for compute{3}" -f $Hours, ($Rate * $Hours), $GbpNote, $(if ($OS -eq 'windows') { ' plus the Windows licence' } else { '' }))
Write-Host "  Image:      $ImgProject/$ImgFamily"
Write-Host "  Network:    new VPC $Net (the default network's open rules do not apply)"
if ($Access -eq 'myip') { Write-Host "  Admin:      port $AdminPort from $MyIp only" } else { Write-Host '  Admin:      IAP TCP forwarding (no port open to the internet)' }
if (-not $W.Public) { Write-Host '  Public IP:  none (Cloud NAT for outbound updates)' } elseif ($W.Web) { Write-Host '  Public IP:  static' } else { Write-Host '  Public IP:  ephemeral' }
Write-Host ("  Schedule:   {0}" -f @{ always = 'none (runs 24/7)'; evening = "stops every day at 19:00 $($C.TzName)"; office = "weekdays 08:00 to 19:00 $($C.TzName)"; burst = 'stops itself after 12 hours' }[$W.Sched])
if ($Gpu) { Write-Host '  GPUs need quota (GPUS_ALL_REGIONS and the regional GPU quota). Free trial accounts cannot use GPUs.' -ForegroundColor Yellow }
if (-not $DryRun -and -not $Yes) {
    $Answer = Read-Host 'Create these billable resources? [y/N]'
    if ($Answer -notmatch '^(y|yes)$') { Write-Host 'Cancelled.'; return }
}

$State = ".gcp-$Name.env"
function Save([string]$Key, [string]$Value) { if (-not $DryRun) { Add-Content -Path $State -Value "$Key=$Value" } }
if (-not $DryRun) { Set-Content -Path $State -Value "PROJECT=$Project" }
Save 'REGION' $Region; Save 'NAME' $Name; Save 'COUNTRY' $Country
$P = @("--project=$Project", '--quiet')

try {
    Show 'Compute Engine API'
    Run @('gcloud', 'services', 'enable', 'compute.googleapis.com', "--project=$Project")

    Show 'Network'
    Run (@('gcloud', 'compute', 'networks', 'create', $Net, '--subnet-mode=custom') + $P); Save 'NET' $Net
    Run (@('gcloud', 'compute', 'networks', 'subnets', 'create', $Subnet, "--network=$Net", "--region=$Region", '--range=10.20.0.0/24', '--enable-private-ip-google-access') + $P); Save 'SUBNET' $Subnet

    Show 'Firewall rules'
    if ($Access -eq 'secure') {
        Run (@('gcloud', 'compute', 'firewall-rules', 'create', "$Name-allow-iap", "--network=$Net", '--direction=INGRESS', '--action=ALLOW', "--rules=tcp:$AdminPort", '--source-ranges=35.235.240.0/20', '--target-tags=admin') + $P)
        Save 'RULE_ADMIN' "$Name-allow-iap"
    }
    else {
        Run (@('gcloud', 'compute', 'firewall-rules', 'create', "$Name-allow-admin", "--network=$Net", '--direction=INGRESS', '--action=ALLOW', "--rules=tcp:$AdminPort", "--source-ranges=$MyIp/32", '--target-tags=admin') + $P)
        Save 'RULE_ADMIN' "$Name-allow-admin"
    }
    if ($W.Web) {
        Run (@('gcloud', 'compute', 'firewall-rules', 'create', "$Name-allow-web", "--network=$Net", '--direction=INGRESS', '--action=ALLOW', '--rules=tcp:80,tcp:443', '--source-ranges=0.0.0.0/0', '--target-tags=web') + $P)
        Save 'RULE_WEB' "$Name-allow-web"
    }

    $Nic = "subnet=$Subnet"
    if ($Gpu) { $Nic += ',nic-type=GVNIC' }
    $Addr = ''
    if (-not $W.Public) {
        Show 'Cloud NAT, so the private VM can reach updates'
        Run (@('gcloud', 'compute', 'routers', 'create', "$Name-router", "--network=$Net", "--region=$Region") + $P); Save 'ROUTER' "$Name-router"
        Run (@('gcloud', 'compute', 'routers', 'nats', 'create', "$Name-nat", "--router=$Name-router", "--region=$Region", '--auto-allocate-nat-external-ips', '--nat-all-subnet-ip-ranges') + $P)
        $Nic += ',no-address'
    }
    elseif ($W.Web) {
        Show 'Static external IP'
        Run (@('gcloud', 'compute', 'addresses', 'create', "$Name-ip", "--region=$Region") + $P); Save 'ADDRESS' "$Name-ip"
        $Addr = Capture '34.89.10.20' @('gcloud', 'compute', 'addresses', 'describe', "$Name-ip", "--region=$Region", "--project=$Project", '--format=value(address)')
        $Nic += ",address=$Addr"
    }

    $NetTags = 'admin'; if ($W.Web) { $NetTags += ',web' }
    $VmArgs = @("--machine-type=$Size", "--network-interface=$Nic", "--image-family=$ImgFamily", "--image-project=$ImgProject",
        "--boot-disk-size=$($Disk)GB", "--boot-disk-type=$($W.DiskType)", "--tags=$NetTags", "--labels=project=$Workload,owner=$Owner,created-by=cloud-vm-lab")
    $Meta = @()
    if ($OS -eq 'linux') { $Meta += 'enable-oslogin=TRUE' }
    if ($Gpu -and $OS -eq 'linux') { $Meta += 'install-nvidia-driver=True' }
    if ($Meta.Count) { $VmArgs += "--metadata=$($Meta -join ',')" }
    if ($Gpu) { $VmArgs += '--maintenance-policy=TERMINATE' }                                    # GPU VMs cannot live-migrate
    if ($Gpu -and $OS -eq 'windows') { $VmArgs += '--accelerator=type=nvidia-l4-vws,count=1' }  # RTX Virtual Workstation licence
    $Stopping = $false
    if ($Spot) { $VmArgs += '--provisioning-model=SPOT'; $Stopping = $true }
    if ($W.Sched -eq 'burst') { $VmArgs += '--max-run-duration=12h'; $Stopping = $true }
    if ($Stopping) { $VmArgs += '--instance-termination-action=STOP' }

    Show 'VM instance'
    $UsedZone = ''
    foreach ($Z in $Zones) {
        try { Run (@('gcloud', 'compute', 'instances', 'create', $Name, "--zone=$Z") + $VmArgs + $P); $UsedZone = $Z; break }
        catch { Write-Warning "Could not create it in $Z (often no capacity for this machine type there). Trying the next zone..." }
    }
    if (-not $UsedZone) { throw "No zone in $Region could create $Size. Check quota, or try again later." }
    Save 'ZONE' $UsedZone

    if ($W.Sched -eq 'evening' -or $W.Sched -eq 'office') {
        Show "Instance schedule ($($C.TzName))"
        $SchedArgs = @('--vm-stop-schedule=0 19 * * *')
        if ($W.Sched -eq 'office') { $SchedArgs = @('--vm-start-schedule=0 8 * * 1-5', '--vm-stop-schedule=0 19 * * 1-5') }
        Run (@('gcloud', 'compute', 'resource-policies', 'create', 'instance-schedule', "$Name-schedule", "--region=$Region", "--timezone=$($C.Tz)") + $SchedArgs + $P)
        Save 'SCHEDULE' "$Name-schedule"
        # The Compute Engine service agent needs permission to start and stop VMs for the schedule to work.
        $PNum = Capture '123456789012' @('gcloud', 'projects', 'describe', $Project, '--format=value(projectNumber)')
        try {
            Run @('gcloud', 'projects', 'add-iam-policy-binding', $Project, "--member=serviceAccount:service-$PNum@compute-system.iam.gserviceaccount.com",
                '--role=roles/compute.instanceAdmin.v1', '--condition=None', '--quiet', '--format=none')
        }
        catch { Write-Warning 'Could not grant the schedule permission (you need IAM admin rights). The schedule will not run until it is granted.' }
        Run (@('gcloud', 'compute', 'instances', 'add-resource-policies', $Name, "--zone=$UsedZone", "--resource-policies=$Name-schedule") + $P)
    }

    if ($W.Backup) {
        Show 'Daily snapshots, kept for 14 days'
        Run (@('gcloud', 'compute', 'resource-policies', 'create', 'snapshot-schedule', "$Name-daily-backup", "--region=$Region",
                '--max-retention-days=14', '--daily-schedule', '--start-time=02:00', "--storage-location=$Region") + $P)
        Save 'SNAPSHOTS' "$Name-daily-backup"
        Run (@('gcloud', 'compute', 'disks', 'add-resource-policies', $Name, "--zone=$UsedZone", "--resource-policies=$Name-daily-backup") + $P)
    }
}
catch {
    Write-Host "`nSomething failed: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "Remove what was created with: ./cleanup.ps1 -Name $Name$(if ($Country -eq 'us') { ' -Country us' })"
    throw
}

Show 'Done'
if (-not $UsedZone) { $UsedZone = $Zones[0] }
if ($OS -eq 'linux') {
    $Iap = ''; if ($Access -eq 'secure') { $Iap = ' --tunnel-through-iap' }
    Write-Host "Connect: gcloud compute ssh $Name --zone=$UsedZone --project=$Project$Iap"
    if ($Gpu) { Write-Host 'The NVIDIA driver installs on first boot (a few minutes). Then check it with: nvidia-smi' }
}
else {
    Write-Host "Set a Windows password: gcloud compute reset-windows-password $Name --zone=$UsedZone --user=labadmin --project=$Project"
    if ($Access -eq 'secure') {
        Write-Host "Open RDP through IAP:   gcloud compute start-iap-tunnel $Name 3389 --local-host-port=localhost:3389 --zone=$UsedZone --project=$Project"
        Write-Host 'Then run: mstsc /v:localhost:3389'
    }
    else { Write-Host "Then use Remote Desktop to the VM's external IP (VM instances page)." }
    if ($Gpu) { Write-Host 'Install the NVIDIA RTX Virtual Workstation driver inside Windows: https://cloud.google.com/compute/docs/gpus/install-grid-drivers' }
}
if ($W.Web) { Write-Host "Website: http://$Addr once your web server is installed." }
Write-Host "Remove everything when you finish: ./cleanup.ps1 -Name $Name$(if ($Country -eq 'us') { ' -Country us' })"
