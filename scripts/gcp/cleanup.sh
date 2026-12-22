#!/usr/bin/env bash
# 8/24 Elite Cloud VM Lab: remove a VM made by deploy.sh on Google Cloud.
# Copyright 2026 Pitch & Create Limited, trading as 8/24 Elite IT Services. All rights reserved.
#
# Deletes the VM and its boot disk, the schedules, any snapshots they made, the firewall
# rules, Cloud NAT and router, the static IP, the subnet and the VPC network.
set -euo pipefail

usage() {
  cat <<'EOF'
Usage: ./cleanup.sh --name VM-NAME [--project PROJECT_ID] [--country uk|us] [--zone ZONE] [--yes] [--dry-run]

  --name NAME       The VM name you deployed, such as web-01
  --project ID      Only needed if the .gcp-NAME.env file from deploy.sh is missing
  --country uk|us   Only needed if the .gcp-NAME.env file is missing: uk is europe-west2 (default), us is us-central1
  --zone ZONE       Only needed if the .gcp-NAME.env file is missing (default europe-west2-b or us-central1-a)
  --yes             Do not ask before deleting
  --dry-run         Print the commands instead of running them
EOF
}
die() { printf 'Error: %s\n' "$*" >&2; exit 1; }
DRY=no YES=no NAME="" PROJECT="" ZONE="" COUNTRY=uk
run() { if [[ $DRY == yes ]]; then printf '+ %s\n' "$*"; else "$@"; fi; }
try() { run "$@" || printf 'Skipped (not found or already deleted): %s\n' "$*" >&2; }
while [[ $# -gt 0 ]]; do
  case "$1" in
    --name) NAME=${2:-}; shift 2 ;;
    --project) PROJECT=${2:-}; shift 2 ;;
    --zone) ZONE=${2:-}; shift 2 ;;
    --country) COUNTRY=${2:-}; shift 2 ;;
    --yes) YES=yes; shift ;;
    --dry-run) DRY=yes; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage; die "Unknown option: $1" ;;
  esac
done
[[ -n $NAME ]] || { usage; die "Say which VM with --name."; }

STATE=".gcp-$NAME.env"
val() { [[ -f $STATE ]] && sed -n "s/^$1=//p" "$STATE" | tail -1 || true; }
case "$COUNTRY" in uk) DEF_REGION=europe-west2; DEF_ZONE=europe-west2-b ;; us) DEF_REGION=us-central1; DEF_ZONE=us-central1-a ;; *) die "--country must be uk or us." ;; esac
REGION=$(val REGION); REGION=${REGION:-$DEF_REGION}
PROJECT=${PROJECT:-$(val PROJECT)}; ZONE=${ZONE:-$(val ZONE)}; ZONE=${ZONE:-$DEF_ZONE}
[[ $ZONE == "$REGION"-* ]] || REGION=${ZONE%-*}
NET=$(val NET); SUBNET=$(val SUBNET); ROUTER=$(val ROUTER); ADDRESS=$(val ADDRESS)
SCHEDULE=$(val SCHEDULE); SNAPSHOTS=$(val SNAPSHOTS); RULES=("$(val RULE_ADMIN)" "$(val RULE_WEB)")
if [[ ! -f $STATE ]]; then
  # No state file: use the names deploy.sh always uses.
  NET="$NAME-net"; SUBNET="$NAME-subnet"; ROUTER="$NAME-router"; ADDRESS="$NAME-ip"
  SCHEDULE="$NAME-schedule"; SNAPSHOTS="$NAME-daily-backup"; RULES=("$NAME-allow-iap" "$NAME-allow-admin" "$NAME-allow-web")
fi
if [[ $DRY == no ]]; then
  command -v gcloud >/dev/null || die "The Google Cloud CLI is not installed."
  PROJECT=${PROJECT:-$(gcloud config get-value project 2>/dev/null || true)}
fi
PROJECT=${PROJECT:-your-project-id}
P=(--project="$PROJECT" --quiet)

echo "This deletes VM $NAME in $ZONE and everything deploy.sh made for it in project $PROJECT."
if [[ $DRY == no && $YES == no ]]; then
  read -r -p "Type the VM name ($NAME) to confirm: " ans
  [[ $ans == "$NAME" ]] || { echo "Cancelled."; exit 1; }
fi

try gcloud compute instances delete "$NAME" --zone="$ZONE" --delete-disks=all "${P[@]}"
[[ -n $SCHEDULE ]] && try gcloud compute resource-policies delete "$SCHEDULE" --region="$REGION" "${P[@]}"
if [[ -n $SNAPSHOTS ]]; then
  try gcloud compute resource-policies delete "$SNAPSHOTS" --region="$REGION" "${P[@]}"
  if [[ $DRY == no ]]; then
    mapfile -t SNAPS < <(gcloud compute snapshots list --project="$PROJECT" --filter="sourceDisk~/disks/$NAME\$" --format='value(name)' 2>/dev/null || true)
    [[ ${#SNAPS[@]} -gt 0 && -n ${SNAPS[0]} ]] && try gcloud compute snapshots delete "${SNAPS[@]}" "${P[@]}"
  else
    echo "+ gcloud compute snapshots delete <each snapshot of disk $NAME>"
  fi
fi
for r in "${RULES[@]}"; do [[ -n $r ]] && try gcloud compute firewall-rules delete "$r" "${P[@]}"; done
[[ -n $ROUTER ]] && try gcloud compute routers delete "$ROUTER" --region="$REGION" "${P[@]}"
[[ -n $ADDRESS ]] && try gcloud compute addresses delete "$ADDRESS" --region="$REGION" "${P[@]}"
[[ -n $SUBNET ]] && try gcloud compute networks subnets delete "$SUBNET" --region="$REGION" "${P[@]}"
[[ -n $NET ]] && try gcloud compute networks delete "$NET" "${P[@]}"
[[ $DRY == yes ]] || rm -f "$STATE"
echo "Done. The IAM grant for instance schedules was left in place, as other schedules may use it."
