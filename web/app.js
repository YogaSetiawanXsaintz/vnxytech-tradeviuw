'use strict';
/* vnxytech · Sinyal XAU/USD M1 (scalping)
   Sumber utama: Twelve Data XAU/USD (dekat dengan harga FXCM). Cadangan: PAXG/USDT Binance.
   Sinyal dibuat dari aturan indikator, bukan saran investasi. */

const THEMES = {
  gold:   { label: 'Gold',   bg: '#0B0B0D', panel: '#151518', sunk: '#0B0B0D', line: '#2A2A31', text: '#EDEDF0', muted: '#9C9CA6', accent: '#F2C14E', onAcc: '#0B0B0D' },
  blue:   { label: 'Blue',   bg: '#030A1A', panel: '#0A1630', sunk: '#050F24', line: '#173062', text: '#E6F1FF', muted: '#8FA8CF', accent: '#2FD4FF', onAcc: '#030A1A' },
  green:  { label: 'Green',  bg: '#040B07', panel: '#0A1610', sunk: '#06100B', line: '#17392B', text: '#E6FFF3', muted: '#8FB8A6', accent: '#39FF88', onAcc: '#040B07' },
  pink:   { label: 'Pink',   bg: '#0D0510', panel: '#18091C', sunk: '#100613', line: '#3D1845', text: '#FFEAF7', muted: '#C99CBC', accent: '#FF3EA5', onAcc: '#0D0510' },
  purple: { label: 'Purple', bg: '#08061A', panel: '#120E2B', sunk: '#0B0920', line: '#2E2662', text: '#EEEAFF', muted: '#A99FD6', accent: '#B26BFF', onAcc: '#08061A' },
  white:  { label: 'White',  bg: '#F3F5FA', panel: '#FFFFFF', sunk: '#F3F5FA', line: '#DCE2EE', text: '#0E1424', muted: '#525D75', accent: '#1F4FFF', onAcc: '#FFFFFF' },
  dark:   { label: 'Dark',   bg: '#0A0A0C', panel: '#151518', sunk: '#0A0A0C', line: '#2A2A31', text: '#EDEDF0', muted: '#9C9CA6', accent: '#E8E8EC', onAcc: '#0A0A0C' }
};
const TF = 'M1', HTF = 'M15';
const TFMS = { M1: 6e4, M15: 9e5, H1: 36e5 };
const BN_IV = { M1: '1m', M15: '15m', H1: '1h' };
const TD_IV = { M1: '1min', M15: '15min', H1: '1h' };
const DEF_PER = { ma1: '20', ma2: '50', rsi: '14' };
const ACC = window.VNXY_ACC || null; // hasil backtest yang ikut dikemas saat build
const SOURCES = {
  twelve:  { label: 'XAU/USD · Twelve Data', short: 'XAU/USD', note: 'Harga spot XAU/USD, paling dekat dengan FXCM (+67 s/d +113 pips saat dibandingkan). M1 diperbarui tiap 45 detik, M15 tiap 5 menit, supaya kuota gratis 800 kredit/hari cukup sekitar 8 jam.' },
  binance: { label: 'PAXG/USDT · Binance', short: 'PAXG/USDT', note: 'Cadangan tanpa API key. Harganya bisa selisih 1.500–2.100 pips dari FXCM, jangan dipakai untuk angka entry/SL/TP.' }
};
const LOT_PIP = 0.01; // 0,01 lot XAU/USD = 1 ons, 1 pip (0,01) = $0,01

const ICON = (p, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const IC = { bell: '<path d="M6 8a6 6 0 0112 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 003.4 0"/>', back: '<path d="M15 6l-6 6 6 6"/>' };

/* ---------- state ---------- */
const load_ = k => { try { return JSON.parse(localStorage.getItem(k) || '{}'); } catch (e) { return {}; } };
const saved = load_('vnxy5'), prev = load_('vnxy4');
const S = Object.assign({
  theme: prev.theme && THEMES[prev.theme] ? prev.theme : 'gold', per: prev.per || { ...DEF_PER }, src: prev.src || 'twelve', tdKey: prev.tdKey || '',
  sig: null, evalT: 0, hist: (prev.hist || []).filter(h => h.tf === 'M1'), alerts: (prev.alerts || []).filter(a => a.tf === 'M1'), notif: prev.notif !== false, use: prev.use || {}
}, saved, { tab: 'sig', view: 'main', update: null, dlState: '' });
if (!THEMES[S.theme]) S.theme = 'gold';
if (!SOURCES[S.src]) S.src = 'twelve';
const tdKey = () => (S.tdKey || '').trim();
const effSrc = () => S.src === 'twelve' && tdKey() ? 'twelve' : 'binance';
const save = () => { try { localStorage.setItem('vnxy5', JSON.stringify({ theme: S.theme, per: S.per, src: S.src, tdKey: S.tdKey, sig: S.sig, evalT: S.evalT, hist: S.hist.slice(0, 150), alerts: S.alerts.slice(0, 80), notif: S.notif, use: S.use })); } catch (e) {} };

const DATA = {};
const AND = window.Android || null;
const VERSION = AND && AND.getVersionName ? AND.getVersionName() : 'web';

/* ---------- util ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = v => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pips = d => Math.round(d * 100); // 1 pip XAU/USD = 0,01
const fpips = d => { const p = pips(d); return (p > 0 ? '+' : '') + p.toLocaleString('id-ID') + ' pips'; };
const usd = d => { const v = pips(d) * LOT_PIP; return (v < 0 ? '−' : '+') + '$' + Math.abs(v).toFixed(2).replace('.', ','); };
const clampInt = (v, a, b, d) => { const x = parseInt(v, 10); return isNaN(x) ? d : clamp(x, a, b); };
const per = () => ({ ma1: clampInt(S.per.ma1, 2, 200, 20), ma2: clampInt(S.per.ma2, 2, 200, 50), rsi: clampInt(S.per.rsi, 2, 50, 14) });
const pad2 = n => String(n).padStart(2, '0');
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const hhmm = t => { const d = new Date(t); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); };
const stamp = t => { const d = new Date(t), today = new Date(); return (d.toDateString() === today.toDateString() ? '' : HARI[d.getDay()].slice(0, 3) + ' ' + d.getDate() + ' ' + BULAN[d.getMonth()] + ' ') + hhmm(t); };
function fmtLeft(ms) { if (ms < 0) ms = 0; const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? h + ':' + pad2(m) + ':' + pad2(x) : m + ':' + pad2(x); }

/* Jam pasar emas (waktu New York): buka Minggu 18:00, tutup Jumat 17:00, jeda harian 17:00–18:00. */
const NYF = (() => { try { return new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }); } catch (e) { return null; } })();
function marketOpen(d) {
  d = d || new Date(); let wd, h;
  if (NYF) { const p = {}; NYF.formatToParts(d).forEach(x => { p[x.type] = x.value; }); wd = p.weekday; h = (+p.hour) % 24; }
  else { const u = new Date(d.getTime() - 5 * 36e5); wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][u.getUTCDay()]; h = u.getUTCHours(); }
  if (wd === 'Sat') return false;
  if (wd === 'Sun') return h >= 18;
  if (wd === 'Fri') return h < 17;
  return h !== 17;
}
function nextOpen() { let t = Math.ceil(Date.now() / 6e4) * 6e4; for (let k = 0; k < 4 * 24 * 60 && !marketOpen(new Date(t)); k++) t += 6e4; return t; }
const fmtOpen = t => { const d = new Date(t); return HARI[d.getDay()] + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ' WIB'; };
function session(d) {
  const h = (d || new Date()).getUTCHours();
  const lon = h >= 7 && h < 16, ny = h >= 13 && h < 21, asia = h >= 23 || h < 8;
  const name = lon && ny ? 'London + New York' : ny ? 'New York' : lon ? (asia ? 'Asia → London' : 'London') : asia ? 'Asia' : 'Transisi';
  const note = lon && ny ? 'paling ramai, gerak besar' : ny || lon ? 'ramai' : 'cenderung sepi, rawan sinyal palsu';
  return { name, note };
}
function tick() {
  const now = new Date(), d = DATA[TF], ct = d && d.c.length ? d.c[d.c.length - 1].t + TFMS[TF] : null;
  const a = $('#clock'); if (a) a.textContent = HARI[now.getDay()] + ', ' + now.getDate() + ' ' + BULAN[now.getMonth()] + ' · ' + pad2(now.getHours()) + ':' + pad2(now.getMinutes()) + ':' + pad2(now.getSeconds());
  const b = $('#cdown'); if (b) b.textContent = !marketOpen(now) ? 'tutup' : ct ? (ct - now > 0 ? fmtLeft(ct - now) : 'baru') : '–';
  const o = $('#opencd'); if (o) { const t = nextOpen(); o.textContent = fmtLeft(t - now); if (marketOpen(now)) render(); }
}
setInterval(tick, 1000);

/* ---------- jaringan ---------- */
let reqId = 0; const pendingReq = {};
window.vnxyHttp = (id, ok, body) => { const p = pendingReq[id]; if (!p) return; delete pendingReq[id]; ok ? p.res(body) : p.rej(new Error(body || 'Gagal terhubung')); };
function httpReq(method, url, headers, body) {
  if (AND && AND.httpRequest) return new Promise((res, rej) => { const id = 'r' + (++reqId); pendingReq[id] = { res, rej }; AND.httpRequest(method, url, JSON.stringify(headers || {}), body || '', id); setTimeout(() => { if (pendingReq[id]) { delete pendingReq[id]; rej(new Error('Waktu habis')); } }, 35000); });
  return fetch(url, { method, headers: { ...(headers || {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body || undefined }).then(r => r.text());
}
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
      const j = JSON.parse(await httpGet(`${h}/api/v3/klines?symbol=PAXGUSDT&interval=${BN_IV[tf]}&limit=${limit}`));
      if (!Array.isArray(j)) throw new Error(j && j.msg ? j.msg : 'Respons tidak dikenal');
      bnHost = (bnHost + k) % BN_HOSTS.length;
      return j.map(r => ({ t: r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4] }));
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('Binance tidak bisa dihubungi');
}
async function fetchTwelve(tf, size) {
  const day = new Date().toISOString().slice(0, 10); if (!S.use || S.use.d !== day) S.use = { d: day, n: 0 }; S.use.n++;
  const j = JSON.parse(await httpGet(`https://api.twelvedata.com/time_series?symbol=XAU/USD&interval=${TD_IV[tf]}&outputsize=${size}&timezone=UTC&order=ASC&apikey=${encodeURIComponent(tdKey())}`));
  if (j.status === 'error' || !j.values) throw new Error(j.code === 429 ? 'Kuota Twelve Data habis, coba lagi nanti' : (j.message || 'Twelve Data menolak permintaan'));
  return j.values.map(v => ({ t: Date.parse(v.datetime.replace(' ', 'T') + 'Z'), o: +v.open, h: +v.high, l: +v.low, c: +v.close })).filter(x => !isNaN(x.t)).sort((a, b) => a.t - b.t);
}
function merge(base, rows) {
  rows.forEach(r => { const L = base.length; let j = L - 1; while (j >= 0 && base[j].t > r.t) j--;
    if (j >= 0 && base[j].t === r.t) base[j] = r; else if (j === L - 1) base.push(r); });
}
async function loadTf(tf, full) {
  const d = DATA[tf] || (DATA[tf] = { c: [], ver: 0, at: 0 });
  const twelve = effSrc() === 'twelve';
  if (!full && tf !== TF && d.c.length && Date.now() - d.at < (tf === 'H1' ? 15 * 6e4 : twelve ? 5 * 6e4 : 6e4)) return;
  try {
    const big = full || d.c.length < 100 || d.src !== effSrc();
    const rows = twelve ? await fetchTwelve(tf, big ? (tf === TF ? 1000 : 300) : 3) : await fetchBinance(tf, big ? (tf === TF ? 1000 : 300) : 3);
    if (big) d.c = rows; else { const c = d.c.slice(); merge(c, rows); if (c.length > 1300) c.splice(0, c.length - 1000); d.c = c; }
    d.err = null; d.at = Date.now(); d.src = effSrc();
  } catch (e) { d.err = e.message; }
  d.ver++;
}
let pollT = null, busyLoad = false;
async function refresh(full) {
  if (busyLoad) return; busyLoad = true;
  try { await loadTf(TF, full); await loadTf(HTF, full); await loadTf('H1', full); } finally { busyLoad = false; }
  evaluate(); if (!typing()) render(); else renderPending = true;
}
function schedule() { clearTimeout(pollT); pollT = setTimeout(async () => { if (!document.hidden) await refresh(false); schedule(); }, effSrc() === 'twelve' ? 45000 : 5000); }
function restartData() { Object.keys(DATA).forEach(k => delete DATA[k]); render(); refresh(true).then(schedule); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) { refresh(false); schedule(); } });
const typing = () => { const a = document.activeElement; return a && a.tagName === 'INPUT'; };
let renderPending = false;

/* ---------- indikator ---------- */
const ema = (a, k) => { const m = 2 / (k + 1), o = [a[0]]; for (let i = 1; i < a.length; i++) o.push(a[i] * m + o[i - 1] * (1 - m)); return o; };
function smaA(c, k) { const o = new Array(c.length).fill(null); let s = 0; for (let i = 0; i < c.length; i++) { s += c[i]; if (i >= k) s -= c[i - k]; if (i >= k - 1) o[i] = s / k; } return o; }
function rsiA(c, k) { const o = [null]; let g = 0, l = 0;
  for (let i = 1; i < c.length; i++) { const d = c[i] - c[i - 1], u = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= k) { g += u / k; l += dn / k; o.push(i < k ? null : 100 - 100 / (1 + g / (l || 1e-9))); } else { g = (g * (k - 1) + u) / k; l = (l * (k - 1) + dn) / k; o.push(100 - 100 / (1 + g / (l || 1e-9))); } }
  return o; }
function atrA(v, k) { const o = new Array(v.length).fill(null); let a = null;
  for (let i = 1; i < v.length; i++) { const tr = Math.max(v[i].h - v[i].l, Math.abs(v[i].h - v[i - 1].c), Math.abs(v[i].l - v[i - 1].c)); a = a == null ? tr : (a * (k - 1) + tr) / k; if (i >= k) o[i] = a; } return o; }
function smcEvents(v) { const K = 3; let sH = null, sL = null, dir = 0; const ev = [];
  const isH = i => { for (let j = i - K; j <= i + K; j++) if (v[j].h > v[i].h) return false; return true; };
  const isL = i => { for (let j = i - K; j <= i + K; j++) if (v[j].l < v[i].l) return false; return true; };
  for (let i = 0; i < v.length; i++) { const s0 = i - K;
    if (s0 >= K) { if (isH(s0)) sH = { i: s0, p: v[s0].h, used: false }; if (isL(s0)) sL = { i: s0, p: v[s0].l, used: false }; }
    if (sH && !sH.used && v[i].c > sH.p) { ev.push({ t: dir === 1 ? 'BOS' : 'CHoCH', d: 1, b: i, p: sH.p }); sH.used = true; dir = 1; }
    if (sL && !sL.used && v[i].c < sL.p) { ev.push({ t: dir === -1 ? 'BOS' : 'CHoCH', d: -1, b: i, p: sL.p }); sL.used = true; dir = -1; } }
  return ev; }
/* Analisa pada candle yang SUDAH TUTUP supaya sinyal tidak berubah-ubah. */
function analyse(all, P) {
  const v = all.slice(0, -1), c = v.map(x => x.c), n = c.length, i = n - 1, close = c[i];
  const m1 = smaA(c, P.ma1)[i], m2 = smaA(c, P.ma2)[i], r = rsiA(c, P.rsi)[i], atrS = atrA(v, 14), atr = atrS[i] || (v[i].h - v[i].l);
  const e12 = ema(c, 12), e26 = ema(c, 26), macd = c.map((_, k) => e12[k] - e26[k]), sg = ema(macd, 9), hist = macd[i] - sg[i], histPrev = macd[i - 1] - sg[i - 1];
  const smc = smcEvents(v), lastEv = smc[smc.length - 1], recentEv = lastEv && lastEv.b >= i - 20 ? lastEv : null;
  const trend = m1 == null || m2 == null ? 0 : close > m1 && m1 > m2 ? 1 : close < m1 && m1 < m2 ? -1 : 0;
  const atrs = atrS.slice(-120).filter(x => x != null).sort((a, b) => a - b), atrMed = atrs[Math.floor(atrs.length / 2)] || atr;
  const parts = [
    { label: `Tren MA ${P.ma1} / ${P.ma2}`, v: trend, info: m1 == null ? 'data kurang' : trend > 0 ? `harga di atas MA ${P.ma1}, MA ${P.ma1} di atas MA ${P.ma2}` : trend < 0 ? `harga di bawah MA ${P.ma1}, MA ${P.ma1} di bawah MA ${P.ma2}` : 'MA belum searah' },
    { label: 'Momentum MACD', v: hist > 0 ? 1 : -1, info: `histogram ${hist > 0 ? 'positif' : 'negatif'}${Math.abs(hist) > Math.abs(histPrev) ? ' dan membesar' : ' tapi mengecil'}` },
    { label: `RSI ${P.rsi}`, v: r == null ? 0 : r > 70 || r < 30 ? 0 : r >= 50 ? 1 : -1, info: r == null ? '—' : r.toFixed(0) + (r > 70 ? ', jenuh beli' : r < 30 ? ', jenuh jual' : r >= 50 ? ', kuat naik tapi belum jenuh' : ', lemah tapi belum jenuh') },
    { label: 'Struktur pasar', v: recentEv ? recentEv.d : 0, info: recentEv ? `${recentEv.t} ${recentEv.d > 0 ? 'naik' : 'turun'} ${i - recentEv.b} candle lalu` : 'belum ada BOS/CHoCH baru' }];
  const score = parts.reduce((a, p) => a + p.v, 0);
  const lows = v.slice(-10).map(x => x.l), highs = v.slice(-10).map(x => x.h);
  return { n, v, closeT: v[i].t, close, live: all[all.length - 1], m1, m2, r, atr, atrMed, hist, trend, parts, score, lastEv,
    swingLo: Math.min(...lows), swingHi: Math.max(...highs) };
}
function getA(tf) {
  const d = DATA[tf]; if (!d || d.c.length < 60) return null;
  const P = per(), key = d.ver + '|' + P.ma1 + '|' + P.ma2 + '|' + P.rsi;
  if (d.akey !== key) { d.A = analyse(d.c, P); d.akey = key; }
  return d.A;
}

/* ---------- mesin sinyal, saran cut saat berbalik, pemantau posisi ---------- */
function pushAlert(level, title, text, notify) {
  S.alerts.unshift({ t: Date.now(), level, title, text, tf: TF }); S.alerts = S.alerts.slice(0, 80);
  toast(title);
  if (notify && S.notif && AND && AND.notifyUser) { try { AND.notifyUser(title, text); } catch (e) {} }
  else if (notify && navigator.vibrate) { try { navigator.vibrate(200); } catch (e) {} }
}
function makeSignal(A, dir) {
  const p = A.live.c, atr = A.atr;
  let sl = dir > 0 ? Math.min(p - 1.5 * atr, A.swingLo - 0.2 * atr) : Math.max(p + 1.5 * atr, A.swingHi + 0.2 * atr);
  sl = dir > 0 ? Math.max(sl, p - 3.75 * atr) : Math.min(sl, p + 3.75 * atr);
  const R = Math.abs(p - sl);
  return { dir, tf: TF, t: Date.now(), entry: p, sl, sl0: sl, R, tp1: p + dir * R, tp2: p + dir * 2 * R, tp3: p + dir * 3 * R, score: A.score, parts: A.parts,
    status: 'aktif', stage: 0, peak: 0, flags: {}, rev: null, advice: 'Tahan posisi. Pasang SL dan TP sesuai saran.' };
}
function closeSignal(s, price, reason) {
  s.status = 'selesai'; s.exit = price; s.exitT = Date.now(); s.reason = reason;
  S.hist.unshift({ dir: s.dir, tf: TF, entry: s.entry, exit: price, t: s.t, exitT: s.exitT, reason, pips: pips((price - s.entry) * s.dir) });
  S.hist = S.hist.slice(0, 150);
}
/* 4 tanda berbalik. Cut profit: untung & (profit turun 35% dari puncak ≥0,5R, atau ≥3 tanda). Cut loss awal: rugi & ≥3 tanda. */
function reversal(A, s, price) {
  const d = s.dir, R = s.R, prog = (price - s.entry) * d, v = A.v, n = v.length;
  if (A.live.t > s.t) s.peak = Math.max(s.peak, ((d > 0 ? A.live.h : A.live.l) - s.entry) * d);
  s.peak = Math.max(s.peak, prog);
  const giveArmed = s.peak >= R, drop = s.peak > 0 ? (s.peak - prog) / s.peak : 0, give = giveArmed && prog <= 0.5 * s.peak;
  const against = x => d > 0 ? x.c < x.o : x.c > x.o;
  const two = against(v[n - 1]) && against(v[n - 2]);
  const mac = A.hist * d < 0, ev = A.lastEv, cho = !!(ev && ev.d === -d && ev.b >= A.n - 3);
  const signs = [
    { on: give, text: giveArmed ? `Profit turun ${Math.round(drop * 100)}% dari puncak (${fpips(s.peak)} → ${fpips(prog)})` : `Penjaga profit aktif setelah profit ≥ 1R (puncak ${fpips(s.peak)})` },
    { on: two, text: `2 candle M1 ${d > 0 ? 'merah' : 'hijau'} berturut-turut` },
    { on: mac, text: `MACD M1 berbalik ${d > 0 ? 'turun' : 'naik'}` },
    { on: cho, text: `CHoCH ${d > 0 ? 'turun' : 'naik'}${cho ? ' terbentuk' : ' belum terbentuk'}` }];
  const count = signs.filter(x => x.on).length;
  const lock = giveArmed ? 0.5 * s.peak : null;
  const action = prog > 0 && give ? 'profit' : null; // backtest: cut hanya dari puncak paling bagus
  return { prog, count, signs, lock, lockPrice: lock != null ? s.entry + d * lock : null, action, level: count >= 3 ? 'Tinggi' : count === 2 ? 'Sedang' : count === 1 ? 'Rendah' : 'Aman' };
}
function evaluate() {
  if (!marketOpen()) { save(); return; } // pasar emas tutup: sinyal & peringatan dijeda
  const A = getA(TF); if (!A) return;
  const H = getA(HTF), price = A.live.c, live = A.live;
  if (Date.now() - live.t > 3 * TFMS[TF] + 10 * 6e4) return; // data basi
  let s = S.sig;
  if (s && s.status === 'aktif') {
    const d = s.dir, prog = (price - s.entry) * d, R = s.R, f = s.flags, nm = d > 0 ? 'BUY' : 'SELL';
    if ((price - s.sl) * d <= 0) {
      if (s.stage >= 1) { pushAlert('good', `${nm} M1 ditutup di SL yang sudah digeser`, `Harga ${fmt(price)} kembali ke ${fmt(s.sl)}. ${s.stage >= 2 ? 'Profit TP1 terkunci.' : 'Sisa posisi impas.'}`, true); closeSignal(s, s.sl, s.stage >= 2 ? 'SL di TP1' : 'Break even'); }
      else { pushAlert('bad', `CUT LOSS · ${nm} M1 kena SL`, `Harga ${fmt(price)} menyentuh SL ${fmt(s.sl)} (${fpips(s.sl - s.entry)}). Tutup posisi.`, true); closeSignal(s, s.sl, 'Stop Loss'); }
    } else if (prog >= 3 * R) { pushAlert('good', `TP3 tercapai · ${nm} M1`, `Target penuh ${fpips(3 * R)}. Tutup semua posisi.`, true); closeSignal(s, s.tp3, 'TP3'); }
    else {
      if (prog >= 2 * R && s.stage < 2) { s.stage = 2; s.sl = s.tp1; s.advice = `Cut profit 30% lagi di TP2, SL sekarang di TP1 (${fmt(s.tp1)}).`; pushAlert('good', `TP2 tercapai · ${nm} M1`, s.advice, true); }
      else if (prog >= R && s.stage < 1) { s.stage = 1; s.sl = s.entry; s.advice = `Cut profit 50% di TP1, SL digeser ke entry (${fmt(s.entry)}).`; pushAlert('good', `TP1 tercapai · ${nm} M1`, s.advice, true); }
      const rv = reversal(A, s, price); s.rev = rv;
      if (rv.action && !f.cutOn) {
        f.cutOn = 1;
        if (rv.action === 'profit') { s.advice = `Harga berbalik. Cut profit sekarang di ${fmt(price)} untuk mengunci ${fpips(prog)} tanpa menunggu TP.`; pushAlert('warn', `BERBALIK ARAH · cut profit ${nm} M1`, `${s.advice} ${rv.count}/4 tanda berbalik.`, true); }
        else { s.advice = `Harga berbalik melawan posisi. Cut loss sekarang di ${fmt(price)} (${fpips(prog)}) sebelum menyentuh SL ${fmt(s.sl)}.`; pushAlert('bad', `BERBALIK ARAH · cut loss awal ${nm} M1`, `${s.advice} ${rv.count}/4 tanda berbalik.`, true); }
      } else if (!rv.action && f.cutOn) { f.cutOn = 0; s.advice = 'Tanda berbalik mereda. Tahan posisi, tetap pantau.'; }
      const moveAgainst = d > 0 ? live.o - price : price - live.o;
      if (moveAgainst > 1.5 * A.atr && f.spike !== live.t) { f.spike = live.t;
        pushAlert(prog > 0 ? 'warn' : 'bad', `Harga bergerak tiba-tiba · ${nm} M1`, `${fpips(-moveAgainst)} melawan posisi dalam 1 candle. ${prog > 0 ? 'Amankan profit.' : 'Pertimbangkan cut loss.'}`, true); }
    }
  }
  if (S.evalT === A.closeT) { save(); return; }
  S.evalT = A.closeT;
  const htfOk = dir => !H || H.trend !== -dir, H1 = getA('H1'), ses = (() => { const h = new Date(A.closeT + 6e4).getUTCHours(); return h >= 7 && h < 21; })();
  let want = A.score >= 2 && A.trend >= 0 && htfOk(1) ? 1 : A.score <= -2 && A.trend <= 0 && htfOk(-1) ? -1 : 0;
  if (want && (!H1 || H1.trend !== want)) want = 0; // wajib searah tren H1
  if (want && !ses) want = 0; // hanya sesi London + New York
  S.filt = { h1: H1 ? H1.trend : null, ses };
  s = S.sig;
  if (want && !(s && s.status === 'aktif' && s.dir === want)) {
    if (s && s.status === 'aktif') { pushAlert('warn', `Sinyal berlawanan · tutup ${s.dir > 0 ? 'BUY' : 'SELL'} M1`, `Tutup posisi lama di ${fmt(price)} (${fpips((price - s.entry) * s.dir)}).`, true); closeSignal(s, price, 'Sinyal berlawanan'); }
    const ns = makeSignal(A, want); ns.htf = H ? H.trend : 0; S.sig = ns;
    pushAlert('info', `Sinyal baru ${want > 0 ? 'BUY' : 'SELL'} · M1`, `Entry ${fmt(ns.entry)} · SL ${fmt(ns.sl)} · TP1 ${fmt(ns.tp1)} · TP2 ${fmt(ns.tp2)} · TP3 ${fmt(ns.tp3)}`, true);
  }
  save();
}

/* ---------- tema ---------- */
let C = null;
function applyTheme() {
  const th = THEMES[S.theme], light = S.theme === 'white';
  C = { th, light, UP: light ? '#0B8457' : '#34D399', DN: light ? '#C62848' : '#FF7A88', WARN: light ? '#A86200' : '#F2C14E', NEU: th.muted };
  const r = document.documentElement.style;
  const vars = { bg: th.bg, panel: th.panel, sunk: th.sunk, line: th.line, text: th.text, muted: th.muted, acc: th.accent, onAcc: th.onAcc, accA: th.accent + '26', up: C.UP, dn: C.DN, warn: C.WARN };
  Object.keys(vars).forEach(k => r.setProperty('--' + k, vars[k]));
  const mc = document.querySelector('meta[name=theme-color]'); if (mc) mc.content = th.bg;
  if (AND && AND.setBarColor) try { AND.setBarColor(th.bg, light); } catch (e) {}
}

/* ---------- tampilan ---------- */
const accOf = () => { if (!ACC) return null; const f = ACC.filter && ACC.filter.M1 && ACC.filter.M1['terbaik + spread 41 pips'], o = ACC.hasil && ACC.hasil.M1; return f ? { ...f, mode: 'aturan baru, sudah dipotong spread 41 pips', old: o } : o ? { ...o, mode: 'aturan lama' } : null; };
function accLine() {
  const a = accOf(); if (!a) return '';
  const pf = a.profit_factor, ok = pf >= 1.15, bad = pf < 1, col = ok ? C.UP : bad ? C.DN : C.WARN, lab = ok ? 'layak' : bad ? 'hati-hati' : 'netral';
  return `<div class="acc"><span>Akurasi historis M1</span><b>${String(a.winrate).replace('.', ',')}%</b><span class="tagx" style="color:${col};border-color:${col}">PF ${String(pf).replace('.', ',')} · ${lab}</span></div>`;
}
const LV = () => ({ good: C.UP, bad: C.DN, warn: C.WARN, info: C.th.accent });
function alertRow(a) { const c = LV()[a.level]; return `<div class="arow"><span class="adot" style="background:${c}"></span><div class="atx"><b>${esc(a.title)}</b><span>${esc(a.text)}</span></div><span class="atm">${stamp(a.t)}</span></div>`; }

function revBlock(s, rv) {
  if (!rv) return '';
  const { UP, DN, WARN } = C, col = rv.count >= 3 ? (rv.prog < 0 ? DN : WARN) : rv.count === 2 ? WARN : UP;
  const bars = [0, 1, 2, 3].map(k => `<i style="background:${k < rv.count ? col : 'var(--line)'}"></i>`).join('');
  return `<div class="rev"><div class="revh"><span>Bahaya berbalik</span><b style="color:${col}">${rv.level} · ${rv.count}/4</b></div><div class="revb">${bars}</div>
    <div class="revs">${rv.signs.map(x => `<div class="${x.on ? 'on' : ''}"><span style="color:${x.on ? col : 'var(--muted)'}">${x.on ? '●' : '○'}</span>${esc(x.text)}</div>`).join('')}</div></div>
    ${rv.lockPrice != null ? `<div class="lock">Profit minimal yang dijaga (trailing): <b>${fpips(rv.lock)}</b> di ${fmt(rv.lockPrice)}. Kalau harga turun ke sana, aplikasi menyuruh cut.</div>` : ''}`;
}

function signalCard(A) {
  const s = S.sig, { UP, DN, NEU } = C;
  if (!marketOpen()) {
    const t = nextOpen(), act = s && s.status === 'aktif';
    return `<section class="card"><div class="crow"><div class="cl"><span class="big" style="color:${NEU}">PASAR TUTUP</span></div></div>
      <p class="note">Pasar emas buka lagi <b style="color:var(--text)">${fmtOpen(t)}</b>, dalam <b class="mono" id="opencd" style="color:var(--acc)">${fmtLeft(t - Date.now())}</b>. Selama tutup, sinyal dan peringatan dijeda.</p>
      ${act ? `<div class="adv"><b>Posisi ${s.dir > 0 ? 'BUY' : 'SELL'} M1 masih tercatat.</b> Entry ${fmt(s.entry)} · SL ${fmt(s.sl)}. Waspadai gap harga saat pasar buka.</div>` : ''}</section>`;
  }
  if (!A) { const d = DATA[TF]; return `<section class="card"><div class="muted">${d && d.err ? 'Gagal memuat: ' + esc(d.err) : 'Memuat data M1…'}</div>${d && d.err ? '<button type="button" class="btn" data-act="retry" style="margin-top:12px">Coba lagi</button>' : ''}</section>`; }
  if (!s || s.status !== 'aktif') {
    return `<section class="card">
      <div class="crow"><div class="cl"><span class="big" style="color:${NEU}">TUNGGU</span><span class="chip2">Skor ${A.score > 0 ? '+' : ''}${A.score}/4</span></div></div>
      <p class="note">Belum ada setup. Sinyal M1 dinilai tiap candle tutup: skor ±2, searah tren M15 dan <b>H1</b>, dan hanya di sesi London/New York (14:00–04:00 WIB).${S.filt ? ` Sekarang: H1 ${S.filt.h1 > 0 ? 'naik' : S.filt.h1 < 0 ? 'turun' : 'netral'}, sesi ${S.filt.ses ? 'aktif' : 'tutup'}.` : ''}</p>
      <div class="pts">${A.parts.map(p => { const c = p.v > 0 ? UP : p.v < 0 ? DN : NEU; return `<span class="pt" style="color:${c};border-color:${c}55">${p.v > 0 ? '▲' : p.v < 0 ? '▼' : '•'} ${p.label.split(' ')[0]}</span>`; }).join('')}</div>
      ${s && s.status === 'selesai' ? `<div class="muted s12" style="margin-top:10px">Terakhir: ${s.dir > 0 ? 'BUY' : 'SELL'} selesai (${esc(s.reason)}) ${fpips((s.exit - s.entry) * s.dir)}</div>` : ''}
      ${accLine()}<button type="button" class="btn" data-act="detail" style="margin-top:12px;width:100%">Detail kondisi M1</button></section>`;
  }
  const d = s.dir, col = d > 0 ? UP : DN, price = A.live.c, prog = (price - s.entry) * d, rv = s.rev;
  const cut = rv && rv.action;
  const banner = cut ? `<div class="cutban ${cut}" role="alert"><span>HARGA BERBALIK ARAH</span><b>${cut === 'profit' ? 'Cut profit sekarang' : 'Cut loss lebih awal'}</b>
      <p>${cut === 'profit' ? `Tutup di ${fmt(price)} untuk mengunci <strong style="color:${UP}">${fpips(prog)}</strong> tanpa menunggu ${s.stage >= 1 ? 'TP berikutnya' : 'TP1'}.` : `Tutup di ${fmt(price)} (${fpips(prog)}) sebelum menyentuh SL ${fmt(s.sl)} (${fpips(s.sl - s.entry)}).`} ${rv.count}/4 tanda berbalik menyala.</p></div>` : '';
  const tpCell = (k, v) => `<div class="box"><span style="color:${UP}">TP${k}${s.stage >= k ? ' ✓' : ''}</span><b class="mono">${fmt(v)}</b><em>${fpips(v - s.entry)}</em></div>`;
  return `<section class="card" style="border-color:${(cut ? (cut === 'loss' ? DN : C.WARN) : col)}88">
    <div class="crow"><div class="cl"><div><div class="muted s11">POSISI M1 · ${stamp(s.t)}</div><span class="big" style="color:${col}">${d > 0 ? 'BUY' : 'SELL'}</span></div></div>
      <div class="cr"><div class="mono" style="font-size:18px;font-weight:600;color:${prog >= 0 ? UP : DN}">${fpips(prog)}</div><div class="muted s11">puncak ${fpips(s.peak)}</div></div></div>
    ${banner}
    ${revBlock(s, rv)}
    <div class="grid3"><div class="box"><span>Entry</span><b class="mono">${fmt(s.entry)}</b></div>
      <div class="box"><span style="color:${s.stage ? UP : DN}">Stop Loss${s.stage >= 2 ? ' (TP1)' : s.stage >= 1 ? ' (entry)' : ''}</span><b class="mono">${fmt(s.sl)}</b></div>
      ${tpCell(s.stage >= 2 ? 3 : s.stage >= 1 ? 2 : 1, s.stage >= 2 ? s.tp3 : s.stage >= 1 ? s.tp2 : s.tp1)}</div>
    ${!cut ? `<div class="adv"><b>Saran:</b> ${esc(s.advice)}</div>` : ''}
    ${accLine()}
    <div class="btns"><button type="button" class="btn ${cut ? 'pri' : ''}" data-act="closeSig">${cut ? 'Sudah saya cut' : 'Tutup manual'}</button><button type="button" class="btn" data-act="detail">Detail sinyal</button></div>
  </section>`;
}

function tabSignal() {
  const A = getA(TF);
  const latest = S.alerts.slice(0, 3).map(alertRow).join('') || '<div class="muted s12" style="padding:10px 0">Belum ada info. Sinyal baru, TP, SL dan saran cut saat berbalik muncul di sini.</div>';
  return `${signalCard(A)}
  <section class="sec"><div class="sech"><span>Info terbaru</span>${S.alerts.length > 3 ? '<button type="button" class="lnk" data-act="tab" data-k="hist">Lihat semua</button>' : ''}</div>${latest}</section>`;
}

function viewDetail() {
  const A = getA(TF), H = getA(HTF), s = S.sig && S.sig.status === 'aktif' ? S.sig : null, { UP, DN, NEU } = C;
  const why = ((s && s.parts) || (A ? A.parts : [])).map(p => `<div class="drow"><span>${p.label}<em>${esc(p.info)}</em></span><b style="color:${p.v > 0 ? UP : p.v < 0 ? DN : NEU}">${p.v > 0 ? '▲ Naik' : p.v < 0 ? '▼ Turun' : '• Netral'}</b></div>`).join('')
    + `<div class="drow"><span>Konfirmasi M15<em>${H ? (H.trend > 0 ? 'tren M15 naik' : H.trend < 0 ? 'tren M15 turun' : 'tren M15 netral') : 'memuat'}</em></span><b style="color:${!H ? NEU : s ? (H.trend !== -s.dir ? UP : DN) : NEU}">${!H ? '…' : s ? (H.trend !== -s.dir ? '✓ Searah' : '✗ Melawan') : (H.trend > 0 ? '▲' : H.trend < 0 ? '▼' : '•')}</b></div>`;
  const ses = session(), atrP = A ? pips(A.atr) : 0, vol = A ? (A.atr > 1.4 * A.atrMed ? 'tinggi' : A.atr < 0.7 * A.atrMed ? 'rendah' : 'normal') : '';
  const plan = s ? [['TP3 · sisa', s.tp3, UP], ['TP2 · cut 30%', s.tp2, UP], ['TP1 · cut 50%', s.tp1, UP], ['Entry', s.entry, null], ['Stop Loss', s.sl0, DN]]
    .map(([l, v, c]) => `<div class="prow ${c ? '' : 'ent'}"><span style="${c ? 'color:' + c : ''}">${l}</span><span class="mono">${fmt(v)}</span><span class="muted">${c ? usd(v - s.entry) : 'R:R 1:3'}</span></div>`).join('') : '';
  const a = accOf();
  return `<div class="dhead"><button type="button" class="bk" data-act="back" aria-label="Kembali">${ICON(IC.back)}</button><div><h1>Detail ${s ? 'sinyal' : 'kondisi'} M1</h1><div class="muted s12">${s ? (s.dir > 0 ? 'BUY' : 'SELL') + ' · dibuka ' + stamp(s.t) : 'belum ada posisi'}</div></div></div>
  <section class="sec"><div class="sech"><span>${s ? 'Kenapa ' + (s.dir > 0 ? 'BUY' : 'SELL') + ' (saat sinyal muncul)' : 'Kondisi indikator sekarang'}</span>${s ? `<span>skor ${s.score > 0 ? '+' : ''}${s.score}/4</span>` : A ? `<span>skor ${A.score > 0 ? '+' : ''}${A.score}/4</span>` : ''}</div><div class="dcard">${why || '<div class="muted s12">Memuat…</div>'}</div></section>
  <section class="sec"><div class="sech"><span>Filter sinyal</span></div><div class="dcard">
    <div class="drow"><span>Tren H1<em>sinyal M1 wajib searah</em></span><b style="color:${!getA('H1') ? NEU : getA('H1').trend > 0 ? UP : getA('H1').trend < 0 ? DN : NEU}">${!getA('H1') ? '…' : getA('H1').trend > 0 ? '▲ Naik' : getA('H1').trend < 0 ? '▼ Turun' : '• Netral'}</b></div>
    <div class="drow"><span>Sesi London + New York<em>14:00–04:00 WIB</em></span><b style="color:${(h => h >= 7 && h < 21)(new Date().getUTCHours()) ? UP : NEU}">${(h => h >= 7 && h < 21)(new Date().getUTCHours()) ? '✓ Aktif' : '• Di luar sesi'}</b></div></div></section>
  <section class="sec"><div class="sech"><span>Kondisi pasar</span></div><div class="grid2">
    <div class="box"><span>Sesi</span><b>${ses.name}</b><em>${ses.note}</em></div>
    <div class="box"><span>Volatilitas M1 (ATR 14)</span><b class="mono">${atrP.toLocaleString('id-ID')} pips</b><em>${vol}</em></div></div></section>
  ${s ? `<section class="sec"><div class="sech"><span>Rencana posisi (contoh 0,01 lot = $0,01/pip)</span></div><div class="dcard">${plan}</div></section>` : ''}
  <section class="sec"><div class="sech"><span>Kapan disarankan cut sebelum TP</span></div><div class="dcard rules">
    <p><b style="color:var(--warn)">Cut profit</b>: setelah profit mencapai 1R (sejauh jarak SL), kalau profit turun 50% dari puncaknya, aplikasi menyuruh tutup tanpa menunggu TP.</p>
    <p><b>Rugi</b> ditahan sampai SL, karena di backtest cut loss lebih awal justru memperburuk hasil.</p>
    <p class="muted s12">Sinyal M1 hanya diambil kalau searah tren H1 dan di sesi London/New York. Tanda berbalik lain (2 candle berlawanan, MACD, CHoCH) ditampilkan sebagai info.</p></div></section>
  ${a ? `<section class="sec warnbox"><b>Akurasi historis M1 (${a.mode}): ${String(a.winrate).replace('.', ',')}% · PF ${String(a.profit_factor).replace('.', ',')}</b>
    <p>${a.old ? `Aturan lama: ${String(a.old.winrate).replace('.', ',')}% · PF ${String(a.old.profit_factor).replace('.', ',')}. ` : ''}Backtest ${a.sinyal} sinyal, ${a.dari} s/d ${a.sampai}, data ${esc(ACC.simbol || '')}. Belum termasuk spread; hasil masa lalu bukan jaminan.</p></section>` : ''}`;
}

function tabHist() {
  const { UP, DN } = C, H = S.hist;
  const won = H.filter(h => h.pips > 0).length, sum = H.reduce((a, h) => a + h.pips, 0), a = accOf();
  const rows = H.slice(0, 80).map(h => `<div class="hrow"><div><b style="color:${h.dir > 0 ? UP : DN}">${h.dir > 0 ? 'BUY' : 'SELL'}</b> <span class="muted s12">${stamp(h.t)}</span><div class="muted s12">${fmt(h.entry)} → ${fmt(h.exit)} · ${esc(h.reason)}</div></div><span class="mono" style="color:${h.pips >= 0 ? UP : DN};font-weight:600">${(h.pips > 0 ? '+' : '') + h.pips.toLocaleString('id-ID')}</span></div>`).join('');
  return `<div class="grid2">
    <div class="box"><span>Sinyal M1 selesai</span><b>${H.length}</b><em>${won} untung · ${H.length - won} rugi/impas</em></div>
    <div class="box"><span>Total</span><b class="mono" style="color:${sum >= 0 ? UP : DN}">${(sum > 0 ? '+' : '') + sum.toLocaleString('id-ID')} pips</b><em>${usd(sum / 100)} per 0,01 lot</em></div></div>
  ${a ? `<section class="sec"><div class="sech"><span>Akurasi historis M1 (backtest)</span></div><div class="grid2">
    <div class="box"><span>${a.mode}</span><b>${String(a.winrate).replace('.', ',')}%</b><em>PF ${String(a.profit_factor).replace('.', ',')} · ${a.sinyal} sinyal</em></div>
    ${a.old ? `<div class="box"><span>aturan lama</span><b>${String(a.old.winrate).replace('.', ',')}%</b><em>PF ${String(a.old.profit_factor).replace('.', ',')} · ${a.old.sinyal} sinyal</em></div>` : ''}</div></section>` : ''}
  <section class="sec"><div class="sech"><span>Riwayat sinyal M1</span></div>${rows || '<div class="muted s12" style="padding:10px 0">Belum ada sinyal yang selesai.</div>'}</section>
  <section class="sec"><div class="sech"><span>Semua info &amp; peringatan</span></div>${S.alerts.slice(0, 60).map(alertRow).join('') || '<div class="muted s12" style="padding:10px 0">Belum ada.</div>'}</section>`;
}

function tabSet() {
  const src = SOURCES[S.src];
  return `<section class="sec"><div class="sech"><span>Tema warna</span></div>
    <div class="themes">${Object.keys(THEMES).map(k => `<button type="button" class="thm ${k === S.theme ? 'on' : ''}" data-act="theme" data-k="${k}" aria-pressed="${k === S.theme}"><span style="background:${THEMES[k].bg};border-color:${THEMES[k].line}"><i style="background:${THEMES[k].accent}"></i></span>${THEMES[k].label}</button>`).join('')}</div></section>
  <section class="sec"><div class="sech"><span>Sumber data</span></div>
    <div class="seg2">${Object.keys(SOURCES).map(k => `<button type="button" class="${S.src === k ? 'on' : ''}" data-act="src" data-k="${k}" aria-pressed="${S.src === k}">${SOURCES[k].label}</button>`).join('')}</div>
    <div class="muted s12" style="margin-top:8px">${src.note}</div>
    ${S.src === 'twelve' ? `<div class="quota"><span>Kuota hari ini (dari HP ini)</span><b class="mono">${S.use && S.use.d === new Date().toISOString().slice(0, 10) ? S.use.n : 0} / 800</b><span class="muted s11">Reset setiap 07:00 WIB.</span></div>
      <div class="muted s12" style="margin-top:8px">${tdKey() ? '✓ API key tersimpan di HP ini.' : 'Belum ada API key. Daftar gratis di Twelve Data, lalu tempel key di bawah.'}</div>
      <label class="fld">API key Twelve Data<input type="text" autocomplete="off" spellcheck="false" value="${esc(S.tdKey)}" data-key="td" placeholder="tempel API key di sini"></label>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn" data-act="saveKey">Simpan &amp; muat ulang</button><button type="button" class="btn" data-act="openUrl" data-k="https://twelvedata.com/register">Daftar Twelve Data</button></div>` : ''}
  </section>
  <section class="sec"><div class="sech"><span>Periode indikator</span></div>
    <div class="flds">${[['ma1', 'MA cepat', 2, 200], ['ma2', 'MA lambat', 2, 200], ['rsi', 'RSI', 2, 50]].map(([k, lab, a, b]) => `<label class="fld">${lab}<input type="number" inputmode="numeric" min="${a}" max="${b}" value="${esc(S.per[k])}" data-per="${k}"></label>`).join('')}</div>
    <button type="button" class="btn" data-act="resetPer">Kembalikan 20 / 50 / 14</button>
    <div class="muted s11" style="margin-top:6px">Akurasi historis dihitung dengan 20 / 50 / 14.</div></section>
  <section class="sec"><div class="sech"><span>Notifikasi</span></div>
    <button type="button" class="tgl ${S.notif ? 'on' : ''}" data-act="notif" aria-pressed="${S.notif}">${ICON(IC.bell, 18)}<span>Sinyal, TP, SL, cut saat berbalik</span><i></i></button>
    <button type="button" class="btn" data-act="clearLog" style="margin-top:10px">Hapus info &amp; riwayat</button></section>
  <section class="sec"><div class="sech"><span>Aplikasi</span></div>
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><span class="muted s12">vnxytech ${VERSION}</span>${AND ? '<button type="button" class="btn" data-act="checkUpdate">Cek update</button>' : ''}</div>
    <div class="muted s11" style="margin-top:10px">Sinyal dibuat otomatis dari aturan indikator, bukan saran investasi. Trading emas berisiko tinggi; selalu pakai stop loss dan atur lot sendiri.</div></section>`;
}


/* ---------- Bot auto-trade (server Netlify + MetaApi, akun MT5 demo) ---------- */
const BOT = (() => { const b = load_('vnxyBot'); return { url: b.url || '', key: b.key || '', st: null, err: '', busy: false, at: 0, form: null, draft: {} }; })();
const botSave = () => { try { localStorage.setItem('vnxyBot', JSON.stringify({ url: BOT.url, key: BOT.key })); } catch (e) {} };
const botBase = () => BOT.url.replace(/\/+$/, '');
async function botCall(path, body) {
  const t = await httpReq(body ? 'POST' : 'GET', botBase() + '/api/' + path, { 'x-bot-key': BOT.key }, body ? JSON.stringify(body) : '');
  let j; try { j = JSON.parse(t); } catch (e) { throw new Error('Balasan server bukan JSON. Cek alamat server.'); }
  if (j.error) throw new Error(j.error);
  return j;
}
async function botRefresh(quiet) {
  if (!BOT.url || !BOT.key) return;
  try { BOT.st = await botCall('status'); BOT.err = BOT.st.error || ''; BOT.at = Date.now(); }
  catch (e) { BOT.err = e.message; }
  if (S.tab === 'bot' && !typing()) render(); else if (S.tab === 'bot') renderPending = true;
}
setInterval(() => { if (S.tab === 'bot' && document.visibilityState !== 'hidden') botRefresh(true); }, 20000);
const money = (v, cur) => v == null ? '—' : (+v).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + (cur ? ' ' + cur : '');
function tabBot() {
  const { UP, DN, NEU } = C;
  if (!BOT.url || !BOT.key || BOT.form) return `<section class="sec"><div class="sech"><span>Sambungkan server bot</span></div>
    <p class="muted s12" style="margin:0 0 10px">Bot jalan di server Netlify Anda (tiap menit) dan trading di akun MT5 <b>demo</b> lewat MetaApi. Posisinya muncul di aplikasi MT5 di HP Anda.</p>
    <label class="fld"><span>Alamat server</span><input type="url" data-bot="url" placeholder="https://nama-bot.netlify.app" value="${esc(BOT.draft.url ?? BOT.url)}" autocomplete="off"></label>
    <label class="fld"><span>Kunci bot (BOT_KEY)</span><input type="password" data-bot="key" placeholder="kunci yang Anda isi di Netlify" value="${esc(BOT.draft.key ?? BOT.key)}" autocomplete="off"></label>
    <div class="btns"><button type="button" class="btn pri" data-act="botConnect">Sambungkan</button>${BOT.form && BOT.url ? '<button type="button" class="btn" data-act="botCancel">Batal</button>' : ''}</div>
    ${BOT.err ? `<p class="s12" style="color:${DN}">${esc(BOT.err)}</p>` : ''}</section>`;
  const j = BOT.st;
  if (!j) return `<section class="sec"><p class="note">${BOT.err ? `<span style="color:${DN}">${esc(BOT.err)}</span>` : 'Memuat status bot…'}</p><div class="btns"><button type="button" class="btn" data-act="botRefresh">Coba lagi</button><button type="button" class="btn" data-act="botForm">Ubah server</button></div></section>`;
  const a = j.account, c = j.cfg, st = j.state || {}, on = c.enabled, beatAge = st.beat ? (Date.now() - st.beat) / 6e4 : 99;
  const pl = a && st.dayStart != null ? a.equity - st.dayStart : null;
  return `<section class="sec"><div class="card">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><div><div class="muted s11">Bot M1 · ${esc(c.symbol)}</div><div class="big" style="font-size:22px;color:${on ? UP : NEU}">${on ? '● Menyala' : '○ Mati'}</div></div>
      <button type="button" class="tgl ${on ? 'on' : ''}" data-act="botToggle" aria-pressed="${on}" ${BOT.busy || (a && a.live && !j.allowLive) ? 'disabled' : ''}><span>${on ? 'Matikan' : 'Nyalakan'}</span><i></i></button></div>
    <div class="muted s12" style="margin-top:6px">${esc(st.status || '—')}${beatAge > 3 ? ` · <span style="color:${DN}">server belum berdetak ${beatAge > 60 ? '> 1 jam' : Math.round(beatAge) + ' menit'}</span>` : ''}</div>
    ${BOT.err ? `<div class="s12" style="color:${DN};margin-top:6px">${esc(BOT.err)}</div>` : ''}
    ${!j.metaapi ? `<div class="warnbox" style="margin-top:8px">Isi METAAPI_TOKEN dan METAAPI_ACCOUNT_ID di pengaturan Netlify dulu.</div>` : ''}
    ${a && a.live ? `<div class="warnbox" style="margin-top:8px">Akun ini <b>LIVE</b>. Bot dikunci untuk akun demo, jadi tidak akan membuka order.</div>` : ''}
  </div></section>
  ${a ? `<section class="sec"><div class="sech"><span>Akun MT5</span><span class="muted s11">${a.live ? 'LIVE' : 'DEMO'}</span></div><div class="dcard">
    <div class="drow"><span>Broker<em>${esc(a.server || '')}</em></span><b>${esc(a.broker || '—')}</b></div>
    <div class="drow"><span>Login</span><b class="mono">${esc(a.login)}</b></div>
    <div class="drow"><span>Balance</span><b class="mono">${money(a.balance, a.currency)}</b></div>
    <div class="drow"><span>Equity</span><b class="mono">${money(a.equity, a.currency)}</b></div>
    <div class="drow"><span>Hasil hari ini<em>${st.dayN || 0} trade · batas rugi ${c.dailyLoss}%</em></span><b class="mono" style="color:${pl == null ? NEU : pl >= 0 ? UP : DN}">${pl == null ? '—' : (pl >= 0 ? '+' : '') + money(pl)}</b></div></div></section>` : ''}
  <section class="sec"><div class="sech"><span>Posisi bot</span><span class="muted s11">${j.positions.length}</span></div>
    ${j.positions.length ? j.positions.map(p => { const b = /BUY/.test(p.type); return `<div class="dcard" style="margin-bottom:8px">
      <div class="drow"><span><b style="color:${b ? UP : DN}">${b ? 'BUY' : 'SELL'}</b> ${esc(p.symbol)} · ${p.volume} lot</span><b class="mono" style="color:${p.profit >= 0 ? UP : DN}">${p.profit >= 0 ? '+' : ''}${money(p.profit)}</b></div>
      <div class="drow"><span>Entry → sekarang</span><b class="mono">${fmt(p.openPrice)} → ${fmt(p.currentPrice)}</b></div>
      <div class="drow"><span>SL / TP</span><b class="mono">${p.stopLoss ? fmt(p.stopLoss) : '—'} / ${p.takeProfit ? fmt(p.takeProfit) : '—'}</b></div></div>`; }).join('') : '<p class="note">Belum ada posisi. Bot membuka order saat sinyal M1 searah tren H1, di sesi London/New York.</p>'}
    <button type="button" class="btn" data-act="botKill" style="width:100%;border-color:${DN};color:${DN};margin-top:4px">STOP DARURAT: tutup semua posisi bot &amp; matikan</button></section>
  <section class="sec"><div class="sech"><span>Pengaturan bot</span></div>
    <label class="fld"><span>Simbol di broker Anda<em>mis. XAUUSD, XAUUSD.m, GOLD</em></span><input data-botcfg="symbol" value="${esc(BOT.draft.symbol ?? c.symbol)}" autocomplete="off"></label>
    <label class="fld"><span>Risiko per trade (% balance)<em>0,1–5</em></span><input type="number" step="0.1" min="0.1" max="5" data-botcfg="risk" value="${esc(BOT.draft.risk ?? c.risk)}"></label>
    <label class="fld"><span>Batas rugi harian (%)<em>bot berhenti sampai besok</em></span><input type="number" step="1" min="1" max="20" data-botcfg="dailyLoss" value="${esc(BOT.draft.dailyLoss ?? c.dailyLoss)}"></label>
    <label class="fld"><span>Maks. trade per hari</span><input type="number" step="1" min="1" max="50" data-botcfg="maxTrades" value="${esc(BOT.draft.maxTrades ?? c.maxTrades)}"></label>
    <button type="button" class="tgl ${c.session ? 'on' : ''}" data-act="botSes" aria-pressed="${c.session}"><span>Hanya sesi London + New York (14:00–04:00 WIB)</span><i></i></button>
    <div class="btns" style="margin-top:10px"><button type="button" class="btn pri" data-act="botSaveCfg" ${BOT.busy ? 'disabled' : ''}>Simpan pengaturan</button><button type="button" class="btn" data-act="botForm">Ubah server</button></div></section>
  <section class="sec"><div class="sech"><span>Log bot</span><span class="muted s11">${BOT.at ? hhmm(BOT.at) : ''}</span></div>
    ${(st.log || []).length ? `<div class="dcard">${st.log.slice(0, 30).map(l => `<div class="drow" style="align-items:flex-start"><span class="mono s11 muted" style="flex:none">${hhmm(l.t)}</span><span class="s12" style="text-align:right;color:${l.kind === 'bad' ? DN : l.kind === 'good' ? UP : l.kind === 'warn' ? 'var(--warn)' : 'inherit'}">${esc(l.text)}</span></div>`).join('')}</div>` : '<p class="note">Belum ada catatan.</p>'}
    <div class="muted s11" style="margin-top:10px">Backtest M1 aturan ini setelah spread masih rugi (PF di bawah 1). Pakai akun demo untuk menguji; jangan pindah ke akun live sebelum hasil demo terbukti untung.</div></section>`;
}
async function botAct(fn, okMsg) { BOT.busy = true; render(); try { await fn(); if (okMsg) toast(okMsg); } catch (e) { toast(e.message); BOT.err = e.message; } BOT.busy = false; await botRefresh(); }

function render() {
  renderPending = false;
  applyTheme();
  const { UP, DN } = C, src = effSrc(), d = DATA[TF];
  const live = d && d.c.length ? d.c[d.c.length - 1] : null, ref = d && d.c.length > 60 ? d.c[d.c.length - 61].c : null, ch = live && ref ? live.c - ref : 0;
  const stat = d && d.err ? `<span style="color:${DN}">● ${esc(d.err)}</span>` : d && d.at ? `<span style="color:${UP}">●</span> ${hhmm(d.at)}` : '…';
  const detail = S.tab === 'sig' && S.view === 'detail';
  const body = detail ? viewDetail() : S.tab === 'hist' ? tabHist() : S.tab === 'set' ? tabSet() : S.tab === 'bot' ? tabBot() : tabSignal();
  $('#app').innerHTML = `<div class="wrap">
  <header class="hd"><div class="brand"><img src="logo.png" alt="Logo vnxytech" width="36" height="36"><span>vnxytech</span></div><span class="muted s11" id="clock"></span></header>
  ${detail ? '' : S.tab === 'bot' ? '<h1 class="ttl">Bot MT5</h1>' : S.tab === 'set' ? '<h1 class="ttl">Atur</h1>' : S.tab === 'hist' ? '<h1 class="ttl">Riwayat M1</h1>' : `
  <div class="px"><div class="muted s12">${SOURCES[src].short}${src !== S.src ? ' · cadangan' : ''} · ${stat}</div>
    <div class="pxr"><span class="mono pxv">${live ? fmt(live.c) : '—'}</span>${live && ref ? `<span style="color:${ch >= 0 ? UP : DN};font-weight:600;font-size:13px">${ch >= 0 ? '+' : ''}${(ch / ref * 100).toFixed(2)}% <span class="muted s11">1 jam</span></span>` : ''}</div></div>
  <div class="m1bar"><span class="m1">M1 · Scalping</span><span class="m1cd">candle tutup <b class="mono" id="cdown">–</b></span></div>
  ${S.src === 'twelve' && !tdKey() ? `<button type="button" class="keyban" data-act="tab" data-k="set"><b>Isi API key Twelve Data</b><span>Sekarang memakai PAXG (cadangan) yang selisih ribuan pips dari FXCM. Ketuk untuk mengisi key di Atur.</span></button>` : ''}`}
  ${body}
  </div>
  <nav class="nav" aria-label="Menu utama">${[['sig', 'Sinyal'], ['hist', 'Riwayat'], ['bot', 'Bot'], ['set', 'Atur']].map(([k, l]) => `<button type="button" class="${S.tab === k ? 'on' : ''}" data-act="tab" data-k="${k}" aria-current="${S.tab === k ? 'page' : 'false'}">${l}</button>`).join('')}</nav>`;
  renderUpd(); tick();
}

/* ---------- update aplikasi ---------- */
function renderUpd() {
  const el = $('#upd'), u = S.update;
  if (!u) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="updcard" role="dialog" aria-label="Update tersedia"><h3>Versi baru ${esc(u.version)} tersedia</h3><p>${esc(u.notes || 'Perbaikan dan fitur baru.')}</p>
    <div style="display:flex;flex-wrap:wrap;gap:8px"><button type="button" class="btn pri" data-act="doUpdate">${esc(S.dlState || 'Update sekarang')}</button><button type="button" class="btn" data-act="laterUpdate">Nanti</button></div></div>`;
}
let toastT = null;
function toast(msg) { const t = $('#toast'); if (!t) return; t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3500); }
window.vnxyUpdate = info => { if (!info) return toast('Aplikasi sudah versi terbaru (' + VERSION + ')'); S.update = info; S.dlState = ''; renderUpd(); };
window.vnxyStatus = msg => { if (S.update && msg) { S.dlState = msg; renderUpd(); } toast(msg); };

/* ---------- event ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const k = b.dataset.k, act = b.dataset.act;
  if (act === 'tab') { S.tab = k; S.view = 'main'; render(); window.scrollTo(0, 0); if (k === 'bot') botRefresh(); }
  else if (act === 'botConnect') { const u = (document.querySelector('[data-bot="url"]') || {}).value || '', ky = (document.querySelector('[data-bot="key"]') || {}).value || '';
    let url = u.trim(); if (url && !/^https:\/\//.test(url)) url = 'https://' + url.replace(/^http:\/\//, '');
    if (!url || !ky.trim()) { toast('Isi alamat server dan kunci bot'); return; }
    BOT.url = url; BOT.key = ky.trim(); BOT.form = null; BOT.draft = {}; BOT.st = null; BOT.err = ''; botSave(); render(); botRefresh(); }
  else if (act === 'botForm') { BOT.form = true; render(); }
  else if (act === 'botCancel') { BOT.form = null; render(); }
  else if (act === 'botRefresh') { BOT.err = ''; botRefresh(); }
  else if (act === 'botToggle') { if (!BOT.st) return; const on = !BOT.st.cfg.enabled; botAct(() => botCall('config', { enabled: on }), on ? 'Bot dinyalakan' : 'Bot dimatikan'); }
  else if (act === 'botSes') { if (!BOT.st) return; botAct(() => botCall('config', { session: !BOT.st.cfg.session })); }
  else if (act === 'botSaveCfg') { const v = n => (document.querySelector(`[data-botcfg="${n}"]`) || {}).value;
    botAct(() => botCall('config', { symbol: (v('symbol') || '').trim(), risk: +v('risk'), dailyLoss: +v('dailyLoss'), maxTrades: +v('maxTrades') }), 'Pengaturan bot disimpan').then(() => { BOT.draft = {}; render(); }); }
  else if (act === 'botKill') { if (!BOT.st) return; if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Ketuk sekali lagi untuk STOP'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.innerHTML = 'STOP DARURAT: tutup semua posisi bot &amp; matikan'; } }, 4000); return; }
    botAct(async () => { const r = await botCall('kill', {}); toast(`${r.closed} posisi ditutup, bot mati`); }); }
  else if (act === 'detail') { S.view = 'detail'; render(); window.scrollTo(0, 0); }
  else if (act === 'back') { S.view = 'main'; render(); window.scrollTo(0, 0); }
  else if (act === 'theme') { S.theme = k; save(); render(); }
  else if (act === 'src') { if (S.src !== k) { S.src = k; save(); restartData(); } }
  else if (act === 'saveKey') { const inp = document.querySelector('[data-key="td"]'); S.tdKey = (inp ? inp.value : '').trim(); save(); if (inp) inp.blur(); restartData(); toast('Memuat ulang data…'); }
  else if (act === 'openUrl') { if (AND && AND.openUrl) AND.openUrl(k); else window.open(k, '_blank'); }
  else if (act === 'resetPer') { S.per = { ...DEF_PER }; save(); render(); }
  else if (act === 'notif') { S.notif = !S.notif; save(); if (S.notif && AND && AND.requestNotify) AND.requestNotify(); render(); }
  else if (act === 'clearLog') { S.alerts = []; S.hist = []; save(); render(); }
  else if (act === 'retry') { refresh(true); }
  else if (act === 'closeSig') {
    const s = S.sig, A = getA(TF);
    if (s && s.status === 'aktif' && A) { const p = A.live.c, cut = s.rev && s.rev.action;
      closeSignal(s, p, cut === 'profit' ? 'Cut profit (berbalik)' : cut === 'loss' ? 'Cut loss awal' : 'Ditutup manual');
      pushAlert('info', cut ? 'Posisi di-cut' : 'Sinyal ditutup manual', `Keluar di ${fmt(p)} (${fpips((p - s.entry) * s.dir)}).`, false); save(); render(); }
  }
  else if (act === 'checkUpdate') { if (AND) { toast('Mengecek update…'); AND.checkUpdate(true); } }
  else if (act === 'doUpdate') { if (AND && S.update) { S.dlState = 'Menyiapkan unduhan…'; renderUpd(); AND.downloadUpdate(S.update.url, S.update.version); } }
  else if (act === 'laterUpdate') { S.update = null; renderUpd(); }
});
document.addEventListener('input', e => {
  const ds = e.target.dataset || {}; if (ds.botcfg || ds.bot) { BOT.draft[ds.botcfg || ds.bot] = e.target.value; return; }
  const k = ds.per; if (!k) return;
  S.per = { ...S.per, [k]: e.target.value }; save();
});
document.addEventListener('focusout', () => { setTimeout(() => { if (!typing() && renderPending) render(); }, 50); });

render();
if (AND && AND.requestNotify && S.notif) setTimeout(() => AND.requestNotify(), 800);
refresh(true).then(schedule);
if (AND && AND.checkUpdate) setTimeout(() => AND.checkUpdate(false), 1500);
