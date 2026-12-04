// country.7mit — Peta Pemilu: hasil pemilu per wilayah administratif (provinsi/negara bagian, kabupaten/kota, kecamatan — nama tingkat
// menyesuaikan sistem tiap negara) di atas peta OpenStreetMap, plus penghitungan suara LIVE tepat setelah pemilu digelar.
// Hasil per wilayah disimulasikan secara deterministik dari hasil nasional (seed: negara+tahun+nama wilayah) sehingga rata-ratanya sama dengan hasil nasional.
import { S, esc, ic, cty, fmt, refreshIcons } from './core.js';
import { AREAS } from './areas.js';

// nama tingkat pemerintahan daerah tiap negara: [ADM1, ADM2, ADM3]
const LV = {
  ID: ['Provinsi', 'Kabupaten/Kota', 'Kecamatan'], US: ['Negara bagian', 'County', 'Wilayah sensus'], CA: ['Provinsi/Teritori', 'Divisi sensus', 'Subdivisi'], AU: ['Negara bagian/Teritori', 'Pemerintah daerah (LGA)', 'Suburb'], GB: ['Negara & Region', 'Distrik/Otoritas lokal', 'Paroki'],
  JP: ['Prefektur', 'Kota/Kabupaten', 'Distrik'], FR: ['Region', 'Departemen', 'Komune'], DE: ['Negara bagian (Land)', 'Kabupaten (Kreis)', 'Kota/Kecamatan'], IN: ['Negara bagian/Teritori', 'Distrik', 'Subdistrik (tehsil)'], BR: ['Estado', 'Município', 'Distrito'],
  CN: ['Provinsi/Daerah otonom', 'Prefektur', 'Kabupaten'], RU: ['Oblast/Republik', 'Distrik (rayon)', 'Pemukiman'], MX: ['Estado', 'Municipio', 'Localidad'], ES: ['Komunitas otonom', 'Provinsi', 'Munisipalitas'], IT: ['Regione', 'Provinsi', 'Comune'],
  TR: ['Il (provinsi)', 'Ilçe (distrik)', 'Belde'], ZA: ['Provinsi', 'Munisipalitas distrik', 'Munisipalitas lokal'], NG: ['Negara bagian', 'Area pemerintah lokal (LGA)', 'Wilayah'], PH: ['Region', 'Provinsi', 'Kota/Munisipalitas'], MY: ['Negara bagian', 'Daerah', 'Mukim'],
  TH: ['Provinsi (changwat)', 'Distrik (amphoe)', 'Subdistrik (tambon)'], VN: ['Provinsi/Kota pusat', 'Distrik', 'Komune'], KR: ['Provinsi/Kota khusus', 'Kota/Kabupaten', 'Dong/Eup'], AR: ['Provinsi', 'Departemen', 'Lokalitas'], PK: ['Provinsi', 'Distrik', 'Tehsil'],
  EG: ['Gubernuran', 'Distrik (markaz)', 'Kota/Desa'], SA: ['Wilayah (mintaqah)', 'Gubernuran', 'Kota'], IR: ['Provinsi (ostan)', 'Kabupaten (shahrestan)', 'Bakhsh'], UA: ['Oblast', 'Raion', 'Hromada'], PL: ['Voivodeship', 'Powiat', 'Gmina'], NL: ['Provinsi', 'Munisipalitas', 'Wijk'],
};
const lvName = (code, i) => (LV[code] || ['Provinsi / negara bagian', 'Kabupaten / distrik', 'Kecamatan / subdistrik'])[i];
const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967295; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), CACHE = {};
let em = null;

async function loadGeo(code, lv) { const k = code + lv; if (CACHE[k]) return CACHE[k]; const cca3 = (AREAS[code]?.[0] || '').toUpperCase(); if (!cca3) throw new Error('Data wilayah tidak tersedia');
  const meta = await (await fetch(`https://www.geoboundaries.org/api/current/gbOpen/${cca3}/${lv.toUpperCase()}/`)).json(); const url = meta.simplifiedGeometryGeoJSON || meta.gjDownloadURL; if (!url) throw new Error('Tidak ada data');
  const raw = url.replace(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/raw\/(.+)$/, 'https://raw.githubusercontent.com/$1/$2/$3'); let txt = await (await fetch(raw)).text();
  if (txt.startsWith('version https://git-lfs')) { const m = url.match(/github\.com\/([^/]+)\/([^/]+)\/raw\/([^/]+)\/(.+)$/); if (m) txt = await (await fetch(`https://media.githubusercontent.com/media/${m[1]}/${m[2]}/${m[3]}/${m[4]}`)).text(); }
  return (CACHE[k] = JSON.parse(txt)); }

// hasil per wilayah (deterministik); rata-rata disamakan dengan hasil nasional
function regional(code, e, names) { const nat = clamp(+e.result.share, 5, 95), turn = +e.result.turnout || 55, spread = 17, raw = names.map(n => clamp(nat + (hash(`${code}|${e.year}|${n}`) - .5) * 2 * spread, 4, 96));
  for (let it = 0; it < 4; it++) { const mean = raw.reduce((a, b) => a + b, 0) / raw.length, d = nat - mean; for (let i = 0; i < raw.length; i++) raw[i] = clamp(raw[i] + d, 3, 97); }
  return names.map((n, i) => ({ name: n, inc: +raw[i].toFixed(1), turnout: +clamp(turn + (hash(`t|${code}|${e.year}|${n}`) - .5) * 16, 20, 95).toFixed(1), order: hash(`o|${code}|${e.year}|${n}`) })); }
// proporsi suara masuk: LIVE dihitung dari waktu pemilu (lastAdvance) sehingga semua pemain melihat kemajuan yang sama
const counted = (r, since) => { if (since == null) return 1; return clamp((since - r.order * 50) / (25 + r.order * 35), 0, 1); };
const LIVE_SECS = 120;

export function electionMapCard(code) { const c = cty(code); if (!c) return ''; const els = (S.D?.elections || []);
  return `<div class="card" style="margin-bottom:12px"><div class="row between wrap"><h3 style="margin:0">${ic('map')} Peta Pemilu ${esc(c.name)} <span id="emLive" class="tag r" hidden>● LIVE</span></h3><div class="row wrap" style="gap:8px"><select id="emYear">${els.map(e => `<option value="${e.year}">Pemilu ${e.year}</option>`).join('') || '<option value="">Belum ada pemilu</option>'}</select><button class="btn" id="emReplay" ${els.length ? '' : 'disabled'}>${ic('rotate-ccw')} Ulangi penghitungan LIVE</button></div></div>
    <div class="tabs" id="emLv" style="margin:10px 0">${[0, 1, 2].map(i => `<button data-lv="adm${i + 1}" class="${i === 0 ? 'on' : ''}">${lvName(code, i)}</button>`).join('')}</div>
    <div id="emBanner" class="sub" style="margin-bottom:6px"></div><div id="emTally" style="margin-bottom:8px"></div><div class="em-map" id="emMapBox"></div><div class="sub" id="emNote" style="margin-top:6px">Warna: <b style="color:#ffd470">emas</b> = unggul petahana, <b style="color:#6fb7ff">biru</b> = unggul penantang, abu = suara belum masuk. Hasil per wilayah disimulasikan dari hasil nasional.</div><div id="emLists" class="grid g2" style="gap:10px;margin-top:10px"></div></div>`; }

function bindUI() { const ys = document.getElementById('emYear'); document.querySelectorAll('#emLv [data-lv]').forEach(b => b.classList.toggle('on', b.dataset.lv === em.level)); if (ys && em.year) ys.value = String(em.year);
  const lvEl = document.getElementById('emLv'); if (lvEl) lvEl.onclick = (e) => { const b = e.target.closest('[data-lv]'); if (!b) return; em.level = b.dataset.lv; document.querySelectorAll('#emLv [data-lv]').forEach(x => x.classList.toggle('on', x === b)); load(); };
  if (ys) ys.onchange = () => { em.year = +ys.value; em.replay = false; load(); };
  const rp = document.getElementById('emReplay'); if (rp) rp.onclick = () => { em.replay = true; em.t0 = performance.now(); start(); }; }
export function mountElectionMap(code) { const box = document.getElementById('emMapBox'); if (!box) return;
  // peta dipertahankan antar-render halaman (sinkronisasi dunia merender ulang halaman): pasang kembali kontainer yang sama
  if (em && em.map && em.lmEl && em.code === code) { box.innerHTML = ''; box.appendChild(em.lmEl); bindUI(); setTimeout(() => { try { em.map.invalidateSize(); } catch (e) {} }, 30); if (em.layer) { paint(); if (!em.timer && sinceNow() != null) start(); } return; }
  if (em?.timer) clearInterval(em.timer); if (em?.map) { try { em.map.remove(); } catch (e) {} }
  const els = (S.D?.elections || []); em = { code, level: 'adm1', year: els[0]?.year || null, map: null, layer: null, rows: [], timer: null, feats: [], lmEl: null };
  box.innerHTML = ''; const lmEl = document.createElement('div'); lmEl.className = 'cp-lm osm-dark'; lmEl.style.height = 'clamp(340px,56vh,560px)'; box.appendChild(lmEl); em.lmEl = lmEl;
  if (typeof L === 'undefined') { box.innerHTML = '<div class="sub">Peta tidak tersedia (Leaflet gagal dimuat).</div>'; return; }
  em.map = L.map(lmEl, { zoomControl: true, minZoom: 2, maxZoom: 12 }).setView([cty(code).lat, cty(code).lng], 5); L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap contributors', maxZoom: 19 }).addTo(em.map);
  bindUI(); load(); }

async function load() { const e = em; if (!e || !e.map) return; const banner = document.getElementById('emBanner'); if (banner) banner.innerHTML = `${ic('loader-circle', 'spin')} Memuat batas ${lvName(e.code, +e.level.slice(3) - 1).toLowerCase()}…`; refreshIcons();
  let gj; try { gj = await loadGeo(e.code, e.level); } catch (er) { if (banner) banner.textContent = `Batas wilayah tingkat ini tidak tersedia untuk negara ini (${er.message}). Coba tingkat lain.`; if (e.layer) { e.map.removeLayer(e.layer); e.layer = null; } return; } if (em !== e) return;
  e.gj = gj; e.names = gj.features.map((f, i) => f.properties?.shapeName || f.properties?.name || `Wilayah ${i + 1}`); if (e.layer) e.map.removeLayer(e.layer);
  const el = (S.D?.elections || []).find(x => +x.year === +e.year) || null; e.el = el; e.rows = el ? regional(e.code, el, e.names) : e.names.map(n => ({ name: n, inc: 50, turnout: 0, order: 0 }));
  e.layer = L.geoJSON(gj, { style: () => ({ color: '#0b1520', weight: 1, fillColor: '#3b4655', fillOpacity: .5 }), onEachFeature: (f, l) => { l.bindTooltip('', { sticky: true, className: 'cp-tt' }); } }).addTo(e.map); try { e.map.fitBounds(e.layer.getBounds(), { padding: [10, 10] }); } catch (er) {}
  start(); }
function sinceNow() { const e = em; if (!e || !e.el) return null; const latest = (S.D?.elections || [])[0]; if (e.replay) return (performance.now() - e.t0) / 1000; if (latest && +latest.year === +e.year && +e.year === +S.world.year && S.world.lastAdvance) { const s = (Date.now() - new Date(S.world.lastAdvance).getTime()) / 1000; if (s >= 0 && s < LIVE_SECS + 10) return s; } return null; }
function start() { const e = em; if (!e || !e.layer) return; if (e.timer) clearInterval(e.timer); paint(); const s = sinceNow(); if (s != null) e.timer = setInterval(() => { paint(); if (sinceNow() == null || (sinceNow() > LIVE_SECS + 5)) { clearInterval(e.timer); e.timer = null; e.replay = false; paint(true); } }, 1000); }
function paint(final) { const e = em; if (!e || !e.layer) return; const since = final ? null : sinceNow(), rows = e.rows, el = e.el; let i = 0, cw = 0, ci = 0, cn = 0, tot = 0;
  e.layer.eachLayer((l) => { const r = rows[i++]; if (!r) return; const f = counted(r, since); tot++; cn += f; if (f > 0) { cw += f; ci += f * r.inc; } const inc = r.inc >= 50, margin = Math.abs(r.inc - 50), a = .3 + .55 * f * clamp(margin / 22, .2, 1);
    l.setStyle({ fillColor: f <= 0 ? '#3b4655' : inc ? '#ffd470' : '#6fb7ff', fillOpacity: f <= 0 ? .45 : a, dashArray: f < 1 ? '4 4' : null, color: f < 1 ? '#ffffff' : '#0b1520', weight: f < 1 ? 1.5 : 1 });
    l.setTooltipContent(`<b>${esc(r.name)}</b><br>${el ? `Petahana ${fmt(r.inc, 1)}% · Penantang ${fmt(100 - r.inc, 1)}%<br>Partisipasi ${fmt(r.turnout, 1)}% · Suara masuk ${Math.round(f * 100)}%` : 'Belum ada pemilu'}`); });
  const live = since != null && since <= LIVE_SECS, lv = document.getElementById('emLive'); if (lv) lv.hidden = !live; const banner = document.getElementById('emBanner'), tally = document.getElementById('emTally');
  const pc = tot ? cn / tot : 1, pInc = cw ? ci / cw : 50;
  if (banner) banner.innerHTML = el ? (live ? `${ic('radio')} <b>Penghitungan suara LIVE</b> — ${Math.round(pc * 100)}% wilayah melapor` : `Hasil final pemilu ${e.year}: ${esc(el.result.winner === 'incumbent' ? 'petahana menang' : 'penantang menang')} (${fmt(el.result.share, 1)}% untuk petahana, partisipasi ${fmt(el.result.turnout, 1)}%).`) : 'Belum ada pemilu di negara ini. Majukan tahun untuk menggelar pemilu.';
  if (tally) tally.innerHTML = el ? `<div class="em-bar"><i style="width:${pInc}%;background:#ffd470"></i><i style="width:${100 - pInc}%;background:#6fb7ff"></i></div><div class="row between sub"><span>Petahana ${fmt(pInc, 1)}%</span><span>Penantang ${fmt(100 - pInc, 1)}%</span></div>` : '';
  refreshIcons(); const lists = document.getElementById('emLists'); if (lists && el) { const done = rows.filter(r => counted(r, since) >= 1), top = (arr) => arr.slice(0, 5).map(r => `<div class="row between sub"><span>${esc(r.name)}</span><b>${fmt(r.inc, 1)}%</b></div>`).join('') || '<div class="sub">—</div>';
    lists.innerHTML = `<div class="item"><b style="color:#ffd470">Basis petahana</b>${top([...done].sort((a, b) => b.inc - a.inc))}</div><div class="item"><b style="color:#6fb7ff">Basis penantang</b>${top([...done].sort((a, b) => a.inc - b.inc).map(r => ({ ...r, inc: 100 - r.inc })))}</div>`; } }
