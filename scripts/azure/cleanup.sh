#!/usr/bin/env bash
# 8/24 Elite Cloud VM Lab: remove a VM made by deploy.sh on Microsoft Azure.
# Copyright 2026 Pitch & Create Limited, trading as 8/24 Elite IT Services. All rights reserved.
#
# Deletes the whole resource group: VM, disks, network card, public IP, network security
# group, virtual network, shutdown schedule and backup vault. Nothing is left billing.
set -euo pipefail

usage() {
  cat <<'EOF'
Usage: ./cleanup.sh --name VM-NAME [--country uk|us] [--yes] [--dry-run]

  --name NAME   The VM name you deployed, such as web-01
  --country     uk (group rg-NAME-uks, the default) or us (group rg-NAME-eus). Only needed
                when the .azure-NAME.env file that deploy.sh wrote is not in this folder
  --yes         Do not ask before deleting
  --dry-run     Print the commands instead of running them
EOF
}
die() { printf 'Error: %s\n' "$*" >&2; exit 1; }
warn() { printf 'Warning: %s\n' "$*" >&2; }
DRY=no YES=no NAME="" COUNTRY=uk
run() { if [[ $DRY == yes ]]; then printf '+ %s\n' "$*"; else "$@"; fi; }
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
[[ -n $NAME ]] || { usage; die "Say which VM with --name."; }

case "$COUNTRY" in uk) RG="rg-$NAME-uks" ;; us) RG="rg-$NAME-eus" ;; *) die "--country must be uk or us." ;; esac
VAULT=""
STATE=".azure-$NAME.env"
if [[ -f $STATE ]]; then
  RG=$(sed -n 's/^RG=//p' "$STATE"); VAULT=$(sed -n 's/^VAULT=//p' "$STATE")
fi

if [[ $DRY == no ]]; then
  command -v az >/dev/null || die "The Azure CLI is not installed."
  az account show --output none 2>/dev/null || die "Sign in first with: az login"
  az group show --name "$RG" --output none 2>/dev/null || die "Resource group $RG was not found. Nothing to delete."
  [[ -n $VAULT ]] || VAULT=$(az backup vault list --resource-group "$RG" --query '[0].name' --output tsv 2>/dev/null || true)
fi

echo "This deletes resource group $RG and everything in it.${VAULT:+ Backups in vault $VAULT are deleted too.}"
if [[ $DRY == no && $YES == no ]]; then
  read -r -p "Delete it? Type the VM name ($NAME) to confirm: " ans
  [[ $ans == "$NAME" ]] || { echo "Cancelled."; exit 1; }
fi

if [[ -n $VAULT ]]; then
  # A vault with protected items (or soft-deleted backups) blocks the group delete,
  # so switch soft delete off and remove the backup data first.
  run az backup vault backup-properties set --resource-group "$RG" --name "$VAULT" --soft-delete-feature-state Disable --output none \
    || warn "Could not switch off soft delete. If the group delete fails, wait 14 days or remove the items in the portal."
  run az backup protection disable --resource-group "$RG" --vault-name "$VAULT" --container-name "$NAME" --item-name "$NAME" \
    --backup-management-type AzureIaasVM --workload-type VM --delete-backup-data true --yes --output none \
    || warn "Could not stop backup protection (it may already be off, or a backup job is still running)."
fi

echo "Deleting $RG (this takes a few minutes)..."
run az group delete --name "$RG" --yes
[[ $DRY == yes ]] || rm -f "$STATE"
echo "Deleted. Check Cost Management over the next day to confirm nothing is still billing."
