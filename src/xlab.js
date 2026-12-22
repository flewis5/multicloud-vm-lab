// ---- xlab.js ----
// How the Cloud VM Lab plugs into the shared add-ons (xvideos.js, xhandbook.js, xtrouble.js):
// XV lists the videos, XH the handbooks and XT the troubleshooting lab, all per cloud.
const VM_AREAS = { basics: 'VM basics', build: 'The create wizard', size: 'Sizes, GPUs and quotas', net: 'Networking and access', disk: 'Disks and backups', cost: 'Costs and billing', ops: 'Policy and operations' };
const VM_TK_AREA = { 't-rdp': 'net', 't-ssh': 'net', 't-bill': 'cost', 't-quota': 'size', 't-driver': 'size', 't-migrate': 'size', 't-spot': 'cost', 't-trial': 'size', 't-zone': 'size', 't-policy': 'ops', 't-lock': 'ops', 't-outbound': 'net', 't-credits': 'size', 't-kms': 'ops', 't-resize': 'size', 't-adminname': 'build', 't-pem': 'net', 't-ssm': 'net', 't-imds': 'ops', 't-ami': 'build', 't-gp2': 'disk', 't-unlimited': 'cost', 't-guardduty': 'net', 't-iap4003': 'net', 't-iap4033': 'net', 't-cloudnat': 'net', 't-orgpolicy': 'ops', 't-quota-cpu': 'size', 't-sa': 'ops', 't-staticip': 'cost' };
const VM_CLOUDS = [['azure', 'Azure'], ['gcp', 'Google Cloud'], ['aws', 'AWS']];
const vmName = p => (PROV[p] || {}).short || p;
const vmPick = (k, def) => { const s = S.xs || (S.xs = {}); return s[k] || def; };
const vmSet = (k, v) => { (S.xs || (S.xs = {}))[k] = v; };

// ---------- the create wizard as a walkthrough ----------
// The wizard's sections are drawn by portalSection(), which calls fld() once per field. While a walkthrough is
// built, fld() is swapped for a recorder and the form is set to the one being drawn, so the video always shows
// the lab's real fields, options and help text. The brief is the default plan: a website on Linux.
const vmUnesc = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
function vmCtl(html) {
  const h = String(html || ''); const keys = [...new Set([...h.matchAll(/data-f[mtr]?="([^"]+)"/g)].map(m => m[1]))];
  const lab = (re, src) => [...String(src == null ? h : src).matchAll(re)].map(m => vmUnesc(m[1]).trim());
  let d;
  if (/data-ft=/.test(h)) { const v = [...h.matchAll(/data-j="(\d)" value="([^"]*)"/g)].map(m => vmUnesc(m[2])); const items = []; for (let i = 0; i + 1 < v.length; i += 2) if (v[i]) items.push(v[i] + ' = ' + v[i + 1]); d = { type: 'list', items, none: 'No tags' }; }
  else if (/data-fr=/.test(h)) { const items = h.split('<div class="rule">').slice(1).map(r => lab(/<option value="[^"]*" selected>([^<]*)<\/option>/g, r).join(' from ')).filter(Boolean); d = { type: 'list', items, none: 'No rules' }; }
  else if (/type="radio"/.test(h)) d = { type: 'radio', opts: [...h.matchAll(/<input type="radio"[^>]*?( checked)?> ([^<]*)<\/label>/g)].map(m => [vmUnesc(m[2]).trim(), !!m[1]]) };
  else if (/data-fm=/.test(h)) d = { type: 'multi', opts: [...h.matchAll(/<input type="checkbox"[^>]*?( checked)?> ([^<]*)<\/label>/g)].map(m => [vmUnesc(m[2]).trim(), !!m[1]]) };
  else if ((h.match(/type="checkbox"/g) || []).length > 1) d = { type: 'multi', opts: [...h.matchAll(/<input[^>]*type="checkbox"[^>]*?( checked)?>\s*([^<]*)/g)].map(m => [vmUnesc(m[2]).trim(), !!m[1]]) };
  else if (/type="checkbox"/.test(h)) {
    const m = h.match(/<input[^>]*type="checkbox"[^>]*?( checked)?>\s*([^<]*)/); d = { type: 'chk', on: !!(m && m[1]), l: m ? vmUnesc(m[2]).trim() : '' };
    // a box with a setting beside it, such as Allow SSH plus its source, or a time limit plus its hours
    const extra = lab(/<option value="[^"]*" selected>([^<]*)<\/option>/g).concat([...h.matchAll(/<input[^>]*type="(?:text|number)"[^>]*value="([^"]*)"/g)].map(x => vmUnesc(x[1])));
    if (extra.length) d.l += ': ' + extra.join(', ');
  }
  else if (/<select/.test(h)) { const m = h.match(/<option value="[^"]*" selected>([^<]*)<\/option>/) || h.match(/<option[^>]*>([^<]*)<\/option>/); d = { type: 'sel', text: m ? vmUnesc(m[1]) : '' }; }
  else { const m = h.match(/<input[^>]*value="([^"]*)"/); d = m ? { type: 'text', text: vmUnesc(m[1]) } : { type: 'text', text: vStrip(h).trim() }; }
  d.keys = keys; d.sig = JSON.stringify([d.type, d.text, d.on, d.l, d.opts, d.items]); return d;
}
function vmCtx(p, f, fn) {
  const keep = { plan: S.plan, form: S.portal.forms[p], checked: S.portal.checked, iss: ISS, fld };
  let rec = [];
  try {
    S.plan = defaultPlan('web'); S.portal.checked = false; ISS = {};
    if (f) S.portal.forms[p] = JSON.parse(JSON.stringify(f));
    fld = (pp, k, label, ctl, why) => { rec.push({ k, label: vStrip(label), ctl, why: vStrip(why || '') }); return ''; };
    return fn(sec => { rec = []; portalSection(p, sec); return rec.slice(); });
  } finally { S.plan = keep.plan; if (keep.form === undefined) delete S.portal.forms[p]; else S.portal.forms[p] = keep.form; S.portal.checked = keep.checked; ISS = keep.iss; fld = keep.fld; }
}
const vmSecs = p => SECS[p].filter(s => s[0] !== 'review');
function vmIssues(p, f) { const iss = {}; validate(p, f).forEach(x => { if (!iss[x.f] || iss[x.f].lvl === 'warn') iss[x.f] = { lvl: x.lvl, msg: x.msg }; }); return iss; }
function vmSetText(d) {
  if (d.type === 'chk') return (d.on ? 'Tick ' : 'Untick ') + (d.l || 'it') + '.';
  if (d.type === 'radio') { const o = (d.opts || []).find(x => x[1]); return 'Choose ' + (o ? o[0] : 'the right option') + '.'; }
  if (d.type === 'multi') { const on = (d.opts || []).filter(x => x[1]).map(x => x[0]); return on.length ? 'Tick ' + vList(on) + '.' : 'Untick every option.'; }
  if (d.type === 'list') return d.items.length ? 'Set ' + vList(d.items) + '.' : 'Remove every entry.';
  if (d.type === 'sel') return 'Choose ' + d.text + '.';
  return d.text ? 'Type ' + d.text + '.' : 'Leave it empty.';
}
const VM_PORTAL = {
  azure: { name: 'Microsoft Azure', url: 'portal.azure.com', short: 'Azure portal', verb: 'Create', done: 'Your deployment is complete', title: 'Create a VM in the Azure portal' },
  gcp: { name: 'Google Cloud', url: 'console.cloud.google.com', short: 'Google Cloud console', verb: 'Create', done: 'VM instance created', title: 'Create a VM instance in the Google Cloud console' },
  aws: { name: 'AWS Management Console', url: 'console.aws.amazon.com', short: 'AWS console', verb: 'Launch instance', done: 'Success: instance launched', title: 'Launch an EC2 instance in the AWS console' }
};
const VM_IID = 'i-0a1b2c3d4e5f67890';
function vmWalk(p) {
  const PT = VM_PORTAL[p];
  const def = vmCtx(p, null, () => portalDefaults(p)); const rec = vmCtx(p, null, () => recForm(p));
  const fields = (sec, f) => vmCtx(p, f, cap => { const iss = vmIssues(p, f); return cap(sec).map(x => Object.assign(vmCtl(x.ctl), { k: x.k, label: x.label, issue: iss[x.k] || null })); });
  return {
    id: p, scope: p, area: 'build', level: 'Starter', dot: p, title: PT.title, portal: PT, verb: PT.verb, done: PT.done, ruleTitle: 'Build check',
    desc: 'Every section of the wizard, from its real defaults to a safe build for the standard brief: a small business website on Linux.',
    brief: 'The brief: a small business website on Linux, in {where}, running all month. Visitors need HTTPS and HTTP. SSH is for you only, from your own IP address. The wizard starts on its real defaults, and some of them are unsafe or wasteful: watch for them.',
    crumb: CRUMB[p], secs: SECS[p], def, rec, fields,
    steps: () => {
      const out = []; let f = JSON.parse(JSON.stringify(def));
      vmSecs(p).forEach(([sec]) => {
        const wantF = vmCtx(p, rec, cap => cap(sec));
        wantF.forEach(x => {
          const after = vmCtl(x.ctl); if (!after.keys.length) return;
          const nowF = vmCtx(p, f, cap => cap(sec)).find(y => y.k === x.k); const before = nowF ? vmCtl(nowF.ctl) : null;
          if (before && before.sig === after.sig) return;
          const iss = vmIssues(p, f)[x.k];
          out.push({ k: x.k, sec, label: x.label, keys: after.keys, set: iss ? vmSetText(after) : x.label + ': ' + vmSetText(after).replace(/^./, c => c.toLowerCase()), why: x.why, issue: iss ? iss.msg : '' });
          after.keys.forEach(k => { f[k] = JSON.parse(JSON.stringify(rec[k])); });
        });
      });
      return out;
    },
    review: f => vmCtx(p, f, () => review(formToDep(p, f), want(p)).map(x => [x.text, x.ok])),
    created: f => vmCtx(p, f, () => deployLog(p, Object.assign(formToDep(p, f), { iid: VM_IID }))),
    tests: f => vmCtx(p, f, () => {
      const dep = formToDep(p, f); const P = PROV[p]; const win = dep.os === 'windows'; const port = win ? 3389 : 22; const proto = win ? 'RDP' : 'SSH';
      const web = dep.publicIp && (dep.rules || []).some(r => r.port === 443 && r.from === 'any');
      const open = (dep.rules || []).some(r => (r.port === 22 || r.port === 3389) && r.from === 'any');
      const R = (lvl, title, lines) => ({ lvl, title, lines });
      return [
        { label: 'A visitor opens the website over HTTPS', res: web ? R('ok', 'The page loads', ['The request reaches port 443 on the public IP address, and a rule allows it.']) : R('bad', 'The page does not load', ['Nothing allows port 443 from the internet, so visitors time out.']) },
        { label: 'Someone on the internet tries ' + proto + ' on port ' + port, res: open ? R('bad', 'They reach the sign-in prompt', ['Port ' + port + ' is open to every address, so bots start guessing passwords within minutes.']) : R('ok', 'Blocked', ['The firewall drops the attempt: only your own IP address can reach port ' + port + '.']) }
      ];
    }),
    endCap: 'Now do it yourself in the portal lab. Pick the same cloud, and press Check my build to see how you are doing.'
  };
}

// ---------- videos ----------
const XV = {
  areas: VM_AREAS,
  scopes: [['all', 'All clouds']].concat(VM_CLOUDS),
  scopeLabel: 'Cloud',
  scope: () => vmPick('vid', 'all'),
  setScope: k => vmSet('vid', k),
  explainers: () => VM_EXPLAINERS,
  walks: () => PORDER.map(vmWalk),
  tickets: () => TICKETS.map(t => Object.assign({}, t, { area: VM_TK_AREA[t.id] || 'basics', scope: t.prov, provName: vmName(t.prov) })),
  tryWalk: p => { if (PROV[p]) { S.portal.prov = p; S.prov = p; S.term.prov = p; S.portal.phase = 'form'; } go('portal'); },
  openTicket: id => { S.openTicket = id; go('missions'); setTimeout(() => { const t = document.getElementById('ticket'); if (t) t.scrollIntoView({ block: 'start' }); }, 80); },
  openModule: m => { if (m && MODULES.some(x => x.id === m)) S.mod = m; go(m ? 'academy' : 'missions'); }
};

// ---------- handbook ----------
const XH = {
  checked: '22 December 2026',
  scopes: VM_CLOUDS, scopeLabel: 'Cloud',
  scope: () => vmPick('hb', S.prov || 'azure'),
  setScope: k => vmSet('hb', k),
  secs: c => VM_HB[c] || VM_HB.azure,
  title: c => vmName(c) + ' VM handbook',
  sub: c => 'The reference to keep open while you build and run ' + vmName(c) + ' VMs: consoles, commands, sizes, ports, disks, what you pay for, error messages, limits and playbooks.',
  docTitle: c => '8/24 Elite Cloud VM Lab: the ' + vmName(c) + ' VM handbook',
  file: c => ({ azure: 'azure-vm-handbook.md', gcp: 'google-cloud-vm-handbook.md', aws: 'aws-vm-handbook.md' })[c],
  placeholder: 'Search: an error code, a command, a port, a size, a term...',
  related: q => {
    const c = XH.scope(); const parts = String(q || '').toLowerCase().trim().split(/\s+/).filter(Boolean); const hit = txt => { const t = String(loc(txt)).toLowerCase(); return parts.every(p => t.includes(p)); };
    return [
      { h: 'Fault tickets', items: TICKETS.filter(t => t.prov === c && hit([t.title, t.ticket, t.evidence, t.why, t.fix.portal, t.fix.cli].join(' '))).map(t => ({ small: vmName(t.prov) + ', ' + t.level, title: t.title, text: t.ticket, a: 'vTicket', data: { t: t.id }, btn: 'Open the ticket' })) },
      { h: 'Troubleshooting cases', items: VM_CASES.filter(x => x.track === c && hit([x.title, x.ticket, x.brief, x.why, x.learn].join(' '))).map(x => ({ small: vmName(x.track) + ', ' + x.level, title: x.title, text: x.ticket, a: 'trOpen', data: { c: x.id }, btn: 'Open the case' })) }
    ];
  }
};

// ---------- troubleshooting lab ----------
const XT = {
  scopes: VM_CLOUDS, scopeLabel: 'Cloud',
  scope: () => vmPick('trb', S.prov || 'azure'),
  setScope: k => vmSet('trb', k),
  name: c => vmName(c),
  areaName: k => VM_AREAS[k] || k,
  levels: ['Starter', 'Intermediate', 'Advanced'],
  intro: c => 'Work real ' + vmName(c) + ' VM faults the way you would on shift: read the logs, the VM\'s settings, the network rules and who has access, find the evidence, name the cause and fix it. Nothing connects to a real cloud.',
  env: VM_TRB_ENV, logs: VM_TRB_LOGS, fill: VM_TRB_FILL, def: VM_TRB_DEF, where: VM_TRB_WHERE,
  cases: VM_CASES,
  module: id => { const m = MODULES.find(x => x.id === id); return m ? { id: m.id, title: m.title } : null; },
  openModule: m => XV.openModule(m),
  vidArea: x => x.prov,
  cliTitle: 'On the command line'
};
