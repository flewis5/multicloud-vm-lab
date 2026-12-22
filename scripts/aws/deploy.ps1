<#
.SYNOPSIS
  8/24 Elite Cloud VM Lab: deploy an EC2 instance on AWS from PowerShell, in eu-west-2 (London) or us-east-1 (N. Virginia).
.DESCRIPTION
  The same build as deploy.sh, using the AWS CLI v2 from PowerShell 5.1 or 7: its own security group,
  an encrypted gp3 root volume, metadata v2 only, Session Manager where nothing should be open,
  EventBridge Scheduler to stop it, and snapshots for business servers. JSON settings are passed as
  files, which avoids PowerShell's quoting rules for native commands. It creates billable resources:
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

# Prices: Linux On-Demand, US$ an hour, checked 4 December 2026, in eu-west-2 (RatesUk) and us-east-1 (RatesUs).
$Table = @{
    web     = @{ OS = 'linux';   Sched = 'always';  Disk = 30;  Web = $true;  Backup = $false; Access = 'myip';   Name = 'web-01';      Sizes = 't3.small', 't3.medium', 'm7i.xlarge'; RatesUk = 0.0236, 0.0472, 0.2331; RatesUs = 0.0208, 0.0416, 0.2016 }
    dev     = @{ OS = 'linux';   Sched = 'evening'; Disk = 30;  Web = $false; Backup = $false; Access = 'myip';   Name = 'dev-01';      Sizes = 't3.micro', 't3.medium', 't3.large'; RatesUk = 0.0118, 0.0472, 0.0944; RatesUs = 0.0104, 0.0416, 0.0832 }
    biz     = @{ OS = 'windows'; Sched = 'always';  Disk = 128; Web = $false; Backup = $true;  Access = 'secure'; Name = 'app-01';      Sizes = 'm7i.xlarge', 'r7i.xlarge', 'r7i.2xlarge'; RatesUk = 0.2331, 0.3108, 0.6216; RatesUs = 0.2016, 0.2646, 0.5292 }
    desk    = @{ OS = 'windows'; Sched = 'office';  Disk = 128; Web = $false; Backup = $false; Access = 'secure'; Name = 'jump-01';     Sizes = 't3.large', 'm7i.xlarge', 'm7i.2xlarge'; RatesUk = 0.0944, 0.2331, 0.4662; RatesUs = 0.0832, 0.2016, 0.4032 }
    design  = @{ OS = 'windows'; Sched = 'office';  Disk = 256; Web = $false; Backup = $false; Access = 'secure'; Name = 'design-01';   Sizes = 'g4dn.xlarge', 'g4dn.2xlarge', 'g5.4xlarge'; RatesUk = 0.615, 0.88, 2.0615; RatesUs = 0.526, 0.752, 1.624 }
    airun   = @{ OS = 'linux';   Sched = 'always';  Disk = 256; Web = $true;  Backup = $false; Access = 'myip';   Name = 'ai-run-01';   Sizes = 'g4dn.xlarge', 'g6.xlarge', 'p5.4xlarge'; RatesUk = 0.615, 1.0216, 8.944; RatesUs = 0.526, 0.8048, 6.88 }
    aitrain = @{ OS = 'linux';   Sched = 'burst';   Disk = 500; Web = $false; Backup = $false; Access = 'myip';   Name = 'ai-train-01'; Sizes = 'g6.2xlarge', 'p5.4xlarge', 'p5.48xlarge'; RatesUk = 1.2409, 8.944, 71.552; RatesUs = 0.9776, 6.88, 55.04 }
}
$W = $Table[$Workload]
$T = @{ starter = 0; recommended = 1; performance = 2 }[$Tier]
if (-not $OS) { $OS = $W.OS }
if (-not $Access) { $Access = $W.Access }
if (-not $Name) { $Name = $W.Name }
$C = @{
    uk = @{ Region = 'eu-west-2'; Tz = 'Europe/London'; TzName = 'London time' }
    us = @{ Region = 'us-east-1'; Tz = 'America/New_York'; TzName = 'US Eastern time' }
}[$Country]
$Rates = if ($Country -eq 'us') { $W.RatesUs } else { $W.RatesUk }
$Size = $W.Sizes[$T]; $Rate = $Rates[$T]; $Disk = $W.Disk
$Gpu = $Size -match '^(g4dn|g5|g6|p5)\.'
if ($OS -eq 'windows') {
    if ($Size -eq 't3.micro') { throw 'Windows needs at least 2 GiB of RAM. Use -Tier recommended.' }
    if ($Disk -lt 128) { $Disk = 128 }
    if ($Gpu -and $Size -like 'p5.*') { throw 'Windows GPU workstations here use G4dn, G5 or G6.' }
}
if ($NoPublicIp) { $Access = 'secure' }
$InboundAdmin = $Access -eq 'myip'
$AdminPort = 22; if ($OS -eq 'windows') { $AdminPort = 3389 }
$Hours = @{ always = 730; evening = 220; office = 220; burst = 40 }[$W.Sched]
$env:AWS_REGION = $C.Region; $env:AWS_DEFAULT_REGION = $C.Region
if ($OS -eq 'windows') { $Ami = 'resolve:ssm:/aws/service/ami-windows-latest/Windows_Server-2022-English-Full-Base'; $UserName = 'Administrator' }
elseif ($Gpu) { $Ami = 'resolve:ssm:/aws/service/deeplearning/ami/x86_64/base-oss-nvidia-driver-gpu-ubuntu-24.04/latest/ami-id'; $UserName = 'ubuntu'; if ($Disk -lt 75) { $Disk = 75 } }
else { $Ami = 'resolve:ssm:/aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id'; $UserName = 'ubuntu' }
$NeedSsm = $Access -eq 'secure'
$Grid = $Gpu -and $OS -eq 'windows'
if ($Grid) { $NeedSsm = $true }
$Work = Join-Path ([IO.Path]::GetTempPath()) "cloud-vm-lab-$Name"
New-Item -ItemType Directory -Path $Work -Force | Out-Null
$Utf8 = New-Object System.Text.UTF8Encoding($false)

function Show([string]$Text) { Write-Host "`n== $Text" -ForegroundColor Cyan }
function Format-Cmd([string[]]$Cmd) { ($Cmd | ForEach-Object { if ($_ -match '[\s*?(){}\[\]]') { "'$_'" } else { $_ } }) -join ' ' }
function Run([string[]]$Cmd) {
    # Run an AWS CLI command and stop on failure, or print it in dry-run mode. Returns its output.
    if ($DryRun) { Write-Host ('+ ' + (Format-Cmd $Cmd)); return '' }
    $Out = & $Cmd[0] $Cmd[1..($Cmd.Count - 1)]
    if ($LASTEXITCODE -ne 0) { throw "This command failed: $(Format-Cmd $Cmd)" }
    return (($Out | Out-String).Trim())
}
function Capture([string]$Placeholder, [string[]]$Cmd) { if ($DryRun) { Run $Cmd | Out-Null; return $Placeholder }; return (Run $Cmd) }
function Retry([string]$Placeholder, [string[]]$Cmd) {
    # IAM changes take a few seconds to reach EC2 and EventBridge, so try a few times.
    for ($i = 1; $i -le 6; $i++) {
        try { return (Capture $Placeholder $Cmd) }
        catch { if ($i -eq 6) { throw }; Write-Host 'Waiting for IAM to catch up...'; Start-Sleep -Seconds 10 }
    }
}
function JsonFile([string]$FileName, [string]$Json) {
    # Write JSON to a file and return a file:// reference for the AWS CLI.
    $Path = Join-Path $Work $FileName
    [IO.File]::WriteAllText($Path, $Json, $Utf8)
    return "file://$Path"
}
function Exists([string[]]$Cmd) {
    # True if the command succeeds. Errors are hidden; Windows PowerShell 5.1 would otherwise stop on them.
    if ($DryRun) { return $false }
    $Old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    try { & $Cmd[0] $Cmd[1..($Cmd.Count - 1)] *> $null } finally { $ErrorActionPreference = $Old }
    return ($LASTEXITCODE -eq 0)
}

# ---------- checks ----------
if (-not $DryRun) {
    if (-not (Get-Command aws -ErrorAction SilentlyContinue)) { throw 'The AWS CLI v2 is not installed. See https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html' }
    if (-not (Exists @('aws', 'sts', 'get-caller-identity'))) { throw 'Sign in first with: aws configure sso   (or aws configure)' }
    if (Test-Path "$Name-key.pem") { throw "$Name-key.pem already exists here. Move it or pick another -Name." }
}
$Account = Capture '111122223333' @('aws', 'sts', 'get-caller-identity', '--query', 'Account', '--output', 'text')
$Owner = (Capture 'arn:aws:iam::111122223333:user/you' @('aws', 'sts', 'get-caller-identity', '--query', 'Arn', '--output', 'text')).Split('/')[-1]
$MyIp = '203.0.113.25'
if ($InboundAdmin -and -not $DryRun) {
    $MyIp = (Invoke-RestMethod -Uri 'https://checkip.amazonaws.com').ToString().Trim()
    if ($MyIp -notmatch '^\d+\.\d+\.\d+\.\d+$') { throw 'Could not work out your public IP. Use -Access secure instead.' }
}

Show 'Plan'
Write-Host "  Account:    $Account, region $env:AWS_REGION"
Write-Host "  Workload:   $Workload ($Tier tier), $OS"
Write-Host ("  Size:       {0}, about US`${1} an hour On-Demand on Linux" -f $Size, $Rate)
$GbpNote = ''; if ($Country -eq 'uk') { $GbpNote = ' (about {0}{1:N2} at 0.75 to the dollar)' -f [char]0x00A3, ($Rate * $Hours * 0.75) }
Write-Host ("  Hours:      about {0} a month, so roughly US`${1:N2}{2} for compute{3}" -f $Hours, ($Rate * $Hours), $GbpNote, $(if ($OS -eq 'windows') { ' plus the Windows licence' } else { '' }))
Write-Host "  Disk:       $Disk GiB gp3, encrypted"
if ($InboundAdmin) { Write-Host "  Admin:      port $AdminPort from $MyIp only" } else { Write-Host '  Admin:      Session Manager (no port open)' }
if ($NoPublicIp) { Write-Host '  Public IP:  none, with Session Manager VPC endpoints (about US$0.035 an hour)' }
elseif ($W.Web -or $InboundAdmin) { Write-Host '  Public IP:  yes' }
else { Write-Host '  Public IP:  yes, outbound only: the security group allows nothing in' }
Write-Host ("  Schedule:   {0}" -f @{ always = 'none (runs 24/7)'; evening = "stops every day at 19:00 $($C.TzName)"; office = "weekdays 08:00 to 19:00 $($C.TzName)"; burst = 'stops 12 hours after launch' }[$W.Sched])
Write-Host "  Key file:   $Name-key.pem (keep it safe: it unlocks the Windows password or SSH)"
if ($Gpu) { Write-Host '  New accounts often have 0 vCPUs for GPU instances: check Service Quotas > EC2 first.' -ForegroundColor Yellow }
if ($NoPublicIp) { Write-Host '  With no public IP the instance cannot reach the internet for updates or drivers unless you add a NAT gateway.' -ForegroundColor Yellow }
if (-not $DryRun -and -not $Yes) {
    $Answer = Read-Host 'Create these billable resources? [y/N]'
    if ($Answer -notmatch '^(y|yes)$') { Write-Host 'Cancelled.'; return }
}

$State = ".aws-$Name.env"
function Save([string]$Key, [string]$Value) { if (-not $DryRun) { Add-Content -Path $State -Value "$Key=$Value" } }
if (-not $DryRun) { Set-Content -Path $State -Value "NAME=$Name"; Add-Content -Path $State -Value "REGION=$($C.Region)" }

try {
    Show 'Default VPC and subnets'
    $Vpc = Capture 'vpc-0a1b2c3d' @('aws', 'ec2', 'describe-vpcs', '--filters', 'Name=is-default,Values=true', '--query', 'Vpcs[0].VpcId', '--output', 'text')
    if (-not $Vpc -or $Vpc -eq 'None') { throw 'This region has no default VPC. Create one with: aws ec2 create-default-vpc' }
    $Subnets = (Capture 'subnet-0aaa subnet-0bbb subnet-0ccc' @('aws', 'ec2', 'describe-subnets', '--filters', "Name=vpc-id,Values=$Vpc", 'Name=default-for-az,Values=true',
            '--query', 'sort_by(Subnets,&AvailabilityZone)[].SubnetId', '--output', 'text')) -split '\s+' | Where-Object { $_ }
    if (-not $Subnets) { throw "No default subnets found in $Vpc." }

    Show 'Key pair'
    $Key = Capture '-----BEGIN RSA PRIVATE KEY-----' @('aws', 'ec2', 'create-key-pair', '--key-name', "$Name-key", '--key-type', 'rsa', '--query', 'KeyMaterial', '--output', 'text')
    Save 'KEY' "$Name-key"
    if (-not $DryRun) {
        [IO.File]::WriteAllText((Join-Path (Get-Location) "$Name-key.pem"), (($Key -split "`r?`n") -join "`n") + "`n", $Utf8)
        if ($IsLinux -or $IsMacOS) { & chmod 400 "$Name-key.pem" }
        else { & icacls "$Name-key.pem" /inheritance:r /grant:r "$($env:USERNAME):(R)" | Out-Null } # OpenSSH refuses keys that others can read
    }

    Show 'Security group'
    $Sg = Capture 'sg-0123456789abcdef0' @('aws', 'ec2', 'create-security-group', '--group-name', "$Name-sg", '--description', "Cloud VM Lab $Name", '--vpc-id', $Vpc, '--query', 'GroupId', '--output', 'text')
    Save 'SG' $Sg
    if ($InboundAdmin) { Run @('aws', 'ec2', 'authorize-security-group-ingress', '--group-id', $Sg, '--protocol', 'tcp', '--port', "$AdminPort", '--cidr', "$MyIp/32") | Out-Null }
    if ($W.Web) {
        Run @('aws', 'ec2', 'authorize-security-group-ingress', '--group-id', $Sg, '--ip-permissions',
            'IpProtocol=tcp,FromPort=80,ToPort=80,IpRanges=[{CidrIp=0.0.0.0/0}]', 'IpProtocol=tcp,FromPort=443,ToPort=443,IpRanges=[{CidrIp=0.0.0.0/0}]') | Out-Null
    }
    if (-not $InboundAdmin -and -not $W.Web) { Write-Host 'No inbound rules: nothing on the internet can start a connection to this instance.' }

    if ($NoPublicIp) {
        Show 'Session Manager endpoints (needed with no public IP)'
        $Cidr = Capture '172.31.0.0/16' @('aws', 'ec2', 'describe-vpcs', '--vpc-ids', $Vpc, '--query', 'Vpcs[0].CidrBlock', '--output', 'text')
        $EpSg = Capture 'sg-0endpoints' @('aws', 'ec2', 'create-security-group', '--group-name', "$Name-endpoints", '--description', "SSM endpoints for $Name", '--vpc-id', $Vpc, '--query', 'GroupId', '--output', 'text')
        Save 'EPSG' $EpSg
        Run @('aws', 'ec2', 'authorize-security-group-ingress', '--group-id', $EpSg, '--protocol', 'tcp', '--port', '443', '--cidr', $Cidr) | Out-Null
        foreach ($Svc in 'ssm', 'ssmmessages', 'ec2messages') {
            $Ep = Capture "vpce-0$Svc" @('aws', 'ec2', 'create-vpc-endpoint', '--vpc-id', $Vpc, '--vpc-endpoint-type', 'Interface', '--service-name', "com.amazonaws.$($C.Region).$Svc",
                '--subnet-ids', $Subnets[0], '--security-group-ids', $EpSg, '--private-dns-enabled', '--tag-specifications', "ResourceType=vpc-endpoint,Tags=[{Key=Name,Value=$Name-$Svc}]",
                '--query', 'VpcEndpoint.VpcEndpointId', '--output', 'text')
            Save 'ENDPOINT' $Ep
        }
        $Subnets = @($Subnets[0]) # the endpoints live in this subnet's zone
    }

    $InstanceProfile = ''
    if ($NeedSsm) {
        Show 'Instance role for Session Manager'
        $InstanceProfile = 'cloud-vm-lab-ssm'
        if (-not (Exists @('aws', 'iam', 'get-role', '--role-name', $InstanceProfile))) {
            $Trust = JsonFile 'ec2-trust.json' '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"ec2.amazonaws.com"},"Action":"sts:AssumeRole"}]}'
            Run @('aws', 'iam', 'create-role', '--role-name', $InstanceProfile, '--description', 'Cloud VM Lab: Session Manager access', '--assume-role-policy-document', $Trust) | Out-Null
            Run @('aws', 'iam', 'attach-role-policy', '--role-name', $InstanceProfile, '--policy-arn', 'arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore') | Out-Null
            Run @('aws', 'iam', 'create-instance-profile', '--instance-profile-name', $InstanceProfile) | Out-Null
            Run @('aws', 'iam', 'add-role-to-instance-profile', '--instance-profile-name', $InstanceProfile, '--role-name', $InstanceProfile) | Out-Null
            Run @('aws', 'iam', 'wait', 'instance-profile-exists', '--instance-profile-name', $InstanceProfile) | Out-Null
        }
        if ($Grid) {
            # Read access to the AWS bucket that holds the NVIDIA GRID driver, free for AWS customers.
            $Policy = JsonFile 'grid-policy.json' '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":["s3:GetObject","s3:ListBucket"],"Resource":["arn:aws:s3:::ec2-windows-nvidia-drivers","arn:aws:s3:::ec2-windows-nvidia-drivers/*"]}]}'
            Run @('aws', 'iam', 'put-role-policy', '--role-name', $InstanceProfile, '--policy-name', 'nvidia-grid-driver-download', '--policy-document', $Policy) | Out-Null
        }
    }

    Show 'Instance'
    $TagList = "{Key=Name,Value=$Name},{Key=project,Value=$Workload},{Key=owner,Value=$Owner},{Key=created-by,Value=cloud-vm-lab}"
    if ($W.Backup) { $TagList += ",{Key=cloud-vm-lab-backup,Value=$Name}" }
    $Public = 'true'; if ($NoPublicIp) { $Public = 'false' }
    $Base = @('aws', 'ec2', 'run-instances', '--image-id', $Ami, '--instance-type', $Size, '--key-name', "$Name-key",
        '--block-device-mappings', "DeviceName=/dev/sda1,Ebs={VolumeSize=$Disk,VolumeType=gp3,Encrypted=true,DeleteOnTermination=true}",
        '--metadata-options', 'HttpTokens=required,HttpEndpoint=enabled',
        '--tag-specifications', "ResourceType=instance,Tags=[$TagList]", "ResourceType=volume,Tags=[$TagList]",
        '--query', 'Instances[0].InstanceId', '--output', 'text')
    if ($InstanceProfile) { $Base += @('--iam-instance-profile', "Name=$InstanceProfile") }
    if ($Spot) { $Base += @('--instance-market-options', 'MarketType=spot,SpotOptions={SpotInstanceType=persistent,InstanceInterruptionBehavior=stop}') }
    if ($Grid) { $Base += @('--user-data', "file://$(Join-Path $PSScriptRoot 'install-grid-driver.ps1')") }
    $Iid = ''
    foreach ($Sn in $Subnets) {
        $Cmd = $Base + @('--network-interfaces', "DeviceIndex=0,SubnetId=$Sn,Groups=$Sg,AssociatePublicIpAddress=$Public,DeleteOnTermination=true")
        try { if ($InstanceProfile) { $Iid = Retry 'i-0123456789abcdef0' $Cmd } else { $Iid = Capture 'i-0123456789abcdef0' $Cmd }; break }
        catch { Write-Warning "Could not launch in subnet $Sn (often no capacity for $Size in that zone). Trying the next zone..." }
    }
    if (-not $Iid) { throw "No zone in $($C.Region) could launch $Size. Check Service Quotas, or try again later." }
    Save 'IID' $Iid
    Write-Host "Instance $Iid is starting."
    Run @('aws', 'ec2', 'wait', 'instance-running', '--instance-ids', $Iid) | Out-Null

    if ($W.Sched -ne 'always') {
        Show 'Stop schedule (EventBridge Scheduler)'
        $SchedRole = 'cloud-vm-lab-scheduler'
        if (-not (Exists @('aws', 'iam', 'get-role', '--role-name', $SchedRole))) {
            $Trust = JsonFile 'scheduler-trust.json' '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"scheduler.amazonaws.com"},"Action":"sts:AssumeRole"}]}'
            Run @('aws', 'iam', 'create-role', '--role-name', $SchedRole, '--description', 'Cloud VM Lab: start and stop instances on a schedule', '--assume-role-policy-document', $Trust) | Out-Null
            $Perm = JsonFile 'scheduler-policy.json' '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":["ec2:StartInstances","ec2:StopInstances"],"Resource":"arn:aws:ec2:*:*:instance/*"}]}'
            Run @('aws', 'iam', 'put-role-policy', '--role-name', $SchedRole, '--policy-name', 'start-stop-instances', '--policy-document', $Perm) | Out-Null
        }
        $RoleArn = "arn:aws:iam::$($Account):role/$SchedRole"
        function Target([string]$Action) {
            $Payload = (@{ InstanceIds = @($Iid) } | ConvertTo-Json -Compress)
            return (JsonFile "target-$Action.json" (@{ Arn = "arn:aws:scheduler:::aws-sdk:ec2:$Action"; RoleArn = $RoleArn; Input = $Payload } | ConvertTo-Json -Compress))
        }
        switch ($W.Sched) {
            'evening' { $StopExpr = 'cron(0 19 * * ? *)'; $StartExpr = ''; $Tz = $C.Tz }
            'office' { $StopExpr = 'cron(0 19 ? * MON-FRI *)'; $StartExpr = 'cron(0 8 ? * MON-FRI *)'; $Tz = $C.Tz }
            'burst' { $StopExpr = 'at(' + (Get-Date).ToUniversalTime().AddHours(12).ToString('yyyy-MM-ddTHH:mm:ss') + ')'; $StartExpr = ''; $Tz = 'UTC' }
        }
        Retry '' @('aws', 'scheduler', 'create-schedule', '--name', "$Name-stop", '--schedule-expression', $StopExpr, '--schedule-expression-timezone', $Tz,
            '--flexible-time-window', 'Mode=OFF', '--target', (Target 'stopInstances'), '--action-after-completion', 'NONE') | Out-Null
        Save 'SCHEDULE' "$Name-stop"
        if ($StartExpr) {
            Retry '' @('aws', 'scheduler', 'create-schedule', '--name', "$Name-start", '--schedule-expression', $StartExpr, '--schedule-expression-timezone', $C.Tz,
                '--flexible-time-window', 'Mode=OFF', '--target', (Target 'startInstances')) | Out-Null
            Save 'SCHEDULE' "$Name-start"
        }
    }

    if ($W.Backup) {
        Show 'Daily snapshots, kept for 14 days (Data Lifecycle Manager)'
        if (-not (Exists @('aws', 'iam', 'get-role', '--role-name', 'AWSDataLifecycleManagerDefaultRole'))) { Run @('aws', 'dlm', 'create-default-role', '--resource-type', 'snapshot') | Out-Null }
        $Details = JsonFile 'dlm-policy.json' ('{"PolicyType":"EBS_SNAPSHOT_MANAGEMENT","ResourceTypes":["INSTANCE"],"TargetTags":[{"Key":"cloud-vm-lab-backup","Value":"' + $Name +
            '"}],"Schedules":[{"Name":"Daily","CopyTags":true,"CreateRule":{"Interval":24,"IntervalUnit":"HOURS","Times":["02:00"]},"RetainRule":{"Count":14}}]}')
        $PolicyId = Retry 'policy-0123456789abcdef0' @('aws', 'dlm', 'create-lifecycle-policy', '--description', "Cloud VM Lab daily backup for $Name", '--state', 'ENABLED',
            '--execution-role-arn', "arn:aws:iam::$($Account):role/AWSDataLifecycleManagerDefaultRole", '--policy-details', $Details, '--query', 'PolicyId', '--output', 'text')
        Save 'DLM' $PolicyId
    }
}
catch {
    Write-Host "`nSomething failed: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "Remove what was created with: ./cleanup.ps1 -Name $Name$(if ($Country -eq 'us') { ' -Country us' })"
    throw
}

Show 'Done'
$Ip = '18.130.0.10'
if (-not $NoPublicIp -and -not $DryRun) { $Ip = Run @('aws', 'ec2', 'describe-instances', '--instance-ids', $Iid, '--query', 'Reservations[0].Instances[0].PublicIpAddress', '--output', 'text') }
if ($OS -eq 'windows') {
    Write-Host 'Windows password (ready about 4 minutes after launch):'
    Write-Host "  aws ec2 get-password-data --instance-id $Iid --priv-launch-key $Name-key.pem --query PasswordData --output text"
    if ($InboundAdmin) { Write-Host "Then: mstsc /v:$Ip   (user $UserName)" }
    else {
        Write-Host 'Open RDP through Session Manager, then run mstsc /v:localhost:13389:'
        Write-Host "  aws ssm start-session --target $Iid --document-name AWS-StartPortForwardingSession --parameters portNumber=3389,localPortNumber=13389"
    }
    if ($Grid) { Write-Host 'The NVIDIA GRID driver downloads and installs on first boot, then Windows restarts once. Log: C:\NVIDIA\install.log' }
}
else {
    if ($InboundAdmin) { Write-Host "Connect: ssh -i $Name-key.pem $UserName@$Ip" } else { Write-Host "Connect: aws ssm start-session --target $Iid" }
    if ($Gpu) { Write-Host 'Check the GPU: nvidia-smi (the Deep Learning AMI has the driver and CUDA ready).' }
}
if ($W.Web) { Write-Host "Website: http://$Ip once your web server is installed. For a fixed address, add an Elastic IP." }
Write-Host "Remove everything when you finish: ./cleanup.ps1 -Name $Name$(if ($Country -eq 'us') { ' -Country us' })"
