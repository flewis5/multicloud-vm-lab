#!/usr/bin/env bash
# 8/24 Elite Cloud VM Lab: deploy a VM on Google Cloud in europe-west2 (London) or us-central1 (Iowa).
# Copyright 2026 Pitch & Create Limited, trading as 8/24 Elite IT Services. All rights reserved.
#
# Builds the VM in its own VPC network, so the default network's open SSH and RDP rules
# never apply to it. Admin access is through IAP or from your IP only, private VMs get
# Cloud NAT for updates, and GPU VMs use the Deep Learning VM image or RTX Virtual
# Workstation. It creates billable resources: run ./cleanup.sh --name <vm-name> when you finish.
set -euo pipefail

usage() {
  cat <<'EOF'
Usage: ./deploy.sh --workload NAME [options]

Workloads (the same as the lab's Plan tab):
  web      Website or web app: Linux, always on, static IP, HTTPS open
  dev      Dev, test or learning lab: Linux, stops every evening
  biz      Business app or database server: Windows, always on, no public IP, daily snapshots
  desk     Remote desktop or jump box: Windows, weekdays 08:00 to 19:00, no public IP
  design   Design workstation (NVIDIA L4 with RTX Virtual Workstation): Windows, weekdays 08:00 to 19:00
  airun    AI: run models on a GPU: Linux, always on, HTTPS open
  aitrain  AI: fine-tune or train on a GPU: Linux, stops itself after 12 hours

Options:
  --country uk|us                         uk: europe-west2 (London), London time (default)
                                          us: us-central1 (Iowa), schedules on US Eastern time
  --tier starter|recommended|performance  Size tier (default: recommended)
  --os linux|windows                      Override the workload's operating system
  --name NAME                             VM name (default: from the workload, such as web-01)
  --access myip|secure                    Admin from your public IP only, or through IAP (no open port)
  --project PROJECT_ID                    Project to use (default: gcloud's current project)
  --zone ZONE                             Zone to try (default: europe-west2-b then -a and -c,
                                          or us-central1-a then -b and -c)
  --spot                                  Spot VM: much cheaper, can be stopped with 30 seconds' notice
  --yes                                   Do not ask before creating anything
  --dry-run                               Print the commands instead of running them
  -h, --help                              Show this help
EOF
}

die() { printf 'Error: %s\n' "$*" >&2; exit 1; }
note() { printf '\n== %s\n' "$*"; }
DRY=no YES=no
q() { if [[ $1 =~ ^[A-Za-z0-9_./:=@,+-]+$ ]]; then printf '%s' "$1"; else printf "'%s'" "${1//\'/\'\\\'\'}"; fi; }
run() { if [[ $DRY == yes ]]; then local o=() a; for a in "$@"; do o+=("$(q "$a")"); done; printf '+ %s\n' "${o[*]}"; else "$@"; fi; }
cap() { local ph=$1; shift; if [[ $DRY == yes ]]; then local o=() a; for a in "$@"; do o+=("$(q "$a")"); done; printf '+ %s\n' "${o[*]}" >&2; printf '%s' "$ph"; else "$@"; fi; }

WORKLOAD="" TIER=recommended OS="" NAME="" ACCESS="" PROJECT="" ZONE_ARG="" SPOT=no COUNTRY=uk
while [[ $# -gt 0 ]]; do
  case "$1" in
    --workload) WORKLOAD=${2:-}; shift 2 ;;
    --country) COUNTRY=${2:-}; shift 2 ;;
    --tier) TIER=${2:-}; shift 2 ;;
    --os) OS=${2:-}; shift 2 ;;
    --name) NAME=${2:-}; shift 2 ;;
    --access) ACCESS=${2:-}; shift 2 ;;
    --project) PROJECT=${2:-}; shift 2 ;;
    --zone) ZONE_ARG=${2:-}; shift 2 ;;
    --spot) SPOT=yes; shift ;;
    --yes) YES=yes; shift ;;
    --dry-run) DRY=yes; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage; die "Unknown option: $1" ;;
  esac
done
[[ -n $WORKLOAD ]] || { usage; die "Choose a workload with --workload."; }

# Workload table. Prices: Linux list price, US$ an hour, checked 4 December 2026,
# in europe-west2 (RATES_UK) and us-central1 (RATES_US).
case "$WORKLOAD" in
  web)     W_OS=linux;   SCHED=always; DISK=30;  DTYPE=pd-balanced; WEB=yes; BACKUP=no;  W_PUBLIC=yes; W_ACCESS=myip;   W_NAME=web-01
           SIZES=(e2-small e2-medium n2-standard-4); RATES_UK=(0.021584 0.043168 0.250248); RATES_US=(0.016753 0.033506 0.194236) ;;
  dev)     W_OS=linux;   SCHED=evening; DISK=30; DTYPE=pd-standard; WEB=no;  BACKUP=no;  W_PUBLIC=yes; W_ACCESS=myip;   W_NAME=dev-01
           SIZES=(e2-micro e2-medium e2-standard-2); RATES_UK=(0.010792 0.043168 0.086336); RATES_US=(0.008376 0.033506 0.067011) ;;
  biz)     W_OS=windows; SCHED=always; DISK=128; DTYPE=pd-balanced; WEB=no;  BACKUP=yes; W_PUBLIC=no;  W_ACCESS=secure; W_NAME=app-01
           SIZES=(n2-standard-4 n2-highmem-4 n2-highmem-8); RATES_UK=(0.250248 0.337576 0.675152); RATES_US=(0.194236 0.262028 0.524056) ;;
  desk)    W_OS=windows; SCHED=office; DISK=128; DTYPE=pd-balanced; WEB=no;  BACKUP=no;  W_PUBLIC=no;  W_ACCESS=secure; W_NAME=jump-01
           SIZES=(e2-standard-2 n2-standard-4 n2-standard-8); RATES_UK=(0.086336 0.250248 0.500496); RATES_US=(0.067011 0.194236 0.388472) ;;
  design)  W_OS=windows; SCHED=office; DISK=256; DTYPE=pd-balanced; WEB=no;  BACKUP=no;  W_PUBLIC=no;  W_ACCESS=secure; W_NAME=design-01
           SIZES=(g2-standard-4 g2-standard-8 g2-standard-16); RATES_UK=(0.804789 0.971925 1.306195); RATES_US=(0.706832 0.853624 1.147208) ;;
  airun)   W_OS=linux;   SCHED=always; DISK=256; DTYPE=pd-balanced; WEB=yes; BACKUP=no;  W_PUBLIC=yes; W_ACCESS=myip;   W_NAME=ai-run-01
           SIZES=(g2-standard-4 g2-standard-8 a2-ultragpu-1g); RATES_UK=(0.804789 0.971925 6.526873); RATES_US=(0.706832 0.853624 5.068798) ;;
  aitrain) W_OS=linux;   SCHED=burst;  DISK=500; DTYPE=pd-balanced; WEB=no;  BACKUP=no;  W_PUBLIC=yes; W_ACCESS=myip;   W_NAME=ai-train-01
           SIZES=(g2-standard-8 a2-ultragpu-1g a3-highgpu-8g); RATES_UK=(0.971925 6.526873 100.918071); RATES_US=(0.853624 5.068798 88.49) ;;
  *) die "Unknown workload '$WORKLOAD'. Use web, dev, biz, desk, design, airun or aitrain." ;;
esac
case "$TIER" in starter) T=0 ;; recommended) T=1 ;; performance) T=2 ;; *) die "Tier must be starter, recommended or performance." ;; esac
case "$COUNTRY" in
  uk) REGION=europe-west2; ZONES=(europe-west2-b europe-west2-a europe-west2-c); SCHED_TZ=Europe/London;    TZ_NAME="London time";     RATES=("${RATES_UK[@]}") ;;
  us) REGION=us-central1;  ZONES=(us-central1-a us-central1-b us-central1-c);   SCHED_TZ=America/New_York; TZ_NAME="US Eastern time"; RATES=("${RATES_US[@]}") ;;
  *) die "--country must be uk or us." ;;
esac
OS=${OS:-$W_OS}; ACCESS=${ACCESS:-$W_ACCESS}; NAME=${NAME:-$W_NAME}
[[ $OS == linux || $OS == windows ]] || die "--os must be linux or windows."
[[ $ACCESS == myip || $ACCESS == secure ]] || die "--access must be myip or secure."
[[ $NAME =~ ^[a-z][a-z0-9-]{1,40}[a-z0-9]$ ]] || die "Use a name of lower-case letters, numbers and hyphens, such as web-01."
SIZE=${SIZES[$T]}; RATE=${RATES[$T]}
GPU=no; [[ $SIZE == g2-* || $SIZE == a2-* || $SIZE == a3-* ]] && GPU=yes
if [[ $OS == windows ]]; then
  [[ $SIZE != e2-micro ]] || die "Windows needs at least 2 GB of RAM. Use --tier recommended."
  [[ $DISK -ge 128 ]] || DISK=128
  [[ $GPU == no || $SIZE == g2-* ]] || die "Windows GPU workstations here use G2 (NVIDIA L4) machine types. Use --tier starter or recommended."
fi
PUBLIC=$W_PUBLIC
[[ $PUBLIC == no ]] && ACCESS=secure
ADMIN_PORT=22; [[ $OS == windows ]] && ADMIN_PORT=3389
case "$SCHED" in always) HOURS=730 ;; evening|office) HOURS=220 ;; burst) HOURS=40 ;; esac
[[ -n $ZONE_ARG ]] && ZONES=("$ZONE_ARG")
NET="$NAME-net"; SUBNET="$NAME-subnet"

if [[ $OS == windows ]]; then IMG_FAMILY=windows-2022; IMG_PROJECT=windows-cloud
elif [[ $GPU == yes ]]; then IMG_FAMILY=common-cu129-ubuntu-2404-nvidia-580; IMG_PROJECT=deeplearning-platform-release
else IMG_FAMILY=ubuntu-2404-lts-amd64; IMG_PROJECT=ubuntu-os-cloud; fi

# ---------- checks ----------
if [[ $DRY == no ]]; then
  command -v gcloud >/dev/null || die "The Google Cloud CLI is not installed. See https://cloud.google.com/sdk/docs/install"
  ACCOUNT=$(gcloud config get-value account 2>/dev/null || true)
  [[ -n $ACCOUNT ]] || die "Sign in first with: gcloud auth login"
  PROJECT=${PROJECT:-$(gcloud config get-value project 2>/dev/null || true)}
  [[ -n $PROJECT ]] || die "Set a project with --project or: gcloud config set project PROJECT_ID"
  if [[ $GPU == yes && $OS == linux ]]; then
    # Deep Learning VM image families change with each CUDA release: pick the newest Ubuntu 24.04 one.
    NEWEST=$(gcloud compute images list --project=deeplearning-platform-release --no-standard-images \
      --filter="family~^common-cu[0-9]+-ubuntu-2404-nvidia" --sort-by=~creationTimestamp --limit=1 --format='value(family)' 2>/dev/null || true)
    [[ -n $NEWEST ]] && IMG_FAMILY=$NEWEST
  fi
else
  ACCOUNT=you@example.com; PROJECT=${PROJECT:-your-project-id}
fi
OWNER=$(printf '%s' "${ACCOUNT%@*}" | tr '[:upper:]' '[:lower:]' | tr -c 'a-z0-9_-' '-' | cut -c1-60)
MYIP=""
if [[ $ACCESS == myip ]]; then
  MYIP=$(cap 203.0.113.25 curl -fsS https://api.ipify.org)
  [[ $MYIP =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "Could not work out your public IP. Use --access secure instead."
fi

COST=$(awk -v r="$RATE" -v h="$HOURS" 'BEGIN { printf "%.2f", r * h }')
GBP=""; [[ $COUNTRY == uk ]] && GBP=$(awk -v r="$RATE" -v h="$HOURS" 'BEGIN { printf " (about £%.2f at 0.75 to the dollar)", r * h * 0.75 }')
note "Plan"
cat <<EOF
  Project:    $PROJECT
  Workload:   $WORKLOAD ($TIER tier), $OS
  Size:       $SIZE in $REGION, about US\$$RATE an hour on Linux list price
  Hours:      about $HOURS a month, so roughly US\$$COST$GBP for compute$([[ $OS == windows ]] && printf ' plus the Windows licence' || true)
  Image:      $IMG_PROJECT/$IMG_FAMILY
  Disk:       $DISK GB $DTYPE
  Network:    new VPC $NET (the default network's open rules do not apply)
  Admin:      $([[ $ACCESS == myip ]] && echo "port $ADMIN_PORT from $MYIP only" || echo "IAP TCP forwarding (no port open to the internet)")
  Public IP:  $([[ $PUBLIC == yes ]] && { [[ $WEB == yes ]] && echo "static" || echo "ephemeral"; } || echo "none (Cloud NAT for outbound updates)")
  Web ports:  $([[ $WEB == yes ]] && echo "80 and 443 open to everyone" || echo closed)
  Schedule:   $(case $SCHED in always) echo "none (runs 24/7)" ;; evening) echo "stops every day at 19:00 $TZ_NAME" ;; office) echo "weekdays 08:00 to 19:00 $TZ_NAME" ;; burst) echo "stops itself after 12 hours" ;; esac)
  Spot:       $SPOT
EOF
[[ $GPU == yes ]] && echo "  GPUs need quota (GPUS_ALL_REGIONS and the regional L4 or A100 quota). Free trial accounts cannot use GPUs."
if [[ $DRY == no && $YES == no ]]; then
  read -r -p "Create these billable resources? [y/N] " ans
  [[ $ans =~ ^[yY]([eE][sS])?$ ]] || { echo "Cancelled."; exit 1; }
fi
CLEAN="./cleanup.sh --name $NAME"; [[ $COUNTRY == us ]] && CLEAN+=" --country us"
trap 'printf "\nSomething failed. Fix the error above, then remove what was created with: %s\n" "$CLEAN" >&2' ERR

STATE=".gcp-$NAME.env"
save() { [[ $DRY == yes ]] || printf '%s=%s\n' "$1" "$2" >> "$STATE"; }
if [[ $DRY == no ]]; then : > "$STATE"; fi
save PROJECT "$PROJECT"; save REGION "$REGION"; save NAME "$NAME"; save COUNTRY "$COUNTRY"
P=(--project="$PROJECT" --quiet)

# ---------- build ----------
note "Compute Engine API"
run gcloud services enable compute.googleapis.com --project="$PROJECT"

note "Network"
run gcloud compute networks create "$NET" --subnet-mode=custom "${P[@]}"; save NET "$NET"
run gcloud compute networks subnets create "$SUBNET" --network="$NET" --region="$REGION" --range=10.20.0.0/24 --enable-private-ip-google-access "${P[@]}"; save SUBNET "$SUBNET"

note "Firewall rules"
if [[ $ACCESS == secure ]]; then
  run gcloud compute firewall-rules create "$NAME-allow-iap" --network="$NET" --direction=INGRESS --action=ALLOW \
    --rules="tcp:$ADMIN_PORT" --source-ranges=35.235.240.0/20 --target-tags=admin "${P[@]}"; save RULE_ADMIN "$NAME-allow-iap"
else
  run gcloud compute firewall-rules create "$NAME-allow-admin" --network="$NET" --direction=INGRESS --action=ALLOW \
    --rules="tcp:$ADMIN_PORT" --source-ranges="$MYIP/32" --target-tags=admin "${P[@]}"; save RULE_ADMIN "$NAME-allow-admin"
fi
if [[ $WEB == yes ]]; then
  run gcloud compute firewall-rules create "$NAME-allow-web" --network="$NET" --direction=INGRESS --action=ALLOW \
    --rules=tcp:80,tcp:443 --source-ranges=0.0.0.0/0 --target-tags=web "${P[@]}"; save RULE_WEB "$NAME-allow-web"
fi

NIC="subnet=$SUBNET"
[[ $GPU == yes ]] && NIC+=",nic-type=GVNIC"
if [[ $PUBLIC == no ]]; then
  note "Cloud NAT, so the private VM can reach updates"
  run gcloud compute routers create "$NAME-router" --network="$NET" --region="$REGION" "${P[@]}"; save ROUTER "$NAME-router"
  run gcloud compute routers nats create "$NAME-nat" --router="$NAME-router" --region="$REGION" \
    --auto-allocate-nat-external-ips --nat-all-subnet-ip-ranges "${P[@]}"
  NIC+=",no-address"
elif [[ $WEB == yes ]]; then
  note "Static external IP"
  run gcloud compute addresses create "$NAME-ip" --region="$REGION" "${P[@]}"; save ADDRESS "$NAME-ip"
  ADDR=$(cap 34.89.10.20 gcloud compute addresses describe "$NAME-ip" --region="$REGION" --project="$PROJECT" --format='value(address)')
  NIC+=",address=$ADDR"
fi

NTAGS="admin"; [[ $WEB == yes ]] && NTAGS+=",web"
ARGS=(--machine-type="$SIZE" --network-interface="$NIC" --image-family="$IMG_FAMILY" --image-project="$IMG_PROJECT"
  --boot-disk-size="${DISK}GB" --boot-disk-type="$DTYPE" --tags="$NTAGS"
  --labels="project=$WORKLOAD,owner=$OWNER,created-by=cloud-vm-lab")
META=()
[[ $OS == linux ]] && META+=(enable-oslogin=TRUE)
[[ $GPU == yes && $OS == linux ]] && META+=(install-nvidia-driver=True)
[[ ${#META[@]} -gt 0 ]] && ARGS+=(--metadata="$(IFS=,; echo "${META[*]}")")
# GPU VMs cannot live-migrate, so they stop for host maintenance instead.
[[ $GPU == yes ]] && ARGS+=(--maintenance-policy=TERMINATE)
# Windows on G2: the vWS accelerator type turns on the NVIDIA RTX Virtual Workstation licence.
[[ $GPU == yes && $OS == windows ]] && ARGS+=("--accelerator=type=nvidia-l4-vws,count=1")
STOPPING=no
[[ $SPOT == yes ]] && { ARGS+=(--provisioning-model=SPOT); STOPPING=yes; }
[[ $SCHED == burst ]] && { ARGS+=(--max-run-duration=12h); STOPPING=yes; }
[[ $STOPPING == yes ]] && ARGS+=(--instance-termination-action=STOP)

note "VM instance"
ZONE=""
for z in "${ZONES[@]}"; do
  if run gcloud compute instances create "$NAME" --zone="$z" "${ARGS[@]}" "${P[@]}"; then ZONE=$z; break; fi
  echo "Could not create it in $z (often no capacity for this machine type there). Trying the next zone..." >&2
done
[[ -n $ZONE ]] || die "No zone in $REGION could create $SIZE. Check quota, or try again later."
save ZONE "$ZONE"

if [[ $SCHED == evening || $SCHED == office ]]; then
  note "Instance schedule ($TZ_NAME)"
  SCHED_ARGS=(--vm-stop-schedule="0 19 * * *")
  [[ $SCHED == office ]] && SCHED_ARGS=(--vm-start-schedule="0 8 * * 1-5" --vm-stop-schedule="0 19 * * 1-5")
  run gcloud compute resource-policies create instance-schedule "$NAME-schedule" --region="$REGION" --timezone="$SCHED_TZ" "${SCHED_ARGS[@]}" "${P[@]}"
  save SCHEDULE "$NAME-schedule"
  # The Compute Engine service agent needs permission to start and stop VMs for the schedule to work.
  PNUM=$(cap 123456789012 gcloud projects describe "$PROJECT" --format='value(projectNumber)')
  run gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:service-$PNUM@compute-system.iam.gserviceaccount.com" \
    --role=roles/compute.instanceAdmin.v1 --condition=None --quiet --format=none \
    || echo "Could not grant the schedule permission (you need IAM admin rights). The schedule will not run until it is granted." >&2
  run gcloud compute instances add-resource-policies "$NAME" --zone="$ZONE" --resource-policies="$NAME-schedule" "${P[@]}"
fi

if [[ $BACKUP == yes ]]; then
  note "Daily snapshots, kept for 14 days"
  run gcloud compute resource-policies create snapshot-schedule "$NAME-daily-backup" --region="$REGION" \
    --max-retention-days=14 --daily-schedule --start-time=02:00 --storage-location="$REGION" "${P[@]}"
  save SNAPSHOTS "$NAME-daily-backup"
  run gcloud compute disks add-resource-policies "$NAME" --zone="$ZONE" --resource-policies="$NAME-daily-backup" "${P[@]}"
fi

# ---------- connect ----------
note "Done"
if [[ $OS == linux ]]; then
  echo "Connect: gcloud compute ssh $NAME --zone=$ZONE --project=$PROJECT$([[ $ACCESS == secure ]] && printf ' --tunnel-through-iap' || true)"
  [[ $GPU == yes ]] && echo "The NVIDIA driver installs on first boot (a few minutes). Then check it with: nvidia-smi"
else
  echo "Set a Windows password: gcloud compute reset-windows-password $NAME --zone=$ZONE --user=labadmin --project=$PROJECT"
  if [[ $ACCESS == secure ]]; then
    echo "Open RDP through IAP:   gcloud compute start-iap-tunnel $NAME 3389 --local-host-port=localhost:3389 --zone=$ZONE --project=$PROJECT"
    echo "Then point Remote Desktop at localhost:3389."
  else
    echo "Then use Remote Desktop to the VM's external IP (VM instances page)."
  fi
  [[ $GPU == yes ]] && echo "Install the NVIDIA RTX Virtual Workstation driver inside Windows: see https://cloud.google.com/compute/docs/gpus/install-grid-drivers"
fi
[[ $WEB == yes ]] && echo "Website: http://$ADDR once your web server is installed."
echo "Remove everything when you finish: $CLEAN"
