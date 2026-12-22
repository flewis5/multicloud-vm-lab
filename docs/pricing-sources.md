# Prices: sources, method and assumptions

The lab and the scripts use **pay-as-you-go list prices** for two countries, in US dollars as the providers publish them. They were checked on **4 December 2026**.

| Country | Azure | Google Cloud | AWS | Shown in |
|---|---|---|---|---|
| United Kingdom | UK South (London) | europe-west2 (London) | eu-west-2 (London) | pounds, at **£0.75 to the dollar** |
| United States | East US (Virginia) | us-central1 (Iowa) | us-east-1 (N. Virginia) | dollars |

Pick the country with the UK or US switch at the top of the lab, or with `--country uk|us` (`-Country`) in the scripts. Prices exclude VAT in the UK and sales tax in the US. Prices change and your agreement may include discounts, so confirm in the official calculators before you buy:

* Azure: <https://azure.microsoft.com/en-gb/pricing/calculator/>
* Google Cloud: <https://cloud.google.com/products/calculator>
* AWS: <https://calculator.aws/>

## How a monthly estimate is built

| Part | How it is worked out |
|---|---|
| Compute | Linux hourly price x hours running. A month is 730 hours; office hours are 10 hours x 22 working days = 220 hours. |
| Windows Server licence | US$0.046 per vCPU per running hour on all three clouds, in both countries (small burstable sizes have their own rate). Azure Hybrid Benefit removes it if you already own licences with Software Assurance. |
| Google Cloud sustained use discount | N1 and N2 machine types get cheaper automatically the more of the month they run: each extra quarter of the month is billed at a lower rate, which works out at about 20% off N2 and 30% off N1 when they run all month. E2, G2, A2 and A3 do not get it. |
| Spot | Shown as 60% off the hourly price, a typical saving. Real Spot prices move with demand and differ by zone. |
| 1-year and 3-year commitments | Azure 36% and 56%, Google Cloud 37% and 55%, AWS 35% and 55% off compute, and you pay for all 730 hours whether or not the VM runs. |
| Disk, UK | Azure bills managed disks by size tier (a 30 GB Premium SSD is billed as a 32 GB P4, US$6.40 a month). Google Cloud Balanced disk US$0.12 per GB a month, Standard US$0.048. AWS gp3 US$0.0928 per GB a month. |
| Disk, US | Azure P4 US$5.28 a month (Standard SSD E4 US$2.40). Google Cloud Balanced disk US$0.10 per GB a month, Standard US$0.04. AWS gp3 US$0.08 per GB a month. Disks bill every hour of the month in both countries, even when the VM is stopped. |
| Public IPv4 address | US$0.005 an hour in both countries. Azure's Standard static IP bills all month; on Google Cloud and AWS an ephemeral address bills while the VM runs. |
| Data out to the internet | The same in both countries. Azure: first 100 GB a month free, then US$0.087 per GB. AWS: first 100 GB free, then US$0.09 per GB. Google Cloud: US$0.12 per GB. Data in is free on all three. |

Not included: backup storage, Azure Bastion, Cloud NAT, NAT gateways, VPC endpoints, support plans, marketplace software and taxes. The Costs tab in the lab lets you change the country, the currency, the exchange rate, the Spot discount and the commitment discounts.

US list prices are lower than London list prices for every size in the lab, typically by 10% to 25%.

## Sources

Both countries:

* Google Cloud prices (europe-west2 and us-central1): Cyclenerd *google-cloud-pricing-cost-calculator* `pricing.yml`, generated from the Cloud Billing Catalog API: <https://github.com/Cyclenerd/google-cloud-pricing-cost-calculator>
* Azure bandwidth: <https://azure.microsoft.com/en-gb/pricing/details/bandwidth/>
* AWS Free Tier for accounts created from 15 July 2025: <https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-free-tier-usage.html>
* Azure free account: <https://azure.microsoft.com/en-gb/free/virtual-machines/>
* Google Cloud free trial and free tier (one e2-micro is Always Free in us-central1, us-west1 or us-east1, not in London): <https://docs.cloud.google.com/free>

United Kingdom:

* AWS London prices: DoiT compute pricing pages for eu-west-2, for example <https://www.doit.com/compute/spot/eu-west-2/m7i.xlarge>
* Azure UK South prices: AzureSpeed (Azure Retail Prices API), for example <https://www.azurespeed.com/AzureVmPricing/Standard_D4s_v5>
* Azure GPU prices: Spare Cores and CloudOptimo regional tables, for example <https://sparecores.com/server/azure/Standard_NC24ads_A100_v4>

United States:

* Azure East US VM and managed disk prices: the Azure Retail Prices API (`https://prices.azure.com/api/retail/prices`, filtered on `armRegionName eq 'eastus'`): <https://learn.microsoft.com/en-us/rest/api/cost-management/retail-prices/azure-retail-prices>
* AWS US East prices: DoiT compute pricing pages for us-east-1, for example <https://www.doit.com/compute/spot/us-east-1/m7i.xlarge>, checked against Holori (<https://calculator.holori.com/aws/ec2/t3.medium/us-east-1>) and Vantage (<https://instances.vantage.sh/aws/ec2/g4dn.xlarge>)
* AWS EBS gp3 at US$0.08 per GB a month in us-east-1: <https://aws.amazon.com/ebs/pricing/>

## Size choices that differ between clouds

The planner picks the closest match on each cloud, and says so when the match is loose. The same sizes are used in both countries, so the UK and US figures compare like for like:

* **Azure's whole-A10 size (NV36ads A10 v5) comes bundled with 36 vCPUs.** Its recommended AI inference size is therefore an 80 GB A100, which costs far more. A quantised model on a T4 (Starter tier) or another cloud is the cheaper route.
* **Google Cloud uses G2 (NVIDIA L4) rather than N1 with a T4:** G2 is newer, comes with the GPU attached and has 24 GB of GPU memory instead of 16 GB.
* **AWS G6e (L40S) is not offered in London**, so the larger design workstation uses G5 (A10G) in both countries. In us-east-1 you could pick a G6e instead.
* **Google Cloud A3 with one H100 is Spot-only**, so the single-GPU training size is a2-ultragpu-1g (one 80 GB A100).
* **Shared GPU slices:** Azure NV6ads and NV12ads A10 v5 give you a sixth or a third of an A10 (4 GB or 8 GB of GPU memory), enough for CAD and design apps but not for most AI models.

To change a size or price, edit `src/data.js` (UK prices in the size tables, US prices in `COUNTRIES.us`) and the `RATES_UK` and `RATES_US` tables at the top of the matching deploy script, then run `python3 build.py`.
