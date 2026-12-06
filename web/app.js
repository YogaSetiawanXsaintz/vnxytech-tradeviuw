'use strict';
/* vnxytech · Analisa XAU/USD — data asli dari Binance (PAXG/USDT) atau Twelve Data (XAU/USD) */

const THEMES = {
  blue:   { label: 'Blue',   bg: '#030A1A', panel: '#0A1630', line: '#173062', text: '#E6F1FF', muted: '#8FA8CF', accent: '#2FD4FF', accent2: '#B26BFF', neon: true },
  green:  { label: 'Green',  bg: '#040B07', panel: '#0A1610', line: '#17392B', text: '#E6FFF3', muted: '#8FB8A6', accent: '#39FF88', accent2: '#2FD4FF', neon: true },
  pink:   { label: 'Pink',   bg: '#0D0510', panel: '#18091C', line: '#3D1845', text: '#FFEAF7', muted: '#C99CBC', accent: '#FF3EA5', accent2: '#FFC83D', neon: true },
  purple: { label: 'Purple', bg: '#08061A', panel: '#120E2B', line: '#2E2662', text: '#EEEAFF', muted: '#A99FD6', accent: '#B26BFF', accent2: '#2FD4FF', neon: true },
  gold:   { label: 'Gold',   bg: '#0C0A04', panel: '#18140A', line: '#3B3117', text: '#FFF6DD', muted: '#C2B28A', accent: '#FFC83D', accent2: '#FF8A3D', neon: true },
  white:  { label: 'White',  bg: '#F3F5FA', panel: '#FFFFFF', line: '#DCE2EE', text: '#0E1424', muted: '#525D75', accent: '#1F4FFF', accent2: '#B0007A', neon: false },
  dark:   { label: 'Dark',   bg: '#0A0A0C', panel: '#151518', line: '#2A2A31', text: '#EDEDF0', muted: '#9C9CA6', accent: '#E8E8EC', accent2: '#8A8AF0', neon: false }
};
const TFS = ['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1'];
const TFMS = { M1: 6e4, M5: 3e5, M15: 9e5, M30: 18e5, H1: 36e5, H4: 144e5, D1: 864e5 };
const BN_IV = { M1: '1m', M5: '5m', M15: '15m', M30: '30m', H1: '1h', H4: '4h', D1: '1d' };
const TD_IV = { M1: '1min', M5: '5min', M15: '15min', M30: '30min', H1: '1h', H4: '4h', D1: '1day' };
const SOURCES = {
  binance: { label: 'PAXG/USDT · Binance', short: 'PAXG/USDT', note: 'Token emas (1 PAXG = 1 troy ons emas), gratis tanpa daftar, update tiap 3 detik.', poll: 3000, matrixTtl: 6e4 },
  twelve:  { label: 'XAU/USD · Twelve Data', short: 'XAU/USD', note: 'Harga spot XAU/USD asli. Perlu API key gratis (800 kredit/hari), update tiap 3 menit.', poll: 18e4, matrixTtl: 36e5 }
};
const DEF_PER = { ma1: '20', ma2: '50', rsi: '14' };
const LIMIT = 500;

const ICON = (p, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const IC = {
  cursor: '<path d="M5 3l14 8-6 2-2 6z"/>',
  line: '<path d="M5 19L19 5"/><circle cx="5" cy="19" r="1.5"/><circle cx="19" cy="5" r="1.5"/>',
  pen: '<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/>',
  rect: '<rect x="4" y="6" width="16" height="12" rx="1"/>',
  long: '<path d="M4 20h16"/><path d="M12 16V5"/><path d="M7 10l5-5 5 5"/>',
  short: '<path d="M4 4h16"/><path d="M12 8v11"/><path d="M7 14l5 5 5-5"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', end: '<path d="M5 12h12"/><path d="M13 6l6 6-6 6"/><path d="M21 5v14"/>'
};
const TOOLS = [['cursor', 'Kursor / geser grafik'], ['line', 'Garis tren'], ['pen', 'Pen gambar bebas'], ['rect', 'Kotak'], ['long', 'Posisi Long'], ['short', 'Posisi Short'], ['undo', 'Urungkan'], ['trash', 'Hapus semua gambar']];
const HINT = { cursor: 'Geser grafik dengan jari · cubit untuk zoom · ketuk gambar untuk edit', line: 'Tarik untuk menggambar garis', pen: 'Tahan dan gambar bebas', rect: 'Tarik untuk menggambar kotak', long: 'Ketuk grafik untuk pasang posisi Long', short: 'Ketuk grafik untuk pasang posisi Short' };

/* ---------- state ---------- */
const saved = (() => { try { return JSON.parse(localStorage.getItem('vnxy2') || localStorage.getItem('vnxy') || '{}'); } catch (e) { return {}; } })();
const S = Object.assign({ theme: 'blue', tf: 'H1', ind: { ma20: true, ma50: true, smc: true, rsi: true }, per: { ...DEF_PER }, src: 'binance', tdKey: '', shapes: [] },
  saved, { tool: 'cursor', draft: null, sel: null, drag: null, pan: null, showSet: false, update: null, dlState: '' });
if (!THEMES[S.theme]) S.theme = 'blue';
if (!TFMS[S.tf]) S.tf = 'H1';
if (!SOURCES[S.src]) S.src = 'binance';
S.shapes = (S.shapes || []).filter(s => s && s.d === 2); // gambar versi lama (posisi layar) dibuang
const save = () => { try { localStorage.setItem('vnxy2', JSON.stringify({ theme: S.theme, tf: S.tf, ind: S.ind, per: S.per, src: S.src, tdKey: S.tdKey, shapes: S.shapes })); } catch (e) {} };

const V = { count: 80, off: 0, auto: true, yC: 0, yR: 1 };
const DATA = {};
const AND = window.Android || null;
const VERSION = AND && AND.getVersionName ? AND.getVersionName() : 'web';

/* ---------- util ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = v => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const clampInt = (v, a, b, d) => { const x = parseInt(v, 10); return isNaN(x) ? d : clamp(x, a, b); };
const per = () => ({ ma1: clampInt(S.per.ma1, 2, 200, 20), ma2: clampInt(S.per.ma2, 2, 200, 50), rsi: clampInt(S.per.rsi, 2, 50, 14) });
const pad2 = n => String(n).padStart(2, '0');
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
function fmtTime(t, tf) {
  const d = new Date(t), h = HARI[d.getDay()].slice(0, 3);
  if (tf === 'D1' || tf === 'H4') return h + ' ' + d.getDate() + ' ' + BULAN[d.getMonth()] + (tf === 'H4' ? ' ' + pad2(d.getHours()) + ':00' : '');
  return h + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}
const fmtDay = d => HARI[d.getDay()] + ', ' + d.getDate() + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear();
function fmtLeft(ms) {
  if (ms < 0) ms = 0; const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  return h ? h + ':' + pad2(m) + ':' + pad2(x) : pad2(m) + ':' + pad2(x);
}
function closeTime() { const d = DATA[S.tf]; if (!d || !d.c.length) return null; return d.c[d.c.length - 1].t + TFMS[S.tf]; }
function tick() {
  const now = new Date(), ct = closeTime(), left = ct ? fmtLeft(ct - now) : '--:--';
  const a = document.getElementById('clock'); if (a) a.textContent = fmtDay(now) + ' · ' + pad2(now.getHours()) + ':' + pad2(now.getMinutes()) + ':' + pad2(now.getSeconds());
  const b = document.getElementById('cdown'); if (b) b.textContent = left;
  const c = document.getElementById('cdown2'); if (c) c.textContent = left;
}
setInterval(tick, 1000);

/* ---------- jaringan ---------- */
let reqId = 0; const pendingReq = {};
window.vnxyHttp = (id, ok, body) => { const p = pendingReq[id]; if (!p) return; delete pendingReq[id]; ok ? p.res(body) : p.rej(new Error(body || 'Gagal terhubung')); };
function httpGet(url) {
  if (AND && AND.httpGet) return new Promise((res, rej) => { const id = 'r' + (++reqId); pendingReq[id] = { res, rej }; AND.httpGet(url, id); setTimeout(() => { if (pendingReq[id]) { delete pendingReq[id]; rej(new Error('Waktu habis')); } }, 25000); });
  return fetch(url).then(r => r.text());
}
const BN_HOSTS = ['https://data-api.binance.vision', 'https://api.binance.com', 'https://api1.binance.com'];
let bnHost = 0;
async function fetchBinance(tf, limit) {
  let lastErr;
  for (let k = 0; k < BN_HOSTS.length; k++) {
    const h = BN_HOSTS[(bnHost + k) % BN_HOSTS.length];
    try {
      const txt = await httpGet(`${h}/api/v3/klines?symbol=PAXGUSDT&interval=${BN_IV[tf]}&limit=${limit}`);
      const j = JSON.parse(txt);
      if (!Array.isArray(j)) throw new Error(j && j.msg ? j.msg : 'Respons tidak dikenal');
      bnHost = (bnHost + k) % BN_HOSTS.length;
      return j.map(r => ({ t: r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4] }));
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('Binance tidak bisa dihubungi');
}
async function fetchTwelve(tf, limit) {
  if (!S.tdKey) throw new Error('Isi API key Twelve Data di Pengaturan');
  const txt = await httpGet(`https://api.twelvedata.com/time_series?symbol=XAU/USD&interval=${TD_IV[tf]}&outputsize=${limit}&timezone=UTC&order=ASC&apikey=${encodeURIComponent(S.tdKey)}`);
  const j = JSON.parse(txt);
  if (j.status === 'error' || !j.values) throw new Error(j.message || 'Twelve Data menolak permintaan');
  return j.values.map(v => ({ t: Date.parse(v.datetime.length <= 10 ? v.datetime + 'T00:00:00Z' : v.datetime.replace(' ', 'T') + 'Z'), o: +v.open, h: +v.high, l: +v.low, c: +v.close }))
    .filter(x => !isNaN(x.t)).sort((a, b) => a.t - b.t);
}
const fetchCandles = (tf, limit) => S.src === 'twelve' ? fetchTwelve(tf, limit) : fetchBinance(tf, limit);

async function load(tf, small) {
  const d = DATA[tf] || (DATA[tf] = { c: [], ver: 0, err: null, at: 0, src: S.src });
  const src = S.src;
  try {
    const useSmall = small && d.c.length > 50 && d.src === src;
    const rows = await fetchCandles(tf, useSmall ? 3 : LIMIT);
    if (src !== S.src) return;
    if (useSmall) {
      rows.forEach(r => { const L = d.c.length; let j = L - 1; while (j >= 0 && d.c[j].t > r.t) j--;
        if (j >= 0 && d.c[j].t === r.t) d.c[j] = r; else if (j === L - 1) d.c.push(r); });
      if (d.c.length > LIMIT + 200) d.c.splice(0, d.c.length - LIMIT);
    } else d.c = rows;
    d.src = src; d.err = null; d.at = Date.now(); d.ver++;
  } catch (e) { d.err = e.message || String(e); d.ver++; }
  onData(tf);
}
let pollT = null, matrixBusy = false;
function schedule() {
  clearTimeout(pollT);
  if (document.hidden) return;
  pollT = setTimeout(async () => { await load(S.tf, true); refreshMatrix(); schedule(); }, SOURCES[S.src].poll);
}
async function refreshMatrix() {
  if (matrixBusy) return; matrixBusy = true;
  try { for (const tf of TFS) { const d = DATA[tf]; if (tf !== S.tf && (!d || d.src !== S.src || Date.now() - d.at > SOURCES[S.src].matrixTtl)) await load(tf, false); } }
  finally { matrixBusy = false; }
}
function restartData() { Object.keys(DATA).forEach(k => delete DATA[k]); V.off = 0; V.auto = true; render(); load(S.tf, false).then(() => { refreshMatrix(); schedule(); }); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) { load(S.tf, true); schedule(); } else clearTimeout(pollT); });

let renderPending = false;
const busy = () => !!(S.drag || S.draft || S.pan || pinch);
const typing = () => { const a = document.activeElement; return a && a.tagName === 'INPUT'; };
function onData(tf) {
  if (busy()) { renderPending = true; return; }
  if (typing()) { if (tf === S.tf) { renderChart(); renderDraw(); } return; }
  render();
}

/* ---------- indikator ---------- */
const ema = (a, k) => { const m = 2 / (k + 1), o = [a[0]]; for (let i = 1; i < a.length; i++) o.push(a[i] * m + o[i - 1] * (1 - m)); return o; };
function smaA(c, k) { const o = new Array(c.length).fill(null); let s = 0; for (let i = 0; i < c.length; i++) { s += c[i]; if (i >= k) s -= c[i - k]; if (i >= k - 1) o[i] = s / k; } return o; }
function rsiA(c, k) {
  const o = [null]; let g = 0, l = 0;
  for (let i = 1; i < c.length; i++) {
    const d = c[i] - c[i - 1], u = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= k) { g += u / k; l += dn / k; o.push(i < k ? null : 100 - 100 / (1 + g / (l || 1e-9))); }
    else { g = (g * (k - 1) + u) / k; l = (l * (k - 1) + dn) / k; o.push(100 - 100 / (1 + g / (l || 1e-9))); }
  }
  return o;
}
function smcEvents(v) {
  const K = 3; let sH = null, sL = null, dir = 0; const ev = [];
  const isH = i => { for (let j = i - K; j <= i + K; j++) if (v[j].h > v[i].h) return false; return true; };
  const isL = i => { for (let j = i - K; j <= i + K; j++) if (v[j].l < v[i].l) return false; return true; };
  for (let i = 0; i < v.length; i++) {
    const s0 = i - K;
    if (s0 >= K) { if (isH(s0)) sH = { i: s0, p: v[s0].h, used: false }; if (isL(s0)) sL = { i: s0, p: v[s0].l, used: false }; }
    if (sH && !sH.used && v[i].c > sH.p) { ev.push({ t: dir === 1 ? 'BOS' : 'CHoCH', d: 1, a: sH.i, b: i, p: sH.p }); sH.used = true; dir = 1; }
    if (sL && !sL.used && v[i].c < sL.p) { ev.push({ t: dir === -1 ? 'BOS' : 'CHoCH', d: -1, a: sL.i, b: i, p: sL.p }); sL.used = true; dir = -1; }
  }
  return ev;
}
function analyse(all, P, name) {
  const c = all.map(x => x.c), n = c.length, last = c[n - 1];
  const m1 = smaA(c, P.ma1), m2 = smaA(c, P.ma2), r = rsiA(c, P.rsi), bbmA = smaA(c, 20), bbm = bbmA[n - 1];
  const w = c.slice(-20), sd = Math.sqrt(w.reduce((a, b) => a + (b - bbm) ** 2, 0) / 20) || 1e-9, bpos = (last - (bbm - 2 * sd)) / (4 * sd) * 100;
  const e12 = ema(c, 12), e26 = ema(c, 26), macd = c.map((_, i) => e12[i] - e26[i]), hist = macd[n - 1] - ema(macd, 9)[n - 1];
  const M1 = m1[n - 1], M2 = m2[n - 1], R = r[n - 1];
  const sigs = [
    M1 == null || M2 == null ? 'Netral' : last > M1 && M1 > M2 ? 'Beli' : last < M1 && M1 < M2 ? 'Jual' : 'Netral',
    R == null ? 'Netral' : R < 30 ? 'Beli' : R > 70 ? 'Jual' : 'Netral',
    bpos < 10 ? 'Beli' : bpos > 90 ? 'Jual' : 'Netral',
    hist > 0 ? 'Beli' : 'Jual'];
  const score = sigs.reduce((a, x) => a + (x === 'Beli' ? 1 : x === 'Jual' ? -1 : 0), 0);
  return { name, all, c, n, m1, m2, r, last, M1, M2, R, bpos, hist, sigs, score, verdict: score >= 2 ? 'Beli' : score <= -2 ? 'Jual' : 'Netral', smc: smcEvents(all) };
}
function getA(tf) {
  const d = DATA[tf]; if (!d || d.c.length < 30) return null;
  const P = per(), key = d.ver + '|' + P.ma1 + '|' + P.ma2 + '|' + P.rsi;
  if (d.akey !== key) { d.A = analyse(d.c, P, tf); d.akey = key; }
  return d.A;
}

/* ---------- tema ---------- */
let C = null;
function colors() {
  const th = THEMES[S.theme], light = S.theme === 'white';
  return { th, light, UP: light ? '#0B8457' : '#34D399', DN: light ? '#C62848' : '#FF5C7A', NEU: th.muted, COLS: [th.accent, th.accent2, light ? '#0B8457' : '#34D399', light ? '#C62848' : '#FF5C7A'] };
}
function applyTheme() {
  C = colors();
  const { th, light } = C, r = document.documentElement.style;
  const vars = { bg: th.bg, panel: th.panel, line: th.line, text: th.text, muted: th.muted, acc: th.accent, acc2: th.accent2,
    accA: th.accent + '26', accB: th.accent + '77', accC: th.accent + '14', sunk: light ? '#F3F5FA' : th.bg, up: C.UP, dn: C.DN,
    onAcc: light ? '#FFFFFF' : (S.theme === 'dark' ? '#0A0A0C' : th.bg) };
  Object.keys(vars).forEach(k => r.setProperty('--' + k, vars[k]));
  document.documentElement.classList.toggle('neon', th.neon);
  const mc = document.querySelector('meta[name=theme-color]'); if (mc) mc.content = th.bg;
  if (AND && AND.setBarColor) try { AND.setBarColor(th.bg, light); } catch (e) {}
}

/* ---------- render utama ---------- */
const badge = (lab, big) => { const c = lab === 'Beli' ? C.UP : lab === 'Jual' ? C.DN : C.NEU; return `<span class="bdg" style="color:${c};border-color:${c}${big ? ';font-size:13px' : ''}">${lab}</span>`; };
const tag = (t, c) => `<span class="tag" style="color:${c};border-color:${c}">${t}</span>`;

function render() {
  renderPending = false;
  applyTheme();
  const { th, UP, DN, NEU } = C, glowOn = th.neon, P = per(), L1 = 'MA ' + P.ma1, L2 = 'MA ' + P.ma2, LR = 'RSI ' + P.rsi;
  const A = getA(S.tf), d = DATA[S.tf], src = SOURCES[S.src];
  const status = d && d.err ? `<span style="color:${DN}">● ${esc(d.err)}</span>` : d && d.at ? `<span style="color:${UP}">●</span> Live · ${new Date(d.at).toLocaleTimeString('id-ID')}` : 'Memuat data…';

  let priceHtml = '<span class="price mono">—</span>', side = '<section class="panel"><div class="muted">Menunggu data…</div></section>', matrix = '', pivotsHtml = '';
  if (A) {
    const n = A.n, last = A.last, prev = A.c[Math.max(0, n - 25)], ch = last - prev;
    const atr = A.all.slice(-14).reduce((a, x) => a + (x.h - x.l), 0) / 14;
    const w24 = A.all.slice(-24), H = Math.max(...w24.map(x => x.h)), L = Math.min(...w24.map(x => x.l)), PV = (H + L + last) / 3;
    const trend = A.sigs[0].toUpperCase(), tCol = trend === 'BELI' ? UP : trend === 'JUAL' ? DN : NEU;
    priceHtml = `<span class="price mono">${fmt(last)}</span><span class="mono" style="font-size:14px;color:${ch >= 0 ? UP : DN}">${(ch >= 0 ? '+' : '') + fmt(ch)} (${(ch / prev * 100).toFixed(2)}%)</span><span class="muted s11">vs 24 candle lalu</span>`;
    const ma = (v, nm) => v == null ? [nm, '—', tag('Data kurang', NEU)] : [nm, fmt(v), last > v ? tag('Harga di atas', UP) : tag('Harga di bawah', DN)];
    const inds = [ma(A.M1, L1), ma(A.M2, L2),
      [LR, A.R == null ? '—' : A.R.toFixed(1), A.R == null ? tag('Data kurang', NEU) : A.R > 70 ? tag('Jenuh beli', DN) : A.R < 30 ? tag('Jenuh jual', UP) : tag('Normal', NEU)],
      ['ATR 14', fmt(atr), tag('Volatilitas', NEU)], ['High 24', fmt(H), tag('Tertinggi', NEU)], ['Low 24', fmt(L), tag('Terendah', NEU)]]
      .map(([nm, v, t]) => `<div class="li"><span class="muted">${nm}</span><span style="display:flex;gap:8px;align-items:center"><span class="mono">${v}</span>${t}</span></div>`).join('');
    side = `<section class="panel"><div class="muted s12">RINGKASAN SINYAL · ${S.tf}</div>
      <div class="sig" style="color:${tCol}${glowOn ? ';text-shadow:0 0 14px ' + tCol : ''}">${trend}</div>
      <p class="note">Harga ${A.M1 != null && last > A.M1 ? 'di atas' : 'di bawah'} ${L1}, ${L1} ${A.M1 > A.M2 ? 'di atas' : 'di bawah'} ${L2}, ${LR} ${A.R == null ? '—' : A.R.toFixed(1)}. Bukan saran investasi.</p></section>
      <section class="panel"><h2 style="margin-bottom:8px">Indikator</h2>${inds}</section>`;
    pivotsHtml = `<section class="panel"><h2>Level pivot (${S.tf}, 24 candle terakhir)</h2><div class="piv">${[['S2', PV - (H - L), UP], ['S1', 2 * PV - H, UP], ['Pivot', PV, th.text], ['R1', 2 * PV - L, DN], ['R2', PV + (H - L), DN]]
      .map(([nm, v, c]) => `<div class="cell"><div class="muted s12">${nm}</div><div class="mono" style="font-size:15px;font-weight:600;color:${c};margin-top:4px">${fmt(v)}</div></div>`).join('')}</div></section>`;
  }
  const mtf = TFS.map(tf => getA(tf));
  const ready = mtf.filter(Boolean), total = ready.reduce((a, x) => a + x.score, 0), totalLabel = total >= 5 ? 'Beli' : total <= -5 ? 'Jual' : 'Netral';
  const rowsDef = [['Tren ' + L1 + '/' + P.ma2, 'Harga vs ' + L1 + ' vs ' + L2, x => x.M1 == null ? '—' : fmt(x.M1)], [LR, '&lt;30 beli · &gt;70 jual', x => x.R == null ? '—' : x.R.toFixed(1)],
    ['Bollinger (20, 2)', 'Posisi harga di pita', x => x.bpos.toFixed(0) + '%'], ['MACD (12, 26, 9)', 'Histogram positif/negatif', x => x.hist.toFixed(2)]];
  const cellOf = (x, f) => x ? f(x) : '<span class="muted s12">memuat…</span>';
  const rows = rowsDef.map(([nm, rule, f], k) => `<tr><td><div style="font-weight:600">${nm}</div><div class="muted s12">${rule}</div></td>${mtf.map(x => `<td>${cellOf(x, a => badge(a.sigs[k]) + `<div class="muted s11" style="margin-top:4px">${f(a)}</div>`)}</td>`).join('')}</tr>`).join('')
    + `<tr><td><div style="font-weight:600">Kesimpulan</div><div class="muted s12">Skor dari 4 indikator</div></td>${mtf.map(x => `<td>${cellOf(x, a => badge(a.verdict, true) + `<div class="muted s11" style="margin-top:4px">Skor ${a.score > 0 ? '+' : ''}${a.score}</div>`)}</td>`).join('')}</tr>`;
  const alerts = [];
  ready.forEach(x => {
    if (x.R > 70) alerts.push(['RSI di atas 70 (' + x.R.toFixed(1) + ')', x.name, DN]);
    if (x.R != null && x.R < 30) alerts.push(['RSI di bawah 30 (' + x.R.toFixed(1) + ')', x.name, UP]);
    if (x.bpos > 90) alerts.push(['Harga menyentuh pita atas Bollinger', x.name, DN]);
    if (x.bpos < 10) alerts.push(['Harga menyentuh pita bawah Bollinger', x.name, UP]);
    const ev = x.smc[x.smc.length - 1]; if (ev && ev.b >= x.n - 3) alerts.push([ev.t + (ev.d > 0 ? ' naik' : ' turun') + ' baru terbentuk', x.name, ev.d > 0 ? UP : DN]);
  });
  ready.forEach(x => alerts.push(['Kesimpulan ' + x.verdict.toLowerCase(), x.name, x.verdict === 'Beli' ? UP : x.verdict === 'Jual' ? DN : NEU]));
  matrix = `<div class="row">
  <section class="grow panel">
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px"><h2>Tabel sinyal multi-timeframe</h2>
      <span style="display:flex;align-items:center;gap:8px"><span class="muted s12">Skor gabungan</span>${badge(totalLabel)}<span class="mono" style="font-size:13px">${total > 0 ? '+' : ''}${total} / ${ready.length * 4}</span></span></div>
    <div class="tbl"><table><thead><tr><th>Indikator</th>${TFS.map(tf => `<th>${tf}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>
  </section>
  <aside class="side panel" style="gap:0"><h2 style="margin-bottom:8px">Peringatan aktif</h2>
    ${alerts.slice(0, 7).map(([t, f, c]) => `<div class="li" style="justify-content:flex-start"><span class="dot" style="background:${c};margin-top:4px;align-self:flex-start${glowOn ? ';box-shadow:0 0 6px ' + c : ''}"></span><div><div style="font-size:14px">${t}</div><div class="muted s12">Timeframe ${f}</div></div></div>`).join('') || '<div class="muted s12">Memuat…</div>'}
  </aside></div>`;

  const anyOn = S.ind.ma20 || S.ind.ma50 || S.ind.smc || S.ind.rsi;
  const indBtns = [['ma20', L1, th.accent, '50%'], ['ma50', L2, th.accent2, '50%'], ['smc', 'CHoCH / BOS', UP, '2px'], ['rsi', LR, th.accent, '2px']]
    .map(([k, lab, c, rad]) => `<button type="button" class="chip ${S.ind[k] ? 'on' : 'off'}" data-act="ind" data-k="${k}" aria-pressed="${S.ind[k]}"><span class="dot" style="border-radius:${rad};background:${S.ind[k] ? c : 'transparent'};border:1px solid ${c}"></span>${lab}</button>`).join('');
  const setPanel = S.showSet ? `<div class="setp">
    <div style="flex-basis:100%;font-weight:700;font-size:13px">Periode indikator</div>
    ${[['ma1', 'MA cepat', 2, 200], ['ma2', 'MA lambat', 2, 200], ['rsi', 'RSI', 2, 50]].map(([k, lab, a, b]) =>
      `<label>${lab}<input type="number" inputmode="numeric" min="${a}" max="${b}" step="1" value="${esc(S.per[k])}" data-per="${k}"></label>`).join('')}
    <button type="button" class="btn" data-act="resetPer">Kembalikan default</button>
    <div style="flex-basis:100%;font-weight:700;font-size:13px;margin-top:6px">Sumber data</div>
    <div style="display:flex;flex-wrap:wrap;gap:6px">${Object.keys(SOURCES).map(k => `<button type="button" class="chip ${S.src === k ? 'on' : ''}" data-act="src" data-k="${k}" aria-pressed="${S.src === k}">${SOURCES[k].label}</button>`).join('')}</div>
    <div class="muted s12" style="flex-basis:100%">${src.note}</div>
    ${S.src === 'twelve' ? `<label style="flex:1 1 240px">API key Twelve Data<input type="text" autocomplete="off" spellcheck="false" style="width:100%" value="${esc(S.tdKey)}" data-key="td" placeholder="tempel API key di sini"></label>
      <button type="button" class="btn" data-act="saveKey">Simpan &amp; muat</button>
      <button type="button" class="btn" data-act="openUrl" data-k="https://twelvedata.com/register">Daftar gratis</button>` : ''}
  </div>` : '';

  $('#app').innerHTML = `<div class="wrap">
<header class="top">
  <div class="brand"><img class="logo" src="logo.png" alt="Logo vnxytech" width="60" height="60"><div><h1>vnxytech</h1><div class="muted s12">nxy · Analisa ${src.short}</div></div></div>
  <div class="themes" role="group" aria-label="Tema warna">${Object.keys(THEMES).map(k => `<button type="button" class="chip ${k === S.theme ? 'on' : ''}" data-act="theme" data-k="${k}" aria-pressed="${k === S.theme}"><span class="dot" style="background:${THEMES[k].accent};border:1px solid ${k === 'white' ? '#9AA3B5' : THEMES[k].accent}${THEMES[k].neon ? ';box-shadow:0 0 8px ' + THEMES[k].accent : ''}"></span>${THEMES[k].label}</button>`).join('')}</div>
</header>
<section class="panel hero"><div class="motto">One step to the next step.</div><div class="pill">${src.label} · ${status}</div></section>
<div class="row">
<main class="grow panel">
  <div class="pricebar">
    <div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap">${priceHtml}</div>
    <div class="tfs">${TFS.map(t => `<button type="button" class="tf ${t === S.tf ? 'on' : ''}" data-act="tf" data-k="${t}">${t}</button>`).join('')}</div>
  </div>
  <div class="legend">
    <button type="button" class="chip on" data-act="indAll" aria-pressed="${!anyOn}">${ICON(IC.eye, 16)}${anyOn ? 'Sembunyikan indikator' : 'Tampilkan indikator'}</button>
    ${indBtns}
    <button type="button" class="chip ${S.showSet ? 'on' : ''}" data-act="toggleSet" aria-expanded="${S.showSet}">${ICON(IC.gear, 16)}Pengaturan</button>
  </div>
  ${setPanel}
  <div class="toolbar">
    <div class="tools" role="toolbar" aria-label="Alat gambar">${TOOLS.map(([k, lab]) => `<button type="button" class="tool ${S.tool === k ? 'on' : ''}" data-act="tool" data-k="${k}" aria-label="${lab}" title="${lab}">${ICON(IC[k])}</button>`).join('')}</div>
    <div class="zoom"><button type="button" class="tool" data-act="zoom" data-k="out" aria-label="Perkecil" title="Perkecil">${ICON(IC.minus)}</button><button type="button" class="tool" data-act="zoom" data-k="in" aria-label="Perbesar" title="Perbesar">${ICON(IC.plus)}</button><button type="button" class="tool ${V.auto ? 'on' : ''}" data-act="zoom" data-k="auto" aria-label="Skala harga otomatis" title="Skala harga otomatis" style="font-weight:800;font-size:13px">A</button><button type="button" class="tool" data-act="zoom" data-k="end" aria-label="Ke candle terbaru" title="Ke candle terbaru">${ICON(IC.end)}</button></div>
  </div>
  <div class="clockrow"><span id="clock" class="mono"></span><span>Candle ${S.tf} tutup dalam <b id="cdown2" class="mono">--:--</b></span></div>
  <div id="selwrap" class="selwrap"></div>
  <div class="chartrow">
    <div class="chart" id="chart">
      <div id="cbody" class="layer"></div>
      <div id="draw"></div>
      <div class="ov" id="ov" role="application" aria-label="Grafik: geser untuk melihat candle lama" style="cursor:${S.tool === 'cursor' ? 'grab' : 'crosshair'}"></div>
    </div>
    <div class="axis" id="axis" title="Geser naik-turun untuk mengatur skala harga · ketuk dua kali untuk otomatis"></div>
  </div>
  <div class="tlab" id="tlab"></div>
  <div id="rsiwrap"></div>
</main>
<aside class="side">${side}</aside>
</div>
${matrix}
${pivotsHtml}
<footer><span>© vnxytech · nxy · One step to the next step</span>
  <span style="display:flex;align-items:center;gap:8px">Versi ${VERSION}${AND ? ' <button type="button" class="btn" data-act="checkUpdate">Cek update</button>' : ''}</span></footer>
</div>`;
  renderChart();
  renderDraw();
  renderUpd();
  tick();
}

/* ---------- grafik (dipanggil juga saat geser/zoom) ---------- */
let G = null; // pemetaan layar aktif
function renderChart() {
  const body = $('#cbody'); if (!body) return;
  const A = getA(S.tf), d = DATA[S.tf];
  if (!A) {
    G = null;
    body.innerHTML = `<div class="msg">${d && d.err ? 'Gagal memuat data: ' + esc(d.err) + '<br><button type="button" class="btn" data-act="retry" style="margin-top:10px">Coba lagi</button>' : 'Memuat candle ' + SOURCES[S.src].short + ' ' + S.tf + '…'}</div>`;
    $('#axis').innerHTML = ''; $('#tlab').innerHTML = ''; $('#rsiwrap').innerHTML = '';
    return;
  }
  const { th, UP, DN } = C, all = A.all, n = A.n, tfms = TFMS[S.tf];
  V.count = clamp(V.count, 15, Math.min(400, n));
  V.off = clamp(V.off, -Math.floor(V.count * 0.5), n - 10);
  const startF = n - V.off - V.count, i0 = Math.max(0, Math.floor(startF) - 1), i1 = Math.min(n - 1, Math.ceil(startF + V.count) + 1);
  let hi = -Infinity, lo = Infinity;
  for (let i = Math.max(0, Math.ceil(startF - 0.5)); i <= Math.min(n - 1, Math.floor(startF + V.count - 0.5)); i++) { hi = Math.max(hi, all[i].h); lo = Math.min(lo, all[i].l); }
  if (!isFinite(hi)) { hi = all[n - 1].h; lo = all[n - 1].l; }
  const padv = (hi - lo) * 0.08 || 1; hi += padv; lo -= padv;
  if (V.auto) { V.yC = (hi + lo) / 2; V.yR = hi - lo; } else { hi = V.yC + V.yR / 2; lo = V.yC - V.yR / 2; }
  const rg = hi - lo;
  const xI = i => (i - startF + 0.5) / V.count * 100, yP = p => (hi - p) / rg * 100;
  const idxOf = t => {
    if (t <= all[0].t) return (t - all[0].t) / tfms;
    if (t >= all[n - 1].t) return n - 1 + (t - all[n - 1].t) / tfms;
    let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (all[m].t <= t) a = m; else b = m; }
    return a + (t - all[a].t) / (all[b].t - all[a].t);
  };
  const timeOf = x => {
    if (x <= 0) return all[0].t + x * tfms;
    if (x >= n - 1) return all[n - 1].t + (x - n + 1) * tfms;
    const a = Math.floor(x); return all[a].t + (x - a) * (all[a + 1].t - all[a].t);
  };
  G = { hi, lo, rg, startF, count: V.count, xI, yP, xT: t => xI(idxOf(t)), tX: x => timeOf(x / 100 * V.count + startF - 0.5), pY: y => hi - y / 100 * rg };

  const bw = Math.max(0.15, 100 / V.count * 0.68), glow = th.neon && V.count <= 120;
  let h = '';
  for (let i = i0; i <= i1; i++) {
    const c = all[i], col = c.c >= c.o ? UP : DN, x = xI(i);
    h += `<i class="wk" style="left:${x}%;top:${yP(c.h)}%;height:${yP(c.l) - yP(c.h)}%;background:${col}"></i><b class="bd" style="left:${x - bw / 2}%;width:${bw}%;top:${yP(Math.max(c.o, c.c))}%;height:${Math.max(0.35, Math.abs(yP(c.o) - yP(c.c)))}%;background:${col}${glow ? ';box-shadow:0 0 6px ' + col + '66' : ''}"></b>`;
  }
  const pl = arr => { let s = ''; for (let i = i0; i <= i1; i++) if (arr[i] != null) s += (xI(i) * 10).toFixed(1) + ',' + yP(arr[i]).toFixed(2) + ' '; return s; };
  h += `<svg class="layer" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
    ${S.ind.ma20 ? `<polyline points="${pl(A.m1)}" fill="none" stroke="${th.accent}" stroke-width="1.8" vector-effect="non-scaling-stroke"/>` : ''}
    ${S.ind.ma50 ? `<polyline points="${pl(A.m2)}" fill="none" stroke="${th.accent2}" stroke-width="1.6" vector-effect="non-scaling-stroke"/>` : ''}</svg>`;
  if (S.ind.smc) A.smc.forEach(e => { if (e.b < i0 || e.a > i1) return; const c = e.d > 0 ? UP : DN;
    h += `<div class="smc" style="left:${xI(e.a)}%;width:${xI(e.b) - xI(e.a)}%;top:${yP(e.p)}%;border-top:1px dashed ${c}"><span style="color:${c};transform:${e.d > 0 ? 'translate(-50%,-115%)' : 'translate(-50%,15%)'}">${e.t}</span></div>`; });
  const last = all[n - 1], lcol = last.c >= last.o ? UP : DN, ly = yP(last.c);
  h += `<div class="lastln" style="top:${ly}%;border-top-color:${lcol}"></div>`;
  body.innerHTML = h;

  let ax = '';
  for (let k = 0; k <= 5; k++) { const y = 4 + k * 18.4; ax += `<span class="tk mono" style="top:${y}%">${fmt(G.pY(y))}</span>`; }
  const lt = clamp(ly, 0, 100);
  ax += `<span class="tk lastp mono" style="top:${lt}%;background:${lcol};color:${C.light ? '#fff' : '#05070C'}">${fmt(last.c)}<br><span id="cdown">${fmtLeft(last.t + tfms - Date.now())}</span></span>`;
  $('#axis').innerHTML = ax;
  let tl = ''; for (let k = 0; k < 5; k++) { const x = 8 + k * 21; tl += `<span style="left:${x}%">${fmtTime(G.tX(x), S.tf)}</span>`; }
  $('#tlab').innerHTML = tl;

  if (S.ind.rsi) {
    const P = per(), rv = A.r[n - 1];
    let pts = ''; for (let i = i0; i <= i1; i++) if (A.r[i] != null) pts += (xI(i) * 10).toFixed(1) + ',' + (100 - A.r[i]).toFixed(2) + ' ';
    $('#rsiwrap').innerHTML = `<div style="margin-top:10px" class="muted s12">RSI ${P.rsi} · ${rv == null ? '—' : rv.toFixed(1)}</div>
      <div class="rsi"><div class="hl" style="top:30%;border-color:${DN}88"></div><div class="hl" style="top:70%;border-color:${UP}88"></div>
      <svg class="layer" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${th.accent}" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg></div>`;
  } else $('#rsiwrap').innerHTML = '';
}

/* ---------- gambar (disimpan dalam waktu & harga) ---------- */
const W0 = () => (window.innerWidth < 640 ? 40 : 24);
function scr(s) {
  if (s.pts) return { ...s, pts: s.pts.map(([t, p]) => [G.xT(t), G.yP(p)]) };
  const x = G.xT(s.t0); return { type: s.type, c: s.c, x, w: G.xT(s.t1) - x, y: G.yP(s.en), tp: G.yP(s.tp), sl: G.yP(s.sl) };
}
function dat(q) {
  if (q.pts) return { type: q.type, c: q.c || 0, d: 2, pts: q.pts.map(([x, y]) => [G.tX(x), G.pY(y)]) };
  return { type: q.type, c: q.c || 0, d: 2, t0: G.tX(q.x), t1: G.tX(q.x + q.w), en: G.pY(q.y), tp: G.pY(q.tp), sl: G.pY(q.sl) };
}
function renderDraw() {
  const el = $('#draw'); if (!el) return;
  const sw = $('#selwrap');
  if (!G) { el.innerHTML = ''; if (sw) sw.innerHTML = `<span class="muted s12">${HINT[S.tool]}</span>`; return; }
  const { UP, DN, COLS, light } = C, sel = S.sel;
  const SS = S.shapes.map(scr);
  let svg = '', html = '', bar = '';
  [...SS, ...(S.draft ? [S.draft] : [])].forEach((s, i) => {
    if (!s.pts) return;
    const P = s.type === 'rect' ? [s.pts[0], [s.pts[1][0], s.pts[0][1]], s.pts[1], [s.pts[0][0], s.pts[1][1]], s.pts[0]] : s.pts;
    const col = COLS[s.c || 0];
    svg += `<polyline points="${P.map(q => q[0].toFixed(2) + ',' + q[1].toFixed(2)).join(' ')}" fill="${s.type === 'rect' ? col + '1F' : 'none'}" stroke="${col}" stroke-width="${(s.type === 'pen' ? 2.5 : 2) + (i === sel ? 1.5 : 0)}" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
  });
  const pc = v => (v >= 0 ? '+' : '') + v.toFixed(2) + '%';
  S.shapes.forEach((o, i) => {
    if (o.pts) return;
    const s = SS[i], lg = o.type === 'long', on = sel === i, rr = Math.abs(o.tp - o.en) / Math.max(1e-9, Math.abs(o.sl - o.en));
    const box = (a, b, c, t) => `<div class="pos" style="left:${s.x}%;width:${s.w}%;top:${Math.min(a, b)}%;height:${Math.abs(b - a)}%;background:${c}${on ? '40' : '2A'};border:1px solid ${c}${on ? 'FF' : '99'}">${t}</div>`;
    html += box(s.y, s.tp, UP, 'Target ' + fmt(o.tp) + ' (' + pc((o.tp - o.en) / o.en * 100) + ')') + box(s.y, s.sl, DN, 'Stop ' + fmt(o.sl) + ' (' + pc((o.sl - o.en) / o.en * 100) + ')')
      + `<div class="entry" style="left:${s.x}%;width:${s.w}%;top:${s.y}%"><span style="background:${lg ? UP : DN};color:${light ? '#FFFFFF' : '#05070C'}">${lg ? 'Long' : 'Short'} @ ${fmt(o.en)} · R:R ${rr.toFixed(2)}</span></div>`;
  });
  const ss = sel != null ? SS[sel] : null;
  if (ss) {
    const hs = (x, y) => { html += `<div class="hdl" style="left:${x}%;top:${y}%"></div>`; };
    if (ss.type === 'rect') { const [a, b] = ss.pts; [a, b, [a[0], b[1]], [b[0], a[1]]].forEach(q => hs(q[0], q[1])); }
    else if (ss.pts) { hs(ss.pts[0][0], ss.pts[0][1]); const L = ss.pts[ss.pts.length - 1]; hs(L[0], L[1]); }
    else { hs(ss.x, ss.tp); hs(ss.x, ss.sl); hs(ss.x, ss.y); hs(ss.x + ss.w, (ss.tp + ss.sl) / 2); }
    const label = { line: 'Garis', pen: 'Pen', rect: 'Kotak', long: 'Long', short: 'Short' }[ss.type];
    bar = `<div class="selbar"><b>${label}</b>`
      + (ss.pts ? COLS.map((c, k) => `<button type="button" class="sw ${(ss.c || 0) === k ? 'on' : ''}" style="background:${c}" data-act="color" data-k="${k}" aria-label="Warna ${k + 1}"></button>`).join('') : `<button type="button" class="btn" data-act="flip">Balik arah</button>`)
      + `<button type="button" class="btn del" data-act="delSel" aria-label="Hapus gambar ini">${ICON(IC.trash, 16)}Hapus</button></div>`;
  }
  el.innerHTML = `<svg class="layer" style="z-index:2" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${svg}</svg>` + html;
  if (sw) sw.innerHTML = bar || `<span class="muted s12">${HINT[S.tool]}</span>`;
}

function ptOf(e) { const r = $('#ov').getBoundingClientRect(); return { r, p: [(e.clientX - r.left) / r.width * 100, clamp((e.clientY - r.top) / r.height * 100, 0, 100)] }; }
function hit(p, r, SS) {
  const tx = 12 / r.width * 100, ty = 12 / r.height * 100;
  const near = (a, b) => Math.abs(a[0] - b[0]) < tx && Math.abs(a[1] - b[1]) < ty;
  const segD = (q, a, b) => { const kx = r.width / 100, ky = r.height / 100, ax = a[0] * kx, ay = a[1] * ky, dx = b[0] * kx - ax, dy = b[1] * ky - ay, px = q[0] * kx, py = q[1] * ky;
    const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(px - ax - t * dx, py - ay - t * dy); };
  const order = SS.map((_, i) => i).reverse();
  if (S.sel != null && S.sel < SS.length) { order.splice(order.indexOf(S.sel), 1); order.unshift(S.sel); }
  for (const i of order) {
    const s = SS[i];
    if (s.type === 'line') { if (near(p, s.pts[0])) return { i, part: 'p0' }; if (near(p, s.pts[1])) return { i, part: 'p1' }; if (segD(p, s.pts[0], s.pts[1]) < 10) return { i, part: 'move' }; }
    else if (s.type === 'rect') { const [a, b] = s.pts, cs = [a, b, [a[0], b[1]], [b[0], a[1]]];
      for (let k = 0; k < 4; k++) if (near(p, cs[k])) return { i, part: 'c' + k };
      if (p[0] > Math.min(a[0], b[0]) - tx && p[0] < Math.max(a[0], b[0]) + tx && p[1] > Math.min(a[1], b[1]) - ty && p[1] < Math.max(a[1], b[1]) + ty) return { i, part: 'move' }; }
    else if (s.type === 'pen') { for (let k = 1; k < s.pts.length; k++) if (segD(p, s.pts[k - 1], s.pts[k]) < 10) return { i, part: 'move' }; }
    else { const top = Math.min(s.tp, s.sl), bot = Math.max(s.tp, s.sl);
      if (p[0] < s.x - tx || p[0] > s.x + s.w + tx) continue;
      if (Math.abs(p[1] - s.tp) < ty) return { i, part: 'tp' };
      if (Math.abs(p[1] - s.sl) < ty) return { i, part: 'sl' };
      if (Math.abs(p[1] - s.y) < ty) return { i, part: 'entry' };
      if (Math.abs(p[0] - (s.x + s.w)) < tx && p[1] > top && p[1] < bot) return { i, part: 'width' };
      if (p[1] > top && p[1] < bot) return { i, part: 'move' }; }
  }
  return null;
}

const ptrs = new Map(); let pinch = null;
function onDown(e) {
  ptrs.set(e.pointerId, [e.clientX, e.clientY]);
  try { e.target.setPointerCapture(e.pointerId); } catch (_) {}
  if (!G) return;
  if (ptrs.size === 2) { // cubit untuk zoom
    const [a, b] = [...ptrs.values()];
    pinch = { d0: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, c0: V.count };
    S.draft = null; S.drag = null; S.pan = null; renderDraw(); return;
  }
  const { r, p } = ptOf(e), t = S.tool;
  if (t === 'line' || t === 'rect') { S.draft = { type: t, pts: [p, p], c: 0 }; S.sel = null; return renderDraw(); }
  if (t === 'pen') { S.draft = { type: 'pen', pts: [p], c: 1 }; S.sel = null; return renderDraw(); }
  if (t === 'long' || t === 'short') {
    const lg = t === 'long', cl = v => clamp(v, 1, 99), w = W0();
    S.shapes.push(dat({ type: t, x: Math.min(p[0], 100 - w), w, y: p[1], tp: cl(p[1] + (lg ? -10 : 10)), sl: cl(p[1] + (lg ? 5 : -5)) }));
    S.sel = S.shapes.length - 1; S.tool = 'cursor'; save(); return render();
  }
  const SS = S.shapes.map(scr), h = hit(p, r, SS);
  if (h) { S.sel = h.i; S.drag = { ...h, p0: p, orig: JSON.parse(JSON.stringify(SS[h.i])) }; renderDraw(); }
  else { if (S.sel != null) { S.sel = null; renderDraw(); } S.pan = { x0: e.clientX, y0: e.clientY, off0: V.off, w: r.width, h: r.height, c0: V.yC, moved: false }; $('#ov').style.cursor = 'grabbing'; }
}
function onMove(e) {
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [e.clientX, e.clientY]);
  if (pinch && ptrs.size >= 2) {
    const [a, b] = [...ptrs.values()], dd = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
    V.count = clamp(pinch.c0 * pinch.d0 / dd, 15, 400); renderChart(); renderDraw(); return;
  }
  if (S.pan) {
    const dy = e.clientY - S.pan.y0;
    V.off = S.pan.off0 + (e.clientX - S.pan.x0) / S.pan.w * V.count;
    if (!V.auto || Math.abs(dy) > 24) { if (V.auto) { V.auto = false; S.pan.y0 = e.clientY; S.pan.c0 = V.yC; setAutoBtn(); } else V.yC = S.pan.c0 + (e.clientY - S.pan.y0) / S.pan.h * V.yR; }
    renderChart(); renderDraw(); return;
  }
  const d = S.draft, g = S.drag; if (!d && !g) return;
  const { p } = ptOf(e);
  if (d) { if (d.type === 'pen') d.pts.push(p); else d.pts = [d.pts[0], p]; return renderDraw(); }
  const dx = p[0] - g.p0[0], dy = p[1] - g.p0[1], o = g.orig, s = { ...o }, mv = q => [q[0] + dx, q[1] + dy];
  if (o.type === 'line') s.pts = g.part === 'p0' ? [p, o.pts[1]] : g.part === 'p1' ? [o.pts[0], p] : o.pts.map(mv);
  else if (o.type === 'rect') { const [a, b] = o.pts;
    s.pts = g.part === 'c0' ? [p, b] : g.part === 'c1' ? [a, p] : g.part === 'c2' ? [[p[0], a[1]], [b[0], p[1]]] : g.part === 'c3' ? [[a[0], p[1]], [p[0], b[1]]] : o.pts.map(mv); }
  else if (o.type === 'pen') s.pts = o.pts.map(mv);
  else { const lg = o.type === 'long';
    if (g.part === 'move') { s.x = o.x + dx; s.y = o.y + dy; s.tp = o.tp + dy; s.sl = o.sl + dy; }
    if (g.part === 'tp') s.tp = lg ? Math.min(o.y - 0.5, o.tp + dy) : Math.max(o.y + 0.5, o.tp + dy);
    if (g.part === 'sl') s.sl = lg ? Math.max(o.y + 0.5, o.sl + dy) : Math.min(o.y - 0.5, o.sl + dy);
    if (g.part === 'entry') s.y = clamp(o.y + dy, Math.min(o.tp, o.sl) + 0.5, Math.max(o.tp, o.sl) - 0.5);
    if (g.part === 'width') s.w = Math.max(3, o.w + dx); }
  S.shapes[g.i] = dat(s); renderDraw();
}
function onUp(e) {
  if (e) ptrs.delete(e.pointerId); else ptrs.clear();
  if (pinch) { if (ptrs.size < 2) pinch = null; if (!ptrs.size && renderPending) render(); return; }
  if (S.pan) { S.pan = null; const ov = $('#ov'); if (ov) ov.style.cursor = S.tool === 'cursor' ? 'grab' : 'crosshair'; if (renderPending) render(); return; }
  const d = S.draft;
  if (d) {
    S.draft = null;
    const ok = d.type === 'pen' ? d.pts.length > 2 : Math.hypot(d.pts[1][0] - d.pts[0][0], d.pts[1][1] - d.pts[0][1]) > 0.8;
    if (ok && G) { S.shapes.push(dat(d)); S.sel = S.shapes.length - 1; save(); if (d.type !== 'pen') { S.tool = 'cursor'; return render(); } }
    return renderPending ? render() : renderDraw();
  }
  if (S.drag) { S.drag = null; save(); if (renderPending) render(); }
}

/* ---------- update aplikasi ---------- */
function renderUpd() {
  const el = $('#upd'), u = S.update;
  if (!u) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="updcard" role="dialog" aria-label="Update tersedia"><h3>Versi baru ${esc(u.version)} tersedia</h3>
    <p>${esc(u.notes || 'Perbaikan dan fitur baru.')}</p>
    <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><button type="button" class="btn pri" data-act="doUpdate">${esc(S.dlState || 'Update sekarang')}</button>
    <button type="button" class="btn big" data-act="laterUpdate">Nanti</button></div></div>`;
}
let toastT = null;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3200); }
window.vnxyUpdate = info => { if (!info) return toast('Aplikasi sudah versi terbaru (' + VERSION + ')'); S.update = info; S.dlState = ''; renderUpd(); };
window.vnxyStatus = msg => { if (S.update && msg) { S.dlState = msg; renderUpd(); } toast(msg); };

/* ---------- event ---------- */
function setAutoBtn() { const b = document.querySelector('[data-k="auto"]'); if (b) b.classList.toggle('on', V.auto); }
let axDrag = null, axTap = 0;
document.addEventListener('pointerdown', e => {
  const ax = e.target.closest && e.target.closest('#axis'); if (!ax || !G) return;
  e.preventDefault(); try { ax.setPointerCapture(e.pointerId); } catch (_) {}
  const now = Date.now(); if (now - axTap < 320) { V.auto = true; axTap = 0; setAutoBtn(); renderChart(); renderDraw(); return; } axTap = now;
  axDrag = { y0: e.clientY, r0: V.yR, c0: V.yC };
});
document.addEventListener('pointermove', e => {
  if (!axDrag) return;
  const dy = e.clientY - axDrag.y0; if (Math.abs(dy) < 3) return;
  if (V.auto) { V.auto = false; setAutoBtn(); }
  V.yC = axDrag.c0; V.yR = clamp(axDrag.r0 * Math.exp(dy / 160), axDrag.r0 * 0.05, axDrag.r0 * 20);
  renderChart(); renderDraw();
});
document.addEventListener('pointerup', () => { axDrag = null; });
function zoom(f) { V.count = clamp(V.count * f, 15, 400); renderChart(); renderDraw(); }
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const k = b.dataset.k, act = b.dataset.act;
  if (act === 'theme') { S.theme = k; save(); render(); }
  else if (act === 'tf') { if (S.tf !== k) { S.tf = k; V.off = 0; V.auto = true; save(); render(); load(k, !!DATA[k]); schedule(); } }
  else if (act === 'ind') { S.ind = { ...S.ind, [k]: !S.ind[k] }; save(); render(); }
  else if (act === 'indAll') { const on = !(S.ind.ma20 || S.ind.ma50 || S.ind.smc || S.ind.rsi); S.ind = { ma20: on, ma50: on, smc: on, rsi: on }; save(); render(); }
  else if (act === 'toggleSet') { S.showSet = !S.showSet; render(); }
  else if (act === 'resetPer') { S.per = { ...DEF_PER }; save(); render(); }
  else if (act === 'src') { if (S.src !== k) { S.src = k; save(); restartData(); } }
  else if (act === 'saveKey') { const inp = document.querySelector('[data-key="td"]'); S.tdKey = (inp ? inp.value : '').trim(); save(); inp && inp.blur(); restartData(); }
  else if (act === 'openUrl') { if (AND && AND.openUrl) AND.openUrl(k); else window.open(k, '_blank'); }
  else if (act === 'retry') { load(S.tf, false); }
  else if (act === 'zoom') { if (k === 'in') zoom(0.8); else if (k === 'out') zoom(1.25); else if (k === 'auto') { V.auto = true; setAutoBtn(); renderChart(); renderDraw(); } else { V.off = 0; renderChart(); renderDraw(); } }
  else if (act === 'tool') {
    if (k === 'undo') { S.shapes.pop(); S.sel = null; }
    else if (k === 'trash') { if (S.shapes.length && !confirmClear()) return; S.shapes = []; S.sel = null; S.tool = 'cursor'; }
    else { S.tool = k; S.sel = null; }
    save(); render();
  }
  else if (act === 'color') { S.shapes[S.sel] = { ...S.shapes[S.sel], c: +k }; save(); renderDraw(); }
  else if (act === 'flip') { const o = S.shapes[S.sel]; S.shapes[S.sel] = { ...o, type: o.type === 'long' ? 'short' : 'long', tp: 2 * o.en - o.tp, sl: 2 * o.en - o.sl }; save(); renderDraw(); }
  else if (act === 'delSel') { S.shapes.splice(S.sel, 1); S.sel = null; save(); renderDraw(); }
  else if (act === 'checkUpdate') { if (AND) { toast('Mengecek update…'); AND.checkUpdate(true); } }
  else if (act === 'doUpdate') { if (AND && S.update) { S.dlState = 'Menyiapkan unduhan…'; renderUpd(); AND.downloadUpdate(S.update.url, S.update.version); } }
  else if (act === 'laterUpdate') { S.update = null; renderUpd(); }
});
let pendingClear = 0;
function confirmClear() { const now = Date.now(); if (now - pendingClear < 3000) { pendingClear = 0; return true; } pendingClear = now; toast('Ketuk sekali lagi untuk menghapus semua gambar'); return false; }
document.addEventListener('input', e => {
  const k = e.target.dataset && e.target.dataset.per; if (!k) return;
  S.per = { ...S.per, [k]: e.target.value }; save();
  clearTimeout(window.__perT); window.__perT = setTimeout(() => { render(); const inp = document.querySelector('[data-per="' + k + '"]'); if (inp) inp.focus(); }, 400);
});
document.addEventListener('focusout', () => { setTimeout(() => { if (!typing() && renderPending) render(); }, 50); });
document.addEventListener('pointerdown', e => { if (e.target.id === 'ov') { e.preventDefault(); onDown(e); } });
document.addEventListener('pointermove', e => { if (e.target.id === 'ov') onMove(e); });
document.addEventListener('pointerup', e => { if (e.target.id === 'ov') onUp(e); });
document.addEventListener('pointercancel', e => onUp(e));
document.addEventListener('wheel', e => { if (e.target.id === 'ov') { e.preventDefault(); zoom(e.deltaY > 0 ? 1.12 : 0.89); } }, { passive: false });

render();
load(S.tf, false).then(() => { refreshMatrix(); schedule(); });
if (AND && AND.checkUpdate) setTimeout(() => AND.checkUpdate(false), 1500);
