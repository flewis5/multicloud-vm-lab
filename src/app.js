// ---- app.js ----
// ================= UTILITIES =================
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ICONS = {
  start: 'M4 11l8-7 8 7v9H4z M10 20v-6h4v6',
  basics: 'M12 3l9 4.5-9 4.5-9-4.5z M3 12l9 4.5 9-4.5 M3 16.5l9 4.5 9-4.5',
  arrow: 'M5 12h14 M13 6l6 6-6 6',
  plan: 'M9 4h6 M9 4a2 2 0 0 0-2 2v0h10v0a2 2 0 0 0-2-2 M7 6H5v15h14V6h-2 M9 11h6 M9 15h4',
  portal: 'M3 4h18v14H3z M3 8h18 M7 12h4 M7 15h7 M15 12h2',
  script: 'M3 5h18v14H3z M7 10l3 2-3 2 M12 15h5',
  costs: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M15 8.5c-.6-1-1.7-1.5-3-1.5-1.7 0-3 .9-3 2.3 0 3 6 1.7 6 4.6 0 1.4-1.3 2.4-3 2.4-1.4 0-2.6-.6-3.2-1.6 M12 5.5V7 M12 17v1.5',
  missions: 'M5 21V4 M5 4h11l-2 4 2 4H5',
  academy: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z M4 21V5 M8 7h7',
  interview: 'M4 4h16v12H8l-4 4z M8 9h8 M8 12h5',
  web: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18z M3 12h18 M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9 M12 3c-2.5 2.6-3.8 5.6-3.8 9s1.3 6.4 3.8 9',
  dev: 'M8 7l-5 5 5 5 M16 7l5 5-5 5 M14 4l-4 16',
  biz: 'M4 8h16v12H4z M9 8V5h6v3 M4 13h16 M11 13v2h2v-2',
  desk: 'M3 4h18v12H3z M8 20h8 M12 16v4',
  design: 'M12 3a9 9 0 0 0 0 18c1.4 0 2-1 2-2s-1-1.6-1-2.6 1-1.4 2-1.4h2a4 4 0 0 0 4-4C21 6.7 17 3 12 3z M7.5 11h.01 M10 7h.01 M15 7.5h.01',
  airun: 'M4 5h16v11H9l-5 4z M9 10.5h.01 M12.5 10.5h.01 M16 10.5h.01',
  aitrain: 'M7 7h10v10H7z M10 10h4v4h-4z M9 3v4 M15 3v4 M9 17v4 M15 17v4 M3 9h4 M3 15h4 M17 9h4 M17 15h4',
  laptop: 'M5 6h14v9H5z M3 18h18',
  user: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21a8 8 0 0 1 16 0',
  cloud: 'M7 18h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.3 9.3 4.4 4.4 0 0 0 7 18z',
  shield: 'M12 3l8 3v6c0 4.6-3.4 8.3-8 9-4.6-.7-8-4.4-8-9V6z',
  server: 'M4 4h16v6H4z M4 14h16v6H4z M8 7h.01 M8 17h.01 M12 7h4 M12 17h4',
  disk: 'M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3z M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6',
  lock: 'M6 11h12v10H6z M8 11V7a4 4 0 0 1 8 0v4',
  copy: 'M8 8h12v12H8z M4 16V4h12',
  check: 'M5 12l5 5 9-10'
};
const icon = (k, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[k] || ''}"/></svg>`;

let toastT = null;
function toast(msg) { const t = $('#toast'); if (!t) return; t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }
function modal(html) { const m = $('#modal'); m.innerHTML = `<div class="scrim" data-a="closeModal"></div><div class="dialog" role="dialog" aria-modal="true">${html}</div>`; m.hidden = false; const f = m.querySelector('button,input,select'); if (f) f.focus(); }
function closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; }
async function copyText(txt) { try { await navigator.clipboard.writeText(txt); toast('Copied to the clipboard'); } catch (e) { toast('Copy was blocked here. Select the text and copy it yourself.'); } }
const topLevel = (() => { try { return window.self === window.top; } catch (e) { return false; } })();
function download(name, text) {
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); } catch (e) { toast('Download is not available here. Use Copy.'); }
}

// ================= STATE =================
const KEY = 'cvlab:v1';
function defaultPlan(objId) {
  const o = OBJ.find(x => x.id === objId) || OBJ[0];
  return { obj: o.id, tier: 1, os: o.os, sched: o.sched, hDay: 10, days: 22, burst: 60, model: 'payg', diskGB: o.disk, diskType: o.diskType,
    egress: { web: 50, dev: 5, biz: 10, desk: 10, design: 20, airun: 50, aitrain: 10 }[o.id] || 10, publicIp: o.publicIp,
    access: ['biz', 'desk', 'design'].includes(o.id) ? 'secure' : 'myip', ahb: false, ans: 1, aiParams: 8, aiBits: o.ai === 'train' ? 4 : 16, aiTask: o.ai === 'train' ? 'lora' : 'run' };
}
function freshState() {
  const c = detectCountry();
  return { tab: 'start', country: c, cur: COUNTRIES[c].cur, fx: PRICE_META.fx, spot: 60, c1: { azure: 36, gcp: 37, aws: 35 }, c3: { azure: 56, gcp: 55, aws: 55 },
    plan: defaultPlan('web'), prov: 'azure', planned: false, costProv: 'all',
    portal: { prov: 'azure', sec: 0, forms: {}, show: {}, checked: false, newAcct: false },
    term: { prov: 'azure', shell: 'bash', lines: [], env: {}, done: [], remote: null, hist: [], hi: -1 },
    deps: {}, mission: null, missionsDone: {}, mLevel: 'all', mObj: 'all', mHide: false, tProv: 'all', tLevel: 'all', tHide: false, tickets: {}, quiz: {}, iv: {}, mod: 'm1', ivTopic: 'all', costView: 'plan', done: {},
    bg: 'default', bgCustom: '#0f7c8b', bx: { i: 0, p: 'azure' } };
}
let S = freshState();
function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) { const v = JSON.parse(raw); S = Object.assign(freshState(), v); S.plan = Object.assign(defaultPlan(S.plan && S.plan.obj), S.plan || {}); if (!v.country) S.cur = COUNTRIES[S.country].cur; } } catch (e) { /* storage may be unavailable */ }
  try { if (window.claude && window.claude.hot && window.claude.hot.data && window.claude.hot.data.S) S = Object.assign(S, window.claude.hot.data.S); } catch (e) { }
}
let saveT = null;
function save() { clearTimeout(saveT); saveT = setTimeout(() => { try { const c = Object.assign({}, S, { term: Object.assign({}, S.term, { lines: S.term.lines.slice(-250) }) }); localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { } }, 250); }
try { window.claude && window.claude.hot && window.claude.hot.snapshot && window.claude.hot.snapshot(() => ({ S })); } catch (e) { }

// ================= COUNTRY =================
// The size, disk and region tables in data.js hold UK values. Keep a copy, then swap in the chosen country.
const BASE = { prov: {}, sz: {}, disk: JSON.parse(JSON.stringify(DISK)) };
PORDER.forEach(p => { BASE.prov[p] = { region: PROV[p].region, regionName: PROV[p].regionName, zone: PROV[p].zone }; });
Object.keys(SZ).forEach(k => { BASE.sz[k] = { hr: SZ[k].hr, win: SZ[k].win, free: SZ[k].free }; });
function detectCountry() { try { return /^America\//.test(Intl.DateTimeFormat().resolvedOptions().timeZone || '') ? 'us' : 'uk'; } catch (e) { return 'uk'; } }
const CTRY = () => COUNTRIES[S.country] || COUNTRIES.uk;
function applyCountry(key) {
  const C = COUNTRIES[key] || COUNTRIES.uk;
  PORDER.forEach(p => { const r = C.regions[p] || {}, b = BASE.prov[p]; Object.assign(PROV[p], { region: r.region || b.region, regionName: r.regionName || b.regionName, zone: r.zone || b.zone }); });
  Object.keys(SZ).forEach(k => {
    const z = SZ[k], b = BASE.sz[k], o = C.prices && C.prices[k];
    z.hr = b.hr; if (b.win == null) delete z.win; else z.win = b.win;
    if (o != null) { if (Array.isArray(o)) { z.hr = o[0]; z.win = o[1]; } else z.hr = o; }
    z.free = C.free && C.free[k] != null ? C.free[k] : b.free;
  });
  PORDER.forEach(p => ['fast', 'budget'].forEach(t => {
    const d = DISK[p][t], b = BASE.disk[p][t], o = C.disks && C.disks[p] && C.disks[p][t];
    if (d.tiers) d.tiers = (o || b.tiers).map(x => x.slice()); else d.gb = o != null ? o : b.gb;
  }));
}
// Whole units in the display currency, for rough figures in text.
const roundMoney = usd => S.cur === 'GBP' ? '£' + Math.round(usd * S.fx).toLocaleString('en-GB') : '$' + Math.round(usd).toLocaleString('en-GB');
// Fill country words into briefs, tickets and notes: {where}, {people}, {m:35/45} (£35 in the UK, $45 in the US) and so on.
function loc(s) {
  if (s == null || String(s).indexOf('{') < 0) return s;
  const C = CTRY(); const A = C.regions.azure, G = C.regions.gcp, W = C.regions.aws;
  const v = { where: C.where, people: C.people, law: C.law, cert: C.cert, tz: C.tzShort, eg: C.eg, list: C.list, rg: C.rg,
    azRegion: A.region, azName: A.name, azApi: A.api, azTzLabel: C.azTzLabel, gcpRegion: G.region, gcpZone: G.zone,
    awsRegion: W.region, awsCity: W.city, awsZoneA: W.zones[0], awsZoneB: W.zones[1], awsZoneC: W.zones[2], awsIp: C.ip.aws };
  return String(s).replace(/\{(\w+)(?::(\d+)\/(\d+))?\}/g, (all, k, uk, us) => {
    if (k === 'm' && uk) return (C.cur === 'GBP' ? '£' : '$') + (C.key === 'us' ? us : uk);
    if (k === 'gpu8') { const r = Object.values(SZ).filter(z => z.gpu && z.gpu.n === 8).map(z => z.hr); return roundMoney(Math.min(...r)) + ' to ' + roundMoney(Math.max(...r)); }
    return v[k] != null ? v[k] : all;
  });
}

// ================= DERIVED: plan, sizes, costs =================
const curObj = () => OBJ.find(o => o.id === S.plan.obj) || OBJ[0];
const curTier = () => curObj().tiers[S.plan.tier] || curObj().tiers[1];
const sizeId = p => curTier().s[p];
const sizeOf = (p, sku) => SZ[p + ':' + (sku || sizeId(p))];
function hoursOf(pl = S.plan) {
  if (pl.sched === 'always') return 730;
  if (pl.sched === 'burst') return clamp(+pl.burst || 0, 1, 730);
  return clamp((+pl.hDay || 0) * (+pl.days || 0), 1, 730);
}
function diskCost(p, gb, type) {
  const d = DISK[p][type] || DISK[p].fast;
  if (d.tiers) { const t = d.tiers.find(x => gb <= x[0]) || d.tiers[d.tiers.length - 1]; return { usd: t[1], tier: t[2] + ' (' + t[0] + ' GiB)', label: d.label }; }
  return { usd: gb * d.gb, tier: gb + ' GB', label: d.label };
}
function sudHours(cls, h) { const m = SUD[cls]; const q = 182.5; let c = 0, left = h; for (let i = 0; i < 4 && left > 0; i++) { const x = Math.min(q, left); c += x * m[i]; left -= x; } return c; }
function winRate(p, z) { return z.win != null ? z.win : z.vcpu * PROV[p].winVcpu; }
// o: { size, os, hours, model, diskGB, diskType, publicIp, egress, ahb }
function costOf(p, o) {
  const z = SZ[p + ':' + o.size]; const P = PROV[p]; if (!z) return null;
  const h = clamp(o.hours, 0, 730);
  const wr = o.os === 'windows' ? winRate(p, z) : 0;
  let compute, basis;
  if (o.model === 'spot') { compute = z.hr * (1 - S.spot / 100) * h; basis = 'Spot, ' + S.spot + '% off, ' + Math.round(h) + ' h'; }
  else if (o.model === 'c1' || o.model === 'c3') { const pct = (o.model === 'c1' ? S.c1[p] : S.c3[p]) / 100; compute = z.hr * (1 - pct) * 730; basis = (o.model === 'c1' ? '1-year' : '3-year') + ' commitment, ' + Math.round(pct * 100) + '% off, billed all 730 h'; }
  else if (z.sud) { compute = z.hr * sudHours(z.sud, h); basis = 'Pay as you go, ' + Math.round(h) + ' h, with sustained use discount'; }
  else { compute = z.hr * h; basis = 'Pay as you go, ' + Math.round(h) + ' h'; }
  const licence = (o.ahb && p === 'azure') ? 0 : wr * h;
  const dk = diskCost(p, o.diskGB, o.diskType);
  const ip = o.publicIp ? P.ip * (P.ipAlways ? 730 : h) : 0;
  const egress = Math.max(0, (o.egress || 0) - P.egressFree) * P.egress;
  const total = compute + licence + dk.usd + ip + egress;
  const idle = dk.usd + (o.publicIp && P.ipAlways ? P.ip * 730 : 0);
  return { compute, licence, disk: dk.usd, diskTier: dk.tier, diskLabel: dk.label, ip, egress, total, idle, hourly: z.hr + wr, basis, z };
}
const planOpts = (p, extra) => Object.assign({ size: sizeId(p), os: S.plan.os, hours: hoursOf(), model: S.plan.model, diskGB: S.plan.diskGB, diskType: S.plan.diskType, publicIp: S.plan.publicIp, egress: S.plan.egress, ahb: S.plan.ahb }, extra || {});
const planCost = p => costOf(p, planOpts(p));
function money(usd, hr) {
  const v = S.cur === 'GBP' ? usd * S.fx : usd; const sym = S.cur === 'GBP' ? '£' : '$';
  if (hr) return sym + (v < 1 ? v.toFixed(3) : v.toFixed(2));
  if (Math.abs(v) >= 1000) return sym + Math.round(v).toLocaleString('en-GB');
  return sym + v.toFixed(2);
}
function specLine(z) {
  if (!z) return '';
  let s = (z.shared ? z.vcpu + ' shared vCPU' : z.vcpu + ' vCPU') + ', ' + z.ram + ' GB RAM';
  if (z.gpu) s += ', ' + (z.gpu.n > 1 ? z.gpu.n + ' x ' : '') + z.gpu.model + ' (' + (z.gpu.n > 1 ? z.gpu.vram / z.gpu.n + ' GB each' : z.gpu.vram + ' GB') + ')';
  return s;
}
function vramNeed(params, bits, task) {
  const b = bits / 8;
  if (task === 'full') return params * 16 + 4;
  if (task === 'lora') return params * b * 1.3 + 4;
  return params * b * 1.2 + 1;
}
function aiTierFor(gb, train) {
  if (train) return gb <= 15 ? 0 : gb <= 75 ? 1 : 2;
  return gb <= 15 ? 0 : gb <= 22 ? 1 : 2;
}

// What a correct build looks like for the current plan, on one cloud.
function want(p) {
  const o = curObj(); const z = sizeOf(p); const win = S.plan.os === 'windows';
  return { prov: p, region: PROV[p].region, size: z.sku, z, os: S.plan.os, image: win ? 'win' : (o.ai || z.gpu ? 'dl' : 'ubuntu'), gpu: !!z.gpu,
    diskGB: S.plan.diskGB, diskType: S.plan.diskType, publicIp: S.plan.publicIp, web: !!o.web, adminPort: win ? 3389 : 22,
    access: S.plan.access, autoStop: S.plan.sched !== 'always', spot: S.plan.model === 'spot', backup: S.plan.backup != null ? !!S.plan.backup : !!o.backup, name: o.name };
}

// Review a deployment (from the portal or the terminal) against the plan. Each item: { k, ok, lvl, text, tip, f }
function review(dep, w) {
  const out = []; const add = (k, ok, text, tip, f, lvl) => out.push({ k, ok, lvl: ok ? 'ok' : (lvl || 'bad'), text, tip, f });
  const z = SZ[dep.prov + ':' + dep.size];
  const C = CTRY(); const regOk = dep.region === w.region;
  add('region', regOk, regOk ? 'Region is ' + PROV[dep.prov].regionName : 'Region ' + (dep.region || 'not set') + ' is not the plan\'s ' + PROV[dep.prov].regionName, 'Keeps ' + C.people + ' data in the ' + C.people + ' and close to your users.', 'region');
  if (!z) add('size', false, 'Choose a VM size', '', 'size');
  else if (dep.size === w.size) add('size', true, 'Size matches the plan: ' + z.label, specLine(z), 'size');
  else {
    const bigger = z.vcpu >= w.z.vcpu && z.ram >= w.z.ram && (!w.gpu || (z.gpu && z.gpu.vram >= w.z.gpu.vram));
    add('size', false, bigger ? 'Size ' + z.label + ' is bigger than the plan (' + w.z.label + ')' : 'Size ' + z.label + ' is smaller than the plan needs (' + w.z.label + ')', bigger ? 'It works, but you pay for capacity you do not need.' : specLine(w.z) + ' is the minimum for this plan.', 'size', bigger ? 'warn' : 'bad');
  }
  const osOk = dep.os === w.os; add('os', osOk, 'Operating system: ' + (w.os === 'windows' ? 'Windows Server' : 'Linux (Ubuntu)'), osOk ? '' : 'The plan needs ' + w.os + '.', 'image');
  if (w.gpu) add('driver', !!dep.gpuDriver, 'NVIDIA driver installed', 'Use a GPU image (Deep Learning AMI or VM) or the driver extension, or the GPU sits idle.', 'driver');
  if (z && w.os === 'windows' && z.ram < 2) add('winram', false, 'Windows needs at least 2 GB of RAM', 'Pick a bigger size for Windows.', 'size');
  const admin = (dep.rules || []).filter(r => r.port === 22 || r.port === 3389);
  const open = admin.some(r => r.from === 'any');
  add('admin', !open, open ? 'SSH or RDP is open to the whole internet' : 'SSH and RDP are not open to the internet', open ? 'Limit the rule to your IP, or use ' + PROV[dep.prov].secure + '.' : (dep.access === 'secure' ? 'Admin access goes through ' + PROV[dep.prov].secure + '.' : dep.access === 'myip' ? 'Admin access is limited to your IP.' : ''), 'rules');
  if (dep.access === 'none') add('reach', false, 'Admins have no way in', 'Nothing allows ' + (dep.os === 'windows' ? 'RDP' : 'SSH') + ' from your IP and ' + PROV[dep.prov].secure + ' is not set up, so you cannot manage the VM.', 'rules');
  if (w.web) { const has = p => (dep.rules || []).some(r => r.port === p && r.from === 'any'); add('web', has(443) && has(80), 'HTTPS (443) and HTTP (80) open to visitors', 'A website needs 80 and 443 open to everyone.', 'rules'); }
  else { const extra = (dep.rules || []).filter(r => r.from === 'any' && r.port !== 22 && r.port !== 3389); if (extra.length) add('web', false, 'Ports open to the internet that this VM does not need: ' + extra.map(r => r.port).join(', '), 'Close them.', 'rules', 'warn'); }
  if (w.publicIp === false) add('pip', dep.publicIp === false, dep.publicIp ? 'Has a public IP it does not need' : 'No public IP', 'This server should only be reachable privately.', 'pip', 'warn');
  if (w.autoStop) add('stop', !!dep.autoStop, dep.autoStop ? 'Auto-stop or schedule set' : 'No auto-shutdown or schedule', 'The plan does not run 24/7. A schedule stops you paying for idle hours.', 'stop');
  else if (dep.autoStop) add('stop', false, 'Auto-shutdown is on for an always-on workload', 'A website or production service must stay up.', 'stop', 'warn');
  add('spot', !!dep.spot === w.spot, w.spot ? (dep.spot ? 'Spot pricing used' : 'Spot not used') : (dep.spot ? 'Spot used for a workload that must not be interrupted' : 'Standard (not Spot) pricing'), w.spot ? 'The plan uses Spot to save money.' : '', 'spot', w.spot ? 'bad' : 'warn');
  if ((dep.diskGB || 0) + 1 < w.diskGB) add('disk', false, 'Disk is ' + (dep.diskGB || '?') + ' GB; the plan needs ' + w.diskGB + ' GB', 'Too small a disk fills up fast with OS updates and data.', 'disk', 'warn');
  else add('disk', true, 'Disk is ' + dep.diskGB + ' GB', '', 'disk');
  if (w.backup) add('backup', !!dep.backup, 'Backup switched on', 'Business data needs a backup policy from day one.', 'backup');
  add('tags', !!(dep.tags && Object.keys(dep.tags).length >= 2), 'Tagged with project and owner', 'Tags make costs and clean-up easy.', 'tags', 'warn');
  return out;
}

// Mission checks
function missionChecks(m, dep) {
  // After a clean-up, judge ports and access by how the VM was built, not by the rules deleted with it.
  if (dep && dep.state === 'deleted' && S.live && S.live[dep.prov]) dep = Object.assign({}, dep, S.live[dep.prov]);
  const w = want(dep ? dep.prov : S.prov); const rv = dep ? review(dep, w) : [];
  const get = k => rv.find(x => x.k === k);
  const c = dep ? depCost(dep) : null;
  const C = CTRY(); const own = n => (n && typeof n === 'object') ? (n[C.key] != null ? n[C.key] : n.uk) : n;
  const inOwn = usd => C.cur === 'GBP' ? usd * S.fx : usd; // a US$ cost in the country's own currency
  const cap = n => { const b = own(n); if (S.cur === C.cur) return (C.cur === 'GBP' ? '£' : '$') + b; return S.cur === 'GBP' ? '£' + Math.round(b * S.fx) : '$' + Math.round(b / S.fx); };
  const z = dep ? SZ[dep.prov + ':' + dep.size] : null;
  return m.checks.map(ch => {
    const [k, n] = Array.isArray(ch) ? ch : [ch];
    const t = (text, ok) => ({ text, ok: dep ? !!ok : null });
    switch (k) {
      case 'region': return t('Hosted in ' + C.where, get('region') && get('region').ok);
      case 'linux': return t('Linux image', dep && dep.os === 'linux');
      case 'windows': return t('Windows Server image', dep && dep.os === 'windows');
      case 'sizeTier': return t('Size matches the brief (' + specLine(w.z) + ')', get('size') && get('size').ok);
      case 'web': return t('HTTPS and HTTP open to visitors', get('web') && get('web').ok);
      case 'adminSafe': return t('SSH or RDP not open to the internet', get('admin') && get('admin').ok);
      case 'noStop': return t('No auto-shutdown on an always-on site', dep && !dep.autoStop);
      case 'autoStop': return t('Auto-shutdown, schedule or time limit set', dep && dep.autoStop);
      case 'budget': return t('Estimated cost under ' + cap(n) + ' a month (now ' + (c ? money(c.total) : '?') + ')', c && inOwn(c.total) < own(n));
      case 'computeBudget': return t('GPU compute under ' + cap(n) + ' for the run (now ' + (c ? money(c.compute + c.licence) : '?') + ')', c && inOwn(c.compute + c.licence) < own(n));
      case 'diskMax': return t('Disk of ' + n + ' GB or less', dep && dep.diskGB <= n);
      case 'cleaned': return t('Cleaned up: everything deleted', dep && dep.state === 'deleted');
      case 'gpuFit': return t('GPU size suited to the work', z && z.gpu && z.gpu.vram >= (w.z.gpu ? w.z.gpu.vram : 0));
      case 'gpuDriver': return t('NVIDIA driver installed', dep && dep.gpuDriver);
      case 'vramMin': return t('GPU with ' + n + ' GB or more of VRAM', z && z.gpu && z.gpu.vram >= n);
      case 'noSpot': return t('Standard pricing, not Spot', dep && !dep.spot);
      case 'spot': return t('Spot pricing', dep && dep.spot);
      case 'noPublicIp': return t('No public IP', dep && dep.publicIp === false);
      case 'backup': return t('Backups switched on', dep && dep.backup);
      case 'commit3': return t('Costed on a 3-year commitment (Costs tab)', S.plan.model === 'c3');
      case 'tags': return t('Tagged with project and owner', dep && dep.tags && Object.keys(dep.tags).length >= 2);
      case 'commit1': return t('Costed on a 1-year commitment (Costs tab)', S.plan.model === 'c1');
      case 'secureAccess': return t('Admin access through ' + (dep ? PROV[dep.prov].secure : 'Bastion, IAP or Session Manager') + ', with no admin port open', dep && dep.access === 'secure');
      case 'diskMin': return t('Disk of ' + n + ' GB or more', dep && dep.diskGB >= n);
      case 'ramMin': return t(n + ' GB of RAM or more', z && z.ram >= n);
      default: return t(k, false);
    }
  });
}
function evalMission() {
  if (!S.mission) return; const m = MISSIONS.find(x => x.id === S.mission); if (!m) return;
  const dep = S.deps[S.prov];
  const res = missionChecks(m, dep);
  if (dep && res.every(r => r.ok) && !S.missionsDone[m.id]) { S.missionsDone[m.id] = { prov: dep.prov, at: Date.now() }; toast('Mission complete: ' + m.title); }
}

// Record a deployment from either lab, then re-check missions.
function recordDep(dep) { if (dep.state !== 'deleted') { S.live = S.live || {}; S.live[dep.prov] = { rules: dep.rules, access: dep.access, publicIp: dep.publicIp }; } S.deps[dep.prov] = dep; S.prov = dep.prov; S.done[dep.method + ':' + dep.prov] = true; if (dep.state === 'deleted') S.done.cleaned = true; evalMission(); save(); }

// ================= PROGRESS =================
function progress() {
  const items = [S.done.basics, S.planned, S.done['portal:azure'], S.done['portal:gcp'], S.done['portal:aws'], S.done['script:azure'], S.done['script:gcp'], S.done['script:aws'], S.done.cleaned, S.done.costs];
  MODULES.forEach(m => items.push(modDone(m)));
  // Fifty missions would swamp everything else, so together they count as ten items.
  const md = MISSIONS.filter(m => S.missionsDone[m.id]).length;
  const ts = TICKETS.filter(t => S.tickets[t.id] === 'solved').length; // thirty tickets count as eight items
  return Math.round(100 * (items.filter(Boolean).length + 10 * md / MISSIONS.length + 8 * ts / TICKETS.length) / (items.length + 18));
}
function modDone(m) { return m.quiz.every((q, i) => S.quiz[m.id + ':' + i] === q.a); }

// ================= SHELL =================
const TABS = [['start', 'Start here'], ['basics', 'VM basics'], ['plan', 'Plan'], ['portal', 'Portal lab'], ['script', 'Script lab'], ['costs', 'Costs'], ['missions', 'Missions'], ['trouble', 'Troubleshooting'], ['videos', 'Videos'], ['handbook', 'Handbook'], ['academy', 'Academy'], ['interview', 'Interview prep']];
const VIEWS = {};
const after = [];
// Extra handlers for the shared add-ons (videos, handbook, troubleshooting): each returns true when it handled the event.
const ON_CHANGE = [], ON_INPUT = [], ON_KEY = [];
// Background colour presets for Settings. The CSS mixes a soft tint of the colour, so text stays readable.
const BGS = [['default', 'Default', '#ffffff'], ['sky', 'Sky', '#3b82f6'], ['mint', 'Mint', '#10b981'], ['sand', 'Sand', '#d4a017'], ['lilac', 'Lilac', '#8b5cf6'], ['rose', 'Rose', '#f43f5e'], ['slate', 'Slate', '#64748b']];
const HEX = /^#[0-9a-f]{6}$/i;
function applyBg() {
  const r = document.documentElement;
  const k = S.bg === 'custom' || BGS.some(b => b[0] === S.bg) ? S.bg : 'default';
  r.setAttribute('data-bg', k);
  if (k === 'custom' && HEX.test(S.bgCustom || '')) r.style.setProperty('--tint', S.bgCustom); else r.style.removeProperty('--tint');
  $$('.bgsw .sw').forEach(b => { const on = (b.dataset.c || 'custom') === k; b.classList.toggle('on', on); if (b.tagName === 'BUTTON') b.setAttribute('aria-pressed', on); });
}
function renderTop() {
  applyBg();
  const pc = progress();
  $('#ring').style.setProperty('--p', pc); $('#ring span').textContent = pc + '%';
  $('#ring').setAttribute('aria-label', 'Progress ' + pc + ' per cent');
  $$('.curseg button').forEach(b => { const on = b.dataset.c === S.country; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  $('#tabs').innerHTML = TABS.map(([id, l]) => `<button role="tab" class="${S.tab === id ? 'on' : ''}" data-a="tab" data-t="${id}" aria-selected="${S.tab === id}">${icon(id)}${l}${id === 'missions' ? ` <i class="badge ${Object.keys(S.missionsDone).length ? 'ok' : ''}">${Object.keys(S.missionsDone).length}/${MISSIONS.length}</i>` : ''}</button>`).join('');
}
function render() {
  const ae = document.activeElement; const fid = ae && ae.id; let selr = null;
  try { if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA') && typeof ae.selectionStart === 'number') selr = [ae.selectionStart, ae.selectionEnd]; } catch (e) { }
  renderTop();
  const v = $('#view'); v.dataset.tab = S.tab;
  v.innerHTML = (VIEWS[S.tab] || VIEWS.start)();
  while (after.length) { try { after.shift()(); } catch (e) { console.error(e); } }
  if (fid) { const el = document.getElementById(fid); if (el) { el.focus({ preventScroll: true }); if (selr) try { el.setSelectionRange(selr[0], selr[1]); } catch (e) { } } }
  save();
}
function go(tab) { S.tab = tab; try { if (location.hash !== '#' + tab) history.replaceState(null, '', '#' + tab); } catch (e) { } render(); window.scrollTo({ top: 0 }); }

// ================= START =================
VIEWS.start = () => {
  const pc = progress();
  const path = [
    ['basics', 'Learn the basics', 'How a VM and its virtual disks work, in plain English.', S.done.basics],
    ['videos', 'Watch the videos', 'Explainers, a walkthrough of each create wizard, and a fix-it video for every fault.', !!(S.vid && Object.keys(S.vid.watched || {}).length)],
    ['plan', 'Plan the VM', 'Pick what it is for and get the right size on each cloud.', S.planned],
    ['portal', 'Deploy in the portal lab', 'Click through the Azure, Google Cloud and AWS wizards.', S.done['portal:azure'] || S.done['portal:gcp'] || S.done['portal:aws']],
    ['script', 'Deploy with a script', 'Run the same build with the CLI or PowerShell.', S.done['script:azure'] || S.done['script:gcp'] || S.done['script:aws']],
    ['costs', 'Check the costs', 'See the monthly bill and how to cut it.', S.done.costs],
    ['missions', 'Take on missions', 'Fifty client briefs and thirty fault tickets, checked live.', Object.keys(S.missionsDone).length > 0],
    ['trouble', 'Troubleshoot real faults', 'Eighteen cases on a simulated estate: read the logs, find the cause, fix it.', !!(S.trb && S.trb.c && Object.values(S.trb.c).some(x => x && x.done))],
    ['handbook', 'Keep the handbook open', 'Commands, sizes, ports, disks, costs and error codes for each cloud.', !!(S.done['handbook:azure'] || S.done['handbook:gcp'] || S.done['handbook:aws'])],
    ['academy', 'Learn and revise', 'Seven short modules, quizzes and interview prep.', MODULES.some(modDone)]];
  return `<div class="page">
  <section class="hero">
    <div>
      <h1>Deploy virtual machines on Azure, Google Cloud and AWS</h1>
      <p class="lede">Plan the right size for your project, click through each cloud's create wizard in a safe simulator, run the same build as a script, and see the monthly cost before you spend a penny.</p>
      <div class="gprog" aria-hidden="true"><span style="width:${pc}%"></span></div>
      <p class="muted">${pc}% of the lab complete. Your progress stays in this browser.</p>
      <p class="muted">Set for the ${CTRY().label}: ${CTRY().adj} regions, prices in ${S.cur === 'GBP' ? 'pounds' : 'dollars'}. <button class="linkb" data-a="country" data-c="${CTRY().key === 'uk' ? 'us' : 'uk'}">Switch to the ${CTRY().key === 'uk' ? 'US' : 'UK'}</button></p>
      <div class="row" style="margin-top:12px"><button class="b primary" data-a="tab" data-t="plan">Start planning</button><button class="b" data-a="tab" data-t="basics">New to VMs? Read the basics</button><button class="b" data-a="tab" data-t="portal">Open the portal lab</button></div>
    </div>
    <div>${mapFigure('heroMap', heroModel(), { tests: true })}</div>
  </section>
  <section class="block"><h2>Your path</h2><p class="sub">Work through in order, or jump in anywhere. Each step builds on the plan you make first.</p>
    <div class="path">${path.map((p, i) => `<button class="pcard ${p[3] ? 'done' : ''}" data-a="tab" data-t="${p[0]}"><span class="pn">${p[3] ? '✓' : i + 1}</span><b>${p[1]}</b><span>${p[2]}</span></button>`).join('')}</div></section>
  <section class="block"><h2>What is the VM for?</h2><p class="sub">Pick one to jump straight into the planner with sensible defaults.</p>
    <div class="objs">${OBJ.map(o => `<button class="obj" data-a="pickObj" data-o="${o.id}"><span class="oi">${icon(o.icon)}</span><b>${o.label}</b><span>${o.blurb}</span></button>`).join('')}</div></section>
  <section class="block two">
    <div class="panel"><h2>New to infrastructure? How a VM works</h2>
      <p class="like"><b>Think of it like this.</b> A VM is a PC made of software. A big physical server (the host) is a block of flats, the hypervisor is the building manager, and your VM is one flat. Its virtual disks are storage units in a warehouse across the road: they stay safe even if you move to another flat.</p>
      <div class="remember"><b>Every VM is a bundle of parts</b><ul><li>Compute: vCPU and RAM, and sometimes a GPU, charged by the hour while it runs</li><li>An OS disk, plus data disks for apps and files. They live in separate storage and bill every month they exist, even when the VM is stopped</li><li>A temporary disk inside the host, for scratch files only: it is wiped when the VM stops or moves</li><li>A network card in a virtual network, with a private IP</li><li>A firewall: ${PROV.azure.fw} on Azure, ${PROV.gcp.fw} on Google Cloud, ${PROV.aws.fw.toLowerCase()} on AWS</li><li>Optionally a public IP, and a secure admin path such as Bastion, IAP or Session Manager</li></ul></div>
      <div class="row"><button class="b primary" data-a="tab" data-t="basics">Read VM basics: about 10 minutes</button></div>
    </div>
    <div class="panel"><h2>What you need</h2>
      <p class="muted">No install needed to start: each console has a browser shell with the CLI ready (${PROV.azure.shell}, ${PROV.gcp.shell}, ${PROV.aws.shell}). To work from your own PC:</p>
      <div class="grid3" style="grid-template-columns:minmax(0,1fr)">
        <div class="tool"><b><span class="pdot azure"></span> Azure CLI and Az PowerShell</b><code>winget install -e --id Microsoft.AzureCLI</code><br><code>Install-Module Az -Scope CurrentUser</code></div>
        <div class="tool"><b><span class="pdot gcp"></span> Google Cloud CLI</b><code>winget install -e --id Google.CloudSDK</code></div>
        <div class="tool"><b><span class="pdot aws"></span> AWS CLI v2</b><code>winget install -e --id Amazon.AWSCLI</code></div>
      </div>
      <p class="muted" style="margin-top:10px">On macOS use Homebrew (<code>brew install azure-cli</code>, <code>brew install --cask google-cloud-sdk</code>, <code>brew install awscli</code>).</p>
    </div>
  </section>
  <section class="block"><h2>Free ways to practise</h2><p class="sub">Terms change, so check them before you sign up. Set a budget alert on day one on every cloud.</p>
    <div class="cards">
      <div class="card"><h3><span class="pdot azure"></span> Azure free account</h3><p>$200 credit to use within 30 days, plus 12 months of 750 hours a month each of B1s, B2pts v2 and B2ats v2 burstable VMs.</p></div>
      <div class="card"><h3><span class="pdot gcp"></span> Google Cloud free trial</h3><p>$300 credit for 90 days. One Always Free e2-micro, but only in three US regions. Free trial accounts cannot add GPUs.</p></div>
      <div class="card"><h3><span class="pdot aws"></span> AWS Free Tier (new accounts)</h3><p>Up to $200 in credits for 6 months on the Free plan. Eligible types include t3.micro, t3.small, t4g.micro, t4g.small, c7i-flex.large and m7i-flex.large.</p></div>
    </div>
    <p class="muted" style="margin-top:10px">Prices in this lab are ${CTRY().adj} list prices (${PORDER.map(p => PROV[p].region).join(', ')}) checked on ${PRICE_META.checked}${S.cur === 'GBP' ? ', converted at £' + S.fx.toFixed(2) + ' to the dollar' : ', in US dollars'}. ${CTRY().tax} Estimates only: confirm in each provider's calculator.</p></section>
  </div>`;
};
function heroModel() {
  const dep = S.deps[S.prov];
  if (dep && dep.state !== 'deleted') return depModel(dep);
  return planModel(S.prov);
}

// ================= PLAN =================
VIEWS.plan = () => {
  const o = curObj(); const pl = S.plan; const z = sizeOf(S.prov);
  const costs = PORDER.map(p => ({ p, c: planCost(p), z: sizeOf(p) }));
  const best = costs.reduce((a, b) => (b.c.total < a.c.total ? b : a));
  const h = hoursOf();
  let helper = '';
  if (o.ai) {
    const need = vramNeed(pl.aiParams, pl.aiBits, pl.aiTask); const sug = aiTierFor(need, o.ai === 'train');
    const multi = need > 80;
    helper = `<div class="helper"><b>GPU memory calculator</b>
      <div class="row" style="margin-top:8px">
        <select id="aiParams" data-b="plan.aiParams" data-n aria-label="Model size">${AI_MODELS.map(([l, v]) => `<option value="${v}" ${+pl.aiParams === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <select id="aiBits" data-b="plan.aiBits" data-n aria-label="Precision">${[[16, '16-bit (full quality)'], [8, '8-bit'], [4, '4-bit (quantised)']].map(([v, l]) => `<option value="${v}" ${+pl.aiBits === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        ${o.ai === 'train' ? `<select id="aiTask" data-b="plan.aiTask" aria-label="Training type">${[['lora', 'LoRA or QLoRA fine-tune'], ['full', 'Full fine-tune']].map(([v, l]) => `<option value="${v}" ${pl.aiTask === v ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}
      </div>
      <p style="margin:10px 0 6px">Needs about <b class="mono">${Math.ceil(need)} GB</b> of GPU memory. ${multi && o.ai !== 'train' ? 'That is more than one 80 GB GPU: quantise to 4-bit or use a multi-GPU node.' : 'Suggested tier: <b>' + o.tiers[sug].t + '</b>.'}</p>
      ${pl.tier !== sug && !(multi && o.ai !== 'train') ? `<button class="b sm" data-a="setTier" data-v="${sug}">Use the ${o.tiers[sug].t} tier</button>` : '<span class="pill ok">Tier matches</span>'}
    </div>`;
  } else if (o.q) {
    helper = `<div class="helper"><b>${o.q.label}</b><div class="row" style="margin-top:8px">${o.q.opts.map(([l, v]) => `<button class="b sm ${pl.tier === v ? 'primary' : ''}" data-a="setTier" data-v="${v}">${l}</button>`).join('')}</div></div>`;
  }
  const winOk = !(z && z.ram < 2);
  return `<div class="page">
  <div class="bhead"><div><h1>Plan a VM for your project</h1><p class="sub">Choose what it is for. The planner picks a size on each cloud, prices it for ${CTRY().where}, and sets up both labs to build it.</p></div>
    ${S.mission ? `<span class="pill info">Mission: ${esc(MISSIONS.find(m => m.id === S.mission).title)}</span>` : ''}</div>
  <section class="block"><div class="objs">${OBJ.map(x => `<button class="obj ${x.id === o.id ? 'on' : ''}" data-a="pickObj" data-o="${x.id}" aria-pressed="${x.id === o.id}"><span class="oi">${icon(x.icon)}</span><b>${x.label}</b><span>${x.blurb}</span></button>`).join('')}</div></section>
  <div class="split">
    <section class="qa">
      ${helper}
      <div><h3 style="margin-top:0">Size tier</h3><div class="tiers">${o.tiers.map((t, i) => `<button class="tier ${pl.tier === i ? 'on' : ''}" data-a="setTier" data-v="${i}" aria-pressed="${pl.tier === i}"><b>${t.t}</b><span>${t.for}</span><em>${esc(SZ['azure:' + t.s.azure].label)} / ${esc(t.s.gcp)} / ${esc(t.s.aws)}</em></button>`).join('')}</div></div>
      <div class="qrow"><span>Operating system</span><div class="seg" role="group" aria-label="Operating system">${[['linux', 'Linux (Ubuntu 24.04)'], ['windows', 'Windows Server']].map(([v, l]) => `<button class="${pl.os === v ? 'on' : ''}" data-a="setPlan" data-k="os" data-v="${v}">${l}</button>`).join('')}</div></div>
      ${!winOk && pl.os === 'windows' ? '<div class="status bad">Windows needs at least 2 GB of RAM. Pick a bigger tier or Linux.</div>' : ''}
      <div class="qrow"><span>When it runs</span><div><div class="seg" role="group" aria-label="Schedule">${Object.entries(SCHED).map(([v, s]) => `<button class="${pl.sched === v ? 'on' : ''}" data-a="setPlan" data-k="sched" data-v="${v}">${s.label}</button>`).join('')}</div>
        <div class="row" style="margin-top:8px">${pl.sched === 'office' || pl.sched === 'custom' ? `<label class="row nw">Hours a day <input id="hDay" type="number" min="1" max="24" style="width:80px" data-b="plan.hDay" data-n value="${pl.hDay}"></label><label class="row nw">Days a month <input id="days" type="number" min="1" max="31" style="width:80px" data-b="plan.days" data-n value="${pl.days}"></label>` : pl.sched === 'burst' ? `<label class="row nw">Hours this month <input id="burst" type="number" min="1" max="730" style="width:100px" data-b="plan.burst" data-n value="${pl.burst}"></label>` : ''}<span class="muted">${Math.round(h)} hours a month</span></div></div></div>
      <div class="qrow"><span>Pricing</span><div class="seg" role="group" aria-label="Pricing model">${[['payg', 'Pay as you go'], ['spot', 'Spot'], ['c1', '1-year commit'], ['c3', '3-year commit']].map(([v, l]) => `<button class="${pl.model === v ? 'on' : ''}" data-a="setPlan" data-k="model" data-v="${v}">${l}</button>`).join('')}</div></div>
      ${pl.model.startsWith('c') && h < 600 ? `<div class="status warn">A commitment bills all 730 hours a month. At ${Math.round(h)} hours, pay as you go is usually cheaper.</div>` : ''}
      ${pl.model === 'spot' && !o.ai && o.id !== 'dev' ? '<div class="status warn">Spot VMs can be evicted at short notice. Fine for labs and batch jobs, risky for websites, desktops and business apps.</div>' : ''}
      <div class="qrow"><span>Disk</span><div class="row"><select id="diskGB" style="width:auto" data-b="plan.diskGB" data-n>${[30, 64, 128, 256, 500, 1024, 2048].map(v => `<option value="${v}" ${+pl.diskGB === v ? 'selected' : ''}>${v} GB</option>`).join('')}</select><div class="seg">${[['fast', 'Fast SSD'], ['budget', 'Budget disk']].map(([v, l]) => `<button class="${pl.diskType === v ? 'on' : ''}" data-a="setPlan" data-k="diskType" data-v="${v}">${l}</button>`).join('')}</div></div></div>
      <div class="qrow"><span>Admin access</span><div class="seg" role="group" aria-label="Admin access">${[['secure', 'Bastion, IAP or Session Manager'], ['myip', 'Only from my IP']].map(([v, l]) => `<button class="${pl.access === v ? 'on' : ''}" data-a="setPlan" data-k="access" data-v="${v}">${l}</button>`).join('')}</div></div>
      <div class="qrow"><span>Public IP</span><div class="row"><label class="chk"><input id="pubip" type="checkbox" data-b="plan.publicIp" ${pl.publicIp ? 'checked' : ''}> Give it a public IP address</label></div></div>
      <div class="qrow"><span>Data out a month</span><div class="row"><input id="egress" type="number" min="0" max="100000" style="width:110px" data-b="plan.egress" data-n value="${pl.egress}"><span class="muted">GB to the internet</span></div></div>
      ${pl.os === 'windows' ? `<div class="qrow"><span>Licences</span><label class="chk"><input id="ahb" type="checkbox" data-b="plan.ahb" ${pl.ahb ? 'checked' : ''}> I own Windows Server licences with Software Assurance (Azure Hybrid Benefit)</label></div>` : ''}
      <div class="panel"><h3 style="margin-top:0">Why this spec</h3><ul class="notes">${o.why.map(x => `<li>${loc(x)}</li>`).join('')}</ul><h3>Watch out for</h3><ul class="notes">${o.watch.map(x => `<li>${loc(x)}</li>`).join('')}${PORDER.map(p => sizeOf(p).note ? `<li><b>${PROV[p].short}:</b> ${sizeOf(p).note}</li>` : '').join('')}</ul></div>
    </section>
    <aside class="sticky">
      <div class="spec"><span class="muted">${esc(o.label)}, ${esc(curTier().t)} tier, ${pl.os === 'windows' ? 'Windows' : 'Linux'}</span>
        <div class="big" style="margin:6px 0 4px">${esc(specLine(z))}</div>
        <span class="muted">${Math.round(h)} hours a month, ${{ payg: 'pay as you go', spot: 'Spot', c1: '1-year commitment', c3: '3-year commitment' }[pl.model]}, ${pl.diskGB} GB ${pl.diskType === 'fast' ? 'SSD' : 'budget disk'}</span>
        <div class="cmp">${costs.map(x => `<div class="cmpr ${x === best ? 'best' : ''}">
          <div><b><span class="pdot ${x.p}"></span>${PROV[x.p].short}${x === best ? ' <span class="pill ok">Cheapest</span>' : ''}</b><span class="sku">${esc(x.z.sku)}</span><small>${esc(PROV[x.p].regionName)}</small></div>
          <div><small>${esc(specLine(x.z))}</small><small>${money(x.c.hourly, 1)} an hour while running</small></div>
          <div class="cost">${money(x.c.total)}<small>a month</small></div></div>`).join('')}</div>
        <div class="row" style="margin-top:12px"><span class="muted">Deploy on</span><div class="seg">${PORDER.map(p => `<button class="${S.prov === p ? 'on' : ''}" data-a="setProv" data-p="${p}">${PROV[p].short}</button>`).join('')}</div></div>
        <div class="row" style="margin-top:10px"><button class="b primary" data-a="planGo" data-t="portal">Build it in the portal lab</button><button class="b" data-a="planGo" data-t="script">Generate the script</button><button class="b ghost" data-a="tab" data-t="costs">Full cost breakdown</button></div>
      </div>
      <div style="margin-top:14px">${mapFigure('planMap', planModel(S.prov), { tests: true })}</div>
    </aside>
  </div></div>`;
};

// ================= COSTS =================
VIEWS.costs = () => {
  S.done.costs = true;
  const rows = PORDER.map(p => ({ p, c: planCost(p), z: sizeOf(p) }));
  const max = Math.max(...rows.map(r => r.c.total)) || 1;
  const sorted = rows.slice().sort((a, b) => a.c.total - b.c.total);
  const cheap = sorted[0], dear = sorted[2];
  const o = curObj(); const h = hoursOf(); const p0 = S.prov;
  const base = planCost(p0);
  const alt = m => costOf(p0, planOpts(p0, { model: m.model || S.plan.model, hours: m.hours != null ? m.hours : h }));
  const sav = [];
  if (S.plan.sched === 'always' && !o.web) { const c = alt({ hours: 220 }); sav.push(['Office hours only (220 h)', base.total - c.total, 'Auto-shutdown at 7pm and start at 8am on weekdays.']); }
  if (S.plan.model !== 'spot') { const c = alt({ model: 'spot' }); sav.push(['Spot pricing', base.total - c.total, o.web || o.id === 'biz' || o.id === 'desk' ? 'Not advised for this workload: evictions.' : 'Good for jobs that save checkpoints.']); }
  if (S.plan.model !== 'c3' && h >= 600) { const c = alt({ model: 'c3' }); sav.push(['3-year commitment', base.total - c.total, 'Only if it will really run for three years.']); }
  if (S.plan.model !== 'c1' && h >= 600) { const c = alt({ model: 'c1' }); sav.push(['1-year commitment', base.total - c.total, 'Commit to the family and region for a year.']); }
  if (S.plan.os === 'windows' && p0 === 'azure' && !S.plan.ahb) { sav.push(['Azure Hybrid Benefit', base.licence, 'If you own Windows Server licences with Software Assurance.']); }
  const priceRows = Object.values(SZ).filter(z => S.costProv === 'all' || z.p === S.costProv);
  return `<div class="page">
    <section class="block"><span class="muted">${esc(o.label)}, ${esc(curTier().t)} tier, ${S.plan.os === 'windows' ? 'Windows' : 'Linux'}, ${Math.round(h)} hours a month</span>
      <div class="findh" style="margin:6px 0 4px">${PROV[cheap.p].short} is cheapest at ${money(cheap.c.total)} a month; ${PROV[dear.p].short} costs ${money(dear.c.total - cheap.c.total)} more.</div>
      <p class="sub">${CTRY().adj} list prices, ${{ payg: 'pay as you go', spot: 'Spot at ' + S.spot + '% off', c1: '1-year commitment', c3: '3-year commitment' }[S.plan.model]}. Change the plan on the <a href="#plan" data-a="tab" data-t="plan">Plan tab</a>.</p>
      <div class="bars">${rows.map(r => { const c = r.c; const w = v => (100 * v / max).toFixed(2) + '%'; return `<div class="barrow"><b><span class="pdot ${r.p}"></span>${PROV[r.p].short}</b><div class="bart" role="img" aria-label="${PROV[r.p].short} ${money(c.total)} a month"><i class="c" style="width:${w(c.compute)}"></i><i class="l" style="width:${w(c.licence)}"></i><i class="d" style="width:${w(c.disk + c.ip)}"></i><i class="x" style="width:${w(c.egress)}"></i></div><span class="n">${money(c.total)}</span></div>`; }).join('')}</div>
      <div class="legend"><span><i style="background:var(--brand)"></i>Compute</span><span><i style="background:color-mix(in srgb,var(--brand) 55%,#fff)"></i>Windows licence</span><span><i style="background:#8aa6ab"></i>Disk and IP</span><span><i style="background:var(--acc)"></i>Data out</span></div>
    </section>
    <section class="block panel"><h2>Monthly breakdown</h2>
      <div class="scroll"><table><thead><tr><th></th>${rows.map(r => `<th class="n"><span class="pdot ${r.p}"></span> ${PROV[r.p].short}</th>`).join('')}</tr></thead><tbody>
        <tr><td>VM size<small>${PROV.azure.regionName} / ${PROV.gcp.region} / ${PROV.aws.region}</small></td>${rows.map(r => `<td class="n"><span class="mono">${esc(r.z.sku.replace('Standard_', ''))}</span><small>${esc(specLine(r.z))}</small></td>`).join('')}</tr>
        <tr><td>Compute<small>Linux rate x hours</small></td>${rows.map(r => `<td class="n">${money(r.c.compute)}<small>${esc(r.c.basis)}</small></td>`).join('')}</tr>
        <tr><td>Windows licence<small>Charged per running hour</small></td>${rows.map(r => `<td class="n">${money(r.c.licence)}</td>`).join('')}</tr>
        <tr><td>Disk (${S.plan.diskGB} GB)<small>Billed all month</small></td>${rows.map(r => `<td class="n">${money(r.c.disk)}<small>${esc(r.c.diskLabel)}, ${esc(r.c.diskTier)}</small></td>`).join('')}</tr>
        <tr><td>Public IP</td>${rows.map(r => `<td class="n">${money(r.c.ip)}<small>${S.plan.publicIp ? (PROV[r.p].ipAlways ? 'Static, billed all month' : 'Billed while running') : 'None'}</small></td>`).join('')}</tr>
        <tr><td>Data out (${S.plan.egress} GB)</td>${rows.map(r => `<td class="n">${money(r.c.egress)}<small>${PROV[r.p].egressFree ? 'First ' + PROV[r.p].egressFree + ' GB free' : 'Charged from the first GB'}</small></td>`).join('')}</tr>
        <tr><td><b>Total a month</b></td>${rows.map(r => `<td class="n"><b>${money(r.c.total)}</b></td>`).join('')}</tr>
        <tr><td>Total a year</td>${rows.map(r => `<td class="n">${money(r.c.total * 12)}</td>`).join('')}</tr>
        <tr><td>While stopped<small>Disk and static IP keep billing</small></td>${rows.map(r => `<td class="n">${money(r.c.idle)}</td>`).join('')}</tr>
        <tr><td>Hourly while running</td>${rows.map(r => `<td class="n">${money(r.c.hourly, 1)}</td>`).join('')}</tr>
      </tbody></table></div>
      ${PORDER.some(p => sizeOf(p).sud) && S.plan.model === 'payg' ? '<p class="muted" style="margin-top:8px">Google Cloud N2 VMs get an automatic sustained use discount of up to 20% when they run most of the month.</p>' : ''}
      ${S.plan.access === 'secure' ? '<p class="muted">Admin access: Google IAP and AWS Session Manager are free. Azure Bastion has a free Developer tier in supported regions; its Basic and Standard tiers are billed by the hour, so small firms often use a VPN or a rule limited to the office IP instead.</p>' : ''}
      ${S.plan.os === 'windows' && curObj().id === 'design' ? '<p class="muted">Google Cloud adds an NVIDIA RTX Virtual Workstation licence per GPU-hour for pro graphics drivers. It is not included above.</p>' : ''}
    </section>
    ${sav.length ? `<section class="block"><h2>Ways to cut the ${PROV[p0].short} bill</h2><p class="sub">Savings against your current plan on ${PROV[p0].short} (switch cloud on the Plan tab).</p><div class="save">${sav.map(s => `<div><b>${money(Math.max(0, s[1]))}</b><span>${s[0]}: ${s[2]}</span></div>`).join('')}</div></section>` : ''}
    <section class="block two">
      <div class="panel"><h2>Assumptions</h2><p class="muted">Change these to match your own deal. Spot prices move hourly and commitment discounts vary by family.</p>
        <div class="row" style="margin:10px 0"><span class="nw">Country</span><div class="seg" role="group" aria-label="Country">${Object.values(COUNTRIES).map(c => `<button class="${S.country === c.key ? 'on' : ''}" data-a="country" data-c="${c.key}" aria-pressed="${S.country === c.key}">${c.label}</button>`).join('')}</div></div>
        <div class="row" style="margin:10px 0"><span class="nw">Show prices in</span><div class="seg" role="group" aria-label="Currency">${[['GBP', '£ pounds'], ['USD', '$ dollars']].map(([v, l]) => `<button class="${S.cur === v ? 'on' : ''}" data-a="cur" data-c="${v}" aria-pressed="${S.cur === v}">${l}</button>`).join('')}</div></div>
        <div class="row" style="margin:10px 0"><span class="nw">Dollar to pound</span><input id="fx" type="number" step="0.01" min="0.3" max="1.5" style="width:100px" data-b="fx" data-n value="${S.fx}"><span class="nw">Spot discount %</span><input id="spot" type="number" min="0" max="95" style="width:90px" data-b="spot" data-n value="${S.spot}"></div>
        <div class="scroll"><table><thead><tr><th>Commitment discount %</th>${PORDER.map(p => `<th class="n">${PROV[p].short}</th>`).join('')}</tr></thead><tbody>
          <tr><td>1 year</td>${PORDER.map(p => `<td class="n"><input id="c1${p}" type="number" min="0" max="80" style="width:76px" data-b="c1.${p}" data-n value="${S.c1[p]}"></td>`).join('')}</tr>
          <tr><td>3 years</td>${PORDER.map(p => `<td class="n"><input id="c3${p}" type="number" min="0" max="80" style="width:76px" data-b="c3.${p}" data-n value="${S.c3[p]}"></td>`).join('')}</tr></tbody></table></div>
        <button class="b sm" style="margin-top:10px" data-a="resetAssume">Reset to defaults</button>
      </div>
      <div class="panel"><h2>Sources</h2><p class="muted">Linux on-demand prices for ${CTRY().where} (${PORDER.map(p => PROV[p].region).join(', ')}), checked ${PRICE_META.checked}. Windows adds about $0.046 per vCPU an hour (less on small burstable sizes). Azure disks are billed by tier. ${CTRY().tax}</p>
        <ul class="notes">${SOURCES.filter(s => !s[2] || s[2] === S.country).map(s => `<li><a href="${s[1]}" target="_blank" rel="noopener">${esc(s[0])}</a></li>`).join('')}</ul></div>
    </section>
    <section class="block"><div class="bhead"><h2>Price list</h2><div class="seg">${[['all', 'All clouds']].concat(PORDER.map(p => [p, PROV[p].short])).map(([v, l]) => `<button class="${S.costProv === v ? 'on' : ''}" data-a="costProv" data-v="${v}">${l}</button>`).join('')}</div></div>
      <div class="scroll"><table><thead><tr><th>Cloud</th><th>Size</th><th>Family</th><th>Spec</th><th class="n">Linux an hour</th><th class="n">Windows an hour</th><th class="n">Linux 24/7 a month</th></tr></thead><tbody>
      ${priceRows.map(z => `<tr><td class="nw"><span class="pdot ${z.p}"></span> ${PROV[z.p].short}</td><td class="mono nw">${esc(z.sku.replace('Standard_', ''))}</td><td>${esc(z.fam)}</td><td>${esc(specLine(z))}${z.free ? `<small>${esc(z.free)}</small>` : ''}</td><td class="n">${money(z.hr, 1)}</td><td class="n">${z.ram >= 2 ? money(z.hr + winRate(z.p, z), 1) : 'n/a'}</td><td class="n">${money(z.sud ? z.hr * sudHours(z.sud, 730) : z.hr * 730)}</td></tr>`).join('')}
      </tbody></table></div></section>
  </div>`;
};

// ================= MISSIONS =================
VIEWS.missions = () => {
  const m = S.mission && MISSIONS.find(x => x.id === S.mission);
  const dep = S.deps[S.prov];
  const res = m ? missionChecks(m, dep) : [];
  const tk = S.openTicket && TICKETS.find(t => t.id === S.openTicket);
  const tSolved = TICKETS.filter(t => S.tickets[t.id] === 'solved').length;
  const tlist = TICKETS.filter(t => (S.tProv === 'all' || t.prov === S.tProv) && (S.tLevel === 'all' || t.level === S.tLevel) && !(S.tHide && S.tickets[t.id] === 'solved'));
  const mlist = MISSIONS.filter(x => (S.mLevel === 'all' || x.level === S.mLevel) && (S.mObj === 'all' || x.setup.obj === S.mObj) && !(S.mHide && S.missionsDone[x.id]));
  return `<div class="page">
    <div class="bhead"><div><h1>Missions and fault tickets</h1><p class="sub">Missions are client briefs: start one, build it in either lab, and the checklist ticks itself. Tickets are real errors to diagnose.</p></div><span class="pill ${Object.keys(S.missionsDone).length === MISSIONS.length ? 'ok' : 'info'}">${Object.keys(S.missionsDone).length} of ${MISSIONS.length} missions done</span></div>
    ${m ? `<section class="block panel mbrief"><div class="bhead"><div><span class="muted">${esc(m.level)} mission, ${esc(loc(m.client))}</span><h2 style="margin-top:4px">${esc(m.title)}</h2></div><button class="b ghost sm" data-a="endMission">Leave mission</button></div>
      <p class="lede" style="font-size:16px">${esc(loc(m.story))}</p>
      <div class="two"><div><h3>The brief</h3><ul class="notes">${m.reqs.map(r => `<li>${esc(loc(r))}</li>`).join('')}</ul>
        <div class="row" style="margin-top:12px"><span class="muted">Build on</span><div class="seg">${PORDER.map(p => `<button class="${S.prov === p ? 'on' : ''}" data-a="setProv" data-p="${p}">${PROV[p].short}</button>`).join('')}</div></div>
        <div class="row" style="margin-top:10px"><button class="b primary" data-a="planGo" data-t="portal">Build in the portal lab</button><button class="b" data-a="planGo" data-t="script">Build with a script</button><button class="b ghost" data-a="tab" data-t="plan">Review the plan</button></div></div>
        <div><h3>Checklist on ${PROV[S.prov].short} ${dep ? '' : '<span class="pill">Nothing built yet</span>'}</h3><ul class="objl">${res.map(r => `<li class="${r.ok === null ? '' : r.ok ? 'ok' : 'no'}">${esc(r.text)}</li>`).join('')}</ul>
        ${S.missionsDone[m.id] ? '<div class="status ok" style="margin-top:10px">Mission complete. Try it on another cloud, or pick the next brief.</div>' : ''}</div></div>
    </section>` : ''}
    <section class="block" id="mlist"><div class="bhead"><h2>Client missions</h2><button class="b sm" data-a="mRandom">Surprise me</button></div>
      <div class="filters"><div class="seg" role="group" aria-label="Level">${['all', 'Starter', 'Intermediate', 'Advanced'].map(l => `<button class="${S.mLevel === l ? 'on' : ''}" data-a="mFilter" data-k="mLevel" data-v="${l}" aria-pressed="${S.mLevel === l}">${l === 'all' ? 'All levels' : l}</button>`).join('')}</div>
        <select data-b="mObj" id="mObj" aria-label="Workload" style="width:auto"><option value="all">All workloads</option>${OBJ.map(o => `<option value="${o.id}" ${S.mObj === o.id ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>
        <label class="chk"><input type="checkbox" data-b="mHide" ${S.mHide ? 'checked' : ''}> Hide completed</label></div>
      <p class="muted">Showing ${mlist.length} of ${MISSIONS.length}. Each brief sets up the plan for you: build it in either lab, on any cloud, and the checklist ticks itself.</p>
      <div class="cards">${mlist.map(x => `<div class="card mcard ${x.level === 'Advanced' ? 'adv' : ''}"><div class="row" style="justify-content:space-between"><small class="muted">${esc(x.level)}, ${esc((OBJ.find(o => o.id === x.setup.obj) || OBJ[0]).label.toLowerCase())}</small>${S.missionsDone[x.id] ? '<span class="pill ok">Done</span>' : ''}</div><h3>${esc(x.title)}</h3><p>${esc(loc(x.client))}</p><p>${esc(loc(x.story).split('. ')[0])}.</p><div class="row"><button class="b ${S.mission === x.id ? 'primary' : ''}" data-a="startMission" data-m="${x.id}">${S.mission === x.id ? 'In progress' : 'Start mission'}</button></div></div>`).join('') || '<p class="muted">No missions match these filters.</p>'}</div></section>
    ${tk ? ticketView(tk) : ''}
    <section class="block" id="tlist"><div class="bhead"><h2>Fault tickets</h2><span class="pill ${tSolved === TICKETS.length ? 'ok' : 'info'}">${tSolved} of ${TICKETS.length} solved</span></div><p class="sub">Each one is built on a real error message, metric or bill line from Azure, Google Cloud or AWS. Read the evidence, pick the fix, then see how to do it in the console and the CLI.</p>
      <div class="filters"><div class="seg" role="group" aria-label="Cloud">${[['all', 'All clouds']].concat(PORDER.map(p => [p, PROV[p].short])).map(([v, l]) => `<button class="${S.tProv === v ? 'on' : ''}" data-a="mFilter" data-k="tProv" data-v="${v}" aria-pressed="${S.tProv === v}">${v === 'all' ? '' : `<span class="pdot ${v}"></span> `}${l}</button>`).join('')}</div>
        <select data-b="tLevel" id="tLevel" aria-label="Ticket level" style="width:auto">${[['all', 'All levels'], ['Starter', 'Starter'], ['Intermediate', 'Intermediate'], ['Advanced', 'Advanced']].map(([v, l]) => `<option value="${v}" ${S.tLevel === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <label class="chk"><input type="checkbox" data-b="tHide" ${S.tHide ? 'checked' : ''}> Hide solved</label></div>
      <p class="muted">Showing ${tlist.length} of ${TICKETS.length}.</p>
      <div class="cards">${tlist.map(t => `<div class="card"><div class="row" style="justify-content:space-between"><small class="muted"><span class="pdot ${t.prov}"></span> ${PROV[t.prov].short}, ${esc(t.level)}</small>${S.tickets[t.id] === 'solved' ? '<span class="pill ok">Solved</span>' : ''}</div><h3>${esc(t.title)}</h3><p>${esc(loc(t.ticket))}</p><div class="row"><button class="b" data-a="openTicket" data-t="${t.id}">Open ticket</button></div></div>`).join('') || '<p class="muted">No tickets match these filters.</p>'}</div></section>
  </div>`;
};
function ticketView(t) {
  const st = S.tickets[t.id + ':pick'];
  return `<section class="block panel mbrief" id="ticket"><div class="bhead"><div><span class="muted"><span class="pdot ${t.prov}"></span> ${PROV[t.prov].short} ticket</span><h2 style="margin-top:4px">${esc(t.title)}</h2></div><button class="b ghost sm" data-a="closeTicket">Close</button></div>
    <p>${esc(loc(t.ticket))}</p><h3>Evidence</h3><div class="evidence">${esc(loc(t.evidence))}</div>
    <fieldset class="quiz" style="margin-top:12px"><legend>${esc(loc(t.q))}</legend>${t.opts.map((o, i) => `<button class="qo ${st != null ? (i === t.a ? 'right' : i === st ? 'wrong' : '') : ''}" data-a="pickTicket" data-t="${t.id}" data-i="${i}" ${st != null ? 'disabled' : ''}>${esc(loc(o))}</button>`).join('')}
    ${st != null ? `<p class="why"><b>${st === t.a ? 'Correct.' : 'Not quite.'}</b> ${esc(loc(t.why))}</p><h3>In the console</h3><p>${esc(loc(t.fix.portal))}</p><div class="codehead"><b>In the CLI</b><button class="b sm" data-a="copy" data-c="${esc(loc(t.fix.cli))}">${icon('copy')} Copy</button></div><pre>${esc(loc(t.fix.cli))}</pre>${st !== t.a ? '<button class="b sm" data-a="retryTicket" data-t="' + t.id + '">Try again</button>' : ''}` : ''}</fieldset></section>`;
}

// ================= ACADEMY =================
VIEWS.academy = () => {
  const m = MODULES.find(x => x.id === S.mod) || MODULES[0];
  return `<div class="page">
    <div class="bhead"><div><h1>Academy</h1><p class="sub">Seven short modules: an analogy, the points that matter at work and in interviews, and a quick quiz.</p></div><span class="pill info">${MODULES.filter(modDone).length} of ${MODULES.length} quizzes passed</span></div>
    <div class="mods">${MODULES.map((x, i) => `<button class="mod ${x.id === m.id ? 'on' : ''} ${modDone(x) ? 'done' : ''}" data-a="mod" data-m="${x.id}"><span class="mn">${modDone(x) ? '✓' : i + 1}</span><span><b>${esc(x.title)}</b><small>${x.mins} min read</small></span></button>`).join('')}</div>
    <section class="block panel reader" style="margin-top:16px"><h2>${esc(m.title)}</h2><p class="lede" style="font-size:16.5px">${esc(m.intro)}</p>
      <p class="like"><b>Think of it like this.</b> ${esc(m.like)}</p>
      <ul class="points" style="margin-top:14px">${m.points.map(p => `<li>${esc(loc(p))}</li>`).join('')}</ul>
      <h3>Quick quiz</h3>${m.quiz.map((q, qi) => { const k = m.id + ':' + qi; const ans = S.quiz[k]; return `<fieldset class="quiz"><legend>${esc(q.q)}</legend>${q.o.map((o, i) => `<button class="qo ${ans != null ? (i === q.a ? 'right' : i === ans ? 'wrong' : '') : ''}" data-a="quiz" data-k="${k}" data-i="${i}" ${ans != null ? 'disabled' : ''}>${esc(o)}</button>`).join('')}${ans != null ? `<p class="why"><b>${ans === q.a ? 'Right.' : 'Not quite.'}</b> ${esc(q.why)}</p>${ans !== q.a ? `<button class="b sm" data-a="quizReset" data-k="${k}">Try again</button>` : ''}` : ''}</fieldset>`; }).join('')}
    </section>
    <section class="block"><h2>Cloud translator</h2><p class="sub">The same idea has a different name on each cloud. If you know one, this maps it to the other two.</p>
      <div class="scroll"><table><thead><tr><th>Idea</th><th><span class="pdot azure"></span> Azure</th><th><span class="pdot gcp"></span> Google Cloud</th><th><span class="pdot aws"></span> AWS</th></tr></thead><tbody>${GLOSSARY.map(g => `<tr><td><b>${esc(g[0])}</b></td><td>${esc(g[1])}</td><td>${esc(g[2])}</td><td>${esc(g[3])}</td></tr>`).join('')}</tbody></table></div></section>
  </div>`;
};

// ================= INTERVIEW =================
VIEWS.interview = () => {
  const topics = ['all'].concat([...new Set(IVQ.map(q => q.topic))]);
  const list = IVQ.map((q, i) => ({ q, i })).filter(x => S.ivTopic === 'all' || x.q.topic === S.ivTopic);
  const known = IVQ.filter((q, i) => S.iv[i] === 'know').length;
  return `<div class="page">
    <div class="bhead"><div><h1>Interview prep</h1><p class="sub">Questions that come up for cloud, Modern Workplace and infrastructure roles. Answer out loud first, then open the model answer and mark how you did.</p></div><span class="pill ${known === IVQ.length ? 'ok' : 'info'}">${known} of ${IVQ.length} marked as known</span></div>
    <div class="filters"><div class="seg">${topics.map(t => `<button class="${S.ivTopic === t ? 'on' : ''}" data-a="ivTopic" data-v="${esc(t)}">${t === 'all' ? 'All topics' : esc(t)}</button>`).join('')}</div><button class="b sm" data-a="ivRandom">Random question</button></div>
    <div class="cards" style="grid-template-columns:repeat(auto-fill,minmax(320px,1fr))">${list.map(({ q, i }) => `<div class="card ivq ${S.iv[i] || ''}" id="iv${i}"><small class="muted">${esc(q.topic)}</small><h3>${esc(loc(q.q))}</h3>
      <details ${S.ivOpen === i ? 'open' : ''}><summary>Model answer</summary><p style="margin-top:8px">${esc(loc(q.a))}</p><p class="muted"><b>Mention:</b> ${q.k.map(esc).join(', ')}</p></details>
      <div class="row"><button class="b sm ${S.iv[i] === 'know' ? 'primary' : ''}" data-a="ivMark" data-i="${i}" data-v="know">I know this</button><button class="b sm ${S.iv[i] === 'revise' ? 'primary' : ''}" data-a="ivMark" data-i="${i}" data-v="revise">Revise</button></div></div>`).join('')}</div>
  </div>`;
};

// ================= ACTIONS =================
const ACT = {
  tab: el => go(el.dataset.t),
  cur: el => { S.cur = el.dataset.c; render(); },
  country: el => {
    const c = el.dataset.c; if (!COUNTRIES[c] || c === S.country) return;
    S.country = c; S.cur = COUNTRIES[c].cur; applyCountry(c); if (!$('#modal').hidden) closeModal(); render();
    toast(COUNTRIES[c].label + ': ' + PORDER.map(p => PROV[p].region).join(', ') + ', prices in ' + (c === 'us' ? 'US dollars' : 'pounds') + '.');
  },

  closeModal: () => closeModal(),
  copy: el => copyText(el.dataset.c || ''),
  pickObj: el => { const keep = S.plan; S.plan = defaultPlan(el.dataset.o); if (keep.obj === el.dataset.o) S.plan = keep; S.planned = true; if (S.tab !== 'plan') go('plan'); else render(); },
  setTier: el => { S.plan.tier = +el.dataset.v; S.planned = true; render(); },
  setPlan: el => { const k = el.dataset.k; S.plan[k] = el.dataset.v; if (k === 'os' && el.dataset.v === 'windows' && S.plan.diskGB < 128) S.plan.diskGB = 128; S.planned = true; render(); },
  setProv: el => { S.prov = el.dataset.p; S.portal.prov = el.dataset.p; S.term.prov = el.dataset.p; render(); },
  planGo: el => { S.planned = true; S.portal.prov = S.prov; S.term.prov = S.prov; if (el.dataset.t === 'script') termLoad(true); go(el.dataset.t); },
  resetAssume: () => { const f = freshState(); S.fx = f.fx; S.spot = f.spot; S.c1 = f.c1; S.c3 = f.c3; render(); },
  costProv: el => { S.costProv = el.dataset.v; render(); },
  startMission: el => { const m = MISSIONS.find(x => x.id === el.dataset.m); S.mission = m.id; const st = m.setup; S.plan = Object.assign(defaultPlan(st.obj), st.hours ? { burst: st.hours } : {}, { tier: st.tier, os: st.os, sched: st.sched, model: st.model }, st.plan || {}); if (S.plan.os === 'windows' && S.plan.diskGB < 128) S.plan.diskGB = 128; S.planned = true; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
  endMission: () => { S.mission = null; render(); },
  mFilter: el => { S[el.dataset.k] = el.dataset.v; render(); },
  mRandom: () => { const pool = MISSIONS.filter(x => !S.missionsDone[x.id] && (S.mLevel === 'all' || x.level === S.mLevel) && (S.mObj === 'all' || x.setup.obj === S.mObj)); const from = pool.length ? pool : MISSIONS; const pick = from[Math.floor(Math.random() * from.length)]; ACT.startMission({ dataset: { m: pick.id } }); toast('Your mission: ' + pick.title); },
  openTicket: el => { S.openTicket = el.dataset.t; render(); const t = $('#ticket'); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
  closeTicket: () => { S.openTicket = null; render(); },
  pickTicket: el => { const t = TICKETS.find(x => x.id === el.dataset.t); const i = +el.dataset.i; S.tickets[t.id + ':pick'] = i; if (i === t.a) S.tickets[t.id] = 'solved'; render(); },
  retryTicket: el => { delete S.tickets[el.dataset.t + ':pick']; render(); },
  mod: el => { S.mod = el.dataset.m; render(); },
  quiz: el => { S.quiz[el.dataset.k] = +el.dataset.i; render(); },
  quizReset: el => { delete S.quiz[el.dataset.k]; render(); },
  ivTopic: el => { S.ivTopic = el.dataset.v; render(); },
  ivMark: el => { const i = +el.dataset.i; S.iv[i] = S.iv[i] === el.dataset.v ? null : el.dataset.v; render(); },
  ivRandom: () => { const i = Math.floor(Math.random() * IVQ.length); S.ivTopic = 'all'; S.ivOpen = i; render(); const c = $('#iv' + i); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'center' }); },
  menu: () => { modal(`<h2>Lab settings</h2>
    <h3>Your country</h3><p class="muted">Sets the regions, list prices, currency and time zone used in every tab, the scripts and the missions.</p>
    <div class="seg" role="group" aria-label="Country" style="margin-bottom:14px">${Object.values(COUNTRIES).map(c => `<button class="${S.country === c.key ? 'on' : ''}" data-a="country" data-c="${c.key}" aria-pressed="${S.country === c.key}">${c.label}</button>`).join('')}</div>
    <h3>Background colour</h3><p class="muted">Pick a colour for the page background. The lab uses a soft shade of it and keeps following your device's light or dark setting, so text stays easy to read.</p>
    <div class="bgsw" role="group" aria-label="Background colour">${BGS.map(([k, l, c]) => `<button class="sw" data-a="bgPick" data-c="${k}" style="--sw:${c}"><i aria-hidden="true"></i>${l}</button>`).join('')}<label class="sw"><input type="color" id="bgPick" value="${HEX.test(S.bgCustom || '') ? S.bgCustom : '#0f7c8b'}" aria-label="Choose your own background colour">Your own</label></div>
    <p class="muted">Your plan, builds, missions, quiz answers and colour choice are saved in this browser only.</p>
    <div class="row"><button class="b danger" data-a="resetAll">Reset all progress</button><button class="b" data-a="closeModal">Close</button></div>
    <h3>About</h3><p class="muted">8/24 Elite Cloud VM Lab. Prices are list prices for London (UK South, europe-west2, eu-west-2) and the US (East US, us-central1, us-east-1), checked on ${PRICE_META.checked}. The portal and terminal are simulations: nothing here connects to Azure, Google Cloud or AWS.</p>`); applyBg(); },
  bgPick: el => { S.bg = el.dataset.c; applyBg(); save(); },
  resetAll: () => { try { localStorage.removeItem(KEY); } catch (e) { } S = freshState(); applyCountry(S.country); closeModal(); go('start'); }
};

function setPath(path, val) { const ks = path.split('.'); let o = S; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]]; o[ks[ks.length - 1]] = val; }
function bindVal(el) { if (el.type === 'checkbox') return el.checked; if (el.hasAttribute('data-n')) { const n = parseFloat(el.value); return isNaN(n) ? 0 : n; } return el.value; }

function boot(data) {
  load();
  if (data && data.S) S = Object.assign(S, data.S);
  if (!COUNTRIES[S.country]) S.country = 'uk';
  applyCountry(S.country);
  const h = (location.hash || '').slice(1); if (TABS.some(t => t[0] === h)) S.tab = h;
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-a]'); if (!el) return;
    const fn = ACT[el.dataset.a];
    if (fn) { if (el.tagName === 'A') e.preventDefault(); fn(el, e); }
  });
  document.addEventListener('change', e => {
    const el = e.target;
    if (el.id === 'bgPick') { S.bg = 'custom'; S.bgCustom = el.value; applyBg(); save(); return; }
    if (el.dataset.b) { setPath(el.dataset.b, bindVal(el)); if (el.dataset.b.startsWith('plan.')) S.planned = true; if (textLike(el)) softRender(); else render(); return; }
    if (ON_CHANGE.some(f => f(el, e))) return;
    simChange(el, e);
  });
  document.addEventListener('input', e => { if (e.target.id === 'bgPick') { S.bg = 'custom'; S.bgCustom = e.target.value; applyBg(); save(); return; } if (ON_INPUT.some(f => f(e.target, e))) return; simInput(e.target, e); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); if (ON_KEY.some(f => f(e))) return; simKey(e); });
  window.addEventListener('hashchange', () => { const t = (location.hash || '').slice(1); if (TABS.some(x => x[0] === t) && t !== S.tab) { S.tab = t; render(); } });
  render();
}
