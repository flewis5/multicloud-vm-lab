#!/usr/bin/env bash
# 8/24 Elite Cloud VM Lab: deploy a VM on AWS in eu-west-2 (London) or us-east-1 (N. Virginia).
# Copyright 2026 Pitch & Create Limited, trading as 8/24 Elite IT Services. All rights reserved.
#
# Launches one EC2 instance sized for a workload in the default VPC, with its own security
# group, an encrypted gp3 root volume, metadata v2 only, Session Manager for admin access
# where nothing should be open, EventBridge Scheduler to stop it, and snapshots for business
# servers. It creates billable resources: run ./cleanup.sh --name <vm-name> when you finish.
set -euo pipefail

usage() {
  cat <<'EOF'
Usage: ./deploy.sh --workload NAME [options]

Workloads (the same as the lab's Plan tab):
  web      Website or web app: Linux, always on, HTTPS open
  dev      Dev, test or learning lab: Linux, stops every day at 19:00 local time
  biz      Business app or database server: Windows, always on, nothing open, daily snapshots
  desk     Remote desktop or jump box: Windows, weekdays 08:00 to 19:00, nothing open
  design   Design workstation with an NVIDIA GPU: Windows, weekdays 08:00 to 19:00, nothing open
  airun    AI: run models on a GPU: Linux, always on, HTTPS open
  aitrain  AI: fine-tune or train on a GPU: Linux, stops itself 12 hours after launch

Options:
  --country uk|us                         uk: eu-west-2 (London), London time (default)
                                          us: us-east-1 (N. Virginia), US Eastern time
  --tier starter|recommended|performance  Size tier (default: recommended)
  --os linux|windows                      Override the workload's operating system
  --name NAME                             Instance name (default: from the workload, such as web-01)
  --access myip|secure                    Admin from your public IP only, or Session Manager (no open port)
  --private                               No public IP at all: adds Session Manager VPC endpoints
                                          (read scripts/README.md first)
  --spot                                  Spot pricing: much cheaper, can be interrupted
  --yes                                   Do not ask before creating anything
  --dry-run                               Print the commands instead of running them
  -h, --help                              Show this help
EOF
}

die() { printf 'Error: %s\n' "$*" >&2; exit 1; }
note() { printf '\n== %s\n' "$*"; }
DRY=no YES=no
q() { if [[ $1 =~ ^[A-Za-z0-9_./:=@,+-]+$ ]]; then printf '%s' "$1"; else printf "'%s'" "${1//\'/\'\\\'\'}"; fi; }
run() { if [[ $DRY == yes ]]; then local o=() a; for a in "$@"; do o+=("$(q "$a")"); done; printf '+ %s\n' "${o[*]}" >&2; else "$@"; fi; } # dry-run lines go to stderr, so >/dev/null never hides them
cap() { local ph=$1; shift; if [[ $DRY == yes ]]; then [[ $1 == run || $1 == retry ]] && shift; local o=() a; for a in "$@"; do o+=("$(q "$a")"); done; printf '+ %s\n' "${o[*]}" >&2; printf '%s' "$ph"; else "$@"; fi; }
retry() { # IAM changes take a few seconds to reach EC2 and EventBridge, so retry a few times
  local n
  for n in 1 2 3 4 5 6; do
    if run "$@"; then return 0; fi
    [[ $n -lt 6 ]] && { echo "Waiting for IAM to catch up..." >&2; sleep 10; }
  done
  return 1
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

# Workload table. Prices: Linux On-Demand, US$ an hour, checked 4 December 2026,
# in eu-west-2 (RATES_UK) and us-east-1 (RATES_US).
case "$WORKLOAD" in
  web)     W_OS=linux;   SCHED=always;  DISK=30;  WEB=yes; BACKUP=no;  W_ACCESS=myip;   W_NAME=web-01
           SIZES=(t3.small t3.medium m7i.xlarge); RATES_UK=(0.0236 0.0472 0.2331); RATES_US=(0.0208 0.0416 0.2016) ;;
  dev)     W_OS=linux;   SCHED=evening; DISK=30;  WEB=no;  BACKUP=no;  W_ACCESS=myip;   W_NAME=dev-01
           SIZES=(t3.micro t3.medium t3.large); RATES_UK=(0.0118 0.0472 0.0944); RATES_US=(0.0104 0.0416 0.0832) ;;
  biz)     W_OS=windows; SCHED=always;  DISK=128; WEB=no;  BACKUP=yes; W_ACCESS=secure; W_NAME=app-01
           SIZES=(m7i.xlarge r7i.xlarge r7i.2xlarge); RATES_UK=(0.2331 0.3108 0.6216); RATES_US=(0.2016 0.2646 0.5292) ;;
  desk)    W_OS=windows; SCHED=office;  DISK=128; WEB=no;  BACKUP=no;  W_ACCESS=secure; W_NAME=jump-01
           SIZES=(t3.large m7i.xlarge m7i.2xlarge); RATES_UK=(0.0944 0.2331 0.4662); RATES_US=(0.0832 0.2016 0.4032) ;;
  design)  W_OS=windows; SCHED=office;  DISK=256; WEB=no;  BACKUP=no;  W_ACCESS=secure; W_NAME=design-01
           SIZES=(g4dn.xlarge g4dn.2xlarge g5.4xlarge); RATES_UK=(0.615 0.88 2.0615); RATES_US=(0.526 0.752 1.624) ;;
  airun)   W_OS=linux;   SCHED=always;  DISK=256; WEB=yes; BACKUP=no;  W_ACCESS=myip;   W_NAME=ai-run-01
           SIZES=(g4dn.xlarge g6.xlarge p5.4xlarge); RATES_UK=(0.615 1.0216 8.944); RATES_US=(0.526 0.8048 6.88) ;;
  aitrain) W_OS=linux;   SCHED=burst;   DISK=500; WEB=no;  BACKUP=no;  W_ACCESS=myip;   W_NAME=ai-train-01
           SIZES=(g6.2xlarge p5.4xlarge p5.48xlarge); RATES_UK=(1.2409 8.944 71.552); RATES_US=(0.9776 6.88 55.04) ;;
  *) die "Unknown workload '$WORKLOAD'. Use web, dev, biz, desk, design, airun or aitrain." ;;
esac
case "$TIER" in starter) T=0 ;; recommended) T=1 ;; performance) T=2 ;; *) die "Tier must be starter, recommended or performance." ;; esac
OS=${OS:-$W_OS}; ACCESS=${ACCESS:-$W_ACCESS}; NAME=${NAME:-$W_NAME}
[[ $OS == linux || $OS == windows ]] || die "--os must be linux or windows."
[[ $ACCESS == myip || $ACCESS == secure ]] || die "--access must be myip or secure."
[[ $NAME =~ ^[a-z][a-z0-9-]{1,40}[a-z0-9]$ ]] || die "Use a name of lower-case letters, numbers and hyphens, such as web-01."
case "$COUNTRY" in
  uk) REGION=eu-west-2; SCHED_TZ=Europe/London;    TZ_NAME="London time";     RATES=("${RATES_UK[@]}") ;;
  us) REGION=us-east-1; SCHED_TZ=America/New_York; TZ_NAME="US Eastern time"; RATES=("${RATES_US[@]}") ;;
  *) die "--country must be uk or us." ;;
esac
SIZE=${SIZES[$T]}; RATE=${RATES[$T]}
GPU=no; [[ $SIZE == g4dn.* || $SIZE == g5.* || $SIZE == g6.* || $SIZE == p5.* ]] && GPU=yes
if [[ $OS == windows ]]; then
  [[ $SIZE != t3.micro ]] || die "Windows needs at least 2 GiB of RAM. Use --tier recommended."
  [[ $DISK -ge 128 ]] || DISK=128
  [[ $GPU == no || $SIZE == g4dn.* || $SIZE == g5.* || $SIZE == g6.* ]] || die "Windows GPU workstations here use G4dn, G5 or G6."
fi
[[ $PRIVATE == yes ]] && ACCESS=secure
INBOUND_ADMIN=no; [[ $ACCESS == myip ]] && INBOUND_ADMIN=yes
ADMIN_PORT=22; [[ $OS == windows ]] && ADMIN_PORT=3389
case "$SCHED" in always) HOURS=730 ;; evening|office) HOURS=220 ;; burst) HOURS=40 ;; esac

export AWS_REGION="$REGION" AWS_DEFAULT_REGION="$REGION"
if [[ $OS == windows ]]; then AMI="resolve:ssm:/aws/service/ami-windows-latest/Windows_Server-2022-English-Full-Base"; USER_NAME=Administrator
elif [[ $GPU == yes ]]; then AMI="resolve:ssm:/aws/service/deeplearning/ami/x86_64/base-oss-nvidia-driver-gpu-ubuntu-24.04/latest/ami-id"; USER_NAME=ubuntu
else AMI="resolve:ssm:/aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id"; USER_NAME=ubuntu; fi
[[ $GPU == yes && $OS == linux && $DISK -lt 75 ]] && DISK=75
NEED_SSM=no; [[ $ACCESS == secure ]] && NEED_SSM=yes
GRID=no; [[ $GPU == yes && $OS == windows ]] && { GRID=yes; NEED_SSM=yes; }
HERE=$(cd "$(dirname "$0")" && pwd)

# ---------- checks ----------
if [[ $DRY == no ]]; then
  command -v aws >/dev/null || die "The AWS CLI v2 is not installed. See https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html"
  aws sts get-caller-identity --output text >/dev/null 2>&1 || die "Sign in first with: aws configure sso  (or aws configure)"
  [[ $ACCESS == secure ]] && ! command -v session-manager-plugin >/dev/null && echo "Note: install the Session Manager plugin to connect: https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-working-with-install-plugin.html"
  [[ -e $NAME-key.pem ]] && die "$NAME-key.pem already exists here. Move it or pick another --name."
fi
ACCOUNT=$(cap 111122223333 aws sts get-caller-identity --query Account --output text)
OWNER=$(cap "arn:aws:iam::111122223333:user/you" aws sts get-caller-identity --query Arn --output text); OWNER=${OWNER##*/}
MYIP=""
if [[ $INBOUND_ADMIN == yes ]]; then
  MYIP=$(cap 203.0.113.25 curl -fsS https://checkip.amazonaws.com | tr -d '[:space:]')
  [[ $MYIP =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "Could not work out your public IP. Use --access secure instead."
fi

COST=$(awk -v r="$RATE" -v h="$HOURS" 'BEGIN { printf "%.2f", r * h }')
GBP=""; [[ $COUNTRY == uk ]] && GBP=$(awk -v r="$RATE" -v h="$HOURS" 'BEGIN { printf " (about £%.2f at 0.75 to the dollar)", r * h * 0.75 }')
if [[ $PRIVATE == yes ]]; then PUB_DESC="none, with Session Manager VPC endpoints (about US\$0.035 an hour)"
elif [[ $WEB == yes || $INBOUND_ADMIN == yes ]]; then PUB_DESC=yes
else PUB_DESC="yes, outbound only: the security group allows nothing in"; fi
note "Plan"
cat <<EOF
  Account:    $ACCOUNT, region $AWS_REGION
  Workload:   $WORKLOAD ($TIER tier), $OS
  Size:       $SIZE, about US\$$RATE an hour On-Demand on Linux
  Hours:      about $HOURS a month, so roughly US\$$COST$GBP for compute$([[ $OS == windows ]] && printf ' plus the Windows licence' || true)
  Disk:       $DISK GiB gp3, encrypted
  Admin:      $([[ $INBOUND_ADMIN == yes ]] && echo "port $ADMIN_PORT from $MYIP only" || echo "Session Manager (no port open)")
  Public IP:  $PUB_DESC
  Web ports:  $([[ $WEB == yes ]] && echo "80 and 443 open to everyone" || echo closed)
  Schedule:   $(case $SCHED in always) echo "none (runs 24/7)" ;; evening) echo "stops every day at 19:00 $TZ_NAME" ;; office) echo "weekdays 08:00 to 19:00 $TZ_NAME" ;; burst) echo "stops 12 hours after launch" ;; esac)
  Spot:       $SPOT
  Key file:   $NAME-key.pem (keep it safe: it unlocks the Windows password or SSH)
EOF
[[ $GPU == yes ]] && echo "  New accounts often have 0 vCPUs for GPU instances: check Service Quotas > EC2 first."
[[ $PRIVATE == yes ]] && echo "  With no public IP the instance cannot reach the internet for updates or drivers unless you add a NAT gateway."
if [[ $DRY == no && $YES == no ]]; then
  read -r -p "Create these billable resources? [y/N] " ans
  [[ $ans =~ ^[yY]([eE][sS])?$ ]] || { echo "Cancelled."; exit 1; }
fi
CLEAN="./cleanup.sh --name $NAME"; [[ $COUNTRY == us ]] && CLEAN+=" --country us"
trap 'printf "\nSomething failed. Fix the error above, then remove what was created with: %s\n" "$CLEAN" >&2' ERR

STATE=".aws-$NAME.env"
save() { [[ $DRY == yes ]] || printf '%s=%s\n' "$1" "$2" >> "$STATE"; }
if [[ $DRY == no ]]; then : > "$STATE"; fi
save NAME "$NAME"; save REGION "$REGION"

# ---------- network ----------
note "Default VPC and subnets"
VPC=$(cap vpc-0a1b2c3d aws ec2 describe-vpcs --filters Name=is-default,Values=true --query 'Vpcs[0].VpcId' --output text)
[[ $VPC != None && -n $VPC ]] || die "This region has no default VPC. Create one with: aws ec2 create-default-vpc"
SUBNETS=$(cap "subnet-0aaa subnet-0bbb subnet-0ccc" aws ec2 describe-subnets --filters Name=vpc-id,Values="$VPC" Name=default-for-az,Values=true \
  --query 'sort_by(Subnets,&AvailabilityZone)[].SubnetId' --output text)
read -r -a SUBNET_LIST <<< "$SUBNETS"
[[ ${#SUBNET_LIST[@]} -gt 0 ]] || die "No default subnets found in $VPC."

note "Key pair"
if [[ $DRY == no ]]; then
  (umask 077; aws ec2 create-key-pair --key-name "$NAME-key" --key-type rsa --query KeyMaterial --output text > "$NAME-key.pem")
  chmod 400 "$NAME-key.pem"
else
  echo "+ aws ec2 create-key-pair --key-name $NAME-key --key-type rsa --query KeyMaterial --output text > $NAME-key.pem && chmod 400 $NAME-key.pem"
fi
save KEY "$NAME-key"

note "Security group"
SG=$(cap sg-0123456789abcdef0 aws ec2 create-security-group --group-name "$NAME-sg" --description "Cloud VM Lab $NAME" --vpc-id "$VPC" --query GroupId --output text)
save SG "$SG"
if [[ $INBOUND_ADMIN == yes ]]; then
  run aws ec2 authorize-security-group-ingress --group-id "$SG" --protocol tcp --port "$ADMIN_PORT" --cidr "$MYIP/32" --output text >/dev/null
fi
if [[ $WEB == yes ]]; then
  run aws ec2 authorize-security-group-ingress --group-id "$SG" --output text \
    --ip-permissions 'IpProtocol=tcp,FromPort=80,ToPort=80,IpRanges=[{CidrIp=0.0.0.0/0}]' 'IpProtocol=tcp,FromPort=443,ToPort=443,IpRanges=[{CidrIp=0.0.0.0/0}]' >/dev/null
fi
[[ $INBOUND_ADMIN == no && $WEB == no ]] && echo "No inbound rules: nothing on the internet can start a connection to this instance."

if [[ $PRIVATE == yes ]]; then
  note "Session Manager endpoints (needed with no public IP)"
  CIDR=$(cap 172.31.0.0/16 aws ec2 describe-vpcs --vpc-ids "$VPC" --query 'Vpcs[0].CidrBlock' --output text)
  EPSG=$(cap sg-0endpoints aws ec2 create-security-group --group-name "$NAME-endpoints" --description "SSM endpoints for $NAME" --vpc-id "$VPC" --query GroupId --output text)
  save EPSG "$EPSG"
  run aws ec2 authorize-security-group-ingress --group-id "$EPSG" --protocol tcp --port 443 --cidr "$CIDR" --output text >/dev/null
  for svc in ssm ssmmessages ec2messages; do
    EP=$(cap "vpce-0$svc" aws ec2 create-vpc-endpoint --vpc-id "$VPC" --vpc-endpoint-type Interface --service-name "com.amazonaws.$AWS_REGION.$svc" \
      --subnet-ids "${SUBNET_LIST[0]}" --security-group-ids "$EPSG" --private-dns-enabled \
      --tag-specifications "ResourceType=vpc-endpoint,Tags=[{Key=Name,Value=$NAME-$svc}]" --query VpcEndpoint.VpcEndpointId --output text)
    save ENDPOINT "$EP"
  done
  SUBNET_LIST=("${SUBNET_LIST[0]}") # the endpoints live in this subnet's zone
fi

# ---------- access role ----------
PROFILE=""
if [[ $NEED_SSM == yes ]]; then
  note "Instance role for Session Manager"
  PROFILE=cloud-vm-lab-ssm
  if [[ $DRY == yes ]] || ! aws iam get-role --role-name "$PROFILE" --output text >/dev/null 2>&1; then
    run aws iam create-role --role-name "$PROFILE" --description "Cloud VM Lab: Session Manager access" --output text \
      --assume-role-policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"ec2.amazonaws.com"},"Action":"sts:AssumeRole"}]}' >/dev/null
    run aws iam attach-role-policy --role-name "$PROFILE" --policy-arn arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore
    run aws iam create-instance-profile --instance-profile-name "$PROFILE" --output text >/dev/null
    run aws iam add-role-to-instance-profile --instance-profile-name "$PROFILE" --role-name "$PROFILE"
    run aws iam wait instance-profile-exists --instance-profile-name "$PROFILE"
  fi
  if [[ $GRID == yes ]]; then
    # Read access to the AWS bucket that holds the NVIDIA GRID driver, free for AWS customers.
    run aws iam put-role-policy --role-name "$PROFILE" --policy-name nvidia-grid-driver-download \
      --policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":["s3:GetObject","s3:ListBucket"],"Resource":["arn:aws:s3:::ec2-windows-nvidia-drivers","arn:aws:s3:::ec2-windows-nvidia-drivers/*"]}]}'
  fi
fi

# ---------- instance ----------
note "Instance"
PUBLIC=true; [[ $PRIVATE == yes ]] && PUBLIC=false
TAGS="{Key=Name,Value=$NAME},{Key=project,Value=$WORKLOAD},{Key=owner,Value=$OWNER},{Key=created-by,Value=cloud-vm-lab}"
[[ $BACKUP == yes ]] && TAGS+=",{Key=cloud-vm-lab-backup,Value=$NAME}"
ARGS=(--image-id "$AMI" --instance-type "$SIZE" --key-name "$NAME-key"
  --block-device-mappings "DeviceName=/dev/sda1,Ebs={VolumeSize=$DISK,VolumeType=gp3,Encrypted=true,DeleteOnTermination=true}"
  --metadata-options "HttpTokens=required,HttpEndpoint=enabled"
  --tag-specifications "ResourceType=instance,Tags=[$TAGS]" "ResourceType=volume,Tags=[$TAGS]"
  --query 'Instances[0].InstanceId' --output text)
[[ -n $PROFILE ]] && ARGS+=(--iam-instance-profile "Name=$PROFILE")
[[ $SPOT == yes ]] && ARGS+=(--instance-market-options 'MarketType=spot,SpotOptions={SpotInstanceType=persistent,InstanceInterruptionBehavior=stop}')
[[ $GRID == yes ]] && ARGS+=(--user-data "file://$HERE/install-grid-driver.ps1")
IID=""; LAUNCH=run; [[ -n $PROFILE ]] && LAUNCH=retry # a new instance profile can take a few seconds to be usable
for sn in "${SUBNET_LIST[@]}"; do
  if IID=$(cap i-0123456789abcdef0 "$LAUNCH" aws ec2 run-instances "${ARGS[@]}" --network-interfaces "DeviceIndex=0,SubnetId=$sn,Groups=$SG,AssociatePublicIpAddress=$PUBLIC,DeleteOnTermination=true"); then break; fi
  IID=""; echo "Could not launch in subnet $sn (often no capacity for $SIZE in that zone). Trying the next zone..." >&2
done
[[ -n $IID ]] || die "No zone in $AWS_REGION could launch $SIZE. Check Service Quotas, or try again later."
save IID "$IID"
echo "Instance $IID is starting."
run aws ec2 wait instance-running --instance-ids "$IID"

# ---------- schedules ----------
if [[ $SCHED != always ]]; then
  note "Stop schedule (EventBridge Scheduler)"
  SROLE=cloud-vm-lab-scheduler
  if [[ $DRY == yes ]] || ! aws iam get-role --role-name "$SROLE" --output text >/dev/null 2>&1; then
    run aws iam create-role --role-name "$SROLE" --description "Cloud VM Lab: start and stop instances on a schedule" --output text \
      --assume-role-policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"scheduler.amazonaws.com"},"Action":"sts:AssumeRole"}]}' >/dev/null
    run aws iam put-role-policy --role-name "$SROLE" --policy-name start-stop-instances \
      --policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":["ec2:StartInstances","ec2:StopInstances"],"Resource":"arn:aws:ec2:*:*:instance/*"}]}'
  fi
  ROLE_ARN="arn:aws:iam::$ACCOUNT:role/$SROLE"
  target() { printf '{"Arn":"arn:aws:scheduler:::aws-sdk:ec2:%s","RoleArn":"%s","Input":"{\\"InstanceIds\\":[\\"%s\\"]}"}' "$1" "$ROLE_ARN" "$IID"; }
  case "$SCHED" in
    evening) STOP_EXPR="cron(0 19 * * ? *)"; START_EXPR="" ;;
    office)  STOP_EXPR="cron(0 19 ? * MON-FRI *)"; START_EXPR="cron(0 8 ? * MON-FRI *)" ;;
    burst)   AT=$(date -u -d '+12 hours' +%Y-%m-%dT%H:%M:%S 2>/dev/null || date -u -v+12H +%Y-%m-%dT%H:%M:%S); STOP_EXPR="at($AT)"; START_EXPR="" ;;
  esac
  TZ_ARG=$SCHED_TZ; [[ $SCHED == burst ]] && TZ_ARG=UTC
  retry aws scheduler create-schedule --name "$NAME-stop" --schedule-expression "$STOP_EXPR" --schedule-expression-timezone "$TZ_ARG" \
    --flexible-time-window Mode=OFF --target "$(target stopInstances)" --action-after-completion NONE --output text >/dev/null
  save SCHEDULE "$NAME-stop"
  if [[ -n $START_EXPR ]]; then
    retry aws scheduler create-schedule --name "$NAME-start" --schedule-expression "$START_EXPR" --schedule-expression-timezone "$SCHED_TZ" \
      --flexible-time-window Mode=OFF --target "$(target startInstances)" --output text >/dev/null
    save SCHEDULE "$NAME-start"
  fi
fi

if [[ $BACKUP == yes ]]; then
  note "Daily snapshots, kept for 14 days (Data Lifecycle Manager)"
  if [[ $DRY == yes ]] || ! aws iam get-role --role-name AWSDataLifecycleManagerDefaultRole --output text >/dev/null 2>&1; then
    run aws dlm create-default-role --resource-type snapshot
  fi
  POLICY=$(cap policy-0123456789abcdef0 retry aws dlm create-lifecycle-policy --description "Cloud VM Lab daily backup for $NAME" --state ENABLED \
    --execution-role-arn "arn:aws:iam::$ACCOUNT:role/AWSDataLifecycleManagerDefaultRole" --query PolicyId --output text \
    --policy-details "{\"PolicyType\":\"EBS_SNAPSHOT_MANAGEMENT\",\"ResourceTypes\":[\"INSTANCE\"],\"TargetTags\":[{\"Key\":\"cloud-vm-lab-backup\",\"Value\":\"$NAME\"}],\"Schedules\":[{\"Name\":\"Daily\",\"CopyTags\":true,\"CreateRule\":{\"Interval\":24,\"IntervalUnit\":\"HOURS\",\"Times\":[\"02:00\"]},\"RetainRule\":{\"Count\":14}}]}")
  save DLM "$POLICY"
fi

# ---------- connect ----------
note "Done"
IP=""
[[ $PUBLIC == true ]] && IP=$(cap 18.130.0.10 aws ec2 describe-instances --instance-ids "$IID" --query 'Reservations[0].Instances[0].PublicIpAddress' --output text)
if [[ $OS == windows ]]; then
  echo "Windows password (ready about 4 minutes after launch):"
  echo "  aws ec2 get-password-data --instance-id $IID --priv-launch-key $NAME-key.pem --query PasswordData --output text"
  if [[ $INBOUND_ADMIN == yes ]]; then
    echo "Then Remote Desktop to $IP as $USER_NAME."
  else
    echo "Open RDP through Session Manager, then Remote Desktop to localhost:13389 as $USER_NAME:"
    echo "  aws ssm start-session --target $IID --document-name AWS-StartPortForwardingSession --parameters portNumber=3389,localPortNumber=13389"
  fi
  [[ $GRID == yes ]] && echo "The NVIDIA GRID driver downloads and installs on first boot, then Windows restarts once. Log: C:\\NVIDIA\\install.log"
else
  if [[ $INBOUND_ADMIN == yes ]]; then echo "Connect: ssh -i $NAME-key.pem $USER_NAME@$IP"; else echo "Connect: aws ssm start-session --target $IID"; fi
  [[ $GPU == yes ]] && echo "Check the GPU: nvidia-smi (the Deep Learning AMI has the driver and CUDA ready)."
fi
[[ $WEB == yes ]] && echo "Website: http://$IP once your web server is installed. For a fixed address, add an Elastic IP."
echo "Remove everything when you finish: $CLEAN"
