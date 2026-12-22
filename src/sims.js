// ---- sims.js ----
// ================= DEPLOYMENT MAP (the picture) =================
const MYIP = '203.0.113.25';
const MAPS = {};
function planModel(p) {
  const w = want(p); const rules = [];
  if (w.publicIp && w.access === 'myip') rules.push({ port: w.adminPort, from: 'myip' });
  if (w.web) { rules.push({ port: 443, from: 'any' }); rules.push({ port: 80, from: 'any' }); }
  const c = planCost(p);
  return { prov: p, name: w.name, size: w.z.label, z: w.z, os: w.os, gpu: w.gpu, publicIp: w.publicIp, ip: w.publicIp ? 'Public IP on deploy' : 'No public IP', rules, access: w.publicIp ? w.access : 'secure', adminPort: w.adminPort,
    disk: S.plan.diskGB + ' GB ' + (S.plan.diskType === 'fast' ? 'SSD' : 'budget disk'), state: 'plan', cost: money(c.total) + ' a month', web: w.web };
}
function depModel(dep) {
  const z = SZ[dep.prov + ':' + dep.size]; const c = depCost(dep);
  return { prov: dep.prov, name: dep.name || 'vm', size: z ? z.label : dep.size, z, os: dep.os, gpu: !!(z && z.gpu), publicIp: dep.publicIp, ip: dep.publicIp ? (dep.ip || 'Public IP on create') : 'No public IP',
    rules: dep.rules || [], access: dep.access, adminPort: dep.os === 'windows' ? 3389 : 22, disk: (dep.diskGB || '?') + ' GB disk', state: dep.state || 'running', cost: c ? money(c.total) + ' a month' : '', web: (dep.rules || []).some(r => r.port === 443 && r.from === 'any') };
}
function depCost(dep) {
  return costOf(dep.prov, { size: dep.size, os: dep.os, hours: hoursOf(), model: dep.spot ? 'spot' : (S.plan.model.startsWith('c') ? S.plan.model : 'payg'), diskGB: dep.diskGB || 30, diskType: dep.diskType || 'fast', publicIp: dep.publicIp, egress: S.plan.egress, ahb: dep.ahb });
}
function mapFigure(id, model, opts) {
  opts = opts || {};
  MAPS[id] = Object.assign(MAPS[id] || {}, { model });
  after.push(() => drawMapInto(id));
  const tests = opts.tests ? `<div class="maptools" role="group" aria-label="Test the network path">
      <button class="b sm" data-a="mapTest" data-m="${id}" data-k="you">${model.os === 'windows' ? 'RDP' : 'SSH'} from you</button>
      <button class="b sm" data-a="mapTest" data-m="${id}" data-k="any">${model.os === 'windows' ? 'RDP' : 'SSH'} from an attacker</button>
      ${model.web ? `<button class="b sm" data-a="mapTest" data-m="${id}" data-k="web">HTTPS from a visitor</button>` : ''}
      ${model.access === 'secure' || !model.publicIp ? `<button class="b sm" data-a="mapTest" data-m="${id}" data-k="secure">Through ${esc(PROV[model.prov].secure)}</button>` : ''}</div>` : '';
  return `<div class="fig ${opts.tall ? 'tall' : ''}" id="${id}" role="img" aria-label="${esc(mapAlt(model))}"><svg></svg></div>${tests}<div class="verdict" id="${id}V" hidden></div>`;
}
function ruleText(r) { return r.port + ' from ' + (r.from === 'any' ? 'anyone' : r.from === 'myip' ? 'your IP' : r.from === 'iap' ? 'IAP' : r.from); }
function ruleShort(r) { return r.port + ': ' + (r.from === 'any' ? 'anyone' : r.from === 'myip' ? 'your IP' : r.from === 'iap' ? 'IAP' : r.from); }
function mapAlt(m) { return `Deployment map: you and internet users reach the ${PROV[m.prov].fwShort}, which ${m.rules.length ? 'allows ' + m.rules.map(ruleText).join(', ') : 'allows nothing in'}, in front of VM ${m.name} (${m.size}) in ${PROV[m.prov].regionName}. ${m.ip}.`; }
function drawMapInto(id) {
  const fig = document.getElementById(id); if (!fig) return; const svg = fig.querySelector('svg'); const M = MAPS[id];
  const draw = () => { if (fig.isConnected) M.L = drawMap(fig, svg, M.model); };
  draw();
  if (M.ro) M.ro.disconnect();
  if (window.ResizeObserver) { M.ro = new ResizeObserver(() => draw()); M.ro.observe(fig); }
}
function sIcon(k, x, y, s, col) { const sc = (s || 24) / 24; return `<g transform="translate(${x - 12 * sc},${y - 12 * sc}) scale(${sc})" style="color:${col || 'var(--ink)'}"><path class="ic" d="${ICONS[k]}"/></g>`; }
const STATE_TXT = { plan: 'Planned', running: 'Running', stopped: 'Stopped, still billed', deallocated: 'Stopped', deleted: 'Deleted' };
const STATE_COL = { plan: 'var(--info)', running: 'var(--ok)', stopped: 'var(--warn)', deallocated: 'var(--mute)', deleted: 'var(--mute)' };
function drawMap(fig, svg, M) {
  const W = fig.clientWidth || 600; const narrow = W < 560; const P = PROV[M.prov];
  // A narrow map stacks top to bottom and needs about 430 px, so it grows the figure when the box is shorter.
  if (narrow) { const need = M.gpu ? 450 : 432; if (fig.clientHeight < need) fig.style.height = need + 'px'; }
  else if (fig.style.height) fig.style.height = '';
  const H = fig.clientHeight || 360;
  const z = M.z; const gpuLine = z && z.gpu ? (z.gpu.n > 1 ? z.gpu.n + ' x ' : '') + z.gpu.model.replace('NVIDIA ', '') + ', ' + (z.gpu.n > 1 ? z.gpu.vram / z.gpu.n + ' GB each' : z.gpu.vram + ' GB') : '';
  const ch = gpuLine ? 110 : 92;
  const L = {};
  let cw;
  if (!narrow) {
    L.you = [W * 0.09, H * 0.27]; L.vis = [W * 0.09, H * 0.73]; L.net = [W * 0.27, H * 0.5]; L.fw = [W * 0.45, H * 0.5];
    L.reg = [W * 0.57, 14, W - 14, H - 14]; cw = Math.min(W * 0.34, 250);
    L.vm = [W * 0.785, Math.max(H * 0.42, 70 + ch / 2)]; L.sec = [W * 0.635, H - 44]; L.disk = [W * 0.785, Math.min(H - 40, L.vm[1] + ch / 2 + 58)];
  } else {
    L.you = [W * 0.17, 40]; L.net = [W * 0.5, 40]; L.vis = [W * 0.83, 40]; L.fw = [W * 0.5, 150]; L.sec = [Math.max(62, W * 0.17), 172];
    L.reg = [14, 214, W - 14, H - 12]; cw = Math.min(W - 40, 270);
    L.vm = [W * 0.5, 264 + ch / 2]; L.disk = [W * 0.5, 264 + ch + 34];
  }
  const vmL = L.vm[0] - cw / 2, vmT = L.vm[1] - ch / 2;
  L.vmEdge = narrow ? [L.vm[0], vmT] : [vmL, L.vm[1]];
  L.secIn = narrow ? [vmL + 30, vmT] : [vmL, vmT + ch * 0.75];
  const live = M.state !== 'deleted';
  const line = (a, b, dash) => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${dash ? 'var(--brand2)' : 'var(--line)'}" stroke-width="${dash ? 2 : 3}" ${dash ? 'stroke-dasharray="6 6"' : ''} stroke-linecap="round"/>`;
  let s = '';
  // region box and label
  s += `<rect x="${L.reg[0]}" y="${L.reg[1]}" width="${L.reg[2] - L.reg[0]}" height="${L.reg[3] - L.reg[1]}" rx="14" fill="color-mix(in srgb,var(--brand) 7%,transparent)" stroke="var(--brand)" stroke-dasharray="5 5"/>`;
  if (!narrow) s += `<text x="${L.reg[0] + 12}" y="${L.reg[1] + 22}" class="mapt">${esc(P.short)}: ${esc(P.regionName)}</text>`;
  else s += `<text x="${L.reg[0] + 12}" y="${L.reg[1] + 20}" class="mapt">${esc(P.short)}</text><text x="${L.reg[0] + 12}" y="${L.reg[1] + 36}" class="maps">${esc(P.regionName)}</text>`;
  // links
  s += line(L.you, L.net) + line(L.vis, L.net) + line(L.net, L.fw);
  if (M.publicIp && live) s += line([L.fw[0], L.fw[1] + (narrow ? 28 : 0)], L.vmEdge);
  const secOn = live && (M.access === 'secure' || !M.publicIp);
  if (secOn) s += (narrow ? line([L.you[0], L.you[1] + 62], [L.sec[0], L.sec[1] - 15], true) : line(L.net, [L.sec[0], L.sec[1] - 15], true)) + line([L.sec[0], L.sec[1] + 15], L.secIn, true);
  // people and the internet
  const node = (pt, ic, t1, t2, col) => `<circle cx="${pt[0]}" cy="${pt[1]}" r="24" fill="var(--card)" stroke="var(--line)" stroke-width="1.5"/>${sIcon(ic, pt[0], pt[1], 26, col)}<text x="${pt[0]}" y="${pt[1] + 42}" text-anchor="middle" class="mapt">${t1}</text><text x="${pt[0]}" y="${pt[1] + 58}" text-anchor="middle" class="mapm">${t2}</text>`;
  s += node(L.you, 'laptop', 'You', MYIP, 'var(--brand2)');
  s += node(L.vis, 'user', 'Visitors', 'any IP', 'var(--mute)');
  s += `<circle cx="${L.net[0]}" cy="${L.net[1]}" r="${narrow ? 26 : 30}" fill="var(--card)" stroke="var(--line)"/>${sIcon('cloud', L.net[0], L.net[1], narrow ? 30 : 34, 'var(--mute)')}${narrow ? '' : `<text x="${L.net[0]}" y="${L.net[1] + 48}" text-anchor="middle" class="maps">Internet</text>`}`;
  // firewall and its rules
  const rl = M.rules.length ? M.rules.slice(0, 4).map(r => ({ t: narrow ? ruleShort(r) : ruleText(r), bad: r.from === 'any' && (r.port === 22 || r.port === 3389) })) : [{ t: narrow ? 'nothing in' : 'nothing allowed in', bad: false }];
  const anyBad = rl.some(r => r.bad);
  s += `<path d="M${L.fw[0]} ${L.fw[1] - 30}l24 9v18c0 14-10 25-24 28-14-3-24-14-24-28v-18z" fill="${anyBad ? 'var(--badbg)' : 'var(--okbg)'}" stroke="${anyBad ? 'var(--bad)' : 'var(--ok)'}" stroke-width="2"/>`;
  s += `<text x="${L.fw[0]}" y="${L.fw[1] - 40}" text-anchor="middle" class="mapt">${esc(P.fwShort)}</text>`;
  const ry = narrow ? L.fw[1] - 8 : L.fw[1] + 46; const rx = narrow ? L.fw[0] + 34 : L.fw[0];
  rl.forEach((r, i) => { s += `<text x="${rx}" y="${ry + i * 16}" text-anchor="${narrow ? 'start' : 'middle'}" class="mapm" style="fill:${r.bad ? 'var(--bad)' : 'var(--ink)'}">${esc(r.t)}</text>`; });
  // secure admin path
  if (secOn) s += `<rect x="${L.sec[0] - 52}" y="${L.sec[1] - 15}" width="104" height="30" rx="8" fill="var(--card)" stroke="var(--brand2)"/>${sIcon('lock', L.sec[0] - 36, L.sec[1], 16, 'var(--brand2)')}<text x="${L.sec[0] + 8}" y="${L.sec[1] + 4}" text-anchor="middle" class="maps" style="font-size:11.5px;fill:var(--ink)">${esc({ azure: 'Bastion', gcp: 'IAP', aws: 'Session Mgr' }[M.prov])}</text>`;
  // the VM card
  const stC = STATE_COL[M.state] || 'var(--ok)'; const stT = STATE_TXT[M.state] || 'Running';
  s += `<rect x="${vmL}" y="${vmT}" width="${cw}" height="${ch}" rx="12" fill="var(--card)" stroke="${live ? 'var(--brand)' : 'var(--line)'}" stroke-width="2" ${live ? '' : 'stroke-dasharray="6 5" opacity=".6"'}/>`;
  s += sIcon(M.gpu ? 'aitrain' : 'server', vmL + 22, vmT + 22, 22, 'var(--brand2)');
  const fit = (t, px) => { const n = Math.floor((cw - px - 10) / 6.6); return t.length > n ? t.slice(0, Math.max(4, n - 1)) + '…' : t; };
  const cpu = z ? (z.shared ? z.vcpu + ' shared vCPU' : z.vcpu + ' vCPU') + ', ' + z.ram + ' GB RAM' : '';
  let ly = vmT + 22;
  s += `<text x="${vmL + 40}" y="${ly}" class="mapt">${esc(fit(M.name, 40))}</text>`;
  s += `<text x="${vmL + 40}" y="${ly += 18}" class="mapm">${esc(fit(M.size + ', ' + (M.os === 'windows' ? 'Windows' : 'Linux'), 40))}</text>`;
  s += `<text x="${vmL + 12}" y="${ly += 20}" class="maps">${esc(fit(cpu, 12))}</text>`;
  if (gpuLine) s += `<text x="${vmL + 12}" y="${ly += 18}" class="maps">${esc(fit(gpuLine, 12))}</text>`;
  s += `<circle cx="${vmL + 17}" cy="${(ly += 20) - 4}" r="4.5" fill="${stC}"/><text x="${vmL + 27}" y="${ly}" class="maps" style="fill:var(--ink)"><tspan style="font-weight:600;fill:${stC}">${stT}</tspan>${M.cost && live ? esc(fit(', ' + M.cost, 27 + stT.length * 6.6)) : ''}</text>`;
  // public IP label
  const ipCol = M.publicIp ? 'var(--ink)' : 'var(--mute)';
  if (!narrow) s += `<text x="${vmL}" y="${vmT - 10}" class="mapm" style="fill:${ipCol}">${esc(M.ip)}</text>`;
  else s += `<text x="${L.reg[2] - 12}" y="${L.reg[1] + 20}" text-anchor="end" class="mapm" style="fill:${ipCol}">${esc(M.ip)}</text>`;
  // disk
  s += line([L.vm[0], vmT + ch], [L.disk[0], L.disk[1] - 15]);
  s += sIcon('disk', L.disk[0], L.disk[1], 28, 'var(--mute)') + `<text x="${L.disk[0] + 22}" y="${L.disk[1] + 5}" class="maps">${esc(M.disk)}</text>`;
  s += `<g id="${fig.id}pk"></g>`;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = s;
  L.narrow = narrow;
  return L;
}
function mapTest(id, kind) {
  const M = MAPS[id]; if (!M || !M.L) return; const m = M.model; const L = M.L; const P = PROV[m.prov];
  const g = document.getElementById(id + 'pk'); const v = document.getElementById(id + 'V');
  const port = kind === 'web' ? 443 : m.adminPort; const proto = kind === 'web' ? 'HTTPS' : (m.os === 'windows' ? 'RDP' : 'SSH');
  const alive = m.state === 'running' || m.state === 'plan';
  let ok, text, good;
  if (!alive) { ok = false; good = false; text = m.state === 'deleted' ? 'Nothing to reach: the VM was deleted.' : 'The VM is stopped, so nothing answers.'; }
  else if (kind === 'secure') { ok = true; good = true; text = proto + ' through ' + P.secure + ': no public port is needed, and every sign-in is checked against your cloud identity.'; }
  else if (!m.publicIp) { ok = false; good = kind !== 'you' && kind !== 'web'; text = 'No public IP, so nothing on the internet can reach it directly.' + (kind === 'you' ? ' Use ' + P.secure + ' instead.' : kind === 'web' ? ' A website needs a public IP or a load balancer.' : ' That is the point.'); }
  else {
    const allowed = m.rules.some(r => r.port === port && (r.from === 'any' || (kind === 'you' && r.from === 'myip')));
    ok = allowed;
    if (kind === 'any') { good = !allowed; text = allowed ? proto + ' port ' + port + ' is open to everyone. Bots start guessing passwords within minutes.' : 'Blocked at the ' + P.fwShort + '. Only the sources you listed get through.'; }
    else if (kind === 'web') { good = allowed; text = allowed ? 'Visitors reach the site on port 443.' : 'Visitors are blocked: port 443 is not open.'; }
    else { good = allowed; text = allowed ? proto + ' from your IP (' + MYIP + ') is allowed.' : 'Your ' + proto + ' is blocked: no rule allows port ' + port + ' from your IP.' + (m.access === 'secure' ? ' Use ' + P.secure + '.' : ''); }
  }
  const from = kind === 'any' || kind === 'web' ? L.vis : L.you;
  const pts = kind === 'secure' ? (L.narrow ? [L.you, L.sec, L.secIn] : [L.you, L.net, L.sec, L.secIn]) : (ok ? [from, L.net, L.fw, L.vmEdge] : [from, L.net, L.fw]);
  const finish = () => {
    if (g) g.innerHTML = !ok && kind !== 'secure' && alive ? `<g stroke="var(--bad)" stroke-width="4" stroke-linecap="round"><line x1="${L.fw[0] - 9}" y1="${L.fw[1] - 9}" x2="${L.fw[0] + 9}" y2="${L.fw[1] + 9}"/><line x1="${L.fw[0] + 9}" y1="${L.fw[1] - 9}" x2="${L.fw[0] - 9}" y2="${L.fw[1] + 9}"/></g>` : '';
    if (v) { v.hidden = false; v.className = 'verdict ' + (good ? 'allowed' : 'blocked'); v.innerHTML = `<b>${ok ? (good ? 'Allowed' : 'Exposed') : 'Blocked'}</b><span>${esc(text)}</span>`; }
  };
  let reduce = false; try { reduce = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { }
  if (!g || reduce) { finish(); return; }
  const segs = []; let tot = 0; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(d); tot += d; }
  const dur = 1300; const t0 = performance.now();
  g.innerHTML = '<circle class="packet" r="8"/>'; const c = g.firstChild;
  const step = now => {
    if (!c.isConnected) return;
    const f = Math.min(1, (now - t0) / dur); let d = f * tot, i = 0;
    while (i < segs.length - 1 && d > segs[i]) { d -= segs[i]; i++; }
    const a = pts[i], b = pts[i + 1], k = segs[i] ? Math.min(1, d / segs[i]) : 1;
    c.setAttribute('cx', a[0] + (b[0] - a[0]) * k); c.setAttribute('cy', a[1] + (b[1] - a[1]) * k);
    if (f < 1) requestAnimationFrame(step); else finish();
  };
  requestAnimationFrame(step);
}

// ================= PORTAL LAB =================
const SECS = {
  azure: [['basics', 'Basics'], ['disks', 'Disks'], ['net', 'Networking'], ['mgmt', 'Management'], ['mon', 'Monitoring'], ['adv', 'Advanced'], ['tags', 'Tags'], ['review', 'Review + create']],
  gcp: [['machine', 'Machine configuration'], ['os', 'OS and storage'], ['data', 'Data protection'], ['net', 'Networking'], ['sec', 'Security'], ['adv', 'Advanced'], ['sched', 'Instance schedule'], ['review', 'Review and create']],
  aws: [['name', 'Name and tags'], ['ami', 'Application and OS image'], ['type', 'Instance type'], ['key', 'Key pair'], ['net', 'Network settings'], ['store', 'Configure storage'], ['adv', 'Advanced details'], ['after', 'After launch'], ['review', 'Summary']]
};
const CRUMB = { azure: 'Home > Virtual machines > Create a virtual machine', gcp: 'Compute Engine > VM instances > Create an instance', aws: 'EC2 > Instances > Launch an instance' };
const sizeOpts = (p, filter) => Object.values(SZ).filter(z => z.p === p && (!filter || filter(z))).map(z => [z.sku, z.label + ': ' + specLine(z) + ', ' + money(z.hr, 1) + '/h']);
const TZ_AZ = [['UTC', '(UTC) Coordinated Universal Time'], ['GMT Standard Time', '(UTC+00:00) Dublin, Edinburgh, Lisbon, London'], ['Eastern Standard Time', '(UTC-05:00) Eastern Time (US & Canada)'], ['Central Standard Time', '(UTC-06:00) Central Time (US & Canada)'], ['Pacific Standard Time', '(UTC-08:00) Pacific Time (US & Canada)']];
const TZ_IANA = ['UTC', 'Europe/London', 'America/New_York', 'America/Chicago', 'America/Los_Angeles'];
// Azure region names as error messages print them (UKSouth, EastUS).
const AZ_API = { uksouth: 'UKSouth', ukwest: 'UKWest', eastus: 'EastUS', eastus2: 'EastUS2', centralus: 'CentralUS', westus2: 'WestUS2', westeurope: 'WestEurope', northeurope: 'NorthEurope' };
const azApi = r => AZ_API[r] || r;
function portalDefaults(p) {
  if (p === 'azure') return { rg: '', name: '', region: 'eastus', avail: 'none', sec: 'tl', image: 'ubuntu', spot: false, size: 'Standard_D2s_v5', auth: 'ssh', user: 'azureuser', keyName: '', wuser: '', wpass: '', inb: 'selected', ports: ['22'], ahb: false,
    osSize: 'default', osType: 'premium', delDisk: true, pip: 'new', nsg: 'basic', rules: [{ port: 22, from: 'any' }], delPip: false, entra: false, autoOn: false, autoTime: '19:00', autoTz: 'UTC', backup: false, boot: 'managed', ext: [], cinit: '', tags: [] };
  if (p === 'gcp') return { name: 'instance-20261204-140512', region: 'us-central1', zone: 'us-central1-a', fam: 'general', mtype: 'e2-medium', vws: false, osimg: 'debian12', dtype: 'balanced', dsize: 10, backup: 'none', http: false, https: false, extip: 'ephemeral',
    delDefSsh: false, delDefRdp: false, iap: false, myipRule: false, ops: true, shielded: false, sa: 'default', scopes: 'default', oslogin: false, prov: 'standard', onterm: 'stop', tlimit: false, thours: 12, maint: 'migrate', sched: false, sStart: '08:00', sStop: '19:00', sTz: 'UTC', labels: [] };
  return { name: '', tags: [], ami: 'al2023', itype: 't3.micro', kp: '', kpType: 'rsa', kpFormat: 'pem', subnet: 'nopref', autoip: 'enable', sg: 'create', sshOn: true, sshFrom: 'anywhere', https: false, http: false, vsize: 8, vtype: 'gp3', enc: false,
    spot: false, iam: '', shut: 'stop', term: 'disable', imds: 'v2', userdata: 'none', stopSched: 'none', stopTime: '19:00', backup: false };
}
function recForm(p) {
  const w = want(p); const o = curObj(); const tg = [['project', o.short], ['owner', 'lab-user']];
  if (p === 'azure') {
    const rules = []; if (w.publicIp && w.access === 'myip') rules.push({ port: w.adminPort, from: 'myip' }); if (w.web) { rules.push({ port: 443, from: 'any' }); rules.push({ port: 80, from: 'any' }); }
    return { rg: 'rg-' + w.name + '-' + CTRY().rg, name: w.name, region: PROV.azure.region, avail: 'none', sec: 'tl', image: w.os === 'windows' ? 'win2022' : w.gpu ? 'ubuntu2204' : 'ubuntu', spot: w.spot, size: w.size, auth: 'ssh', user: 'azureuser', keyName: w.name + '_key', wuser: 'azureadmin', wpass: 'Lab-Demo-Pass-2026!', inb: 'none', ports: [], ahb: S.plan.ahb,
      osSize: String(w.diskGB), osType: w.diskType === 'fast' ? 'premium' : 'standardssd', delDisk: true, pip: w.publicIp ? 'new' : 'none', nsg: 'advanced', rules, delPip: true, entra: false, autoOn: w.autoStop, autoTime: '19:00', autoTz: CTRY().azTz, backup: w.backup, boot: 'managed', ext: w.gpu ? ['nvidia'] : [], cinit: '', tags: tg };
  }
  if (p === 'gcp') return { name: w.name, region: PROV.gcp.region, zone: PROV.gcp.zone, fam: w.gpu ? 'gpu' : 'general', mtype: w.size, vws: w.gpu && w.os === 'windows', osimg: w.os === 'windows' ? 'win2022' : (w.image === 'dl' ? 'dlvm' : 'ubuntu2404'), dtype: w.diskType === 'fast' ? 'balanced' : 'standard', dsize: Math.max(w.diskGB, w.os === 'windows' ? 50 : 10), backup: w.backup ? 'snapshot' : 'none',
    http: w.web, https: w.web, extip: w.publicIp ? (w.web ? 'static' : 'ephemeral') : 'none', delDefSsh: true, delDefRdp: true, iap: w.access === 'secure', myipRule: w.access === 'myip', ops: true, shielded: false, sa: 'default', scopes: 'default', oslogin: w.os === 'linux', prov: w.spot ? 'spot' : 'standard', onterm: 'stop',
    tlimit: S.plan.sched === 'burst', thours: 12, maint: w.gpu ? 'terminate' : 'migrate', sched: w.autoStop && S.plan.sched !== 'burst', sStart: '08:00', sStop: '19:00', sTz: CTRY().tz, labels: tg };
  return { name: w.name, tags: tg, ami: w.os === 'windows' ? 'win2022' : (w.image === 'dl' ? 'dlami' : 'ubuntu2404'), itype: w.size, kp: 'new', kpType: 'rsa', kpFormat: 'pem', subnet: 'nopref', autoip: w.publicIp ? 'enable' : 'disable', sg: 'create', sshOn: w.publicIp && w.access === 'myip', sshFrom: 'myip', https: w.web, http: w.web,
    vsize: Math.max(w.diskGB, w.image === 'dl' ? 75 : 8), vtype: 'gp3', enc: true, spot: w.spot, iam: w.access === 'secure' || !w.publicIp ? 'ssm' : '', shut: 'stop', term: w.backup ? 'enable' : 'disable', imds: 'v2', userdata: w.os === 'windows' && w.gpu ? 'grid' : 'none', stopSched: w.autoStop ? (S.plan.sched === 'burst' ? 'alarm' : 'scheduler') : 'none', stopTime: '19:00', backup: w.backup };
}
const pForm = p => { if (!S.portal.forms[p]) S.portal.forms[p] = portalDefaults(p); return S.portal.forms[p]; };
const tagObj = arr => { const o = {}; (arr || []).forEach(([k, v]) => { if (k && v) o[k] = v; }); return o; };
function formToDep(p, f) {
  if (p === 'azure') {
    const win = f.image.indexOf('win') === 0; let rules = [];
    if (f.nsg === 'basic' && f.inb === 'selected') rules = f.ports.map(x => ({ port: +x, from: 'any' }));
    if (f.nsg === 'advanced') rules = f.rules.filter(r => r.port).map(r => ({ port: +r.port, from: r.from }));
    const pub = f.pip !== 'none'; if (!pub) rules = [];
    const admin = rules.filter(r => r.port === 22 || r.port === 3389);
    return { prov: p, name: f.name, rg: f.rg, region: f.region, size: f.size, os: win ? 'windows' : 'linux', image: f.image === 'nvidia' ? 'dl' : win ? 'win' : 'ubuntu', diskGB: f.osSize === 'default' ? (win ? 127 : 30) : +f.osSize, diskType: f.osType === 'premium' ? 'fast' : 'budget',
      publicIp: pub, rules, access: admin.length ? (admin.some(r => r.from === 'any') ? 'any' : 'myip') : 'secure', autoStop: !!f.autoOn, spot: !!f.spot, gpuDriver: f.image === 'nvidia' || f.ext.includes('nvidia'), backup: !!f.backup, tags: tagObj(f.tags), ahb: !!f.ahb, orphans: (!f.delDisk ? ['OS disk'] : []).concat(pub && !f.delPip ? ['public IP'] : []) };
  }
  if (p === 'gcp') {
    const win = f.osimg.indexOf('win') === 0; const adm = win ? 3389 : 22; const rules = [];
    if (!f.delDefSsh) rules.push({ port: 22, from: 'any' }); if (!f.delDefRdp) rules.push({ port: 3389, from: 'any' });
    if (f.iap) rules.push({ port: adm, from: 'iap' }); if (f.myipRule) rules.push({ port: adm, from: 'myip' });
    if (f.http) rules.push({ port: 80, from: 'any' }); if (f.https) rules.push({ port: 443, from: 'any' });
    const pub = f.extip !== 'none'; const ar = rules.filter(r => r.port === adm || r.port === 22 || r.port === 3389);
    return { prov: p, name: f.name, region: f.region, zone: f.zone, size: f.mtype, os: win ? 'windows' : 'linux', image: f.osimg === 'dlvm' ? 'dl' : win ? 'win' : 'ubuntu', diskGB: +f.dsize, diskType: f.dtype === 'standard' ? 'budget' : 'fast', publicIp: pub,
      rules: pub ? rules : rules.filter(r => r.from === 'iap'), access: ar.some(r => r.from === 'any') && pub ? 'any' : f.iap ? 'secure' : f.myipRule && pub ? 'myip' : 'none', autoStop: !!(f.sched || f.tlimit), spot: f.prov === 'spot', gpuDriver: f.osimg === 'dlvm' || (win && f.vws), backup: f.backup !== 'none', tags: tagObj(f.labels), orphans: f.extip === 'static' ? ['static IP'] : [] };
  }
  const win = f.ami.indexOf('win') === 0; const adm = win ? 3389 : 22; const rules = [];
  if (f.sshOn) rules.push({ port: adm, from: f.sshFrom === 'anywhere' ? 'any' : 'myip' }); if (f.https) rules.push({ port: 443, from: 'any' }); if (f.http) rules.push({ port: 80, from: 'any' });
  const pub = f.autoip === 'enable';
  return { prov: p, name: f.name, region: PROV.aws.region, size: f.itype, os: win ? 'windows' : 'linux', image: f.ami === 'dlami' ? 'dl' : win ? 'win' : 'ubuntu', diskGB: +f.vsize, diskType: 'fast', publicIp: pub, rules: pub ? rules : [],
    access: f.sshOn && pub ? (f.sshFrom === 'anywhere' ? 'any' : 'myip') : (f.iam === 'ssm' ? 'secure' : 'none'), autoStop: f.stopSched !== 'none', spot: !!f.spot, gpuDriver: f.ami === 'dlami' || f.ami === 'winrtx' || f.userdata === 'grid', backup: !!f.backup,
    tags: tagObj(f.tags.filter(t => t[0] !== 'Name')), orphans: [] };
}
// Checks that the real console would show (blocking errors and warnings)
function validate(p, f) {
  const v = []; const bad = (k, m) => v.push({ f: k, lvl: 'bad', msg: m }); const warn = (k, m) => v.push({ f: k, lvl: 'warn', msg: m });
  if (p === 'azure') {
    const win = f.image.indexOf('win') === 0; const z = SZ['azure:' + f.size];
    if (!f.rg) bad('rg', 'Resource group is required. Choose Create new.');
    if (!f.name) bad('name', 'Virtual machine name is required.'); else if (!/^[a-zA-Z0-9][a-zA-Z0-9-]*$/.test(f.name)) bad('name', 'Use letters, numbers and hyphens only.'); else if (win && f.name.length > 15) bad('name', 'Windows computer names can be at most 15 characters.');
    if (!win && f.auth === 'ssh' && !f.keyName) bad('keyName', 'Key pair name is required.');
    if (win) { if (!f.wuser) bad('wuser', 'Username is required.'); else if (['admin', 'administrator', 'root', 'guest', 'user', 'test', 'user1'].includes(f.wuser.toLowerCase())) bad('wuser', 'This username is reserved. Choose another.');
      const pw = f.wpass || ''; const cls = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter(r => r.test(pw)).length; if (pw.length < 12 || cls < 3) bad('wpass', 'Use 12 to 123 characters with three of: lower case, upper case, a number and a symbol.'); }
    if (win && z && z.ram < 2) bad('size', 'This size has less memory than Windows Server needs (2 GB).');
    if (f.image === 'nvidia' && z && !z.gpu) bad('image', 'The NVIDIA image needs a GPU size.');
    if (f.ext.includes('nvidia') && z && !z.gpu) warn('ext', 'The NVIDIA driver extension needs a GPU size.');
    if (f.nsg === 'basic' && f.inb === 'selected' && f.ports.some(x => x === '22' || x === '3389')) warn('inb', 'This will allow all IP addresses to access your virtual machine. This is only recommended for testing.');
  }
  if (p === 'gcp') {
    const win = f.osimg.indexOf('win') === 0; const z = SZ['gcp:' + f.mtype];
    if (!f.name) bad('name', 'Name is required.'); else if (!/^[a-z]([-a-z0-9]{0,61}[a-z0-9])?$/.test(f.name)) bad('name', 'Use lower-case letters, numbers and hyphens, starting with a letter.');
    if (win && z && z.ram < 2) bad('mtype', 'Windows needs a machine type with at least 2 GB of memory.');
    if (win && +f.dsize < 50) bad('dsize', 'Windows images need a boot disk of at least 50 GB.');
    if (f.osimg === 'dlvm' && z && !z.gpu) warn('osimg', 'Deep Learning VM images are built for GPU machine types.');
    if (!f.delDefSsh || !f.delDefRdp) warn('fw', 'The default network allows SSH and RDP from 0.0.0.0/0 to every VM in it.');
  }
  if (p === 'aws') {
    const win = f.ami.indexOf('win') === 0; const z = SZ['aws:' + f.itype];
    if (!f.kp) bad('kp', 'Key pair name is required. Create one, or proceed without a key pair.');
    if (f.kp === 'new' && f.kpType === 'ed25519' && win) bad('kpType', 'ED25519 key pairs are not supported for Windows instances.');
    if (win && z && z.ram < 2) bad('itype', 'Windows needs an instance type with at least 2 GiB of memory.');
    const min = f.ami === 'dlami' ? 75 : win ? 30 : 8; if (+f.vsize < min) bad('vsize', 'This AMI needs a root volume of at least ' + min + ' GiB.');
    if (f.ami === 'dlami' && z && !z.gpu) warn('ami', 'The Deep Learning AMI is built for GPU instance types.');
    if (f.ami === 'winrtx') warn('ami', 'AWS Marketplace image: an extra hourly software charge applies.');
    if (f.sshOn && f.sshFrom === 'anywhere') warn('sshOn', 'Rules with source of 0.0.0.0/0 allow all IP addresses to access your instance. We recommend setting security group rules to allow access from known IP addresses only.');
  }
  return v;
}
// Which review item belongs to which field, per cloud
const CHK2F = {
  azure: { region: 'region', size: 'size', os: 'image', winram: 'size', driver: 'ext', admin: 'rules', web: 'rules', reach: 'rules', pip: 'pip', stop: 'autoOn', spot: 'spot', disk: 'osSize', backup: 'backup', tags: 'tags' },
  gcp: { region: 'region', size: 'mtype', os: 'osimg', winram: 'mtype', driver: 'osimg', admin: 'fw', web: 'http', reach: 'fw', pip: 'extip', stop: 'sched', spot: 'prov', disk: 'dsize', backup: 'backup', tags: 'labels' },
  aws: { region: 'region', size: 'itype', os: 'ami', winram: 'itype', driver: 'ami', admin: 'sshOn', web: 'https', reach: 'sshOn', pip: 'autoip', stop: 'stopSched', spot: 'spot', disk: 'vsize', backup: 'backup', tags: 'tags' }
};
const F2SEC = {
  azure: { rg: 'basics', name: 'basics', region: 'basics', image: 'basics', spot: 'basics', size: 'basics', keyName: 'basics', wuser: 'basics', wpass: 'basics', inb: 'basics', osSize: 'disks', pip: 'net', nsg: 'net', rules: 'net', autoOn: 'mgmt', backup: 'mgmt', ext: 'adv', tags: 'tags' },
  gcp: { name: 'machine', region: 'machine', mtype: 'machine', labels: 'machine', osimg: 'os', dsize: 'os', backup: 'data', fw: 'net', http: 'net', https: 'net', extip: 'net', prov: 'adv', sched: 'sched' },
  aws: { name: 'name', tags: 'name', ami: 'ami', itype: 'type', kp: 'key', kpType: 'key', sshOn: 'net', https: 'net', http: 'net', autoip: 'net', vsize: 'store', spot: 'adv', stopSched: 'after', backup: 'after', region: 'net' }
};
function fieldIssues(p) {
  const f = pForm(p); const iss = {}; const add = (k, lvl, msg) => { if (!iss[k] || iss[k].lvl === 'warn') iss[k] = { lvl, msg }; };
  validate(p, f).forEach(x => add(x.f, x.lvl, x.msg));
  if (S.portal.checked) review(formToDep(p, f), want(p)).filter(x => !x.ok).forEach(x => {
    let k = CHK2F[p][x.k] || x.f;
    if (p === 'azure' && k === 'rules' && f.nsg !== 'advanced') k = f.inb === 'selected' && f.nsg === 'basic' ? 'inb' : 'nsg';
    if (k) add(k, x.lvl === 'bad' ? 'bad' : 'warn', x.text + (x.tip ? '. ' + x.tip : ''));
  });
  return iss;
}
// Field renderer
let ISS = null; // field issues for the render in progress
function fld(p, k, label, ctl, why) {
  const iss = (ISS || fieldIssues(p))[k]; const showWhy = S.portal.show[p + ':' + k];
  return `<div class="fld ${iss ? iss.lvl : ''}"><label for="pf-${k}">${label}</label><div class="ctl">${ctl}</div>
    <button class="b ghost sm" style="min-height:26px;padding:0 6px" data-a="pWhy" data-k="${k}" aria-label="Why: ${esc(label)}" title="Why?">?</button>
    ${iss ? `<div class="msg ${iss.lvl}">${esc(iss.msg)}</div>` : ''}${showWhy && why ? `<div class="why">${why}</div>` : ''}</div>`;
}
const sel = (k, v, opts) => `<select id="pf-${k}" data-f="${k}">${opts.map(([a, b]) => `<option value="${esc(a)}" ${String(v) === String(a) ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>`;
const txt = (k, v, ph, type) => `<input id="pf-${k}" type="${type || 'text'}" data-f="${k}" value="${esc(v)}" placeholder="${esc(ph || '')}" autocomplete="off">`;
const chk = (k, v, l) => `<label class="chk"><input id="pf-${k}" type="checkbox" data-f="${k}" ${v ? 'checked' : ''}> ${l}</label>`;
const rad = (k, v, opts) => `<div class="opts" role="radiogroup">${opts.map(([a, b]) => `<label><input type="radio" name="pf-${k}" data-f="${k}" value="${esc(a)}" ${String(v) === String(a) ? 'checked' : ''}> ${esc(b)}</label>`).join('')}</div>`;
const multi = (k, arr, opts) => `<div class="opts">${opts.map(([a, b]) => `<label><input type="checkbox" data-fm="${k}" value="${esc(a)}" ${arr.includes(a) ? 'checked' : ''}> ${esc(b)}</label>`).join('')}</div>`;
function tagEd(k, arr) {
  return `<div class="rules">${arr.map((t, i) => `<div class="rule"><input aria-label="Tag name" data-ft="${k}" data-i="${i}" data-j="0" value="${esc(t[0])}" placeholder="Name"><input aria-label="Tag value" data-ft="${k}" data-i="${i}" data-j="1" value="${esc(t[1])}" placeholder="Value"><button class="b sm" data-a="pDelRow" data-k="${k}" data-i="${i}">Remove</button></div>`).join('')}<div><button class="b sm" data-a="pAddRow" data-k="${k}">Add tag</button></div></div>`;
}
function ruleEd(k, arr) {
  return `<div class="rules">${arr.map((r, i) => `<div class="rule"><select aria-label="Port" data-fr="${k}" data-i="${i}" data-j="port">${[[22, 'SSH (22)'], [3389, 'RDP (3389)'], [80, 'HTTP (80)'], [443, 'HTTPS (443)']].map(([a, b]) => `<option value="${a}" ${+r.port === a ? 'selected' : ''}>${b}</option>`).join('')}</select><select aria-label="Source" data-fr="${k}" data-i="${i}" data-j="from">${[['any', 'Any'], ['myip', 'My IP address']].map(([a, b]) => `<option value="${a}" ${r.from === a ? 'selected' : ''}>${b}</option>`).join('')}</select><button class="b sm" data-a="pDelRule" data-k="${k}" data-i="${i}">Delete</button></div>`).join('')}<div><button class="b sm" data-a="pAddRule" data-k="${k}">Add an inbound rule</button></div></div>`;
}
function portalSection(p, sec) {
  const f = pForm(p); const w = want(p); const win = (p === 'azure' && f.image.indexOf('win') === 0) || (p === 'gcp' && f.osimg.indexOf('win') === 0) || (p === 'aws' && f.ami.indexOf('win') === 0);
  const G = (h, inner) => `<div class="grp"><h3>${h}</h3>${inner}</div>`;
  if (p === 'azure') {
    if (sec === 'basics') return G('Project details', fld(p, 'sub', 'Subscription', '<select id="pf-sub" disabled><option>Pay-As-You-Go (lab)</option></select>', 'Billing boundary. Most small firms have one subscription; larger ones split by environment.') +
      fld(p, 'rg', 'Resource group', txt('rg', f.rg, '(New) resource group name'), 'A folder for everything this VM needs. Delete the group and everything goes with it. Name it like rg-web-01-' + CTRY().rg + '.')) +
      G('Instance details', fld(p, 'name', 'Virtual machine name', txt('name', f.name, 'web-01'), 'Windows names are limited to 15 characters. Lower case with hyphens keeps it tidy.') +
        fld(p, 'region', 'Region', sel('region', f.region, [['eastus', '(US) East US'], ['eastus2', '(US) East US 2'], ['centralus', '(US) Central US'], ['westus2', '(US) West US 2'], ['uksouth', '(Europe) UK South'], ['ukwest', '(Europe) UK West'], ['westeurope', '(Europe) West Europe'], ['northeurope', '(Europe) North Europe']]), CTRY().regions.azure.why) +
        fld(p, 'avail', 'Availability options', sel('avail', f.avail, [['none', 'No infrastructure redundancy required'], ['zone', 'Availability zone'], ['set', 'Availability set']]), 'One VM cannot be highly available on its own. Zones matter when you run two or more copies.') +
        fld(p, 'sec', 'Security type', sel('sec', f.sec, [['tl', 'Trusted launch virtual machines'], ['std', 'Standard']]), 'Trusted launch adds Secure Boot and a virtual TPM. On Linux GPU VMs, untick Secure Boot under Configure security features so the NVIDIA driver can load.') +
        fld(p, 'image', 'Image', sel('image', f.image, [['ubuntu', 'Ubuntu Server 24.04 LTS - x64 Gen2'], ['ubuntu2204', 'Ubuntu Server 22.04 LTS - x64 Gen2'], ['win2022', 'Windows Server 2022 Datacenter: Azure Edition - x64 Gen2'], ['win2025', 'Windows Server 2025 Datacenter: Azure Edition - x64 Gen2'], ['nvidia', 'NVIDIA GPU-Optimized VMI (Ubuntu) - x64 Gen2']]), 'The starting point. For Linux GPUs, Ubuntu 22.04 plus the NVIDIA GPU driver extension (Advanced tab) is the most widely validated pairing; the NVIDIA image is the other option.') +
        fld(p, 'spot', 'Run with Azure Spot discount', chk('spot', f.spot, 'Use spare capacity at a discount; Azure can evict it'), 'Spot is great for labs and batch jobs. Never for websites, desktops or business apps.') +
        fld(p, 'size', 'Size', sel('size', f.size, sizeOpts('azure')), 'The plan suggests ' + w.z.label + '. Prices shown are for ' + PROV.azure.regionName + ', Linux.')) +
      (!win ? G('Administrator account', fld(p, 'auth', 'Authentication type', rad('auth', f.auth, [['ssh', 'SSH public key'], ['password', 'Password']]), 'SSH keys cannot be guessed. Passwords on Linux invite brute force.') +
        fld(p, 'user', 'Username', txt('user', f.user)) + (f.auth === 'ssh' ? fld(p, 'keyName', 'Key pair name', txt('keyName', f.keyName, 'web-01_key'), 'Azure generates the key and you download the private key once. Keep it safe.') : ''))
        : G('Administrator account', fld(p, 'wuser', 'Username', txt('wuser', f.wuser, 'azureadmin'), 'Azure blocks common names such as admin and administrator.') + fld(p, 'wpass', 'Password', txt('wpass', f.wpass, '12+ characters', 'password'), 'At least 12 characters with a mix of cases, numbers and symbols. Store it in your password manager.'))) +
      G('Inbound port rules', fld(p, 'inb', 'Public inbound ports', rad('inb', f.inb, [['none', 'None'], ['selected', 'Allow selected ports']]), 'Choose None here and add precise rules on the Networking tab, or connect with Bastion.') + (f.inb === 'selected' ? fld(p, 'ports', 'Select inbound ports', multi('ports', f.ports, [['22', 'SSH (22)'], ['3389', 'RDP (3389)'], ['80', 'HTTP (80)'], ['443', 'HTTPS (443)']]), 'Ports chosen here are open to every IP address on the internet.') : '')) +
      (win ? G('Licensing', fld(p, 'ahb', 'Use existing Windows Server licence', chk('ahb', f.ahb, 'Azure Hybrid Benefit'), 'Only tick this if you own Windows Server licences with Software Assurance. It removes the Windows charge.')) : '');
    if (sec === 'disks') return G('OS disk', fld(p, 'osSize', 'OS disk size', sel('osSize', f.osSize, [['default', 'Image default (' + (win ? '127' : '30') + ' GiB)'], ['30', '30 GiB'], ['64', '64 GiB'], ['128', '128 GiB'], ['256', '256 GiB'], ['500', '500 GiB'], ['1024', '1 TiB'], ['2048', '2 TiB']]), 'Azure bills by tier: the size rounds up to the next tier (P10 is 128 GiB, P15 is 256 GiB).') +
      fld(p, 'osType', 'OS disk type', sel('osType', f.osType, [['premium', 'Premium SSD (locally-redundant storage)'], ['standardssd', 'Standard SSD (locally-redundant storage)'], ['hdd', 'Standard HDD (locally-redundant storage)']]), 'Premium for production, Standard SSD for labs. HDD is slow for an OS disk.') +
      fld(p, 'delDisk', 'Delete with VM', chk('delDisk', f.delDisk, 'Delete the OS disk when the VM is deleted'), 'Leave this on, or a forgotten disk keeps billing after the VM is gone.'));
    if (sec === 'net') return G('Network interface', fld(p, 'vnet', 'Virtual network', '<span class="mono">(new) ' + esc((f.name || 'vm') + '-vnet') + '</span>', 'Created for you with subnet default (10.0.0.0/24).') +
      fld(p, 'pip', 'Public IP', sel('pip', f.pip, [['new', '(new) ' + (f.name || 'vm') + '-ip'], ['none', 'None']]), w.publicIp ? 'This VM needs a public IP.' : 'This plan keeps the VM private: no public IP, and admins use Bastion. Without a public IP the VM also has no internet access for updates unless you add a NAT gateway (about $33 a month), which is why many small firms keep an outbound-only public IP with no inbound rules.') +
      fld(p, 'nsg', 'NIC network security group', rad('nsg', f.nsg, [['none', 'None'], ['basic', 'Basic'], ['advanced', 'Advanced']]), 'Advanced lets you write your own rules, such as SSH from My IP address only.') +
      (f.nsg === 'advanced' ? fld(p, 'rules', 'Inbound rules', ruleEd('rules', f.rules), 'Source "My IP address" limits a rule to the IP you are browsing from.') : '') +
      fld(p, 'delPip', 'Delete public IP and NIC when VM is deleted', chk('delPip', f.delPip, 'Delete public IP and NIC with the VM'), 'Off by default in the portal. A left-over Standard public IP costs about $3.65 a month.'));
    if (sec === 'mgmt') return G('Identity', fld(p, 'entra', 'Microsoft Entra ID', chk('entra', f.entra, 'Login with Microsoft Entra ID'), 'Lets staff sign in with their work accounts and MFA instead of a local admin.')) +
      G('Auto-shutdown', fld(p, 'autoOn', 'Enable auto-shutdown', chk('autoOn', f.autoOn, 'Shut down (deallocate) every day'), w.autoStop ? 'The plan does not run 24/7, so switch this on.' : 'Leave off for always-on services.') +
        (f.autoOn ? fld(p, 'autoTime', 'Shutdown time', txt('autoTime', f.autoTime, '19:00', 'time')) + fld(p, 'autoTz', 'Time zone', sel('autoTz', f.autoTz, TZ_AZ), CTRY().azTzWhy) : '')) +
      G('Backup', fld(p, 'backup', 'Enable backup', chk('backup', f.backup, 'Back up with Azure Backup (daily policy)'), w.backup ? 'Business data needs backups from day one.' : 'Optional for this plan.'));
    if (sec === 'mon') return G('Diagnostics', fld(p, 'boot', 'Boot diagnostics', rad('boot', f.boot, [['managed', 'Enable with managed storage account (recommended)'], ['off', 'Disable']]), 'Gives you a screenshot and serial log when a VM will not boot.'));
    if (sec === 'adv') return G('Extensions', fld(p, 'ext', 'Extensions', multi('ext', f.ext, [['nvidia', 'NVIDIA GPU Driver Extension'], ['aad', 'Microsoft Entra login extension']]), w.gpu ? 'GPU sizes need the NVIDIA driver. On NV-series it also brings the GRID licence for design apps.' : 'Not needed for this plan.')) +
      G('Custom data and cloud-init', fld(p, 'cinit', 'Custom data', `<textarea id="pf-cinit" data-f="cinit" rows="3" placeholder="#cloud-config">${esc(f.cinit)}</textarea>`, 'A cloud-init script runs on first boot, for example to install nginx.'));
    if (sec === 'tags') return G('Tags', fld(p, 'tags', 'Tags', tagEd('tags', f.tags), 'Add project and owner at least. Cost reports group by tag.'));
  }
  if (p === 'gcp') {
    const z = SZ['gcp:' + f.mtype];
    if (sec === 'machine') return G('Name and location', fld(p, 'name', 'Name', txt('name', f.name), 'Lower case letters, numbers and hyphens.') +
      fld(p, 'region', 'Region', sel('region', f.region, [['us-central1', 'us-central1 (Iowa)'], ['us-east1', 'us-east1 (South Carolina)'], ['us-west1', 'us-west1 (Oregon)'], ['europe-west2', 'europe-west2 (London)'], ['europe-west1', 'europe-west1 (Belgium)'], ['europe-west4', 'europe-west4 (Netherlands)']]), CTRY().regions.gcp.why) +
      fld(p, 'zone', 'Zone', sel('zone', f.zone, ['a', 'b', 'c'].map(x => [f.region + '-' + x, f.region + '-' + x])), 'Each zone is a separate data centre.') +
      fld(p, 'labels', 'Labels', tagEd('labels', f.labels), 'Google calls tags "labels". Add project and owner for cost reports.')) +
      G('Machine configuration', fld(p, 'fam', 'Machine family', rad('fam', f.fam, [['general', 'General purpose'], ['gpu', 'GPUs']]), 'GPU machine types (G2, A2, A3) come with their GPUs attached.') +
        fld(p, 'mtype', 'Machine type', sel('mtype', f.mtype, sizeOpts('gcp', x => (f.fam === 'gpu') === !!x.gpu)), 'The plan suggests ' + w.z.label + '. N2 types get an automatic discount when they run most of the month.') +
        (z && z.gpu && /^g2/.test(f.mtype) ? fld(p, 'vws', 'Virtual Workstation', chk('vws', f.vws, 'Enable Virtual Workstation (NVIDIA GRID)'), 'Needed for pro graphics drivers on Windows design workstations. Charged per GPU-hour on top.') : ''));
    if (sec === 'os') return G('Boot disk', fld(p, 'osimg', 'Operating system and version', sel('osimg', f.osimg, [['debian12', 'Debian GNU/Linux 12 (bookworm)'], ['ubuntu2404', 'Ubuntu 24.04 LTS (x86/64)'], ['win2022', 'Windows Server 2022 Datacenter'], ['win2025', 'Windows Server 2025 Datacenter'], ['dlvm', 'Deep Learning VM with CUDA 12.9 (Ubuntu 24.04, NVIDIA driver 580)']]), 'For AI work, the Deep Learning VM image has the NVIDIA driver and CUDA ready.') +
      fld(p, 'dtype', 'Boot disk type', sel('dtype', f.dtype, [['balanced', 'Balanced persistent disk'], ['ssd', 'SSD persistent disk'], ['standard', 'Standard persistent disk']]), 'Balanced suits most VMs. Standard is a cheap hard disk.') +
      fld(p, 'dsize', 'Size (GB)', txt('dsize', f.dsize, '10', 'number'), 'Linux images start at 10 GB, Windows at 50 GB.'));
    if (sec === 'data') return G('Back up your data', fld(p, 'backup', 'Data protection', rad('backup', f.backup, [['none', 'No backups'], ['snapshot', 'Snapshot schedule (daily)'], ['plan', 'Backup plan (Backup and DR)']]), w.backup ? 'Business data needs a backup from day one.' : 'Optional for this plan.'));
    if (sec === 'net') return G('Firewall', fld(p, 'http', 'Allow HTTP traffic', chk('http', f.http, 'Allow HTTP traffic (port 80)')) + fld(p, 'https', 'Allow HTTPS traffic', chk('https', f.https, 'Allow HTTPS traffic (port 443)'), 'Ticking these adds network tags and firewall rules for ports 80 and 443 from anywhere.') +
      fld(p, 'fw', 'Default network rules', `${chk('delDefSsh', f.delDefSsh, 'Delete default-allow-ssh (0.0.0.0/0, tcp:22)')}${chk('delDefRdp', f.delDefRdp, 'Delete default-allow-rdp (0.0.0.0/0, tcp:3389)')}${chk('iap', f.iap, 'Allow admin through IAP only (35.235.240.0/20)')}${chk('myipRule', f.myipRule, 'Allow admin from my IP only')}`, 'The default network lets SSH and RDP in from anywhere. In the real console these rules live under VPC network > Firewall.')) +
      G('Network interface', fld(p, 'extip', 'External IPv4 address', sel('extip', f.extip, [['ephemeral', 'Ephemeral'], ['static', 'Reserve static external IP address'], ['none', 'None']]), 'Ephemeral changes on restart. Websites want static. Private servers want None (they then need Cloud NAT for updates).'));
    if (sec === 'sec') return G('Security', fld(p, 'shielded', 'Shielded VM', chk('shielded', f.shielded, 'Turn on Secure Boot'), 'Leave off for GPU VMs that load NVIDIA drivers you sign yourself.') +
      fld(p, 'sa', 'Service account', sel('sa', f.sa, [['default', 'Compute Engine default service account'], ['none', 'No service account']])) +
      fld(p, 'scopes', 'Access scopes', rad('scopes', f.scopes, [['default', 'Allow default access'], ['full', 'Allow full access to all Cloud APIs']]), 'Full access with the default service account gives the VM wide powers. Keep default.') +
      fld(p, 'oslogin', 'OS Login', chk('oslogin', f.oslogin, 'Enable OS Login (manage SSH access with IAM)'), 'Linux sign-in through Google identities instead of loose SSH keys.'));
    if (sec === 'adv') return G('Provisioning model', fld(p, 'prov', 'VM provisioning model', rad('prov', f.prov, [['standard', 'Standard'], ['spot', 'Spot']]), 'Spot is much cheaper and can be stopped with 30 seconds\' notice.') +
      (f.prov === 'spot' ? fld(p, 'onterm', 'On VM termination', sel('onterm', f.onterm, [['stop', 'Stop'], ['delete', 'Delete']]), 'Stop keeps the disk so you can resume.') : '') +
      fld(p, 'tlimit', 'Time limit', chk('tlimit', f.tlimit, 'Set a time limit for the VM') + (f.tlimit ? txt('thours', f.thours, '12', 'number') + '<small>hours, then stop</small>' : ''), 'A safety net for training runs: the VM stops itself after the limit.') +
      fld(p, 'maint', 'On host maintenance', sel('maint', f.maint, [['migrate', 'Migrate VM instance (recommended)'], ['terminate', 'Terminate VM instance']]), 'GPU machine types cannot live-migrate, so they must use Terminate.'));
    if (sec === 'sched') return `<p class="ghint">In the real console this is a separate page: VM instances > Instance schedules > Create schedule, then add the VM.</p>` + G('Instance schedule', fld(p, 'sched', 'Attach a schedule', chk('sched', f.sched, 'Start and stop this VM on a schedule'), w.autoStop ? 'The plan runs office hours, so add a schedule.' : 'Not needed for always-on services.') +
      (f.sched ? fld(p, 'sStart', 'Start time', txt('sStart', f.sStart, '08:00', 'time')) + fld(p, 'sStop', 'Stop time', txt('sStop', f.sStop, '19:00', 'time')) + fld(p, 'sTz', 'Time zone', sel('sTz', f.sTz, TZ_IANA.map(z => [z, z])), CTRY().tz + ' follows ' + CTRY().dst + '. UTC does not.') : ''));
  }
  if (p === 'aws') {
    if (sec === 'name') return G('Name and tags', fld(p, 'name', 'Name', txt('name', f.name, 'web-01'), 'Becomes the Name tag shown in the instance list.') + fld(p, 'tags', 'Additional tags', tagEd('tags', f.tags), 'Add project and owner for Cost Explorer.'));
    if (sec === 'ami') return G('Application and OS Images (Amazon Machine Image)', fld(p, 'ami', 'Amazon Machine Image (AMI)', sel('ami', f.ami, [['al2023', 'Amazon Linux 2023 AMI (Free tier eligible)'], ['ubuntu2404', 'Ubuntu Server 24.04 LTS (HVM), SSD Volume Type'], ['win2022', 'Microsoft Windows Server 2022 Base'], ['win2025', 'Microsoft Windows Server 2025 Base'], ['dlami', 'Deep Learning Base OSS Nvidia Driver GPU AMI (Ubuntu 24.04)'], ['winrtx', 'NVIDIA RTX Virtual Workstation - Windows Server 2022 (AWS Marketplace)']]), 'The Deep Learning AMI includes NVIDIA drivers. Windows design workstations need GRID drivers (see Advanced details) or the RTX Marketplace AMI.') + fld(p, 'arch', 'Architecture', '<span class="mono">64-bit (x86)</span>'));
    if (sec === 'type') return G('Instance type', fld(p, 'itype', 'Instance type', sel('itype', f.itype, sizeOpts('aws')), 'The plan suggests ' + w.z.label + '. Prices shown are On-Demand Linux in ' + PROV.aws.regionName + '.'));
    if (sec === 'key') return G('Key pair (login)', fld(p, 'kp', 'Key pair name', sel('kp', f.kp, [['', 'Select'], ['new', 'Create new key pair'], ['none', 'Proceed without a key pair (Not recommended)']]), 'For Windows, the key decrypts the Administrator password. For Linux, it is how you SSH in.') +
      (f.kp === 'new' ? fld(p, 'kpType', 'Key pair type', rad('kpType', f.kpType, [['rsa', 'RSA'], ['ed25519', 'ED25519']]), 'Windows only supports RSA.') + fld(p, 'kpFormat', 'Private key file format', rad('kpFormat', f.kpFormat, [['pem', '.pem (OpenSSH)'], ['ppk', '.ppk (PuTTY)']])) : ''));
    if (sec === 'net') return G('Network settings', fld(p, 'vpc', 'VPC', '<span class="mono">vpc-0a1b2c3d (default)</span>') + fld(p, 'region', 'Region', '<span class="mono">' + esc(PROV.aws.regionName) + '</span>', 'The console works in the region shown top right. Switch it to ' + CTRY().regions.aws.city + ' before you start.') +
      fld(p, 'subnet', 'Subnet', sel('subnet', f.subnet, [['nopref', 'No preference']].concat(CTRY().regions.aws.zones.map(z => [z.slice(-1), z])))) +
      fld(p, 'autoip', 'Auto-assign public IP', sel('autoip', f.autoip, [['enable', 'Enable'], ['disable', 'Disable']]), 'Public IPv4 addresses cost $0.005 an hour. With Disable, the instance has no internet route: Session Manager then needs VPC endpoints, and updates need a NAT gateway.')) +
      G('Firewall (security groups)', fld(p, 'sg', 'Security group', rad('sg', f.sg, [['create', 'Create security group'], ['existing', 'Select existing security group']])) +
        fld(p, 'sshOn', win ? 'Allow RDP traffic from' : 'Allow SSH traffic from', chk('sshOn', f.sshOn, win ? 'Allow RDP (3389)' : 'Allow SSH (22)') + (f.sshOn ? sel('sshFrom', f.sshFrom, [['anywhere', 'Anywhere 0.0.0.0/0'], ['myip', 'My IP']]) : ''), 'Untick it entirely if you use Session Manager. Otherwise choose My IP.') +
        fld(p, 'https', 'HTTPS', chk('https', f.https, 'Allow HTTPS traffic from the internet')) + fld(p, 'http', 'HTTP', chk('http', f.http, 'Allow HTTP traffic from the internet'), 'Only web servers need these.'));
    if (sec === 'store') return G('Configure storage', fld(p, 'vsize', 'Root volume size (GiB)', txt('vsize', f.vsize, '8', 'number'), 'Ubuntu defaults to 8 GiB, Windows to 30 GiB. The Deep Learning AMI needs about 75 GiB.') + fld(p, 'vtype', 'Volume type', sel('vtype', f.vtype, [['gp3', 'gp3'], ['gp2', 'gp2'], ['io2', 'io2']]), 'gp3 is cheaper than gp2 and lets you set performance separately.') + fld(p, 'enc', 'Encrypted', chk('enc', f.enc, 'Encrypt this volume'), 'No extra cost. Turn on EBS encryption by default for the whole account.'));
    if (sec === 'adv') return G('Advanced details', fld(p, 'spot', 'Purchasing option', chk('spot', f.spot, 'Spot instances'), 'Up to 90% cheaper, with 2 minutes\' notice before AWS takes it back.') +
      fld(p, 'iam', 'IAM instance profile', sel('iam', f.iam, [['', 'Select'], ['ssm', 'EC2-SSM-Role (AmazonSSMManagedInstanceCore)']]), 'Session Manager needs this role on the instance. Then you need no inbound SSH or RDP rule.') +
      fld(p, 'shut', 'Shutdown behaviour', sel('shut', f.shut, [['stop', 'Stop'], ['terminate', 'Terminate']]), 'Terminate deletes the instance when the OS shuts down. Keep Stop.') +
      fld(p, 'term', 'Termination protection', sel('term', f.term, [['disable', 'Disable'], ['enable', 'Enable']]), 'Turn on for production servers.') +
      fld(p, 'imds', 'Metadata version', sel('imds', f.imds, [['v2', 'V2 only (token required)'], ['v1v2', 'V1 and V2 (token optional)']]), 'V2 only blocks a common credential-stealing attack.') +
      fld(p, 'userdata', 'User data', sel('userdata', f.userdata, [['none', 'None'], ['nginx', 'Install a web server (nginx)'], ['grid', 'Download the NVIDIA GRID driver (Windows, from AWS)']]), 'GRID drivers are free for AWS customers on G4dn, G5 and G6, for design workstations.'));
    if (sec === 'after') return `<p class="ghint">There is no auto-shutdown box in the EC2 launch wizard. Set these up straight after launch.</p>` + G('Stop schedule', fld(p, 'stopSched', 'Stop the instance', rad('stopSched', f.stopSched, [['none', 'No schedule'], ['alarm', 'CloudWatch alarm: stop after an hour idle'], ['scheduler', 'EventBridge Scheduler: stop at a set time']]), w.autoStop ? 'The plan does not run 24/7, so add one.' : 'Not needed for always-on services.') + (f.stopSched === 'scheduler' ? fld(p, 'stopTime', 'Stop at (' + CTRY().tz + ')', txt('stopTime', f.stopTime, '19:00', 'time')) : '')) +
      G('Backup', fld(p, 'backup', 'Snapshots', chk('backup', f.backup, 'Add to a daily snapshot policy (Data Lifecycle Manager)'), w.backup ? 'Business data needs a backup policy.' : 'Optional for this plan.'));
  }
  return '';
}
function portalReview(p) {
  const f = pForm(p); const dep = formToDep(p, f); const w = want(p); const rv = review(dep, w); const val = validate(p, f).filter(x => x.lvl === 'bad'); const c = depCost(dep);
  const z = SZ[p + ':' + dep.size];
  return `<h2>${p === 'aws' ? 'Summary' : 'Review'}</h2>
    ${val.length ? `<div class="status bad">Validation failed. Fix ${val.length} item${val.length > 1 ? 's' : ''} first:</div><ul class="checks">${val.map(x => `<li><b>${esc(x.msg)}</b><small><button class="b sm" data-a="pGoField" data-k="${x.f}">Go to the field</button></small></li>`).join('')}</ul>` : `<div class="status ok">Validation passed</div>`}
    <div class="kv"><span>Name</span><b>${esc(dep.name || '(none)')}</b><span>Region</span><b>${esc(dep.region)}</b><span>Size</span><b>${esc(z ? z.label : dep.size)}</b><span>Image</span><b>${dep.os === 'windows' ? 'Windows Server' : dep.image === 'dl' ? 'GPU image with drivers' : 'Linux'}</b><span>Disk</span><b>${dep.diskGB} GB</b><span>Public IP</span><b>${dep.publicIp ? 'Yes' : 'No'}</b><span>Inbound</span><b>${dep.rules.length ? esc(dep.rules.map(ruleText).join(', ')) : 'Nothing'}</b><span>Estimated cost</span><b>${c ? money(c.hourly, 1) + ' an hour, ' + money(c.total) + ' a month' : ''}</b></div>
    <h3>Build check against your plan</h3><p class="muted">Not what the real portal checks: this compares your choices with the plan${S.mission ? ' and the mission' : ''}. You can still create it.</p>
    <ul class="checks">${rv.map(x => `<li class="${x.lvl}">${esc(x.text)}${x.ok ? '' : `<small>${esc(x.tip || '')}</small>`}</li>`).join('')}</ul>
    <div class="row" style="margin-top:14px"><button class="b acc" data-a="pCreate" ${val.length ? 'disabled' : ''}>${p === 'aws' ? 'Launch instance' : 'Create'}</button><label class="chk"><input type="checkbox" id="newAcct" data-a="pNewAcct" ${S.portal.newAcct ? 'checked' : ''}> Brand-new account (GPU quota is 0)</label></div>`;
}
VIEWS.portal = () => {
  const p = S.portal.prov; const secs = SECS[p]; const sec = secs[clamp(S.portal.sec, 0, secs.length - 1)][0]; const f = pForm(p);
  const iss = fieldIssues(p); ISS = iss; const cnt = {};
  Object.entries(iss).forEach(([k, v]) => { const s2 = F2SEC[p][k] || ''; if (!cnt[s2]) cnt[s2] = { bad: 0, warn: 0 }; cnt[s2][v.lvl]++; });
  const dep = formToDep(p, f); const c = depCost(dep); const z = SZ[p + ':' + dep.size];
  let ph = S.portal.lastProv === p ? (S.portal.phase || 'form') : 'form';
  if (ph === 'deploying' && !deployTimer) ph = S.portal.phase = 'form';
  if (ph === 'done' && !S.deps[p]) ph = 'form';
  let body;
  if (ph === 'deploying' || ph === 'done' || ph === 'failed') body = portalAfter(p, ph);
  else body = `<div class="conbody"><nav class="connav" aria-label="Wizard sections">${secs.map(([id, l], i) => { const n = cnt[id]; return `<button class="${id === sec ? 'on' : ''}" data-a="pSec" data-i="${i}">${l}${n && n.bad ? `<i class="bad">${n.bad}</i>` : n && n.warn ? `<i class="warn">${n.warn}</i>` : ''}</button>`; }).join('')}</nav>
      <div class="conform">${sec === 'review' ? portalReview(p) : `<h2>${secs.find(x => x[0] === sec)[1]}</h2><p class="ghint">Press ? beside a field to see why it matters. "Show me" fills this section with the right answer for your plan.</p>${portalSection(p, sec)}`}</div>
      <aside class="consum"><h3>Estimated cost</h3><div class="cost">${c ? money(c.total) : '...'}<small class="muted" style="font:400 14px Inter,sans-serif"> a month</small></div><span class="muted">${c ? money(c.hourly, 1) + ' an hour while running, ' + Math.round(hoursOf()) + ' h a month' : ''}</span>
        <div class="kv"><span>Size</span><b class="mono">${esc(z ? z.label : '')}</b><span>Region</span><b>${esc(dep.region)}</b><span>Plan wants</span><b class="mono">${esc(want(p).z.label)}</b></div>
        ${mapFigure('portalMap', depModel(Object.assign({}, dep, { state: 'plan', ip: dep.publicIp ? 'Public IP (on create)' : 'No public IP' })), {})}
      </aside></div>
      <div class="confoot"><div class="row"><button class="b" data-a="pSec" data-i="${Math.max(0, S.portal.sec - 1)}" ${S.portal.sec === 0 ? 'disabled' : ''}>Previous</button>${sec === 'review' ? '' : `<button class="b primary" data-a="pSec" data-i="${S.portal.sec + 1}">Next: ${secs[S.portal.sec + 1][1]}</button>`}</div>
      <div class="row"><button class="b" data-a="pShow">Show me</button><button class="b" data-a="pCheck">${S.portal.checked ? 'Hide checks' : 'Check my build'}</button><button class="b" data-a="pSolve">Fill all for my plan</button><button class="b ghost" data-a="pReset">Reset</button></div></div>`;
  return `<div class="page">
    <div class="bhead"><div><h1>Portal lab</h1><p class="sub">A safe copy of each cloud's create-VM wizard with the real field names. It starts on the real defaults, some of which are unsafe or expensive: your job is to spot them.</p></div>
      <div class="seg" role="group" aria-label="Cloud">${PORDER.map(x => `<button class="${p === x ? 'on' : ''}" data-a="pProv" data-p="${x}"><span class="pdot ${x}"></span> ${PROV[x].short}</button>`).join('')}</div></div>
    <div class="status info">Plan: ${esc(curObj().label)}, ${esc(curTier().t)}, ${S.plan.os === 'windows' ? 'Windows' : 'Linux'}, ${Math.round(hoursOf())} h a month. ${S.mission ? 'Mission: <b>' + esc(MISSIONS.find(m => m.id === S.mission).title) + '</b>. ' : ''}<a href="#plan" data-a="tab" data-t="plan">Change the plan</a></div>
    <div class="con"><div class="conbar"><b>${PROV[p].console}</b><span class="crumb">${CRUMB[p]}</span><span class="pill info sim">Simulation: not connected to ${PROV[p].short}</span></div>${body}</div>
  </div>`;
};
let deployTimer = null;
function portalAfter(p, ph) {
  const L = S.portal.log || []; const dep = S.deps[p];
  if (ph === 'deploying') return `<div class="conform"><h2>${p === 'aws' ? 'Launching instance' : p === 'gcp' ? 'Creating VM instance' : 'Deployment is in progress'}</h2><ul class="log">${L.map((x, i) => `<li class="${i < L.length - 1 ? 'done' : ''}">${esc(x)}</li>`).join('')}</ul></div>`;
  if (ph === 'failed') return `<div class="conform"><h2>Deployment failed</h2><div class="evidence">${esc(S.portal.err)}</div><p style="margin-top:10px">${esc(S.portal.errTip)}</p><div class="row"><button class="b primary" data-a="pQuota">Request a quota increase</button><button class="b" data-a="pBack">Back to the form</button></div></div>`;
  return deployedPanel(dep, 'portal');
}
function deployedPanel(dep, where) {
  if (!dep) return '';
  const p = dep.prov; const z = SZ[p + ':' + dep.size]; const c = depCost(dep); const w = want(p); const rv = review(dep, w);
  const okN = rv.filter(x => x.ok).length;
  const win = dep.os === 'windows'; const st = dep.state;
  const user = { azure: win ? 'azureadmin' : 'azureuser', gcp: win ? 'labadmin' : 'you', aws: win ? 'Administrator' : 'ubuntu' }[p];
  const gz = dep.zone || PROV.gcp.zone;
  const connect = p === 'azure' ? (dep.access === 'secure' || !dep.publicIp ? 'Portal: VM > Connect > Connect via Bastion, then sign in as ' + user + '.' : win ? 'Remote Desktop to ' + dep.ip + ', user ' + user + '.' : 'ssh -i ~/Downloads/' + (dep.name || 'vm') + '_key.pem ' + user + '@' + dep.ip)
    : p === 'gcp' ? (win ? 'gcloud compute reset-windows-password ' + dep.name + ' --zone=' + gz + ' --user=labadmin, then gcloud compute start-iap-tunnel ' + dep.name + ' 3389 --local-host-port=localhost:3389 --zone=' + gz : 'gcloud compute ssh ' + dep.name + ' --zone=' + gz + (dep.access === 'secure' ? ' --tunnel-through-iap' : ''))
      : (dep.access === 'secure' || !dep.publicIp ? (win ? 'aws ssm start-session --target ' + dep.iid + ' --document-name AWS-StartPortForwardingSession --parameters "portNumber=3389,localPortNumber=13389", then RDP to localhost:13389' : 'aws ssm start-session --target ' + dep.iid) : win ? 'Get password (decrypt with your .pem), then RDP to ' + dep.ip : 'ssh -i ' + dep.name + '-key.pem ubuntu@' + dep.ip);
  const stTxt = { running: 'Running', stopped: 'Stopped (still billed)', deallocated: p === 'azure' ? 'Stopped (deallocated)' : 'Stopped', deleted: 'Deleted' }[st];
  return `<div class="conform">
    <div class="bhead"><div><h2>${st === 'deleted' ? 'Cleaned up' : p === 'aws' ? 'Success: instance launched' : 'Your deployment is complete'}</h2><span class="muted">${esc(dep.name)}, ${esc(z ? z.label : dep.size)}, ${esc(PROV[p].regionName)}${dep.iid ? ', ' + dep.iid : ''}</span></div><span class="pill ${st === 'running' ? 'ok' : st === 'deleted' ? '' : 'warn'}">${stTxt}</span></div>
    <div class="meter"><div><dt>An hour</dt><dd>${st === 'running' ? money(c.hourly, 1) : money(0, 1)}</dd></div><div><dt>A month as planned</dt><dd>${money(c.total)}</dd></div><div><dt>While stopped</dt><dd>${st === 'deleted' ? money(0) : money(c.idle)}</dd></div><div><dt>Left on 24/7</dt><dd>${money(costOf(p, { size: dep.size, os: dep.os, hours: 730, model: dep.spot ? 'spot' : 'payg', diskGB: dep.diskGB, diskType: dep.diskType || 'fast', publicIp: dep.publicIp, egress: S.plan.egress, ahb: dep.ahb }).total)}</dd></div></div>
    <div style="margin-top:12px">${mapFigure(where + 'DoneMap', depModel(dep), { tests: true })}</div>
    ${st !== 'deleted' ? `<h3>Connect</h3><pre>${esc(connect)}</pre>` : ''}
    <h3>Build check: ${okN} of ${rv.length} passed</h3><ul class="checks">${rv.map(x => `<li class="${x.lvl}">${esc(x.text)}${x.ok ? '' : `<small>${esc(x.tip || '')}</small>`}</li>`).join('')}</ul>
    ${S.mission ? `<div class="status ${S.missionsDone[S.mission] ? 'ok' : 'info'}" style="margin-top:12px">${S.missionsDone[S.mission] ? 'Mission complete.' : 'Mission in progress.'} <a href="#missions" data-a="tab" data-t="missions">See the mission checklist</a></div>` : ''}
    <h3>Power and clean-up</h3>
    <div class="row">${powerButtons(dep, where)}${where === 'portal' ? '<button class="b" data-a="pBack">Back to the form</button><button class="b ghost" data-a="pNew">Start a new build</button>' : ''}</div>
    ${where === 'term' && st !== 'deleted' ? '<p class="muted">These buttons type the matching command into the terminal for you.</p>' : ''}
    ${st === 'stopped' ? '<div class="status warn">Stopped from inside the OS: Azure still reserves the hardware and bills compute. Use Stop (deallocate).</div>' : ''}
    ${st === 'deallocated' ? `<div class="status info">Compute has stopped billing. The disk${PROV[p].ipAlways && dep.publicIp ? ' and static public IP' : ''} still cost ${money(c.idle)} a month until you delete them.</div>` : ''}
    ${st === 'deleted' ? `<div class="status ok">Deleted. ${dep.orphans && dep.orphans.length && !dep.groupDelete ? 'Left behind and still billing: ' + esc(dep.orphans.join(', ')) + '.' : 'Nothing left billing.'}</div>` : ''}
  </div>`;
}
function powerButtons(dep, where) {
  const p = dep.prov; const st = dep.state; const A = `data-p="${p}" data-w="${where}"`; const ps = S.term.shell === 'ps'; let h = '';
  if (st === 'running' && p === 'azure') h += `<button class="b" data-a="dOS" ${A}>${where === 'term' ? (ps ? 'Stop-AzVM -StayProvisioned' : 'az vm stop (stays allocated)') : 'Shut down from inside the OS'}</button>`;
  if (st === 'running' || st === 'stopped') h += `<button class="b" data-a="dStop" ${A}>${p === 'azure' ? 'Stop (deallocate)' : 'Stop'}</button>`;
  if (st === 'stopped' || st === 'deallocated') h += `<button class="b" data-a="dStart" ${A}>Start</button>`;
  if (st !== 'deleted') h += `<button class="b danger" data-a="dDelete" ${A}>${p === 'azure' ? 'Delete the resource group' : p === 'gcp' ? (where === 'term' ? 'Delete the VM' : 'Delete the VM and its rules') : 'Terminate'}</button>`;
  return h;
}
// GPU quota is 0 on a brand-new account until you request more (ticked on the portal review page).
function quotaOk(p) { return !S.portal.newAcct || !!(S.portal.quotaOk || {})[p]; }
// Text boxes re-render on change, but never between a press and a release, so the click still lands.
let ptrDown = false, pendRender = false;
const ptrUp = () => { ptrDown = false; if (pendRender) { pendRender = false; setTimeout(render, 0); } };
document.addEventListener('pointerdown', () => { ptrDown = true; }, true);
document.addEventListener('pointerup', ptrUp, true);
document.addEventListener('pointercancel', ptrUp, true);
function textLike(el) { return el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit'].includes(el.type)); }
function softRender() { if (ptrDown) pendRender = true; else setTimeout(render, 0); }
function setPortal(p, k, v) { pForm(p)[k] = v; }
function simChange(el) {
  const p = S.portal.prov;
  if (el.dataset.f) {
    const k = el.dataset.f; let v = el.type === 'checkbox' ? el.checked : el.value;
    if (['dsize', 'vsize', 'thours'].includes(k)) v = +v || 0;
    setPortal(p, k, v);
    const f = pForm(p);
    if (p === 'gcp' && k === 'fam') { f.mtype = v === 'gpu' ? 'g2-standard-4' : 'e2-medium'; }
    if (p === 'gcp' && (k === 'mtype' || k === 'fam')) { const z = SZ['gcp:' + f.mtype]; if (z && z.gpu) f.maint = 'terminate'; }
    if (p === 'gcp' && k === 'osimg' && v.indexOf('win') === 0 && +f.dsize < 50) f.dsize = 50;
    if (p === 'gcp' && k === 'region') f.zone = v === PROV.gcp.region ? PROV.gcp.zone : v + '-' + (v === 'europe-west2' || v === 'us-east1' ? 'b' : 'a');
    if (p === 'aws' && k === 'ami') { const min = v === 'dlami' ? 75 : v.indexOf('win') === 0 ? 30 : 8; if (+f.vsize < min) f.vsize = min; }
    if (p === 'azure' && k === 'image' && v.indexOf('win') === 0 && f.ports.length === 1 && f.ports[0] === '22') { f.ports = ['3389']; if (f.rules.length === 1 && f.rules[0].port === 22) f.rules[0].port = 3389; }
    if (p === 'azure' && k === 'image' && v.indexOf('win') !== 0 && f.ports.length === 1 && f.ports[0] === '3389') { f.ports = ['22']; if (f.rules.length === 1 && f.rules[0].port === 3389) f.rules[0].port = 22; }
    if (textLike(el)) softRender(); else render(); return;
  }
  if (el.dataset.fm) { const k = el.dataset.fm; const arr = pForm(p)[k]; const i = arr.indexOf(el.value); if (el.checked && i < 0) arr.push(el.value); if (!el.checked && i >= 0) arr.splice(i, 1); render(); return; }
  if (el.dataset.ft) { pForm(p)[el.dataset.ft][+el.dataset.i][+el.dataset.j] = el.value; softRender(); return; }
  if (el.dataset.fr) { const r = pForm(p)[el.dataset.fr][+el.dataset.i]; r[el.dataset.j] = el.dataset.j === 'port' ? +el.value : el.value; render(); return; }
  if (el.id === 'tShell' || el.id === 'tProv') { if (el.id === 'tShell') S.term.shell = el.value; else S.term.prov = el.value; termLoad(true); render(); }
}
function simInput(el) {
  const p = S.portal.prov;
  if (el.dataset.f && textLike(el)) setPortal(p, el.dataset.f, ['dsize', 'vsize', 'thours'].includes(el.dataset.f) ? (+el.value || 0) : el.value);
  if (el.dataset.ft) pForm(p)[el.dataset.ft][+el.dataset.i][+el.dataset.j] = el.value;
  if (el.id === 'tIn') { el.style.height = 'auto'; el.style.height = Math.min(260, el.scrollHeight) + 'px'; }
}
function deployLog(p, dep) {
  const n = dep.name || 'vm';
  if (p === 'azure') return ['Submitting deployment CreateVm-' + n + '-20261204', 'Creating resource group ' + (dep.rg || 'rg'), 'Creating virtual network ' + n + '-vnet', dep.publicIp ? 'Creating public IP ' + n + '-ip (Standard, static)' : 'No public IP requested', 'Creating network security group ' + n + '-nsg', 'Creating network interface ' + n + '-nic', 'Creating virtual machine ' + n + ' (1 to 3 minutes)'].concat(dep.gpuDriver && dep.image !== 'dl' ? ['Installing extension NvidiaGpuDriver' + (dep.os === 'windows' ? 'Windows' : 'Linux')] : []).concat(dep.autoStop ? ['Creating schedule shutdown-computevm-' + n] : []).concat(dep.backup ? ['Enabling Azure Backup (DefaultPolicy)'] : []).concat(['Your deployment is complete']);
  if (p === 'gcp') return ['Creating VM instance "' + n + '"'].concat(dep.rules.length ? ['Updating firewall rules in network "default"'] : []).concat(['Creating boot disk ' + n + ' (' + dep.diskGB + ' GB)', 'Starting ' + n]).concat(dep.autoStop ? ['Attaching instance schedule'] : []).concat(dep.backup ? ['Attaching snapshot schedule daily-backup'] : []).concat(['VM instance "' + n + '" created']);
  return ['Creating key pair ' + n + '-key', 'Creating security group launch-wizard-1', 'Authorising inbound rules', 'Initiating launch of instance'].concat(dep.autoStop ? ['Creating stop schedule'] : []).concat(['Success: Successfully initiated launch of instance (' + dep.iid + ')']);
}
const rnd = n => Array.from({ length: n }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
Object.assign(ACT, {
  pProv: el => { S.portal.prov = el.dataset.p; S.prov = el.dataset.p; S.portal.sec = 0; render(); },
  pSec: el => { S.portal.sec = +el.dataset.i; render(); const c = $('.con'); if (c && c.getBoundingClientRect().top < 0) c.scrollIntoView({ behavior: 'smooth' }); },
  pWhy: el => { const k = S.portal.prov + ':' + el.dataset.k; S.portal.show[k] = !S.portal.show[k]; render(); },
  pCheck: () => { S.portal.checked = !S.portal.checked; render(); },
  pShow: () => {
    const p = S.portal.prov; const sec = SECS[p][S.portal.sec][0]; const rec = recForm(p); const f = pForm(p);
    const keys = Object.keys(F2SEC[p]).filter(k => F2SEC[p][k] === sec);
    const extra = { azure: { basics: ['avail', 'sec', 'auth', 'user', 'ports', 'ahb'], disks: ['osType', 'delDisk'], net: ['nsg', 'delPip'], mgmt: ['autoTime', 'autoTz', 'entra'], mon: ['boot'], adv: ['cinit'] }, gcp: { machine: ['zone', 'fam', 'vws'], os: ['dtype'], net: ['http', 'https', 'delDefSsh', 'delDefRdp', 'iap', 'myipRule'], sec: ['shielded', 'sa', 'scopes', 'oslogin'], adv: ['onterm', 'tlimit', 'thours', 'maint'], sched: ['sStart', 'sStop', 'sTz'] }, aws: { key: ['kpFormat'], net: ['subnet', 'sg', 'sshFrom', 'https', 'http'], store: ['vtype', 'enc'], adv: ['iam', 'shut', 'term', 'imds', 'userdata'], after: ['stopTime'] } }[p][sec] || [];
    keys.concat(extra).forEach(k => { if (k in rec) f[k] = JSON.parse(JSON.stringify(rec[k])); });
    if (sec === 'review') { toast('Nothing to fill on this page'); return; }
    toast('Filled ' + SECS[p][S.portal.sec][1] + ' for your plan. Press ? to see why.'); render();
  },
  pSolve: () => { const p = S.portal.prov; S.portal.forms[p] = recForm(p); toast('Every section filled for your plan. Review it, then create.'); S.portal.sec = SECS[p].length - 1; render(); },
  pReset: () => { const p = S.portal.prov; S.portal.forms[p] = portalDefaults(p); S.portal.sec = 0; S.portal.phase = 'form'; S.portal.checked = false; render(); },
  pGoField: el => { const p = S.portal.prov; const s = F2SEC[p][el.dataset.k]; const i = SECS[p].findIndex(x => x[0] === s); if (i >= 0) S.portal.sec = i; render(); const f = document.getElementById('pf-' + el.dataset.k); if (f) f.focus(); },
  pAddRow: el => { pForm(S.portal.prov)[el.dataset.k].push(['', '']); render(); },
  pDelRow: el => { pForm(S.portal.prov)[el.dataset.k].splice(+el.dataset.i, 1); render(); },
  pAddRule: el => { pForm(S.portal.prov)[el.dataset.k].push({ port: 22, from: 'myip' }); render(); },
  pDelRule: el => { pForm(S.portal.prov)[el.dataset.k].splice(+el.dataset.i, 1); render(); },
  pNewAcct: el => { S.portal.newAcct = el.checked; save(); },
  pBack: () => { S.portal.phase = 'form'; render(); },
  pNew: () => { const p = S.portal.prov; S.portal.forms[p] = portalDefaults(p); S.portal.phase = 'form'; S.portal.sec = 0; render(); },
  pQuota: () => { S.portal.quotaOk = S.portal.quotaOk || {}; S.portal.quotaOk[S.portal.prov] = true; S.portal.phase = 'form'; toast('Quota request approved (simulated). In real life this can take a few hours to a few days.'); render(); },
  pCreate: () => {
    const p = S.portal.prov; const f = pForm(p); const dep = formToDep(p, f); const z = SZ[p + ':' + dep.size];
    dep.method = 'portal'; dep.state = 'running'; dep.ip = dep.publicIp ? '198.51.100.' + (20 + Math.floor(Math.random() * 200)) : null; dep.iid = p === 'aws' ? 'i-0' + rnd(16) : null; dep.diskType = dep.diskType || 'fast';
    S.portal.lastProv = p;
    if (z && z.gpu && !quotaOk(p)) {
      S.portal.phase = 'failed';
      S.portal.err = { azure: '{"code":"QuotaExceeded","message":"Operation could not be completed as it results in exceeding approved ' + z.fam + ' Family Cores quota. Location: ' + azApi(dep.region) + ', Current Limit: 0, Current Usage: 0, Additional Required: ' + z.vcpu + '."}', gcp: 'ERROR: Quota \'GPUS_ALL_REGIONS\' exceeded. Limit: 0.0 globally.', aws: 'You have requested more vCPU capacity than your current vCPU limit of 0 allows for the instance bucket that the specified instance type belongs to. Please visit http://aws.amazon.com/contact-us/ec2-request to request an adjustment to this limit.' }[p];
      S.portal.errTip = 'GPU quotas start at 0 on many new accounts. Request the increase for this VM family and region, then create again.'; render(); return;
    }
    S.portal.phase = 'deploying'; S.portal.log = [];
    const lines = deployLog(p, dep); let i = 0;
    const finish = () => { clearTimeout(deployTimer); deployTimer = null; S.portal.phase = 'done'; S.portal.log = lines.slice(); recordDep(dep); render(); };
    const tick = () => {
      if (S.portal.phase !== 'deploying' || S.portal.lastProv !== p) { deployTimer = null; return; }
      if (S.tab !== 'portal') { finish(); return; }
      S.portal.log.push(lines[i++]); render();
      deployTimer = setTimeout(i < lines.length ? tick : finish, i < lines.length ? 380 : 500);
    };
    deployTimer = setTimeout(tick, 150); render();
  },
  dOS: el => { if (el.dataset.w === 'term') return termPower('os'); const d = S.deps[el.dataset.p]; d.state = 'stopped'; recordDep(d); render(); },
  dStop: el => { if (el.dataset.w === 'term') return termPower('stop'); const d = S.deps[el.dataset.p]; d.state = 'deallocated'; recordDep(d); render(); },
  dStart: el => { if (el.dataset.w === 'term') return termPower('start'); const d = S.deps[el.dataset.p]; d.state = 'running'; recordDep(d); render(); },
  dDelete: el => { if (el.dataset.w === 'term') return termPower('del'); const d = S.deps[el.dataset.p]; d.state = 'deleted'; d.groupDelete = d.prov === 'azure'; recordDep(d); toast(d.orphans && d.orphans.length && !d.groupDelete ? 'Deleted, but some parts were left behind.' : 'Deleted. Nothing left billing.'); render(); },
  mapTest: el => mapTest(el.dataset.m, el.dataset.k)
});

// ================= SCRIPT LAB: generators =================
// Each step: { id, t (title), why, cmd, keys: commands or variables that complete it }
function genSteps(p, sh) {
  const w = want(p); const o = curObj(); const win = w.os === 'windows'; const ps = sh === 'ps'; const CY = CTRY();
  const n = w.name; const st = [];
  const add = (id, t, why, cmd, keys) => st.push({ id, t, why, cmd, keys });
  const C = ps ? ' `\n  ' : ' \\\n  '; // line continuation
  if (p === 'azure') {
    const img = win ? 'MicrosoftWindowsServer:WindowsServer:2022-datacenter-azure-edition:latest' : w.gpu ? 'Canonical:0001-com-ubuntu-server-jammy:22_04-lts-gen2:latest' : 'Canonical:ubuntu-24_04-lts:server:latest';
    const stor = w.diskType === 'fast' ? 'Premium_LRS' : 'StandardSSD_LRS';
    if (!ps) {
      add('login', 'Sign in', 'Skip this in Azure Cloud Shell, which is already signed in.', 'az login', ['az login']);
      add('vars', 'Set your variables', 'Names, region and size in one place. MYIP is your public IP, used to lock down admin access.', `RG="rg-${n}-${CY.rg}"\nVM="${n}"\nLOCATION="${PROV.azure.region}"\nSIZE="${w.size}"\nIMAGE="${img}"\nMYIP=$(curl -s https://api.ipify.org)` + (win ? '\nread -rsp "Admin password (12+ characters): " ADMIN_PASSWORD; echo' : ''), ['var:RG', 'var:VM', 'var:LOCATION', 'var:SIZE', 'var:IMAGE', 'var:MYIP'].concat(win ? ['var:ADMIN_PASSWORD'] : []));
      add('rg', 'Create a resource group', 'Everything for this VM lives in one group, so clean-up is one command.', `az group create --name "$RG" --location "$LOCATION" --tags project=${o.short} owner=lab-user`, ['az group create']);
      add('vm', 'Create the VM', '--nsg-rule NONE stops the CLI opening ' + (win ? 'RDP' : 'SSH') + ' to the whole internet. ' + (w.spot ? 'Spot with eviction policy Deallocate keeps the disk if Azure takes the VM back. ' : '') + (w.gpu && !win ? 'Ubuntu 22.04 is the most widely validated release for the NVIDIA driver, and Secure Boot is off so its kernel module can load; the virtual TPM stays on.' : ''),
        'az vm create' + C + '--resource-group "$RG"' + C + '--name "$VM"' + C + '--image "$IMAGE"' + C + '--size "$SIZE"' + C + (win ? '--admin-username azureadmin' + C + '--admin-password "$ADMIN_PASSWORD"' : '--admin-username azureuser' + C + '--generate-ssh-keys') + C + (w.publicIp ? '--public-ip-sku Standard' : '--public-ip-address ""') + C + '--nsg-rule NONE' + C + `--os-disk-size-gb ${w.diskGB}` + C + `--storage-sku ${stor}` + (w.gpu && !win ? C + '--security-type TrustedLaunch --enable-secure-boot false --enable-vtpm true' : '') + (w.spot ? C + '--priority Spot --max-price -1 --eviction-policy Deallocate' : '') + C + `--tags project=${o.short} owner=lab-user`, ['az vm create']);
      const r = [];
      if (w.publicIp && w.access === 'myip') r.push('az network nsg rule create' + C + '--resource-group "$RG" --nsg-name "${VM}NSG"' + C + `--name allow-${win ? 'rdp' : 'ssh'}-from-my-ip --priority 1000` + C + '--direction Inbound --access Allow --protocol Tcp' + C + `--source-address-prefixes "$MYIP/32" --destination-port-ranges ${w.adminPort}`);
      if (w.web) r.push('az network nsg rule create' + C + '--resource-group "$RG" --nsg-name "${VM}NSG"' + C + '--name allow-web --priority 1010' + C + '--direction Inbound --access Allow --protocol Tcp' + C + '--source-address-prefixes Internet --destination-port-ranges 80 443');
      if (r.length) add('nsg', 'Open only the ports you need', (w.access === 'myip' ? (win ? 'RDP' : 'SSH') + ' from your IP only. ' : 'Admins connect through Azure Bastion, so no admin port is opened. ') + (w.web ? 'Web ports 80 and 443 are open to everyone.' : ''), r.join('\n'), ['az network nsg rule create']);
      if (w.autoStop) add('stop', 'Auto-shutdown every evening', 'The CLI uses UTC: ' + CY.utcWhy + '. It deallocates, so compute billing stops.', 'az vm auto-shutdown --resource-group "$RG" --name "$VM" --time ' + CY.utcStop, ['az vm auto-shutdown']);
      if (w.gpu) add('gpu', 'Install the NVIDIA driver', win ? 'On NV-series this brings the GRID driver and licence for design apps.' : 'Installs the CUDA driver so the GPU works.', 'az vm extension set' + C + '--resource-group "$RG" --vm-name "$VM"' + C + `--name ${win ? 'NvidiaGpuDriverWindows' : 'NvidiaGpuDriverLinux'} --publisher Microsoft.HpcCompute`, ['az vm extension set']);
      if (w.backup) add('backup', 'Turn on backup', 'A Recovery Services vault with the default daily policy.', 'az backup vault create --resource-group "$RG" --name "${VM}-vault" --location "$LOCATION"\naz backup protection enable-for-vm' + C + '--resource-group "$RG" --vault-name "${VM}-vault"' + C + '--vm "$VM" --policy-name DefaultPolicy', ['az backup vault create', 'az backup protection enable-for-vm']);
      if (w.publicIp) add('ip', 'Get the public IP', '', 'IP=$(az vm show --show-details --resource-group "$RG" --name "$VM" --query publicIps --output tsv)\necho "$IP"', ['var:IP']);
      if (w.publicIp && w.access === 'myip' && !win) add('connect', 'Connect over SSH', 'The CLI saved your key in ~/.ssh when you used --generate-ssh-keys.', 'ssh azureuser@"$IP"', ['ssh']);
      else add('connect', win ? 'Connect with Remote Desktop' : 'Connect', w.access === 'secure' || !w.publicIp ? 'Open the VM in the portal and choose Connect > Bastion.' : 'Use Remote Desktop with the azureadmin account.', 'echo "Connect: ' + (w.access === 'secure' || !w.publicIp ? 'portal > ' + n + ' > Connect > Bastion' : 'Remote Desktop to $IP as azureadmin') + '"', ['echo']);
      add('clean', 'Clean up when finished', 'Deletes the VM, disk, IP, network and NSG in one go.', 'az group delete --name "$RG" --yes --no-wait', ['az group delete']);
    } else {
      add('login', 'Sign in', 'Skip this in Azure Cloud Shell.', 'Connect-AzAccount', ['Connect-AzAccount']);
      add('vars', 'Set your variables', 'Names, region, size and tags in one place.', `$rg       = 'rg-${n}-${CY.rg}'\n$vmName   = '${n}'\n$location = '${PROV.azure.region}'\n$size     = '${w.size}'\n$image    = '${img}'\n$myIp     = (Invoke-RestMethod -Uri 'https://api.ipify.org')\n$tags     = @{ project = '${o.short}'; owner = 'lab-user' }`, ['var:rg', 'var:vmName', 'var:location', 'var:size', 'var:image', 'var:myIp', 'var:tags']);
      add('rg', 'Create a resource group', '', 'New-AzResourceGroup -Name $rg -Location $location -Tag $tags', ['New-AzResourceGroup']);
      add('cred', 'Admin credentials', win ? 'Choose a strong password and keep it in your password manager.' : 'Linux signs in with the SSH key; the password here is not used to sign in.', `$cred = Get-Credential -UserName '${win ? 'azureadmin' : 'azureuser'}' -Message '${win ? 'Choose a strong admin password' : 'Any password: SSH keys are used to sign in'}'`, ['var:cred']);
      add('vm', 'Create the VM', 'New-AzVM opens the ports in -OpenPorts to any source; the next step locks them to your IP.' + (w.spot ? ' Spot with Deallocate keeps the disk when evicted.' : ''),
        'New-AzVM' + C + '-ResourceGroupName $rg' + C + '-Name $vmName' + C + '-Location $location' + C + '-Image $image' + C + '-Size $size' + C + '-Credential $cred' + (win ? '' : C + "-GenerateSshKey -SshKeyName \"$vmName-key\"") + C + "-VirtualNetworkName \"$vmName-vnet\" -SubnetName 'default'" + C + '-SecurityGroupName "$vmName-nsg"' + C + '-PublicIpAddressName "$vmName-ip" -PublicIpSku Standard' + C + '-OpenPorts ' + [w.adminPort].concat(w.web ? [80, 443] : []).join(',') + (w.spot ? C + '-Priority Spot -MaxPrice -1 -EvictionPolicy Deallocate' : ''), ['New-AzVM']);
      add('lock', w.publicIp && w.access === 'myip' ? 'Lock admin access to your IP' : 'Close the admin port', w.publicIp && w.access === 'myip' ? 'Changes the SSH or RDP rule source from Any to your IP.' : 'Removes the admin rule. Connect through Bastion instead.',
        `$nsg = Get-AzNetworkSecurityGroup -ResourceGroupName $rg -Name "$vmName-nsg"\n` + (w.publicIp && w.access === 'myip' ? `foreach ($rule in $nsg.SecurityRules) { if ($rule.DestinationPortRange -contains '${w.adminPort}') { $rule.SourceAddressPrefix = @("$myIp/32") } }` : `$nsg.SecurityRules = @($nsg.SecurityRules | Where-Object { $_.DestinationPortRange -notcontains '${w.adminPort}' })`) + '\n$nsg | Set-AzNetworkSecurityGroup | Out-Null', ['Set-AzNetworkSecurityGroup']);
      if (!w.publicIp) add('nopip', 'Remove the public IP', 'This server should only be reachable privately.', "$nic = Get-AzNetworkInterface -ResourceGroupName $rg -Name $vmName\n$nic.IpConfigurations[0].PublicIpAddress = $null\n$nic | Set-AzNetworkInterface | Out-Null\nRemove-AzPublicIpAddress -ResourceGroupName $rg -Name \"$vmName-ip\" -Force", ['Remove-AzPublicIpAddress']);
      const defDisk = win ? 127 : 30;
      if (w.diskGB > defDisk + 1) add('disk', 'Grow the OS disk to ' + w.diskGB + ' GB', 'New-AzVM uses the image default of ' + defDisk + ' GB. Deallocate the VM, resize its disk, then start it again.', 'Stop-AzVM -ResourceGroupName $rg -Name $vmName -Force\n$vm = Get-AzVM -ResourceGroupName $rg -Name $vmName\n$disk = Get-AzDisk -ResourceGroupName $rg -DiskName $vm.StorageProfile.OsDisk.Name\n$disk.DiskSizeGB = ' + w.diskGB + '\nUpdate-AzDisk -ResourceGroupName $rg -Disk $disk -DiskName $disk.Name\nStart-AzVM -ResourceGroupName $rg -Name $vmName', ['Update-AzDisk']);
      add('tags', 'Tag the VM', 'Tags on the resource group are not inherited, so tag the VM too.', '$vm = Get-AzVM -ResourceGroupName $rg -Name $vmName\nUpdate-AzTag -ResourceId $vm.Id -Tag $tags -Operation Merge | Out-Null', ['Update-AzTag']);
      if (w.autoStop) add('stop', 'Auto-shutdown at 7pm ' + CY.tzShort, 'PowerShell lets you set the time zone (' + CY.azTz + '), so it follows ' + CY.dst + '.', "$props = @{\n  status = 'Enabled'; taskType = 'ComputeVmShutdownTask'\n  dailyRecurrence = @{ time = '1900' }; timeZoneId = '" + CY.azTz + "'\n  notificationSettings = @{ status = 'Disabled'; timeInMinutes = 30 }\n  targetResourceId = $vm.Id\n}\nNew-AzResource -ResourceGroupName $rg -ResourceType 'Microsoft.DevTestLab/schedules' -ResourceName \"shutdown-computevm-$vmName\" -Location $location -Properties $props -Force | Out-Null", ['New-AzResource']);
      if (w.gpu) add('gpu', 'Install the NVIDIA driver', '', 'Set-AzVMExtension' + C + '-ResourceGroupName $rg -VMName $vmName -Location $location' + C + "-Publisher 'Microsoft.HpcCompute'" + C + `-ExtensionName '${win ? 'NvidiaGpuDriverWindows' : 'NvidiaGpuDriverLinux'}' -ExtensionType '${win ? 'NvidiaGpuDriverWindows' : 'NvidiaGpuDriverLinux'}'` + C + `-TypeHandlerVersion '${win ? '1.4' : '1.6'}'`, ['Set-AzVMExtension']);
      if (w.backup) add('backup', 'Turn on backup', '', "$vault = New-AzRecoveryServicesVault -ResourceGroupName $rg -Name \"$vmName-vault\" -Location $location\nSet-AzRecoveryServicesVaultContext -Vault $vault\n$pol = Get-AzRecoveryServicesBackupProtectionPolicy -Name 'DefaultPolicy'\nEnable-AzRecoveryServicesBackupProtection -ResourceGroupName $rg -Name $vmName -Policy $pol", ['Enable-AzRecoveryServicesBackupProtection']);
      if (w.publicIp) add('ip', 'Get the public IP', '', `$ip = (Get-AzPublicIpAddress -ResourceGroupName $rg -Name "$vmName-ip").IpAddress\n"Connect to $ip"`, ['var:ip']);
      add('connect', 'Connect', w.access === 'secure' || !w.publicIp ? 'Use the portal: VM > Connect > Bastion.' : '', w.publicIp && w.access === 'myip' ? (win ? 'mstsc /v:$ip' : 'ssh azureuser@$ip') : "Write-Host 'Portal > VM > Connect > Bastion'", w.publicIp && w.access === 'myip' ? [win ? 'mstsc' : 'ssh'] : ['Write-Host']);
      add('clean', 'Clean up when finished', 'Removes everything in the group.', 'Remove-AzResourceGroup -Name $rg -Force', ['Remove-AzResourceGroup']);
    }
  }
  if (p === 'gcp') {
    const fam = win ? ['windows-2022', 'windows-cloud'] : w.image === 'dl' ? ['common-cu129-ubuntu-2404-nvidia-580', 'deeplearning-platform-release'] : ['ubuntu-2404-lts-amd64', 'ubuntu-os-cloud'];
    const q = v => ps ? `'${v}'` : v; const V = k => ps ? '$' + k : '"$' + k + '"';
    const tags = ['admin'].concat(w.web ? ['web'] : []).join(',');
    const meta = (win ? [] : ['enable-oslogin=TRUE']).concat(w.image === 'dl' ? ['install-nvidia-driver=True'] : []).join(',');
    if (!ps) add('vars', 'Set your variables', 'Replace your-project-id with your own project ID.', `PROJECT_ID="your-project-id"\nREGION="${PROV.gcp.region}"\nZONE="${PROV.gcp.zone}"\nVM="${n}"\nMACHINE="${w.size}"` + (w.access === 'myip' ? '\nMYIP=$(curl -s https://api.ipify.org)' : ''), ['var:PROJECT_ID', 'var:REGION', 'var:ZONE', 'var:VM', 'var:MACHINE'].concat(w.access === 'myip' ? ['var:MYIP'] : []));
    else add('vars', 'Set your variables', 'Replace your-project-id with your own project ID.', `$PROJECT_ID = 'your-project-id'\n$REGION     = '${PROV.gcp.region}'\n$ZONE       = '${PROV.gcp.zone}'\n$VM         = '${n}'\n$MACHINE    = '${w.size}'` + (w.access === 'myip' ? "\n$MYIP       = (Invoke-RestMethod -Uri 'https://api.ipify.org')" : ''), ['var:PROJECT_ID', 'var:REGION', 'var:ZONE', 'var:VM', 'var:MACHINE'].concat(w.access === 'myip' ? ['var:MYIP'] : []));
    add('login', 'Sign in and pick the project', 'Skip the login in Cloud Shell.', `gcloud auth login\ngcloud config set project ${V('PROJECT_ID')}\ngcloud services enable compute.googleapis.com`, ['gcloud auth login', 'gcloud config set', 'gcloud services enable']);
    add('defrules', 'Remove the default open rules', 'The default network lets SSH and RDP in from anywhere. Delete them unless other VMs depend on them.', 'gcloud compute firewall-rules delete default-allow-ssh default-allow-rdp --quiet', ['gcloud compute firewall-rules delete']);
    const fw = [];
    if (w.access === 'secure' || !w.publicIp) fw.push('gcloud compute firewall-rules create allow-iap-admin' + C + '--network=default --direction=INGRESS --action=ALLOW' + C + `--rules=${q('tcp:' + w.adminPort)} --source-ranges=${q('35.235.240.0/20')} --target-tags=admin`);
    else fw.push('gcloud compute firewall-rules create allow-admin-my-ip' + C + '--network=default --direction=INGRESS --action=ALLOW' + C + `--rules=${q('tcp:' + w.adminPort)} --source-ranges=${ps ? '"$MYIP/32"' : '"$MYIP/32"'} --target-tags=admin`);
    if (w.web) fw.push('gcloud compute firewall-rules create allow-web' + C + '--network=default --direction=INGRESS --action=ALLOW' + C + `--rules=${q('tcp:80,tcp:443')} --source-ranges=${q('0.0.0.0/0')} --target-tags=web`);
    add('fw', 'Create firewall rules', w.access === 'secure' || !w.publicIp ? 'Admin access only from Google\'s IAP range, so no SSH or RDP is open to the internet.' : 'Admin access from your IP only.', fw.join('\n'), ['gcloud compute firewall-rules create']);
    let c = 'gcloud compute instances create ' + V('VM') + C + `--zone=${V('ZONE')}` + C + `--machine-type=${V('MACHINE')}` + C + `--image-family=${fam[0]} --image-project=${fam[1]}` + C + `--boot-disk-size=${Math.max(w.diskGB, win ? 50 : 10)}GB --boot-disk-type=${w.diskType === 'fast' ? 'pd-balanced' : 'pd-standard'}` + C + `--tags=${q(tags)}`;
    if (meta) c += C + `--metadata=${q(meta)}`;
    if (w.gpu) c += C + '--maintenance-policy=TERMINATE';
    if (w.gpu && win) c += C + `--accelerator=${q('type=nvidia-l4-vws,count=1')}`;
    if (w.spot) c += C + '--provisioning-model=SPOT';
    if (S.plan.sched === 'burst') c += C + '--max-run-duration=12h';
    if (w.spot || S.plan.sched === 'burst') c += C + '--instance-termination-action=STOP';
    if (!w.publicIp) c += C + '--no-address';
    c += C + `--labels=${q('project=' + o.short + ',owner=lab-user')}`;
    add('vm', 'Create the VM', (w.gpu ? 'GPU VMs cannot live-migrate, so the maintenance policy must be TERMINATE. ' : '') + (w.image === 'dl' ? 'The Deep Learning VM image has the NVIDIA driver and CUDA. ' : '') + (S.plan.sched === 'burst' ? '--max-run-duration stops the VM after 12 hours as a safety net. ' : '') + (win && w.gpu ? 'The nvidia-l4-vws accelerator turns on the RTX Virtual Workstation licence. ' : ''), c, ['gcloud compute instances create']);
    if (w.autoStop && S.plan.sched !== 'burst') add('sched', 'Start at 8am and stop at 7pm on weekdays', 'The Compute Engine service agent needs permission to start and stop VMs, which the second command grants.',
      'gcloud compute resource-policies create instance-schedule office-hours' + C + `--region=${V('REGION')}` + C + `--vm-start-schedule=${ps ? "'0 8 * * 1-5'" : '"0 8 * * 1-5"'}` + C + `--vm-stop-schedule=${ps ? "'0 19 * * 1-5'" : '"0 19 * * 1-5"'}` + C + `--timezone=${q(CY.tz)}\n` +
      (ps ? "$PROJECT_NUMBER = gcloud projects describe $PROJECT_ID --format='value(projectNumber)'\n" : 'PROJECT_NUMBER=$(gcloud projects describe "$PROJECT_ID" --format="value(projectNumber)")\n') +
      'gcloud projects add-iam-policy-binding ' + V('PROJECT_ID') + C + `--member=${ps ? '"serviceAccount:service-$PROJECT_NUMBER@compute-system.iam.gserviceaccount.com"' : '"serviceAccount:service-${PROJECT_NUMBER}@compute-system.iam.gserviceaccount.com"'}` + C + `--role=${q('roles/compute.instanceAdmin.v1')}\n` +
      'gcloud compute instances add-resource-policies ' + V('VM') + C + `--zone=${V('ZONE')} --resource-policies=office-hours`, ['gcloud compute resource-policies create', 'gcloud compute instances add-resource-policies']);
    if (w.backup) add('backup', 'Daily snapshots', 'Keeps 14 days of daily snapshots of the boot disk.', 'gcloud compute resource-policies create snapshot-schedule daily-backup' + C + `--region=${V('REGION')} --max-retention-days=14` + C + '--daily-schedule --start-time=02:00\n' + 'gcloud compute disks add-resource-policies ' + V('VM') + C + `--zone=${V('ZONE')} --resource-policies=daily-backup`, ['gcloud compute disks add-resource-policies']);
    const viaIap = w.access === 'secure' || !w.publicIp;
    if (win && viaIap) add('connect', 'Set a password and open RDP through IAP', 'Then point Remote Desktop at localhost:3389.', `gcloud compute reset-windows-password ${V('VM')} --zone=${V('ZONE')} --user=labadmin\ngcloud compute start-iap-tunnel ${V('VM')} 3389 --local-host-port=localhost:3389 --zone=${V('ZONE')}`, ['gcloud compute reset-windows-password', 'gcloud compute start-iap-tunnel']);
    else if (win) add('connect', 'Set a password and connect with Remote Desktop', 'RDP is allowed from your IP only. Sign in as labadmin with the password it prints.', `gcloud compute reset-windows-password ${V('VM')} --zone=${V('ZONE')} --user=labadmin\n` + (ps ? "$IP = gcloud compute instances describe $VM --zone=$ZONE --format='get(networkInterfaces[0].accessConfigs[0].natIP)'\nmstsc /v:$IP" : 'IP=$(gcloud compute instances describe "$VM" --zone="$ZONE" --format="get(networkInterfaces[0].accessConfigs[0].natIP)")\necho "Remote Desktop to $IP as labadmin"'), ['gcloud compute reset-windows-password', 'var:IP']);
    else add('connect', 'Connect over SSH', w.access === 'secure' || !w.publicIp ? 'gcloud tunnels SSH through IAP, so port 22 is never open to the internet.' : 'gcloud creates and stores an SSH key for you.', `gcloud compute ssh ${V('VM')} --zone=${V('ZONE')}` + (w.access === 'secure' || !w.publicIp ? ' --tunnel-through-iap' : ''), ['gcloud compute ssh']);
    add('clean', 'Clean up when finished', '', `gcloud compute instances delete ${V('VM')} --zone=${V('ZONE')} --quiet\ngcloud compute firewall-rules delete ${w.access === 'secure' || !w.publicIp ? 'allow-iap-admin' : 'allow-admin-my-ip'}${w.web ? ' allow-web' : ''} --quiet` + (w.autoStop && S.plan.sched !== 'burst' ? `\ngcloud compute resource-policies delete office-hours --region=${V('REGION')} --quiet` : ''), ['gcloud compute instances delete']);
  }
  if (p === 'aws') {
    const ami = win ? 'resolve:ssm:/aws/service/ami-windows-latest/Windows_Server-2022-English-Full-Base' : w.image === 'dl' ? 'resolve:ssm:/aws/service/deeplearning/ami/x86_64/base-oss-nvidia-driver-gpu-ubuntu-24.04/latest/ami-id' : 'resolve:ssm:/aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id';
    const ssm = w.access === 'secure' || !w.publicIp; const vol = Math.max(w.diskGB, w.image === 'dl' ? 75 : win ? 30 : 8);
    if (!ps) {
      add('login', 'Sign in', 'aws configure sso works with IAM Identity Center. In AWS CloudShell you are already signed in.', 'aws sts get-caller-identity', ['aws sts get-caller-identity']);
      add('vars', 'Set your variables', 'The AMI comes from a public SSM parameter, so it is always the latest image.', `export AWS_REGION="${PROV.aws.region}"\nNAME="${n}"\nTYPE="${w.size}"\nAMI="${ami}"\nMYIP=$(curl -s https://checkip.amazonaws.com)`, ['var:AWS_REGION', 'var:NAME', 'var:TYPE', 'var:AMI', 'var:MYIP']);
      add('key', 'Create a key pair', 'RSA works for both Linux and Windows. chmod 400 stops SSH refusing the key.', 'aws ec2 create-key-pair --key-name "$NAME-key" --key-type rsa' + C + '--query \'KeyMaterial\' --output text > "$NAME-key.pem"\nchmod 400 "$NAME-key.pem"', ['aws ec2 create-key-pair']);
      const ing = [];
      if (!ssm) ing.push('aws ec2 authorize-security-group-ingress --group-id "$SG"' + C + `--protocol tcp --port ${w.adminPort} --cidr "$MYIP/32"`);
      if (w.web) ing.push('aws ec2 authorize-security-group-ingress --group-id "$SG"' + C + "--ip-permissions 'IpProtocol=tcp,FromPort=80,ToPort=80,IpRanges=[{CidrIp=0.0.0.0/0}]' 'IpProtocol=tcp,FromPort=443,ToPort=443,IpRanges=[{CidrIp=0.0.0.0/0}]'");
      add('sg', 'Create a security group', ssm ? 'No inbound rules for admin: Session Manager needs none.' : 'Admin access from your IP only.', 'VPC=$(aws ec2 describe-vpcs --filters Name=is-default,Values=true --query \'Vpcs[0].VpcId\' --output text)\nSG=$(aws ec2 create-security-group --group-name "$NAME-sg"' + C + '--description "Lab VM $NAME" --vpc-id "$VPC" --query \'GroupId\' --output text)' + (ing.length ? '\n' + ing.join('\n') : ''), ['var:VPC', 'var:SG']);
      if (ssm) add('iam', 'Create the Session Manager role', 'Lets you connect without any open port. Run once per account.' + (!w.publicIp ? ' A VM with no public IP also needs a NAT gateway or VPC endpoints for Session Manager.' : ''), "aws iam create-role --role-name EC2-SSM-Role --assume-role-policy-document '{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Allow\",\"Principal\":{\"Service\":\"ec2.amazonaws.com\"},\"Action\":\"sts:AssumeRole\"}]}'\naws iam attach-role-policy --role-name EC2-SSM-Role --policy-arn arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore\naws iam create-instance-profile --instance-profile-name EC2-SSM-Role\naws iam add-role-to-instance-profile --instance-profile-name EC2-SSM-Role --role-name EC2-SSM-Role", ['aws iam create-role', 'aws iam add-role-to-instance-profile']);
      let c = 'IID=$(aws ec2 run-instances' + C + '--image-id "$AMI"' + C + '--instance-type "$TYPE"' + C + '--key-name "$NAME-key"' + C + '--security-group-ids "$SG"' + C + `--block-device-mappings 'DeviceName=/dev/sda1,Ebs={VolumeSize=${vol},VolumeType=gp3,Encrypted=true}'` + C + '--metadata-options HttpTokens=required';
      if (ssm) c += C + '--iam-instance-profile Name=EC2-SSM-Role';
      if (!w.publicIp) c += C + '--no-associate-public-ip-address';
      if (w.spot) c += C + "--instance-market-options 'MarketType=spot,SpotOptions={SpotInstanceType=persistent,InstanceInterruptionBehavior=stop}'";
      if (win && w.gpu) c += C + '--user-data file://install-grid-driver.ps1';
      c += C + `--tag-specifications "ResourceType=instance,Tags=[{Key=Name,Value=$NAME},{Key=project,Value=${o.short}},{Key=owner,Value=lab-user}${w.backup ? ',{Key=backup,Value=daily}' : ''}]"` + C + "--query 'Instances[0].InstanceId' --output text)\necho \"$IID\"";
      add('run', 'Launch the instance', (w.image === 'dl' ? 'The Deep Learning AMI has the NVIDIA driver and CUDA. ' : '') + (win && w.gpu ? 'The user data script downloads the NVIDIA GRID driver (free for AWS customers); the role also needs S3 read access for it. ' : '') + 'Metadata V2 and an encrypted root volume are good defaults.', c, ['var:IID']);
      add('wait', 'Wait for it to start', '', 'aws ec2 wait instance-running --instance-ids "$IID"' + (w.publicIp ? '\nIP=$(aws ec2 describe-instances --instance-ids "$IID"' + C + "--query 'Reservations[0].Instances[0].PublicIpAddress' --output text)\necho \"$IP\"" : ''), ['aws ec2 wait'].concat(w.publicIp ? ['var:IP'] : []));
      if (w.autoStop) add('stop', 'Stop it when idle', 'Stops the instance after an hour under 5% CPU. For a fixed time, use EventBridge Scheduler (see the repo script).', 'aws cloudwatch put-metric-alarm --alarm-name "$NAME-idle-stop"' + C + '--namespace AWS/EC2 --metric-name CPUUtilization' + C + '--dimensions "Name=InstanceId,Value=$IID"' + C + '--statistic Average --period 300 --evaluation-periods 12' + C + '--threshold 5 --comparison-operator LessThanThreshold' + C + '--alarm-actions "arn:aws:automate:$AWS_REGION:ec2:stop"', ['aws cloudwatch put-metric-alarm']);
      if (w.backup) add('backup', 'Daily snapshots', 'Data Lifecycle Manager snapshots every instance tagged backup=daily and keeps 14.', 'aws dlm create-default-role --resource-type snapshot\nACCOUNT=$(aws sts get-caller-identity --query Account --output text)\naws dlm create-lifecycle-policy --description "Daily backup" --state ENABLED' + C + '--execution-role-arn "arn:aws:iam::$ACCOUNT:role/AWSDataLifecycleManagerDefaultRole"' + C + "--policy-details '{\"ResourceTypes\":[\"INSTANCE\"],\"TargetTags\":[{\"Key\":\"backup\",\"Value\":\"daily\"}],\"Schedules\":[{\"Name\":\"Daily\",\"CreateRule\":{\"Interval\":24,\"IntervalUnit\":\"HOURS\",\"Times\":[\"02:00\"]},\"RetainRule\":{\"Count\":14}}]}'", ['aws dlm create-lifecycle-policy']);
      if (win) add('pass', 'Get the Windows password', 'Decrypted locally with your private key. Ready about 4 minutes after launch.', 'aws ec2 wait password-data-available --instance-id "$IID"\naws ec2 get-password-data --instance-id "$IID"' + C + '--priv-launch-key "$NAME-key.pem" --query \'PasswordData\' --output text', ['aws ec2 get-password-data']);
      if (ssm) add('connect', 'Connect with Session Manager', 'Needs the Session Manager plugin for the AWS CLI on your PC.', win ? 'aws ssm start-session --target "$IID"' + C + '--document-name AWS-StartPortForwardingSession' + C + '--parameters "portNumber=3389,localPortNumber=13389"' : 'aws ssm start-session --target "$IID"', ['aws ssm start-session']);
      else if (win) add('connect', 'Connect with Remote Desktop', '', 'echo "Remote Desktop to $IP as Administrator"', ['echo']);
      else add('connect', 'Connect over SSH', '', 'ssh -i "$NAME-key.pem" ubuntu@"$IP"', ['ssh']);
      add('clean', 'Clean up when finished', 'Terminating deletes the root volume. The security group, key pair and alarm go next.', 'aws ec2 terminate-instances --instance-ids "$IID"\naws ec2 wait instance-terminated --instance-ids "$IID"\naws ec2 delete-security-group --group-id "$SG"\naws ec2 delete-key-pair --key-name "$NAME-key"' + (w.autoStop ? '\naws cloudwatch delete-alarms --alarm-names "$NAME-idle-stop"' : '') + '\nrm -f "$NAME-key.pem"', ['aws ec2 terminate-instances']);
    } else {
      add('login', 'Sign in', 'Run aws configure sso first if you use IAM Identity Center.', 'aws sts get-caller-identity', ['aws sts get-caller-identity']);
      add('vars', 'Set your variables', '', `$env:AWS_REGION = '${PROV.aws.region}'\n$Name = '${n}'\n$Type = '${w.size}'\n$Ami  = '${ami}'\n$MyIp = (Invoke-RestMethod -Uri 'https://checkip.amazonaws.com').Trim()`, ['var:AWS_REGION', 'var:Name', 'var:Type', 'var:Ami', 'var:MyIp']);
      add('key', 'Create a key pair', 'icacls stops OpenSSH on Windows refusing a key that others can read.', 'aws ec2 create-key-pair --key-name "$Name-key" --key-type rsa --query \'KeyMaterial\' --output text | Out-File -Encoding ascii "$Name-key.pem"\nicacls "$Name-key.pem" /inheritance:r /grant:r "$($env:USERNAME):(R)"', ['aws ec2 create-key-pair']);
      const ing = [];
      if (!ssm) ing.push(`aws ec2 authorize-security-group-ingress --group-id $Sg --protocol tcp --port ${w.adminPort} --cidr "$MyIp/32"`);
      if (w.web) ing.push("aws ec2 authorize-security-group-ingress --group-id $Sg --ip-permissions 'IpProtocol=tcp,FromPort=80,ToPort=80,IpRanges=[{CidrIp=0.0.0.0/0}]' 'IpProtocol=tcp,FromPort=443,ToPort=443,IpRanges=[{CidrIp=0.0.0.0/0}]'");
      add('sg', 'Create a security group', '', "$Vpc = aws ec2 describe-vpcs --filters 'Name=is-default,Values=true' --query 'Vpcs[0].VpcId' --output text\n$Sg = aws ec2 create-security-group --group-name \"$Name-sg\" --description \"Lab VM $Name\" --vpc-id $Vpc --query 'GroupId' --output text" + (ing.length ? '\n' + ing.join('\n') : ''), ['var:Vpc', 'var:Sg']);
      if (ssm) add('iam', 'Create the Session Manager role', 'Run once per account.', "$trust = '{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Allow\",\"Principal\":{\"Service\":\"ec2.amazonaws.com\"},\"Action\":\"sts:AssumeRole\"}]}'\n$trust | Out-File -Encoding ascii trust.json\naws iam create-role --role-name EC2-SSM-Role --assume-role-policy-document file://trust.json\naws iam attach-role-policy --role-name EC2-SSM-Role --policy-arn arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore\naws iam create-instance-profile --instance-profile-name EC2-SSM-Role\naws iam add-role-to-instance-profile --instance-profile-name EC2-SSM-Role --role-name EC2-SSM-Role", ['aws iam create-role', 'aws iam add-role-to-instance-profile']);
      let c = '$Iid = aws ec2 run-instances' + C + '--image-id $Ami' + C + '--instance-type $Type' + C + '--key-name "$Name-key"' + C + '--security-group-ids $Sg' + C + `--block-device-mappings 'DeviceName=/dev/sda1,Ebs={VolumeSize=${vol},VolumeType=gp3,Encrypted=true}'` + C + '--metadata-options HttpTokens=required';
      if (ssm) c += C + '--iam-instance-profile Name=EC2-SSM-Role';
      if (!w.publicIp) c += C + '--no-associate-public-ip-address';
      if (w.spot) c += C + "--instance-market-options 'MarketType=spot,SpotOptions={SpotInstanceType=persistent,InstanceInterruptionBehavior=stop}'";
      if (win && w.gpu) c += C + '--user-data file://install-grid-driver.ps1';
      c += C + `--tag-specifications "ResourceType=instance,Tags=[{Key=Name,Value=$Name},{Key=project,Value=${o.short}},{Key=owner,Value=lab-user}${w.backup ? ',{Key=backup,Value=daily}' : ''}]"` + C + "--query 'Instances[0].InstanceId' --output text\n$Iid";
      add('run', 'Launch the instance', 'In PowerShell, keep shorthand values with commas or braces inside quotes.', c, ['var:Iid']);
      add('wait', 'Wait for it to start', '', 'aws ec2 wait instance-running --instance-ids $Iid' + (w.publicIp ? "\n$Ip = aws ec2 describe-instances --instance-ids $Iid --query 'Reservations[0].Instances[0].PublicIpAddress' --output text\n$Ip" : ''), ['aws ec2 wait'].concat(w.publicIp ? ['var:Ip'] : []));
      if (w.autoStop) add('stop', 'Stop it when idle', '', 'aws cloudwatch put-metric-alarm --alarm-name "$Name-idle-stop" --namespace AWS/EC2 --metric-name CPUUtilization' + C + '--dimensions "Name=InstanceId,Value=$Iid" --statistic Average --period 300 --evaluation-periods 12' + C + '--threshold 5 --comparison-operator LessThanThreshold --alarm-actions "arn:aws:automate:$($env:AWS_REGION):ec2:stop"', ['aws cloudwatch put-metric-alarm']);
      if (w.backup) add('backup', 'Daily snapshots', 'See the Bash script in the repo for the full Data Lifecycle Manager policy.', 'aws dlm create-default-role --resource-type snapshot\n$Account = aws sts get-caller-identity --query Account --output text\naws dlm create-lifecycle-policy --description "Daily backup" --state ENABLED --execution-role-arn "arn:aws:iam::$($Account):role/AWSDataLifecycleManagerDefaultRole" --policy-details file://dlm-daily.json', ['aws dlm create-lifecycle-policy']);
      if (win) add('pass', 'Get the Windows password', '', 'aws ec2 wait password-data-available --instance-id $Iid\naws ec2 get-password-data --instance-id $Iid --priv-launch-key "$Name-key.pem" --query \'PasswordData\' --output text', ['aws ec2 get-password-data']);
      if (ssm) add('connect', 'Connect with Session Manager', '', win ? 'aws ssm start-session --target $Iid --document-name AWS-StartPortForwardingSession --parameters \'portNumber=3389,localPortNumber=13389\'' : 'aws ssm start-session --target $Iid', ['aws ssm start-session']);
      else add('connect', win ? 'Connect with Remote Desktop' : 'Connect over SSH', '', win ? 'mstsc /v:$Ip' : 'ssh -i "$Name-key.pem" "ubuntu@$Ip"', [win ? 'mstsc' : 'ssh']);
      add('clean', 'Clean up when finished', '', 'aws ec2 terminate-instances --instance-ids $Iid\naws ec2 wait instance-terminated --instance-ids $Iid\naws ec2 delete-security-group --group-id $Sg\naws ec2 delete-key-pair --key-name "$Name-key"' + (w.autoStop ? '\naws cloudwatch delete-alarms --alarm-names "$Name-idle-stop"' : '') + '\nRemove-Item "$Name-key.pem"', ['aws ec2 terminate-instances']);
    }
  }
  return st;
}
function scriptText(p, sh) {
  const w = want(p); const o = curObj(); const c = planCost(p); const st = genSteps(p, sh);
  const hdr = sh === 'ps'
    ? `# 8/24 Elite Cloud VM Lab: ${PROV[p].short} deployment, ${o.label} (${curTier().t})\n# Size ${w.z.label} (${specLine(w.z)}) in ${PROV[p].regionName}. About ${money(c.total)} a month as planned.\n# Simulation-tested. Review before running: it creates billable resources.\n$ErrorActionPreference = 'Stop'\n`
    : `#!/usr/bin/env bash\n# 8/24 Elite Cloud VM Lab: ${PROV[p].short} deployment, ${o.label} (${curTier().t})\n# Size ${w.z.label} (${specLine(w.z)}) in ${PROV[p].regionName}. About ${money(c.total)} a month as planned.\n# Simulation-tested. Review before running: it creates billable resources.\nset -euo pipefail\n`;
  return hdr + st.filter(s => s.id !== 'clean').map((s, i) => `\n# ${i + 1}. ${s.t}${s.why ? '\n# ' + s.why : ''}\n${s.cmd}`).join('\n') + '\n\n# Clean up when finished (run these separately):\n' + st.filter(s => s.id === 'clean').map(s => s.cmd.split('\n').map(l => '# ' + l).join('\n')).join('') + '\n';
}

// ================= SCRIPT LAB: terminal =================
const PROMPT = () => S.term.remote ? S.term.remote.user + '@' + S.term.remote.host + ':~$ ' : S.term.shell === 'ps' ? 'PS /home/you> ' : 'you@cloudlab:~$ ';
function termLoad(reset) {
  const T = S.term; const sig = T.prov + T.shell + JSON.stringify(want(T.prov)) + S.plan.sched;
  if (reset || T.sig !== sig) {
    T.sig = sig; T.steps = genSteps(T.prov, T.shell); T.ran = {}; T.env = {}; T.remote = null; T.res = termRes(T.prov); T.lines = [];
    tout('m', `Simulated ${T.shell === 'ps' ? 'PowerShell 7' : 'Bash'} with the ${T.prov === 'azure' ? (T.shell === 'ps' ? 'Az PowerShell module' : 'Azure CLI') : PROV[T.prov].cli}. Nothing here reaches ${PROV[T.prov].short}.\nType a command, or press "Type it" on a step and then Enter. Type help for the command list.`);
  }
}
function termRes(p) { return { p, login: false, rg: null, vm: null, rules: p === 'gcp' ? [{ name: 'default-allow-ssh', port: 22, from: 'any' }, { name: 'default-allow-rdp', port: 3389, from: 'any' }] : [], autoStop: false, ext: false, backup: false, keypair: null, sg: null, iam: false, project: null }; }
function tout(cls, text) { S.term.lines.push({ c: cls, t: text }); if (S.term.lines.length > 400) S.term.lines.splice(0, S.term.lines.length - 400); }
function stepDone(s) { return s.keys.length > 0 && s.keys.every(k => S.term.ran[k]); }
VIEWS.script = () => {
  termLoad(false);
  const T = S.term; const steps = T.steps; const cur = steps.findIndex(s => !stepDone(s));
  const dep = T.res.vm ? termDep() : null;
  return `<div class="page">
    <div class="bhead"><div><h1>Script lab</h1><p class="sub">The same build as a script you can keep. Run it step by step in a simulated terminal, then copy the whole script for real use in Cloud Shell or on your PC.</p></div>
      <div class="row"><label class="nw muted" for="tProv">Cloud</label><select id="tProv" style="width:auto">${PORDER.map(p => `<option value="${p}" ${T.prov === p ? 'selected' : ''}>${PROV[p].short}</option>`).join('')}</select>
      <label class="nw muted" for="tShell">Shell</label><select id="tShell" style="width:auto"><option value="bash" ${T.shell === 'bash' ? 'selected' : ''}>Bash</option><option value="ps" ${T.shell === 'ps' ? 'selected' : ''}>PowerShell</option></select></div></div>
    <div class="status info">Plan: ${esc(curObj().label)}, ${esc(curTier().t)}, ${esc(want(T.prov).z.label)}, ${S.plan.os === 'windows' ? 'Windows' : 'Linux'}. ${S.mission ? 'Mission: <b>' + esc(MISSIONS.find(m => m.id === S.mission).title) + '</b>. ' : ''}<a href="#plan" data-a="tab" data-t="plan">Change the plan</a></div>
    <div class="tlab">
      <section><h2 style="margin-bottom:8px">Steps</h2><ol class="tsteps">${steps.map((s, i) => `<li class="${stepDone(s) ? 'done' : i === cur ? 'on' : ''}"><span class="n">${stepDone(s) ? '✓' : i + 1}</span><div><b>${esc(s.t)}</b>${s.why ? `<p>${esc(s.why)}</p>` : ''}<code>${esc(s.cmd)}</code><div class="row" style="margin-top:6px"><button class="b sm" data-a="tType" data-i="${i}">Type it</button><button class="b sm ghost" data-a="copy" data-c="${esc(s.cmd)}">${icon('copy')} Copy</button></div></div></li>`).join('')}</ol></section>
      <section>
        <div class="term"><div class="termbar"><span class="dots"><i></i><i></i><i></i></span><span>${T.shell === 'ps' ? 'PowerShell' : 'bash'}: ${PROV[T.prov].short} (simulated)</span><span style="margin-left:auto"></span><button class="b sm" data-a="tClear">Clear</button><button class="b sm" data-a="tReset">Reset</button></div>
          <div class="tout" id="tOut" aria-live="polite">${T.lines.map(l => `<span class="${l.c}">${esc(l.t)}</span>\n`).join('')}</div>
          ${cur >= 0 ? `<div class="tnext"><span>Next step:</span><b>${cur + 1}. ${esc(steps[cur].t)}</b><button class="b sm" data-a="tType" data-i="${cur}">Type it</button></div>` : `<div class="tnext"><b>All steps done.</b><span>Try stopping and starting the VM with the buttons below.</span></div>`}
          <div class="tin"><span id="tPrompt">${esc(PROMPT())}</span><textarea id="tIn" rows="1" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Command"></textarea><button class="b sm primary" data-a="tRun">Run</button></div></div>
        <p class="muted" style="margin-top:6px">Enter runs, Shift+Enter adds a line, Up and Down recall history. Try help, nvidia-smi after you connect, or ${T.prov === 'azure' ? 'az vm stop' : T.prov === 'gcp' ? 'gcloud compute instances stop' : 'aws ec2 stop-instances'} to see billing change.</p>
        ${dep ? `<div style="margin-top:12px">${deployedPanel(dep, 'term')}</div>` : `<div style="margin-top:12px">${mapFigure('termMap', planModel(T.prov), {})}</div>`}
      </section></div>
    <section class="block" style="margin-top:20px"><div class="codehead"><h2>Your full script (${T.shell === 'ps' ? 'PowerShell' : 'Bash'})</h2><div class="row"><button class="b sm" data-a="tCopyAll">${icon('copy')} Copy script</button>${topLevel ? '<button class="b sm" data-a="tDownload">Download</button>' : ''}</div></div>
      <p class="muted">Ready to run in ${esc(PROV[T.prov].shell)} or on your PC. The repo has fuller versions with checks and a separate clean-up script.</p>
      <pre>${esc(scriptText(T.prov, T.shell))}</pre></section></div>`;
};
function termDep() {
  const R = S.term.res; const v = R.vm; if (!v) return null;
  const rules = liveRules().map(r => ({ port: r.port, from: r.from })); const adm = v.os === 'windows' ? 3389 : 22;
  const ar = rules.filter(r => r.port === 22 || r.port === 3389);
  const access = ar.some(r => r.from === 'any') && v.publicIp ? 'any' : ar.some(r => r.from === 'iap') || R.iam ? 'secure' : ar.some(r => r.from === 'myip') ? 'myip' : (R.p === 'azure' ? 'secure' : 'none');
  return { prov: R.p, method: 'script', name: v.name, rg: R.rg && R.rg.name, region: v.region, zone: v.zone, size: v.size, os: v.os, image: v.image, diskGB: v.diskGB, diskType: v.diskType, publicIp: v.publicIp, ip: v.ip, iid: v.iid,
    rules: v.publicIp ? rules : rules.filter(r => r.from === 'iap'), access, autoStop: R.autoStop || v.timeLimit, spot: v.spot, gpuDriver: v.image === 'dl' || R.ext || v.vws, backup: R.backup, tags: v.tags || {}, state: v.state, adminPort: adm, orphans: [] };
}
function syncDep() { const d = termDep(); if (d) recordDep(d); }
// Google Cloud firewall rules with target tags only apply to VMs that carry one of those tags.
function liveRules() { const R = S.term.res; const v = R.vm; if (R.p !== 'gcp' || !v) return R.rules; return R.rules.filter(r => !r.tags || !r.tags.length || (v.netTags || []).some(t => r.tags.includes(t))); }
// The power buttons under the terminal type the real command for you.
function termPower(kind) {
  const T = S.term; const R = T.res; const v = R.vm; if (!v) return;
  const ps = T.shell === 'ps'; const rg = R.rg ? R.rg.name : 'rg-' + v.name; const zone = v.zone || T.env.ZONE || PROV.gcp.zone;
  const C = {
    azure: ps ? { os: `Stop-AzVM -ResourceGroupName ${rg} -Name ${v.name} -StayProvisioned -Force`, stop: `Stop-AzVM -ResourceGroupName ${rg} -Name ${v.name} -Force`, start: `Start-AzVM -ResourceGroupName ${rg} -Name ${v.name}`, del: `Remove-AzResourceGroup -Name ${rg} -Force` }
      : { os: `az vm stop --resource-group ${rg} --name ${v.name}`, stop: `az vm deallocate --resource-group ${rg} --name ${v.name}`, start: `az vm start --resource-group ${rg} --name ${v.name}`, del: `az group delete --name ${rg} --yes --no-wait` },
    gcp: { stop: `gcloud compute instances stop ${v.name} --zone=${zone}`, start: `gcloud compute instances start ${v.name} --zone=${zone}`, del: `gcloud compute instances delete ${v.name} --zone=${zone} --quiet` },
    aws: { stop: `aws ec2 stop-instances --instance-ids ${v.iid}`, start: `aws ec2 start-instances --instance-ids ${v.iid}`, del: `aws ec2 terminate-instances --instance-ids ${v.iid}` }
  }[R.p];
  if (!C[kind]) return;
  if (T.remote) { T.remote = null; tout('m', 'Connection closed.'); }
  termRun(C[kind]); renderTerm();
}
function renderTerm() {
  const o = $('#tOut'); if (!o) { render(); return; }
  render(); const o2 = $('#tOut'); if (o2) o2.scrollTop = o2.scrollHeight; const i = $('#tIn'); if (i) i.focus({ preventScroll: true });
}
// ---- parsing helpers ----
function joinCont(raw, ps) { return raw.replace(ps ? /`\s*\n\s*/g : /\\\s*\n\s*/g, ' '); }
function tokenize(s) {
  const out = []; let cur = '', q = null, has = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) { if (ch === q) q = null; else cur += ch; continue; }
    if (ch === '"' || ch === "'") { q = ch; has = true; continue; }
    if (/\s/.test(ch)) { if (cur || has) { out.push(cur); cur = ''; has = false; } continue; }
    cur += ch;
  }
  if (cur || has) out.push(cur);
  return out;
}
function flags(t, from) {
  const f = {}; let k = null;
  for (let i = from; i < t.length; i++) {
    const x = t[i];
    if (/^--?[A-Za-z]/.test(x)) { let name = x.replace(/^-+/, ''); let val; const eq = name.indexOf('='); if (eq > 0) { val = name.slice(eq + 1); name = name.slice(0, eq); } k = name.toLowerCase(); f[k] = val !== undefined ? val : true; if (val !== undefined) k = null; }
    else if (k) { f[k] = f[k] === true ? x : [].concat(f[k], x).join(' '); }
  }
  return f;
}
function expand(s, ps) {
  const env = S.term.env;
  let out = '', q = null;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "'" && q !== '"') { q = q === "'" ? null : "'"; out += ch; continue; }
    if (ch === '"' && q !== "'") { q = q === '"' ? null : '"'; out += ch; continue; }
    if (ch === '$' && q !== "'") {
      let m = s.slice(i).match(/^\$\{([A-Za-z_][A-Za-z0-9_]*)\}/) || s.slice(i).match(ps ? /^\$env:([A-Za-z_][A-Za-z0-9_]*)/ : /^\$([A-Za-z_][A-Za-z0-9_]*)/) || (ps ? s.slice(i).match(/^\$\(\$env:([A-Za-z_]+)\)/) || s.slice(i).match(/^\$\(\$([A-Za-z_]+)\)/) || s.slice(i).match(/^\$([A-Za-z_][A-Za-z0-9_]*)/) : null);
      if (m) { const key = m[1]; const val = ps ? env[Object.keys(env).find(k => k.toLowerCase() === key.toLowerCase())] : env[key]; out += val != null ? val : ''; i += m[0].length - 1; continue; }
    }
    out += ch;
  }
  return out;
}
// ---- the command runner ----
function termRun(raw) {
  const T = S.term; const ps = T.shell === 'ps' && !T.remote;
  if (!raw.trim()) { tout('p', PROMPT()); return; }
  T.hist.push(raw); T.hi = -1;
  raw.split('\n').forEach((l, i) => tout('p', (i ? '> ' : PROMPT()) + l));
  const lines = joinCont(raw, ps).split('\n').map(x => x.trim()).filter(x => x && !x.startsWith('#'));
  // multi-line PowerShell blocks such as $props = @{ ... } or foreach (...) { ... }
  const blocks = []; let buf = '', depth = 0;
  lines.forEach(l => { buf += (buf ? '\n' : '') + l; depth += (l.match(/[{(]/g) || []).length - (l.match(/[})]/g) || []).length; if (depth <= 0) { blocks.push(buf); buf = ''; depth = 0; } });
  if (buf) blocks.push(buf);
  for (const b of blocks) { const ok = runOne(b); if (ok === false) break; }
}
function okRun(key) { S.term.ran[key] = true; }
function runOne(cmd) {
  const T = S.term; const R = T.res; const ps = T.shell === 'ps';
  if (T.remote) return remoteCmd(cmd);
  if (ps) {
    if (/^foreach\s*\(/i.test(cmd) || /^\$\w+[.\[]/.test(cmd)) { // changes to local objects: remember what the next Set- command should apply
      if (/SourceAddressPrefix/.test(cmd)) T.pend = 'myip';
      if (/-notcontains/i.test(cmd)) T.pend = 'remove';
      const dm = cmd.match(/DiskSizeGB\s*=\s*(\d+)/i); if (dm) T.pendDisk = +dm[1];
      return true;
    }
    const pm = cmd.match(/^\$\w+\s*\|\s*(.+)$/s); if (pm) cmd = pm[1];
  }
  // assignments
  let m;
  if (!ps && (m = cmd.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)$/s))) {
    const k = m[1]; let v = m[2].trim();
    const sub = v.match(/^\$\((.*)\)$/s);
    if (sub) { const r = capture(sub[1]); if (r === null) return false; v = r; }
    else { v = expand(v, false); v = v.replace(/^"(.*)"$/s, '$1').replace(/^'(.*)'$/s, '$1'); }
    T.env[k] = v; okRun('var:' + k); return true;
  }
  if (ps && (m = cmd.match(/^\$(env:)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/s))) {
    const k = m[2]; let v = m[3].trim();
    if (/^@\{/.test(v)) { T.env[k] = v; okRun('var:' + k); return true; }
    if (/^Get-Credential/i.test(v)) { T.env[k] = '(credential)'; tout('m', 'PowerShell credential request (simulated): password accepted.'); okRun('var:' + k); return true; }
    const inner = v.replace(/^\((.*)\)(\.Trim\(\))?(\.IpAddress)?$/s, '$1');
    if (/^(Invoke-RestMethod|aws|gcloud|az |Get-Az|New-Az)/i.test(inner)) { const r = capture(inner); if (r === null) return false; T.env[k] = r; okRun('var:' + k); return true; }
    v = expand(v, true).replace(/^"(.*)"$/s, '$1').replace(/^'(.*)'$/s, '$1');
    T.env[k] = v; okRun('var:' + k); return true;
  }
  if (!ps && /^read\s+/.test(cmd)) { const nm = cmd.split(/\s+/).find(x => /^[A-Z_]+;?$/.test(x)); const k = (nm || 'ADMIN_PASSWORD').replace(';', ''); T.env[k] = 'Lab-Demo-Pass-2026!'; tout('m', 'Admin password (12+ characters): ************ (simulated)'); okRun('var:' + k); return true; }
  const out = dispatch(expand(cmd, ps), cmd, false);
  if (out === null) return false;
  return true;
}
function capture(inner) { const r = dispatch(expand(inner, S.term.shell === 'ps'), inner, true); return r === null ? null : String(r).trim(); }
const J = o => JSON.stringify(o, null, 2);
function err(msg) { tout('e', msg); if (/quota|VcpuLimitExceeded/i.test(msg) && S.portal.newAcct) tout('m', 'Simulator: this account acts as brand new, so its GPU quota is 0. ' + (S.term.res.p === 'aws' ? 'Request more with aws service-quotas request-service-quota-increase, or' : 'Request more in the console (Quotas), or') + ' untick "Brand-new account" on the portal lab Review page.'); return null; }
function dispatch(cmd, rawCmd, cap) {
  const T = S.term; const R = T.res; const ps = T.shell === 'ps';
  const t = tokenize(cmd.replace(/\s*\|\s*Out-Null\s*$/i, '').replace(/\s*\|\s*Out-File.*$/i, '').replace(/\s*>\s*"?[^"\s]+\.pem"?\s*$/, ''));
  if (!t.length) return '';
  const p0 = t[0]; const lc = p0.toLowerCase();
  const say = (s, cls) => { if (cap) return s; tout(cls || '', s); return s; };
  const pre = p => { if (R.p !== p) { tout('w', 'This terminal is set to ' + PROV[R.p].short + '. Switch the cloud above to practise ' + PROV[p].short + ' commands.'); } };
  // built-ins
  if (lc === 'help') { say('Commands the simulator understands:\n  ' + ({ azure: ps ? 'Connect-AzAccount, New-AzResourceGroup, New-AzVM, Get-AzNetworkSecurityGroup | Set-AzNetworkSecurityGroup,\n  Update-AzTag, New-AzResource, Set-AzVMExtension, Stop-AzVM, Start-AzVM, Remove-AzResourceGroup' : 'az login, az group create, az vm create, az network nsg rule create, az vm open-port, az vm auto-shutdown,\n  az vm extension set, az vm show, az vm stop, az vm deallocate, az vm start, az vm list-usage, az group delete', gcp: 'gcloud auth login, gcloud config set, gcloud compute firewall-rules create/delete/list,\n  gcloud compute instances create/describe/stop/start/delete, gcloud compute ssh,\n  gcloud compute resource-policies create, gcloud compute reset-windows-password', aws: 'aws sts get-caller-identity, aws ec2 create-key-pair, aws ec2 create-security-group, aws ec2 authorize-security-group-ingress,\n  aws ec2 run-instances, aws ec2 wait, aws ec2 describe-instances, aws ec2 stop-instances/start-instances/terminate-instances,\n  aws cloudwatch put-metric-alarm, aws ssm start-session, aws service-quotas get-service-quota' }[R.p]) + '\n  Also: echo, curl to an IP service, ssh, chmod, clear, hint, history', 'm'); return ''; }
  if (lc === 'clear' || lc === 'cls' || lc === 'clear-host') { T.lines = []; return ''; }
  if (lc === 'hint') { const s = T.steps.find(x => !stepDone(x)); say(s ? 'Next: ' + s.t + '. Press "Type it" on that step.' : 'All steps done. Try the clean-up step, or stop and start the VM.', 'm'); return ''; }
  if (lc === 'history') { say(T.hist.map((h, i) => (i + 1) + '  ' + h.split('\n')[0]).join('\n')); return ''; }
  if (lc === 'echo' || lc === 'write-host' || lc === 'write-output') { okRun('echo'); okRun('Write-Host'); return say(t.slice(1).join(' ')); }
  if (/^"/.test(rawCmd.trim()) && ps) { return say(expand(rawCmd.trim(), true).replace(/^"|"$/g, '')); }
  if (/^\$[A-Za-z_]+$/.test(rawCmd.trim()) && ps) { const k = rawCmd.trim().slice(1); return say(T.env[Object.keys(T.env).find(x => x.toLowerCase() === k.toLowerCase())] || ''); }
  if (lc === 'curl' || lc === 'invoke-restmethod') { return say(MYIP); }
  if (lc === 'chmod' || lc === 'icacls') { if (lc === 'icacls') say('processed file: ' + (t[1] || 'key.pem') + '\nSuccessfully processed 1 files; Failed processing 0 files'); return ''; }
  if (lc === 'rm' || lc === 'remove-item' || lc === 'out-file' || lc === 'set-content' || lc === 'out-null') return '';
  if (lc === 'mstsc') { okRun('mstsc'); return connectTo('rdp'); }
  if (lc === 'ssh') { okRun('ssh'); return connectTo('ssh', t); }
  // ---------- Azure CLI ----------
  if (lc === 'az') {
    pre('azure'); const words = []; for (let i = 1; i < t.length && !t[i].startsWith('-'); i++) words.push(t[i]); const sub = words.join(' '); const f = flags(t, 1 + words.length);
    if (t[1] === 'login') { R.login = true; okRun('az login'); return say('A web browser has been opened at https://login.microsoftonline.com/organizations/oauth2/v2.0/authorize. Please continue the login in the web browser.\n' + J([{ cloudName: 'AzureCloud', isDefault: true, name: 'Pay-As-You-Go (lab)', state: 'Enabled', tenantId: '00000000-1111-2222-3333-444444444444', user: { name: 'you@example.com', type: 'user' } }])); }
    if (sub.startsWith('account set') || sub.startsWith('account show')) return say(sub.startsWith('account show') ? J({ name: 'Pay-As-You-Go (lab)', state: 'Enabled', isDefault: true }) : '');
    if (!R.login) return err("ERROR: Please run 'az login' to setup account.");
    if (sub === 'group create') { const name = f.name || f.n; const loc = f.location || f.l; if (!name || !loc) return err('the following arguments are required: --name/-n, --location/-l'); R.rg = { name, loc }; okRun('az group create'); return say(J({ id: '/subscriptions/0000/resourceGroups/' + name, location: loc, name, properties: { provisioningState: 'Succeeded' }, tags: tagsFrom(f.tags) })); }
    if (sub === 'group delete') { if (!R.rg) return err('(ResourceGroupNotFound) Resource group could not be found.'); if (R.vm) R.vm.state = 'deleted'; okRun('az group delete'); const nm = R.rg.name; R.rg = null; syncDep(); return say(f['no-wait'] ? '' : 'Deleted ' + nm); }
    if (sub === 'vm create') {
      const rg = f['resource-group'] || f.g; if (!R.rg || rg !== R.rg.name) return err("(ResourceGroupNotFound) Resource group '" + (rg || '') + "' could not be found.");
      const size = f.size || 'Standard_DS1_v2'; const z = SZ['azure:' + size]; if (!z) return err("(SkuNotAvailable) The requested VM size '" + size + "' is not available in this lab. Pick a size from the plan.");
      const img = String(f.image || ''); const win = /windows/i.test(img); const os = win ? 'windows' : 'linux';
      if (win && !f['admin-password']) return err('An RDP password is required for Windows VMs: --admin-password.');
      if (win && z.ram < 2) return err('(BadRequest) The VM size does not have enough memory for the Windows image.');
      const nsgRule = String(f['nsg-rule'] || (win ? 'RDP' : 'SSH')).toUpperCase();
      const pub = f['public-ip-address'] !== '' && f['public-ip-address'] !== true;
      if (z.gpu && !quotaOk('azure')) return err('(QuotaExceeded) Operation could not be completed as it results in exceeding approved ' + z.fam + ' Family Cores quota. Location: ' + azApi(R.rg.loc) + ', Current Limit: 0, Current Usage: 0, Additional Required: ' + z.vcpu + '.');
      R.rules = nsgRule === 'NONE' ? [] : [{ name: 'default-allow-' + nsgRule.toLowerCase(), port: nsgRule === 'RDP' ? 3389 : 22, from: 'any' }];
      R.vm = { name: f.name || f.n, region: R.rg.loc, size, os, image: /nvidia/i.test(img) ? 'dl' : win ? 'win' : 'ubuntu', diskGB: +(f['os-disk-size-gb'] || (win ? 127 : 30)), diskType: /standard/i.test(f['storage-sku'] || '') ? 'budget' : 'fast', publicIp: pub, ip: pub ? '198.51.100.' + (30 + Math.floor(Math.random() * 180)) : null, spot: /spot/i.test(f.priority || ''), tags: tagsFrom(f.tags), state: 'running' };
      okRun('az vm create');
      if (nsgRule !== 'NONE') tout('w', 'WARNING: The default NSG rule opens ' + nsgRule + ' (port ' + R.rules[0].port + ') to any source. Pass --nsg-rule NONE and add your own rule.');
      syncDep();
      return say(J({ fqdns: '', id: '/subscriptions/0000/resourceGroups/' + R.rg.name + '/providers/Microsoft.Compute/virtualMachines/' + R.vm.name, location: R.vm.region, macAddress: '00-22-48-' + rnd(2).toUpperCase() + '-' + rnd(2).toUpperCase() + '-' + rnd(2).toUpperCase(), powerState: 'VM running', privateIpAddress: '10.0.0.4', publicIpAddress: R.vm.ip || '', resourceGroup: R.rg.name, zones: '' }));
    }
    if (!R.vm && /^(vm |network )/.test(sub)) return err("(ResourceNotFound) The Resource 'Microsoft.Compute/virtualMachines' under resource group '" + (f['resource-group'] || '') + "' was not found.");
    if (sub === 'network nsg rule create') {
      const ports = String(f['destination-port-ranges'] || '').split(/[\s,]+/).filter(Boolean).map(Number); const src = String(f['source-address-prefixes'] || '*');
      const from = /^(\*|internet|0\.0\.0\.0\/0|any)$/i.test(src) ? 'any' : src.indexOf(MYIP) === 0 ? 'myip' : src.endsWith('/32') ? 'myip' : 'any';
      if (!ports.length) return err('argument --destination-port-ranges: expected at least one argument');
      ports.forEach(pt => R.rules.push({ name: f.name || f.n, port: pt, from })); okRun('az network nsg rule create'); syncDep();
      return say(J({ access: 'Allow', destinationPortRanges: ports.map(String), direction: 'Inbound', name: f.name || f.n, priority: +(f.priority || 1000), protocol: 'Tcp', provisioningState: 'Succeeded', sourceAddressPrefix: src }));
    }
    if (sub === 'vm open-port') { const pt = +(f.port || 0); R.rules.push({ port: pt, from: 'any' }); okRun('az vm open-port'); syncDep(); tout('w', 'Port ' + pt + ' is now open to any source.'); return ''; }
    if (sub === 'vm auto-shutdown') { R.autoStop = !f.off; okRun('az vm auto-shutdown'); syncDep(); return say(J({ dailyRecurrence: { time: f.time || '1900' }, status: 'Enabled', taskType: 'ComputeVmShutdownTask', timeZoneId: 'UTC' })); }
    if (sub === 'vm extension set') { const z = SZ['azure:' + R.vm.size]; if (!z.gpu) return err('(VMExtensionProvisioningError) The NVIDIA driver extension needs a GPU VM size.'); R.ext = true; okRun('az vm extension set'); syncDep(); return say(J({ name: f.name, provisioningState: 'Succeeded', publisher: 'Microsoft.HpcCompute', typeHandlerVersion: f.name === 'NvidiaGpuDriverWindows' ? '1.9' : '1.6' })); }
    if (sub === 'backup vault create') { okRun('az backup vault create'); return say(J({ name: f.name, properties: { provisioningState: 'Succeeded' }, type: 'Microsoft.RecoveryServices/vaults' })); }
    if (sub === 'backup protection enable-for-vm') { R.backup = true; okRun('az backup protection enable-for-vm'); syncDep(); return say(J({ properties: { entityFriendlyName: R.vm.name, operation: 'ConfigureBackup', status: 'Completed' } })); }
    if (sub === 'vm show') { okRun('az vm show'); return say(f.query === 'publicIps' ? (R.vm.ip || '') : J({ name: R.vm.name, powerState: 'VM ' + (R.vm.state === 'deallocated' ? 'deallocated' : R.vm.state), publicIps: R.vm.ip, hardwareProfile: { vmSize: R.vm.size } })); }
    if (sub === 'vm stop') { R.vm.state = 'stopped'; syncDep(); tout('w', 'WARNING: The VM is stopped but still allocated, so you are still billed for compute. Use az vm deallocate to stop billing.'); return ''; }
    if (sub === 'vm deallocate') { R.vm.state = 'deallocated'; syncDep(); return ''; }
    if (sub === 'vm start') { R.vm.state = 'running'; syncDep(); return ''; }
    if (sub === 'vm list-usage') return say('Name                                      CurrentValue    Limit\n----------------------------------------  --------------  -------\nTotal Regional vCPUs                      ' + (R.vm ? SZ['azure:' + R.vm.size].vcpu : 0) + '               10\nStandard BS Family vCPUs                  0               10\nStandard DSv5 Family vCPUs                0               10\nStandard NCASv3_T4 Family vCPUs           0               0\nStandard NVADSA10v5 Family vCPUs          0               0\nStandard NCADS_A100_v4 Family vCPUs       0               0');
    return err("ERROR: '" + words.slice(0, 2).join(' ') + "' is misspelled or not recognized by the system.");
  }
  // ---------- Azure PowerShell ----------
  if (/-az/i.test(lc) || lc === 'connect-azaccount') {
    pre('azure'); const f = flags(t, 1);
    if (lc === 'connect-azaccount') { R.login = true; okRun('Connect-AzAccount'); return say('Account             SubscriptionName       TenantId                              Environment\n-------             ----------------       --------                              -----------\nyou@example.com     Pay-As-You-Go (lab)    00000000-1111-2222-3333-444444444444  AzureCloud'); }
    if (!R.login) return err('Run Connect-AzAccount to login.');
    if (lc === 'new-azresourcegroup') { R.rg = { name: f.name, loc: f.location }; okRun('New-AzResourceGroup'); return say('ResourceGroupName : ' + f.name + '\nLocation          : ' + f.location + '\nProvisioningState : Succeeded\nTags              : project, owner'); }
    if (lc === 'new-azvm') {
      if (!R.rg || f.resourcegroupname !== R.rg.name) return err("New-AzVM: Resource group '" + (f.resourcegroupname || '') + "' could not be found.");
      const z = SZ['azure:' + f.size]; if (!z) return err("New-AzVM: The requested size '" + f.size + "' is not available in this lab.");
      const win = /windows/i.test(f.image || ''); if (win && z.ram < 2) return err('New-AzVM: The VM size does not have enough memory for the Windows image.');
      if (z.gpu && !quotaOk('azure')) return err('New-AzVM: Operation could not be completed as it results in exceeding approved ' + z.fam + ' Family Cores quota. Current Limit: 0.');
      const ports = String(f.openports || (win ? '3389' : '22')).split(/[\s,]+/).filter(Boolean).map(Number);
      R.rules = ports.map(pt => ({ port: pt, from: 'any' }));
      R.vm = { name: f.name, region: f.location, size: f.size, os: win ? 'windows' : 'linux', image: win ? 'win' : 'ubuntu', diskGB: win ? 127 : 30, diskType: 'fast', publicIp: true, ip: '198.51.100.' + (30 + Math.floor(Math.random() * 180)), spot: /spot/i.test(f.priority || ''), tags: {}, state: 'running' };
      okRun('New-AzVM'); syncDep(); tout('w', 'WARNING: -OpenPorts allows ' + ports.join(', ') + ' from any source. Lock admin ports down next.');
      return say('ResourceGroupName        : ' + R.rg.name + '\nName                     : ' + f.name + '\nLocation                 : ' + f.location + '\nHardwareProfile.VmSize   : ' + f.size + '\nProvisioningState        : Succeeded\nFullyQualifiedDomainName : ' + f.name + '-' + rnd(4) + '.' + f.location + '.cloudapp.azure.com');
    }
    if (!R.vm && /azvm|aznetwork|aztag|azresource$|azpublic|azdisk/i.test(lc)) return err(p0 + ': The VM was not found. Create it first.');
    if (lc === 'get-azdisk') return '';
    if (lc === 'update-azdisk') {
      if (R.vm.state === 'running') return err('Update-AzDisk: Changing property diskSizeGB is not allowed while the VM is running. Stop (deallocate) the VM first.');
      if (T.pendDisk) R.vm.diskGB = Math.max(R.vm.diskGB, T.pendDisk); T.pendDisk = null; okRun('Update-AzDisk'); syncDep();
      return say('ResourceGroupName : ' + R.rg.name + '\nName              : ' + R.vm.name + '_OsDisk_1\nDiskSizeGB        : ' + R.vm.diskGB + '\nProvisioningState : Succeeded');
    }
    if (lc === 'get-aznetworksecuritygroup') return '';
    if (lc === 'set-aznetworksecuritygroup') {
      const how = T.pend || (/notcontains/i.test(rawCmd) ? 'remove' : 'myip'); T.pend = null;
      if (how === 'remove') R.rules = R.rules.filter(r => r.port !== 22 && r.port !== 3389); else R.rules.forEach(r => { if (r.port === 22 || r.port === 3389) r.from = 'myip'; });
      okRun('Set-AzNetworkSecurityGroup'); syncDep(); return say('Name              : ' + R.vm.name + '-nsg\nProvisioningState : Succeeded\nSecurityRules     : ' + (R.rules.map(ruleText).join(', ') || 'none'));
    }
    if (lc === 'get-aznetworkinterface' || lc === 'set-aznetworkinterface') return '';
    if (lc === 'remove-azpublicipaddress') { R.vm.publicIp = false; R.vm.ip = null; okRun('Remove-AzPublicIpAddress'); syncDep(); return ''; }
    if (lc === 'get-azvm') { if (f.status) return say('PowerState/' + (R.vm.state === 'deallocated' ? 'deallocated   VM deallocated' : R.vm.state === 'stopped' ? 'stopped   VM stopped' : 'running   VM running')); return ''; }
    if (lc === 'update-aztag') { const tg = T.env.tags || ''; const o = {}; (String(tg).match(/(\w+)\s*=\s*'([^']*)'/g) || []).forEach(x => { const [a, b] = x.split('='); o[a.trim()] = b.trim().replace(/'/g, ''); }); R.vm.tags = Object.keys(o).length ? o : { project: 'lab', owner: 'lab-user' }; okRun('Update-AzTag'); syncDep(); return say('Tags: ' + Object.entries(R.vm.tags).map(([a, b]) => a + '=' + b).join(', ')); }
    if (lc === 'new-azresource') { R.autoStop = true; okRun('New-AzResource'); syncDep(); return say('Name              : shutdown-computevm-' + R.vm.name + '\nResourceType      : microsoft.devtestlab/schedules\nProperties        : @{status=Enabled; dailyRecurrence=@{time=1900}; timeZoneId=' + CTRY().azTz + '}'); }
    if (lc === 'set-azvmextension') { if (!SZ['azure:' + R.vm.size].gpu) return err('Set-AzVMExtension: The NVIDIA driver extension needs a GPU VM size.'); R.ext = true; okRun('Set-AzVMExtension'); syncDep(); return say('RequestId IsSuccessStatusCode StatusCode ReasonPhrase\n--------- ------------------- ---------- ------------\n                         True         OK OK'); }
    if (/recoveryservices/i.test(lc)) { if (lc === 'enable-azrecoveryservicesbackupprotection') { R.backup = true; okRun('Enable-AzRecoveryServicesBackupProtection'); syncDep(); return say('WorkloadName  Operation        Status     StartTime\n' + R.vm.name + '        ConfigureBackup  Completed  04/12/2026 14:10:02'); } return ''; }
    if (lc === 'get-azpublicipaddress') { okRun('Get-AzPublicIpAddress'); return say(R.vm.ip || ''); }
    if (lc === 'stop-azvm') { R.vm.state = f.stayprovisioned ? 'stopped' : 'deallocated'; syncDep(); if (f.stayprovisioned) tout('w', 'WARNING: -StayProvisioned keeps the VM allocated, so compute is still billed.'); return say('OperationId : ' + rnd(8) + '\nStatus      : Succeeded'); }
    if (lc === 'start-azvm') { R.vm.state = 'running'; syncDep(); return say('Status : Succeeded'); }
    if (lc === 'remove-azresourcegroup') { if (R.vm) R.vm.state = 'deleted'; okRun('Remove-AzResourceGroup'); syncDep(); return say('True'); }
    return err(p0 + ': The term is not recognised in this simulator. Type help.');
  }
  // ---------- gcloud ----------
  if (lc === 'gcloud') {
    pre('gcp'); const pw = t.slice(1).filter(x => !x.startsWith('-')); const sub = pw.slice(0, 4).join(' '); const f = flags(t, 1); const zone = f.zone || T.env.ZONE || PROV.gcp.zone; const proj = R.project || T.env.PROJECT_ID || 'your-project-id';
    if (sub.startsWith('auth login')) { R.login = true; okRun('gcloud auth login'); return say('Your browser has been opened to visit:\n    https://accounts.google.com/o/oauth2/auth?response_type=code&client_id=...\n\nYou are now logged in as [you@example.com].'); }
    if (sub.startsWith('config set')) { if (pw[2] === 'project') R.project = pw[3]; okRun('gcloud config set'); return say('Updated property [' + (pw[2] === 'project' ? 'core/project' : 'core/' + pw[2]) + '].'); }
    if (!R.login) return err('ERROR: (gcloud) You do not currently have an active account selected. Run: $ gcloud auth login');
    if (sub.startsWith('services enable')) { okRun('gcloud services enable'); return say('Operation "operations/acf.p2-' + rnd(8) + '" finished successfully.'); }
    if (sub.startsWith('projects describe')) return say('123456789012');
    if (sub.startsWith('projects add-iam-policy-binding')) { R.iamSched = true; okRun('gcloud projects add-iam-policy-binding'); return say('Updated IAM policy for project [' + proj + '].\nbindings:\n- members:\n  - serviceAccount:service-123456789012@compute-system.iam.gserviceaccount.com\n  role: roles/compute.instanceAdmin.v1'); }
    if (sub.startsWith('compute firewall-rules create')) {
      const name = pw[3]; const rules = String(f.rules || f.allow || '').split(',').map(x => +x.split(':')[1]).filter(Boolean); const src = String(f['source-ranges'] || '0.0.0.0/0');
      if (!name) return err('ERROR: (gcloud.compute.firewall-rules.create) argument NAME: Must be specified.');
      if (R.rules.some(r => r.name === name)) return err("ERROR: (gcloud.compute.firewall-rules.create) Could not fetch resource:\n - The resource 'projects/" + proj + "/global/firewalls/" + name + "' already exists");
      const from = src.indexOf('35.235.240.0/20') >= 0 ? 'iap' : src === '0.0.0.0/0' ? 'any' : 'myip';
      const tags = String(f['target-tags'] || '').split(',').filter(Boolean);
      rules.forEach(pt => R.rules.push({ name, port: pt, from, tags })); okRun('gcloud compute firewall-rules create'); syncDep();
      return say('Creating firewall...done.\nNAME                NETWORK  DIRECTION  PRIORITY  ALLOW                DENY  DISABLED\n' + (name + '                    ').slice(0, 20) + 'default  INGRESS    1000      ' + (f.rules || f.allow) + '      False');
    }
    if (sub.startsWith('compute firewall-rules delete')) { const names = pw.slice(3); R.rules = R.rules.filter(r => !names.includes(r.name)); okRun('gcloud compute firewall-rules delete'); syncDep(); return say(names.map(n => 'Deleted [https://www.googleapis.com/compute/v1/projects/' + proj + '/global/firewalls/' + n + '].').join('\n')); }
    if (sub.startsWith('compute firewall-rules list')) return say('NAME               NETWORK  DIRECTION  PRIORITY  ALLOW\n' + R.rules.map(r => (r.name + '                   ').slice(0, 19) + 'default  INGRESS    1000      tcp:' + r.port + (r.from === 'any' ? '  (0.0.0.0/0)' : r.from === 'iap' ? '  (35.235.240.0/20)' : '  (your IP)')).join('\n'));
    if (sub.startsWith('compute instances create')) {
      const name = pw[3]; const mt = f['machine-type'] || 'n1-standard-1'; const z = SZ['gcp:' + mt];
      if (!name) return err('ERROR: (gcloud.compute.instances.create) argument INSTANCE_NAMES: Must be specified.');
      if (!z) return err("ERROR: (gcloud.compute.instances.create) Could not fetch resource:\n - Invalid value for field 'resource.machineType': '" + mt + "'. Pick a machine type from the plan.");
      if (z.gpu && String(f['maintenance-policy'] || '').toUpperCase() !== 'TERMINATE') return err('ERROR: (gcloud.compute.instances.create) Could not fetch resource:\n - Instances with guest accelerators do not support live migration.');
      const fam = String(f['image-family'] || ''); const win = /windows/.test(fam);
      if (win && z.ram < 2) return err("ERROR: (gcloud.compute.instances.create) Could not fetch resource:\n - Windows images need a machine type with at least 2 GB of memory.");
      if (z.gpu && !quotaOk('gcp')) return err("ERROR: (gcloud.compute.instances.create) Could not fetch resource:\n - Quota 'GPUS_ALL_REGIONS' exceeded. Limit: 0.0 globally.");
      const pub = !f['no-address'];
      const tg = String(f.tags || '').split(',').filter(Boolean);
      R.vm = { name, region: zone.replace(/-[a-z]$/, ''), zone, size: mt, os: win ? 'windows' : 'linux', image: /deeplearning|cu12/.test(fam + (f['image-project'] || '')) ? 'dl' : win ? 'win' : 'ubuntu', diskGB: parseInt(f['boot-disk-size'] || (win ? 50 : 10)), diskType: /standard/.test(f['boot-disk-type'] || '') ? 'budget' : 'fast', publicIp: pub, ip: pub ? CTRY().ip.gcp + (10 + Math.floor(Math.random() * 200)) + '.' + (10 + Math.floor(Math.random() * 200)) : null, spot: /spot/i.test(f['provisioning-model'] || ''), vws: /vws/.test(f.accelerator || ''), timeLimit: !!f['max-run-duration'], tags: tagsFrom(String(f.labels || '').split(',')), state: 'running', netTags: tg };
      okRun('gcloud compute instances create'); syncDep();
      return say('Created [https://www.googleapis.com/compute/v1/projects/' + proj + '/zones/' + zone + '/instances/' + name + '].\nNAME       ZONE            MACHINE_TYPE    PREEMPTIBLE  INTERNAL_IP  EXTERNAL_IP    STATUS\n' + name + '  ' + zone + '  ' + mt + '  ' + (R.vm.spot ? 'true' : '') + '         10.154.0.2   ' + (R.vm.ip || '') + '  RUNNING');
    }
    if (!R.vm && /^compute (instances|disks|ssh|reset|start-iap)/.test(sub)) return err('ERROR: (gcloud.compute) Could not fetch resource:\n - The resource \'projects/' + proj + '/zones/' + zone + '/instances/' + (pw[3] || pw[2] || '') + '\' was not found');
    if (sub.startsWith('compute resource-policies create')) { if (pw[3] === 'instance-schedule') R.schedPolicy = true; okRun('gcloud compute resource-policies create'); return say('Created [https://www.googleapis.com/compute/v1/projects/' + proj + '/regions/' + (f.region || T.env.REGION || PROV.gcp.region) + '/resourcePolicies/' + pw[4] + '].'); }
    if (sub.startsWith('compute instances add-resource-policies')) { if (!R.iamSched) tout('w', 'Note: without the IAM binding for the Compute Engine service agent, the schedule cannot start or stop the VM.'); R.autoStop = true; okRun('gcloud compute instances add-resource-policies'); syncDep(); return say('Updated [https://www.googleapis.com/compute/v1/projects/' + proj + '/zones/' + zone + '/instances/' + R.vm.name + '].'); }
    if (sub.startsWith('compute disks add-resource-policies')) { R.backup = true; okRun('gcloud compute disks add-resource-policies'); syncDep(); return say('Updated [https://www.googleapis.com/compute/v1/projects/' + proj + '/zones/' + zone + '/disks/' + R.vm.name + '].'); }
    if (sub.startsWith('compute instances describe')) { okRun('gcloud compute instances describe'); return say(/natIP/.test(f.format || '') ? (R.vm.ip || '') : 'name: ' + R.vm.name + '\nstatus: ' + (R.vm.state === 'running' ? 'RUNNING' : 'TERMINATED')); }
    if (sub.startsWith('compute instances stop')) { R.vm.state = 'deallocated'; syncDep(); return say('Stopping instance(s) ' + R.vm.name + '...done.'); }
    if (sub.startsWith('compute instances start')) { R.vm.state = 'running'; syncDep(); return say('Starting instance(s) ' + R.vm.name + '...done.'); }
    if (sub.startsWith('compute instances delete')) { R.vm.state = 'deleted'; okRun('gcloud compute instances delete'); syncDep(); return say('Deleted [https://www.googleapis.com/compute/v1/projects/' + proj + '/zones/' + zone + '/instances/' + R.vm.name + '].'); }
    if (sub.startsWith('compute resource-policies delete')) return say('Deleted resource policy.');
    if (sub.startsWith('compute reset-windows-password')) { okRun('gcloud compute reset-windows-password'); return say('ip_address: ' + (R.vm.ip || '10.154.0.2') + '\npassword:   p7#Qx' + rnd(6) + 'Lm!\nusername:   labadmin'); }
    if (sub.startsWith('compute start-iap-tunnel')) { okRun('gcloud compute start-iap-tunnel'); const ok = liveRules().some(r => r.from === 'iap' && r.port === 3389); return ok ? say('Testing if tunnel connection works.\nTesting if tunnel connection works...done.\nListening on port [3389].\nNow point Remote Desktop at localhost:3389 (simulated).') : err('ERROR: (gcloud.compute.start-iap-tunnel) Error while connecting [4003: \'failed to connect to backend\']. Add a firewall rule allowing tcp:3389 from 35.235.240.0/20.'); }
    if (sub.startsWith('compute ssh')) { okRun('gcloud compute ssh'); return connectTo('ssh', t, !!f['tunnel-through-iap']); }
    return err('ERROR: (gcloud) Invalid choice: \'' + t.slice(1, 4).join(' ') + '\'. This simulator knows the commands in help.');
  }
  // ---------- AWS CLI ----------
  if (lc === 'aws') {
    pre('aws'); const svc = t[1], op = t[2]; const f = flags(t, 3);
    if (svc === 'configure') { R.login = true; return say('AWS Access Key ID [None]: ****************\nAWS Secret Access Key [None]: ****************\nDefault region name [None]: ' + PROV.aws.region + '\nDefault output format [None]: json'); }
    if (svc === 'sts' && op === 'get-caller-identity') { R.login = true; okRun('aws sts get-caller-identity'); return say(f.query === 'Account' ? '111122223333' : J({ UserId: 'AIDA' + rnd(12).toUpperCase(), Account: '111122223333', Arn: 'arn:aws:iam::111122223333:user/you' })); }
    if (!R.login) return err('Unable to locate credentials. You can configure credentials by running "aws configure".');
    if (svc === 'ec2' && op === 'create-key-pair') { R.keypair = f['key-name']; okRun('aws ec2 create-key-pair'); if (!cap && !/KeyMaterial/.test(f.query || '')) say(J({ KeyFingerprint: 'a1:b2:' + rnd(4), KeyName: f['key-name'], KeyPairId: 'key-0' + rnd(16) })); return '-----BEGIN RSA PRIVATE KEY-----'; }
    if (svc === 'ec2' && op === 'describe-vpcs') { okRun('aws ec2 describe-vpcs'); return say('vpc-0a1b2c3d4e5f60718'); }
    if (svc === 'ec2' && op === 'create-security-group') { R.sg = 'sg-0' + rnd(16); R.rules = []; okRun('aws ec2 create-security-group'); return say(/GroupId/.test(f.query || '') ? R.sg : J({ GroupId: R.sg })); }
    if (svc === 'ec2' && op === 'authorize-security-group-ingress') {
      if (!R.sg || f['group-id'] !== R.sg) return err("An error occurred (InvalidGroup.NotFound) when calling the AuthorizeSecurityGroupIngress operation: The security group '" + (f['group-id'] || '') + "' does not exist");
      if (f['ip-permissions']) { const ps2 = String(f['ip-permissions']); (ps2.match(/FromPort=(\d+)/g) || []).forEach(x => R.rules.push({ port: +x.split('=')[1], from: /0\.0\.0\.0\/0/.test(ps2) ? 'any' : 'myip' })); }
      else { const cidr = String(f.cidr || ''); R.rules.push({ port: +f.port, from: cidr === '0.0.0.0/0' ? 'any' : 'myip' }); }
      okRun('aws ec2 authorize-security-group-ingress'); syncDep();
      return say(J({ Return: true, SecurityGroupRules: R.rules.slice(-1).map(r => ({ SecurityGroupRuleId: 'sgr-0' + rnd(12), IpProtocol: 'tcp', FromPort: r.port, ToPort: r.port, CidrIpv4: r.from === 'any' ? '0.0.0.0/0' : MYIP + '/32' })) }));
    }
    if (svc === 'iam') { if (op === 'create-role') { okRun('aws iam create-role'); return say(J({ Role: { RoleName: f['role-name'], Arn: 'arn:aws:iam::111122223333:role/' + f['role-name'] } })); } if (op === 'add-role-to-instance-profile') { R.iam = true; okRun('aws iam add-role-to-instance-profile'); } return ''; }
    if (svc === 'ec2' && op === 'run-instances') {
      const ty = f['instance-type']; const z = SZ['aws:' + ty]; if (!z) return err('An error occurred (InvalidParameterValue) when calling the RunInstances operation: Invalid value \'' + ty + '\' for InstanceType in this lab.');
      if (!R.keypair || f['key-name'] !== R.keypair) return err("An error occurred (InvalidKeyPair.NotFound) when calling the RunInstances operation: The key pair '" + (f['key-name'] || '') + "' does not exist");
      if (!R.sg || f['security-group-ids'] !== R.sg) return err("An error occurred (InvalidGroup.NotFound) when calling the RunInstances operation: The security group '" + (f['security-group-ids'] || '') + "' does not exist");
      const ami = String(f['image-id'] || ''); const win = /windows/i.test(ami);
      if (win && z.ram < 2) return err('An error occurred (InvalidParameterCombination) when calling the RunInstances operation: The instance type does not have enough memory for this Windows AMI.');
      if (z.gpu && !quotaOk('aws')) return err('An error occurred (VcpuLimitExceeded) when calling the RunInstances operation: You have requested more vCPU capacity than your current vCPU limit of 0 allows for the instance bucket that the specified instance type belongs to.');
      const vs = (String(f['block-device-mappings'] || '').match(/VolumeSize=(\d+)/) || [])[1];
      const tg = {}; (String(f['tag-specifications'] || '').match(/Key=(\w+),Value=([\w.-]+)/g) || []).forEach(x => { const mm = x.match(/Key=(\w+),Value=([\w.-]+)/); if (mm[1] !== 'Name') tg[mm[1]] = mm[2]; });
      const nm = (String(f['tag-specifications'] || '').match(/Key=Name,Value=([\w.-]+)/) || [])[1] || 'instance';
      const pub = !f['no-associate-public-ip-address'];
      R.vm = { name: nm, region: T.env.AWS_REGION || PROV.aws.region, size: ty, os: win ? 'windows' : 'linux', image: /deeplearning/.test(ami) ? 'dl' : win ? 'win' : 'ubuntu', diskGB: +(vs || (win ? 30 : 8)), diskType: 'fast', publicIp: pub, ip: pub ? CTRY().ip.aws + (10 + Math.floor(Math.random() * 200)) + '.' + (10 + Math.floor(Math.random() * 200)) : null, spot: /spot/i.test(f['instance-market-options'] || ''), iid: 'i-0' + rnd(16), tags: tg, state: 'running', grid: /grid/i.test(f['user-data'] || '') };
      if (R.vm.grid) R.ext = true; if (tg.backup) R.vmBackupTag = true;
      okRun('aws ec2 run-instances'); syncDep();
      return say(/InstanceId/.test(f.query || '') ? R.vm.iid : J({ Instances: [{ InstanceId: R.vm.iid, InstanceType: ty, State: { Code: 0, Name: 'pending' }, Placement: { AvailabilityZone: (T.env.AWS_REGION || PROV.aws.region) + 'a' } }] }));
    }
    if (!R.vm && /instances|password|ssm/.test(op || '')) return err('An error occurred (InvalidInstanceID.NotFound): The instance ID does not exist');
    if (svc === 'ec2' && op === 'wait') { okRun('aws ec2 wait'); if (t[3] === 'instance-terminated') { R.vm.state = 'deleted'; syncDep(); } return ''; }
    if (svc === 'ec2' && op === 'describe-instances') { okRun('aws ec2 describe-instances'); return say(/PublicIpAddress/.test(f.query || '') ? (R.vm.ip || 'None') : J({ Reservations: [{ Instances: [{ InstanceId: R.vm.iid, State: { Name: R.vm.state === 'deallocated' ? 'stopped' : R.vm.state }, PublicIpAddress: R.vm.ip }] }] })); }
    if (svc === 'cloudwatch' && op === 'put-metric-alarm') { R.autoStop = true; okRun('aws cloudwatch put-metric-alarm'); syncDep(); return ''; }
    if (svc === 'cloudwatch') return '';
    if (svc === 'dlm') { if (op === 'create-lifecycle-policy') { R.backup = true; okRun('aws dlm create-lifecycle-policy'); syncDep(); return say(J({ PolicyId: 'policy-0' + rnd(16) })); } return say(J({ RoleArn: 'arn:aws:iam::111122223333:role/AWSDataLifecycleManagerDefaultRole' })); }
    if (svc === 'ec2' && op === 'get-password-data') { okRun('aws ec2 get-password-data'); return say('Xq7' + rnd(4) + '%Kp9;Lw' + rnd(5)); }
    if (svc === 'ec2' && op === 'stop-instances') { R.vm.state = 'deallocated'; syncDep(); return say(J({ StoppingInstances: [{ InstanceId: R.vm.iid, CurrentState: { Name: 'stopping' }, PreviousState: { Name: 'running' } }] })); }
    if (svc === 'ec2' && op === 'start-instances') { R.vm.state = 'running'; syncDep(); return say(J({ StartingInstances: [{ InstanceId: R.vm.iid, CurrentState: { Name: 'pending' } }] })); }
    if (svc === 'ec2' && op === 'terminate-instances') { R.vm.state = 'deleted'; okRun('aws ec2 terminate-instances'); syncDep(); return say(J({ TerminatingInstances: [{ InstanceId: R.vm.iid, CurrentState: { Name: 'shutting-down' }, PreviousState: { Name: 'running' } }] })); }
    if (svc === 'ec2' && (op === 'delete-security-group' || op === 'delete-key-pair')) { if (op === 'delete-key-pair') return say(J({ Return: true, KeyPairId: 'key-0' + rnd(16) })); return ''; }
    if (svc === 'ssm' && op === 'start-session') { okRun('aws ssm start-session'); if (!R.iam) return err('An error occurred (TargetNotConnected) when calling the StartSession operation: ' + R.vm.iid + ' is not connected. Attach the EC2-SSM-Role instance profile.'); if (/PortForwarding/.test(rawCmd)) return say('Starting session with SessionId: you-' + rnd(16) + '\nPort 13389 opened for sessionId you-' + rnd(8) + '.\nWaiting for connections...\nNow point Remote Desktop at localhost:13389 (simulated).'); return connectTo('ssm'); }
    if (svc === 'service-quotas' && op === 'request-service-quota-increase') { S.portal.quotaOk = S.portal.quotaOk || {}; S.portal.quotaOk.aws = true; say(J({ RequestedQuota: { ServiceCode: f['service-code'] || 'ec2', QuotaCode: f['quota-code'] || 'L-DB2E81BA', QuotaName: 'Running On-Demand G and VT instances', DesiredValue: +(f['desired-value'] || 8), Status: 'APPROVED' } })); tout('m', 'Simulator: approved at once. In real life it can take from a few hours to a few days.'); return ''; }
    if (svc === 'service-quotas') return say(J({ Quota: { QuotaName: 'Running On-Demand G and VT instances', Value: quotaOk('aws') ? 64.0 : 0.0, Unit: 'None' } }));
    return err('aws: error: argument operation: Invalid choice for "' + (svc || '') + ' ' + (op || '') + '" in this simulator. Type help.');
  }
  if (lc === 'nvidia-smi') return err(ps ? "nvidia-smi: The term 'nvidia-smi' is not recognized. Run it on the VM after you connect." : 'nvidia-smi: command not found (run it on the VM after you connect)');
  return err(ps ? p0 + ": The term '" + p0 + "' is not recognized as a name of a cmdlet, function, script file, or executable program." : 'bash: ' + p0 + ': command not found');
}
function tagsFrom(v) { const o = {}; [].concat(v || []).join(' ').split(/[\s,]+/).forEach(x => { const [a, b] = x.split('='); if (a && b) o[a] = b; }); return o; }
function connectTo(kind, t, iap) {
  const R = S.term.res; const v = R.vm;
  if (!v || v.state === 'deleted') return err(kind === 'rdp' ? 'Remote Desktop cannot find the computer.' : 'ssh: Could not resolve hostname: No such host is known.');
  if (v.state !== 'running') return err((kind === 'rdp' ? 'Remote Desktop' : 'ssh') + ': connect to host port ' + (kind === 'rdp' ? 3389 : 22) + ': Connection timed out (the VM is stopped)');
  const port = v.os === 'windows' ? 3389 : 22;
  if (kind !== 'ssm' && !iap) {
    if (!v.publicIp) return err('ssh: connect to host ' + (v.ip || '10.0.0.4') + ' port ' + port + ': No route to host (no public IP: use ' + PROV[R.p].secure + ')');
    const allowed = liveRules().some(r => r.port === port && (r.from === 'any' || r.from === 'myip'));
    if (!allowed) return err((kind === 'rdp' ? 'Remote Desktop' : 'ssh') + ': connect to host ' + v.ip + ' port ' + port + ': Operation timed out\n(the firewall has no rule allowing your IP on port ' + port + ')');
  }
  if (iap && !liveRules().some(r => r.from === 'iap' && r.port === port)) return err("ERROR: (gcloud.compute.start-iap-tunnel) Error while connecting [4003: 'failed to connect to backend']. Allow tcp:" + port + ' from 35.235.240.0/20.');
  if (v.os === 'windows' || kind === 'rdp') { tout('g', 'Remote Desktop session to ' + (v.ip || 'the VM') + ' opened (simulated). Sign in with the admin account.'); return ''; }
  const user = { azure: 'azureuser', gcp: 'you', aws: 'ubuntu' }[R.p];
  S.term.remote = { user: kind === 'ssm' ? 'ssm-user' : user, host: R.p === 'aws' ? 'ip-172-31-' + (10 + Math.floor(Math.random() * 40)) + '-' + (10 + Math.floor(Math.random() * 200)) : v.name };
  tout('g', (iap ? 'External IP address was not found; defaulting to using IAP tunneling.\n' : '') + 'Welcome to Ubuntu 24.04.3 LTS (GNU/Linux 6.14.0-1012-' + { azure: 'azure', gcp: 'gcp', aws: 'aws' }[R.p] + ' x86_64)\n\n  System load:  0.08          Memory usage: 6%\n  Usage of /:   9.4% of ' + v.diskGB + 'GB\n\nType exit to return to your own machine.');
  return '';
}
function remoteCmd(cmd) {
  const R = S.term.res; const v = R.vm; const z = SZ[R.p + ':' + v.size]; const c = cmd.trim();
  if (/^(exit|logout)$/.test(c)) { S.term.remote = null; tout('m', 'Connection closed.'); return true; }
  if (/^(az|gcloud|aws|[A-Z][a-z]+-Az\w+|[A-Z]{2,}=|\$|export )/.test(c)) { tout('w', 'You are still inside the VM. That command runs on your own machine: type exit first.'); return false; }
  if (/^nvidia-smi/.test(c)) {
    if (!z.gpu) { tout('e', 'Command \'nvidia-smi\' not found. This VM has no GPU.'); return true; }
    if (!(v.image === 'dl' || R.ext || v.vws)) { tout('e', "Command 'nvidia-smi' not found, but can be installed with:\nsudo apt install nvidia-utils-580-server\n(The GPU is attached but no NVIDIA driver is installed. Use a GPU image or the driver extension.)"); return true; }
    const g = z.gpu; const mem = (g.n > 1 ? g.vram / g.n : g.vram) * 1024;
    tout('', '+-----------------------------------------------------------------------------------------+\n| NVIDIA-SMI 580.82.07              Driver Version: 580.82.07      CUDA Version: 13.0     |\n|-----------------------------------------+------------------------+----------------------+\n| GPU  Name                 Persistence-M | Bus-Id          Disp.A | Volatile Uncorr. ECC |\n|=========================================+========================+======================|\n' + Array.from({ length: g.n }, (_, i) => '|   ' + i + '  ' + ((g.smi || g.model).replace('NVIDIA ', '') + '                          ').slice(0, 26) + '    On | 00000000:00:' + (i + 4).toString(16).padStart(2, '0') + '.0 Off |                    0 |\n| N/A   34C    P8             16W /  72W  |       1MiB / ' + String(Math.round(mem)).padStart(6) + 'MiB |      0%      Default |').join('\n') + '\n+-----------------------------------------------------------------------------------------+');
    return true;
  }
  if (/^python3? -c/.test(c)) { tout('', (v.image === 'dl' || R.ext) && z.gpu ? 'True' : (/torch/.test(c) ? "Traceback (most recent call last):\nModuleNotFoundError: No module named 'torch'" : '')); return true; }
  if (/^(free)/.test(c)) { tout('', '               total        used        free\nMem:           ' + z.ram + 'Gi       0.4Gi       ' + (z.ram - 0.4).toFixed(1) + 'Gi'); return true; }
  if (/^nproc/.test(c)) { tout('', String(z.vcpu)); return true; }
  if (/^df/.test(c)) { tout('', 'Filesystem      Size  Used Avail Use% Mounted on\n/dev/root        ' + v.diskGB + 'G  2.9G   ' + (v.diskGB - 3) + 'G  10% /'); return true; }
  if (/^(uname|hostname|whoami|lsb_release)/.test(c)) { tout('', { uname: 'Linux ' + S.term.remote.host + ' 6.14.0 x86_64 GNU/Linux', hostname: S.term.remote.host, whoami: S.term.remote.user, lsb_release: 'Ubuntu 24.04.3 LTS' }[c.split(' ')[0]]); return true; }
  if (/^sudo apt/.test(c)) { tout('', 'Hit:1 http://archive.ubuntu.com/ubuntu noble InRelease\nReading package lists... Done (simulated)'); return true; }
  if (/^sudo shutdown|^sudo poweroff/.test(c)) { S.term.remote = null; v.state = R.p === 'azure' ? 'stopped' : 'deallocated'; syncDep(); tout('w', R.p === 'azure' ? 'Shut down from inside the OS. Azure shows "Stopped": the VM is still allocated and still billed. Use az vm deallocate.' : 'Instance stopped. Compute billing stops; the disk is still billed.'); return true; }
  tout('m', c.split(' ')[0] + ': simulated VM shell supports nvidia-smi, free -h, nproc, df -h, uname -a, python3 -c, sudo shutdown and exit.');
  return true;
}
Object.assign(ACT, {
  tType: el => { const s = S.term.steps[+el.dataset.i]; const i = $('#tIn'); if (i) { i.value = s.cmd; i.style.height = 'auto'; i.style.height = Math.min(260, i.scrollHeight) + 'px'; i.focus(); } },
  tRun: () => { const i = $('#tIn'); if (!i) return; const v = i.value; i.value = ''; termRun(v); renderTerm(); },
  tClear: () => { S.term.lines = []; renderTerm(); },
  tReset: () => { termLoad(true); renderTerm(); },
  tCopyAll: () => copyText(scriptText(S.term.prov, S.term.shell)),
  tDownload: () => download('deploy-' + S.term.prov + '-' + want(S.term.prov).name + (S.term.shell === 'ps' ? '.ps1' : '.sh'), scriptText(S.term.prov, S.term.shell))
});
function simKey(e) {
  const el = e.target; if (!el || el.id !== 'tIn') return;
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ACT.tRun(); return; }
  const H = S.term.hist; if (!H.length) return;
  if (e.key === 'ArrowUp' && !el.value.includes('\n')) { e.preventDefault(); S.term.hi = S.term.hi < 0 ? H.length - 1 : Math.max(0, S.term.hi - 1); el.value = H[S.term.hi]; }
  if (e.key === 'ArrowDown' && !el.value.includes('\n')) { e.preventDefault(); if (S.term.hi < 0) return; S.term.hi++; if (S.term.hi >= H.length) { S.term.hi = -1; el.value = ''; } else el.value = H[S.term.hi]; }
}
