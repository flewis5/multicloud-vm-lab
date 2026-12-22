// ---- xvideos.js ----
// Video tutorials that play inside the lab, with chapters, captions, an optional voice-over (the device's own text to speech) and a transcript.
// Shared by the 8/24 Elite labs. Three kinds: explainers drawn as diagrams, a walkthrough of every console screen built from its real
// settings, and a fix-it video for every fault ticket and troubleshooting case. Nothing is downloaded: every frame is drawn from the lab's data.
// The lab describes itself through XV (see the lab's own xlab.js): its areas, explainers, screens (as walkthrough adapters) and tickets.
Object.entries({
  videos: 'M3 5h18v14H3zM10 9l5 3-5 3z', play: 'M8 5l11 7-11 7z', pause: 'M9 5v14M15 5v14', cc: 'M3 6h18v12H3zM7 10.5h4M13 10.5h4M7 14h6M15 14h2',
  vol: 'M4 9h4l5-4v14l-5-4H4zM16.5 9.5a3.5 3.5 0 0 1 0 5M19 7a7 7 0 0 1 0 10', full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  back: 'M11 7l-5 5 5 5M18 7l-5 5 5 5', fwd: 'M13 7l5 5-5 5M6 7l5 5-5 5', alert: 'M12 3l10 18H2z M12 10v5 M12 18v.5', check: 'M5 12l5 5 9-10'
}).forEach(([k, d]) => { if (!ICONS[k]) ICONS[k] = d; });
const VID_KINDS = [['explain', 'Explainers'], ['walk', 'Walkthroughs'], ['fix', 'Fix-it videos']];
const VID_KIND1 = { explain: 'Explainer', walk: 'Walkthrough', fix: 'Fix-it video' };
const VID_AREA = () => Object.assign({}, XV.areas);
const vS = () => { if (!S.vid) S.vid = { cur: '', kind: 'explain', area: 'all', cc: true, voice: false, speed: 1, watched: {} }; if (!S.vid.watched) S.vid.watched = {}; return S.vid; };

// ---------- the list ----------
// Explainers: nodes id: [x, y, label, sub, icon]; beats: c caption, s nodes to show, a arrows [from, to], h highlight, ok / bad marks.
const VID_CACHE = {};
const vidExtra = [];   // other kinds of fix-it video register here: (scope) => [videos]
const vScope = () => XV.scope ? XV.scope() : 'all';
function vidList() {
  const c = vScope(); const key = c + ':' + (CTRY().key || ''); if (VID_CACHE[key]) return VID_CACHE[key];
  const inScope = x => !x.scope || x.scope === c || c === 'all';
  VID_CACHE[key] = XV.explainers().filter(inScope).map(x => ({ id: 'x:' + x.id, kind: 'explain', title: x.title, area: x.area, level: x.level, desc: x.desc, x }))
    .concat(XV.walks().filter(inScope).map(w => ({ id: 'w:' + w.id, kind: 'walk', title: w.title, area: w.area, level: w.level, desc: w.desc, w })))
    .concat(XV.tickets().filter(inScope).map(t => ({ id: 'f:' + t.id, kind: 'fix', title: t.title, area: t.area, level: t.level, desc: t.ticket, t })))
    .concat(...vidExtra.map(f => f(c)));
  return VID_CACHE[key];
}
const vList = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const vPath = s => String(s).replace(/\s+>\s+/g, ', then ');
const vStrip = s => String(s == null ? '' : s).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const vFixSteps = t => sentences(vPath(loc(t.fix.portal)));
const vidById = id => vidList().find(v => v.id === id);

// ---------- beats ----------
const capDur = s => Math.min(14, Math.max(2.8, 1.3 + String(s).length / 15));
const sentences = s => String(s).replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+(?=["A-Z0-9])/).filter(Boolean);
function vidTimeline(beats) { let t = 0; beats.forEach(b => { b.dur = b.dur || capDur(b.cap); b.t0 = t; t += b.dur; }); return t; }
const vClone = f => JSON.parse(JSON.stringify(f));
// A walkthrough adapter W gives: title, brief, portal {name, url, short}, crumb, secs, dot, verb, def, rec, steps(), fields(sec, f), review(f), created(f), tests(f).
function vidWalk(W) {
  const B = []; let f = vClone(W.def); const rec = W.rec;
  B.push({ k: 'title', chap: 'The brief', cap: loc(W.title) + ': a walkthrough in the ' + W.portal.short + '.', dur: 4 });
  sentences(loc(W.brief)).forEach((s, i) => B.push({ k: 'brief', cap: s, i }));
  B.push({ k: 'form', chap: 'Where it lives', sec: W.secs[0][0], f: vClone(f), cap: 'Open the ' + W.portal.short + (W.portal.url ? ' at ' + W.portal.url : '') + ', then go to ' + vPath(loc(W.crumb)) + '.' });
  let lastSec = '';
  W.steps().forEach(st => {
    const first = st.sec !== lastSec; lastSec = st.sec; const sl = (W.secs.find(s => s[0] === st.sec) || ['', ''])[1];
    const before = vClone(f); (st.keys || [st.k]).forEach(k => { f[k] = vClone(rec[k]); }); const after = vClone(f);
    B.push({ k: 'form', chap: first ? sl : '', sec: st.sec, f: before, f2: after, focus: st.k, set: true, cap: (first ? sl + '. ' : '') + (st.issue ? st.label + ': ' + st.issue.replace(/\.$/, '') + '. ' : '') + st.set });
    if (st.why) B.push({ k: 'form', sec: st.sec, f: after, focus: st.k, good: true, cap: st.why });
  });
  f = vClone(rec); const rv = W.review(f); const verb = W.verb || 'Create';
  B.push({ k: 'review', chap: 'Review', f: vClone(f), cap: 'Review: ' + (rv.every(r => r[1]) ? 'every check passes. ' : 'the checks that matter pass. ') + vList(rv.filter(r => r[1]).slice(0, 4).map(r => r[0])) + '.' });
  const lines = W.created(f).map(loc);
  B.push({ k: 'create', f: vClone(f), lines, cap: 'Press ' + verb + '. ' + lines[0] + '.', dur: Math.max(capDur(lines[0]) + 1, 2 + lines.length * 0.8) });
  (W.tests ? W.tests(f) : []).slice(0, 2).forEach((a, i) => B.push({ k: 'act', chap: i ? '' : 'Put it to the test', label: a.label, res: a.res, cap: a.label + '. ' + a.res.title + ': ' + a.res.lines.join(' ') }));
  B.push({ k: 'end', chap: 'Your turn', cap: W.endCap || 'Now do it yourself. The screen starts from the same defaults, and the checks tell you how you are doing.', try: { a: 'vTry', id: W.id }, dur: 5 });
  return B;
}
function vidFix(t) {
  const B = []; const ev = loc(t.evidence).split('\n');
  B.push({ k: 'title', chap: 'The ticket', cap: 'Fix it: ' + loc(t.title) + '. ' + (t.tr ? 'A troubleshooting lab case' : 'A fault ticket') + (t.provName ? ' on ' + t.provName : '') + ', at ' + t.level + ' level.', dur: 4 });
  B.push({ k: 'ticket', cap: 'The ticket says: ' + loc(t.ticket).replace(/^"|"$/g, '') });
  B.push({ k: 'evidence', chap: 'The evidence', lines: ev, cap: 'Before changing anything, read the evidence. Look for the error, the scope and the time.', dur: Math.max(5, 2 + ev.length * 0.9) });
  B.push({ k: 'q', chap: 'What is wrong?', cap: loc(t.q) + ' Pause the video and choose before the answer appears.', dur: 7 });
  B.push({ k: 'answer', cap: 'The answer: ' + loc(t.opts[t.a]).replace(/\.$/, '') + '.' });
  sentences(loc(t.why)).forEach((s, i) => B.push({ k: 'why', chap: i ? '' : 'Why', i, cap: s }));
  if (t.fix && t.fix.portal) vFixSteps(t).forEach((s, i) => B.push({ k: 'portal', chap: i ? '' : 'Fix it in the console', i, cap: s }));
  const code = t.fix && t.fix.cli ? loc(t.fix.cli) : '';
  if (code) B.push({ k: 'cli', chap: 'Or from the command line', code, cap: 'The same from the command line. You can copy it from the ticket.', dur: Math.max(6, 2.5 + code.length / 45) });
  B.push(t.tr ? { k: 'end', chap: 'Your turn', cap: 'Now open the case in the troubleshooting lab and work through it yourself: the logs, the settings and the fix are waiting.', try: { a: 'trOpen', c: t.tr }, dur: 5 }
    : { k: 'end', chap: 'Your turn', cap: 'Now open the ticket yourself and work through it: the evidence and the fix are waiting.', try: { a: 'vTicket', t: t.id }, dur: 5 });
  return B;
}
function vidExplain(x) {
  const B = [{ k: 'title', chap: 'Introduction', cap: loc(x.title) + '. ' + loc(x.desc), dur: 5 }];
  let last = ''; x.beats.forEach((b, i) => { const n = (b.h || b.s || [])[0]; const ch = n && x.nodes[n] ? x.nodes[n][2] : i === 0 ? 'The idea' : ''; const chap = ch && ch !== last ? ch : ''; if (chap) last = ch; B.push({ k: 'dia', chap: i === 0 ? (chap || 'The idea') : chap, i, cap: loc(b.c) }); });
  B.push({ k: 'end', chap: 'Next', cap: x.mods && x.mods.length ? 'To go further, read the academy module, then try a mission on the same topic.' : 'Next, try a mission on the same topic.', try: { a: 'vMod', m: (x.mods || [])[0] || '' }, dur: 5 });
  return B;
}
const VID_BEATS = {};
function vidBeats(v) { const key = CTRY().key + ':' + v.id; if (!VID_BEATS[key]) { const B = v.kind === 'walk' ? vidWalk(v.w) : v.kind === 'fix' ? vidFix(v.t) : vidExplain(v.x); vidTimeline(B); VID_BEATS[key] = B; } return VID_BEATS[key]; }
const vidLen = v => { const B = vidBeats(v); const l = B[B.length - 1]; return l.t0 + l.dur; };
const vClock = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function vidChapters(B) { return B.map((b, i) => [b.chap, b.t0, i]).filter(c => c[0]); }
function vidTranscript(v) { return vidBeats(v).map(b => '[' + vClock(b.t0) + '] ' + b.cap).join('\n'); }

// ---------- drawing a frame ----------
// A field as the walkthrough draws it: d.type is text, sel, chk (d.on, d.l), radio or multi (d.opts [[label, on]]) or list (d.items).
function vFieldCtl(d) {
  if (d.type === 'chk') return `<span class="vchk ${d.on ? 'on' : ''}">${d.on ? '✓' : ''}</span> ${esc(loc(d.l || ''))}`;
  if (d.type === 'multi') return (d.opts || []).map(o => `<span class="vopt"><span class="vchk ${o[1] ? 'on' : ''}">${o[1] ? '✓' : ''}</span> ${esc(loc(o[0]))}</span>`).join('');
  if (d.type === 'radio') return (d.opts || []).map(o => `<span class="vopt"><span class="vrad ${o[1] ? 'on' : ''}"></span> ${esc(loc(o[0]))}</span>`).join('');
  if (d.type === 'list') return (d.items || []).length ? d.items.map(x => `<span class="vopt vli">${esc(loc(x))}</span>`).join('') : `<span class="muted">${esc(d.none || 'None')}</span>`;
  if (d.type === 'sel') return `<span class="vsel">${esc(loc(d.text) || 'Not set')}<i>▾</i></span>`;
  return `<span class="vtxt"><span class="vv">${esc(String(loc(d.text) == null ? '' : loc(d.text)))}</span><i class="vcaret"></i></span>`;
}
function vDrawWalk(b, v) {
  const W = v.w; const top = `<div class="vs-top"><span class="pdot ${esc(W.dot || '')}"></span><b>${esc(W.portal.name)}</b><span class="vs-url">${esc(W.portal.url || '')}</span></div><div class="vs-crumb">${esc(loc(W.crumb))}</div>`;
  if (b.k === 'title' || b.k === 'brief') {
    const bs = sentences(loc(W.brief));
    return top + `<div class="vs-card vs-briefcard"><small>${esc(VID_KIND1.walk)} · ${esc(XV.areas[W.area] || '')}</small><h2>${esc(loc(W.title))}</h2>${b.k === 'brief' ? `<p>${bs.map((s, i) => `<span class="${i === b.i ? 'on' : i < b.i ? 'past' : ''}">${esc(s)} </span>`).join('')}</p>` : `<p class="muted">${esc(W.portal.name)}</p>`}</div>`;
  }
  if (b.k === 'act') return top + `<div class="vs-body"><div class="vs-form"><h3>${esc(W.done || 'Created')}</h3><p class="muted">${esc(b.label)}</p><div class="simres ${b.res.lvl}"><div class="bhead"><h3 style="margin:0">${esc(b.res.title)}</h3><span class="pill ${b.res.lvl}">${b.res.lvl === 'ok' ? 'Passed' : b.res.lvl === 'warn' ? 'Passed with risks' : 'Failed'}</span></div><ul class="log">${b.res.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul></div></div>${vSide(W, b.f || W.rec)}</div>`;
  if (b.k === 'end') return top + vEndCard(b);
  const f = b.f2 && VP.sub ? b.f2 : b.f;
  if (b.k === 'review' || b.k === 'create') {
    const lines = b.k === 'create' ? `<ul class="vs-log">${b.lines.map((l, i) => `<li data-i="${i}" class="${i === 0 ? 'show' : ''}">${esc(l)}</li>`).join('')}</ul>` : '';
    const rv = W.review(f);
    return top + `<div class="vs-body"><div class="vs-form"><h3>${esc(W.secs[W.secs.length - 1][1])}</h3><div class="status ${rv.every(r => r[1]) ? 'ok' : 'warn'}">${rv.every(r => r[1]) ? 'All checks pass.' : 'The checks that matter pass.'}</div>${b.k === 'review' ? `<ul class="checks">${rv.slice(0, 8).map(r => `<li class="${r[1] ? '' : 'warn'}">${r[1] ? '✓' : '!'} ${esc(r[0])}</li>`).join('')}</ul>` : lines}<div class="vs-btnrow"><span class="vs-btn primary" data-tgt="1">${esc(W.verb || 'Create')}</span></div></div>${vSide(W, f)}</div>`;
  }
  const fields = W.fields(b.sec, f);
  return top + `<div class="vs-body"><nav class="vs-nav">${W.secs.map(([id, l]) => `<span class="${id === b.sec ? 'on' : ''}">${esc(l)}</span>`).join('')}</nav>
    <div class="vs-form" id="vsform"><h3>${esc((W.secs.find(s => s[0] === b.sec) || ['', ''])[1])}</h3>${fields.map(d => { const on = d.k === b.focus; return `<div class="vf ${on ? 'on' : ''} ${on && b.good ? 'good' : ''} ${d.issue ? d.issue.lvl : ''}" data-k="${esc(d.k)}"><span class="vl">${esc(vStrip(d.label))}</span><span class="vctl">${vFieldCtl(d)}</span>${d.issue ? `<span class="vmsg ${d.issue.lvl}">${d.issue.lvl === 'bad' ? '✕' : '!'} ${esc(d.issue.msg)}</span>` : ''}</div>`; }).join('')}</div>${vSide(W, f)}</div>`;
}
function vSide(W, f) { const rv = W.review(f); return `<aside class="vs-side"><h4>${esc(W.ruleTitle || 'Checks')}</h4><ul>${rv.slice(0, 7).map(([n, ok]) => `<li class="${ok ? 'ok' : 'no'}">${esc(n)}</li>`).join('')}</ul></aside>`; }
function vEndCard(b) {
  const t = b.try || {}; const btn = t.a === 'vTry' ? `<button class="b primary" data-a="vTry" data-p="${esc(t.id)}">${icon('play')} Try it yourself</button>` : t.a === 'trOpen' ? `<button class="b primary" data-a="trOpen" data-c="${esc(t.c)}">${icon('play')} Open the case</button>` : t.a === 'vTicket' ? `<button class="b primary" data-a="vTicket" data-t="${esc(t.t)}">${icon('play')} Open the ticket</button>` : `<button class="b primary" data-a="vMod" data-m="${esc(t.m || '')}">${icon('academy')} ${t.m ? 'Read the module' : 'Open the academy'}</button>`;
  const nx = vNextId(); return `<div class="vs-card vs-end"><h2>Your turn</h2><p>${esc(b.cap)}</p><div class="row" style="justify-content:center">${btn}${nx ? `<button class="b" data-a="vPick" data-id="${nx}">Next video</button>` : ''}<button class="b ghost" data-a="vReplay">Watch again</button></div></div>`;
}
function vDrawFix(b, v) {
  const t = v.t; const head = `<div class="vs-top"><span class="pdot fixdot"></span><b>${t.tr ? 'Troubleshooting lab case' : 'Fault ticket'}</b><span class="vs-url">${esc(t.provName || 'Troubleshooting lab')} · ${esc(t.level)}</span></div>`;
  if (b.k === 'title' || b.k === 'ticket') return head + `<div class="vs-card"><small>${esc(VID_KIND1.fix)}</small><h2>${esc(loc(t.title))}</h2>${b.k === 'ticket' ? `<p class="vs-quote"><span class="vv" data-full="${esc(loc(t.ticket))}"></span><i class="vcaret"></i></p>` : ''}</div>`;
  if (b.k === 'evidence') return head + `<div class="vs-term"><div class="vs-termhead">Evidence</div><pre>${b.lines.map((l, i) => `<span data-i="${i}">${esc(l)}\n</span>`).join('')}</pre></div>`;
  if (b.k === 'q' || b.k === 'answer') return head + `<div class="vs-card vs-qcard"><h3>${esc(loc(t.q))}</h3>${t.opts.map((o, i) => `<div class="vs-qo ${b.k === 'answer' ? (i === t.a ? 'right' : 'dim') : ''}"><b>${'ABCD'[i]}</b> ${esc(loc(o))}</div>`).join('')}${b.k === 'q' ? '<div class="vs-think"><i></i></div>' : ''}</div>`;
  if (b.k === 'why') { const ss = sentences(loc(t.why)); return head + `<div class="vs-card vs-qcard"><div class="vs-qo right"><b>✓</b> ${esc(loc(t.opts[t.a]))}</div><p class="vs-why">${ss.map((s, i) => `<span class="${i === b.i ? 'on' : i < b.i ? 'past' : ''}">${esc(s)} </span>`).join('')}</p></div>`; }
  if (b.k === 'portal') { const ss = vFixSteps(t); return head + `<div class="vs-card"><h3>In the console</h3><ol class="vs-steps">${ss.map((s, i) => `<li class="${i === b.i ? 'on' : i < b.i ? 'past' : ''}">${esc(s)}</li>`).join('')}</ol></div>`; }
  if (b.k === 'cli') return head + `<div class="vs-term"><div class="vs-termhead">Command line</div><pre><span class="vv" data-full="${esc(b.code)}"></span><i class="vcaret"></i></pre></div>`;
  return head + vEndCard(b);
}
const VXW = 290, VXH = 110;
const vxFit = (s, max, k) => Math.max(14, Math.min(max, Math.floor((VXW - 92) / (String(s).length * k))));
function vArrow(n1, n2) {
  const dx = n2[0] - n1[0], dy = n2[1] - n1[1]; const k = (hw, hh) => Math.min(hw / Math.max(Math.abs(dx), 1e-6), hh / Math.max(Math.abs(dy), 1e-6));
  const s = k(VXW / 2 + 8, VXH / 2 + 8); const e = k(VXW / 2 + 14, VXH / 2 + 14);
  return [n1[0] + dx * s, n1[1] + dy * s, n2[0] - dx * e, n2[1] - dy * e];
}
function vDrawExplain(b, v) {
  const x = v.x;
  if (b.k === 'title') return `<div class="vs-card vs-xtitle"><small>${esc(VID_KIND1.explain)} · ${esc(x.level)}</small><h2>${esc(x.title)}</h2><p>${esc(x.desc)}</p></div>`;
  if (b.k === 'end') return vEndCard(b);
  const upto = x.beats.slice(0, b.i + 1); const shown = new Set(); const arrows = []; const mark = {};
  upto.forEach((bb, j) => { (bb.s || []).forEach(n => shown.add(n)); (bb.a || []).forEach(a => { shown.add(a[0]); shown.add(a[1]); arrows.push({ a, fresh: j === b.i }); }); (bb.ok || []).forEach(n => { mark[n] = 'ok'; shown.add(n); }); (bb.bad || []).forEach(n => { mark[n] = 'bad'; shown.add(n); }); });
  const cur = x.beats[b.i]; const hi = new Set(cur.h || []);
  const prev = new Set(); upto.slice(0, -1).forEach(bb => { (bb.s || []).concat(bb.ok || [], bb.bad || []).forEach(n => prev.add(n)); (bb.a || []).forEach(a => { prev.add(a[0]); prev.add(a[1]); }); });
  const nodes = Object.entries(x.nodes).filter(([id]) => shown.has(id)).map(([id, n]) => { const fresh = !prev.has(id);
    return `<g class="vx-node ${hi.has(id) ? 'hi' : ''} ${mark[id] || ''} ${fresh ? 'fresh' : ''}" transform="translate(${n[0] - VXW / 2} ${n[1] - VXH / 2})"><rect width="${VXW}" height="${VXH}" rx="20"/><g transform="translate(20 31) scale(2)"><path class="vx-ic" d="${ICONS[n[4]] || ''}"/></g><text x="76" y="47" class="vx-l" style="font-size:${vxFit(n[2], 25, 0.58)}px">${esc(n[2])}</text><text x="76" y="80" class="vx-s" style="font-size:${vxFit(n[3], 19, 0.52)}px">${esc(n[3])}</text></g>`; }).join('');
  const arr = arrows.map(({ a, fresh }) => { const c = vArrow(x.nodes[a[0]], x.nodes[a[1]]); return `<line class="vx-arr ${fresh ? 'fresh' : ''}" x1="${c[0].toFixed(1)}" y1="${c[1].toFixed(1)}" x2="${c[2].toFixed(1)}" y2="${c[3].toFixed(1)}" marker-end="url(#vxm)"/>`; }).join('');
  return `<svg class="vx" viewBox="0 0 1000 560" role="img" aria-label="${esc(x.title)}"><defs><marker id="vxm" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z"/></marker></defs>${arr}${nodes}</svg>`;
}

// ---------- the player ----------
const VP = { id: '', key: '', beats: [], total: 0, t: 0, playing: false, raf: 0, last: 0, bi: -1, sub: 0, speaking: false, utter: null, drag: false, auto: false };
function vLoad(id) {
  const v = vidById(id); if (!v) return; const key = CTRY().key + ':' + id; if (VP.key === key && VP.beats.length) return;
  const keepT = VP.id === id ? VP.t : 0; vStop(); VP.id = id; VP.key = key; VP.beats = vidBeats(v); VP.total = vidLen(v); VP.t = Math.min(keepT, VP.total); VP.bi = -1; VP.sub = 0;
}
function vStop() { VP.playing = false; cancelAnimationFrame(VP.raf); vHush(); }
function vHush() { try { if ('speechSynthesis' in window) speechSynthesis.cancel(); } catch (e) { } VP.speaking = false; VP.utter = null; }
function vVoiceFor() { try { const vs = speechSynthesis.getVoices(); const want = CTRY().key === 'us' ? 'en-US' : 'en-GB'; return vs.find(x => x.lang === want && /natural|neural|online/i.test(x.name)) || vs.find(x => x.lang === want) || vs.find(x => /^en/i.test(x.lang)) || null; } catch (e) { return null; } }
function vSay(text) {
  vHush(); if (!vS().voice || !('speechSynthesis' in window)) return;
  try { const u = new SpeechSynthesisUtterance(text); u.lang = CTRY().key === 'us' ? 'en-US' : 'en-GB'; const vv = vVoiceFor(); if (vv) u.voice = vv; u.rate = Math.min(1.6, Math.max(0.7, vS().speed)); u.onend = u.onerror = () => { if (VP.utter === u) VP.speaking = false; }; VP.utter = u; VP.speaking = true; speechSynthesis.speak(u); } catch (e) { VP.speaking = false; }
}
function vPlay() {
  if (!VP.beats.length) return; if (VP.t >= VP.total - 0.05) { VP.t = 0; VP.bi = -1; }
  VP.playing = true; VP.last = performance.now(); const b = VP.beats[vBeatAt(VP.t)]; if (b) vSay(b.cap);
  cancelAnimationFrame(VP.raf); VP.raf = requestAnimationFrame(vTick); vUI();
}
function vPause() { vStop(); vUI(); }
const vBeatAt = t => { const B = VP.beats; let i = 0; while (i < B.length - 1 && B[i + 1].t0 <= t) i++; return i; };
function vTick(ts) {
  if (!VP.playing) return; if (!document.getElementById('vstage')) { vStop(); return; }
  const dt = Math.min(0.25, (ts - VP.last) / 1000) * vS().speed; VP.last = ts;
  const b = VP.beats[VP.bi]; const end = b ? b.t0 + b.dur : VP.total;
  let speakingNow = false; try { speakingNow = VP.speaking && speechSynthesis.speaking; } catch (e) { }
  if (!(vS().voice && speakingNow && VP.t + dt >= end - 0.05)) VP.t += dt;
  if (VP.t >= VP.total) { VP.t = VP.total; vDraw(); vEnded(); return; }
  vDraw(); VP.raf = requestAnimationFrame(vTick);
}
function vEnded() { VP.playing = false; vHush(); const st = vS(); st.watched[VP.id] = 1; save(); vUI(); const s = document.getElementById('vstage'); if (s) s.classList.add('ended'); }
function vDraw(force) {
  const st = document.getElementById('vstage'); if (!st || !VP.beats.length) return; const v = vidById(VP.id);
  const i = vBeatAt(VP.t); const b = VP.beats[i]; const prog = Math.max(0, Math.min(1, (VP.t - b.t0) / b.dur)); const sub = b.f2 && prog > 0.42 ? 1 : 0;
  if (i !== VP.bi || sub !== VP.sub || force) {
    const changed = i !== VP.bi; VP.bi = i; VP.sub = sub;
    const html = v.kind === 'walk' ? vDrawWalk(b, v) : v.kind === 'fix' ? vDrawFix(b, v) : vDrawExplain(b, v);
    const c = st.querySelector('.vs-content'); c.innerHTML = html; c.dataset.k = b.k; st.classList.toggle('atend', b.k === 'end');
    const cap = st.querySelector('.vs-cap'); cap.textContent = b.cap; cap.hidden = !vS().cc;
    if (changed && VP.playing && !force) vSay(b.cap);
    if (changed && sub === 0 && b.set) { const cur = st.querySelector('.vs-cursor'); if (cur) cur.classList.remove('click'); }
    if (sub === 1) { const cur = st.querySelector('.vs-cursor'); if (cur) { cur.classList.remove('click'); void cur.offsetWidth; cur.classList.add('click'); } }
    vAim(st, b); if (changed) vChapUI(i);
    if (vS().watched[VP.id] !== 1 && VP.t > VP.total * 0.9) { vS().watched[VP.id] = 1; save(); }
  }
  vAnim(st, b, prog);
  const tm = document.getElementById('vtime'); if (tm) tm.textContent = vClock(VP.t) + ' / ' + vClock(VP.total);
  const sk = document.getElementById('vseek'); if (sk && !VP.drag) { sk.value = Math.round(VP.t / VP.total * 1000); sk.style.setProperty('--pc', (VP.t / VP.total * 100).toFixed(2) + '%'); }
}
function vAnim(st, b, prog) {
  const typeIt = el => { if (!el) return; const full = el.dataset.full != null ? el.dataset.full : null; if (full == null) return; const n = Math.round(full.length * Math.min(1, prog / 0.75)); if (el.textContent.length !== n) el.textContent = full.slice(0, n); };
  if (b.k === 'ticket' || b.k === 'cli') typeIt(st.querySelector('.vs-content .vv[data-full]'));
  if (b.k === 'evidence' || b.k === 'create') { const items = st.querySelectorAll(b.k === 'evidence' ? '.vs-term pre span' : '.vs-log li'); const n = Math.ceil(items.length * Math.min(1, prog / 0.8 + 0.01)); items.forEach((el, j) => el.classList.toggle('show', j < n)); }
  if (b.k === 'form' && b.set && VP.sub === 1) { const el = st.querySelector('.vf.on .vtxt .vv'); if (el) { if (el.dataset.full == null) el.dataset.full = el.textContent; const p2 = Math.min(1, (prog - 0.42) / 0.35); const n = Math.round(el.dataset.full.length * p2); if (el.textContent.length !== n) el.textContent = el.dataset.full.slice(0, n); } }
  if (b.k === 'q') { const th = st.querySelector('.vs-think i'); if (th) th.style.width = (prog * 100).toFixed(1) + '%'; }
}
function vAim(st, b) {
  const cur = st.querySelector('.vs-cursor'); if (!cur) return;
  const tgt = st.querySelector('.vf.on .vctl') || st.querySelector('[data-tgt]');
  if (!tgt) { cur.classList.add('away'); return; }
  const form = st.querySelector('#vsform'); const fld = st.querySelector('.vf.on');
  if (form && fld) { const top = fld.offsetTop - form.offsetTop; if (top + fld.offsetHeight > form.scrollTop + form.clientHeight || top < form.scrollTop) form.scrollTop = Math.max(0, top - form.clientHeight / 3); }
  const r = tgt.getBoundingClientRect(); const s = st.getBoundingClientRect();
  cur.classList.remove('away'); cur.style.transform = `translate(${Math.round(r.left - s.left + Math.min(r.width * 0.25, 60))}px, ${Math.round(r.top - s.top + Math.min(r.height / 2, 18))}px)`;
}
function vSeekTo(t, quiet) { VP.t = Math.max(0, Math.min(VP.total, t)); const s = document.getElementById('vstage'); if (s) s.classList.remove('ended'); vDraw(true); if (VP.playing && !quiet && VP.beats[VP.bi]) vSay(VP.beats[VP.bi].cap); }
function vUI() {
  const pb = document.getElementById('vplay'); if (pb) { pb.innerHTML = icon(VP.playing ? 'pause' : 'play'); pb.setAttribute('aria-label', VP.playing ? 'Pause' : 'Play'); }
  const st = document.getElementById('vstage'); if (st) st.classList.toggle('playing', VP.playing);
  const cc = document.getElementById('vcc'); if (cc) cc.setAttribute('aria-pressed', String(!!vS().cc));
  const vo = document.getElementById('vvoice'); if (vo) vo.setAttribute('aria-pressed', String(!!vS().voice));
}
function vChapUI(i) { document.querySelectorAll('.vchaps button').forEach(el => { const j = +el.dataset.i; const B = VP.beats; let k = j; while (k + 1 < B.length && !B[k + 1].chap) k++; el.classList.toggle('on', i >= j && i <= k); }); document.querySelectorAll('.vtrans li').forEach(el => el.classList.toggle('on', +el.dataset.i === i)); }
function vBind() {
  const st = document.getElementById('vstage'); if (!st) return; vLoad(vS().cur);
  st.onkeydown = e => { if (e.key === ' ' || e.key === 'k') { e.preventDefault(); VP.playing ? vPause() : vPlay(); } else if (e.key === 'ArrowRight') { e.preventDefault(); vSeekTo(VP.t + 5); } else if (e.key === 'ArrowLeft') { e.preventDefault(); vSeekTo(VP.t - 5); } };
  vDraw(true); vUI();
  if (VP.auto) { VP.auto = false; vPlay(); } else if (VP.playing) { VP.last = performance.now(); cancelAnimationFrame(VP.raf); VP.raf = requestAnimationFrame(vTick); }
}
function vNextId() { const L = vFiltered(); const i = L.findIndex(v => v.id === VP.id); return i >= 0 && i < L.length - 1 ? L[i + 1].id : ''; }
function vFiltered() { const st = vS(); return vidList().filter(v => v.kind === st.kind && (st.area === 'all' || v.area === st.area)); }

// ---------- the view ----------
VIEWS.videos = () => {
  const st = vS(); const all = vidList(); if (!all.length) return '<div class="page xadd"><h1>Video tutorials</h1><p class="sub">No videos yet.</p></div>';
  const list = vFiltered(); if (!st.cur || !vidById(st.cur)) st.cur = (list[0] || all[0]).id;
  const v = vidById(st.cur); const B = vidBeats(v); const AN = VID_AREA();
  const areas = [...new Set(all.filter(x => x.kind === st.kind).map(x => x.area))];
  const watched = all.filter(x => st.watched[x.id]).length; const n = k => all.filter(x => x.kind === k).length;
  const scopeBar = XV.scopes ? `<div class="seg" role="group" aria-label="${esc(XV.scopeLabel || 'Show')}" style="margin-bottom:12px">${XV.scopes.map(([k, l]) => `<button class="${vScope() === k ? 'on' : ''}" data-a="vScope" data-k="${k}">${esc(l)}</button>`).join('')}</div>` : '';
  after.push(vBind);
  return `<div class="page xadd">
    <div class="bhead"><div><h1>Video tutorials</h1><p class="sub">${all.length} videos that play right here${XV.scopes ? ' for ' + esc((XV.scopes.find(s => s[0] === vScope()) || ['', ''])[1]) : ''}: ${n('explain')} explainers, a walkthrough of ${n('walk') === 1 ? 'the console screen' : 'every one of the ' + n('walk') + ' console screens'}, and ${n('fix')} fix-it videos for the fault tickets${vidExtra.length ? ' and troubleshooting cases' : ''}. Each has chapters, captions, a transcript and an optional voice-over read by your device.</p></div><span class="pill info">${watched} of ${all.length} watched</span></div>
    ${scopeBar}
    <div class="vwrap">
      <div class="vplayer" id="vplayer">
        <div class="vstage" id="vstage" tabindex="0" aria-label="Video: ${esc(loc(v.title))}. Press space to play or pause."><div class="vs-content"></div><div class="vs-cursor away" aria-hidden="true"></div><div class="vs-cap" aria-live="polite"></div><button class="vs-big" data-a="vToggle" aria-label="Play">${icon('play')}</button></div>
        <div class="vctrl">
          <button class="vbtn" id="vplay" data-a="vToggle" aria-label="Play">${icon('play')}</button>
          <button class="vbtn" data-a="vBack" aria-label="Back 10 seconds">${icon('back')}</button>
          <button class="vbtn" data-a="vFwd" aria-label="Forward 10 seconds">${icon('fwd')}</button>
          <span class="vtime" id="vtime">0:00 / ${vClock(vidLen(v))}</span>
          <div class="vbar"><input type="range" id="vseek" min="0" max="1000" step="1" value="0" aria-label="Seek">${vidChapters(B).map(c => `<i style="left:${(c[1] / vidLen(v) * 100).toFixed(2)}%"></i>`).join('')}</div>
          <select id="vspeed" aria-label="Speed">${[0.75, 1, 1.25, 1.5].map(x => `<option value="${x}" ${+st.speed === x ? 'selected' : ''}>${x}×</option>`).join('')}</select>
          <button class="vbtn" id="vcc" data-a="vCC" aria-pressed="${!!st.cc}" aria-label="Captions">${icon('cc')}</button>
          <button class="vbtn" id="vvoice" data-a="vVoice" aria-pressed="${!!st.voice}" aria-label="Voice-over">${icon('vol')}</button>
          <button class="vbtn" data-a="vFull" aria-label="Full screen">${icon('full')}</button>
        </div>
      </div>
      <aside class="vside">
        <small class="muted">${esc(VID_KIND1[v.kind])} · ${esc(AN[v.area] || '')} · ${esc(v.level)} · ${vClock(vidLen(v))}</small>
        <h2 style="margin:4px 0 6px">${esc(loc(v.title))}</h2><p class="sub" style="margin:0 0 10px">${esc(loc(v.desc))}</p>
        <div class="vchaps"><h3>Chapters</h3>${vidChapters(B).map(c => `<button data-a="vChap" data-i="${c[2]}"><span>${vClock(c[1])}</span> ${esc(c[0])}</button>`).join('')}</div>
        ${'speechSynthesis' in window ? '' : '<p class="muted">Voice-over is not available in this browser: captions still work.</p>'}
      </aside>
    </div>
    <details class="vtrans block"><summary>Transcript</summary><ol>${B.map((b, i) => `<li data-i="${i}"><button class="linkb" data-a="vChap" data-i="${i}">${vClock(b.t0)}</button> ${esc(b.cap)}</li>`).join('')}</ol></details>
    <section class="block" style="margin-top:18px">
      <div class="seg" role="group" aria-label="Kind of video">${VID_KINDS.map(([k, l]) => `<button class="${st.kind === k ? 'on' : ''}" data-a="vKind" data-k="${k}">${esc(l)} <small>${n(k)}</small></button>`).join('')}</div>
      <div class="vchips"><button class="vchip ${st.area === 'all' ? 'on' : ''}" data-a="vArea" data-k="all">All areas</button>${areas.map(a => `<button class="vchip ${st.area === a ? 'on' : ''}" data-a="vArea" data-k="${a}">${esc(AN[a] || a)}</button>`).join('')}</div>
      <div class="vgrid">${list.map(x => `<button class="vcard ${x.id === v.id ? 'on' : ''}" data-a="vPick" data-id="${x.id}"><span class="vthumb ${x.kind} ${x.kind === 'walk' ? 'p-' + esc(x.w.dot || '') : ''}">${icon(x.kind === 'walk' ? 'play' : x.kind === 'fix' ? 'alert' : 'videos')}<em>${vClock(vidLen(x))}</em>${st.watched[x.id] ? '<b class="vseen">✓ Watched</b>' : ''}</span><span class="vct"><b>${esc(loc(x.title))}</b><small>${esc(AN[x.area] || '')} · ${esc(x.level)}</small></span></button>`).join('')}</div>
    </section>
  </div>`;
};
// Find a video in any scope, and switch to that scope if it is not in the one showing.
function vFind(id) {
  let v = vidById(id); if (v || !XV.scopes || !XV.setScope) return v;
  const keep = vScope();
  for (const [k] of XV.scopes) { XV.setScope(k); v = vidById(id); if (v) return v; }
  XV.setScope(keep); return null;
}
function vidButton(id, label) { const v = vFind(id); return v ? `<button class="b sm" data-a="vGo" data-id="${esc(id)}">${icon('play')} ${esc(label || 'Watch the video')}</button>` : ''; }
Object.assign(ACT, {
  vPick: el => { vS().cur = el.dataset.id; VP.auto = true; render(); const p = document.getElementById('vplayer'); if (p && p.getBoundingClientRect().top < 0) p.scrollIntoView({ behavior: 'smooth' }); },
  vGo: el => { const v = vFind(el.dataset.id); if (!v) return; const st = vS(); st.cur = v.id; st.kind = v.kind; st.area = 'all'; VP.auto = true; go('videos'); },
  vKind: el => { const st = vS(); st.kind = el.dataset.k; st.area = 'all'; render(); },
  vArea: el => { vS().area = el.dataset.k; render(); },
  vScope: el => { vStop(); XV.setScope(el.dataset.k); vS().cur = ''; vS().area = 'all'; render(); },
  vToggle: () => { VP.playing ? vPause() : vPlay(); },
  vBack: () => vSeekTo(VP.t - 10),
  vFwd: () => vSeekTo(VP.t + 10),
  vChap: el => { const b = VP.beats[+el.dataset.i]; if (b) { vSeekTo(b.t0 + 0.01); if (!VP.playing) vPlay(); } },
  vCC: () => { const st = vS(); st.cc = !st.cc; save(); const c = document.querySelector('.vs-cap'); if (c) c.hidden = !st.cc; vUI(); },
  vVoice: () => { const st = vS(); st.voice = !st.voice; save(); if (st.voice && VP.playing && VP.beats[VP.bi]) vSay(VP.beats[VP.bi].cap); else vHush(); vUI(); toast(st.voice ? 'Voice-over on: read by your device' : 'Voice-over off'); },
  vFull: () => { const p = document.getElementById('vplayer'); if (!p) return; try { if (document.fullscreenElement) document.exitFullscreen(); else if (p.requestFullscreen) p.requestFullscreen(); else toast('Full screen is not available here'); } catch (e) { toast('Full screen is not available here'); } },
  vReplay: () => { vSeekTo(0); vPlay(); },
  vTry: el => { vStop(); XV.tryWalk(el.dataset.p); },
  vTicket: el => { vStop(); XV.openTicket(el.dataset.t); },
  vMod: el => { vStop(); XV.openModule(el.dataset.m || ''); }
});
ON_CHANGE.push(el => { if (el.id === 'vseek') { VP.drag = false; vSeekTo(+el.value / 1000 * VP.total); return true; } if (el.id === 'vspeed') { vS().speed = +el.value || 1; save(); if (VP.playing && VP.beats[VP.bi]) vSay(VP.beats[VP.bi].cap); return true; } return false; });
ON_INPUT.push(el => { if (el.id === 'vseek') { VP.drag = true; vHush(); vSeekTo(+el.value / 1000 * VP.total, true); el.style.setProperty('--pc', (+el.value / 10).toFixed(1) + '%'); return true; } return false; });
document.addEventListener('fullscreenchange', () => { setTimeout(() => { const st = document.getElementById('vstage'); if (st) { VP.bi = -1; vDraw(true); } }, 120); });
window.addEventListener('resize', () => { const st = document.getElementById('vstage'); if (st && VP.beats[VP.bi]) vAim(st, VP.beats[VP.bi]); });
