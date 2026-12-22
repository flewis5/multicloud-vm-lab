// ---- xhandbook.js ----
// The handbook: a searchable reference for the day job. Shared by the 8/24 Elite labs.
// The lab describes its handbooks through XH (see the lab's own xlab.js): one set of sections per scope,
// each { id, t, intro, cols, rows, code } where code is the index of a column that holds a command to copy.
// One search covers every section of the handbook and, through XH.related, the lab's own tickets and cases.
Object.entries({
  handbook: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z M5 17a3 3 0 0 1 3-3h11 M9 8h6',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M16.5 16.5L21 21',
  copy: 'M8 8h12v12H8z M4 16V4h12'
}).forEach(([k, d]) => { if (!ICONS[k]) ICONS[k] = d; });
const hbS = () => { if (!S.hb || typeof S.hb !== 'object') S.hb = { q: '', sec: '' }; return S.hb; };
const hbScope = () => XH.scope ? XH.scope() : 'all';
const hbSecs = () => XH.secs(hbScope()) || [];
function hbMatches(q) {
  const w = String(q || '').toLowerCase().trim(); if (!w) return null; const parts = w.split(/\s+/);
  return hbSecs().map(s => ({ s, rows: s.rows.filter(r => { const txt = loc(r.join(' ')).toLowerCase() + ' ' + s.t.toLowerCase(); return parts.every(p => txt.includes(p)); }) })).filter(x => x.rows.length);
}
function hbMarkdown() {
  const out = ['# ' + XH.docTitle(hbScope()), '', 'Checked against the official documentation on ' + XH.checked + '. Set for the ' + (CTRY().label || CTRY().name || '') + '.', ''];
  hbSecs().forEach(s => { out.push('## ' + s.t, '', loc(s.intro), '', '| ' + s.cols.join(' | ') + ' |', '|' + s.cols.map(() => ' --- ').join('|') + '|'); s.rows.forEach(r => out.push('| ' + r.map(x => String(loc(x)).replace(/\|/g, '/')).join(' | ') + ' |')); out.push(''); });
  return out.join('\n');
}
const hbCell = (c, i, s) => { const v = loc(c); if (s && s.code === i) return `<code class="hbcode">${esc(v)}</code> <button class="linkb" data-a="copy" data-c="${esc(v)}" aria-label="Copy the command">${icon('copy')} Copy</button>`; return i === 0 ? '<b>' + esc(v) + '</b>' : /^https:\/\/[^\s]+$/.test(v) ? `<a href="${esc(v)}" target="_blank" rel="noopener">${esc(v)}</a>` : esc(v); };
const hbTable = (s, rows) => `<div class="scroll"><table class="hbt"><thead><tr>${s.cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td data-l="${esc(s.cols[i])}">${hbCell(c, i, s)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
// Saving a file: inside the Claude artifact viewer the page asks for the downloads capability; opened on its own
// (GitHub Pages, a local file) it uses a normal download link. Where neither works, the Download button is hidden.
const xTop = (() => { try { return window.self === window.top; } catch (e) { return false; } })();
let xDLcap = null;
try { if (window.claude && typeof window.claude.use === 'function') window.claude.use('downloads').then(d => { if (d) { xDLcap = d; if (S.tab === 'handbook') render(); } }).catch(() => { }); } catch (e) { }
const xCanSave = name => (!!xDLcap && /\.(md|txt|json|csv)$/i.test(name)) || xTop;
function xSave(name, text) {
  if (xDLcap && /\.(md|txt|json|csv)$/i.test(name)) {
    xDLcap.save({ filename: name, data: text }).then(r => { if (r && r.status === 'saved') toast('Saved ' + name); }).catch(e => {
      const c = e && e.code; if (c === 'declined') return;
      toast(c === 'rate_limited' ? 'A save is already waiting for you. Try again in a moment.' : 'That file could not be saved. Use Copy all.');
    });
    return;
  }
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); toast('Downloading ' + name); }
  catch (e) { copyText(text); }
}
function hbDownload() { xSave(XH.file(hbScope()), hbMarkdown()); }
VIEWS.handbook = () => {
  const H = hbS(); const c = hbScope(); const secs = hbSecs(); if (S.done && typeof S.done === 'object' && !S.done['handbook:' + c]) S.done['handbook:' + c] = 1; const q = H.q || ''; const found = hbMatches(q); const sec = secs.find(x => x.id === H.sec) || null;
  const rel = q && XH.related ? XH.related(q) : []; const relN = rel.reduce((n, g) => n + g.items.length, 0);
  const total = found ? found.reduce((n, x) => n + x.rows.length, 0) + relN : 0;
  const scopeBar = XH.scopes ? `<div class="seg" role="group" aria-label="${esc(XH.scopeLabel || 'Handbook')}" style="margin-bottom:12px">${XH.scopes.map(([k, l]) => `<button class="${c === k ? 'on' : ''}" data-a="hbScope" data-k="${k}" aria-pressed="${c === k}">${esc(l)}</button>`).join('')}</div>` : '';
  return `<div class="page xadd">
    <div class="bhead"><div><h1>${esc(XH.title(c))}</h1><p class="sub">${esc(XH.sub(c))} Search everything at once.</p></div>
      <div class="row">${xCanSave(XH.file(c)) ? '<button class="b sm" data-a="hbDl">Download</button>' : ''}<button class="b sm" data-a="hbCopy">${icon('copy')} Copy all</button></div></div>
    ${scopeBar}
    <div class="hbsearch">${icon('search')}<input id="hbQ" type="search" value="${esc(q)}" placeholder="${esc(XH.placeholder || 'Search: an error code, a command, a port, a term...')}" aria-label="Search the handbook" autocomplete="off" spellcheck="false">${q ? '<button class="b sm ghost" data-a="hbClear">Clear</button>' : ''}</div>
    ${found ? `<p class="small muted" aria-live="polite">${total} result${total === 1 ? '' : 's'} for "${esc(q)}"</p>${found.map(x => `<section class="block"><h2>${esc(x.s.t)}</h2>${hbTable(x.s, x.rows)}</section>`).join('')}
      ${rel.filter(g => g.items.length).map(g => `<section class="block"><h2>${esc(g.h)}</h2><div class="cards">${g.items.map(t => `<div class="card"><small class="muted">${esc(t.small || '')}</small><h3>${esc(loc(t.title))}</h3><p>${esc(loc(t.text || ''))}</p><div class="row"><button class="b sm" data-a="${esc(t.a)}" ${Object.entries(t.data || {}).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')}>${esc(t.btn || 'Open')}</button></div></div>`).join('')}</div></section>`).join('')}
      ${total ? '' : '<div class="status info">Nothing found. Try fewer words, or part of a code.</div>'}`
    : `<div class="hbnav">${secs.map(s => `<button class="${sec && sec.id === s.id ? 'on' : ''}" data-a="hbSec" data-k="${s.id}" aria-pressed="${sec && sec.id === s.id ? 'true' : 'false'}">${esc(s.t)}<small>${s.rows.length}</small></button>`).join('')}</div>
      ${(sec ? [sec] : secs).map(s => `<section class="block" id="hb-${s.id}"><h2>${esc(s.t)}</h2><p class="sub">${esc(loc(s.intro))}</p>${hbTable(s, s.rows)}</section>`).join('')}`}
    <p class="small muted" style="margin-top:14px">Checked against the official documentation on ${esc(XH.checked)}. Consoles and limits change: when something here and the documentation disagree, the documentation wins.</p>
  </div>`;
};
Object.assign(ACT, {
  hbSec: el => { const H = hbS(); H.sec = H.sec === el.dataset.k ? '' : el.dataset.k; render(); },
  hbClear: () => { hbS().q = ''; render(); const i = document.getElementById('hbQ'); if (i) i.focus(); },
  hbScope: el => { XH.setScope(el.dataset.k); hbS().sec = ''; render(); },
  hbDl: () => hbDownload(),
  hbCopy: () => copyText(hbMarkdown())
});
let hbT = null;
ON_INPUT.push(el => { if (el.id === 'hbQ') { hbS().q = el.value; clearTimeout(hbT); hbT = setTimeout(render, 180); return true; } return false; });
