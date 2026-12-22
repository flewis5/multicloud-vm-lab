// ---- xtrouble.js ----
// The troubleshooting lab: real faults on a simulated estate. Shared by the 8/24 Elite labs. Each case has the user's
// ticket and the evidence an engineer would find: logs, the console's settings, rules and tables, who has access,
// command output, and an error lookup built from the handbook. Find the evidence, name the cause, then choose the
// fixes and let the estate prove them. Nothing connects to a real service.
// The lab describes its estate through XT (see the lab's own xlab.js): env, logs, fill, def, cases, where and the scope.
Object.entries({
  doc: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
  folder: 'M3 6h6l2 2h10v11H3z',
  wrench: 'M15 4a5 5 0 0 0-4.6 7L4 17.4 6.6 20l6.4-6.4A5 5 0 0 0 20 9l-3 1-2-2 1-3z',
  trouble: 'M15 4a5 5 0 0 0-4.6 7L4 17.4 6.6 20l6.4-6.4A5 5 0 0 0 20 9l-3 1-2-2 1-3z',
  pin: 'M12 17v5M8 3h8l-1 6 3 3H6l3-3z',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01',
  handbook: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z M5 17a3 3 0 0 1 3-3h11 M9 8h6',
  table: 'M3 5h18v14H3z M3 10h18 M9 10v9',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M16.5 16.5L21 21',
  network: 'M12 3v6 M5 15v-3h14v3 M3 15h4v6H3z M10 15h4v6h-4z M17 15h4v6h-4z M9 3h6v6H9z',
  key: 'M14 4a6 6 0 1 0 1.7 11.7L18 18h2v2h2v-3l-4.3-4.3A6 6 0 0 0 14 4z M15 8h.01',
  cli: 'M3 5h18v14H3z M7 10l3 2-3 2 M12 15h5',
  cloud: 'M7 18h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.3 9.3 4.4 4.4 0 0 0 7 18z',
  check: 'M5 12l5 5 9-10',
  play: 'M8 5l11 7-11 7z'
}).forEach(([k, d]) => { if (!ICONS[k]) ICONS[k] = d; });
const trbTools = c => XT.tools ? XT.tools(c) : [['logs', 'Logs', 'doc'], ['res', XT.env[c].res, 'cloud'], ['net', XT.env[c].net, 'network'], ['acc', XT.env[c].acc, 'key'], ['shell', XT.env[c].shell, 'cli'], ['codes', 'Error lookup', 'search']];
const trbCode = (title, code) => code ? `<div class="codehead"><b>${esc(title)}</b><button class="b sm" data-a="copy" data-c="${esc(code)}">${icon('copy')} Copy</button></div><pre>${esc(code)}</pre>` : '';
const TRB_FIRST = ['Read the whole error, and note the time, the resource and the identity in it.', 'Check whether the platform itself has a problem before you change anything.', 'Find the log that recorded the failure, and the line that explains it, not only the line that says it failed.', 'Compare what is set with what should be set: the setting, the rule, the role or the route.', 'Change one thing, then prove it worked with the same evidence that showed the fault.'];
// ---------- reading a case ----------
const TRB_PARSED = {};
function trbParse(s) {
  if (!TRB_PARSED[s]) TRB_PARSED[s] = String(s).replace(/^\n+|\n+$/g, '').split('\n').filter(Boolean).map(l => { const m = l.match(/^([^|]*)\|([^|]*)\|(.*)$/); return m ? { t: m[1], f: m[2], x: m[3] } : { t: '', f: l.indexOf('!') === 0 ? '!' : '', x: l.replace(/^!/, '') }; });
  return TRB_PARSED[s];
}
const trbFixed = st => st.fx === 'ok';
const trbLogKeys = c => XT.logs[c.track].map(x => x[0]).concat(Object.keys(c.logs || {}).filter(k => !XT.logs[c.track].some(x => x[0] === k)));
const trbLogMeta = (c, k) => { const m = XT.logs[c.track].find(x => x[0] === k) || (c.logMeta || {})[k] || [k, k, '']; return { name: m[1], dir: m[2] }; };
function trbLogLines(c, st, k) {
  const base = trbParse((c.logs || {})[k] || (XT.fill[c.track] || {})[k] || '').map((l, i) => Object.assign({}, l, { id: 'L:' + k + ':' + i }));
  if (!trbFixed(st) || !c.done || !c.done.logs || !c.done.logs[k]) return base;
  return base.concat(trbParse(c.done.logs[k]).map((l, i) => Object.assign({}, l, { id: 'L:' + k + ':n' + i, nw: true })));
}
const trbSev = f => f.indexOf('e') >= 0 ? 'e' : f.indexOf('w') >= 0 ? 'w' : '';
function trbResRows(c, st) {
  const done = trbFixed(st) && c.done && c.done.res || {};
  return c.res.rows.map((r, i) => ({ i, sec: r[0], l: r[1], v: done[i] != null ? done[i] : r[2], ch: done[i] != null }));
}
// Tables (network rules, routes, role assignments) and documents (policies). A fix can replace a table by its title.
const trbRowKey = r => JSON.stringify(r.slice(0, -1).concat(r[r.length - 1] === '!' ? [] : [r[r.length - 1]]));
function trbTables(c, st, kind) {
  const base = c[kind] || (XT.def[c.track] || {})[kind] || [];
  const done = trbFixed(st) && c.done && c.done[kind];
  if (!done) return base.map(t => ({ t, ch: {} }));
  const out = base.map(t => { const n = done.find(d => d.t === t.t); if (!n) return { t, ch: {} }; const old = new Set((t.rows || []).map(trbRowKey)); const ch = {}; (n.rows || []).forEach((r, i) => { if (!old.has(trbRowKey(r))) ch[i] = true; }); return { t: n, ch, docCh: n.doc && n.doc !== t.doc }; });
  done.filter(d => !base.some(t => t.t === d.t)).forEach(d => out.push({ t: d, ch: Object.fromEntries((d.rows || []).map((r, i) => [i, true])), docCh: !!d.doc }));
  return out;
}
const trbDocLines = d => String(loc(d.doc)).split('\n').map(l => ({ clue: l.indexOf('!') === 0, x: l.replace(/^!/, '') }));
function trbShell(c, st) {
  const list = (c.shell || []).concat(((XT.def[c.track] || {}).shell || [])); const done = trbFixed(st) && c.done && c.done.shell || {};
  return list.map((s, i) => ({ i, cmd: s.cmd, out: done[i] != null ? done[i] : s.out, ch: done[i] != null }));
}
const trbOutLines = s => String(loc(s.out)).split('\n').map(l => ({ clue: l.indexOf('!') === 0, x: l.replace(/^!/, '') }));
function trbClues(c) {
  const ids = []; const st = { fx: '' };
  trbLogKeys(c).forEach(k => trbLogLines(c, st, k).forEach(l => { if (l.f.indexOf('!') >= 0) ids.push(l.id); }));
  c.res.rows.forEach((r, i) => { if (r[3] === '!') ids.push('S:' + i); });
  ['net', 'acc'].forEach(kind => trbTables(c, st, kind).forEach(({ t }, ti) => { const p = kind === 'net' ? 'N' : 'A'; if (t.doc) trbDocLines(t).forEach((l, li) => { if (l.clue) ids.push(p + ':' + ti + ':' + li); }); else (t.rows || []).forEach((r, ri) => { if (r[r.length - 1] === '!') ids.push(p + ':' + ti + ':' + ri); }); }));
  trbShell(c, st).forEach(s => trbOutLines(s).forEach((l, li) => { if (l.clue) ids.push('X:' + s.i + ':' + li); }));
  return ids;
}
const trbNeeds = c => c.fix.map((f, i) => i).filter(i => c.fix[i][1] === 'need');
function trbCheckFix(c, picks) {
  const bad = picks.filter(i => c.fix[i] && c.fix[i][1] === 'no'); const miss = trbNeeds(c).filter(i => !picks.includes(i));
  return { ok: !bad.length && !miss.length, bad, miss, msg: bad.length ? '' : miss.length ? c.fix[miss[0]][4] : '' };
}
// The error lookup searches the handbook's error table for this cloud, so the two always agree.
const trbErrRows = c => ((XH.secs(c) || []).find(s => s.id === 'errors') || { rows: [] }).rows;
const trbErrKey = r => String(r[0]).split(/[\s:(]/)[0];
function trbLookup(c, q) {
  q = String(q || '').trim().toLowerCase(); if (!q) return null; if (q.length < 3) return { err: 'Type at least three characters of the code or message.' };
  return { rows: trbErrRows(c).filter(r => loc(r[0]).toLowerCase().includes(q) || (q.length >= 5 && loc(r[1]).toLowerCase().includes(q))) };
}
const trbCodesIn = (c, txt) => { const t = String(loc(txt)); return [...new Set(trbErrRows(c).map(trbErrKey).filter(k => k.length >= 6 && t.indexOf(k) >= 0))]; };

// ---------- state ----------
const trbScope = () => XT.scope();
const TRB_LIST = () => XT.cases.filter(c => c.track === trbScope());
function trbS() {
  if (!S.trb || typeof S.trb !== 'object') S.trb = {};
  const I = S.trb; if (!I.c || typeof I.c !== 'object') I.c = {}; if (!I.fresh || typeof I.fresh !== 'object') I.fresh = {};
  if (!I.cur || typeof I.cur !== 'object') I.cur = {};
  const L = TRB_LIST(); if (L.length && !L.some(c => c.id === I.cur[trbScope()])) I.cur[trbScope()] = L[0].id;
  if (!trbTools(trbScope()).some(t => t[0] === I.tool)) I.tool = 'logs';
  return I;
}
const trbCase = id => XT.cases.find(c => c.id === (id || trbS().cur[trbScope()])) || TRB_LIST()[0];
function trbCS(id) { const I = trbS(); if (!I.c[id] || typeof I.c[id] !== 'object') I.c[id] = { ev: '', dx: null, dxOk: false, pick: [], fx: '', res: null, tries: 0, done: false }; if (!Array.isArray(I.c[id].pick)) I.c[id].pick = []; return I.c[id]; }
const trbDoneId = id => { const st = S.trb && S.trb.c && S.trb.c[id]; return !!(st && st.done); };
const trbDoneCount = c => XT.cases.filter(x => x.track === (c || trbScope()) && trbDoneId(x.id)).length;
function trbGoCase(id) { const I = trbS(); const c = XT.cases.find(x => x.id === id); if (!c) return; I.cur[c.track] = c.id; I.sel = ''; I.msg = null; I.q = ''; I.log = c.first || XT.logs[c.track][0][0]; I.sh = 0; I.code = ''; }
function trbCheckDone(c) {
  const st = trbCS(c.id);
  if (st.ev && st.dxOk && st.fx === 'ok' && !st.done) { st.done = true; trbS().fresh[c.id] = true; setTimeout(() => toast('Case closed: ' + loc(c.title)), 60); }
}
// Load the full answer (for "Show the solution", and for missions).
function trbSolveCase(id, quiet) {
  const c = XT.cases.find(x => x.id === id); if (!c) return; const I = trbS(); const cl = trbClues(c)[0];
  I.c[c.id] = { ev: cl, dx: c.a, dxOk: true, pick: trbNeeds(c), fx: 'ok', res: trbCheckFix(c, trbNeeds(c)), tries: 0, done: true, shown: !quiet };
  I.fresh[c.id] = true;
  if (I.cur[c.track] === c.id) { I.sel = cl; I.msg = null; trbShowId(c, cl); }
}
function trbResetCase(id) { const I = trbS(); delete I.c[id]; delete I.fresh[id]; const c = XT.cases.find(x => x.id === id); if (c && I.cur[c.track] === id) { I.sel = ''; I.msg = null; I.q = ''; } }
// Open the tool that holds a piece of evidence.
function trbShowId(c, id) {
  const I = trbS(); const t = id.slice(0, 1);
  if (t === 'L') { I.tool = 'logs'; I.log = id.slice(2, id.lastIndexOf(':')); } else if (t === 'S') I.tool = 'res'; else if (t === 'N') I.tool = 'net'; else if (t === 'A') I.tool = 'acc'; else if (t === 'X') { I.tool = 'shell'; I.sh = +id.split(':')[1]; }
}

// ---------- views ----------
const trbHi = (x, q) => { x = loc(x); if (!q) return esc(x); const re = new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'); return x.split(re).map((p, i) => i % 2 ? `<mark>${esc(p)}</mark>` : esc(p)).join(''); };
function trbLogsView(c, st, I) {
  const keys = trbLogKeys(c); if (!keys.includes(I.log)) I.log = keys[0];
  const k = I.log, M = trbLogMeta(c, k); const all = trbLogLines(c, st, k); const q = (I.q || '').trim();
  const lines = all.filter(l => (!I.err || trbSev(l.f)) && (!q || loc(l.x).toLowerCase().indexOf(q.toLowerCase()) >= 0));
  after.push(() => { const box = document.querySelector('.trb-files'), on = box && box.querySelector('.on'); if (box && on && box.scrollWidth > box.clientWidth) box.scrollLeft = Math.max(0, on.offsetLeft - box.offsetLeft - 12); });
  return `<div class="trb-logs"><nav class="trb-files" aria-label="Logs">${keys.map(x => { const L = trbLogLines(c, st, x); const m = trbLogMeta(c, x); const errs = L.filter(l => trbSev(l.f) === 'e').length; return `<button class="${x === k ? 'on' : ''}" data-a="trbLog" data-k="${esc(x)}" aria-pressed="${x === k}">${icon('doc')}<b>${esc(loc(m.name))}</b><small>${L.length} line${L.length === 1 ? '' : 's'}${errs ? ', ' + errs + ' error' + (errs === 1 ? '' : 's') : ''}</small></button>`; }).join('')}</nav>
    <div class="trb-cm"><div class="trb-cmbar"><b>${esc(loc(M.name))}</b><span>${esc(loc(M.dir))}</span></div>
      <div class="trb-find"><label class="trb-q">${icon('search')}<input id="trbQ" type="search" value="${esc(I.q || '')}" placeholder="Find in this log: a name, a code, Failed, 403" aria-label="Find in this log" autocomplete="off"></label>
        <button class="b sm ${I.err ? 'on' : ''}" data-a="trbErr" aria-pressed="${!!I.err}">Errors and warnings only</button><span class="muted small">${lines.length} of ${all.length} lines</span></div>
      <div class="trb-grid" role="table" aria-label="Log lines"><div class="trb-gh" role="row"><span>Time</span><span>Event</span></div>
        ${lines.map(l => { const sv = trbSev(l.f); return `<button role="row" class="trb-gr ${sv ? 'sev-' + sv : ''} ${I.sel === l.id ? 'on' : ''} ${l.nw ? 'nw' : ''}" data-a="trbSel" data-id="${esc(l.id)}"><span class="trb-d">${esc(l.t || '')}</span><span class="trb-t">${l.nw ? '<i class="pill info">new</i> ' : ''}${trbHi(l.x, q)}</span></button>`; }).join('') || '<p class="muted" style="padding:10px">No lines match.</p>'}</div></div></div>`;
}
function trbResView(c, st, I) {
  const rows = trbResRows(c, st); const secs = [...new Set(rows.map(r => r.sec))]; const E = XT.env[c.track];
  return `<div class="trb-int"><div class="trb-intop"><span class="pdot ${E.dot}"></span><b>${esc(E.res)}</b><span class="mono">${esc(E.host)}</span></div>
    <div class="trb-crumb">${esc(loc(c.res.path)).replace(/ &gt; /g, ' &gt; ')}</div><h3>${esc(loc(c.res.t))} <small class="muted">${esc(loc(c.res.ty))}</small></h3>
    ${secs.map(s => `<h4>${esc(loc(s))}</h4><div class="trb-kv">${rows.filter(r => r.sec === s).map(r => `<button class="trb-kr ${I.sel === 'S:' + r.i ? 'on' : ''} ${r.ch ? 'ch' : ''}" data-a="trbSel" data-id="S:${r.i}"><span>${esc(loc(r.l))}</span><span>${r.ch ? '<i class="pill ok">changed</i> ' : ''}${esc(loc(r.v))}</span></button>`).join('')}</div>`).join('')}</div>`;
}
function trbTablesView(c, st, I, kind) {
  const p = kind === 'net' ? 'N' : 'A';
  return `<div class="trb-tbls">${trbTables(c, st, kind).map(({ t, ch, docCh }, ti) => t.doc
    ? `<div class="trb-tb"><div class="trb-tbh">${icon('doc')}<b>${esc(loc(t.t))}</b>${docCh ? '<i class="pill ok">changed</i>' : ''}</div><div class="trb-doc" role="list">${trbDocLines(t).map((l, li) => `<button role="listitem" class="trb-dl ${I.sel === p + ':' + ti + ':' + li ? 'on' : ''}" data-a="trbSel" data-id="${p}:${ti}:${li}">${esc(l.x) || '&nbsp;'}</button>`).join('')}</div></div>`
    : `<div class="trb-tb"><div class="trb-tbh">${icon('table')}<b>${esc(loc(t.t))}</b></div><div class="scroll"><table class="trb-rt"><thead><tr>${t.cols.map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${t.rows.map((r, ri) => { const cells = r.slice(0, t.cols.length); return `<tr class="${I.sel === p + ':' + ti + ':' + ri ? 'on' : ''} ${ch[ri] ? 'ch' : ''}" data-a="trbSel" data-id="${p}:${ti}:${ri}" tabindex="0" role="button">${cells.map((x, ci) => `<td data-l="${esc(t.cols[ci])}">${ci === 0 && ch[ri] ? '<i class="pill ok">new</i> ' : ''}${esc(loc(x))}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div></div>`).join('')}</div>`;
}
function trbShellView(c, st, I) {
  const list = trbShell(c, st); if (!list[I.sh]) I.sh = 0; const s = list[I.sh]; const E = XT.env[c.track];
  return `<div class="trb-shell"><p class="small muted">Commands the team ran while looking into the ticket. Choose one to see its output, then select a line.</p>
    <div class="trb-cmds">${list.map(x => `<button class="${x.i === I.sh ? 'on' : ''}" data-a="trbSh" data-i="${x.i}" aria-pressed="${x.i === I.sh}">${icon('cli')}<span class="mono">${esc(loc(x.cmd))}</span>${x.ch ? '<i class="pill ok">new output</i>' : ''}</button>`).join('')}</div>
    <div class="trb-term"><div class="trb-prompt"><span>${esc(E.prompt)}</span> ${esc(loc(s.cmd))}</div>${trbOutLines(s).map((l, li) => `<button class="trb-ol ${I.sel === 'X:' + s.i + ':' + li ? 'on' : ''}" data-a="trbSel" data-id="X:${s.i}:${li}">${esc(l.x) || '&nbsp;'}</button>`).join('')}</div></div>`;
}
function trbCodesView(c, st, I) {
  const r = trbLookup(c.track, I.code); const quick = [...new Set((c.codes || []).concat(trbErrRows(c.track).slice(0, 4).map(trbErrKey)))].slice(0, 6);
  return `<div class="trb-codes"><label class="trb-q big">${icon('search')}<input id="trbCode" value="${esc(I.code || '')}" placeholder="A code or a word from the message" aria-label="Error code or message" autocomplete="off"></label>
    <div class="row">${quick.map(q => `<button class="b sm" data-a="trbCodeGo" data-v="${esc(q)}">${esc(q)}</button>`).join('')}</div>
    ${r ? r.err ? `<p class="muted">${esc(r.err)}</p>` : r.rows.length ? r.rows.map(x => `<div class="trb-res"><h3 class="mono">${esc(loc(x[0]))}</h3><p>${esc(loc(x[1]))}</p><p><b>First thing to try.</b> ${esc(loc(x[2]))}</p></div>`).join('') : '<p class="muted">Not in this list. Search the documentation for the exact code, and read the whole message: it usually names the policy, the permission or the resource.</p>'
      : `<p class="muted">The codes ${esc(XT.name(c.track))} engineers meet most, from the handbook. Type part of a code or a message.</p>`}</div>`;
}
// The bottom pane: whatever is selected, in full, with the button to mark it as the evidence.
function trbDetail(c, st, I) {
  const id = I.sel || ''; if (!id) return `<div class="trb-det muted">Select a log line, a setting, a rule, a role or a line of command output to see it in full here.</div>`;
  const t = id.slice(0, 1); const parts = id.split(':'); let body = '', txt = '';
  if (t === 'L') { const k = id.slice(2, id.lastIndexOf(':')); const l = trbLogLines(c, st, k).find(x => x.id === id); if (!l) return ''; txt = loc(l.x); body = `<pre class="trb-full">${esc(txt)}</pre><p class="small muted">${esc(loc(trbLogMeta(c, k).name))}${l.t ? ', ' + esc(l.t) : ''}</p>`; }
  else if (t === 'S') { const r = trbResRows(c, st).find(x => x.i === +parts[1]); if (!r) return ''; txt = loc(r.v); body = `<p class="small muted">${esc(loc(r.sec))}</p><p><b>${esc(loc(r.l))}</b></p><pre class="trb-full">${esc(txt)}</pre>`; }
  else if (t === 'N' || t === 'A') { const T = trbTables(c, st, t === 'N' ? 'net' : 'acc')[+parts[1]]; if (!T) return ''; const tb = T.t;
    if (tb.doc) { const l = trbDocLines(tb)[+parts[2]]; if (!l) return ''; txt = l.x; body = `<p class="small muted">${esc(loc(tb.t))}, line ${+parts[2] + 1}</p><pre class="trb-full">${esc(trbDocLines(tb).map(x => x.x).join('\n'))}</pre><p><b>Selected:</b> <span class="mono">${esc(l.x.trim())}</span></p>`; }
    else { const r = tb.rows[+parts[2]]; if (!r) return ''; txt = r.slice(0, tb.cols.length).join(' '); body = `<p class="small muted">${esc(loc(tb.t))}</p><div class="trb-kv">${tb.cols.map((h, i) => `<div class="trb-kr"><span>${esc(h)}</span><span>${esc(loc(r[i]))}</span></div>`).join('')}</div>`; } }
  else if (t === 'X') { const s = trbShell(c, st)[+parts[1]]; if (!s) return ''; const l = trbOutLines(s)[+parts[2]]; if (!l) return ''; txt = l.x; body = `<p class="small muted mono">${esc(loc(s.cmd))}</p><pre class="trb-full">${esc(l.x)}</pre>`; }
  const codes = trbCodesIn(c.track, txt); const found = st.ev === id; const m = I.msg;
  return `<div class="trb-det">${body}${codes.length ? `<div class="row">${codes.map(x => `<button class="b sm" data-a="trbCodeGo" data-v="${esc(x)}">${icon('search')} Look up ${esc(x)}</button>`).join('')}</div>` : ''}
    <div class="row" style="margin-top:8px">${found ? `<span class="pill ok">${icon('check')} Evidence found</span>` : st.ev ? '' : `<button class="b primary sm" data-a="trbPin">${icon('pin')} This explains the fault</button>`}</div>
    ${m && !found ? `<p class="why no">${esc(m)}</p>` : ''}</div>`;
}
function trbEvLabel(c, st, id) {
  const t = id.slice(0, 1); const parts = id.split(':');
  if (t === 'L') { const k = id.slice(2, id.lastIndexOf(':')); const l = trbLogLines(c, st, k).find(x => x.id === id); return loc(trbLogMeta(c, k).name) + ': ' + (l ? (l.t ? l.t + '  ' : '') + loc(l.x) : ''); }
  if (t === 'S') { const r = c.res.rows[+parts[1]]; return XT.env[c.track].res + ': ' + (r ? loc(r[1]) + ': ' + loc(r[2]) : ''); }
  if (t === 'N' || t === 'A') { const T = trbTables(c, st, t === 'N' ? 'net' : 'acc')[+parts[1]]; if (!T) return ''; const tb = T.t; return loc(tb.t) + ': ' + (tb.doc ? (trbDocLines(tb)[+parts[2]] || { x: '' }).x.trim() : (tb.rows[+parts[2]] || []).slice(0, tb.cols.length).map(x => loc(x)).join(', ')); }
  const s = trbShell(c, st)[+parts[1]]; return s ? loc(s.cmd) + ': ' + ((trbOutLines(s)[+parts[2]] || { x: '' }).x.trim()) : '';
}
function trbTicketCard(c, st) {
  return `<section class="block panel trb-ticket"><div class="bhead"><div><small class="muted">${esc(c.level)} case, ${esc(XT.areaName(c.prov))}</small><h2 style="margin-top:2px">${esc(loc(c.title))}</h2></div>
    <div class="row">${st.done ? `<span class="pill ok">${icon('check')} ${st.shown ? 'Solution shown' : 'Case closed'}</span>` : ''}<button class="b sm" data-a="trbHint">${st.hint ? 'Hide the hint' : 'Show a hint'}</button><button class="b sm ghost" data-a="trbSolve">Show the solution</button><button class="b sm ghost" data-a="trbReset">Start again</button></div></div>
    <p class="trb-quote">${esc(loc(c.ticket))}</p><p class="small muted"><b>${esc(loc(c.who))}</b>, ${esc(loc(c.dept))}. ${esc(loc(c.brief))}</p>
    ${st.hint ? `<p class="why"><b>Hint.</b> ${esc(loc(c.hint))}</p>` : ''}</section>`;
}
function trbSteps(c, st) {
  const s = [[!!st.ev, 'Find the evidence', st.ev ? 'Found: ' + trbEvLabel(c, st, st.ev) : 'Use the toolkit below. When a log line, setting, rule, role or line of output explains the fault, select it and press "This explains the fault".'],
    [st.dxOk, 'Name the cause', st.dxOk ? loc(c.o[c.a]) : 'Answer the question below.'], [st.fx === 'ok', 'Fix it and check', st.fx === 'ok' ? 'Fixed, and the estate proves it.' : 'Choose the fixes, then apply them. The toolkit shows what happens next.']];
  return `<ol class="trb-steps">${s.map(([ok, h, d], i) => `<li class="${ok ? 'ok' : ''}"><span class="n">${ok ? icon('check') : i + 1}</span><span><b>${h}</b><small>${esc(d)}</small></span></li>`).join('')}</ol>`;
}
function trbDxView(c, st) {
  return `<section class="block panel"><h3 style="margin-top:0">${icon('help')} 2. ${esc(loc(c.q))}</h3><div class="quiz">${c.o.map((o, i) => `<button class="qo ${st.dx === i ? (i === c.a ? 'right' : 'wrong') : ''}" data-a="trbDx" data-i="${i}" ${st.dxOk ? 'disabled' : ''}>${esc(loc(o))}</button>`).join('')}</div>
    ${st.dx != null ? st.dxOk ? `<p class="why"><b>Correct.</b> ${esc(loc(c.why))}</p>` : `<p class="why no"><b>Not quite.</b> Look again at the evidence, then try another answer.</p>` : ''}</section>`;
}
function trbFixView(c, st) {
  const locked = st.fx === 'ok'; const r = st.res;
  return `<section class="block panel"><h3 style="margin-top:0">${icon('wrench')} 3. What will you do? <small class="muted">Choose every fix you need, and nothing that would make things worse.</small></h3>
    <div class="trb-fix">${c.fix.map((f, i) => { const on = st.pick.includes(i); const res = r && on ? (f[1] === 'no' ? 'bad' : 'ok') : ''; return `<label class="trb-fo ${on ? 'on' : ''} ${locked || (r && r.ok === false && on) ? res : ''}"><input type="checkbox" data-trbfix="${i}" ${on ? 'checked' : ''} ${locked ? 'disabled' : ''}><span><b>${esc(loc(f[0]))}</b> <i class="pill">${esc(loc(f[3]))}</i>${(locked && on) || (r && !r.ok && on && f[1] === 'no') ? `<small>${esc(loc(f[2]))}</small>` : ''}</span></label>`; }).join('')}</div>
    <div class="row" style="margin-top:10px">${locked ? '' : `<button class="b primary" data-a="trbApply">${icon('play')} Apply and check</button>`}</div>
    ${r ? r.ok ? `<p class="why"><b>Fixed.</b> The toolkit shows the proof: look for new log lines, and the settings, rules and output marked as changed.</p>` : `<p class="why no"><b>Not fixed yet.</b> ${r.bad.length ? 'At least one choice would make things worse; its reason is shown above.' : esc(loc(r.msg))}</p>` : ''}</section>`;
}
function trbClosed(c, st) {
  const mods = (c.mods || []).map(m => XT.module(m)).filter(Boolean);
  return `<section class="block panel trb-closed"><div class="bhead"><h2>${icon('check')} Case closed</h2><div class="row"><button class="b sm" data-a="vGo" data-id="f:${c.id}">${icon('play')} Watch the fix-it video</button><button class="b primary sm" data-a="trbNext">Next case</button></div></div>
    <p class="lede" style="font-size:16px">${esc(loc(c.learn))}</p><h3>The steps, in order</h3><ol class="notes">${c.sol.map(s => `<li>${esc(loc(s))}</li>`).join('')}</ol>
    ${trbCode(XT.cliTitle || 'On the command line', loc(c.cli))}
    ${mods.length ? `<p class="row" style="margin-top:10px">${mods.map(m => `<button class="b sm" data-a="xMod" data-m="${esc(m.id)}">${icon('academy')} Read: ${esc(loc(m.title))}</button>`).join('')}</p>` : ''}</section>`;
}
// The method, the same everywhere, with this scope's places to look.
function trbGuide(c) {
  return `<section class="block panel trb-guide"><h2 style="margin-top:0">How to troubleshoot in ${esc(XT.name(c))}</h2>
    <div class="two"><div><h3>Five steps, every time</h3><ol class="notes">${(XT.first || TRB_FIRST).map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>
      <div><h3>Where to look</h3><div class="scroll"><table class="hbt"><thead><tr><th>Question</th><th>Look here</th></tr></thead><tbody>${(XT.where[c] || []).map(([q, w]) => `<tr><td data-l="Question">${esc(q)}</td><td data-l="Look here"><b>${esc(w)}</b></td></tr>`).join('')}</tbody></table></div>
        <p class="small muted">The full lists of logs, error codes and playbooks are in the handbook. <button class="linkb" data-a="tab" data-t="handbook">Open the handbook</button></p></div></div></section>`;
}
VIEWS.trouble = () => {
  const I = trbS(); const t = trbScope(); const L = TRB_LIST(); const c = trbCase(); const st = trbCS(c.id); const nd = trbDoneCount(); const E = XT.env[t];
  const tool = I.tool; const body = { logs: trbLogsView, res: trbResView, net: (a, b, d) => trbTablesView(a, b, d, 'net'), acc: (a, b, d) => trbTablesView(a, b, d, 'acc'), shell: trbShellView, codes: trbCodesView }[tool](c, st, I);
  return `<div class="page xadd">${XT.bar ? XT.bar() : ''}
    <div class="bhead"><div><h1>Troubleshooting lab</h1><p class="sub">${esc(XT.intro(t))}</p></div>
      <div class="row"><span class="pill ${nd === L.length ? 'ok' : 'info'}">${nd} of ${L.length} cases closed</span><button class="b sm ${I.guide ? 'on' : ''}" data-a="trbGuide" aria-pressed="${!!I.guide}">${icon('handbook')} How to troubleshoot</button></div></div>
    ${XT.scopes ? `<div class="seg" role="group" aria-label="${esc(XT.scopeLabel || 'Show')}" style="margin-bottom:12px">${XT.scopes.map(([k, l]) => `<button class="${t === k ? 'on' : ''}" data-a="trbScope" data-k="${k}" aria-pressed="${t === k}">${esc(l)} <small>${trbDoneCount(k)}/${XT.cases.filter(x => x.track === k).length}</small></button>`).join('')}</div>` : ''}
    ${I.guide ? trbGuide(t) : ''}
    <div class="trb-wrap">
      <nav class="trb-cases panel" aria-label="Cases">${XT.levels.map(l => { const LL = L.filter(x => x.level === l); return LL.length ? `<h4>${l}</h4>` + LL.map(x => `<button class="${x.id === c.id ? 'on' : ''}" data-a="trbCase" data-c="${x.id}"><span class="tick ${trbDoneId(x.id) ? 'ok' : ''}">${trbDoneId(x.id) ? icon('check') : ''}</span><span><b>${esc(loc(x.title))}</b><small>${esc(XT.areaName(x.prov))}</small></span></button>`).join('') : ''; }).join('')}</nav>
      <div class="trb-main">
        <label class="trb-pick"><span class="muted small">Case</span><select id="trbPick" aria-label="Choose a case">${XT.levels.map(l => { const LL = L.filter(x => x.level === l); return LL.length ? `<optgroup label="${l}">${LL.map(x => `<option value="${x.id}" ${x.id === c.id ? 'selected' : ''}>${trbDoneId(x.id) ? '✓ ' : ''}${esc(loc(x.title))}</option>`).join('')}</optgroup>` : ''; }).join('')}</select></label>
        ${trbTicketCard(c, st)}
        ${trbSteps(c, st)}
        <section class="trb-kit" aria-label="The toolkit"><div class="trb-dev"><span class="trb-dots"><i></i><i></i><i></i></span><b>${icon(E.icon || 'cloud')} ${esc(loc(E.scope))}</b><span>${esc(loc(E.who))}</span></div>
          <div class="trb-tools" role="tablist">${trbTools(t).map(([k, l, ic]) => `<button role="tab" class="${tool === k ? 'on' : ''}" aria-selected="${tool === k}" data-a="trbTool" data-t="${k}">${icon(ic)}${esc(l)}</button>`).join('')}</div>
          <div class="trb-body">${body}</div>${tool === 'codes' ? '' : trbDetail(c, st, I)}</section>
        <div class="two trb-work">${trbDxView(c, st)}${trbFixView(c, st)}</div>
        ${st.done ? trbClosed(c, st) : ''}
      </div></div></div>`;
};

// ---------- actions ----------
let trbT = null;
const trbSoon = () => { clearTimeout(trbT); trbT = setTimeout(render, 200); };
Object.assign(ACT, {
  trOpen: el => { if (typeof vStop === 'function') vStop(); const c = XT.cases.find(x => x.id === el.dataset.c); if (!c) return; if (c.track !== trbScope()) XT.setScope(c.track); trbGoCase(c.id); go('trouble'); },
  trbScope: el => { XT.setScope(el.dataset.k); const I = trbS(); I.sel = ''; I.msg = null; render(); },
  xMod: el => { if (typeof vStop === 'function') vStop(); XT.openModule(el.dataset.m || ''); },
  trbCase: el => { trbGoCase(el.dataset.c); render(); const m = document.querySelector('.trb-main'); if (m && m.scrollIntoView && window.innerWidth < 900) try { m.scrollIntoView({ block: 'start' }); } catch (e) { } },
  trbTool: el => { const I = trbS(); I.tool = el.dataset.t; render(); },
  trbLog: el => { const I = trbS(); I.tool = 'logs'; I.log = el.dataset.k; I.sel = ''; I.msg = null; render(); },
  trbSh: el => { const I = trbS(); I.sh = +el.dataset.i; I.sel = ''; I.msg = null; render(); },
  trbSel: el => { const I = trbS(); I.sel = el.dataset.id; I.msg = null; render(); },
  trbPin: () => {
    const I = trbS(), c = trbCase(), st = trbCS(c.id); if (!I.sel) return;
    if (trbClues(c).includes(I.sel)) { st.ev = I.sel; I.msg = null; toast('Evidence found'); trbCheckDone(c); }
    else { st.evTries = (st.evTries || 0) + 1; const l = I.sel.indexOf('L:') === 0 ? trbLogLines(c, st, I.sel.slice(2, I.sel.lastIndexOf(':'))).find(x => x.id === I.sel) : null;
      I.msg = (l && trbSev(l.f) === 'e' ? 'That is a symptom: it shows that something failed, not why. Look for the line, setting or rule that explains it.' : 'Not this one: it does not explain the fault.') + (st.evTries >= 2 ? ' Hint: ' + loc(c.hint) : ''); }
    render();
  },
  trbDx: el => { const c = trbCase(), st = trbCS(c.id); const i = +el.dataset.i; st.dx = i; st.dxOk = i === c.a; if (st.dxOk) toast('Correct'); trbCheckDone(c); render(); },
  trbApply: () => {
    const c = trbCase(), st = trbCS(c.id); if (!st.pick.length) { toast('Tick at least one fix first.'); return; }
    const r = trbCheckFix(c, st.pick); st.tries = (st.tries || 0) + 1; st.res = r; st.fx = r.ok ? 'ok' : 'fail';
    if (r.ok) toast('Fixed: the toolkit shows the result'); trbCheckDone(c); render();
  },
  trbHint: () => { const st = trbCS(trbCase().id); st.hint = !st.hint; render(); },
  trbSolve: () => { const c = trbCase(); trbSolveCase(c.id); render(); toast('The solution is filled in: read each step.'); },
  trbReset: () => { trbResetCase(trbCase().id); render(); toast('Back to the start of this case.'); },
  trbNext: () => { const L = TRB_LIST(); const i = L.indexOf(trbCase()); const n = L.slice(i + 1).concat(L.slice(0, i)).find(x => !trbDoneId(x.id)) || L[(i + 1) % L.length]; trbGoCase(n.id); render(); window.scrollTo({ top: 0 }); },
  trbErr: () => { const I = trbS(); I.err = !I.err; render(); },
  trbCodeGo: el => { const I = trbS(); I.tool = 'codes'; I.code = el.dataset.v; render(); },
  trbGuide: () => { const I = trbS(); I.guide = !I.guide; render(); }
});
ON_CHANGE.push(el => {
  if (el.dataset && el.dataset.trbfix != null) { const c = trbCase(), st = trbCS(c.id); if (st.fx === 'ok') return true; const i = +el.dataset.trbfix; st.pick = el.checked ? [...new Set(st.pick.concat([i]))].sort((a, b) => a - b) : st.pick.filter(x => x !== i); st.res = null; render(); return true; }
  if (el.id === 'trbPick') { trbGoCase(el.value); render(); return true; }
  return false;
});
ON_INPUT.push(el => { if (el.id === 'trbQ') { trbS().q = el.value; trbSoon(); return true; } if (el.id === 'trbCode') { trbS().code = el.value; trbSoon(); return true; } return false; });
ON_KEY.push(e => { const el = e.target; if (el && el.matches && el.matches('tr[data-a="trbSel"]') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); ACT.trbSel(el); return true; } return false; });

// ---------- each case as a ticket, for the fix-it videos ----------
function trbTicket(c) {
  const st = { fx: '' }; const ev = trbClues(c).slice(0, 4).map(id => trbEvLabel(c, st, id));
  const needs = trbNeeds(c).map(i => c.fix[i]);
  return { id: c.id, track: c.track, prov: c.prov, level: c.level, title: c.title, ticket: c.ticket, evidence: ev.join('\n'), q: c.q, opts: c.o, a: c.a, why: c.why, fix: { portal: needs.map(f => f[0].replace(/\.?$/, '.') + ' ' + f[2]).join(' '), cli: c.cli }, tr: c.id };
}
if (typeof vidExtra !== 'undefined') vidExtra.push(c => XT.cases.filter(x => c === 'all' || x.track === c).map(x => { const t = trbTicket(x); t.provName = XT.name(x.track); return { id: 'f:' + x.id, kind: 'fix', title: x.title, area: XT.vidArea ? XT.vidArea(x) : x.prov, level: x.level, desc: x.ticket, t, scope: x.track }; }));
