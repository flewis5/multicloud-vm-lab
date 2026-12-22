// ---- xtrb.js ----
// The troubleshooting lab's estate for each cloud: what the toolkit is called, which logs exist, the routine lines
// every log has, and the network rules, access and command output a case shows when it does not change them.
// Log lines are "time|flags|text": e is an error, w a warning, ! marks a line that explains the fault.
const VM_TRB_ENV = {
  azure: { res: 'Azure portal', host: 'portal.azure.com', dot: 'azure', shell: 'Cloud Shell', prompt: 'lab@Azure:~$', net: 'Network', acc: 'Access', scope: 'Subscription Pay-As-You-Go, {azName}', who: 'Signed in as the lab admin, with Owner on the subscription for this ticket.' },
  gcp: { res: 'Cloud console', host: 'console.cloud.google.com', dot: 'gcp', shell: 'Cloud Shell', prompt: 'lab@cloudshell:~$', net: 'VPC network', acc: 'IAM', scope: 'Project contoso-web, {gcpRegion}', who: 'Signed in as the lab admin, with Owner on the project for this ticket.' },
  aws: { res: 'AWS console', host: 'console.aws.amazon.com', dot: 'aws', shell: 'CloudShell', prompt: '[cloudshell-user ~]$', net: 'VPC', acc: 'IAM', scope: 'Account contoso-web (111122223333), {awsRegion}', who: 'Signed in through IAM Identity Center, with AdministratorAccess for this ticket.' }
};
const VM_TRB_LOGS = {
  azure: [['activity', 'Activity log', 'Create, change and delete events in the subscription'], ['boot', 'Boot diagnostics', 'The serial log of the VM in the ticket'], ['guest', 'Guest OS log', 'syslog from inside the VM, sent to Log Analytics'], ['flow', 'VNet flow logs', 'Allowed and denied traffic, from Network Watcher']],
  gcp: [['admin', 'Admin Activity audit log', 'Changes to VMs, disks, firewall rules and IAM'], ['serial', 'Serial port output', 'Boot and guest agent messages from the VM in the ticket'], ['guest', 'Guest OS log', 'syslog and the journal from inside the VM, through the Ops Agent'], ['fw', 'Firewall Rules Logging', 'Which rule allowed or denied each connection']],
  aws: [['trail', 'CloudTrail', 'API calls in the account'], ['system', 'EC2 system log', 'Boot messages from the instance in the ticket'], ['guest', 'Guest OS log', 'The journal from inside the instance, through the CloudWatch agent'], ['flow', 'VPC Flow Logs', 'Accepted and rejected traffic']]
};
const VM_TRB_FILL = {
  azure: { activity: `08:02:11||Start Virtual Machine: Succeeded. dev-01 in rg-dev-01-{rg}. Caller: sam.green@contoso.com.
08:30:45||Create or Update Tag: Succeeded. owner=web on web-01. Caller: sam.green@contoso.com.
09:05:33||Create Snapshot: Succeeded. web-01-os-snap-1222 in rg-web-01-{rg}. Caller: Azure Backup.`,
    boot: `[    0.000000] Linux version 6.8.0-1017-azure (Ubuntu 22.04.5 LTS)
[    4.112308] cloud-init[612]: Cloud-init v. 24.3 running 'init'. Up 4.08 seconds.
[    9.874102] systemd[1]: Reached target Multi-User System.
Ubuntu 22.04.5 LTS web-01 ttyS0`,
    guest: `08:00:01||web-01 CRON[1802]: (root) CMD (run-parts /etc/cron.hourly)
08:14:22||web-01 nginx[911]: 203.0.113.50 "GET / HTTP/2.0" 200
08:40:05||web-01 systemd[1]: Started Daily apt download activities.`,
    flow: `08:05:41||Allowed: 198.51.100.20 to 10.0.0.4:443 (tcp). Rule web-01-nsg/HTTPS.
08:26:02||Allowed: 203.0.113.10 to 10.0.0.4:22 (tcp). Rule web-01-nsg/SSH.
09:01:17||Denied: 192.0.2.66 to 10.0.0.4:3389 (tcp). Rule web-01-nsg/DenyAllInBound.` },
  gcp: { admin: `08:03:12||compute.instances.start: OK. dev-01 in {gcpZone}. Principal: sam.green@contoso.com.
08:19:51||compute.instances.setLabels: OK. web-01. Principal: sam.green@contoso.com.
08:52:30||compute.disks.createSnapshot: OK. web-01, schedule daily-backup. Principal: Compute Engine Service Agent.`,
    serial: `[    0.000000] Linux version 6.8.0-1019-gcp (Ubuntu 24.04.1 LTS)
[    5.201114] google_guest_agent[702]: GCE Agent Started.
[    6.002331] google_guest_agent[702]: Created google sudoers file.
Ubuntu 24.04.1 LTS web-01 ttyS0`,
    guest: `08:00:01||web-01 CRON[1802]: (root) CMD (run-parts /etc/cron.hourly)
08:14:22||web-01 nginx[911]: 198.51.100.20 "GET / HTTP/2.0" 200
08:40:05||web-01 systemd[1]: Started apt-daily.service.`,
    fw: `08:05:41||ALLOWED: 198.51.100.20 to web-01:443 (tcp). Rule default-allow-https.
08:26:02||ALLOWED: 35.235.241.18 to web-01:22 (tcp). Rule allow-ssh-iap.
09:01:17||DENIED: 192.0.2.66 to web-01:3389 (tcp). Implied deny ingress.` },
  aws: { trail: `08:04:20||StartInstances: OK. i-0a3c5e7f9b1d2f4a6 (dev-01). User: AWSReservedSSO_PowerUserAccess/sam.green@contoso.com.
08:30:55||CreateTags: OK. project=web on i-0b4d6f8a0c2e4a6b8 (web-01). User: AWSReservedSSO_PowerUserAccess/sam.green@contoso.com.
09:03:41||CreateSnapshot: OK. vol-0c1e3a5b7d9f1a3c5. User: AWSBackupDefaultServiceRole.`,
    system: `[    0.000000] Linux version 6.8.0-1018-aws (Ubuntu 24.04.1 LTS)
[    3.902114] cloud-init[1802]: Cloud-init v. 24.3 running 'init'.
[    8.441903] systemd[1]: Reached target multi-user.target.
Ubuntu 24.04.1 LTS ip-10-0-1-25 ttyS0`,
    guest: `08:00:01||ip-10-0-1-25 CRON[1802]: (root) CMD (run-parts /etc/cron.hourly)
08:14:22||ip-10-0-1-25 nginx[911]: 198.51.100.20 "GET / HTTP/2.0" 200
08:40:05||ip-10-0-1-25 amazon-ssm-agent[612]: Health ping sent: ok.`,
    flow: `08:07:13||ACCEPT 198.51.100.20 > 10.0.1.25:443 tcp. eni-0b1f (web-01).
08:41:39||REJECT 192.0.2.66 > 10.0.1.25:22 tcp. eni-0b1f (web-01).
09:00:58||ACCEPT 10.0.1.25 > 52.94.20.1:443 tcp. eni-0b1f (web-01).` }
};
const VM_TRB_DEF = {
  azure: { net: [{ t: 'web-01-nsg (on the network card of web-01)', cols: ['Priority', 'Name', 'Port', 'Source', 'Destination', 'Action'], rows: [['300', 'SSH', '22', '203.0.113.10 (office)', 'Any', 'Allow'], ['320', 'HTTPS', '443', 'Any', 'Any', 'Allow'], ['340', 'HTTP', '80', 'Any', 'Any', 'Allow'], ['65000', 'AllowVnetInBound', 'Any', 'VirtualNetwork', 'VirtualNetwork', 'Allow'], ['65001', 'AllowAzureLoadBalancerInBound', 'Any', 'AzureLoadBalancer', 'Any', 'Allow'], ['65500', 'DenyAllInBound', 'Any', 'Any', 'Any', 'Deny']] }],
    acc: [{ t: 'Role assignments on rg-web-01-{rg}, including inherited', cols: ['Who', 'Role', 'Scope'], rows: [['Lab-Admins (group)', 'Owner', 'Subscription (inherited)'], ['Web-Team (group)', 'Virtual Machine Contributor', 'This resource group'], ['Finance (group)', 'Cost Management Reader', 'Subscription (inherited)']] }],
    shell: [{ cmd: 'az account show -o table', out: `EnvironmentName    IsDefault    Name               State
-----------------  -----------  -----------------  -------
AzureCloud         True         Pay-As-You-Go      Enabled` }] },
  gcp: { net: [{ t: 'Firewall rules: default network', cols: ['Priority', 'Name', 'Direction', 'Targets', 'Source', 'Ports', 'Action'], rows: [['1000', 'allow-ssh-iap', 'Ingress', 'All instances', '35.235.240.0/20', 'tcp:22', 'Allow'], ['1000', 'default-allow-http', 'Ingress', 'Tag: http-server', '0.0.0.0/0', 'tcp:80', 'Allow'], ['1000', 'default-allow-https', 'Ingress', 'Tag: https-server', '0.0.0.0/0', 'tcp:443', 'Allow'], ['65534', 'default-allow-internal', 'Ingress', 'All instances', '10.128.0.0/9', 'All', 'Allow'], ['65535', 'Implied deny ingress', 'Ingress', 'All instances', '0.0.0.0/0', 'All', 'Deny'], ['65535', 'Implied allow egress', 'Egress', 'All instances', '0.0.0.0/0', 'All', 'Allow']] }],
    acc: [{ t: 'IAM: project contoso-web', cols: ['Principal', 'Role', 'Granted on'], rows: [['group:lab-admins@contoso.com', 'Owner', 'Project'], ['group:web-team@contoso.com', 'Compute Instance Admin (v1)', 'Project'], ['group:web-team@contoso.com', 'IAP-secured Tunnel User', 'Project'], ['web-01-sa@contoso-web.iam.gserviceaccount.com', 'Logs Writer, Monitoring Metric Writer', 'Project']] }],
    shell: [{ cmd: 'gcloud config list', out: `[core]
account = lab@contoso.com
project = contoso-web
[compute]
region = {gcpRegion}
zone = {gcpZone}` }] },
  aws: { net: [{ t: 'Security group sg-web (web-01)', cols: ['Direction', 'Protocol', 'Port', 'Source or destination', 'Description'], rows: [['Inbound', 'TCP', '443', '0.0.0.0/0', 'HTTPS from anywhere'], ['Inbound', 'TCP', '80', '0.0.0.0/0', 'HTTP from anywhere'], ['Inbound', 'TCP', '22', '203.0.113.10/32', 'SSH from the office'], ['Outbound', 'All', 'All', '0.0.0.0/0', 'Default outbound']] },
      { t: 'Route table rt-public (subnet snet-public-a)', cols: ['Destination', 'Target'], rows: [['10.0.0.0/16', 'local'], ['0.0.0.0/0', 'igw-0a1b2c3d (internet gateway)']] }],
    acc: [{ t: 'IAM Identity Center: assignments to contoso-web', cols: ['Group', 'Permission set', 'Account'], rows: [['AWS-Lab-Admins', 'AdministratorAccess', 'contoso-web'], ['AWS-Web-Team', 'PowerUserAccess', 'contoso-web'], ['AWS-Finance', 'Billing', 'contoso-web']] }],
    shell: [{ cmd: 'aws sts get-caller-identity', out: `{
    "UserId": "AROAEXAMPLEADMIN:lab@contoso.com",
    "Account": "111122223333",
    "Arn": "arn:aws:sts::111122223333:assumed-role/AWSReservedSSO_AdministratorAccess/lab@contoso.com"
}` }] }
};
const VM_TRB_WHERE = {
  azure: [['Who changed what, and did it fail?', 'Activity log'], ['Why will the VM not boot?', 'Boot diagnostics and the serial console'], ['Which rule allows or blocks traffic?', 'Network Watcher: IP flow verify, and effective security rules'], ['Who may do what?', 'Access control (IAM), then Check access'], ['What happens inside the VM?', 'Run Command, and the guest logs in Log Analytics'], ['Where is the money going?', 'Cost Management: cost analysis by resource']],
  gcp: [['Who changed what, and did it fail?', 'Admin Activity audit log'], ['Why will the VM not boot?', 'Serial port output, and the serial console'], ['Which firewall rule decides?', 'Connectivity Tests and Firewall Rules Logging'], ['Why is access denied?', 'Policy Troubleshooter'], ['What happens inside the VM?', 'The Ops Agent\'s logs in Logs Explorer'], ['Where is the money going?', 'Billing reports grouped by SKU']],
  aws: [['Who changed what, and did it fail?', 'CloudTrail event history'], ['Why will the instance not boot?', 'Status checks, the system log and the EC2 serial console'], ['Is the network path open?', 'Reachability Analyzer and VPC Flow Logs'], ['Which policy denied it?', 'The AccessDenied message, then the IAM policy simulator'], ['What happens inside the instance?', 'Session Manager, and the CloudWatch agent\'s logs'], ['Where is the money going?', 'Cost Explorer grouped by usage type']]
};
