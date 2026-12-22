# Deploying a VM in the web console: Azure, Google Cloud and AWS

The same build on each cloud, field by field, with the safe choice and the reason for it. Practise it first in the lab's **Portal lab** tab, which copies these screens with the same names. Console layouts change from time to time, so the wording on screen may differ slightly.

Pick the size before you start: see the table in the main [README](../README.md) or the lab's **Plan** tab.

## Before you start (every cloud)

1. **Set a budget alert** so a forgotten VM cannot surprise you: Azure *Cost Management > Budgets*, Google Cloud *Billing > Budgets and alerts*, AWS *Billing and Cost Management > Budgets*.
2. **Work in your country's region.** This guide shows the UK choices, with the US choice beside them where it differs:

   | | Azure | Google Cloud | AWS | Schedules |
   |---|---|---|---|---|
   | UK (London) | *UK South* | *europe-west2* | *Europe (London) eu-west-2* | London time |
   | US | *East US* (Virginia) | *us-central1* (Iowa) | *US East (N. Virginia) us-east-1* | your US time zone, such as Eastern |

   Keeping data in the country where your customers are helps with UK GDPR in the UK and with state privacy laws in the US. The lab's UK or US switch shows the matching prices.
3. **GPU builds need quota first.** New accounts usually have 0. Request it a few days ahead: Azure *Quotas > Compute*, Google Cloud *IAM and admin > Quotas*, AWS *Service Quotas > Amazon EC2*.
4. **Name things consistently**, such as `web-01`, and tag every resource with at least `project` and `owner`.

The safe pattern on all three clouds:

* Admin ports (SSH 22, RDP 3389) **never open to Any or 0.0.0.0/0**: allow only your own IP, or use the cloud's identity-aware path (Azure Bastion, Google Cloud IAP, AWS Session Manager) with no port open at all.
* Web ports 80 and 443 open to everyone **only on web servers**.
* A **stop schedule** on anything that does not need to run 24/7.
* **Backups** for business data from day one.
* **Delete** labs when you finish: stopping is not deleting.

---

## Microsoft Azure portal

Go to **Virtual machines > Create > Azure virtual machine**.

### Basics

| Field | Choose | Why |
|---|---|---|
| Subscription | Your subscription | The billing boundary. |
| Resource group | **Create new**, such as `rg-web-01-uks` (US: `rg-web-01-eus`) | Everything for this VM goes in one folder, so deleting the group deletes it all. |
| Virtual machine name | `web-01` | Windows names can be at most 15 characters. |
| Region | **(Europe) UK South** (US: **(US) East US**) | London, with availability zones. UK West (Cardiff) has none. East US is the portal's default and has zones too. |
| Availability options | No infrastructure redundancy required | One VM cannot be highly available on its own. Use zones when you run two or more copies. |
| Security type | **Trusted launch virtual machines** | Adds Secure Boot and a virtual TPM. For a **Linux GPU** VM, open *Configure security features* and untick Secure Boot so the NVIDIA driver can load. |
| Image | Ubuntu Server 24.04 LTS, or **Ubuntu Server 22.04 LTS for Linux GPUs**, or Windows Server 2022 Datacenter: Azure Edition | 22.04 is the most widely validated release for the NVIDIA driver extension. |
| Run with Azure Spot discount | Only for work that can be interrupted | Spot can be evicted at any time. Never for websites, desktops or business apps. |
| Size | **See all sizes**, then the size from your plan | The price per month shows next to each size. |
| Authentication type (Linux) | **SSH public key**, key pair name `web-01_key` | Keys cannot be guessed. You download the private key once at the end. |
| Username and password (Windows) | Not `admin` or `administrator`; 12+ characters | Store the password in your password manager. |
| Public inbound ports | **None** | Choosing ports here opens them to the whole internet. Add precise rules on the Networking tab instead. |
| Licensing | Azure Hybrid Benefit only if you own Windows Server licences with Software Assurance | It removes the Windows charge. |

### Disks

| Field | Choose | Why |
|---|---|---|
| OS disk size | From your plan, such as 128 GiB | Azure bills by tier, so a size rounds up to the next tier (P10 is 128 GiB, P15 is 256 GiB). |
| OS disk type | **Premium SSD** for production, **Standard SSD** for labs | Standard HDD is too slow for an operating system disk. |
| Delete with VM | **Ticked** | Otherwise a forgotten disk keeps billing after the VM is gone. |

### Networking

| Field | Choose | Why |
|---|---|---|
| Virtual network | (new) | Created for you with a `default` subnet. |
| Public IP | (new), or **None** for a private server | Without a public IP the VM has no internet access for updates unless you add a NAT gateway (about US$33 a month). Many small firms keep an outbound-only public IP with no inbound rules instead. |
| NIC network security group | **Advanced**, then *Create new* | Lets you write exact rules. |
| Inbound rules | **Source: My IP address**, service SSH (Linux) or RDP (Windows). For a website add HTTP and HTTPS from Any. For a private server, add none and use Bastion. | Limits admin access to the IP you are browsing from. |
| Delete public IP and NIC when VM is deleted | **Ticked** | Off by default. A left-over Standard public IP costs about US$3.65 a month. |

### Management, Monitoring, Advanced and Tags

| Tab and field | Choose | Why |
|---|---|---|
| Management > Login with Microsoft Entra ID | On for Windows desktops in a Microsoft 365 business | Staff sign in with work accounts and MFA. |
| Management > Auto-shutdown | **On** for anything not 24/7: 19:00, time zone *(UTC+00:00) Dublin, Edinburgh, Lisbon, London* (US: *(UTC-05:00) Eastern Time (US & Canada)* or your own) | Picking a named time zone follows British Summer Time or US daylight saving time; UTC does not. Auto-shutdown deallocates, so compute billing stops. |
| Management > Backup | **On** for business servers | Daily backups with the default policy. |
| Monitoring > Boot diagnostics | Enable with managed storage account | A screenshot and serial log when a VM will not boot. |
| Advanced > Extensions | **NVIDIA GPU Driver Extension** on GPU sizes | Installs the CUDA driver (Linux) or the GRID driver and licence (NV-series on Windows). |
| Advanced > Custom data | Optional cloud-init script, such as installing nginx | Runs on first boot. |
| Tags | `project`, `owner` | Cost reports group by tag. |

### Review + create, connect, stop and delete

1. Check **Validation passed** and the hourly price, then **Create**. For Linux choose **Download private key and create resource**.
2. Connect:
   * Linux from your IP: `ssh -i ~/Downloads/web-01_key.pem azureuser@<public-ip>`
   * Windows from your IP: **Connect > RDP**, download the RDP file and sign in.
   * Private server: **Connect > Connect via Bastion**. The Developer tier is free where offered; Basic and Standard bill by the hour.
3. **Stop** in the portal deallocates the VM, so compute billing stops. Shutting down from inside Windows or Linux leaves it *Stopped* but still allocated and still billed.
4. When you finish, **delete the resource group**. It removes the VM, disk, network card, public IP, network security group and network in one go.

---

## Google Cloud console

Select your project, open **Compute Engine** (enable the API if asked), then **VM instances > Create instance**.

### Machine configuration

| Field | Choose | Why |
|---|---|---|
| Name | `web-01` | Lower-case letters, numbers and hyphens. |
| Region and zone | **europe-west2 (London)**, zone b (US: **us-central1 (Iowa)**, zone a) | GPU types vary by zone: if one zone has no capacity, try another. |
| Labels | `project`, `owner` | Google Cloud's name for tags. |
| Machine family | General purpose (E2, N2) or **GPUs** (G2 with an NVIDIA L4; A2 and A3 for A100 and H100) | GPU machine types come with their GPUs attached. |
| Machine type | From your plan | N2 types get an automatic discount when they run most of the month. |
| Enable Virtual Workstation (NVIDIA GRID) | **On** for Windows design workstations on G2 | Turns on the RTX Virtual Workstation licence, billed per GPU-hour. |

### OS and storage

| Field | Choose | Why |
|---|---|---|
| Operating system and version | Ubuntu 24.04 LTS, Windows Server 2022 Datacenter, or **Deep Learning VM with CUDA** for AI | The Deep Learning VM image has the NVIDIA driver and CUDA ready. |
| Boot disk type | **Balanced persistent disk** (Standard for cheap labs) | Balanced suits most VMs. |
| Size | From your plan | Linux images start at 10 GB, Windows at 50 GB. |

### Data protection, networking and security

| Section and field | Choose | Why |
|---|---|---|
| Data protection | **Snapshot schedule** (daily) for business servers | Restore points from day one. |
| Networking > Allow HTTP and HTTPS traffic | Only for web servers | Adds firewall rules for ports 80 and 443 from anywhere. |
| Networking > Network interface | The default network, or better a **new VPC network** of your own | The default network has rules `default-allow-ssh` and `default-allow-rdp` that let SSH and RDP in **from anywhere** to every VM in it. Delete them under *VPC network > Firewall*, or use your own network with only the rules you need. |
| Firewall rule for admin access | Allow tcp:22 or tcp:3389 **from 35.235.240.0/20** (IAP), or from your own IP only | IAP checks your Google identity before forwarding the connection, so no port is open to the internet. |
| External IPv4 address | Ephemeral, **Reserve static** for websites, or **None** for private servers | A private VM needs **Cloud NAT** (*Network services > Cloud NAT*) to download updates. |
| Security > Shielded VM | Defaults; leave Secure Boot off if you load your own GPU drivers | Unsigned drivers will not load with Secure Boot on. |
| Security > Service account and access scopes | Compute Engine default service account, **Allow default access** | Full access to all Cloud APIs gives the VM wide powers. |
| Security > OS Login | On for Linux | SSH access is managed through Google identities instead of loose keys. |

### Advanced

| Field | Choose | Why |
|---|---|---|
| VM provisioning model | Standard, or **Spot** for interruptible work | Spot is much cheaper and can be stopped with 30 seconds' notice. |
| Set a time limit for the VM | On for training runs, such as 12 hours, then **Stop** | A safety net: the VM stops itself. |
| On host maintenance | Migrate, or **Terminate** for GPUs | GPU VMs cannot live-migrate, so the console sets Terminate for you. |

### Create, schedule, connect, stop and delete

1. **Create**.
2. For office-hours VMs open **VM instances > Instance schedules > Create schedule**: start 08:00, stop 19:00, time zone Europe/London (US: America/New_York or your own), then add the VM. Grant the *Compute Engine Service Agent* the **Compute Instance Admin (v1)** role, or the schedule cannot start or stop anything.
3. Connect:
   * Linux: the **SSH** button opens a browser terminal, or run `gcloud compute ssh web-01 --zone europe-west2-b --tunnel-through-iap` (use your own zone, such as `us-central1-a`).
   * Windows: **Set Windows password**, then RDP to the external IP from your IP, or through IAP with `gcloud compute start-iap-tunnel web-01 3389 --local-host-port=localhost:3389 --zone europe-west2-b`.
4. **Stop** ends compute billing; the disk and any reserved static IP still bill. When you finish, **Delete** the VM, then release reserved IPs under *VPC network > IP addresses* and delete snapshot schedules, firewall rules and any Cloud NAT you made.

---

## AWS Management Console

Set the region selector (top right) to **Europe (London) eu-west-2** (US: **US East (N. Virginia) us-east-1**), then **EC2 > Instances > Launch instances**.

### Launch an instance

| Section and field | Choose | Why |
|---|---|---|
| Name and tags | Name `web-01`, then **Add additional tags**: `project`, `owner` | The Name tag is what the instance list shows; the others feed Cost Explorer. |
| Application and OS Images | Ubuntu Server 24.04 LTS, Microsoft Windows Server 2022 Base, or **Deep Learning Base OSS Nvidia Driver GPU AMI (Ubuntu 24.04)** for AI | The Deep Learning AMI includes the NVIDIA driver and CUDA. For a Windows design workstation, add the free NVIDIA GRID driver (see User data below) or pick the NVIDIA RTX Virtual Workstation AMI from AWS Marketplace, which adds an hourly fee. |
| Instance type | From your plan | The console shows the On-Demand price per hour. |
| Key pair (login) | **Create new key pair**, RSA, `.pem` (or `.ppk` for PuTTY) | Linux uses it for SSH; Windows uses it to decrypt the Administrator password. Download it once and keep it safe. |
| Network settings > Auto-assign public IP | Enable, or Disable for a private server | Public IPv4 costs US$0.005 an hour. With Disable, Session Manager needs VPC endpoints and updates need a NAT gateway. |
| Firewall (security groups) | **Create security group** | One per server keeps rules clear. |
| Allow SSH (or RDP) traffic from | **My IP**, never *Anywhere 0.0.0.0/0*; untick it entirely if you use Session Manager | Open admin ports are attacked by bots within minutes. |
| Allow HTTPS and HTTP from the internet | Only for web servers | |
| Configure storage | Root volume size from your plan, **gp3**, *Advanced*: **Encrypted** | gp3 is cheaper than gp2. Encryption is free; turn on EBS encryption by default for the whole account. |
| Advanced details > Purchasing option | Spot instances only for interruptible work | Up to 90% cheaper, with 2 minutes' notice before AWS takes it back. |
| Advanced details > IAM instance profile | A role with **AmazonSSMManagedInstanceCore** | Lets you connect with Session Manager, with no inbound port at all. |
| Advanced details > Shutdown behaviour | **Stop** | Terminate would delete the instance when the OS shuts down. |
| Advanced details > Termination protection | Enable for production | Stops accidental deletion. |
| Advanced details > Metadata version | **V2 only (token required)** | Blocks a common credential-stealing attack. |
| Advanced details > User data | Optional first-boot script | For Windows GPU workstations, a script can download the free GRID driver from AWS (the repository's `scripts/aws/install-grid-driver.ps1`); the instance role then needs read access to the `ec2-windows-nvidia-drivers` bucket. |

Check the **Summary** panel (1 instance), then **Launch instance**.

### After launch: schedule, backup, connect, stop and terminate

1. There is no auto-shutdown box in the launch wizard. Add a stop schedule straight away: **Amazon EventBridge > Scheduler > Create schedule**, a cron such as 19:00 on weekdays in Europe/London (US: America/New_York), target *All APIs > Amazon EC2 > StopInstances* with your instance ID. Or create a CloudWatch alarm on low CPU with the action *Stop this instance*.
2. Backups for business servers: **EC2 > Lifecycle Manager > Create lifecycle policy** targeting a tag, or use AWS Backup.
3. Connect:
   * Linux from your IP: `ssh -i web-01-key.pem ubuntu@<public-ip>`, or **Connect > EC2 Instance Connect** in the browser.
   * Windows: **Connect > RDP client > Get password**, upload the `.pem` to decrypt it, then download the RDP file.
   * With Session Manager: **Connect > Session Manager**, or forward RDP with `aws ssm start-session --target <instance-id> --document-name AWS-StartPortForwardingSession --parameters portNumber=3389,localPortNumber=13389`.
4. **Stop** ends compute billing; EBS volumes still bill, and the public IPv4 address changes on the next start unless you attach an Elastic IP. When you finish, **Terminate** the instance (the root volume goes with it), then delete the security group, key pair, any Elastic IP, snapshots and schedules.

---

## Final checklist

- [ ] Your country's region (London in the UK, East US, us-central1 or us-east-1 in the US)
- [ ] Size from the plan, with GPU quota approved if needed
- [ ] No SSH or RDP open to Any or 0.0.0.0/0
- [ ] Web ports only on web servers
- [ ] Stop schedule for anything not 24/7
- [ ] Backups for business data
- [ ] GPU driver installed and checked with `nvidia-smi` (Linux) or Device Manager (Windows)
- [ ] Tags or labels: `project`, `owner`
- [ ] Budget alert set
- [ ] Everything deleted when the lab is over

Copyright 2026 Pitch & Create Limited, trading as 8/24 Elite IT Services. All rights reserved.
