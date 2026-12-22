#!/usr/bin/env bash
# 8/24 Elite Cloud VM Lab: deploy a VM on Microsoft Azure in UK South (London) or East US (Virginia).
# Copyright 2026 Pitch & Create Limited, trading as 8/24 Elite IT Services. All rights reserved.
#
# Creates one resource group holding a VM sized for a workload, with locked-down
# networking, tags, auto-shutdown when the workload is not 24/7, the NVIDIA driver
# on GPU sizes and backup for business servers. It creates billable resources:
# run ./cleanup.sh --name <vm-name> when you finish.
set -euo pipefail

usage() {
  cat <<'EOF'
Usage: ./deploy.sh --workload NAME [options]

Workloads (the same as the lab's Plan tab):
  web      Website or web app: Linux, always on, HTTPS open to visitors
  dev      Dev, test or learning lab: Linux, shuts down every evening
  biz      Business app or database server: Windows, always on, nothing open, backed up
  desk     Remote desktop or jump box: Windows, shuts down every evening, nothing open
  design   Design workstation with a GPU: Windows, shuts down every evening, nothing open
  airun    AI: run models on a GPU: Linux, always on, HTTPS open
  aitrain  AI: fine-tune or train on a GPU: Linux, shuts down every evening

Options:
  --country uk|us                         uk: UK South (London), London time (default)
                                          us: East US (Virginia), US Eastern time
  --tier starter|recommended|performance  Size tier (default: recommended)
  --os linux|windows                      Override the workload's operating system
  --name NAME                             VM name (default: from the workload, such as web-01)
  --access myip|secure                    Admin from your public IP only, or through Azure
                                          Bastion with no admin port open
  --private                               No public IP at all (read scripts/README.md first)
  --spot                                  Azure Spot pricing: much cheaper, can be evicted
  --yes                                   Do not ask before creating anything
  --dry-run                               Print the commands instead of running them
  -h, --help                              Show this help

Windows passwords: set ADMIN_PASSWORD in the environment, or type it when asked.
EOF
}

die() { printf 'Error: %s\n' "$*" >&2; exit 1; }
note() { printf '\n== %s\n' "$*"; }
DRY=no YES=no
q() { if [[ $1 =~ ^[A-Za-z0-9_./:=@,+-]+$ ]]; then printf '%s' "$1"; else printf "'%s'" "${1//\'/\'\\\'\'}"; fi; } # quote for display
run() { # run a command, or print it in dry-run mode (passwords masked)
  if [[ $DRY == yes ]]; then
    local out=() a mask=no
    for a in "$@"; do
      if [[ $mask == yes ]]; then out+=("'********'"); mask=no; else out+=("$(q "$a")"); fi
      [[ $a == --admin-password ]] && mask=yes
    done
    printf '+ %s\n' "${out[*]}"
  else
    "$@"
  fi
}
cap() { # VAR=$(cap PLACEHOLDER command...): the command's output, or the placeholder in dry-run mode
  local ph=$1; shift
  if [[ $DRY == yes ]]; then local o=() a; for a in "$@"; do o+=("$(q "$a")"); done; printf '+ %s\n' "${o[*]}" >&2; printf '%s' "$ph"; else "$@"; fi
}

WORKLOAD="" TIER=recommended OS="" NAME="" ACCESS="" PRIVATE=no SPOT=no COUNTRY=uk
while [[ $# -gt 0 ]]; do
  case "$1" in
    --workload) WORKLOAD=${2:-}; shift 2 ;;
    --country) COUNTRY=${2:-}; shift 2 ;;
    --tier) TIER=${2:-}; shift 2 ;;
    --os) OS=${2:-}; shift 2 ;;
    --name) NAME=${2:-}; shift 2 ;;
    --access) ACCESS=${2:-}; shift 2 ;;
    --private) PRIVATE=yes; shift ;;
    --spot) SPOT=yes; shift ;;
    --yes) YES=yes; shift ;;
    --dry-run) DRY=yes; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage; die "Unknown option: $1" ;;
  esac
done
[[ -n $WORKLOAD ]] || { usage; die "Choose a workload with --workload."; }

# Workload table: OS, schedule, disk (GB), disk type, open web ports, backup, GPU, default access, default name.
# Sizes for starter, recommended and performance, with Linux list prices (US$ an hour, checked 4 December 2026)
# in UK South (RATES_UK) and East US (RATES_US).
case "$WORKLOAD" in
  web)     W_OS=linux;   SCHED=always; DISK=30;  SKU=Premium_LRS;     WEB=yes; BACKUP=no;  GPU=no;  W_ACCESS=myip;   W_NAME=web-01
           SIZES=(Standard_B1ms Standard_B2s Standard_D4s_v5); RATES_UK=(0.0236 0.0472 0.222); RATES_US=(0.0207 0.0416 0.192) ;;
  dev)     W_OS=linux;   SCHED=office; DISK=30;  SKU=StandardSSD_LRS; WEB=no;  BACKUP=no;  GPU=no;  W_ACCESS=myip;   W_NAME=dev-01
           SIZES=(Standard_B1s Standard_B2s Standard_B2ms); RATES_UK=(0.0118 0.0472 0.0944); RATES_US=(0.0104 0.0416 0.0832) ;;
  biz)     W_OS=windows; SCHED=always; DISK=128; SKU=Premium_LRS;     WEB=no;  BACKUP=yes; GPU=no;  W_ACCESS=secure; W_NAME=app-01
           SIZES=(Standard_D4s_v5 Standard_E4s_v5 Standard_E8s_v5); RATES_UK=(0.222 0.296 0.592); RATES_US=(0.192 0.252 0.504) ;;
  desk)    W_OS=windows; SCHED=office; DISK=128; SKU=Premium_LRS;     WEB=no;  BACKUP=no;  GPU=no;  W_ACCESS=secure; W_NAME=jump-01
           SIZES=(Standard_B2ms Standard_D4s_v5 Standard_D8s_v5); RATES_UK=(0.0944 0.222 0.444); RATES_US=(0.0832 0.192 0.384) ;;
  design)  W_OS=windows; SCHED=office; DISK=256; SKU=Premium_LRS;     WEB=no;  BACKUP=no;  GPU=yes; W_ACCESS=secure; W_NAME=design-01
           SIZES=(Standard_NV6ads_A10_v5 Standard_NV12ads_A10_v5 Standard_NV36ads_A10_v5); RATES_UK=(0.5675 1.135 4.0); RATES_US=(0.454 0.908 3.2) ;;
  airun)   W_OS=linux;   SCHED=always; DISK=256; SKU=Premium_LRS;     WEB=yes; BACKUP=no;  GPU=yes; W_ACCESS=myip;   W_NAME=ai-run-01
           SIZES=(Standard_NC4as_T4_v3 Standard_NC24ads_A100_v4 Standard_NC40ads_H100_v5); RATES_UK=(0.615 4.591 8.725); RATES_US=(0.526 3.673 6.98) ;;
  aitrain) W_OS=linux;   SCHED=burst;  DISK=500; SKU=Premium_LRS;     WEB=no;  BACKUP=no;  GPU=yes; W_ACCESS=myip;   W_NAME=ai-train-01
           SIZES=(Standard_NC8as_T4_v3 Standard_NC24ads_A100_v4 Standard_ND96isr_H100_v5); RATES_UK=(0.88 4.591 122.9); RATES_US=(0.752 3.673 98.32) ;;
  *) die "Unknown workload '$WORKLOAD'. Use web, dev, biz, desk, design, airun or aitrain." ;;
esac
case "$TIER" in starter) T=0 ;; recommended) T=1 ;; performance) T=2 ;; *) die "Tier must be starter, recommended or performance." ;; esac
case "$COUNTRY" in
  uk) LOCATION=uksouth; RG_SUFFIX=uks; TZ_ID="GMT Standard Time";     TZ_NAME="London time";     RATES=("${RATES_UK[@]}") ;;
  us) LOCATION=eastus;  RG_SUFFIX=eus; TZ_ID="Eastern Standard Time"; TZ_NAME="US Eastern time"; RATES=("${RATES_US[@]}") ;;
  *) die "--country must be uk or us." ;;
esac
OS=${OS:-$W_OS}; ACCESS=${ACCESS:-$W_ACCESS}; NAME=${NAME:-$W_NAME}
[[ $OS == linux || $OS == windows ]] || die "--os must be linux or windows."
[[ $ACCESS == myip || $ACCESS == secure ]] || die "--access must be myip or secure."
SIZE=${SIZES[$T]}; RATE=${RATES[$T]}
[[ $NAME =~ ^[a-z][a-z0-9-]{1,40}[a-z0-9]$ ]] || die "Use a name of lower-case letters, numbers and hyphens, such as web-01."
if [[ $OS == windows ]]; then
  [[ ${#NAME} -le 15 ]] || die "Windows computer names can be at most 15 characters."
  [[ $SIZE != Standard_B1s ]] || die "Windows needs at least 2 GB of RAM. Use --tier recommended."
  [[ $DISK -ge 128 ]] || DISK=128
fi

# A workload with nothing open still gets a public IP for outbound traffic (updates and driver
# downloads), with no inbound rule at all. --private removes it.
PUBLIC_IP=yes
[[ $PRIVATE == yes ]] && PUBLIC_IP=no
[[ $PUBLIC_IP == no ]] && ACCESS=secure
INBOUND_ADMIN=no
[[ $ACCESS == myip ]] && INBOUND_ADMIN=yes
ADMIN_PORT=22; PROTO=ssh
[[ $OS == windows ]] && { ADMIN_PORT=3389; PROTO=rdp; }
case "$SCHED" in always) HOURS=730 ;; office) HOURS=220 ;; burst) HOURS=40 ;; esac

RG="rg-$NAME-$RG_SUFFIX"
if [[ $OS == windows ]]; then
  IMAGE="MicrosoftWindowsServer:WindowsServer:2022-datacenter-azure-edition:latest"; ADMIN_USER=azureadmin
elif [[ $GPU == yes ]]; then
  # Ubuntu 22.04 is the most widely validated release for the NVIDIA driver extension on N-series.
  IMAGE="Canonical:0001-com-ubuntu-server-jammy:22_04-lts-gen2:latest"; ADMIN_USER=azureuser
else
  IMAGE="Canonical:ubuntu-24_04-lts:server:latest"; ADMIN_USER=azureuser
fi

# ---------- checks ----------
if [[ $DRY == no ]]; then
  command -v az >/dev/null || die "The Azure CLI is not installed. See https://learn.microsoft.com/cli/azure/install-azure-cli"
  az account show --output none 2>/dev/null || die "Sign in first with: az login"
  OWNER=$(az account show --query user.name --output tsv)
else
  OWNER=you@example.com
fi
MYIP=""
if [[ $INBOUND_ADMIN == yes ]]; then
  MYIP=$(cap 203.0.113.25 curl -fsS https://api.ipify.org)
  [[ $MYIP =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "Could not work out your public IP. Use --access secure instead."
fi
TAGS=("project=$WORKLOAD" "owner=$OWNER" "created-by=cloud-vm-lab")

CLEAN="./cleanup.sh --name $NAME"; [[ $COUNTRY == us ]] && CLEAN+=" --country us"
COST=$(awk -v r="$RATE" -v h="$HOURS" 'BEGIN { printf "%.2f", r * h }')
GBP=""; [[ $COUNTRY == uk ]] && GBP=$(awk -v r="$RATE" -v h="$HOURS" 'BEGIN { printf " (about £%.2f at 0.75 to the dollar)", r * h * 0.75 }')
WINNOTE=""; [[ $OS == windows ]] && WINNOTE=" plus the Windows licence"
note "Plan"
cat <<EOF
  Workload:   $WORKLOAD ($TIER tier), $OS
  Size:       $SIZE in $LOCATION, about US\$$RATE an hour on Linux list price
  Hours:      about $HOURS a month, so roughly US\$$COST$GBP for compute$WINNOTE
  Disk:       $DISK GB $SKU
  Admin:      $([[ $INBOUND_ADMIN == yes ]] && echo "$PROTO from $MYIP only" || echo "Azure Bastion (no admin port open)")
  Public IP:  $([[ $PUBLIC_IP == yes ]] && { [[ $WEB == yes || $INBOUND_ADMIN == yes ]] && echo yes || echo "yes, outbound only: no inbound rule"; } || echo none)
  Web ports:  $([[ $WEB == yes ]] && echo "80 and 443 open to everyone" || echo closed)
  Shutdown:   $([[ $SCHED == always ]] && echo "none (runs 24/7)" || echo "every day at 19:00 $TZ_NAME")
  Spot:       $SPOT
  Group:      $RG (delete it with $CLEAN)
EOF
if [[ $GPU == yes ]]; then echo "  GPU quota on new subscriptions is often 0: request it under Quotas > Compute first."; fi
if [[ $PUBLIC_IP == no ]]; then echo "  No public IP: the VM has no internet access for updates unless you add a NAT gateway."; fi
if [[ $DRY == no && $YES == no ]]; then
  read -r -p "Create these billable resources? [y/N] " ans
  [[ $ans =~ ^[yY]([eE][sS])?$ ]] || { echo "Cancelled."; exit 1; }
fi

if [[ $OS == windows && $DRY == no ]]; then
  if [[ -z ${ADMIN_PASSWORD:-} ]]; then
    read -r -s -p "Password for $ADMIN_USER (12+ characters, mix of cases, numbers and symbols): " ADMIN_PASSWORD; echo
  fi
  [[ ${#ADMIN_PASSWORD} -ge 12 ]] || die "The password must be at least 12 characters."
fi
ADMIN_PASSWORD=${ADMIN_PASSWORD:-dry-run-only}

trap 'printf "\nSomething failed. Fix the error above, then run ./deploy.sh again, or remove what was created with %s\n" "$CLEAN" >&2' ERR

# ---------- build ----------
note "Resource group"
run az group create --name "$RG" --location "$LOCATION" --tags "${TAGS[@]}" --output none

note "Virtual machine (this takes 1 to 3 minutes)"
VM_ARGS=(--resource-group "$RG" --name "$NAME" --location "$LOCATION" --image "$IMAGE" --size "$SIZE"
  --os-disk-size-gb "$DISK" --storage-sku "$SKU" --nsg-rule NONE --admin-username "$ADMIN_USER" --tags "${TAGS[@]}" --output none)
if [[ $OS == windows ]]; then VM_ARGS+=(--admin-password "$ADMIN_PASSWORD"); else VM_ARGS+=(--generate-ssh-keys); fi
if [[ $PUBLIC_IP == yes ]]; then VM_ARGS+=(--public-ip-sku Standard); else VM_ARGS+=(--public-ip-address ""); fi
# Secure Boot off so the NVIDIA kernel driver can load on Linux; the virtual TPM stays on.
if [[ $GPU == yes && $OS == linux ]]; then VM_ARGS+=(--security-type TrustedLaunch --enable-secure-boot false --enable-vtpm true); fi
if [[ $SPOT == yes ]]; then VM_ARGS+=(--priority Spot --max-price -1 --eviction-policy Deallocate); fi
run az vm create "${VM_ARGS[@]}"

note "Network security group rules"
if [[ $INBOUND_ADMIN == yes ]]; then
  run az network nsg rule create --resource-group "$RG" --nsg-name "${NAME}NSG" --name "allow-$PROTO-from-my-ip" \
    --priority 1000 --direction Inbound --access Allow --protocol Tcp \
    --source-address-prefixes "$MYIP/32" --destination-port-ranges "$ADMIN_PORT" --output none
fi
if [[ $WEB == yes ]]; then
  run az network nsg rule create --resource-group "$RG" --nsg-name "${NAME}NSG" --name allow-web \
    --priority 1010 --direction Inbound --access Allow --protocol Tcp \
    --source-address-prefixes Internet --destination-port-ranges 80 443 --output none
fi
[[ $INBOUND_ADMIN == no && $WEB == no ]] && echo "No inbound rules: nothing on the internet can start a connection to this VM."

if [[ $SCHED != always ]]; then
  note "Auto-shutdown at 19:00 $TZ_NAME"
  run az provider register --namespace Microsoft.DevTestLab --wait
  VM_ID=$(cap "/subscriptions/.../virtualMachines/$NAME" az vm show --resource-group "$RG" --name "$NAME" --query id --output tsv)
  run az resource create --resource-group "$RG" --resource-type Microsoft.DevTestLab/schedules \
    --name "shutdown-computevm-$NAME" --location "$LOCATION" --output none \
    --properties "{\"status\":\"Enabled\",\"taskType\":\"ComputeVmShutdownTask\",\"dailyRecurrence\":{\"time\":\"1900\"},\"timeZoneId\":\"$TZ_ID\",\"notificationSettings\":{\"status\":\"Disabled\",\"timeInMinutes\":30},\"targetResourceId\":\"$VM_ID\"}"
fi

if [[ $GPU == yes ]]; then
  note "NVIDIA driver (5 to 15 minutes)"
  EXT=NvidiaGpuDriverLinux; [[ $OS == windows ]] && EXT=NvidiaGpuDriverWindows
  run az vm extension set --resource-group "$RG" --vm-name "$NAME" --name "$EXT" --publisher Microsoft.HpcCompute --output none
fi

if [[ $BACKUP == yes ]]; then
  note "Backup (Recovery Services vault, daily default policy)"
  run az backup vault create --resource-group "$RG" --name "$NAME-vault" --location "$LOCATION" --output none
  run az backup protection enable-for-vm --resource-group "$RG" --vault-name "$NAME-vault" --vm "$NAME" --policy-name DefaultPolicy --output none
fi

STATE=".azure-$NAME.env"
if [[ $DRY == no ]]; then
  printf 'RG=%s\nNAME=%s\nVAULT=%s\nCOUNTRY=%s\n' "$RG" "$NAME" "$([[ $BACKUP == yes ]] && echo "$NAME-vault")" "$COUNTRY" > "$STATE"
fi

# ---------- connect ----------
note "Done"
IP=""
[[ $PUBLIC_IP == yes ]] && IP=$(cap 198.51.100.23 az vm show --show-details --resource-group "$RG" --name "$NAME" --query publicIps --output tsv)
if [[ $INBOUND_ADMIN == yes && $OS == linux ]]; then
  echo "Connect: ssh $ADMIN_USER@$IP   (the key is in ~/.ssh, created by --generate-ssh-keys)"
elif [[ $INBOUND_ADMIN == yes ]]; then
  echo "Connect: Remote Desktop to $IP as $ADMIN_USER"
else
  echo "Connect: Azure portal > Virtual machines > $NAME > Connect > Connect via Bastion, user $ADMIN_USER."
  echo "         The Bastion Developer tier is free where offered; Basic and Standard are billed by the hour."
fi
[[ $WEB == yes ]] && echo "Website: http://$IP once your web server is installed (add HTTPS with a certificate, such as Let's Encrypt)."
[[ $GPU == yes && $OS == linux ]] && echo "Check the GPU after the driver finishes: nvidia-smi"
echo "Remove everything when you finish: $CLEAN"
