// country.7mit — Pusat Bantuan interaktif: artikel banyak, pencarian (bobot judul/kata kunci, toleran salah ketik), daftar periksa langkah,
// kuis kilat, tombol "Coba sekarang", artikel terkait, progres baca, dan tautan langsung. Isi artikel ada di helpdata.js.
import { S, esc, ic, refreshIcons, toast } from './core.js';
import { hooks } from './pages.js';
import { CATS, ARTICLES } from './helpdata.js';

const KEY = 'cm_help_v1', BYID = Object.fromEntries(ARTICLES.map(a => [a.id, a])), CAT = Object.fromEntries(CATS.map(c => [c[0], c]));
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };
let P = { read: {}, done: {}, quiz: {}, fb: {}, ...load() }, H = { q: '', cat: '', art: null }, root = null, firstMount = true;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) {} };
const md = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const text = (a) => norm([a.t, a.k, a.lead, ...(a.steps || []), ...(a.body || []), ...(a.tips || [])].join(' \n '));
const IDX = ARTICLES.map(a => ({ a, t: norm(a.t), k: norm(a.k), lead: norm(a.lead), all: text(a), words: [...new Set(norm(a.t + ' ' + a.k).split(/[^a-z0-9+]+/).filter(w => w.length > 2))] }));
const lev = (a, b) => { if (Math.abs(a.length - b.length) > 1) return 9; let i = 0; while (i < a.length && a[i] === b[i]) i++; if (a.length === b.length) { let j = a.length - 1; while (j > i && a[j] === b[j]) j--; return j <= i ? 1 : (a.slice(i + 1, j + 1) === b.slice(i + 1, j + 1) ? 1 : 2); } const [s, l] = a.length < b.length ? [a, b] : [b, a]; return l.slice(0, i) + l.slice(i + 1) === s || l.slice(0, i + 1) + l.slice(i + 2) === s ? 1 : 2; };
function search(q) { const toks = norm(q).split(/\s+/).filter(Boolean); if (!toks.length) return []; const out = [];
  for (const it of IDX) { let sc = 0, ok = true; for (const tk of toks) { let s = 0; if (it.t.includes(tk)) s += 8; if (it.k.includes(tk)) s += 5; if (it.lead.includes(tk)) s += 3; if (it.all.includes(tk)) s += 1 + Math.min(3, (it.all.split(tk).length - 1) * .3); if (!s && tk.length > 3 && it.words.some(w => lev(tk, w) <= 1)) s += 2; if (!s) { ok = false; break; } sc += s; } if (ok) out.push({ a: it.a, sc }); }
  return out.sort((x, y) => y.sc - x.sc); }
const snippet = (a, q) => { const toks = norm(q).split(/\s+/).filter(Boolean), pool = [a.lead, ...(a.body || []), ...(a.steps || []), ...(a.tips || [])]; const hit = pool.find(p => toks.some(t => norm(p).includes(t))) || a.lead; return hit.length > 170 ? hit.slice(0, 168) + '…' : hit; };
const hl = (html, q) => { const toks = [...new Set(norm(q).split(/\s+/).filter(t => t.length > 1))]; if (!toks.length) return html; return html.replace(new RegExp('(' + toks.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'ig'), '<mark>$1</mark>'); };
const doneCount = () => ARTICLES.filter(a => P.read[a.id]).length;

function listHtml() { const q = H.q.trim(), res = q ? search(q) : null, arts = res ? res.map(r => r.a) : ARTICLES.filter(a => !H.cat || a.c === H.cat);
  const card = (a) => `<button class="hl-card" data-hl="open:${a.id}"><span class="hl-ic">${ic(CAT[a.c][2])}</span><span class="hl-tx"><b>${hl(esc(a.t), q)}</b><small>${hl(esc(q ? snippet(a, q) : a.lead), q)}</small><em>${esc(CAT[a.c][1])}${P.read[a.id] ? ' · ✓ dibaca' : ''}</em></span></button>`;
  return `<div class="hl-chips"><button class="${!H.cat && !q ? 'on' : ''}" data-hl="cat:">Semua (${ARTICLES.length})</button>${CATS.map(([k, n, i]) => `<button class="${H.cat === k && !q ? 'on' : ''}" data-hl="cat:${k}">${ic(i)} ${n} (${ARTICLES.filter(a => a.c === k).length})</button>`).join('')}</div>
    ${q ? `<div class="sub" style="margin:8px 0">${arts.length ? `${arts.length} artikel cocok untuk “${esc(q)}”` : `Tidak ada artikel untuk “${esc(q)}”. Coba kata lain, mis. perang, pemilu, nuklir, kampanye, PvP.`}</div>` : ''}
    <div class="hl-grid">${arts.map(card).join('')}</div>`; }
function articleHtml() { const a = BYID[H.art]; if (!a) return listHtml(); const cat = CAT[a.c], sibs = ARTICLES.filter(x => x.c === a.c), i = sibs.indexOf(a), done = P.done[a.id] || [];
  const stepsH = a.steps?.length ? `<h3>${ic('list-checks')} Langkah-langkah</h3><ol class="hl-steps">${a.steps.map((s, k) => `<li class="${done[k] ? 'ok' : ''}"><label><input type="checkbox" data-hl="step:${a.id}:${k}" ${done[k] ? 'checked' : ''}><span>${md(s)}</span></label></li>`).join('')}</ol><div class="sub">${done.filter(Boolean).length}/${a.steps.length} langkah ditandai selesai</div>` : '';
  const quizH = a.quiz ? `<div class="hl-quiz"><h3>${ic('circle-help')} Kuis kilat</h3><p>${md(a.quiz.q)}</p>${a.quiz.o.map((o, k) => { const ans = P.quiz[a.id]; return `<button class="btn ${ans != null ? (k === a.quiz.a ? 'pri' : ans === k ? 'red' : '') : ''}" data-hl="quiz:${a.id}:${k}" ${ans != null ? 'disabled' : ''}>${md(o)}</button>`; }).join(' ')}${P.quiz[a.id] != null ? `<div class="banner ${P.quiz[a.id] === a.quiz.a ? 'info' : ''}" style="margin-top:8px">${P.quiz[a.id] === a.quiz.a ? '✓ Benar! ' : '✗ Belum tepat. '}${md(a.quiz.e)}</div>` : ''}</div>` : '';
  return `<div class="hl-art"><div class="row wrap" style="gap:8px"><button class="btn" data-hl="back">${ic('arrow-left')} Semua artikel</button><span class="tag">${ic(cat[2])} ${esc(cat[1])}</span><button class="btn" data-hl="copy:${a.id}">${ic('link')} Salin tautan</button></div>
    <h2>${esc(a.t)}</h2><p class="hl-lead">${md(a.lead)}</p>${stepsH}${(a.body || []).map(p => `<p>${md(p)}</p>`).join('')}${(a.tips || []).length ? `<div class="banner info">${ic('lightbulb')}<div>${a.tips.map(t => md(t)).join('<br>')}</div></div>` : ''}
    ${(a.go || []).length ? `<div class="row wrap" style="gap:8px;margin:12px 0">${a.go.map(([pg, lb]) => `<button class="btn pri" data-hl="go:${pg}">${ic('play')} Coba sekarang: ${esc(lb)}</button>`).join('')}</div>` : ''}${quizH}
    ${(a.rel || []).filter(r => BYID[r]).length ? `<h3>${ic('link-2')} Artikel terkait</h3><div class="hl-grid">${a.rel.filter(r => BYID[r]).map(r => `<button class="hl-card" data-hl="open:${r}"><span class="hl-ic">${ic(CAT[BYID[r].c][2])}</span><span class="hl-tx"><b>${esc(BYID[r].t)}</b><small>${esc(BYID[r].lead)}</small></span></button>`).join('')}</div>` : ''}
    <div class="row between wrap" style="margin-top:14px"><div class="row" style="gap:8px"><span class="sub">Membantu?</span><button class="btn ${P.fb[a.id] === 1 ? 'pri' : ''}" data-hl="fb:${a.id}:1">${ic('thumbs-up')}</button><button class="btn ${P.fb[a.id] === -1 ? 'red' : ''}" data-hl="fb:${a.id}:-1">${ic('thumbs-down')}</button></div>
    <div class="row" style="gap:8px">${i > 0 ? `<button class="btn" data-hl="open:${sibs[i - 1].id}">${ic('chevron-left')} ${esc(sibs[i - 1].t.slice(0, 28))}</button>` : ''}${i < sibs.length - 1 ? `<button class="btn" data-hl="open:${sibs[i + 1].id}">${esc(sibs[i + 1].t.slice(0, 28))} ${ic('chevron-right')}</button>` : ''}</div></div></div>`; }
function render() { if (!root || !document.body.contains(root)) return; const keep = root.querySelector('#hlpQ'), focus = document.activeElement === keep, pos = keep?.selectionStart;
  root.innerHTML = `<div class="hl"><div class="hl-head"><div><h2 style="margin:0">${ic('life-buoy')} Pusat Bantuan</h2><div class="sub">${ARTICLES.length} artikel interaktif mencakup seluruh fitur · ${doneCount()} dibaca</div></div><div class="hl-bar"><i style="width:${Math.round(doneCount() / ARTICLES.length * 100)}%"></i></div></div>
    <div class="hl-search">${ic('search')}<input id="hlpQ" type="search" placeholder="Cari bantuan… (tekan / untuk fokus) mis. nuklir, pemilu, kampanye" value="${esc(H.q)}" autocomplete="off"><button class="btn" data-hl="tour">${ic('rocket')} Tur singkat</button></div>
    ${!H.q && !H.art ? `<div class="hl-sug">${['perang', 'nuklir', 'pemilu', 'kampanye', 'PvP', 'POV', 'replay', 'perdagangan', 'PBB', 'peta'].map(s => `<button data-hl="sug:${s}">${s}</button>`).join('')}</div>` : ''}
    ${H.art ? articleHtml() : listHtml()}</div>`;
  const q = root.querySelector('#hlpQ'); if (q) { q.oninput = () => { H.q = q.value; H.art = null; clearTimeout(render.t); render.t = setTimeout(render, 140); }; q.onkeydown = (e) => { if (e.key === 'Enter') { const r = search(H.q)[0]; if (r) { H.art = r.a.id; H.q = ''; markRead(r.a.id); render(); } } else if (e.key === 'Escape') { H.q = ''; render(); } }; if (focus) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (e) {} } }
  root.onclick = onClick; root.onchange = (e) => { const t = e.target; if (t.dataset?.hl?.startsWith('step:')) onClick({ target: t }); }; refreshIcons(); }
function markRead(id) { P.read[id] = Date.now(); save(); }
function onClick(e) { const b = e.target.closest?.('[data-hl]') || (e.target.dataset?.hl ? e.target : null); if (!b) return; const [k, a, c] = b.dataset.hl.split(':');
  if (k === 'open') { H.art = a; H.q = ''; markRead(a); render(); root.scrollIntoView?.({ block: 'start' }); } else if (k === 'back') { H.art = null; render(); } else if (k === 'cat') { H.cat = a || ''; H.q = ''; render(); } else if (k === 'sug') { H.q = a; H.art = null; render(); }
  else if (k === 'go') { hooks.go?.(a); } else if (k === 'tour') { document.dispatchEvent(new CustomEvent('help-tour')); } else if (k === 'step') { const arr = P.done[a] || (P.done[a] = []); arr[+c] = !arr[+c]; save(); render(); }
  else if (k === 'quiz') { P.quiz[a] = +c; save(); render(); } else if (k === 'fb') { P.fb[a] = P.fb[a] === +c ? 0 : +c; save(); render(); toast('Terima kasih atas masukanmu', 'ok'); }
  else if (k === 'copy') { const u = `${location.origin}${location.pathname}#bantuan=${a}`; try { navigator.clipboard.writeText(u); toast('Tautan disalin', 'ok'); } catch (er) { toast(u, 'ok'); } } }
export const helpOpen = (id) => { if (BYID[id]) { H.art = id; H.q = ''; markRead(id); } };
export const helpCoverage = () => { const m = {}; for (const a of ARTICLES) (m[a.page] ||= []).push(a.id); return m; };
export const helpCount = () => ARTICLES.length;
export function helpPage() { return '<div id="hlpRoot"></div>'; }
helpPage.after = () => { root = document.getElementById('hlpRoot'); if (firstMount) { firstMount = false; const m = /#bantuan=([\w-]+)/.exec(location.hash); if (m) helpOpen(m[1]); } render(); };
document.addEventListener('keydown', (e) => { if (e.key === '/' && S.page === 'bantuan' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) { e.preventDefault(); document.getElementById('hlpQ')?.focus(); } });
