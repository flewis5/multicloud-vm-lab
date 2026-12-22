#!/usr/bin/env bash
# 8/24 Elite Cloud VM Lab: remove an instance made by deploy.sh on AWS.
# Copyright 2026 Pitch & Create Limited, trading as 8/24 Elite IT Services. All rights reserved.
#
# Terminates the instance (its root volume goes with it), then deletes the schedules, the
# snapshot policy and its snapshots, the VPC endpoints, the security groups and the key pair.
# The shared IAM roles (cloud-vm-lab-ssm, cloud-vm-lab-scheduler) are kept for next time.
set -euo pipefail

usage() {
  cat <<'EOF'
Usage: ./cleanup.sh --name VM-NAME [--yes] [--dry-run]

  --name NAME   The instance name you deployed, such as web-01. Uses the .aws-NAME.env file
                from deploy.sh, or finds the instance by its Name tag.
  --country     uk (eu-west-2, the default) or us (us-east-1). Only needed when the
                .aws-NAME.env file is missing or was made before the lab added countries
  --yes         Do not ask before deleting
  --dry-run     Print the commands instead of running them
EOF
}
die() { printf 'Error: %s\n' "$*" >&2; exit 1; }
DRY=no YES=no NAME="" COUNTRY=uk
run() { if [[ $DRY == yes ]]; then printf '+ %s\n' "$*" >&2; else "$@"; fi; } # dry-run lines go to stderr, so >/dev/null never hides them
try() { run "$@" || printf 'Skipped (not found or already deleted): %s\n' "$*" >&2; }
while [[ $# -gt 0 ]]; do
  case "$1" in
    --name) NAME=${2:-}; shift 2 ;;
    --country) COUNTRY=${2:-}; shift 2 ;;
    --yes) YES=yes; shift ;;
    --dry-run) DRY=yes; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage; die "Unknown option: $1" ;;
  esac
done
[[ -n $NAME ]] || { usage; die "Say which instance with --name."; }
STATE=".aws-$NAME.env"
vals() { [[ -f $STATE ]] && sed -n "s/^$1=//p" "$STATE" || true; }
case "$COUNTRY" in uk) REGION=eu-west-2 ;; us) REGION=us-east-1 ;; *) die "--country must be uk or us." ;; esac
SAVED=$(vals REGION | tail -1); REGION=${SAVED:-$REGION}
export AWS_REGION="$REGION" AWS_DEFAULT_REGION="$REGION"
IID=$(vals IID | tail -1); SG=$(vals SG | tail -1); EPSG=$(vals EPSG | tail -1); DLM=$(vals DLM | tail -1)
mapfile -t ENDPOINTS < <(vals ENDPOINT)
mapfile -t SCHEDULES < <(vals SCHEDULE)
if [[ $DRY == no ]]; then
  command -v aws >/dev/null || die "The AWS CLI is not installed."
  aws sts get-caller-identity --output text >/dev/null 2>&1 || die "Sign in first with: aws configure sso"
  if [[ -z $IID ]]; then
    IID=$(aws ec2 describe-instances --filters "Name=tag:Name,Values=$NAME" "Name=tag:created-by,Values=cloud-vm-lab" \
      "Name=instance-state-name,Values=pending,running,stopping,stopped" --query 'Reservations[].Instances[].InstanceId' --output text)
    [[ $IID != *[[:space:]]* ]] || die "More than one instance is called $NAME. Delete them in the console."
  fi
  [[ -n $SG ]] || SG=$(aws ec2 describe-security-groups --filters "Name=group-name,Values=$NAME-sg" --query 'SecurityGroups[0].GroupId' --output text 2>/dev/null || true)
  [[ $SG == None ]] && SG=""
  [[ ${#SCHEDULES[@]} -gt 0 && -n ${SCHEDULES[0]} ]] || SCHEDULES=("$NAME-stop" "$NAME-start")
fi
[[ -n $IID || $DRY == yes ]] || echo "No running or stopped instance called $NAME was found; cleaning up the rest."

echo "This terminates ${IID:-<instance>} ($NAME) and deletes what deploy.sh made for it in $REGION."
if [[ $DRY == no && $YES == no ]]; then
  read -r -p "Type the instance name ($NAME) to confirm: " ans
  [[ $ans == "$NAME" ]] || { echo "Cancelled."; exit 1; }
fi

if [[ -n $IID || $DRY == yes ]]; then
  run aws ec2 terminate-instances --instance-ids "${IID:-<instance-id>}" --output text >/dev/null
  echo "Waiting for the instance to terminate (a minute or two)..."
  run aws ec2 wait instance-terminated --instance-ids "${IID:-<instance-id>}"
fi
for s in "${SCHEDULES[@]}"; do [[ -n $s ]] && try aws scheduler delete-schedule --name "$s"; done
if [[ -n $DLM ]]; then
  try aws dlm delete-lifecycle-policy --policy-id "$DLM"
  if [[ $DRY == no ]]; then
    for snap in $(aws ec2 describe-snapshots --owner-ids self --filters "Name=tag:cloud-vm-lab-backup,Values=$NAME" --query 'Snapshots[].SnapshotId' --output text); do
      try aws ec2 delete-snapshot --snapshot-id "$snap"
    done
  else
    echo "+ aws ec2 delete-snapshot --snapshot-id <each snapshot tagged cloud-vm-lab-backup=$NAME>"
  fi
fi
for ep in "${ENDPOINTS[@]}"; do [[ -n $ep ]] && try aws ec2 delete-vpc-endpoints --vpc-endpoint-ids "$ep" --output text; done
if [[ ${#ENDPOINTS[@]} -gt 0 && -n ${ENDPOINTS[0]} && $DRY == no ]]; then
  echo "Waiting for the VPC endpoints to be removed..."; sleep 60
fi
[[ -n $EPSG ]] && try aws ec2 delete-security-group --group-id "$EPSG"
[[ -n $SG ]] && try aws ec2 delete-security-group --group-id "$SG"
try aws ec2 delete-key-pair --key-name "$NAME-key" --output text
[[ $DRY == yes ]] || rm -f "$STATE"
[[ -f $NAME-key.pem ]] && echo "The private key file $NAME-key.pem is still here: delete it once you no longer need it."
echo "Done. Check Billing > Bills over the next day to confirm nothing is still running."
