// ---- basics.js ----
// VM basics: a plain-English overview of how a VM and its virtual disks work, for people moving
// from desktop support or IT admin into infrastructure. The explorer steps one VM through its life
// and redraws where it runs, where its disks live and what keeps billing.

// The PC you know, mapped to its VM version and each cloud's name for it.
const BX_MAP = [
  ['Processor and memory', 'vCPU and RAM', 'A share of the host\'s processors and memory. The VM size sets how much you get, and the hourly price.', 'VM size, such as B2s', 'Machine type, such as e2-medium', 'Instance type, such as t3.medium'],
  ['C: drive', 'OS disk', 'A virtual disk that holds Windows or Linux. It lives on the provider\'s storage network, not inside the server.', 'Managed disk', 'Persistent disk (boot disk)', 'EBS root volume'],
  ['Extra drive', 'Data disk', 'More virtual disks for apps and files. Attach and detach them like a USB drive, or move them to another VM.', 'Data disk', 'Additional disk', 'EBS volume'],
  ['Windows install USB', 'Image', 'The template copied onto a new OS disk when the VM is built.', 'Marketplace image', 'Public image', 'AMI'],
  ['Network port and cable', 'Virtual network card', 'Gives the VM a private IP in a virtual network, plus a public IP if it must be reached from the internet.', 'NIC in a VNet', 'Network interface in a VPC network', 'ENI in a VPC'],
  ['Power button', 'Start, stop and delete', 'You press these in the portal, CLI or PowerShell, and the bill follows them.', 'Stop (deallocate)', 'Stop', 'Stop instance']
];

// One VM's life, step by step. w is the world after the step; wBy overrides it for one cloud.
// vm: run | alloc (stopped but still holding its host) | off | gone. temp: empty | files | wiped | none.
const BX_STEPS = [
  { t: 'Create', head: 'Create the VM',
    what: 'The cloud copies the image (Windows Server or Ubuntu) onto a new OS disk in its storage cluster, finds a physical server with room, and starts your VM there. The hypervisor gives the VM its share of CPU and memory and plugs in the OS disk over the storage network.',
    pc: 'Like unboxing a PC with Windows already installed, except the PC is a slice of a much bigger server.',
    keep: 'Compute and storage are separate: the VM runs on a host, and its disks live in storage.',
    w: { vm: 'run', host: 'A', size: 's', temp: 'empty', tempHost: 'A', os: 'ok', data: 'none' } },
  { t: 'Add a disk', head: 'Add a data disk and save some files',
    what: 'You attach a 128 GB data disk for the app and its files. It arrives blank, so you initialise and format it inside the OS first. You also drop some scratch files on the temp disk, which sits inside the host itself.',
    notes: { azure: 'On Azure Windows sizes that have a temp disk, it is usually D:, so the new data disk becomes E:.', gcp: 'Linux sees it as a new device such as /dev/sdb: format it, mount it at /data and add it to /etc/fstab so it comes back after a restart.', aws: 'On most current instance types Linux calls it /dev/nvme1n1. Windows lists it in Disk Management: bring it online if needed, then initialise it.' },
    pc: 'Like fitting a new drive to a PC: Windows will not show it until you initialise and format it in Disk Management.',
    keep: 'Keep apps and data on a data disk, so you can rebuild the OS without losing them.',
    w: { vm: 'run', host: 'A', size: 's', temp: 'files', tempHost: 'A', os: 'ok', data: 'files', dataGB: 128 } },
  { t: 'Shut down', head: 'Shut it down from inside Windows or Linux',
    what: 'You choose Start, then Shut down in Windows, or run sudo shutdown now on Linux. What happens next depends on the cloud, so try each one with the buttons above.',
    notes: { azure: 'The VM shows Stopped, not Stopped (deallocated). It still holds its place on the host, so Azure keeps charging for compute.', gcp: 'The VM stops and compute charges end. Anything on a local SSD is lost.', aws: 'The instance stops, which is the default shutdown behaviour, and compute charges end. Anything on an instance store volume is lost.' },
    pc: 'Like switching off a hire car\'s engine: on Azure you still have the car, so the hire charge keeps running.',
    keep: 'On Azure, always stop VMs from the portal, CLI or PowerShell, so they are deallocated.',
    w: { vm: 'alloc', host: 'A', size: 's', temp: 'files', tempHost: 'A', os: 'ok', data: 'files', dataGB: 128 },
    wBy: { gcp: { vm: 'off', host: null, temp: 'wiped' }, aws: { vm: 'off', host: null, temp: 'wiped' } } },
  { t: 'Stop', head: 'Stop it in the portal',
    what: 'Stop (Stop and deallocate on Azure) hands the VM\'s place on the host back to the cloud. Compute charges end on all three clouds. The OS and data disks stay in storage with every file on them, and keep billing. The temp disk is wiped, because it belonged to that host.',
    notes: { azure: 'The status becomes Stopped (deallocated). A Standard public IP is static, so you keep the address, and it keeps billing.', gcp: 'The shutdown had already stopped it, so nothing more changes. An ephemeral external IP is released: reserve a static IP to keep the address.', aws: 'The shutdown had already stopped it. The auto-assigned public IP is released: an Elastic IP keeps the address, and keeps billing.' },
    pc: 'Like handing back the hire car but leaving your luggage in a locker: no car charge, but the locker still costs money.',
    keep: 'Stopped means no compute bill, but disks, snapshots and static IPs still cost money.',
    w: { vm: 'off', host: null, size: 's', temp: 'wiped', tempHost: 'A', os: 'ok', data: 'files', dataGB: 128 } },
  { t: 'Start', head: 'Start it again',
    what: 'The cloud finds room on a host, often a different physical server, and plugs your disks back in. Everything on the OS and data disks is still there. The temp disk is a new, empty one.',
    notes: { all: 'The private IP usually stays the same, but give servers that others connect to a static private IP to be sure. A public IP can change unless it is static: a Standard IP on Azure, a static IP on Google Cloud or an Elastic IP on AWS.' },
    pc: 'Like moving your drives into a different PC: your files come with them, but the old PC\'s scratch drive stays behind.',
    keep: 'Never keep anything you need on the temp disk: the Azure temp disk, a Google local SSD or an AWS instance store.',
    w: { vm: 'run', host: 'B', size: 's', temp: 'empty', tempHost: 'B', os: 'ok', data: 'files', dataGB: 128 } },
  { t: 'Resize', head: 'Resize it for more power',
    what: 'The app needs more power, so you change the size from 2 vCPU and 8 GB RAM to 4 vCPU and 16 GB. The VM restarts, often on a different host, and the hourly price roughly doubles. The disks are untouched: only the compute changes.',
    notes: { azure: 'Azure restarts the VM to resize it. If the new size needs different hardware, stop (deallocate) it first.', gcp: 'Stop the VM, change the machine type, then start it.', aws: 'Stop the instance, change the instance type, then start it.' },
    pc: 'Like moving your drives into a faster PC.',
    keep: 'Compute and disks scale separately: change the size and keep every file.',
    w: { vm: 'run', host: 'A', size: 'l', temp: 'empty', tempHost: 'A', os: 'ok', data: 'files', dataGB: 128 } },
  { t: 'Snapshot', head: 'Take a snapshot before a risky change',
    what: 'Before a big update you take a snapshot of the OS disk: a copy of the disk as it is right now, stored separately. If the update goes wrong, you build a new disk from the snapshot and swap it in. Snapshots bill for the space they use.',
    notes: { azure: 'Choose Incremental when you create it, so later snapshots only store what changed.', gcp: 'Snapshots are incremental: each one stores only what changed since the last.', aws: 'EBS snapshots are incremental: each one stores only what changed since the last.' },
    pc: 'Like a Windows restore point, but kept outside the PC, so it survives even if the PC dies.',
    keep: 'A backup is snapshots on a schedule, kept for a set time: Azure Backup, Google snapshot schedules or AWS Backup.',
    w: { vm: 'run', host: 'A', size: 'l', temp: 'empty', tempHost: 'A', os: 'ok', data: 'files', dataGB: 128, snap: 1 } },
  { t: 'Host fails', head: 'The physical server fails',
    what: 'Hardware fails, even in the cloud. The provider restarts your VM on a healthy host and plugs its disks back in. The disks were never inside the failed server, so their files are safe. The temp disk\'s contents are gone, and the VM is down for a few minutes.',
    notes: { azure: 'Azure restarts the VM on a healthy host automatically (service healing).', gcp: 'Google moves most VMs off a host before planned maintenance without a restart (live migration), and restarts them automatically after a crash.', aws: 'Supported instance types recover onto new hardware automatically; for others, a CloudWatch alarm can recover the instance.' },
    pc: 'Like your block of flats being closed for repairs: you move into a spare flat, and your storage unit across the road is untouched.',
    keep: 'One VM is one point of failure. For a service that must stay up, run two VMs in different availability zones.',
    w: { vm: 'run', host: 'B', size: 'l', temp: 'empty', tempHost: 'B', failA: 1, os: 'ok', data: 'files', dataGB: 128, snap: 1 } },
  { t: 'Grow disk', head: 'Grow the data disk',
    what: 'The data disk is filling up, so you raise it from 128 GB to 256 GB. You can grow a disk but never shrink it. Then extend the partition inside the OS: Extend Volume in Disk Management, or growpart then resize2fs (xfs_growfs for XFS) on Linux.',
    notes: { azure: 'Most disks can grow while the VM runs. On Premium SSD, a bigger disk is also faster.', gcp: 'Persistent disks can grow while the VM runs, and bigger disks are faster.', aws: 'Elastic Volumes grow while the volume is in use. You then wait six hours before changing the same volume again.' },
    pc: 'Like swapping a drive for a bigger one and copying everything across, except the cloud does it in seconds.',
    keep: 'Bigger disks cost more every month, even if the extra space sits empty. Grow in sensible steps.',
    w: { vm: 'run', host: 'B', size: 'l', temp: 'empty', tempHost: 'B', os: 'ok', data: 'files', dataGB: 256, snap: 1 } },
  { t: 'Delete VM', head: 'Delete the VM',
    what: 'Deleting the VM removes its compute and, by default, its OS disk. The data disk you added later stays, and so does the snapshot. Both keep billing: nothing is running, but the bill has not reached zero.',
    notes: { azure: 'The portal deletes the OS disk with the VM by default, but VMs made with the CLI or PowerShell keep it. Each data disk follows its Delete with VM box.', gcp: 'Disks made with the VM are deleted with it by default; disks attached later are kept. Check When deleting instance on each disk.', aws: 'The root volume is deleted by default; volumes attached later are kept. Check Delete on termination on each volume.' },
    pc: 'Like recycling a PC but keeping its spare drive in a cupboard you still rent.',
    keep: 'After deleting a VM, check the disks, snapshots and public IP lists for leftovers.',
    w: { vm: 'gone', host: null, size: 'l', temp: 'none', tempHost: null, os: 'gone', data: 'kept', dataGB: 256, snap: 1 } },
  { t: 'Clean up', head: 'Delete what is left',
    what: 'You copy off anything you still need, then delete the leftover data disk and the snapshot. Now nothing bills. The lab\'s clean-up scripts do this for you, and on Azure deleting the resource group removes everything in it at once.',
    pc: 'Like emptying the rented cupboard and handing back the key.',
    keep: 'Tag everything with a project and an owner, so leftovers are easy to find and delete.',
    w: { vm: 'gone', host: null, size: 'l', temp: 'none', tempHost: null, os: 'gone', data: 'gone', dataGB: 256, snap: 2 } }
];

const BX_CARDS = [
  ['Where a virtual disk lives', 'Not in the server. Your disks sit in a separate storage cluster, kept as several copies, and the host reaches them over a fast storage network. That is why a VM can restart on another server and keep every file.'],
  ['What you pay for', null],
  ['Speed: IOPS and throughput', 'IOPS is how many reads and writes a disk handles each second, like the number of parcels a courier delivers. Throughput (MB/s) is how much data moves, like the size of the van. Databases need IOPS; video and backups need throughput. An Azure P10 (128 GiB) gives about 500 IOPS, a P30 (1 TiB) about 5,000. AWS gp3 gives every volume 3,000 IOPS and 125 MB/s. Google Cloud disks speed up as they grow.'],
  ['OS, data and temp disks', 'Keep Windows or Linux on the OS disk, apps and files on a data disk, and only throwaway files on the temp disk. On Azure Windows sizes that have one, the temp disk is usually D:, so never save work there: data disks then become E:, F: and so on.'],
  ['A new disk arrives blank', 'Initialise, partition and format it before you can use it: in Windows, Disk Management (Initialize Disk, then New Simple Volume); on Linux, fdisk, mkfs and mount, plus a line in /etc/fstab so it mounts again after a restart.'],
  ['Grow it, never shrink it', 'You can make a disk bigger at any time, but never smaller. After growing it, extend the partition inside the OS, or the extra space stays unused.'],
  ['Snapshot, image or backup?', 'A snapshot is a copy of one disk at one moment. An image is a template for building new VMs. A backup is snapshots taken on a schedule and kept for a set time. Test a restore before you need one.'],
  ['Encryption', 'Azure and Google Cloud encrypt disks at rest by default. On AWS, turn on EBS encryption by default in each region, or tick Encrypted on each volume.']
];

const BX_TYPES = [
  ['Archive, test or rarely used data', 'Standard HDD', 'Standard persistent disk', 'st1 or sc1 HDD (not for the OS disk)'],
  ['Everyday servers and desktops', 'Standard SSD', 'Balanced persistent disk', 'gp3'],
  ['Busy apps and databases', 'Premium SSD (Premium SSD v2 for data disks)', 'SSD persistent disk or Hyperdisk', 'io2, or gp3 with extra IOPS'],
  ['Scratch space that can vanish', 'Temp disk', 'Local SSD', 'Instance store']
];

const BX_WORDS = [
  ['Host', 'The physical server your VM runs on.'],
  ['Hypervisor', 'Software that splits a host into VMs: Hyper-V on Azure, KVM on Google Cloud, the Nitro hypervisor on AWS.'],
  ['vCPU', 'One processor thread of the host, given to your VM.'],
  ['Image', 'The template a new OS disk is copied from.'],
  ['Managed disk', 'A virtual disk the cloud stores and copies for you (Azure\'s name; persistent disk on Google Cloud, EBS volume on AWS).'],
  ['Deallocate', 'Give back the VM\'s place on the host, which stops the compute bill.'],
  ['Ephemeral', 'Temporary: wiped when the VM stops or moves.'],
  ['IOPS', 'Input/output operations per second: how many reads and writes a disk can handle.'],
  ['Snapshot', 'A copy of a disk at one moment.'],
  ['Availability zone', 'A separate data centre inside a region. Two VMs in two zones survive one data centre failing.']
];

function bxWorld() {
  const st = BX_STEPS[S.bx.i] || BX_STEPS[0];
  return Object.assign({ dataGB: 128, snap: 0, failA: 0 }, st.w, st.wBy && st.wBy[S.bx.p] || {});
}

// Plain-language status rows for the current step and cloud.
function bxStatus(w) {
  const where = { run: 'Running on host ' + w.host + (w.size === 'l' ? ', at the bigger size' : ''), alloc: 'Stopped, but still holding its place on host ' + w.host, off: 'Stopped: not on any host', gone: 'Deleted' }[w.vm];
  const disks = [w.os === 'ok' && 'OS disk', (w.data === 'files' || w.data === 'kept') && 'data disk (' + w.dataGB + ' GB)', w.snap === 1 && 'snapshot'].filter(Boolean);
  const compute = w.vm === 'run' || w.vm === 'alloc';
  return [
    ['Your VM', where, w.vm === 'run' ? 'ok' : w.vm === 'alloc' ? 'warn' : ''],
    ['Compute bill', w.vm === 'alloc' ? 'Still charging' : compute ? 'Charging' : 'Not charging', w.vm === 'alloc' ? 'bad' : compute ? '' : 'ok'],
    ['Disk bill', disks.length ? 'Charging: ' + disks.join(', ') : 'Nothing left to bill', disks.length && !compute ? 'warn' : disks.length ? '' : 'ok'],
    ['Files on the OS disk', w.os === 'ok' ? 'Safe' : 'Deleted with the VM', w.os === 'ok' ? 'ok' : ''],
    ['Files on the data disk', { none: 'No data disk yet', files: 'Safe', kept: 'Safe, but the disk is detached', gone: 'Deleted' }[w.data], w.data === 'files' ? 'ok' : w.data === 'kept' ? 'warn' : ''],
    ['Temp disk', { empty: 'Empty', files: 'Holds your scratch files', wiped: 'Wiped', none: 'Gone with the VM' }[w.temp], w.temp === 'wiped' ? 'bad' : '']
  ];
}

// The picture: two hosts in one data centre above, the storage cluster below.
function bxSvg(w, tall) {
  const L = tall
    ? { W: 360, H: 520, hx: [8, 184], hw: 168, hy: 30, hh: 208, lab: [10, 18], slot: (x, i) => [x + 10, 58 + i * 46, 148, 40], hyp: x => [x + 10, 152, 148, 24], temp: x => [x + 10, 184, 148, 44], join: 262, st: [8, 276, 344, 236], os: [20, 314, 154, 84], data: [186, 314, 154, 84], snap: [20, 414, 320, 84], fs: 12 }
    : { W: 720, H: 384, hx: [12, 368], hw: 340, hy: 30, hh: 184, lab: [12, 20], slot: (x, i) => [x + 12 + i * 162, 62, 154, 58], hyp: x => [x + 12, 130, 316, 26], temp: x => [x + 12, 164, 316, 38], join: 238, st: [12, 252, 696, 122], os: [36, 290, 190, 76], data: [262, 290, 190, 76], snap: [488, 290, 196, 76], fs: 12.5 };
  const fs = L.fs, sm = fs - 1.5;
  const T = (x, y, s, cls, anchor) => `<text x="${x}" y="${y}" class="${cls || ''}" font-size="${(' ' + (cls || '') + ' ').includes(' s ') ? sm : fs}"${anchor ? ' text-anchor="' + anchor + '"' : ''}>${esc(s)}</text>`;
  const dots = (cx, y, n) => Array.from({ length: n }, (_, i) => `<circle class="dot" cx="${cx - (n - 1) * 7 + i * 14}" cy="${y}" r="4.2"/>`).join('');
  const cyl = (r, cls) => { const [x, y, wd, h] = r; return `<path class="disk ${cls}" d="M${x} ${y + 8} a${wd / 2} 8 0 0 1 ${wd} 0 v${h - 16} a${wd / 2} 8 0 0 1 -${wd} 0 z"/><path class="disk-top ${cls}" d="M${x} ${y + 8} a${wd / 2} 8 0 0 0 ${wd} 0"/>`; };
  const bill = r => `<g class="billtag"><rect x="${r[0] + r[2] - 54}" y="${r[1] - 9}" width="52" height="18" rx="9"/><text x="${r[0] + r[2] - 28}" y="${r[1] + 4}" text-anchor="middle" font-size="${sm - 1}">Billing</text></g>`;
  let g = '';
  g += T(L.hx[0] + 2, 18, tall ? 'Physical servers (hosts)' : 'Physical servers (hosts) in one data centre', 's');
  ['A', 'B'].forEach((h, hi) => {
    const x = L.hx[hi]; const fail = h === 'A' && w.failA; const mine = w.host === h && (w.vm === 'run' || w.vm === 'alloc');
    g += `<rect class="host${fail ? ' fail' : ''}" x="${x}" y="${L.hy}" width="${L.hw}" height="${L.hh}" rx="12"/>`;
    g += T(x + L.lab[0], L.hy + L.lab[1], 'Host ' + h + (fail ? ': failed' : ''), fail ? 't bad' : 't');
    const o = L.slot(x, 0), y = L.slot(x, 1);
    g += `<rect class="slot" x="${o[0]}" y="${o[1]}" width="${o[2]}" height="${o[3]}" rx="8"/>` + T(o[0] + o[2] / 2, o[1] + o[3] / 2 + 4, 'Another customer\'s VM', 's', 'middle');
    const cls = mine ? (w.vm === 'run' ? 'run' : 'alloc') : 'free';
    g += `<rect class="slot ${cls}" x="${y[0]}" y="${y[1]}" width="${y[2]}" height="${y[3]}" rx="8"/>`;
    if (mine) {
      const spec = w.vm === 'alloc' ? 'Stopped, still here' : (w.size === 'l' ? '4 vCPU, 16 GB' : '2 vCPU, 8 GB');
      if (tall) g += T(y[0] + y[2] / 2, y[1] + 17, 'Your VM', w.vm === 'run' ? 't onb' : 't', 'middle') + T(y[0] + y[2] / 2, y[1] + 32, spec, w.vm === 'run' ? 's onb' : 's', 'middle');
      else g += T(y[0] + y[2] / 2, y[1] + 25, 'Your VM', w.vm === 'run' ? 't onb' : 't', 'middle') + T(y[0] + y[2] / 2, y[1] + 43, spec, w.vm === 'run' ? 's onb' : 's', 'middle');
    } else g += T(y[0] + y[2] / 2, y[1] + y[3] / 2 + 4, 'Free slot', 's', 'middle');
    const hy = L.hyp(x);
    g += `<rect class="hyp" x="${hy[0]}" y="${hy[1]}" width="${hy[2]}" height="${hy[3]}" rx="6"/>` + T(hy[0] + hy[2] / 2, hy[1] + hy[3] / 2 + 4, tall ? 'Hypervisor' : 'Hypervisor: shares out CPU, memory and network', 's', 'middle');
    const tp = L.temp(x); const yours = w.tempHost === h; const ts = fail ? 'wiped' : yours ? w.temp : 'idle';
    g += `<rect class="temp ${ts}" x="${tp[0]}" y="${tp[1]}" width="${tp[2]}" height="${tp[3]}" rx="6"/>`;
    const tl = { files: 'Your scratch files', empty: 'Empty', wiped: fail ? 'Lost with the host' : 'Wiped', idle: 'Not in use by you', none: '' }[ts] || '';
    g += T(tp[0] + 10, tp[1] + (tall ? 17 : 16), tall ? 'Temp disk' : 'Temp disk, inside the host', 't') + T(tp[0] + 10, tp[1] + (tall ? 35 : 31), tl, ts === 'wiped' ? 's bad' : 's') + (ts === 'files' ? dots(tp[0] + tp[2] - 26, tp[1] + tp[3] / 2, 2) : '');
  });
  // storage cluster
  const [sx, sy, sw, sh] = L.st;
  g += `<rect class="stor" x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="12"/>`;
  const attached = (w.vm === 'run' || w.vm === 'alloc') && w.host;
  if (attached) {
    const hc = L.hx[w.host === 'A' ? 0 : 1] + L.hw / 2; const hb = L.hy + L.hh;
    [w.os === 'ok' && L.os, w.data === 'files' && L.data].filter(Boolean).forEach(r => { const dc = r[0] + r[2] / 2; g += `<path class="link" d="M${hc} ${hb} V${L.join} H${dc} V${r[1]}"/>`; });
    g += T(hc + 8, L.join - 6, 'storage network', 's halo');
  }
  g += T(sx + 12, sy + 20, tall ? 'Storage cluster (several copies)' : 'Storage cluster: every disk is kept as several copies', 't halo');
  const osCls = w.os === 'ok' ? (attached ? 'on' : 'idle') : 'none';
  g += cyl(L.os, osCls) + T(L.os[0] + L.os[2] / 2, L.os[1] + 30, w.os === 'ok' ? 'OS disk (C: or /)' : 'OS disk deleted', w.os === 'ok' ? 't' : 's', 'middle');
  if (w.os === 'ok') g += dots(L.os[0] + L.os[2] / 2, L.os[1] + L.os[3] - 22, 3) + bill(L.os);
  const dOn = w.data === 'files' || w.data === 'kept';
  const dCls = w.data === 'files' ? (attached ? 'on' : 'idle') : w.data === 'kept' ? 'idle' : 'none';
  const dLab = { none: 'No data disk yet', files: 'Data disk, ' + w.dataGB + ' GB', kept: 'Data disk, ' + w.dataGB + ' GB', gone: 'Data disk deleted' }[w.data];
  g += cyl(L.data, dCls) + T(L.data[0] + L.data[2] / 2, L.data[1] + 30, dLab, dOn ? 't' : 's', 'middle');
  if (w.data === 'kept') g += T(L.data[0] + L.data[2] / 2, L.data[1] + 46, 'detached', 's', 'middle');
  if (dOn) g += dots(L.data[0] + L.data[2] / 2, L.data[1] + L.data[3] - 22, 3) + bill(L.data);
  const [nx, ny, nw, nh] = L.snap;
  g += `<rect class="snapbox ${w.snap === 1 ? 'on' : 'none'}" x="${nx}" y="${ny}" width="${nw}" height="${nh}" rx="10"/>`;
  g += T(nx + nw / 2, ny + nh / 2 - (w.snap === 1 ? 4 : -4), w.snap === 1 ? 'Snapshot of the OS disk' : w.snap === 2 ? 'Snapshot deleted' : 'No snapshot yet', w.snap === 1 ? 't' : 's', 'middle');
  if (w.snap === 1) g += T(nx + nw / 2, ny + nh / 2 + 14, 'a copy kept outside the VM', 's', 'middle') + bill(L.snap);
  const st = bxStatus(w);
  const label = 'Step ' + (S.bx.i + 1) + ' of ' + BX_STEPS.length + ' on ' + PROV[S.bx.p].short + '. ' + st.map(r => r[0] + ': ' + r[1]).join('. ') + '.';
  return `<svg class="${tall ? 'bx-tall' : 'bx-wide'}" viewBox="0 0 ${L.W} ${L.H}" role="img" aria-label="${esc(label)}">${g}</svg>`;
}

VIEWS.basics = () => {
  if (!S.bx) S.bx = { i: 0, p: 'azure' };
  const n = BX_STEPS.length; const i = clamp(S.bx.i, 0, n - 1); S.bx.i = i;
  const s = BX_STEPS[i]; const p = S.bx.p; const w = bxWorld();
  const note = s.notes && (s.notes[p] || s.notes.all);
  const C = CTRY();
  const az = diskCost('azure', 128, 'fast'), gc = diskCost('gcp', 128, 'fast'), aw = diskCost('aws', 128, 'fast');
  const pay = 'The size you set, not the space you use, for every hour the disk exists, even while the VM is stopped. A 128 GB disk holding 10 GB of files still bills as 128 GB. In ' + C.where + ', a 128 GB SSD costs about ' + money(az.usd) + ' a month on Azure (P10), ' + money(gc.usd) + ' on Google Cloud (balanced) and ' + money(aw.usd) + ' on AWS (gp3).';
  return `<div class="page">
  <div class="bhead"><div><h1>VM basics: how a VM and its virtual disks work</h1>
    <p class="sub">A plain-English overview for anyone moving from desktop support or IT admin into infrastructure. About ten minutes, no cloud account needed.</p></div>
    <span class="pill ${S.done.basics ? 'ok' : 'info'}">${S.done.basics ? '✓ Explorer finished' : 'For beginners'}</span></div>

  <section class="block panel">
    <h2>You already know most of this</h2>
    <p class="lede" style="font-size:16px">A virtual machine is a PC made of software. A big physical server in the provider's data centre, called the <b>host</b>, runs a <b>hypervisor</b>: software that splits the server's processors, memory and network into several smaller PCs. Each VM boots its own Windows or Linux and has no idea it is sharing the hardware.</p>
    <p class="like"><b>Think of it like this.</b> The host is a block of flats and the hypervisor is the building manager who decides who gets which flat. Your VM is one flat. Its virtual disks are your storage units in a secure warehouse across the road: they stay there, safe, even if you move to a different flat.</p>
    <h3>The PC you know, in the cloud</h3>
    <div class="bxmap">${BX_MAP.map(r => `<div class="bxm"><span class="bxm-pc">${esc(r[0])}</span><b>${icon('arrow')}${esc(r[1])}</b><p>${esc(r[2])}</p><ul><li><span class="pdot azure"></span>Azure: ${esc(r[3])}</li><li><span class="pdot gcp"></span>Google Cloud: ${esc(r[4])}</li><li><span class="pdot aws"></span>AWS: ${esc(r[5])}</li></ul></div>`).join('')}</div>
  </section>

  <section class="block" id="bxlab"><h2>Watch what happens to a VM and its disks</h2>
    <p class="sub">Step through one VM's life. The picture shows where the VM runs, where its disks live and what keeps billing. Switch cloud at any step: the shutdown step is where they differ most.</p>
    <div class="bx-bar">
      <div class="seg" role="group" aria-label="Cloud">${PORDER.map(q => `<button class="${p === q ? 'on' : ''}" data-a="bxCloud" data-p="${q}" aria-pressed="${p === q}">${PROV[q].short}</button>`).join('')}</div>
      <div class="bx-steps" role="group" aria-label="Steps">${BX_STEPS.map((x, k) => `<button class="bx-n ${k === i ? 'on' : k < i ? 'past' : ''}" data-a="bxStep" data-i="${k}" aria-label="Step ${k + 1}: ${esc(x.head)}"${k === i ? ' aria-current="step"' : ''}>${k + 1}</button>`).join('')}</div>
    </div>
    <div class="bx-grid">
      <figure class="bx-fig">${bxSvg(w, false)}${bxSvg(w, true)}
        <figcaption><span><i class="lg run"></i>Your VM</span><span><i class="lg other"></i>Other customers</span><span><i class="lg file"></i>Your files</span><span><i class="lg net"></i>Disk attached</span></figcaption></figure>
      <div class="bx-text" aria-live="polite">
        <p class="bx-k">Step ${i + 1} of ${n}: ${esc(s.t)}</p>
        <h3>${esc(s.head)}</h3>
        <p>${esc(s.what)}</p>
        ${note ? `<p class="bx-note">${s.notes.all ? '' : `<span class="pdot ${p}"></span><b>On ${esc(PROV[p].short)}:</b> `}${esc(note)}</p>` : ''}
        <p class="like"><b>On a PC.</b> ${esc(s.pc)}</p>
        <table class="bx-st"><tbody>${bxStatus(w).map(r => `<tr><th scope="row">${esc(r[0])}</th><td>${r[2] ? `<span class="pill ${r[2]}">${esc(r[1])}</span>` : esc(r[1])}</td></tr>`).join('')}</tbody></table>
        <div class="remember"><b>Remember</b><p style="margin:4px 0 0">${esc(s.keep)}</p></div>
        <div class="row"><button class="b" data-a="bxStep" data-i="${i - 1}" ${i === 0 ? 'disabled' : ''}>Back</button>${i < n - 1 ? `<button class="b primary" data-a="bxStep" data-i="${i + 1}">Next: ${esc(BX_STEPS[i + 1].t)}</button>` : `<button class="b primary" data-a="bxStep" data-i="0">Start again</button>`}</div>
      </div>
    </div>
  </section>

  <section class="block"><h2>Virtual disks in plain English</h2>
    <p class="sub">The eight things to know before you build anything that keeps data.</p>
    <div class="cards">${BX_CARDS.map(c => `<div class="card"><h3 style="margin-top:0">${icon('disk')} ${esc(c[0])}</h3><p>${esc(c[1] || pay)}</p></div>`).join('')}</div>
    <h3>Which disk type to pick</h3>
    <div class="scroll"><table><thead><tr><th>Use</th><th><span class="pdot azure"></span> Azure</th><th><span class="pdot gcp"></span> Google Cloud</th><th><span class="pdot aws"></span> AWS</th></tr></thead><tbody>${BX_TYPES.map(r => `<tr><td><b>${esc(r[0])}</b></td><td>${esc(r[1])}</td><td>${esc(r[2])}</td><td>${esc(r[3])}</td></tr>`).join('')}</tbody></table></div>
    <p class="muted" style="margin-top:8px">The lab's planner uses Premium SSD, balanced persistent disk or gp3 for fast disks, and Standard SSD, standard persistent disk or gp3 for budget ones.</p>
  </section>

  <section class="block two">
    <div class="panel"><h2>Words you will hear</h2><dl class="bxwords">${BX_WORDS.map(x => `<dt>${esc(x[0])}</dt><dd>${esc(x[1])}</dd>`).join('')}</dl></div>
    <div class="panel"><h2>Where next</h2><p class="muted">Put it into practice, or test yourself.</p>
      <div class="bxnext">
        <button class="b primary" data-a="tab" data-t="plan">Plan your first VM</button>
        <button class="b" data-a="bxGo" data-m="m1">Quiz: What a cloud VM really is</button>
        <button class="b" data-a="bxGo" data-m="m3">Quiz: Disks, images and backups</button>
        <button class="b" data-a="bxGo" data-k="t-bill">Fault ticket: the bill kept running after shutdown</button>
      </div></div>
  </section>
  </div>`;
};

Object.assign(ACT, {
  bxCloud: el => { S.bx.p = el.dataset.p; render(); },
  bxStep: el => {
    const n = BX_STEPS.length; const i = clamp(+el.dataset.i || 0, 0, n - 1);
    S.bx.i = i;
    if (i === n - 1 && !S.done.basics) { S.done.basics = true; toast('Explorer finished. Next, try the quizzes in the Academy.'); }
    render();
    const f = $('.bx-fig');
    if (f) { const r = f.getBoundingClientRect(); if (r.top < 0 || r.top > innerHeight * 0.6) f.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  },
  bxGo: el => {
    if (el.dataset.m) { S.mod = el.dataset.m; go('academy'); return; }
    S.openTicket = el.dataset.k; go('missions');
    setTimeout(() => { const t = $('#ticket'); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
  }
});
