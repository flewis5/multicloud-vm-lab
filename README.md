# 8/24 Elite Cloud VM Lab

An interactive, hands-on guide to deploying virtual machines on **Microsoft Azure**, **Google Cloud** and **AWS**, through each cloud's web console and with scripts, sized for what the VM is actually for, with the monthly cost worked out before you spend anything.

Open `index.html` in any browser. It is a single self-contained page: no install, no account, nothing to build.

**Live demo:** once GitHub Pages is switched on for this repository (see below), the lab is at `https://flewis5.github.io/multicloud-vm-lab/`.

## What is inside

| Part | What you do there |
|---|---|
| **VM basics** | A plain-English overview for beginners moving into infrastructure: the PC parts you know mapped to their VM versions, and an explorer that steps one VM through its life (create, add a disk, shut down, stop, start, resize, snapshot, host failure, grow a disk, delete, clean up). A live picture shows where the VM runs, where its disks live and what keeps billing, on each cloud. Then the eight things to know about virtual disks and which disk type to pick. |
| **Plan** | Pick what the VM is for (website, dev lab, business app, remote desktop, design workstation, AI inference, AI training), choose a size tier, OS, schedule and pricing model. The planner picks the matching size on all three clouds and prices it for your country. AI workloads get a GPU memory calculator. |
| **Portal lab** | A safe copy of each cloud's create-VM wizard, with the real section and field names. It opens on the real defaults, some of which are unsafe or expensive, and you fix them. *Check my build*, *Show me* and *Fill all for my plan* help you learn. Deploying shows a live map you can test with packets. |
| **Script lab** | The same build as Bash or PowerShell for each cloud, run step by step in a simulated terminal that answers like the real CLI. Copy the finished script for real use. |
| **Costs** | Monthly breakdown (compute, Windows licence, disk, public IP, data out), cheapest cloud, ways to cut the bill, and editable assumptions. |
| **Missions** | Fifty client briefs across websites, labs, business servers, desktops, design workstations and AI (a bakery website, a school reporting server, a solicitors' document server, a render farm on Spot, a private law-firm AI assistant and more), filtered by level and workload and checked live against what you build, plus thirty fault tickets, ten per cloud, built on real error messages, metrics and bill lines, with cloud and level filters. |
| **Troubleshooting** | Eighteen real VM faults, six per cloud, on a simulated estate: a website that times out behind two NSGs, a VM stuck in emergency mode after an fstab change, backups failing because the VM agent was disabled, a certificate that expired when port 80 was closed, OS Login roles, an instance schedule with no permission, Private Google Access, a public IP that changed on resize, a NAT gateway in the wrong subnet, a memory alarm with no data, and more. Read the logs, the console's settings, the network rules, who has access and the command output, pin the evidence, name the cause, then choose the fixes and watch the estate prove them. |
| **Videos** | Videos that play inside the page, with chapters, captions, a transcript and an optional voice-over read by your device: eight explainers (what a VM is, sizes, disks and backups, how traffic reaches a VM, Bastion, IAP and Session Manager, the bill, GPUs, automate and clean up), a walkthrough of each cloud's create wizard from its real defaults to a safe build, and a fix-it video for every fault ticket and troubleshooting case. Filter by cloud. |
| **Handbook** | A searchable reference for each cloud: consoles and addresses, a command line cheat sheet, size families, ports and secure access, disks, what you pay for, error codes and messages, limits, playbooks and a glossary. One search also finds the matching fault tickets and troubleshooting cases. Copy it or download it as Markdown. |
| **Academy and interview prep** | Seven short modules with analogies and quizzes, a cloud translator (the same idea on each cloud) and interview questions with model answers. |

**UK or US:** the switch at the top of the page (and in Settings) sets the country for the whole lab: the regions, list prices, currency and time zone in the planner, costs, portal lab, scripts and missions.

| Country | Azure | Google Cloud | AWS | Prices in | Schedules on |
|---|---|---|---|---|---|
| United Kingdom | UK South (London) | europe-west2 (London) | eu-west-2 (London) | pounds | London time |
| United States | East US (Virginia) | us-central1 (Iowa) | us-east-1 (N. Virginia) | dollars | US Eastern time |

The lab picks the US when your device's time zone is in the Americas, and the UK otherwise. You can change it at any time, and show the prices in either currency on the Costs tab.

**Background colour:** Settings offers six background colours (Sky, Mint, Sand, Lilac, Rose, Slate) or any colour you pick. The lab uses a soft shade of it, keeps following the device's light or dark setting so text stays readable, and remembers the choice in the browser.

The portal and terminal are simulations. Nothing in the page connects to Azure, Google Cloud or AWS, and your progress is saved only in your browser.

## Which VM for which project

Sizes the lab recommends, with the estimated monthly cost (compute, disk, public IP and typical data out). Windows sizes include the Windows Server licence. Prices exclude VAT and sales tax.

### United Kingdom: London list prices, at £0.75 to the dollar

| Workload | Tier | Azure (UK South) | Google Cloud (London) | AWS (London) |
|---|---|---|---|---|
| Website or web app (Linux, 730 h) | Starter | B1ms: £20 | e2-small: £22 | t3.small: £18 |
|  | Recommended | B2s: £33 | e2-medium: £34 | t3.medium: £31 |
|  | Performance | D4s_v5: £129 | n2-standard-4: £120 | m7i.xlarge: £132 |
| Dev, test or learning lab (Linux, 220 h) | Starter | B1s: £7 | e2-micro: £4 | t3.micro: £5 |
|  | Recommended | B2s: £13 | e2-medium: £9 | t3.medium: £11 |
|  | Performance | B2ms: £20 | e2-standard-2: £17 | t3.large: £18 |
| Business app or database server (Windows, 730 h) | Starter | D4s_v5: £240 | n2-standard-4: £223 | m7i.xlarge: £237 |
|  | Recommended | E4s_v5: £281 | n2-highmem-4: £261 | r7i.xlarge: £280 |
|  | Performance | E8s_v5: £543 | n2-highmem-8: £510 | r7i.2xlarge: £551 |
| Remote desktop or jump box (Windows, 220 h) | Starter | B2ms: £35 | e2-standard-2: £42 | t3.large: £29 |
|  | Recommended | D4s_v5: £85 | n2-standard-4: £83 | m7i.xlarge: £78 |
|  | Performance | D8s_v5: £152 | n2-standard-8: £154 | m7i.2xlarge: £147 |
| Design workstation (Windows, 220 h) | Starter | NV6ads_A10_v5: £174 | g2-standard-4: £188 | g4dn.xlarge: £150 |
|  | Recommended | NV12ads_A10_v5: £313 | g2-standard-8: £246 | g4dn.2xlarge: £224 |
|  | Performance | NV36ads_A10_v5: £968 | g2-standard-16: £362 | g5.4xlarge: £479 |
| AI: run models (Linux, 730 h) | Starter | NC4as_T4_v3: £374 | g2-standard-4: £471 | g4dn.xlarge: £357 |
|  | Recommended | NC24ads_A100_v4: £2,551 | g2-standard-8: £562 | g6.xlarge: £580 |
|  | Performance | NC40ads_H100_v5: £4,814 | a2-ultragpu-1g: £3,604 | p5.4xlarge: £4,917 |
| AI: fine-tune or train (Linux, 60 h) | Starter | NC8as_T4_v3: £109 | g2-standard-8: £90 | g6.2xlarge: £91 |
|  | Recommended | NC24ads_A100_v4: £276 | a2-ultragpu-1g: £340 | p5.4xlarge: £438 |
|  | Performance | ND96isr_H100_v5: £5,600 | a3-highgpu-8g: £4,587 | p5.48xlarge: £3,255 |

### United States: US list prices, in dollars

| Workload | Tier | Azure (East US) | Google Cloud (us-central1) | AWS (us-east-1) |
|---|---|---|---|---|
| Website or web app (Linux, 730 h) | Starter | B1ms: $24 | e2-small: $25 | t3.small: $21 |
|  | Recommended | B2s: $39 | e2-medium: $37 | t3.medium: $36 |
|  | Performance | D4s_v5: $149 | n2-standard-4: $126 | m7i.xlarge: $153 |
| Dev, test or learning lab (Linux, 220 h) | Starter | B1s: $8 | e2-micro: $5 | t3.micro: $6 |
|  | Recommended | B2s: $15 | e2-medium: $10 | t3.medium: $13 |
|  | Performance | B2ms: $24 | e2-standard-2: $18 | t3.large: $22 |
| Business app or database server (Windows, 730 h) | Starter | D4s_v5: $294 | n2-standard-4: $262 | m7i.xlarge: $292 |
|  | Recommended | E4s_v5: $338 | n2-highmem-4: $301 | r7i.xlarge: $338 |
|  | Performance | E8s_v5: $656 | n2-highmem-8: $589 | r7i.2xlarge: $665 |
| Remote desktop or jump box (Windows, 220 h) | Starter | B2ms: $40 | e2-standard-2: $49 | t3.large: $35 |
|  | Recommended | D4s_v5: $102 | n2-standard-4: $96 | m7i.xlarge: $95 |
|  | Performance | D8s_v5: $185 | n2-standard-8: $178 | m7i.2xlarge: $180 |
| Design workstation (Windows, 220 h) | Starter | NV6ads_A10_v5: $199 | g2-standard-4: $224 | g4dn.xlarge: $177 |
|  | Recommended | NV12ads_A10_v5: $359 | g2-standard-8: $297 | g4dn.2xlarge: $267 |
|  | Performance | NV36ads_A10_v5: $1,106 | g2-standard-16: $442 | g5.4xlarge: $540 |
| AI: run models (Linux, 730 h) | Starter | NC4as_T4_v3: $426 | g2-standard-4: $551 | g4dn.xlarge: $408 |
|  | Recommended | NC24ads_A100_v4: $2,723 | g2-standard-8: $658 | g6.xlarge: $612 |
|  | Performance | NC40ads_H100_v5: $5,137 | a2-ultragpu-1g: $3,735 | p5.4xlarge: $5,047 |
| AI: fine-tune or train (Linux, 60 h) | Starter | NC8as_T4_v3: $122 | g2-standard-8: $103 | g6.2xlarge: $99 |
|  | Recommended | NC24ads_A100_v4: $297 | a2-ultragpu-1g: $356 | p5.4xlarge: $453 |
|  | Performance | ND96isr_H100_v5: $5,976 | a3-highgpu-8g: $5,361 | p5.48xlarge: $3,343 |

Why some rows look odd: Azure's whole-A10 size (NV36ads A10 v5) comes bundled with 36 vCPUs, so its recommended AI inference size is an 80 GB A100. Quantise the model to fit a T4, or use another cloud, to save money. US prices are lower than London prices for the same size on every cloud. Prices change: always confirm in each provider's calculator. Sources and method are in [docs/pricing-sources.md](docs/pricing-sources.md).

## Deploy for real

Two ways, both covered step by step:

* **In the web console:** [docs/portal-guide.md](docs/portal-guide.md) walks through the Azure portal, Google Cloud console and AWS console, field by field, with the safe choice for each.
* **With a script:** [scripts/](scripts/README.md) has a deploy and a clean-up script for each cloud, in Bash and PowerShell. Each takes a workload and tier, shows the plan and its cost, asks before creating anything, and has a `--dry-run` (`-DryRun`) mode.

```bash
cd scripts/azure
./deploy.sh --workload web --dry-run               # see exactly what it would do
./deploy.sh --workload web                         # build it in the UK (asks first)
./deploy.sh --workload web --country us            # or build it in the US
./cleanup.sh --name web-01                         # remove everything afterwards
```

## Put it on GitHub

1. Create a repository on github.com, for example `multicloud-vm-lab`.
2. Upload this folder. In the browser use **Add file > Upload files** and drag in everything inside the folder, or from a terminal:

   ```bash
   cd multicloud-vm-lab
   git init
   git add .
   git commit -m "Cloud VM Lab"
   git branch -M main
   git remote add origin https://github.com/<your-username>/multicloud-vm-lab.git
   git push -u origin main
   ```

3. Turn on the website: **Settings > Pages > Build and deployment > Source: Deploy from a branch**, then branch **main**, folder **/ (root)**, and **Save**. After a minute or two the lab is live at `https://<your-username>.github.io/multicloud-vm-lab/`.

Files uploaded through the browser lose their "executable" flag, so run the scripts with `bash deploy.sh ...`, or run `chmod +x scripts/*/*.sh` once after cloning. The `.gitignore` stops key files (`*.pem`) and the scripts' state files from ever being committed.

## Repository layout

```
index.html               The lab: one self-contained page (built from src/)
src/                     Source for the lab: styles.css, data.js (sizes, prices, missions,
                         lessons), app.js (planner, costs, missions, settings), sims.js
                         (portal and terminal simulators), basics.js (the VM basics page
                         and explorer), shell.html (page template)
src/x*.js, xstyles.css   The videos, handbook and troubleshooting lab: xvideos.js,
                         xhandbook.js and xtrouble.js are the shared engines; xlab.js
                         connects them to this lab; xexplain.js (explainer videos),
                         xhb.js (the handbooks), xtrb.js (the simulated estate) and
                         xcases.js, xcases2.js (the eighteen troubleshooting cases)
build.py                 Rebuilds index.html from src/: python3 build.py
scripts/azure|gcp|aws/   deploy.sh, deploy.ps1, cleanup.sh, cleanup.ps1 for each cloud
docs/portal-guide.md     Console walkthroughs for all three clouds
docs/pricing-sources.md  Where the prices come from, and the assumptions
```

To change sizes or prices, edit `src/data.js` and run `python3 build.py`. UK prices sit in the size tables; US prices are in `COUNTRIES.us`. The same prices appear at the top of each deploy script as `RATES_UK` and `RATES_US`.

## Good to know

* **Quotas:** new accounts usually have a GPU quota of 0 on all three clouds. Request it a few days before you need a GPU VM.
* **Free credit:** Azure gives $200 for 30 days, Google Cloud $300 for 90 days, and new AWS accounts up to $200 on the Free plan. Terms change, so check before you rely on them. Set a budget alert on day one.
* **Stopping is not deleting:** a stopped VM still pays for its disk (and on Azure, a static public IP). Use the clean-up scripts when you finish.

## Licence

Copyright 2026 Pitch & Create Limited, trading as 8/24 Elite IT Services. All rights reserved. See [LICENSE](LICENSE).

Microsoft, Azure, Google Cloud, Amazon Web Services, AWS and NVIDIA are trademarks of their owners. This project is not affiliated with or endorsed by them.
