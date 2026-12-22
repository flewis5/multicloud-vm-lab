# Deployment scripts

One deploy script and one clean-up script per cloud, in Bash (`.sh`) and PowerShell (`.ps1`). They build the same VMs the lab recommends, with safe networking and a stop schedule, and they price the build before asking you to confirm.

| Cloud | UK region (default) | US region (`--country us`) | Tool the scripts use | Sign in first |
|---|---|---|---|---|
| Azure | UK South (London) | East US (Virginia) | Azure CLI (`.sh`) or Az PowerShell module (`.ps1`) | `az login` or `Connect-AzAccount` |
| Google Cloud | europe-west2 (London) | us-central1 (Iowa) | gcloud CLI | `gcloud auth login`, then `gcloud config set project PROJECT_ID` |
| AWS | eu-west-2 (London) | us-east-1 (N. Virginia) | AWS CLI v2 | `aws configure sso` (or `aws configure`) |

`--country uk|us` (PowerShell: `-Country uk|us`) also sets the time zone for stop schedules (London time or US Eastern time) and the prices in the plan. The prices are US dollars in both countries; the UK plan adds a pound figure at £0.75 to the dollar. The Azure resource group ends in `-uks` in the UK and `-eus` in the US.

The simplest place to run them is each cloud's own browser shell, which already has the tools and is signed in: **Azure Cloud Shell**, **Google Cloud Shell** or **AWS CloudShell**. Upload the script there, or clone this repository into it.

## Quick start

```bash
# Bash (Linux, macOS, WSL or a cloud shell)
cd scripts/gcp
bash deploy.sh --workload dev --tier starter --dry-run   # print every command, create nothing
bash deploy.sh --workload dev --tier starter             # show the plan and cost, ask, then build
bash cleanup.sh --name dev-01                            # delete everything it made

# The same build in the US (us-central1, schedules on US Eastern time)
bash deploy.sh --workload dev --tier starter --country us
```

```powershell
# PowerShell 7 or Windows PowerShell 5.1
cd scripts\azure
.\deploy.ps1 -Workload design -Tier starter -DryRun
.\deploy.ps1 -Workload design -Tier starter
.\cleanup.ps1 -Name design-01
.\deploy.ps1 -Workload design -Tier starter -Country us   # the same build in East US
```

If PowerShell refuses to run a downloaded script, allow it for this window only: `Set-ExecutionPolicy -Scope Process Bypass`.

## Options

| Bash | PowerShell | Meaning |
|---|---|---|
| `--workload` | `-Workload` | `web`, `dev`, `biz`, `desk`, `design`, `airun` or `aitrain` (required) |
| `--tier` | `-Tier` | `starter`, `recommended` (default) or `performance` |
| `--os` | `-OS` | `linux` or `windows`, to override the workload's default |
| `--name` | `-Name` | VM name, such as `web-01` (the default comes from the workload) |
| `--access` | `-Access` | `myip`: admin port open to your public IP only. `secure`: no admin port at all, connect through Azure Bastion, IAP or Session Manager |
| `--private` | `-NoPublicIp` | Azure and AWS only: no public IP (read the next section first) |
| `--spot` | `-Spot` | Spot pricing: far cheaper, but the cloud can take the VM back |
| `--project`, `--zone` | `-Project`, `-Zone` | Google Cloud only |
| `--yes` | `-Yes` | Do not ask before creating or deleting |
| `--dry-run` | `-DryRun` | Print the commands without running them |

Windows passwords on Azure: set `ADMIN_PASSWORD` in the environment, or type it when asked (12 or more characters). On AWS the script saves `NAME-key.pem`, which decrypts the Windows password or signs you in over SSH: keep it safe and never commit it (the repository's `.gitignore` blocks `*.pem`).

## What each workload builds

| Workload | OS | Runs | Inbound from the internet | Extras |
|---|---|---|---|---|
| `web` | Linux | 24/7 | 80 and 443 for everyone; admin from your IP | Static IP on Google Cloud |
| `dev` | Linux | Stops at 19:00 local time (London or US Eastern) | Admin from your IP | Budget disk |
| `biz` | Windows | 24/7 | Nothing | Daily backups or snapshots |
| `desk` | Windows | Weekdays 08:00 to 19:00 (Azure: stops at 19:00) | Nothing | |
| `design` | Windows + GPU | Weekdays 08:00 to 19:00 (Azure: stops at 19:00) | Nothing | NVIDIA workstation driver |
| `airun` | Linux + GPU | 24/7 | 80 and 443 for everyone; admin from your IP | NVIDIA driver and CUDA |
| `aitrain` | Linux + GPU | Stops itself (Google Cloud and AWS after 12 hours, Azure at 19:00) | Admin from your IP | NVIDIA driver and CUDA |

Every build is tagged or labelled with `project`, `owner` and `created-by=cloud-vm-lab`, so it shows up in cost reports.

### Private servers and outbound internet

The `biz`, `desk` and `design` workloads allow **nothing in from the internet**, and admins connect through Azure Bastion, Google Cloud IAP or AWS Session Manager. They still need to reach out for Windows Update, the NVIDIA driver and the management agents:

* **Google Cloud:** the VM has no public IP and the script adds **Cloud NAT** for outbound traffic, which costs about US$1 a month for one VM, plus a small charge per GB.
* **Azure and AWS:** by default the VM keeps a public IP **for outbound traffic only**: its firewall allows nothing in, so nobody on the internet can start a connection to it. The alternative, a NAT gateway, costs about US$33 to US$37 a month (roughly £25 to £28). Use `--private` (`-NoPublicIp`) to remove the public IP completely; on AWS the script then adds the three Session Manager VPC endpoints (about US$25 a month) so you can still connect, but the VM cannot download updates or drivers until you add a NAT gateway.

## Before you run a GPU build

* New accounts usually have a **GPU quota of 0**. Request an increase first: Azure **Quotas > Compute** (the family, such as *Standard NCASv3_T4 Family vCPUs*, in UK South or East US); Google Cloud **IAM and admin > Quotas** (`GPUS_ALL_REGIONS` and the regional L4 or A100 quota); AWS **Service Quotas > EC2** (*Running On-Demand G and VT instances* or *P instances*). Approval can take from minutes to days.
* Free trial credit usually cannot be spent on GPUs.
* If a zone has no capacity, the Google Cloud and AWS scripts try the next zone in the same region automatically.

## If something fails half way

Each deploy script saves what it created in a small state file next to it (`.azure-NAME.env`, `.gcp-NAME.env` or `.aws-NAME.env`). Run the clean-up script with the same name and it removes whatever was made (the file also records the region, so you do not need `--country` again), skipping anything that does not exist. Then fix the cause and deploy again.

Common causes:

* **Quota exceeded:** request more, as above.
* **Instance schedule did not start or stop the VM (Google Cloud):** the Compute Engine service agent needs the *Compute Instance Admin (v1)* role. The script grants it if you have IAM admin rights, and says so if it could not.
* **Size not available in this zone:** try another tier, or another cloud for that workload.
* **Image not found (Google Cloud Deep Learning VM):** image families change with each CUDA release. The script looks up the newest one; list them with `gcloud compute images list --project deeplearning-platform-release --no-standard-images --filter="family~ubuntu-2404"`.

## How these were checked

The Bash scripts pass ShellCheck and were dry-run for every workload, tier and OS. Every Google Cloud and Azure CLI flag was checked against the CLIs' own help, and every AWS command was parsed by the AWS CLI against the AWS API models. The PowerShell scripts follow the same steps and avoid features missing from Windows PowerShell 5.1. None of them has been run against a live account from here, so start with `--dry-run`, then a starter-tier build, and check your bill the next day.

Copyright 2026 Pitch & Create Limited, trading as 8/24 Elite IT Services. All rights reserved. Provided as is, without warranty: you are responsible for the charges these scripts create and for removing what they build.
