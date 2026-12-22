// ---- xcases.js ----
// The troubleshooting lab's cases: six real VM faults per cloud, each on a simulated estate. A case has the user's
// ticket, the evidence (logs, the console's settings, rules and tables, access, command output), the cause, and the
// fixes to choose from. Log lines are "time|flags|text": e is an error, w a warning, ! marks a line that explains the
// fault. Settings and table rows end with '!' for the same; in documents and command output a line that starts with
// ! does. Fixes are [what, need | ok | no, what happens, where, the message when a needed fix is missing].
// Log and error wording is simplified from the real services, so the cases teach the method and the words to search for.
const VM_NSG_COLS = ['Priority', 'Name', 'Port', 'Source', 'Destination', 'Action'];
const VM_CASES = [
  // ================================================================ AZURE
  { id: 'vaz1', track: 'azure', level: 'Starter', prov: 'cost', title: 'The bill doubled after the design VMs were deleted',
    who: 'Ana Costa', dept: 'Finance', first: 'activity',
    ticket: '"The Azure bill is almost double what we budgeted, but the design VMs were deleted last month. What is still costing us money?"',
    brief: 'The design project ended in November. Sam deleted its three VMs one by one in the portal, and kept the resource group rg-design-{rg} because the team will use it again.',
    hint: 'A VM is not one resource. Look at what is still in the resource group, and at its state.',
    logs: { activity: `Nov 28 16:02:10||Delete Virtual Machine: Succeeded. design-01 in rg-design-{rg}. Caller: sam.green@contoso.com.
Nov 28 16:04:31||Delete Virtual Machine: Succeeded. design-02 in rg-design-{rg}. Caller: sam.green@contoso.com.
Nov 28 16:06:02||Delete Virtual Machine: Succeeded. design-03 in rg-design-{rg}. Caller: sam.green@contoso.com.
Dec 01 09:00:00|w|Budget alert: 90% of the monthly budget used, on the 1st. Subscription Pay-As-You-Go.` },
    res: { t: 'rg-design-{rg}', ty: 'Resource group', path: 'Resource groups > rg-design-{rg} > Overview', rows: [
      ['Resources', 'Virtual machines', 'None'],
      ['Resources', 'Disks', 'Six managed disks: three 128 GiB OS disks and three 1 TiB data disks, all Premium SSD. Disk state: Unattached.', '!'],
      ['Resources', 'Public IP addresses', 'design-03-ip, Standard, static. Associated to: nothing.', '!'],
      ['Resources', 'Virtual network and NSG', 'design-vnet and design-nsg (no charge)'],
      ['Cost analysis (this month, by resource)', 'Top resources', 'design-01_DataDisk_0, design-02_DataDisk_0, design-03_DataDisk_0, then the three OS disks and design-03-ip.'],
      ['Original deployments', 'Delete with VM', 'Off for the OS disk, the data disk and the public IP of all three VMs.']] },
    shell: [{ cmd: 'az disk list -g rg-design-{rg} --query "[].{name:name, gb:diskSizeGb, sku:sku.name, state:diskState}" -o table', out: `Name                   Gb    Sku          State
---------------------  ----  -----------  ----------
!design-01_OsDisk_1    128   Premium_LRS  Unattached
!design-01_DataDisk_0  1024  Premium_LRS  Unattached
!design-02_OsDisk_1    128   Premium_LRS  Unattached
!design-02_DataDisk_0  1024  Premium_LRS  Unattached
!design-03_OsDisk_1    128   Premium_LRS  Unattached
!design-03_DataDisk_0  1024  Premium_LRS  Unattached` }],
    q: 'What is still costing money after the VMs were deleted?',
    o: ['The six managed disks and the public IP address that stayed behind when the VMs were deleted', 'The VMs are still running in another region', 'Azure charges for an empty resource group', 'Snapshots that Azure keeps for 30 days after a delete'], a: 0,
    why: 'Deleting a VM only deletes its disks and IP address when Delete with VM is ticked for them. Here it was off, so six Premium SSD disks, three of them 1 TiB, and a static public IP address are still billing every month. A resource group costs nothing by itself.',
    fix: [['Snapshot any data the team still needs, then delete the six unattached disks', 'need', 'The disks stop billing. A snapshot of a data disk on standard storage costs far less than the disk.', 'Disks', 'Still billing: the six unattached disks are still there.'],
      ['Delete the unused public IP address design-03-ip', 'need', 'The static IP address stops billing.', 'Public IP addresses', 'Still billing: design-03-ip is still reserved.'],
      ['Delete the resource group rg-design-{rg}', 'no', 'The team uses this group again next month, and deleting it removes its role assignments and settings too. Delete only what is unused.', 'Resource group'],
      ['Change the disks to Standard HDD and keep them', 'no', 'Cheaper, but they would still bill for disks nobody uses or owns.', 'Disks'],
      ['Set a budget with an alert at 50% on the subscription', 'ok', 'Optional: the next surprise shows up in days, not at the end of the month.', 'Cost Management']],
    done: { logs: { activity: `10:12:40||Create Snapshot: Succeeded. design-01-data-snap (standard storage). Caller: lab@contoso.com.
10:15:02||Delete Disk: Succeeded. Six disks in rg-design-{rg}. Caller: lab@contoso.com.
10:15:40||Delete Public IP Address: Succeeded. design-03-ip. Caller: lab@contoso.com.` },
      res: { 1: 'None. Snapshot design-01-data-snap kept, on standard storage.', 2: 'None.', 4: 'No disk or IP costs from today. Forecast for next month: back within the budget.' },
      shell: { 0: '(no output: there are no disks in rg-design-{rg})' } },
    learn: 'A VM is several resources: its disks and IP address keep billing until they are deleted too. Tick Delete with VM when you create one, and look for unattached disks after every clean-up.',
    sol: ['Open the resource group: there are no VMs, but six unattached Premium SSD disks and an unused public IP address.', 'Check whether the team needs any data, and snapshot those disks.', 'Delete the six disks and the public IP address.', 'Set a budget alert, and tick Delete with VM on future builds.'],
    cli: `az disk list -g rg-design-{rg} --query "[?diskState=='Unattached'].id" -o tsv | xargs -r -n1 az disk delete --yes --ids
az network public-ip delete -g rg-design-{rg} -n design-03-ip`,
    mods: ['m6', 'm7'] },

  { id: 'vaz2', track: 'azure', level: 'Intermediate', prov: 'net', title: 'The website times out after the network team\'s change',
    who: 'Tom Reid', dept: 'Marketing', first: 'flow',
    ticket: '"Our website stopped loading at about nine this morning. The browser spins and then says the site took too long to respond. Nothing on the server changed."',
    brief: 'web-01 serves the company website on ports 80 and 443. This morning the network team\'s automation applied CHG-5120, "add a standard NSG to every subnet".',
    hint: 'With an NSG on the subnet and another on the network card, traffic has to get past both. Check which one is denying it.',
    logs: { flow: `08:58:12||Allowed: 198.51.100.20 to 10.0.0.4:443 (tcp). Rule web-01-nsg/HTTPS.
09:01:40|e!|Denied: 198.51.100.20 to 10.0.0.4:443 (tcp). Rule nsg-snet-default/DenyAllInBound.
09:01:44|e|Denied: 192.0.2.10 to 10.0.0.4:443 (tcp). Rule nsg-snet-default/DenyAllInBound.
09:02:05|e|Denied: 198.51.100.77 to 10.0.0.4:80 (tcp). Rule nsg-snet-default/DenyAllInBound.
09:05:30||Allowed: 203.0.113.10 to 10.0.0.4:22 (tcp). Rule nsg-snet-default/Allow-SSH-Office, then web-01-nsg/SSH.`,
      activity: `08:59:58|!|Create or Update Network Security Group: Succeeded. nsg-snet-default, associated with subnet default of web-01-vnet. Caller: net-automation (service principal). Change CHG-5120.
09:00:31||Create or Update Network Security Group: Succeeded. nsg-snet-app, associated with subnet app of app-vnet. Caller: net-automation (service principal). Change CHG-5120.`,
      guest: `08:59:47||web-01 nginx[911]: 198.51.100.20 "GET / HTTP/2.0" 200
09:01:38||web-01 nginx[911]: 192.0.2.10 "GET /contact HTTP/2.0" 200
09:30:00||web-01 systemd[1]: nginx.service is active (running) since 07:12.` },
    res: { t: 'web-01', ty: 'Virtual machine', path: 'Virtual machines > web-01 > Networking > Network settings', rows: [
      ['Network interface web-01-nic', 'Addresses', 'Private IP 10.0.0.4. Public IP web-01-ip.'],
      ['Network interface web-01-nic', 'Network security group', 'web-01-nsg: SSH from the office, HTTPS and HTTP from Any.'],
      ['Subnet default (10.0.0.0/24)', 'Network security group', 'nsg-snet-default, added today by CHG-5120.', '!'],
      ['Effective security rules (inbound)', 'nsg-snet-default', 'Allow-SSH-Office (22), then the default rules. Nothing allows 443 or 80.', '!'],
      ['Effective security rules (inbound)', 'web-01-nsg', 'SSH (22) from the office, HTTPS (443) and HTTP (80) from Any: Allow.'],
      ['IP flow verify (inbound, TCP 443, from 198.51.100.20)', 'Result', 'Access denied. Security rule: DenyAllInBound, in nsg-snet-default.']] },
    net: [{ t: 'nsg-snet-default (on subnet default, 10.0.0.0/24)', cols: VM_NSG_COLS, rows: [['200', 'Allow-SSH-Office', '22', '203.0.113.10 (office)', 'Any', 'Allow'], ['65000', 'AllowVnetInBound', 'Any', 'VirtualNetwork', 'VirtualNetwork', 'Allow'], ['65001', 'AllowAzureLoadBalancerInBound', 'Any', 'AzureLoadBalancer', 'Any', 'Allow'], ['65500', 'DenyAllInBound', 'Any', 'Any', 'Any', 'Deny', '!']] },
      { t: 'web-01-nsg (on the network card of web-01)', cols: VM_NSG_COLS, rows: [['300', 'SSH', '22', '203.0.113.10 (office)', 'Any', 'Allow'], ['320', 'HTTPS', '443', 'Any', 'Any', 'Allow'], ['340', 'HTTP', '80', 'Any', 'Any', 'Allow'], ['65000', 'AllowVnetInBound', 'Any', 'VirtualNetwork', 'VirtualNetwork', 'Allow'], ['65001', 'AllowAzureLoadBalancerInBound', 'Any', 'AzureLoadBalancer', 'Any', 'Allow'], ['65500', 'DenyAllInBound', 'Any', 'Any', 'Any', 'Deny']] }],
    shell: [{ cmd: 'az network watcher test-ip-flow --vm web-01 -g rg-web-01-{rg} --direction Inbound --protocol TCP --local 10.0.0.4:443 --remote 198.51.100.20:60000', out: `{
!  "access": "Deny",
  "ruleName": "defaultSecurityRules/DenyAllInBound"
}` }],
    q: 'Why do visitors time out when web-01-nsg allows 443 and 80?',
    o: ['The new subnet NSG has no rule for 443 or 80, and inbound traffic must be allowed by the subnet NSG and the network card\'s NSG', 'nginx stopped on web-01 this morning', 'The public IP address changed when the network team made their change', 'The HTTPS rule in web-01-nsg needs a lower priority number than 300'], a: 0,
    why: 'When a subnet and a network card both have an NSG, inbound traffic is checked by the subnet\'s NSG first and then the card\'s, and both must allow it. CHG-5120 added nsg-snet-default at 08:59 with only an SSH rule, so its DenyAllInBound drops every visitor from 09:01. nginx is fine: the guest log shows requests right up to the change.',
    fix: [['Add rules to nsg-snet-default allowing TCP 443 and 80 from Internet to web-01\'s address, 10.0.0.4', 'need', 'Visitors get past both NSGs again, and only the web server is opened, not the whole subnet.', 'Network security group', 'Still timing out: nsg-snet-default still drops 443 and 80.'],
      ['Remove nsg-snet-default from the subnet', 'no', 'It undoes the network team\'s standard for every VM in the subnet. Add the rules the website needs instead.', 'Subnet'],
      ['Allow any port from any source in nsg-snet-default', 'no', 'It opens SSH, RDP and every other port on every VM in the subnet to the internet.', 'Network security group'],
      ['Ask the network team to add the website rules to their template', 'ok', 'Optional, and wise: an automated standard can remove manual rules the next time it runs.', 'Change']],
    done: { logs: { flow: `10:12:08||Allowed: 198.51.100.20 to 10.0.0.4:443 (tcp). Rule nsg-snet-default/Allow-HTTPS-web-01, then web-01-nsg/HTTPS.
10:12:15||Allowed: 192.0.2.10 to 10.0.0.4:443 (tcp). Rule nsg-snet-default/Allow-HTTPS-web-01, then web-01-nsg/HTTPS.` },
      res: { 3: 'Allow-HTTPS-web-01 (443) and Allow-HTTP-web-01 (80), from Internet to 10.0.0.4: Allow.', 5: 'Access allowed. Security rule: Allow-HTTPS-web-01, in nsg-snet-default.' },
      net: [{ t: 'nsg-snet-default (on subnet default, 10.0.0.0/24)', cols: VM_NSG_COLS, rows: [['200', 'Allow-SSH-Office', '22', '203.0.113.10 (office)', 'Any', 'Allow'], ['210', 'Allow-HTTPS-web-01', '443', 'Internet', '10.0.0.4', 'Allow'], ['220', 'Allow-HTTP-web-01', '80', 'Internet', '10.0.0.4', 'Allow'], ['65000', 'AllowVnetInBound', 'Any', 'VirtualNetwork', 'VirtualNetwork', 'Allow'], ['65001', 'AllowAzureLoadBalancerInBound', 'Any', 'AzureLoadBalancer', 'Any', 'Allow'], ['65500', 'DenyAllInBound', 'Any', 'Any', 'Any', 'Deny']] }],
      shell: { 0: `{
  "access": "Allow",
  "ruleName": "securityRules/Allow-HTTPS-web-01"
}` } },
    learn: 'Two NSGs are two locks on the same door: inbound traffic passes the subnet\'s NSG and then the network card\'s, and both must allow it. IP flow verify and effective security rules tell you which one said no.',
    sol: ['Read the flow logs: from 09:01, traffic to 443 is denied by nsg-snet-default, not by web-01-nsg.', 'The activity log shows CHG-5120 added that NSG to the subnet at 08:59.', 'Add rules for 443 and 80 to nsg-snet-default, for web-01\'s address only.', 'Run IP flow verify again: Access allowed. Then ask the network team to add the rules to their template.'],
    cli: `az network nsg rule create -g rg-network-{rg} --nsg-name nsg-snet-default -n Allow-HTTPS-web-01 --priority 210 --direction Inbound --access Allow --protocol Tcp --source-address-prefixes Internet --destination-address-prefixes 10.0.0.4 --destination-port-ranges 443
az network nsg rule create -g rg-network-{rg} --nsg-name nsg-snet-default -n Allow-HTTP-web-01 --priority 220 --direction Inbound --access Allow --protocol Tcp --source-address-prefixes Internet --destination-address-prefixes 10.0.0.4 --destination-port-ranges 80`,
    mods: ['m4'] },

  { id: 'vaz3', track: 'azure', level: 'Intermediate', prov: 'disk', title: 'web-01 will not boot after the new data disk', codes: ['You are in emergency mode'],
    who: 'Raj Patel', dept: 'Web team', first: 'boot',
    ticket: '"I added a data disk for uploads last week and set it to mount at boot. The VM restarted for maintenance this morning and never came back: SSH times out and the site is down."',
    brief: 'web-01 restarted at 06:10 during planned maintenance. On Friday Raj attached a 64 GiB data disk and added a line to /etc/fstab to mount it at /var/www/uploads. Boot diagnostics is on.',
    hint: 'Read the end of the serial log, then the fstab line it complains about. Is the disk it names the disk the VM has now?',
    logs: { boot: `[    0.000000]||Linux version 6.8.0-1017-azure (Ubuntu 22.04.5 LTS)
[    4.112308]||cloud-init[612]: Cloud-init v. 24.3 running 'init'.
[   95.402114]|e|systemd[1]: dev-sdc1.device: Job dev-sdc1.device/start timed out.
[   95.402290]|e!|systemd[1]: Timed out waiting for device /dev/sdc1.
[   95.402871]|e|systemd[1]: Dependency failed for /var/www/uploads.
[   95.403102]|e|systemd[1]: Dependency failed for Local File Systems.
[   95.611004]|w|You are in emergency mode. After logging in, type "journalctl -xb" to view system logs.
[   95.611230]||Give root password for maintenance (or press Control-D to continue):`,
      activity: `Fri 15:20:11||Create or Update Disk: Succeeded. web-01-uploads (64 GiB, Standard SSD). Caller: raj.patel@contoso.com.
Fri 15:21:40||Attach Disk: Succeeded. web-01-uploads to web-01, LUN 0. Caller: raj.patel@contoso.com.
06:10:02|w|Restart Virtual Machine: Succeeded. web-01, during planned maintenance.`,
      guest: `06:09:58||web-01 systemd[1]: Stopping nginx.service.
06:10:00||web-01 systemd-shutdown[1]: Syncing file systems and block devices.` },
    res: { t: 'web-01', ty: 'Virtual machine', path: 'Virtual machines > web-01 > Help > Serial console', rows: [
      ['Overview', 'Status', 'Running. The VM agent is not ready.'],
      ['Disks', 'Data disks', 'LUN 0: web-01-uploads, 64 GiB. Inside the VM it was /dev/sdc on Friday.'],
      ['Serial console: /etc/fstab', 'Line 3', '/dev/sdc1  /var/www/uploads  ext4  defaults  0  2', '!'],
      ['Serial console: lsblk', 'Disks now', 'sda (30G, the OS disk), sdb (64G, the data disk, with partition sdb1), sdc (8G, the temporary disk). There is no sdc1.', '!'],
      ['Serial console: blkid', '/dev/sdb1', 'UUID="3f7c2a9e-5b1d-4e8a-9c6f-1a2b3c4d5e6f" TYPE="ext4"'],
      ['Boot diagnostics', 'Setting', 'Enabled, with a managed storage account']] },
    shell: [{ cmd: 'az vm boot-diagnostics get-boot-log -g rg-web-01-{rg} -n web-01 | tail -4', out: `[   95.402290] systemd[1]: Timed out waiting for device /dev/sdc1.
[   95.402871] systemd[1]: Dependency failed for /var/www/uploads.
You are in emergency mode. After logging in, type "journalctl -xb" to view system logs.
Give root password for maintenance (or press Control-D to continue):` }],
    q: 'Why will web-01 not finish booting?',
    o: ['/etc/fstab mounts the data disk by its device name, /dev/sdc1, which changed at the restart, and the line has no nofail, so the missing mount stops the boot', 'The data disk is corrupt and must be restored from backup', 'Planned maintenance moved the VM to a host without enough memory', 'The NSG blocks SSH, so the VM only looks as if it is down'], a: 0,
    why: 'Linux names disks in the order it finds them, so /dev/sdc can be a different disk after a restart: on Azure, device names are not guaranteed to stay the same. The fstab line names /dev/sdc1, which no longer exists, and without nofail systemd waits, gives up and drops to emergency mode. The disk itself is fine: blkid shows it as /dev/sdb1.',
    fix: [['In the serial console, sign in with a local account that has a password, change the fstab line to mount by UUID with nofail, then reboot', 'need', 'The VM boots, and mounts the disk by its UUID whatever its device name. It would boot even if the disk were missing.', 'Serial console', 'Still in emergency mode: the fstab line still names /dev/sdc1, with no nofail.'],
      ['Restore web-01 from last night\'s backup', 'no', 'The backup has the same fstab line, so it fails the same way, and you lose today\'s uploads.', 'Backup'],
      ['Redeploy the VM to a new host', 'no', 'A new host does not change the device names, and the temporary disk is wiped.', 'Virtual machine'],
      ['Detach the data disk so the boot no longer waits for it', 'no', 'The boot still waits for /dev/sdc1 and fails. Fix the fstab line.', 'Disks']],
    done: { logs: { boot: `[    9.201004]||systemd[1]: Mounted /var/www/uploads.
[    9.874102]||systemd[1]: Reached target Multi-User System.
[   10.002311]||Ubuntu 22.04.5 LTS web-01 ttyS0` },
      res: { 0: 'Running. The VM agent is ready.', 2: 'UUID=3f7c2a9e-5b1d-4e8a-9c6f-1a2b3c4d5e6f  /var/www/uploads  ext4  defaults,nofail  0  2' },
      shell: { 0: `[    9.201004] systemd[1]: Mounted /var/www/uploads.
[    9.874102] systemd[1]: Reached target Multi-User System.
Ubuntu 22.04.5 LTS web-01 ttyS0` } },
    learn: 'Never mount a data disk by its device name: on Azure, /dev/sdX names can change at any restart. Use the UUID from blkid, and add nofail so a missing disk can never stop the VM booting.',
    sol: ['Boot diagnostics shows the VM timed out waiting for /dev/sdc1 and dropped to emergency mode.', 'Open the serial console and sign in with a local account that has a password.', 'Run blkid for the data disk\'s UUID, and change the fstab line to UUID=... with defaults,nofail.', 'Reboot. The serial log reaches the login prompt and the site is back.'],
    cli: `sudo blkid /dev/sdb1
sudo nano /etc/fstab    # the line becomes: UUID=3f7c2a9e-5b1d-4e8a-9c6f-1a2b3c4d5e6f  /var/www/uploads  ext4  defaults,nofail  0  2
sudo mount -a && sudo reboot`,
    mods: ['m3'] },

  { id: 'vaz4', track: 'azure', level: 'Starter', prov: 'net', title: 'The contractor cannot sign in to the dev VM',
    who: 'Lee Morgan', dept: 'Contractor, web team', first: 'guest',
    ticket: '"I was told to sign in to dev-01 with my contoso.com account using az ssh vm. I can see the VM in the portal, but the connection fails with Permission denied. Can you check my access?"',
    brief: 'dev-01 runs Ubuntu with Microsoft Entra ID sign-in: the AADSSHLoginForLinux extension is installed, and nobody uses local SSH keys. Lee joined as a contractor on Monday and was given Reader on the resource group.',
    hint: 'Seeing a VM in the portal and signing in to it are different permissions. Which roles let a Microsoft Entra account sign in to a Linux VM?',
    logs: { guest: `10:02:11||dev-01 sshd[2210]: Accepted publickey for sam.green@contoso.com from 198.51.100.12 port 50122 (Microsoft Entra ID certificate).
10:14:37|e!|dev-01 aad_certhandler[2391]: Access denied for lee.morgan@contoso.com: no Virtual Machine User Login or Virtual Machine Administrator Login role for this VM.
10:14:37|e|dev-01 sshd[2391]: Connection closed by authenticating user lee.morgan@contoso.com 198.51.100.41 port 61022 [preauth]`,
      activity: 'Mon 09:31:02||Create role assignment: Succeeded. lee.morgan@contoso.com, Reader, on rg-dev-01-{rg}. Caller: emma.jones@contoso.com.' },
    res: { t: 'dev-01', ty: 'Virtual machine', path: 'Virtual machines > dev-01 > Extensions + applications', rows: [
      ['Extensions', 'AADSSHLoginForLinux', 'Provisioning succeeded'],
      ['Configuration', 'Login with Microsoft Entra ID', 'Enabled'],
      ['Networking', 'Inbound port rules', 'SSH (22) from the office and the VPN range 198.51.100.0/24'],
      ['Connect', 'Last message for Lee', 'Permission denied (publickey).']] },
    acc: [{ t: 'Role assignments on dev-01, including inherited', cols: ['Who', 'Role', 'Scope'], rows: [['Lab-Admins (group)', 'Owner', 'Subscription (inherited)'], ['Web-Team (group)', 'Virtual Machine User Login', 'Resource group rg-dev-01-{rg} (inherited)'], ['Lee Morgan (lee.morgan@contoso.com)', 'Reader', 'Resource group rg-dev-01-{rg} (inherited)', '!'], ['Sam Green', 'Virtual Machine Administrator Login', 'This resource']] }],
    shell: [{ cmd: 'az ssh vm -g rg-dev-01-{rg} -n dev-01    (run as Lee, on a screen share)', out: '!lee.morgan@contoso.com@dev-01: Permission denied (publickey).' }],
    q: 'Why can Lee see dev-01 but not sign in to it?',
    o: ['Lee has Reader, which shows the VM in the portal, but Microsoft Entra sign-in to the VM needs the Virtual Machine User Login role', 'The NSG blocks SSH from Lee\'s address', 'The AADSSHLoginForLinux extension failed to install', 'Lee must copy an SSH public key onto the VM first'], a: 0,
    why: 'Microsoft Entra sign-in to a VM is controlled by Azure roles: Virtual Machine User Login for a normal user, Virtual Machine Administrator Login for sudo. Reader only lets Lee see the VM. The guest log shows his connection reached dev-01 from the VPN range, so the network is fine, and the extension succeeded.',
    fix: [['Add Lee to the Web-Team group, which has Virtual Machine User Login on the resource group', 'need', 'Lee can sign in as a normal user, through a group, so the access is easy to remove when the contract ends.', 'Microsoft Entra groups', 'Still denied: Lee still has no sign-in role.'],
      ['Give Lee Virtual Machine Administrator Login on the subscription', 'no', 'Far too much: it gives sudo on every VM in the subscription that uses Entra sign-in.', 'Access control (IAM)'],
      ['Create a local account with a password for Lee on dev-01', 'no', 'It goes around the company\'s sign-in, MFA and leaver process, and the password will outlive the contract.', 'Virtual machine'],
      ['Ask Lee to run az login again before he retries', 'ok', 'Optional: a fresh sign-in picks up the new group membership sooner.', 'User']],
    done: { logs: { guest: '11:02:44||dev-01 sshd[2810]: Accepted publickey for lee.morgan@contoso.com from 198.51.100.41 port 61544 (Microsoft Entra ID certificate).' },
      acc: [{ t: 'Role assignments on dev-01, including inherited', cols: ['Who', 'Role', 'Scope'], rows: [['Lab-Admins (group)', 'Owner', 'Subscription (inherited)'], ['Web-Team (group), now including Lee Morgan', 'Virtual Machine User Login', 'Resource group rg-dev-01-{rg} (inherited)'], ['Lee Morgan (lee.morgan@contoso.com)', 'Reader', 'Resource group rg-dev-01-{rg} (inherited)'], ['Sam Green', 'Virtual Machine Administrator Login', 'This resource']] }],
      res: { 3: 'Connected.' },
      shell: { 0: `Welcome to Ubuntu 22.04.5 LTS
lee.morgan@contoso.com@dev-01:~$` } },
    learn: 'Seeing a VM and signing in to it are separate permissions. With Microsoft Entra sign-in, Virtual Machine User Login lets people in and Virtual Machine Administrator Login gives them sudo. Grant them through a group, at the smallest scope.',
    sol: ['The guest log shows Lee\'s connection reached dev-01 and was refused for lack of a sign-in role.', 'Access on dev-01: Lee has Reader only.', 'Add Lee to Web-Team, which has Virtual Machine User Login on the resource group.', 'Lee runs az login again, and az ssh vm works.'],
    cli: 'az ad group member add --group Web-Team --member-id $(az ad user show --id lee.morgan@contoso.com --query id -o tsv)',
    mods: ['m4'] },

  { id: 'vaz5', track: 'azure', level: 'Advanced', prov: 'disk', title: 'Backups of the app server have failed all week', codes: ['UserErrorGuestAgentStatusUnavailable'],
    who: 'Priya Shah', dept: 'Operations', first: 'backup',
    logMeta: { backup: ['backup', 'Backup jobs', 'Jobs for the vault rsv-prod-{rg}, from Backup center'] },
    ticket: '"The weekly backup report says app-01 has had no good backup since Tuesday. Nobody changed the backup policy. Can you find out why before the weekend?"',
    brief: 'app-01 is a Windows Server VM, backed up every night at 22:00 to the vault rsv-prod-{rg}. On Tuesday afternoon a contractor ran a server hardening script from a checklist.',
    hint: 'Azure Backup reaches inside the VM through the VM agent. Is the agent healthy, and what did Tuesday\'s script change?',
    logs: { backup: `Mon 22:14:40||Backup (Azure VM): Completed. app-01. Recovery point 22:02.
Tue 22:31:05|e|Backup (Azure VM): Failed. app-01. Error code UserErrorGuestAgentStatusUnavailable: VM Agent unable to communicate with Azure Backup.
Wed 22:30:58|e|Backup (Azure VM): Failed. app-01. Error code UserErrorGuestAgentStatusUnavailable.
Thu 22:31:12|e|Backup (Azure VM): Failed. app-01. Error code UserErrorGuestAgentStatusUnavailable.`,
      guest: `Tue 14:02:10|!|app-01 Service Control Manager: The start type of the Windows Azure Guest Agent service was changed from auto start to disabled. User: CONTOSO\\contractor-kb.
Tue 14:02:11|w|app-01 Service Control Manager: The Windows Azure Guest Agent service entered the stopped state.
Tue 14:05:40||app-01 Microsoft-Windows-Security-Auditing: System audit policy was changed. User: CONTOSO\\contractor-kb.`,
      activity: 'Tue 13:58:20||Run Command (RunPowerShellScript): Succeeded. app-01. Caller: contractor-kb@contoso.com.' },
    res: { t: 'app-01', ty: 'Virtual machine', path: 'Virtual machines > app-01 > Overview', rows: [
      ['Overview', 'Status', 'Running'],
      ['Properties', 'Agent status', 'Not Ready. Last report: Tuesday 14:02.', '!'],
      ['Backup', 'Last backup status', 'Failed: UserErrorGuestAgentStatusUnavailable'],
      ['Backup', 'Policy', 'DailyPolicy, 22:00, keep 30 days. Last changed in August.'],
      ['Extensions', 'VMSnapshot (Azure Backup)', 'Unknown: the agent is not reporting']] },
    net: [{ t: 'app-01-nsg (outbound)', cols: VM_NSG_COLS, rows: [['65000', 'AllowVnetOutBound', 'Any', 'VirtualNetwork', 'VirtualNetwork', 'Allow'], ['65001', 'AllowInternetOutBound', 'Any', 'Any', 'Internet', 'Allow'], ['65500', 'DenyAllOutBound', 'Any', 'Any', 'Any', 'Deny']] }],
    shell: [{ cmd: 'az vm run-command invoke -g rg-app-01-{rg} -n app-01 --command-id RunPowerShellScript --scripts "Get-Service WindowsAzureGuestAgent"', out: `(VMAgentStatusCommunicationError) VM 'app-01' has not reported status for VM agent or extensions.
Verify that the OS is up and healthy, the VM has a running VM agent,
and that it can establish outbound connections to Azure storage.` },
      { cmd: 'Get-Service WindowsAzureGuestAgent, RdAgent | Select Name, Status, StartType    (in a Bastion session)', out: `Name                    Status   StartType
----                    ------   ---------
!WindowsAzureGuestAgent  Stopped  Disabled
RdAgent                 Running  Automatic` }],
    q: 'Why have app-01\'s backups failed every night since Tuesday?',
    o: ['Tuesday\'s hardening script disabled the Windows Azure Guest Agent service, and Azure Backup needs the VM agent to take its snapshot', 'The backup vault ran out of storage', 'The NSG blocks outbound traffic to Azure', 'The backup policy now runs when the VM is stopped'], a: 0,
    why: 'Azure Backup asks the VM agent to run its snapshot extension. The event log shows the contractor\'s script set WindowsAzureGuestAgent to disabled at 14:02 on Tuesday. The agent has not reported since, and every backup from that night fails with UserErrorGuestAgentStatusUnavailable. Outbound traffic is allowed, and the policy has not changed since August.',
    fix: [['In a Bastion session, set WindowsAzureGuestAgent to Automatic and start it', 'need', 'The agent reports Ready within minutes, and extensions, Run Command and backups work again.', 'Virtual machine', 'Still failing: the VM agent is still stopped.'],
      ['Once the agent is Ready, run Backup now and check the job completes', 'need', 'There is a good recovery point today, not in a week.', 'Backup center', 'The agent works, but there is still no good backup since Monday. Run one now.'],
      ['Take the agent step out of the hardening checklist', 'ok', 'Optional, and wise: the next server hardened from the checklist would break the same way.', 'Change'],
      ['Stop protection, delete the backup data, then protect app-01 again', 'no', 'It throws away 30 days of recovery points and does not fix the agent.', 'Backup center'],
      ['Rebuild app-01 from its image', 'no', 'Far too much: one service setting is wrong.', 'Virtual machine']],
    done: { logs: { backup: 'Fri 11:20:44||Backup (Azure VM): Completed. app-01. Recovery point 11:08, on demand.',
      guest: `Fri 11:02:31||app-01 Service Control Manager: The start type of the Windows Azure Guest Agent service was changed from disabled to auto start. User: CONTOSO\\lab-admin.
Fri 11:02:33||app-01 Service Control Manager: The Windows Azure Guest Agent service entered the running state.` },
      res: { 1: 'Ready. Last report: just now.', 2: 'Completed: on-demand backup at 11:08', 4: 'Provisioning succeeded' },
      shell: { 0: `Status   Name                    DisplayName
------   ----                    -----------
Running  WindowsAzureGuestAgent  Windows Azure Guest Agent`, 1: `Name                    Status   StartType
----                    ------   ---------
WindowsAzureGuestAgent  Running  Automatic
RdAgent                 Running  Automatic` } },
    learn: 'The VM agent is how Azure reaches inside a VM: extensions, Run Command and backups all depend on it. If it is not Ready, fix the agent first, then prove the fix with a backup you run now.',
    sol: ['Backup jobs have failed every night since Tuesday with UserErrorGuestAgentStatusUnavailable.', 'The VM shows Agent status Not Ready since Tuesday 14:02, the time the event log shows the script disabling the agent.', 'Through Bastion, set WindowsAzureGuestAgent to Automatic and start it.', 'Wait for Ready, run Backup now, and fix the checklist.'],
    cli: `Set-Service -Name WindowsAzureGuestAgent -StartupType Automatic
Start-Service -Name WindowsAzureGuestAgent
# then, from Cloud Shell:
az backup protection backup-now -g rg-backup-{rg} --vault-name rsv-prod-{rg} --container-name app-01 --item-name app-01 --backup-management-type AzureIaasVM --retain-until 21-01-2027`,
    mods: ['m3'] },

  { id: 'vaz6', track: 'azure', level: 'Advanced', prov: 'net', title: 'Browsers say the website is not secure',
    who: 'Tom Reid', dept: 'Marketing', first: 'guest',
    ticket: '"Since this morning visitors get a full-page warning that says the connection is not private. The site worked yesterday. Have we been hacked?"',
    brief: 'web-01 serves www.contoso.com with a free Let\'s Encrypt certificate, renewed automatically by certbot. In October a security review removed rules that looked unnecessary from web-01-nsg.',
    hint: 'A Let\'s Encrypt certificate lasts 90 days, and certbot starts renewing it a month before it runs out. What does certbot need from the internet to prove you own the site?',
    logs: { guest: `Nov 22 03:12:40|e!|web-01 certbot[4102]: Challenge failed for domain www.contoso.com. http-01 challenge: Timeout during connect (likely firewall problem).
Dec 08 03:12:51|e|web-01 certbot[5521]: Challenge failed for domain www.contoso.com. http-01 challenge: Timeout during connect (likely firewall problem).
Dec 21 03:12:44|e|web-01 certbot[6012]: All renewals failed. The following certificates could not be renewed: /etc/letsencrypt/live/www.contoso.com/fullchain.pem (failure)`,
      activity: `Oct 14 10:20:11|!|Delete Security Rule: Succeeded. HTTP (port 80) on web-01-nsg. Caller: security-review@contoso.com. Comment: only HTTPS is needed.
Oct 14 10:21:02||Delete Security Rule: Succeeded. RDP-temp (port 3389) on web-01-nsg. Caller: security-review@contoso.com.`,
      flow: `Dec 21 03:12:39|e|Denied: 192.0.2.201 to 10.0.0.4:80 (tcp). Rule web-01-nsg/DenyAllInBound.
Dec 22 08:01:12||Allowed: 198.51.100.20 to 10.0.0.4:443 (tcp). Rule web-01-nsg/HTTPS.` },
    res: { t: 'web-01', ty: 'Virtual machine', path: 'Virtual machines > web-01 > Networking', rows: [
      ['Inbound port rules', 'SSH (22)', 'Allow from 203.0.113.10 (office)'],
      ['Inbound port rules', 'HTTPS (443)', 'Allow from Any'],
      ['Inbound port rules', 'HTTP (80)', 'No rule: deleted on 14 October by the security review.', '!'],
      ['Certificate, seen from a browser', 'www.contoso.com', 'Issued by Let\'s Encrypt. Expired on 21 December 2026, 23:59 GMT.'],
      ['Certificate, seen from a browser', 'Browser message', 'Your connection is not private. NET::ERR_CERT_DATE_INVALID']] },
    net: [{ t: 'web-01-nsg (on the network card of web-01)', cols: VM_NSG_COLS, rows: [['300', 'SSH', '22', '203.0.113.10 (office)', 'Any', 'Allow'], ['320', 'HTTPS', '443', 'Any', 'Any', 'Allow'], ['65000', 'AllowVnetInBound', 'Any', 'VirtualNetwork', 'VirtualNetwork', 'Allow'], ['65001', 'AllowAzureLoadBalancerInBound', 'Any', 'AzureLoadBalancer', 'Any', 'Allow'], ['65500', 'DenyAllInBound', 'Any', 'Any', 'Any', 'Deny']] }],
    shell: [{ cmd: 'az vm run-command invoke -g rg-web-01-{rg} -n web-01 --command-id RunShellScript --scripts "certbot certificates"', out: `Found the following certs:
  Certificate Name: www.contoso.com
    Domains: www.contoso.com
    Expiry Date: 2026-12-21 23:59:59+00:00 (INVALID: EXPIRED)
    Certificate Path: /etc/letsencrypt/live/www.contoso.com/fullchain.pem` }],
    q: 'Why did the certificate expire, when certbot renews it automatically?',
    o: ['Renewal uses the HTTP-01 challenge, which needs port 80 open to the internet, and the October review deleted the HTTP rule, so every renewal timed out', 'Let\'s Encrypt stopped issuing free certificates', 'The site was hacked and the certificate was replaced', 'certbot\'s timer was turned off when the VM was patched'], a: 0,
    why: 'With the HTTP-01 challenge, Let\'s Encrypt connects to the site on port 80 to check a token before it issues a new certificate. The review deleted the HTTP rule on 14 October, so from 22 November every renewal failed with "Timeout during connect (likely firewall problem)", and the 90-day certificate ran out on 21 December. Nothing was hacked: certbot kept trying and logged each failure.',
    fix: [['Put back an inbound rule allowing TCP 80 from Any in web-01-nsg', 'need', 'Let\'s Encrypt can reach the challenge again, and nginx sends every other request on port 80 straight to HTTPS.', 'Network security group', 'The renewal still times out: nothing allows port 80 from the internet.'],
      ['Run certbot renew, then reload nginx', 'need', 'A new 90-day certificate is issued and served at once, not at the next timer run.', 'Run Command', 'Port 80 is open, but the expired certificate is still being served. Renew it now.'],
      ['Add an alert for certificates that expire within 14 days', 'ok', 'Optional, and wise: the next failure is caught weeks early.', 'Monitoring'],
      ['Allow port 80 only from the office address', 'no', 'Let\'s Encrypt checks from its own servers on the internet, so the renewal would still fail.', 'Network security group'],
      ['Tell visitors to click through the warning', 'no', 'It teaches people to ignore real warnings, and many browsers will not let them.', 'Users']],
    done: { logs: { guest: `Dec 22 11:41:08||web-01 certbot[7120]: Congratulations, all renewals succeeded: /etc/letsencrypt/live/www.contoso.com/fullchain.pem (success)
Dec 22 11:41:09||web-01 systemd[1]: Reloaded nginx.service.`, flow: 'Dec 22 11:41:05||Allowed: 192.0.2.201 to 10.0.0.4:80 (tcp). Rule web-01-nsg/HTTP.' },
      res: { 2: 'Allow from Any (priority 340)', 3: 'Issued by Let\'s Encrypt. Valid until 22 March 2027.', 4: 'The padlock shows: Connection is secure.' },
      net: [{ t: 'web-01-nsg (on the network card of web-01)', cols: VM_NSG_COLS, rows: [['300', 'SSH', '22', '203.0.113.10 (office)', 'Any', 'Allow'], ['320', 'HTTPS', '443', 'Any', 'Any', 'Allow'], ['340', 'HTTP', '80', 'Any', 'Any', 'Allow'], ['65000', 'AllowVnetInBound', 'Any', 'VirtualNetwork', 'VirtualNetwork', 'Allow'], ['65001', 'AllowAzureLoadBalancerInBound', 'Any', 'AzureLoadBalancer', 'Any', 'Allow'], ['65500', 'DenyAllInBound', 'Any', 'Any', 'Any', 'Deny']] }],
      shell: { 0: `Found the following certs:
  Certificate Name: www.contoso.com
    Domains: www.contoso.com
    Expiry Date: 2027-03-22 10:41:06+00:00 (VALID: 89 days)
    Certificate Path: /etc/letsencrypt/live/www.contoso.com/fullchain.pem` } },
    learn: 'Automatic renewal still needs a way in: the HTTP-01 challenge needs port 80 open to everyone. Before deleting a rule that looks unused, find out what depends on it, and watch certificate expiry so a failing renewal is caught weeks early.',
    sol: ['The guest log shows certbot failing every renewal since 22 November: timeout during connect, likely a firewall problem.', 'The activity log shows the HTTP rule was deleted from web-01-nsg on 14 October.', 'Put back the rule for TCP 80 from Any.', 'Run certbot renew and reload nginx, then add an expiry alert.'],
    cli: `az network nsg rule create -g rg-web-01-{rg} --nsg-name web-01-nsg -n HTTP --priority 340 --access Allow --protocol Tcp --destination-port-ranges 80
az vm run-command invoke -g rg-web-01-{rg} -n web-01 --command-id RunShellScript --scripts "certbot renew && systemctl reload nginx"`,
    mods: ['m4'] },

  // ================================================================ GOOGLE CLOUD
  { id: 'vgc1', track: 'gcp', level: 'Starter', prov: 'net', title: 'The new web server cannot be reached',
    who: 'Ana Costa', dept: 'Marketing', first: 'fw',
    ticket: '"The agency says our new site is live on web-02, but when I open its address the browser just times out. The old site on web-01 still works."',
    brief: 'Raj created web-02 yesterday with gcloud, from a script he found on a blog. The project uses the default network, where default-allow-http and default-allow-https only apply to VMs with the http-server and https-server network tags.',
    hint: 'Google Cloud firewall rules choose their VMs. Compare web-02 with web-01.',
    logs: { fw: `08:12:05||ALLOWED: 198.51.100.20 to web-01:443 (tcp). Rule default-allow-https.
09:31:40|e|DENIED: 198.51.100.20 to web-02:443 (tcp). Implied deny ingress.
09:31:44|e|DENIED: 198.51.100.20 to web-02:80 (tcp). Implied deny ingress.`,
      admin: 'Mon 16:40:12|!|compute.instances.insert: OK. web-02 in {gcpZone}, e2-medium, ephemeral external IP, network tags: none. Principal: raj.patel@contoso.com.',
      guest: '09:00:02||web-02 systemd[1]: nginx.service is active (running).' },
    res: { t: 'web-02', ty: 'VM instance', path: 'Compute Engine > VM instances > web-02 > Details', rows: [
      ['Details', 'Status', 'Running'],
      ['Networking', 'External IP', 'Ephemeral, assigned'],
      ['Networking', 'Network tags', 'None', '!'],
      ['Networking', 'Firewalls', 'Allow HTTP traffic: off. Allow HTTPS traffic: off.'],
      ['Compare: web-01', 'Network tags', 'http-server, https-server']] },
    shell: [{ cmd: 'gcloud compute ssh web-02 --zone={gcpZone} --tunnel-through-iap --command="curl -sI http://localhost | head -1"', out: 'HTTP/1.1 200 OK' },
      { cmd: 'gcloud compute instances describe web-02 --zone={gcpZone} --format="value(tags.items)"', out: '!(empty: web-02 has no network tags)' }],
    q: 'Why can visitors not reach web-02, when the site runs on it?',
    o: ['web-02 has no http-server or https-server tag, so the allow rules do not cover it and the implied deny ingress rule drops visitors', 'The ephemeral external IP has not finished being assigned', 'nginx is not running on web-02', 'The default network blocks web traffic to new VMs for 24 hours'], a: 0,
    why: 'A Google Cloud firewall rule only applies to its targets. default-allow-http and default-allow-https target the http-server and https-server tags, and web-02 was created with no tags, so nothing allows 80 or 443 to it and the implied deny ingress rule drops the traffic. nginx answers on the VM itself, so the server is fine.',
    fix: [['Add the http-server and https-server network tags to web-02', 'need', 'The existing rules now cover web-02, and the site loads within seconds. No restart is needed.', 'VM instance', 'Still timing out: web-02 still has no tags that the allow rules target.'],
      ['Change default-allow-https to apply to all instances in the network', 'no', 'It opens 443 on every VM in the network, including ones that must never be public.', 'Firewall'],
      ['Delete web-02 and create it again in the console', 'no', 'It would work, but it is slow, and the tags are the only thing missing.', 'VM instance'],
      ['Add --tags=http-server,https-server to the build script', 'ok', 'Optional, and wise: the next VM from the script gets it right.', 'Script']],
    done: { logs: { fw: '10:05:12||ALLOWED: 198.51.100.20 to web-02:443 (tcp). Rule default-allow-https.' },
      res: { 2: 'http-server, https-server', 3: 'Allow HTTP traffic: on. Allow HTTPS traffic: on.' }, shell: { 1: 'http-server;https-server' } },
    learn: 'Google Cloud firewall rules pick their VMs by target: all instances, a network tag or a service account. A VM without the tag is not covered, however open the rule looks. Ticking Allow HTTP and HTTPS traffic in the console just adds the tags.',
    sol: ['Firewall logs show web-02 denied by the implied deny ingress rule, while web-01 is allowed by default-allow-https.', 'web-02 has no network tags; web-01 has http-server and https-server.', 'Add the two tags to web-02.', 'The firewall log shows ALLOWED, and the site loads.'],
    cli: 'gcloud compute instances add-tags web-02 --zone={gcpZone} --tags=http-server,https-server',
    mods: ['m4'] },

  { id: 'vgc2', track: 'gcp', level: 'Intermediate', prov: 'net', title: 'SSH stopped working when OS Login was turned on', codes: ['Permission denied (publickey)'],
    who: 'Lee Morgan', dept: 'Contractor, web team', first: 'admin',
    ticket: '"Since Monday I get Permission denied (publickey) when I SSH to dev-01. My key has not changed and it worked last week."',
    brief: 'On Monday the security team set enable-oslogin to TRUE in the project metadata, so SSH now uses Google accounts and IAM roles instead of keys in metadata. dev-01 runs as the service account dev-01-sa. Lee still has the project-wide SSH key he was given in the summer.',
    hint: 'With OS Login on, who may sign in is decided by IAM, not by keys. Which roles does Lee have?',
    logs: { admin: `Mon 09:00:12|!|compute.projects.setCommonInstanceMetadata: OK. enable-oslogin=TRUE. Principal: security@contoso.com.
Jul 03 14:22:40||compute.projects.setCommonInstanceMetadata: OK. ssh-keys: added lee. Principal: sam.green@contoso.com.`,
      guest: `10:22:41|e|dev-01 sshd[1820]: Connection closed by authenticating user lee_morgan_contoso_com 35.235.241.30 port 51022 [preauth]
10:22:41|e|dev-01 sshd[1820]: OS Login: lee.morgan@contoso.com is not allowed to sign in to this VM.` },
    res: { t: 'dev-01', ty: 'VM instance', path: 'Compute Engine > VM instances > dev-01 > Details', rows: [
      ['Details', 'Status', 'Running'],
      ['Security and access', 'OS Login', 'On: from the project metadata enable-oslogin=TRUE, set on Monday.'],
      ['Security and access', 'SSH keys', 'Project-wide key for lee, added in July. Ignored while OS Login is on.'],
      ['Security and access', 'Service account', 'dev-01-sa@contoso-web.iam.gserviceaccount.com'],
      ['Networking', 'Firewall', 'allow-ssh-iap: 35.235.240.0/20 to tcp:22']] },
    acc: [{ t: 'IAM: project contoso-web', cols: ['Principal', 'Role', 'Granted on'], rows: [['group:lab-admins@contoso.com', 'Owner', 'Project'], ['group:web-team@contoso.com', 'Compute OS Admin Login', 'Project'], ['group:web-team@contoso.com', 'IAP-secured Tunnel User', 'Project'], ['group:web-team@contoso.com', 'Service Account User', 'Service account dev-01-sa'], ['user:lee.morgan@contoso.com', 'IAP-secured Tunnel User', 'Project', '!'], ['user:lee.morgan@contoso.com', 'Compute Viewer', 'Project', '!']] }],
    shell: [{ cmd: 'gcloud compute ssh dev-01 --zone={gcpZone} --tunnel-through-iap    (run as Lee)', out: `lee_morgan_contoso_com@dev-01: Permission denied (publickey).
ERROR: (gcloud.compute.ssh) [/usr/bin/ssh] exited with return code [255].` }],
    q: 'Why does Lee\'s SSH fail since Monday?',
    o: ['OS Login is now on, so keys in metadata are ignored and IAM decides, and Lee has no OS Login role', 'IAP no longer allows Lee\'s address', 'Lee\'s private key has expired', 'The firewall rule for IAP was deleted on Monday'], a: 0,
    why: 'With enable-oslogin set to TRUE, the VM stops reading SSH keys from metadata and asks IAM who may sign in: Compute OS Login, or Compute OS Admin Login for sudo, plus Service Account User when the VM runs as a service account. Lee has only IAP-secured Tunnel User and Compute Viewer, so the tunnel opens and SSH then refuses him. The firewall rule and IAP are fine.',
    fix: [['Grant Lee Compute OS Login on the project, and Service Account User on dev-01-sa', 'need', 'Lee signs in as a normal user with his Google account. He only gets sudo if someone grants Compute OS Admin Login.', 'IAM', 'Still denied: Lee still has no OS Login role.'],
      ['Set enable-oslogin back to FALSE on the project', 'no', 'It undoes the security team\'s change for every VM, and brings back keys nobody can track.', 'Metadata'],
      ['Add Lee\'s key to dev-01\'s own metadata', 'no', 'Metadata keys are ignored while OS Login is on, so it changes nothing.', 'VM instance'],
      ['Ask Lee to connect with gcloud compute ssh, which adds a key to his OS Login profile', 'ok', 'Optional: gcloud handles the key for him.', 'User']],
    done: { logs: { guest: '11:05:40||dev-01 sshd[2412]: Accepted publickey for lee_morgan_contoso_com from 35.235.241.30 port 40122 ssh2' },
      acc: [{ t: 'IAM: project contoso-web', cols: ['Principal', 'Role', 'Granted on'], rows: [['group:lab-admins@contoso.com', 'Owner', 'Project'], ['group:web-team@contoso.com', 'Compute OS Admin Login', 'Project'], ['group:web-team@contoso.com', 'IAP-secured Tunnel User', 'Project'], ['group:web-team@contoso.com', 'Service Account User', 'Service account dev-01-sa'], ['user:lee.morgan@contoso.com', 'IAP-secured Tunnel User', 'Project'], ['user:lee.morgan@contoso.com', 'Compute Viewer', 'Project'], ['user:lee.morgan@contoso.com', 'Compute OS Login', 'Project'], ['user:lee.morgan@contoso.com', 'Service Account User', 'Service account dev-01-sa']] }],
      shell: { 0: `Welcome to Ubuntu 24.04.1 LTS
lee_morgan_contoso_com@dev-01:~$` } },
    learn: 'With OS Login, IAM decides who can SSH: Compute OS Login to sign in, Compute OS Admin Login for sudo, and Service Account User if the VM runs as a service account. Keys in metadata stop working, which is the point: access follows the person\'s account.',
    sol: ['The audit log shows enable-oslogin set to TRUE on Monday morning.', 'dev-01 now uses OS Login, so Lee\'s key in metadata is ignored.', 'Lee has no OS Login role in IAM.', 'Grant Compute OS Login and Service Account User on dev-01-sa. Lee connects with gcloud compute ssh.'],
    cli: `gcloud projects add-iam-policy-binding contoso-web --member=user:lee.morgan@contoso.com --role=roles/compute.osLogin
gcloud iam service-accounts add-iam-policy-binding dev-01-sa@contoso-web.iam.gserviceaccount.com --member=user:lee.morgan@contoso.com --role=roles/iam.serviceAccountUser`,
    mods: ['m4'] },

  { id: 'vgc3', track: 'gcp', level: 'Intermediate', prov: 'disk', title: 'The shop stopped taking orders', codes: ['No space left on device'],
    who: 'Raj Patel', dept: 'Web team', first: 'guest',
    ticket: '"The shop shows a database error at checkout since about eleven. The home page still loads. Nothing was deployed today."',
    brief: 'shop-01 runs the web shop and its MySQL database on one VM with a 10 GB balanced boot disk. Three weeks ago someone turned on debug logging to chase a payment bug, and nobody turned it off.',
    hint: 'The home page only reads. An order is a write. What does MySQL need to write?',
    logs: { guest: `10:57:40|w|shop-01 php-fpm[2210]: /var/www/shop/var/log/debug.log is now 6.8 GB.
10:58:12|e!|shop-01 mysqld[1203]: Disk is full writing ./shop/orders.ibd (Errcode: 28 - No space left on device). Waiting for someone to free space.
10:58:30|e|shop-01 php-fpm[2210]: SQLSTATE[HY000]: General error: 1021 Disk full; waiting for someone to free some space.` },
    res: { t: 'shop-01', ty: 'VM instance', path: 'Compute Engine > VM instances > shop-01 > Observability', rows: [
      ['Details', 'Boot disk', 'shop-01, balanced persistent disk, 10 GB'],
      ['Observability (Ops Agent)', 'Disk utilisation, /', '100% since 10:58'],
      ['Observability (Ops Agent)', 'CPU utilisation', '12%'],
      ['Observability (Ops Agent)', 'Memory utilisation', '61%'],
      ['Snapshot schedule', 'daily-backup', 'Last snapshot: 02:00 today']] },
    shell: [{ cmd: 'gcloud compute ssh shop-01 --zone={gcpZone} --tunnel-through-iap --command="df -h / && sudo du -sh /var/www/shop/var/log /var/lib/mysql"', out: `Filesystem      Size  Used Avail Use% Mounted on
/dev/sda1       9.6G  9.6G     0 100% /
!6.8G    /var/www/shop/var/log
2.1G    /var/lib/mysql` }],
    q: 'Why does checkout fail when the home page loads?',
    o: ['The 10 GB boot disk is full, mostly with a debug log, so MySQL cannot write new orders and waits for space', 'MySQL ran out of memory', 'The payment provider is down', 'The 02:00 snapshot locked the disk'], a: 0,
    why: 'The home page only reads, but an order is a write. The disk reached 100% at 10:58, and MySQL logs error 28, no space left on device, and waits. du shows 6.8 GB of the 9.6 GB is the debug log left on three weeks ago. Memory and CPU are normal, and a snapshot does not lock a persistent disk.',
    fix: [['Turn off debug logging, then empty debug.log with truncate', 'need', 'Space comes back at once: MySQL carries on writing and checkout works.', 'Inside the VM', 'Still full: the debug log is still there, and still growing.'],
      ['Grow the boot disk to 20 GB, then grow the partition and file system', 'ok', 'Optional, and sensible: 10 GB is tight for a shop and its database. It can be done while the VM runs.', 'Disks'],
      ['Delete MySQL\'s binary logs and data files to free space', 'no', 'You would lose orders and could break the database. Never delete database files to make room.', 'Inside the VM'],
      ['Restart the VM', 'no', 'The disk is still full after a restart, and MySQL may not start at all.', 'VM instance']],
    done: { logs: { guest: `11:20:31||shop-01 mysqld[1203]: Disk space is available again: the write to ./shop/orders.ibd continues.
11:21:05||shop-01 php-fpm[2210]: Order 100482 saved.` },
      res: { 1: '41% after the clean-up' },
      shell: { 0: `Filesystem      Size  Used Avail Use% Mounted on
/dev/sda1       9.6G  3.9G  5.7G  41% /
12K     /var/www/shop/var/log
2.1G    /var/lib/mysql` } },
    learn: 'A full disk breaks writes first: pages that only read keep working, which hides the problem. Watch disk use with the Ops Agent, rotate logs, and never leave debug logging on.',
    sol: ['The guest log shows MySQL error 28, no space left on device, from 10:58.', 'df shows the boot disk at 100%, and du shows 6.8 GB of debug log.', 'Turn debug logging off, then empty the log with truncate.', 'Checkout works again. Grow the disk to 20 GB and add log rotation so it cannot happen again.'],
    cli: `gcloud compute ssh shop-01 --zone={gcpZone} --tunnel-through-iap --command="sudo truncate -s 0 /var/www/shop/var/log/debug.log"
gcloud compute disks resize shop-01 --zone={gcpZone} --size=20GB`,
    mods: ['m3'] },

  { id: 'vgc4', track: 'gcp', level: 'Advanced', prov: 'ops', title: 'The office-hours schedule never stops the VMs',
    who: 'Ana Costa', dept: 'Finance', first: 'admin',
    ticket: '"We were told the dev VMs would stop at 19:00 every evening to save money, but the bill shows them running all night. Is the schedule broken?"',
    brief: 'Last week Sam created an instance schedule, office-hours, that starts VMs at 08:00 and stops them at 19:00, {tz}, and attached it to dev-01 and dev-02. The project was set up recently from a template with tightened IAM.',
    hint: 'An instance schedule does not run as the person who made it. Which identity starts and stops the VMs, and what is it allowed to do?',
    logs: { admin: `Dec 15 11:02:41||compute.resourcePolicies.insert: OK. office-hours (start 08:00, stop 19:00). Principal: sam.green@contoso.com.
Dec 15 11:04:10||compute.instances.addResourcePolicies: OK. office-hours on dev-01 and dev-02. Principal: sam.green@contoso.com.
Dec 21 19:00:03|e!|compute.instances.stop: PERMISSION_DENIED. dev-01. Principal: service-123456789012@compute-system.iam.gserviceaccount.com (Compute Engine Service Agent). Missing permission compute.instances.stop.
Dec 21 19:00:03|e|compute.instances.stop: PERMISSION_DENIED. dev-02. Principal: service-123456789012@compute-system.iam.gserviceaccount.com. Missing permission compute.instances.stop.` },
    res: { t: 'office-hours', ty: 'Instance schedule', path: 'Compute Engine > Instance schedules > office-hours', rows: [
      ['Schedule', 'Start', '08:00 every day, {tz}'],
      ['Schedule', 'Stop', '19:00 every day, {tz}'],
      ['Schedule', 'Region', '{gcpRegion}, the same as the VMs'],
      ['Instances', 'Attached', 'dev-01, dev-02'],
      ['Instances', 'Last operation', 'Stop at 19:00: failed for both VMs.']] },
    acc: [{ t: 'IAM: project contoso-web, including Google-managed service agents', cols: ['Principal', 'Role', 'Granted on'], rows: [['group:lab-admins@contoso.com', 'Owner', 'Project'], ['group:web-team@contoso.com', 'Compute Instance Admin (v1)', 'Project'], ['service-123456789012@compute-system.iam.gserviceaccount.com (Compute Engine Service Agent)', 'Compute Engine Service Agent only: nothing that includes compute.instances.start or stop', 'Project', '!']] }],
    shell: [{ cmd: 'gcloud compute instances describe dev-01 --zone={gcpZone} --format="value(status,resourcePolicies)"', out: 'RUNNING  https://www.googleapis.com/compute/v1/projects/contoso-web/regions/{gcpRegion}/resourcePolicies/office-hours' }],
    q: 'Why does office-hours never stop the VMs?',
    o: ['The schedule runs as the Compute Engine Service Agent, which has no permission to start or stop VMs in this project', 'The schedule\'s time zone is wrong, so it stops them in the middle of the day', 'Instance schedules only work on VMs with an external IP address', 'dev-01 and dev-02 are in a different region from the schedule'], a: 0,
    why: 'Instance schedules start and stop VMs as the project\'s Compute Engine Service Agent, not as the person who made the schedule. The agent needs compute.instances.start and compute.instances.stop, and this project\'s template did not grant them. The audit log shows every stop at 19:00 failing with PERMISSION_DENIED for that agent. The region matches, and the time zone is right.',
    fix: [['Grant the Compute Engine Service Agent a role with compute.instances.start and stop, such as a small custom role, on the project', 'need', 'The next 19:00 stop works, and so does the 08:00 start.', 'IAM', 'Still running at night: the service agent still cannot stop VMs.'],
      ['Stop dev-01 and dev-02 by hand tonight', 'ok', 'Optional: it saves tonight\'s cost while the fix waits for its first run.', 'VM instances'],
      ['Give Sam Owner on the project so the schedule has more rights', 'no', 'The schedule does not run as Sam, so it changes nothing, and Owner is far too much.', 'IAM'],
      ['Delete the schedule and add a cron job on each VM that shuts it down', 'no', 'A VM cannot start itself again in the morning, and a shutdown from inside leaves no clear audit trail.', 'VM instances']],
    done: { logs: { admin: `Dec 22 19:00:02||compute.instances.stop: OK. dev-01. Principal: service-123456789012@compute-system.iam.gserviceaccount.com.
Dec 22 19:00:02||compute.instances.stop: OK. dev-02. Principal: service-123456789012@compute-system.iam.gserviceaccount.com.` },
      res: { 4: 'Stop at 19:00: succeeded for both VMs.' },
      acc: [{ t: 'IAM: project contoso-web, including Google-managed service agents', cols: ['Principal', 'Role', 'Granted on'], rows: [['group:lab-admins@contoso.com', 'Owner', 'Project'], ['group:web-team@contoso.com', 'Compute Instance Admin (v1)', 'Project'], ['service-123456789012@compute-system.iam.gserviceaccount.com (Compute Engine Service Agent)', 'Compute Engine Service Agent', 'Project'], ['service-123456789012@compute-system.iam.gserviceaccount.com (Compute Engine Service Agent)', 'Instance Scheduler (custom: compute.instances.start, compute.instances.stop)', 'Project']] }],
      shell: { 0: 'TERMINATED  https://www.googleapis.com/compute/v1/projects/contoso-web/regions/{gcpRegion}/resourcePolicies/office-hours' } },
    learn: 'Automation runs as a service identity, not as you. When a schedule, a backup or a pipeline does nothing, find the identity it runs as and the permission it lacks: the audit log names both.',
    sol: ['The audit log shows compute.instances.stop failing at 19:00 with PERMISSION_DENIED.', 'The caller is the Compute Engine Service Agent, not Sam.', 'Grant the agent a role with compute.instances.start and stop.', 'At 19:00 the VMs stop, and the audit log shows OK.'],
    cli: `gcloud iam roles create instanceScheduler --project=contoso-web --title="Instance Scheduler" --permissions=compute.instances.start,compute.instances.stop
gcloud projects add-iam-policy-binding contoso-web --member=serviceAccount:service-123456789012@compute-system.iam.gserviceaccount.com --role=projects/contoso-web/roles/instanceScheduler`,
    mods: ['m6', 'm7'] },

  { id: 'vgc5', track: 'gcp', level: 'Advanced', prov: 'net', title: 'The private VM cannot copy files to Cloud Storage',
    who: 'Raj Patel', dept: 'Data team', first: 'guest',
    ticket: '"The nightly export on batch-01 has failed since we moved it to the new data subnet. The copy to the bucket just hangs and then times out."',
    brief: 'batch-01 moved on Friday to snet-data, a new subnet for VMs with no external IP address. Its security standard says: no route to the internet, Google APIs only.',
    hint: 'A timeout points to the network, not to permissions. How does a VM with no external IP reach Google APIs?',
    logs: { guest: `01:00:02||batch-01 export.sh[3310]: Export started: 1.2 GB to gs://contoso-exports/nightly/
01:02:10|e|batch-01 export.sh[3310]: gcloud storage cp: connection to storage.googleapis.com:443 timed out.
01:12:11|e|batch-01 export.sh[3310]: Export failed after 5 retries.`,
      admin: 'Fri 15:10:44|!|compute.subnetworks.insert: OK. snet-data (10.20.0.0/24) in {gcpRegion}, privateIpGoogleAccess: false. Principal: net-automation@contoso-web.iam.gserviceaccount.com.' },
    res: { t: 'snet-data', ty: 'Subnet', path: 'VPC network > default > Subnets > snet-data', rows: [
      ['Details', 'Range', '10.20.0.0/24'],
      ['Details', 'Private Google Access', 'Off', '!'],
      ['Details', 'Flow logs', 'On'],
      ['VM instances in this subnet', 'batch-01', 'Internal IP 10.20.0.5. External IP: none.'],
      ['Cloud NAT', 'Gateways in this region', 'None: the security standard forbids internet access from snet-data.']] },
    net: [{ t: 'Routes: default network', cols: ['Destination', 'Next hop', 'Priority'], rows: [['0.0.0.0/0', 'Default internet gateway', '1000'], ['10.20.0.0/24', 'Subnet snet-data', '0']] },
      { t: 'Firewall rules: default network', cols: ['Priority', 'Name', 'Direction', 'Targets', 'Source', 'Ports', 'Action'], rows: [['1000', 'allow-ssh-iap', 'Ingress', 'All instances', '35.235.240.0/20', 'tcp:22', 'Allow'], ['65535', 'Implied deny ingress', 'Ingress', 'All instances', '0.0.0.0/0', 'All', 'Deny'], ['65535', 'Implied allow egress', 'Egress', 'All instances', '0.0.0.0/0', 'All', 'Allow']] }],
    shell: [{ cmd: 'gcloud compute networks subnets describe snet-data --region={gcpRegion} --format="value(privateIpGoogleAccess)"', out: '!False' },
      { cmd: 'gcloud compute ssh batch-01 --zone={gcpZone} --tunnel-through-iap --command="timeout 20 gcloud storage ls gs://contoso-exports/nightly/"', out: 'ERROR: timed out connecting to storage.googleapis.com:443' }],
    q: 'Why can batch-01 not reach Cloud Storage from snet-data?',
    o: ['batch-01 has no external IP, and Private Google Access is off on snet-data, so it has no way to reach Google APIs', 'The bucket\'s IAM blocks the VM\'s service account', 'The firewall blocks outbound 443 from snet-data', 'Cloud Storage does not accept traffic from internal addresses'], a: 0,
    why: 'A VM with only an internal address reaches Google APIs such as storage.googleapis.com through Private Google Access on its subnet, or through Cloud NAT. snet-data was created on Friday with Private Google Access off, and the standard rules out Cloud NAT, so the copy has no path and times out. Egress is allowed by the implied rule, and an IAM problem would return 403 at once, not a timeout.',
    fix: [['Turn on Private Google Access for snet-data', 'need', 'batch-01 reaches Google APIs over Google\'s network, and still has no route to the rest of the internet.', 'Subnet', 'Still timing out: snet-data still has Private Google Access off.'],
      ['Add Cloud NAT for the region so batch-01 can get out', 'no', 'It would work, but it gives snet-data a way to the whole internet, which its standard forbids.', 'Cloud NAT'],
      ['Give batch-01 an external IP address', 'no', 'It breaks the standard for snet-data and puts the VM on the internet.', 'VM instance'],
      ['Run last night\'s export by hand once the change is in', 'ok', 'Optional: last night\'s data is exported now, not tomorrow night.', 'VM instance']],
    done: { logs: { guest: `10:31:05||batch-01 export.sh[4102]: Export started: 1.2 GB to gs://contoso-exports/nightly/
10:31:44||batch-01 export.sh[4102]: Export finished.` },
      res: { 1: 'On' }, shell: { 0: 'True', 1: `gs://contoso-exports/nightly/2026-12-18.csv.gz
gs://contoso-exports/nightly/2026-12-22.csv.gz` } },
    learn: 'VMs with no external IP need a path to Google APIs: Private Google Access on the subnet lets them reach Cloud Storage and the other APIs while keeping them off the internet. A timeout points to the network; a 403 would point to IAM.',
    sol: ['The export times out connecting to storage.googleapis.com: a network path problem, not permissions.', 'batch-01 has no external IP, and snet-data has Private Google Access off.', 'Turn on Private Google Access for snet-data.', 'Run the export again: it finishes in under a minute.'],
    cli: 'gcloud compute networks subnets update snet-data --region={gcpRegion} --enable-private-ip-google-access',
    mods: ['m4'] },

  { id: 'vgc6', track: 'gcp', level: 'Starter', prov: 'cost', title: 'A deleted VM is still on the bill',
    who: 'Ana Costa', dept: 'Finance', first: 'admin',
    ticket: '"We deleted the old test VM, test-01, in November, but the bill still has Compute Engine charges for it every day. Why?"',
    brief: 'Emma deleted test-01 from the console on 12 November. test-01 had a 200 GB SSD data disk, test-01-data, for its database, and a reserved static IP address, test-01-ip.',
    hint: 'Deleting a VM deletes the disks set to auto-delete. What about the others, and a reserved address?',
    logs: { admin: `Nov 12 15:20:11||compute.instances.delete: OK. test-01 in {gcpZone}. Principal: emma.jones@contoso.com.
Nov 12 15:20:11|!|compute.instances.delete: boot disk test-01 deleted (auto-delete on). Data disk test-01-data kept (auto-delete off).` },
    res: { t: 'contoso-web', ty: 'Project', path: 'Compute Engine > Storage > Disks', rows: [
      ['Disks', 'test-01-data', 'SSD persistent disk, 200 GB. In use by: nothing.', '!'],
      ['IP addresses', 'test-01-ip', 'Static external address. In use by: none.', '!'],
      ['Billing report (December, by SKU)', 'Top Compute Engine SKUs', 'SSD backed PD Capacity, then Static Ip Charge.'],
      ['Snapshots', 'For test-01-data', 'None']] },
    shell: [{ cmd: 'gcloud compute disks list --filter="-users:*" --format="table(name,sizeGb,type.basename(),zone.basename())"', out: `NAME          SIZE_GB  TYPE    ZONE
!test-01-data  200      pd-ssd  {gcpZone}` },
      { cmd: 'gcloud compute addresses list --filter="status=RESERVED"', out: `NAME        ADDRESS/RANGE  TYPE      REGION        STATUS
!test-01-ip  34.89.12.77    EXTERNAL  {gcpRegion}  RESERVED` }],
    q: 'What is still billing after test-01 was deleted?',
    o: ['Its 200 GB SSD data disk, which was not set to delete with the VM, and its reserved static IP address', 'The VM is still running in another zone', 'Google charges for deleted VMs until the end of the month', 'The project has a monthly fee of its own'], a: 0,
    why: 'Deleting a VM deletes only the disks set to auto-delete, normally just the boot disk. test-01-data had auto-delete off, so it is still there, billed by size every day, and the reserved address test-01-ip is billed while nothing uses it. Projects have no fee of their own.',
    fix: [['Snapshot test-01-data if anyone still needs the data, then delete the disk', 'need', 'The SSD charge stops. A snapshot costs much less than the disk, and can be deleted later.', 'Disks', 'Still billing: test-01-data is still there.'],
      ['Release the static address test-01-ip', 'need', 'The Static Ip Charge stops.', 'IP addresses', 'Still billing: test-01-ip is still reserved.'],
      ['Shut down the project contoso-web', 'no', 'It would take down the live website and everything else in the project.', 'Project'],
      ['Add a budget alert on the billing account', 'ok', 'Optional: the next leftover shows up in days, not months.', 'Billing']],
    done: { logs: { admin: `Dec 22 10:05:20||compute.disks.createSnapshot: OK. test-01-data-final. Principal: lab@contoso.com.
Dec 22 10:09:41||compute.disks.delete: OK. test-01-data. Principal: lab@contoso.com.
Dec 22 10:10:02||compute.addresses.delete: OK. test-01-ip. Principal: lab@contoso.com.` },
      res: { 0: 'Deleted. Snapshot test-01-data-final kept.', 1: 'Released.', 3: 'test-01-data-final' }, shell: { 0: 'Listed 0 items.', 1: 'Listed 0 items.' } },
    learn: 'Deleting a VM only deletes the disks set to auto-delete, and reserved addresses stay until you release them. After every clean-up, list the disks with no users and the reserved addresses.',
    sol: ['The audit log shows test-01 deleted, but its data disk kept.', 'Disks shows test-01-data in use by nothing, and IP addresses shows test-01-ip reserved.', 'Snapshot the disk if the data is needed, then delete it and release the address.', 'Add a budget alert.'],
    cli: `gcloud compute snapshots create test-01-data-final --source-disk=test-01-data --source-disk-zone={gcpZone}
gcloud compute disks delete test-01-data --zone={gcpZone}
gcloud compute addresses delete test-01-ip --region={gcpRegion}`,
    mods: ['m6', 'm7'] }
];
