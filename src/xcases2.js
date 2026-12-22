// ---- xcases2.js ----
// The troubleshooting lab's AWS cases (the format is described at the top of xcases.js).
const VM_SG_COLS = ['Direction', 'Protocol', 'Port', 'Source or destination', 'Description'];
VM_CASES.push(
  { id: 'vaw1', track: 'aws', level: 'Starter', prov: 'net', title: 'The website broke after the instance was resized',
    who: 'Tom Reid', dept: 'Marketing', first: 'trail',
    ticket: '"After last night\'s upgrade the website is down. The server is running, but www.contoso.com does not load. Did the upgrade break it?"',
    brief: 'At 22:00 last night Sam stopped web-01, changed it from t3.small to t3.medium, and started it again. The DNS record for www.contoso.com in Route 53 points to an IP address. web-01 has no Elastic IP.',
    hint: 'What happens to an auto-assigned public IP address when an instance stops?',
    logs: { trail: `22:00:12||StopInstances: OK. i-0b4d6f8a0c2e4a6b8 (web-01). User: AWSReservedSSO_PowerUserAccess/sam.green@contoso.com.
22:03:40||ModifyInstanceAttribute: OK. instanceType t3.medium on i-0b4d6f8a0c2e4a6b8. User: AWSReservedSSO_PowerUserAccess/sam.green@contoso.com.
22:04:02|!|StartInstances: OK. i-0b4d6f8a0c2e4a6b8 (web-01). Public IPv4 address now {awsIp}91.20; {awsIp}44.12 was released when it stopped.` },
    res: { t: 'web-01', ty: 'Instance', path: 'EC2 > Instances > i-0b4d6f8a0c2e4a6b8 (web-01)', rows: [
      ['Details', 'Instance state', 'Running. Status checks: 3/3 passed.'],
      ['Details', 'Instance type', 't3.medium'],
      ['Networking', 'Public IPv4 address', '{awsIp}91.20 (auto-assigned)', '!'],
      ['Networking', 'Elastic IP addresses', 'None'],
      ['Route 53: contoso.com', 'www.contoso.com, type A', '{awsIp}44.12, TTL 300', '!']] },
    shell: [{ cmd: 'dig +short www.contoso.com', out: '!{awsIp}44.12' }, { cmd: 'curl -skI https://{awsIp}91.20 | head -1', out: 'HTTP/2 200' }],
    q: 'Why does www.contoso.com not load after the resize?',
    o: ['Stopping web-01 released its auto-assigned public IP; it started with a new one, and DNS still points to the old address', 'A t3.medium cannot run the website', 'The resize reset the security group', 'Route 53 is down'], a: 0,
    why: 'An auto-assigned public IPv4 address belongs to an instance only while it runs: stopping it releases the address, and starting it assigns a new one. The A record for www.contoso.com still holds {awsIp}44.12, the old address, while the site answers on {awsIp}91.20. The security group and the instance type are fine.',
    fix: [['Allocate an Elastic IP, associate it with web-01, and point the www record at it', 'need', 'The address now survives stops, starts and resizes, and the site loads once DNS caches expire (TTL 300 seconds).', 'Elastic IPs and Route 53', 'Still down: DNS still points to an address web-01 no longer has.'],
      ['Point the www record at {awsIp}91.20 and leave it there', 'no', 'It works until the next stop, then breaks in exactly the same way.', 'Route 53'],
      ['Change the instance type back to t3.small', 'no', 'The type is not the problem, and the stop to change it would change the IP address yet again.', 'Instance'],
      ['Lower the record\'s TTL to 60 seconds before planned changes', 'ok', 'Optional: DNS changes take effect sooner.', 'Route 53']],
    done: { logs: { trail: `09:12:40||AllocateAddress: OK. eipalloc-0d2f4b6a8c0e2a4c6, {awsIp}101.5. User: AWSReservedSSO_AdministratorAccess/lab@contoso.com.
09:12:55||AssociateAddress: OK. {awsIp}101.5 to i-0b4d6f8a0c2e4a6b8 (web-01).
09:13:20||ChangeResourceRecordSets: OK. www.contoso.com A {awsIp}101.5.` },
      res: { 2: '{awsIp}101.5 (Elastic IP)', 3: '{awsIp}101.5 (eipalloc-0d2f4b6a8c0e2a4c6)', 4: '{awsIp}101.5, TTL 300' }, shell: { 0: '{awsIp}101.5' } },
    learn: 'An auto-assigned public IP is not yours to keep: it changes every time the instance stops. If DNS or a partner\'s allow list points at the address, use an Elastic IP, or better, put a load balancer in front and point DNS at that.',
    sol: ['CloudTrail shows the stop, the type change and the start last night.', 'web-01\'s public IP is not the one in the www record.', 'Allocate an Elastic IP, associate it, and update the record.', 'Within five minutes the site loads by name again.'],
    cli: `aws ec2 allocate-address --domain vpc
aws ec2 associate-address --instance-id i-0b4d6f8a0c2e4a6b8 --allocation-id <eipalloc-id>
aws route53 change-resource-record-sets --hosted-zone-id <zone-id> --change-batch file://www-a-record.json`,
    mods: ['m4'] },

  { id: 'vaw2', track: 'aws', level: 'Starter', prov: 'cost', title: 'Volumes from the old render farm are still billing',
    who: 'Ana Costa', dept: 'Finance', first: 'trail',
    ticket: '"Cost Explorer shows EBS as our second biggest cost, but the render project ended in October and its instances were terminated. What is left?"',
    brief: 'The render project used four instances, render-01 to render-04. Each had a 500 GiB gp3 volume for scratch files, attached after launch. Sam terminated the instances on 31 October.',
    hint: 'Terminating an instance deletes only some of its volumes. Which ones, and what about the scratch volumes?',
    logs: { trail: `Oct 31 17:02:11||TerminateInstances: OK. render-01, render-02, render-03 and render-04. User: AWSReservedSSO_PowerUserAccess/sam.green@contoso.com.
Oct 31 17:03:40||The four root volumes were deleted with their instances (DeleteOnTermination true).` },
    res: { t: 'Volumes', ty: 'EBS', path: 'EC2 > Elastic Block Store > Volumes (filter: state = available)', rows: [
      ['Volumes', 'vol-0a1b2c3d4e5f60711 (render-scratch-01)', '500 GiB gp3. State: available. Delete on termination was false.', '!'],
      ['Volumes', 'vol-0a1b2c3d4e5f60712 (render-scratch-02)', '500 GiB gp3. State: available.', '!'],
      ['Volumes', 'vol-0a1b2c3d4e5f60713 (render-scratch-03)', '500 GiB gp3. State: available.', '!'],
      ['Volumes', 'vol-0a1b2c3d4e5f60714 (render-scratch-04)', '500 GiB gp3. State: available.', '!'],
      ['Cost Explorer (December, by usage type)', 'EBS:VolumeUsage.gp3', '2,000 GiB-months, the second biggest line']] },
    shell: [{ cmd: 'aws ec2 describe-volumes --filters Name=status,Values=available --query "Volumes[].[VolumeId,Size,VolumeType]" --output text', out: `!vol-0a1b2c3d4e5f60711	500	gp3
!vol-0a1b2c3d4e5f60712	500	gp3
!vol-0a1b2c3d4e5f60713	500	gp3
!vol-0a1b2c3d4e5f60714	500	gp3` }],
    q: 'What is still billing after the render instances were terminated?',
    o: ['Four 500 GiB scratch volumes, attached after launch with Delete on termination false, so they outlived the instances', 'The terminated instances bill until the end of the month', 'Snapshots AWS takes before it terminates an instance', 'The AMI the instances were launched from'], a: 0,
    why: 'Terminating an instance deletes only the volumes with Delete on termination set to true, which by default is the root volume. A volume attached afterwards defaults to false, so the four 500 GiB scratch volumes are now available, attached to nothing, and billed for 2,000 GiB every month.',
    fix: [['Confirm nobody needs the scratch files, then delete the four available volumes', 'need', 'The gp3 charge for 2,000 GiB stops. Scratch files can be made again; anything precious would get a snapshot first.', 'Volumes', 'Still billing: the four volumes are still available.'],
      ['Snapshot all four volumes and keep the snapshots for a year', 'no', 'For scratch files that is paying to store rubbish. Snapshot only data someone needs.', 'Snapshots'],
      ['Attach the volumes to the web server so they are in use', 'no', 'Attached volumes bill exactly the same, and the web server does not need them.', 'Volumes'],
      ['Tag volumes with the project, and set Delete on termination when you attach one', 'ok', 'Optional, and wise: next time the clean-up is one command.', 'Launch templates']],
    done: { logs: { trail: `10:20:11||DeleteVolume: OK. vol-0a1b2c3d4e5f60711. User: AWSReservedSSO_AdministratorAccess/lab@contoso.com.
10:20:13||DeleteVolume: OK. vol-0a1b2c3d4e5f60712.
10:20:15||DeleteVolume: OK. vol-0a1b2c3d4e5f60713.
10:20:17||DeleteVolume: OK. vol-0a1b2c3d4e5f60714.` },
      res: { 0: 'Deleted.', 1: 'Deleted.', 2: 'Deleted.', 3: 'Deleted.', 4: 'Forecast for January: no EBS charges from the render project.' }, shell: { 0: '(no output: there are no available volumes)' } },
    learn: 'Terminate deletes only the volumes marked Delete on termination, and volumes you attach later default to staying. Look for available volumes after every clean-up, and tag them so you know whose they are.',
    sol: ['Cost Explorer shows gp3 storage as a big line after the project ended.', 'Volumes in the available state: four 500 GiB render scratch volumes.', 'Confirm the data is not needed, then delete them.', 'Next time, set Delete on termination and tag the volumes.'],
    cli: 'for v in vol-0a1b2c3d4e5f60711 vol-0a1b2c3d4e5f60712 vol-0a1b2c3d4e5f60713 vol-0a1b2c3d4e5f60714; do aws ec2 delete-volume --volume-id $v; done',
    mods: ['m6', 'm7'] },

  { id: 'vaw3', track: 'aws', level: 'Advanced', prov: 'disk', title: 'The file server fails its status check after the move to t3', codes: ['Instance reachability check failed'],
    who: 'Raj Patel', dept: 'Web team', first: 'system',
    ticket: '"We moved files-01 from t2.medium to t3.medium to save money. Now it shows 2/3 checks passed and nothing can connect, not even Session Manager."',
    brief: 'files-01 is an older Ubuntu instance with a 200 GiB data volume mounted at /srv/files. Its /etc/fstab was written years ago, when it ran on a Xen-based t2 instance. t3 instances run on the Nitro system.',
    hint: 'Two checks pass and one fails: which side is broken, AWS\'s or the operating system\'s? Then read how the boot ends.',
    logs: { system: `[    0.000000]||Linux version 6.8.0-1018-aws (Ubuntu 22.04.5 LTS)
[    2.304511]||nvme nvme0: pci function 0000:00:04.0
[    2.311902]||nvme nvme1: pci function 0000:00:1f.0
[   92.118004]|e!|systemd[1]: Timed out waiting for device /dev/xvdf.
[   92.118331]|e|systemd[1]: Dependency failed for /srv/files.
[   92.300112]|w|You are in emergency mode. After logging in, type "journalctl -xb" to view system logs.`,
      trail: `07:30:02||StopInstances: OK. i-0f1e2d3c4b5a69788 (files-01). User: AWSReservedSSO_PowerUserAccess/raj.patel@contoso.com.
07:31:10||ModifyInstanceAttribute: OK. instanceType t3.medium on i-0f1e2d3c4b5a69788.
07:31:40||StartInstances: OK. i-0f1e2d3c4b5a69788 (files-01).` },
    res: { t: 'files-01', ty: 'Instance', path: 'EC2 > Instances > files-01 > Status and alarms', rows: [
      ['Status checks', 'System status check', 'Passed'],
      ['Status checks', 'Instance status check', 'Failed: instance reachability check failed'],
      ['Status checks', 'Attached EBS status check', 'Passed'],
      ['Storage', 'Block devices', 'Root volume /dev/sda1 (8 GiB). Data volume attached as /dev/sdf (200 GiB).'],
      ['Old notes in the wiki', '/etc/fstab, line 2', '/dev/xvdf  /srv/files  ext4  defaults  0  2', '!']] },
    shell: [{ cmd: 'aws ec2 get-console-output --instance-id i-0f1e2d3c4b5a69788 --latest --output text | tail -3', out: `!systemd[1]: Timed out waiting for device /dev/xvdf.
systemd[1]: Dependency failed for /srv/files.
You are in emergency mode. After logging in, type "journalctl -xb" to view system logs.` }],
    q: 'Why does files-01 fail its instance status check on t3?',
    o: ['On Nitro, EBS volumes appear as NVMe devices, so /dev/xvdf in /etc/fstab no longer exists; with no nofail, the boot stops in emergency mode', 'The stop corrupted the data volume', 't3 instances cannot run Ubuntu', 'The security group blocks the status check'], a: 0,
    why: 'On Xen-based t2 instances, EBS volumes show up as /dev/xvdf and so on. On Nitro-based t3 instances they are NVMe devices, such as /dev/nvme1n1. The old fstab line mounts /dev/xvdf with no nofail, so systemd waits, gives up and drops to emergency mode, and the instance check fails because the operating system never finishes booting. The system and EBS checks pass, so AWS\'s side is fine.',
    fix: [['Stop files-01, attach its root volume to a rescue instance, change the fstab line to the data volume\'s UUID with nofail, then move the volume back and start it', 'need', 'files-01 boots on t3 and mounts the data volume by UUID, whatever its device name.', 'Volumes', 'Still failing: the fstab line still names /dev/xvdf.'],
      ['Change files-01 back to t2.medium for now', 'ok', 'Optional, as a quick way back if the files are urgent: on Xen the old name works. Fix fstab before you try t3 again.', 'Instance'],
      ['Restore the data volume from last week\'s snapshot', 'no', 'The volume is fine. A restore loses a week of files and does not touch the fstab line.', 'Snapshots'],
      ['Reboot the instance from the console', 'no', 'It fails the same way on every boot until the fstab line is fixed.', 'Instance']],
    done: { logs: { system: `[    8.442118]||systemd[1]: Mounted /srv/files.
[    9.002113]||systemd[1]: Reached target multi-user.target.
[    9.100221]||Ubuntu 22.04.5 LTS ip-10-0-1-40 ttyS0` },
      res: { 1: 'Passed', 4: 'UUID=7d2e9b41-0c3a-4f6e-8b15-2a9c4d6e8f10  /srv/files  ext4  defaults,nofail  0  2' },
      shell: { 0: `systemd[1]: Mounted /srv/files.
systemd[1]: Reached target multi-user.target.
Ubuntu 22.04.5 LTS ip-10-0-1-40 ttyS0` } },
    learn: 'Moving from a Xen instance to Nitro renames every EBS device to /dev/nvme. Mount volumes by UUID with nofail before you change the instance type. When only the instance check fails, the problem is the operating system, not AWS.',
    sol: ['Status checks: system and EBS pass, and the instance check fails, so the operating system is not booting.', 'The system log ends in emergency mode, waiting for /dev/xvdf.', 'On a rescue instance, change the fstab line to the data volume\'s UUID with nofail.', 'Move the root volume back and start files-01: 3/3 checks pass.'],
    cli: `# On a rescue instance in the same zone, with files-01's root volume and data volume attached:
sudo mkdir -p /rescue && sudo mount /dev/nvme1n1p1 /rescue
sudo blkid    # note the UUID of files-01's data volume
sudo nano /rescue/etc/fstab    # the line becomes: UUID=7d2e9b41-0c3a-4f6e-8b15-2a9c4d6e8f10  /srv/files  ext4  defaults,nofail  0  2
sudo umount /rescue`,
    mods: ['m3'] },

  { id: 'vaw4', track: 'aws', level: 'Intermediate', prov: 'ops', title: 'Uploads fail with Access Denied', codes: ['AccessDenied'],
    who: 'Emma Jones', dept: 'Web team', first: 'trail',
    ticket: '"Customers can view their invoices, but uploading a document fails. The app log says Access Denied from S3. We have not changed the app."',
    brief: 'web-01 runs the customer portal, and uses its instance profile role, web-01-role, to read and write files in the bucket contoso-portal-files. On Monday the security team replaced the role\'s broad S3 policy with a least-privilege one.',
    hint: 'Reads work and writes fail. Compare the actions the policy allows with the action in the AccessDenied message.',
    logs: { trail: `Mon 09:15:02|!|PutRolePolicy: OK. web-01-role, policy portal-s3. User: AWSReservedSSO_AdministratorAccess/security@contoso.com.
Mon 09:15:30||DetachRolePolicy: OK. AmazonS3FullAccess from web-01-role. User: AWSReservedSSO_AdministratorAccess/security@contoso.com.
10:22:41|e!|PutObject: AccessDenied. contoso-portal-files/uploads/c1043/contract.pdf. User: assumed-role/web-01-role/i-0b4d6f8a0c2e4a6b8. Not authorised to perform s3:PutObject, because no identity-based policy allows the s3:PutObject action.
10:23:02||GetObject: OK. contoso-portal-files/invoices/c1043/inv-2212.pdf. User: assumed-role/web-01-role/i-0b4d6f8a0c2e4a6b8.`,
      guest: '10:22:41|e|ip-10-0-1-25 portal[2201]: Upload failed: AccessDenied: s3:PutObject on contoso-portal-files/uploads/c1043/contract.pdf' },
    res: { t: 'web-01-role', ty: 'IAM role', path: 'IAM > Roles > web-01-role > Permissions', rows: [
      ['Permissions policies', 'AmazonSSMManagedInstanceCore (AWS managed)', 'Attached'],
      ['Permissions policies', 'portal-s3 (inline)', 'Allows s3:GetObject on contoso-portal-files/* and s3:ListBucket on contoso-portal-files.', '!'],
      ['Trust relationships', 'Trusted entity', 'ec2.amazonaws.com'],
      ['Last activity', 'Amazon S3', 'Today 10:23']] },
    acc: [{ t: 'Policy portal-s3 (inline, on web-01-role)', doc: `{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
!      "Action": ["s3:GetObject"],
      "Resource": "arn:aws:s3:::contoso-portal-files/*"
    },
    {
      "Effect": "Allow",
      "Action": ["s3:ListBucket"],
      "Resource": "arn:aws:s3:::contoso-portal-files"
    }
  ]
}` }, { t: 'IAM Identity Center: assignments to contoso-web', cols: ['Group', 'Permission set', 'Account'], rows: [['AWS-Lab-Admins', 'AdministratorAccess', 'contoso-web'], ['AWS-Web-Team', 'PowerUserAccess', 'contoso-web'], ['AWS-Security', 'AdministratorAccess', 'contoso-web']] }],
    shell: [{ cmd: 'aws iam simulate-principal-policy --policy-source-arn arn:aws:iam::111122223333:role/web-01-role --action-names s3:PutObject --resource-arns arn:aws:s3:::contoso-portal-files/uploads/test.pdf --query "EvaluationResults[].EvalDecision"', out: `[
!    "implicitDeny"
]` }],
    q: 'Why can the portal read files but not upload them?',
    o: ['The new least-privilege policy allows s3:GetObject and s3:ListBucket but not s3:PutObject, which an upload needs', 'The bucket is full', 'The instance profile was removed from web-01', 'S3 Block Public Access stops uploads from EC2'], a: 0,
    why: 'Reads still work, so the instance profile is there and the role is used. Monday\'s change replaced AmazonS3FullAccess with portal-s3, which allows GetObject and ListBucket only. An upload is s3:PutObject, which no identity policy now allows, so S3 returns AccessDenied and the simulator says implicitDeny. Buckets have no size limit, and Block Public Access does not affect a role in the same account.',
    fix: [['Add s3:PutObject on contoso-portal-files/uploads/* to the portal-s3 policy', 'need', 'Uploads work, and the role still cannot delete files or touch other buckets.', 'IAM', 'Still denied: no policy allows s3:PutObject.'],
      ['Attach AmazonS3FullAccess to web-01-role again', 'no', 'It undoes the security team\'s work: the portal could read, change and delete every bucket in the account.', 'IAM'],
      ['Put an IAM user\'s access key on web-01 for uploads', 'no', 'Long-lived keys on a server are the risk instance profiles exist to remove.', 'IAM'],
      ['Ask the security team to test the portal\'s uploads in staging before the next policy change', 'ok', 'Optional, and wise: least privilege is right, but it has to cover what the app really does.', 'Change']],
    done: { logs: { trail: `11:05:40||PutRolePolicy: OK. web-01-role, policy portal-s3, now with s3:PutObject on contoso-portal-files/uploads/*. User: AWSReservedSSO_AdministratorAccess/lab@contoso.com.
11:06:12||PutObject: OK. contoso-portal-files/uploads/c1043/contract.pdf. User: assumed-role/web-01-role/i-0b4d6f8a0c2e4a6b8.` },
      res: { 1: 'Allows s3:GetObject on contoso-portal-files/*, s3:PutObject on contoso-portal-files/uploads/* and s3:ListBucket on contoso-portal-files.' },
      acc: [{ t: 'Policy portal-s3 (inline, on web-01-role)', doc: `{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:GetObject"],
      "Resource": "arn:aws:s3:::contoso-portal-files/*"
    },
    {
      "Effect": "Allow",
      "Action": ["s3:PutObject"],
      "Resource": "arn:aws:s3:::contoso-portal-files/uploads/*"
    },
    {
      "Effect": "Allow",
      "Action": ["s3:ListBucket"],
      "Resource": "arn:aws:s3:::contoso-portal-files"
    }
  ]
}` }],
      shell: { 0: `[
    "allowed"
]` } },
    learn: 'Least privilege is only right when it covers what the app really does. When reads work and writes fail, compare the actions in the policy with the action in the AccessDenied message, and add exactly the one that is missing.',
    sol: ['CloudTrail shows PutObject AccessDenied for web-01-role, because no identity-based policy allows it.', 'Monday\'s change replaced the broad policy with one that only reads.', 'Add s3:PutObject for the uploads prefix to portal-s3.', 'The simulator says allowed, and the next upload works.'],
    cli: 'aws iam put-role-policy --role-name web-01-role --policy-name portal-s3 --policy-document file://portal-s3.json',
    mods: ['m4'] },

  { id: 'vaw5', track: 'aws', level: 'Intermediate', prov: 'ops', title: 'The server ran out of memory and no alarm fired', codes: ['INSUFFICIENT_DATA'],
    who: 'Priya Shah', dept: 'Operations', first: 'journal',
    logMeta: { journal: ['journal', 'journalctl on app-02', 'Read through Session Manager: no agent sends app-02\'s logs anywhere'] },
    ticket: '"app-02 froze last night and the app was down for two hours. We have a memory alarm at 90%, but nobody was paged. Why did it not fire?"',
    brief: 'app-02 runs Ubuntu. Last month Sam made a CloudWatch alarm, app-02-memory-high, to page the on-call team when MemoryUtilization goes above 90%. Nobody installed an agent on app-02.',
    hint: 'What can CloudWatch see about an instance without an agent inside it? Look at the alarm\'s state and its metric.',
    logs: { journal: `01:12:40|w|ip-10-0-2-14 kernel: java invoked oom-killer: gfp_mask=0x140cca, order=0
01:12:40|e|ip-10-0-2-14 kernel: Out of memory: Killed process 2210 (java) total-vm:7340032kB.
01:13:02||ip-10-0-2-14 systemd[1]: app.service: Main process exited, code=killed, status=9/KILL`,
      trail: 'Nov 20 14:02:11|!|PutMetricAlarm: OK. app-02-memory-high: AWS/EC2 MemoryUtilization above 90 for 5 minutes, action oncall-page. User: AWSReservedSSO_PowerUserAccess/sam.green@contoso.com.' },
    res: { t: 'app-02-memory-high', ty: 'CloudWatch alarm', path: 'CloudWatch > Alarms > app-02-memory-high', rows: [
      ['Details', 'State', 'Insufficient data, ever since it was created on 20 November', '!'],
      ['Details', 'Metric', 'Namespace AWS/EC2, metric MemoryUtilization, InstanceId i-0e2f4a6b8c0d1e2f3'],
      ['Details', 'Condition', 'Greater than 90 for 1 datapoint within 5 minutes'],
      ['Actions', 'In alarm', 'Notify the SNS topic oncall-page'],
      ['Details', 'Missing data treatment', 'Treat missing data as missing'],
      ['app-02 metrics in CloudWatch', 'Metrics that exist', 'CPUUtilization, NetworkIn, NetworkOut, EBSReadOps, StatusCheckFailed. No memory metric.', '!']] },
    shell: [{ cmd: 'aws cloudwatch list-metrics --namespace AWS/EC2 --metric-name MemoryUtilization --dimensions Name=InstanceId,Value=i-0e2f4a6b8c0d1e2f3', out: `{
!    "Metrics": []
}` }, { cmd: 'systemctl status amazon-cloudwatch-agent    (on app-02, through Session Manager)', out: '!Unit amazon-cloudwatch-agent.service could not be found.' }],
    q: 'Why did the memory alarm never fire?',
    o: ['EC2 does not publish memory metrics by itself, so MemoryUtilization in AWS/EC2 never had data; memory needs the CloudWatch agent, which reports mem_used_percent in the CWAgent namespace', 'The SNS topic had no subscribers', 'A threshold of 90% was too high', 'Alarms do not work for instances in private subnets'], a: 0,
    why: 'EC2 sends CPU, network, disk operations and status checks to CloudWatch from outside the instance, but it cannot see memory inside the operating system. The alarm watches a metric that does not exist, so it has sat in INSUFFICIENT_DATA since November and could never go into alarm. The journal shows the kernel killing java for lack of memory at 01:12.',
    fix: [['Install the CloudWatch agent on app-02 with a configuration that collects memory, and attach CloudWatchAgentServerPolicy to its role', 'need', 'The agent sends mem_used_percent to the CWAgent namespace every minute.', 'Systems Manager', 'There is still no memory metric: the agent is not installed.'],
      ['Point the alarm at CWAgent mem_used_percent for app-02, and treat missing data as breaching', 'need', 'The alarm now has data, and it also goes off if the agent stops reporting.', 'CloudWatch', 'The metric now exists, but the alarm still watches AWS/EC2 MemoryUtilization, which has no data.'],
      ['Lower the alarm threshold to 70%', 'no', 'A threshold on a metric with no data still never fires.', 'CloudWatch'],
      ['Add a CPU alarm as a second signal', 'ok', 'Optional: useful, but it is not a memory alarm.', 'CloudWatch']],
    done: { logs: { journal: '11:30:02||ip-10-0-2-14 amazon-cloudwatch-agent[3301]: Agent started: collecting mem_used_percent and disk_used_percent every 60 seconds.' },
      res: { 0: 'OK (mem_used_percent 58%)', 1: 'Namespace CWAgent, metric mem_used_percent, InstanceId i-0e2f4a6b8c0d1e2f3', 4: 'Treat missing data as breaching', 5: 'The AWS/EC2 metrics, plus CWAgent mem_used_percent and disk_used_percent from the agent.' },
      shell: { 0: `{
    "Metrics": []
}
(As expected: the memory metric is in the CWAgent namespace, not AWS/EC2.)`, 1: 'amazon-cloudwatch-agent.service: active (running)' } },
    learn: 'CloudWatch sees an instance from the outside: CPU, network, disk operations and status checks. Memory and disk space need the CloudWatch agent. An alarm in INSUFFICIENT_DATA is not quiet, it is blind: treat missing data as breaching for alarms that matter.',
    sol: ['The alarm has been in INSUFFICIENT_DATA since it was made: its metric has no data.', 'EC2 publishes no memory metric, and app-02 has no CloudWatch agent.', 'Install the agent through Systems Manager, and give the role CloudWatchAgentServerPolicy.', 'Point the alarm at CWAgent mem_used_percent, treat missing data as breaching, and test the page.'],
    cli: `aws iam attach-role-policy --role-name app-02-role --policy-arn arn:aws:iam::aws:policy/CloudWatchAgentServerPolicy
aws ssm send-command --instance-ids i-0e2f4a6b8c0d1e2f3 --document-name AWS-ConfigureAWSPackage --parameters action=Install,name=AmazonCloudWatchAgent
aws ssm send-command --instance-ids i-0e2f4a6b8c0d1e2f3 --document-name AmazonCloudWatch-ManageAgent --parameters action=configure,mode=ec2,optionalConfigurationSource=ssm,optionalConfigurationLocation=AmazonCloudWatch-linux,optionalRestart=yes
aws cloudwatch put-metric-alarm --alarm-name app-02-memory-high --namespace CWAgent --metric-name mem_used_percent --dimensions Name=InstanceId,Value=i-0e2f4a6b8c0d1e2f3 --statistic Average --period 300 --evaluation-periods 1 --threshold 90 --comparison-operator GreaterThanThreshold --treat-missing-data breaching --alarm-actions arn:aws:sns:{awsRegion}:111122223333:oncall-page`,
    mods: ['m7'] },

  { id: 'vaw6', track: 'aws', level: 'Advanced', prov: 'net', title: 'The private servers cannot download updates',
    who: 'Raj Patel', dept: 'Web team', first: 'flow',
    ticket: '"Since the new private subnet went live, app-03 cannot reach anything on the internet: apt update just times out. The NAT gateway is there, I can see it in the console."',
    brief: 'Last week Sam built snet-private-a for the app servers, with a route table that sends 0.0.0.0/0 to a new NAT gateway. app-03 runs Ubuntu and has no public IP, by design. The VPC has interface endpoints for Systems Manager, so Session Manager works without the internet.',
    hint: 'A NAT gateway forwards traffic, then sends it on using the route table of the subnet it sits in. Which subnet is that, and where does its default route go?',
    logs: { flow: `09:10:02|w|ACCEPT 10.0.2.14 > 52.95.150.10:443 tcp. eni-0a7b (app-03). 6 packets out, nothing back.
09:10:03|w|ACCEPT 10.0.2.5 > 52.95.150.10:443 tcp. eni-0c4d (nat-0c1d2e3f4a5b6c7d8, in snet-private-a). Nothing back.`,
      trail: 'Dec 14 15:20:11|!|CreateNatGateway: OK. nat-0c1d2e3f4a5b6c7d8 in subnet snet-private-a (10.0.2.0/24), connectivity type public, Elastic IP {awsIp}120.9. User: AWSReservedSSO_PowerUserAccess/sam.green@contoso.com.' },
    res: { t: 'nat-0c1d2e3f4a5b6c7d8', ty: 'NAT gateway', path: 'VPC > NAT gateways > nat-0c1d2e3f4a5b6c7d8', rows: [
      ['Details', 'State', 'Available'],
      ['Details', 'Connectivity type', 'Public'],
      ['Details', 'Subnet', 'snet-private-a (10.0.2.0/24)', '!'],
      ['Details', 'Elastic IP address', '{awsIp}120.9']] },
    net: [{ t: 'Route table rt-private-a (subnet snet-private-a)', cols: ['Destination', 'Target'], rows: [['10.0.0.0/16', 'local'], ['0.0.0.0/0', 'nat-0c1d2e3f4a5b6c7d8 (the NAT gateway, which itself sits in snet-private-a)', '!']] },
      { t: 'Route table rt-public (subnet snet-public-a)', cols: ['Destination', 'Target'], rows: [['10.0.0.0/16', 'local'], ['0.0.0.0/0', 'igw-0a1b2c3d (internet gateway)']] },
      { t: 'Security group sg-app (app-03)', cols: VM_SG_COLS, rows: [['Inbound', 'TCP', '8080', 'sg-alb', 'From the load balancer'], ['Outbound', 'All', 'All', '0.0.0.0/0', 'Default outbound']] }],
    shell: [{ cmd: 'sudo apt update    (on app-03, through Session Manager)', out: `Err:1 http://{awsRegion}.ec2.archive.ubuntu.com/ubuntu noble InRelease
!  Could not connect to {awsRegion}.ec2.archive.ubuntu.com:80, connection timed out
W: Some index files failed to download.` }],
    q: 'Why can app-03 not reach the internet through the NAT gateway?',
    o: ['The NAT gateway was created in the private subnet, whose default route points back at the NAT gateway, so its traffic never reaches the internet gateway', 'NAT gateways only work for Windows instances', 'The security group blocks outbound traffic', 'app-03 needs its own public IP to use a NAT gateway'], a: 0,
    why: 'A public NAT gateway must sit in a public subnet: one whose route table sends 0.0.0.0/0 to the internet gateway. nat-0c1d2e3f4a5b6c7d8 was created in snet-private-a, whose default route goes to the NAT gateway itself, so the traffic it forwards has no way out. The security group allows all outbound, and private instances never need their own public IP to use NAT.',
    fix: [['Create a NAT gateway in snet-public-a, and change rt-private-a\'s 0.0.0.0/0 route to it', 'need', 'Traffic from app-03 goes to the new NAT gateway, then out through the internet gateway, and replies come back.', 'VPC', 'Still timing out: the default route still sends traffic to a NAT gateway with no way out.'],
      ['Delete the misplaced NAT gateway and release its Elastic IP', 'need', 'It stops billing by the hour, and nobody can route to it by mistake.', 'VPC', 'app-03 reaches the internet, but the misplaced NAT gateway and its Elastic IP are still billing. Delete them.'],
      ['Give app-03 a public IP and route snet-private-a to the internet gateway', 'no', 'It turns the private subnet into a public one and puts app-03 on the internet, which the design rules out.', 'VPC'],
      ['Add a second 0.0.0.0/0 route to the internet gateway in rt-private-a', 'no', 'A route table holds one route for each destination, and an internet gateway route would not help instances without public IPs anyway.', 'VPC']],
    done: { logs: { flow: `10:40:12||ACCEPT 10.0.2.14 > 52.95.150.10:443 tcp. eni-0a7b (app-03). Replies received.
10:40:12||ACCEPT 10.0.1.9 > 52.95.150.10:443 tcp. eni-0e5f (nat-0e2f3a4b5c6d7e8f9, in snet-public-a). Replies received.` },
      res: { 0: 'Deleted', 2: 'Replaced by nat-0e2f3a4b5c6d7e8f9 in snet-public-a (10.0.1.0/24)', 3: 'Released' },
      net: [{ t: 'Route table rt-private-a (subnet snet-private-a)', cols: ['Destination', 'Target'], rows: [['10.0.0.0/16', 'local'], ['0.0.0.0/0', 'nat-0e2f3a4b5c6d7e8f9 (NAT gateway in snet-public-a)']] }],
      shell: { 0: `Hit:1 http://{awsRegion}.ec2.archive.ubuntu.com/ubuntu noble InRelease
Reading package lists... Done
12 packages can be upgraded.` } },
    learn: 'A NAT gateway is a way out only if it has a way out itself: put a public NAT gateway in a public subnet, whose default route goes to the internet gateway, and point the private subnets at it.',
    sol: ['apt times out, and the flow logs show traffic leaving through the NAT gateway with nothing coming back.', 'The NAT gateway sits in snet-private-a, whose default route points at the NAT gateway itself.', 'Create a NAT gateway in snet-public-a, and point rt-private-a at it.', 'apt update works. Delete the misplaced NAT gateway and release its Elastic IP.'],
    cli: `aws ec2 create-nat-gateway --subnet-id <snet-public-a-id> --allocation-id <eipalloc-id>
aws ec2 replace-route --route-table-id <rt-private-a-id> --destination-cidr-block 0.0.0.0/0 --nat-gateway-id <new-nat-id>
aws ec2 delete-nat-gateway --nat-gateway-id nat-0c1d2e3f4a5b6c7d8`,
    mods: ['m4'] }
);
