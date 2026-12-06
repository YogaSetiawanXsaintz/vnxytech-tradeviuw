'use strict';
/* vnxytech · Sinyal XAU/USD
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
const TFS = ['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1'];
const TFMS = { M1: 6e4, M5: 3e5, M15: 9e5, M30: 18e5, H1: 36e5, H4: 144e5, D1: 864e5 };
const HTF = { M1: 'M15', M5: 'M30', M15: 'H1', M30: 'H4', H1: 'H4', H4: 'D1', D1: null };
const BN_IV = { M1: '1m', M5: '5m', M15: '15m', M30: '30m', H1: '1h', H4: '4h', D1: '1d' };
const DEF_PER = { ma1: '20', ma2: '50', rsi: '14' };
const CONFIG = window.VNXY_CONFIG || {};
const ACC = window.VNXY_ACC || null; // hasil backtest yang ikut dikemas saat build
const SOURCES = {
  twelve:  { label: 'XAU/USD · Twelve Data', short: 'XAU/USD', note: 'Harga spot XAU/USD, paling dekat dengan FXCM (+67 s/d +113 pips saat dibandingkan). Update tiap 75 detik (M1: tiap 30 detik) untuk menghemat kuota gratis 800 kredit/hari.' },
  binance: { label: 'PAXG/USDT · Binance', short: 'PAXG/USDT', note: 'Cadangan tanpa API key. Harganya bisa selisih 1.500–2.100 pips dari FXCM, jangan dipakai untuk angka entry/SL/TP.' }
};

const ICON = (p, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const IC = {
  sig: '<path d="M3 12h4l3-8 4 16 3-8h4"/>', hist: '<path d="M12 8v4l3 2"/><circle cx="12" cy="12" r="9"/>',
  set: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  bell: '<path d="M6 8a6 6 0 0112 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 003.4 0"/>', chev: '<path d="M9 6l6 6-6 6"/>'
};

/* ---------- state ---------- */
const load_ = k => { try { return JSON.parse(localStorage.getItem(k) || '{}'); } catch (e) { return {}; } };
const saved = load_('vnxy4'), prev3 = load_('vnxy3');
const S = Object.assign({
  theme: prev3.theme && THEMES[prev3.theme] ? prev3.theme : 'gold', tf: TFS.includes(prev3.tf) ? prev3.tf : 'H1', per: prev3.per || { ...DEF_PER },
  src: 'twelve', tdKey: prev3.tdKey || '', sigs: {}, hist: prev3.hist || [], alerts: prev3.alerts || [], notif: prev3.notif !== false, notifAll: false, hf: 'all', use: {}
}, saved, { tab: 'sig', update: null, dlState: '', showWhy: false });
if (!THEMES[S.theme]) S.theme = 'gold';
if (!TFS.includes(S.tf)) S.tf = 'H1';
if (!SOURCES[S.src]) S.src = 'twelve';
const tdKey = () => (S.tdKey || CONFIG.tdKey || '').trim();
const effSrc = () => S.src === 'twelve' && tdKey() ? 'twelve' : 'binance';
const save = () => { try { localStorage.setItem('vnxy4', JSON.stringify({ theme: S.theme, tf: S.tf, per: S.per, src: S.src, tdKey: S.tdKey, sigs: S.sigs, hist: S.hist.slice(0, 150), alerts: S.alerts.slice(0, 80), notif: S.notif, notifAll: S.notifAll, hf: S.hf, use: S.use })); } catch (e) {} };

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
const clampInt = (v, a, b, d) => { const x = parseInt(v, 10); return isNaN(x) ? d : clamp(x, a, b); };
const per = () => ({ ma1: clampInt(S.per.ma1, 2, 200, 20), ma2: clampInt(S.per.ma2, 2, 200, 50), rsi: clampInt(S.per.rsi, 2, 50, 14) });
const pad2 = n => String(n).padStart(2, '0');
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const hhmm = t => { const d = new Date(t); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); };
const stamp = t => { const d = new Date(t), today = new Date(); return (d.toDateString() === today.toDateString() ? '' : HARI[d.getDay()].slice(0, 3) + ' ' + d.getDate() + ' ' + BULAN[d.getMonth()] + ' ') + hhmm(t); };
function fmtLeft(ms) { if (ms < 0) ms = 0; const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? h + ':' + pad2(m) + ':' + pad2(x) : pad2(m) + ':' + pad2(x); }
function tick() {
  const now = new Date(), d = DATA[S.tf], ct = d && d.c.length ? d.c[d.c.length - 1].t + TFMS[S.tf] : null;
  const a = $('#clock'); if (a) a.textContent = HARI[now.getDay()] + ', ' + now.getDate() + ' ' + BULAN[now.getMonth()] + ' · ' + pad2(now.getHours()) + ':' + pad2(now.getMinutes()) + ':' + pad2(now.getSeconds());
  const b = $('#cdown'); if (b) b.textContent = !marketOpen(now) ? 'pasar tutup' : ct ? (ct - now > 0 ? 'tutup dalam ' + fmtLeft(ct - now) : 'menunggu candle baru') : '';
  const o = $('#opencd'); if (o) { const t = nextOpen(); o.textContent = fmtLeft(t - now); if (marketOpen(now)) render(); }
}
/* Jam pasar emas (waktu New York): buka Minggu 18:00, tutup Jumat 17:00, jeda harian 17:00–18:00. */
const NYF = (() => { try { return new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }); } catch (e) { return null; } })();
function marketOpen(d) {
  d = d || new Date();
  let wd, h;
  if (NYF) { const p = {}; NYF.formatToParts(d).forEach(x => { p[x.type] = x.value; }); wd = p.weekday; h = (+p.hour) % 24; }
  else { const u = new Date(d.getTime() - 5 * 36e5); wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][u.getUTCDay()]; h = u.getUTCHours(); }
  if (wd === 'Sat') return false;
  if (wd === 'Sun') return h >= 18;
  if (wd === 'Fri') return h < 17;
  return h !== 17;
}
function nextOpen() { let t = Math.ceil(Date.now() / 6e4) * 6e4; for (let k = 0; k < 4 * 24 * 60 && !marketOpen(new Date(t)); k++) t += 6e4; return t; }
const fmtOpen = t => { const d = new Date(t); return HARI[d.getDay()] + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ' WIB'; };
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
      const j = JSON.parse(await httpGet(`${h}/api/v3/klines?symbol=PAXGUSDT&interval=${BN_IV[tf]}&limit=${limit}`));
      if (!Array.isArray(j)) throw new Error(j && j.msg ? j.msg : 'Respons tidak dikenal');
      bnHost = (bnHost + k) % BN_HOSTS.length;
      return j.map(r => ({ t: r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4] }));
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('Binance tidak bisa dihubungi');
}
async function fetchTwelve(iv, size) {
  const day = new Date().toISOString().slice(0, 10); if (!S.use || S.use.d !== day) S.use = { d: day, n: 0 }; S.use.n++;
  const j = JSON.parse(await httpGet(`https://api.twelvedata.com/time_series?symbol=XAU/USD&interval=${iv}&outputsize=${size}&timezone=UTC&order=ASC&apikey=${encodeURIComponent(tdKey())}`));
  if (j.status === 'error' || !j.values) throw new Error(j.code === 429 ? 'Kuota Twelve Data per menit habis, coba lagi sebentar' : (j.message || 'Twelve Data menolak permintaan'));
  return j.values.map(v => ({ t: Date.parse(v.datetime.length <= 10 ? v.datetime + 'T00:00:00Z' : v.datetime.replace(' ', 'T') + 'Z'), o: +v.open, h: +v.high, l: +v.low, c: +v.close }))
    .filter(x => !isNaN(x.t)).sort((a, b) => a.t - b.t);
}
function merge(base, rows) {
  rows.forEach(r => { const L = base.length; let j = L - 1; while (j >= 0 && base[j].t > r.t) j--;
    if (j >= 0 && base[j].t === r.t) base[j] = r; else if (j === L - 1) base.push(r); });
}
function aggregate(c, ms) {
  const out = []; let cur = null;
  for (const x of c) { const k = Math.floor(x.t / ms) * ms;
    if (!cur || cur.t !== k) { cur = { t: k, o: x.o, h: x.h, l: x.l, c: x.c }; out.push(cur); } else { cur.h = Math.max(cur.h, x.h); cur.l = Math.min(cur.l, x.l); cur.c = x.c; } }
  return out;
}
const setData = (tf, c, err) => { const d = DATA[tf] || (DATA[tf] = { c: [], ver: 0 }); if (c) { d.c = c; d.err = null; d.at = Date.now(); } if (err) d.err = err; d.src = effSrc(); d.ver++; };

/* Twelve Data hemat kredit: M5 (5000 candle) jadi dasar M15–H4, D1 diambil terpisah. */
const TW = { base: [], baseAt: 0, day: [], dayAt: 0, m1: [] };
async function loadTwelve(full) {
  if (S.tf === 'M1') { // M1 diambil sendiri, hanya saat dipilih (lebih boros kuota)
    try { if (full || TW.m1.length < 100) TW.m1 = await fetchTwelve('1min', 1000); else merge(TW.m1, await fetchTwelve('1min', 3));
      if (TW.m1.length > 1300) TW.m1.splice(0, TW.m1.length - 1000); setData('M1', TW.m1.slice()); }
    catch (e) { setData('M1', null, e.message); }
  }
  try {
    const needBase = full || TW.base.length < 100 || S.tf !== 'M1' || Date.now() - TW.baseAt > 5 * 6e4;
    if (needBase) { if (full || TW.base.length < 100) TW.base = await fetchTwelve('5min', 5000); else merge(TW.base, await fetchTwelve('5min', 3)); TW.baseAt = Date.now(); }
    if (TW.base.length > 5400) TW.base.splice(0, TW.base.length - 5000);
    setData('M5', TW.base.slice());
    ['M15', 'M30', 'H1', 'H4'].forEach(tf => setData(tf, aggregate(TW.base, TFMS[tf])));
  } catch (e) { TFS.filter(t => t !== 'D1' && t !== 'M1').forEach(tf => setData(tf, null, e.message)); }
  if (full || !TW.day.length || Date.now() - TW.dayAt > 30 * 6e4) {
    try { const rows = await fetchTwelve('1day', full || !TW.day.length ? 300 : 3); if (full || !TW.day.length) TW.day = rows; else merge(TW.day, rows); TW.dayAt = Date.now(); setData('D1', TW.day.slice()); }
    catch (e) { setData('D1', null, e.message); }
  }
}
async function loadBinance(full) {
  for (const tf of TFS) {
    const d = DATA[tf]; if (!full && tf !== S.tf && tf !== HTF[S.tf] && d && d.at && Date.now() - d.at < 6e4) continue;
    try { const small = !full && d && d.c.length > 60; const rows = await fetchBinance(tf, small ? 3 : 300);
      if (small) { const c = d.c.slice(); merge(c, rows); setData(tf, c); } else setData(tf, rows); }
    catch (e) { setData(tf, null, e.message); }
  }
}
let pollT = null, busyLoad = false;
async function refresh(full) {
  if (busyLoad) return; busyLoad = true;
  try { if (effSrc() === 'twelve') await loadTwelve(full); else await loadBinance(full); }
  finally { busyLoad = false; }
  evaluate(); if (!typing()) render(); else renderPending = true;
}
function schedule() { clearTimeout(pollT); pollT = setTimeout(async () => { if (!document.hidden) await refresh(false); schedule(); }, effSrc() === 'twelve' ? (S.tf === 'M1' ? 30000 : 75000) : 5000); }
function restartData() { Object.keys(DATA).forEach(k => delete DATA[k]); TW.base = []; TW.day = []; TW.m1 = []; render(); refresh(true).then(schedule); }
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
function analyse(all, P, name) {
  const v = all.slice(0, -1), c = v.map(x => x.c), n = c.length, i = n - 1, close = c[i];
  const m1 = smaA(c, P.ma1)[i], m2 = smaA(c, P.ma2)[i], r = rsiA(c, P.rsi)[i], atr = atrA(v, 14)[i] || (v[i].h - v[i].l);
  const e12 = ema(c, 12), e26 = ema(c, 26), macd = c.map((_, k) => e12[k] - e26[k]), sg = ema(macd, 9), hist = macd[i] - sg[i];
  const smc = smcEvents(v), lastEv = smc[smc.length - 1], recentEv = lastEv && lastEv.b >= i - 20 ? lastEv : null;
  const trend = m1 == null || m2 == null ? 0 : close > m1 && m1 > m2 ? 1 : close < m1 && m1 < m2 ? -1 : 0;
  const parts = [
    { label: 'Tren', v: trend }, { label: 'MACD', v: hist > 0 ? 1 : -1 },
    { label: 'RSI', v: r == null ? 0 : r > 70 || r < 30 ? 0 : r >= 50 ? 1 : -1, info: r == null ? '' : r.toFixed(0) },
    { label: 'Struktur', v: recentEv ? recentEv.d : 0, info: recentEv ? recentEv.t : '' }];
  const score = parts.reduce((a, p) => a + p.v, 0);
  const lows = v.slice(-10).map(x => x.l), highs = v.slice(-10).map(x => x.h);
  return { name, n, closeT: v[i].t, close, live: all[all.length - 1], m1, m2, r, atr, hist, trend, parts, score, lastEv,
    verdict: score >= 2 ? 'Beli' : score <= -2 ? 'Jual' : 'Netral', swingLo: Math.min(...lows), swingHi: Math.max(...highs) };
}
function getA(tf) {
  const d = DATA[tf]; if (!d || d.c.length < 60) return null;
  const P = per(), key = d.ver + '|' + P.ma1 + '|' + P.ma2 + '|' + P.rsi;
  if (d.akey !== key) { d.A = analyse(d.c, P, tf); d.akey = key; }
  return d.A;
}

/* ---------- mesin sinyal & pemantau posisi (semua timeframe dipantau di latar) ---------- */
const sigKey = tf => effSrc() + ':' + (tf || S.tf);
function pushAlert(level, title, text, notify, tf) {
  tf = tf || S.tf;
  S.alerts.unshift({ t: Date.now(), level, title, text, tf }); S.alerts = S.alerts.slice(0, 80);
  const mine = tf === S.tf;
  if (mine) toast(title);
  if (!notify || !S.notif || (!mine && !S.notifAll)) return;
  if (AND && AND.notifyUser) { try { AND.notifyUser(title, text); } catch (e) {} }
  else if (navigator.vibrate) { try { navigator.vibrate(200); } catch (e) {} }
}
function makeSignal(A, dir, tf) {
  const p = A.live.c, atr = A.atr;
  let sl = dir > 0 ? Math.min(p - atr, A.swingLo - 0.2 * atr) : Math.max(p + atr, A.swingHi + 0.2 * atr);
  sl = dir > 0 ? Math.max(sl, p - 2.5 * atr) : Math.min(sl, p + 2.5 * atr);
  const R = Math.abs(p - sl);
  return { dir, tf, t: Date.now(), entry: p, sl, R, tp1: p + dir * R, tp2: p + dir * 2 * R, tp3: p + dir * 3 * R, score: A.score,
    status: 'aktif', stage: 0, flags: {}, advice: 'Tahan posisi. Pasang SL dan TP sesuai saran.' };
}
function closeSignal(s, price, reason) {
  s.status = 'selesai'; s.exit = price; s.exitT = Date.now(); s.reason = reason;
  S.hist.unshift({ dir: s.dir, tf: s.tf, entry: s.entry, exit: price, t: s.t, exitT: s.exitT, reason, pips: pips((price - s.entry) * s.dir) });
  S.hist = S.hist.slice(0, 150);
}
function evaluateTf(tf) {
  const A = getA(tf); if (!A) return;
  const H = HTF[tf] ? getA(HTF[tf]) : null;
  const key = sigKey(tf), price = A.live.c, live = A.live;
  if (Date.now() - live.t > 3 * TFMS[tf] + 10 * 6e4) return; // data basi, jangan menilai
  const al = (lv, ti, tx) => pushAlert(lv, ti, tx, true, tf);
  let s = S.sigs[key];
  if (s && s.status === 'aktif') {
    const d = s.dir, prog = (price - s.entry) * d, R = s.R, f = s.flags, nm = d > 0 ? 'BUY' : 'SELL';
    if ((price - s.sl) * d <= 0) {
      if (s.stage >= 1) { al('good', `${nm} ${tf} ditutup di SL yang sudah digeser`, `Harga ${fmt(price)} kembali ke ${fmt(s.sl)}. ${s.stage >= 2 ? 'Profit TP1 terkunci.' : 'Sisa posisi impas.'}`); closeSignal(s, s.sl, s.stage >= 2 ? 'SL di TP1' : 'Break even'); }
      else { al('bad', `CUT LOSS · ${nm} ${tf} kena SL`, `Harga ${fmt(price)} menyentuh SL ${fmt(s.sl)} (${fpips(s.sl - s.entry)}). Tutup posisi.`); closeSignal(s, s.sl, 'Stop Loss'); }
    } else if (prog >= 3 * R) { al('good', `TP3 tercapai · ${nm} ${tf}`, `Target penuh ${fpips(3 * R)}. Tutup semua posisi.`); closeSignal(s, s.tp3, 'TP3'); }
    else {
      if (prog >= 2 * R && s.stage < 2) { s.stage = 2; s.sl = s.tp1; s.advice = `Cut profit 30% lagi di TP2, SL sekarang di TP1 (${fmt(s.tp1)}).`; al('good', `TP2 tercapai · ${nm} ${tf}`, s.advice); }
      else if (prog >= R && s.stage < 1) { s.stage = 1; s.sl = s.entry; s.advice = `Cut profit 50% di TP1, SL digeser ke entry (${fmt(s.entry)}).`; al('good', `TP1 tercapai · ${nm} ${tf}`, s.advice); }
      if (s.stage === 0 && prog <= -0.5 * R && !f.half) { f.half = 1; s.advice = 'Harga berbalik. Pertimbangkan cut loss lebih awal atau kurangi lot.'; al('warn', `Waspada · ${nm} ${tf} melawan arah`, `Sudah ${fpips(prog)} dari entry, separuh jalan ke SL. ${s.advice}`); }
      const moveAgainst = d > 0 ? live.o - price : price - live.o;
      if (moveAgainst > 1.5 * A.atr && f.spike !== live.t) { f.spike = live.t; const up = prog > 0;
        s.advice = up ? 'Harga bergerak tiba-tiba. Amankan profit sekarang atau geser SL ke entry.' : 'Harga bergerak tiba-tiba melawan posisi. Pertimbangkan cut loss.';
        al(up ? 'warn' : 'bad', `Harga bergerak tiba-tiba · ${nm} ${tf}`, `${fpips(-moveAgainst)} melawan posisi dalam candle ini. ${s.advice}`); }
      if (A.closeT !== f.lastClose) { f.lastClose = A.closeT; const ev = A.lastEv;
        if (ev && ev.b >= A.n - 2 && ev.d === -d && ev.t === 'CHoCH' && !f['c' + ev.b]) { f['c' + ev.b] = 1; s.advice = prog > 0 ? 'Struktur berbalik. Cut profit sekarang.' : 'Struktur berbalik. Cut loss sebelum kena SL.';
          al(prog > 0 ? 'warn' : 'bad', `CHoCH ${ev.d > 0 ? 'naik' : 'turun'} · ${nm} ${tf}`, `${s.advice} (${fpips(prog)})`); }
        else if (A.score * d <= -1) { s.advice = prog > 0 ? 'Momentum melemah. Pertimbangkan cut profit sebagian.' : 'Momentum berbalik. Pertimbangkan cut loss.'; al('warn', `Momentum melemah · ${nm} ${tf}`, s.advice); } }
    }
  }
  const evalKey = 'eval:' + key;
  if (S.sigs[evalKey] === A.closeT) return;
  S.sigs[evalKey] = A.closeT;
  const htfOk = dir => !H || H.trend !== -dir;
  const want = A.score >= 2 && A.trend >= 0 && htfOk(1) ? 1 : A.score <= -2 && A.trend <= 0 && htfOk(-1) ? -1 : 0;
  s = S.sigs[key];
  if (want && !(s && s.status === 'aktif' && s.dir === want)) {
    if (s && s.status === 'aktif') { al('warn', `Sinyal berlawanan · tutup ${s.dir > 0 ? 'BUY' : 'SELL'} ${tf}`, `Tutup posisi lama di ${fmt(price)} (${fpips((price - s.entry) * s.dir)}).`); closeSignal(s, price, 'Sinyal berlawanan'); }
    const ns = makeSignal(A, want, tf); S.sigs[key] = ns;
    al('info', `Sinyal baru ${want > 0 ? 'BUY' : 'SELL'} · ${tf}`, `Entry ${fmt(ns.entry)} · SL ${fmt(ns.sl)} · TP1 ${fmt(ns.tp1)} · TP2 ${fmt(ns.tp2)} · TP3 ${fmt(ns.tp3)}`);
  }
}
function evaluate() {
  if (!marketOpen()) { save(); return; } // pasar emas tutup: sinyal & peringatan dijeda
  TFS.forEach(evaluateTf);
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

/* ---------- tampilan (desain B · Kartu Bersih) ---------- */
function accLine(tf) {
  const a = ACC && ACC.hasil && ACC.hasil[tf]; if (!a) return '';
  const pf = a.profit_factor, ok = pf >= 1.15, bad = pf < 1;
  const col = ok ? C.UP : bad ? C.DN : C.WARN, lab = ok ? 'layak' : bad ? 'hati-hati' : 'netral';
  return `<div class="acc"><span>Akurasi historis ${tf}</span><b>${String(a.winrate).replace('.', ',')}%</b><span class="tagx" style="color:${col};border-color:${col}">PF ${String(pf).replace('.', ',')} · ${lab}</span></div>`;
}
const LV = () => ({ good: C.UP, bad: C.DN, warn: C.WARN, info: C.th.accent });
function alertRow(a) { const c = LV()[a.level]; return `<div class="arow"><span class="adot" style="background:${c}"></span><div class="atx"><b>${esc(a.title)}</b><span>${esc(a.text)}</span></div><span class="atm">${stamp(a.t)}</span></div>`; }

function tabSignal() {
  const A = getA(S.tf), s = S.sigs[sigKey()], { UP, DN, NEU } = C;
  const dots = A ? A.parts.map(p => { const c = p.v > 0 ? UP : p.v < 0 ? DN : NEU; return `<span class="pt" style="color:${c};border-color:${c}55">${p.v > 0 ? '▲' : p.v < 0 ? '▼' : '•'} ${p.label}${p.info ? ' ' + p.info : ''}</span>`; }).join('') : '';
  let card;
  if (!marketOpen()) {
    const t = nextOpen(), act = s && s.status === 'aktif';
    card = `<section class="card">
      <div class="crow"><div class="cl"><span class="big" style="color:${NEU}">PASAR TUTUP</span></div></div>
      <p class="note">Pasar emas buka lagi <b style="color:var(--text)">${fmtOpen(t)}</b>, dalam <b class="mono" id="opencd" style="color:var(--acc)">${fmtLeft(t - Date.now())}</b>. Selama tutup, sinyal baru dan peringatan dijeda supaya tidak ada sinyal palsu.</p>
      ${act ? `<div class="adv"><b>Posisi ${s.dir > 0 ? 'BUY' : 'SELL'} ${s.tf} masih tercatat.</b> Entry ${fmt(s.entry)} · SL ${fmt(s.sl)} · TP1 ${fmt(s.tp1)}. Waspadai gap harga saat pasar buka.</div>` : ''}
      ${A ? `<div class="muted s12" style="margin-top:12px">Harga terakhir ${fmt(A.live.c)}${effSrc() === 'binance' ? ' (PAXG tetap bergerak di akhir pekan, abaikan)' : ''}</div>` : ''}
    </section>`;
  } else if (!A) { const d = DATA[S.tf]; card = `<section class="card"><div class="muted">${d && d.err ? 'Gagal memuat: ' + esc(d.err) : 'Memuat data ' + S.tf + '…'}</div>${d && d.err ? '<button type="button" class="btn" data-act="retry" style="margin-top:12px">Coba lagi</button>' : ''}</section>`; }
  else if (!s || s.status !== 'aktif') {
    const strength = Math.abs(A.score);
    card = `<section class="card">
      <div class="crow"><div class="cl"><span class="big" style="color:${NEU}">TUNGGU</span><span class="chip2">Skor ${A.score > 0 ? '+' : ''}${A.score}/4</span></div>
        <div class="cr"><div class="muted s11" id="cdown"></div></div></div>
      <p class="note">Belum ada setup yang memenuhi syarat. Sinyal dinilai tiap candle ${S.tf} tutup: perlu skor ±2, tren searah${HTF[S.tf] ? ', dan tidak melawan ' + HTF[S.tf] : ''}.</p>
      <div class="pts">${dots}</div>${accLine(S.tf)}
      ${s && s.status === 'selesai' ? `<div class="muted s12" style="margin-top:10px">Terakhir: ${s.dir > 0 ? 'BUY' : 'SELL'} selesai (${esc(s.reason)}) ${fpips((s.exit - s.entry) * s.dir)}</div>` : ''}
    </section>`;
  } else {
    const d = s.dir, col = d > 0 ? UP : DN, price = A.live.c, prog = (price - s.entry) * d;
    const nextK = s.stage >= 2 ? 3 : s.stage >= 1 ? 2 : 1, prev = s.stage >= 1 ? s.entry + d * s.stage * s.R : s.entry, target = s.entry + d * nextK * s.R;
    const pct = clamp((price - prev) * d / Math.abs(target - prev) * 100, 0, 100);
    const tp = (k, lab, v) => `<div class="tpr ${s.stage >= k ? 'done' : ''}"><span style="color:${s.stage >= k || nextK === k ? UP : 'var(--muted)'}">TP${k} · ${lab}${s.stage >= k ? ' ✓' : ''}</span><span class="mono">${fmt(v)}</span></div>`;
    card = `<section class="card" style="border-color:${col}66">
      <div class="crow"><div class="cl"><span class="big" style="color:${col}">${d > 0 ? 'BUY' : 'SELL'}</span><span class="chip2">${Math.abs(s.score) >= 3 ? 'Kuat' : 'Sedang'} · ${Math.abs(s.score)}/4</span></div>
        <div class="cr"><div class="mono" style="font-size:16px;font-weight:600;color:${prog >= 0 ? UP : DN}">${fpips(prog)}</div><div class="muted s11" id="cdown"></div></div></div>
      <div class="grid2"><div class="box"><span>Entry · ${stamp(s.t)}</span><b class="mono">${fmt(s.entry)}</b></div>
        <div class="box"><span style="color:${s.stage ? UP : DN}">Stop Loss${s.stage >= 2 ? ' (di TP1)' : s.stage >= 1 ? ' (di entry)' : ''}</span><b class="mono">${fmt(s.sl)}</b><em>${fpips(s.sl - s.entry)}</em></div></div>
      <div class="tps">${tp(1, 'cut 50%', s.tp1)}<div class="prog"><div style="width:${pct}%"></div></div>${tp(2, 'cut 30%', s.tp2)}${tp(3, 'sisa', s.tp3)}</div>
      <div class="adv"><b>Saran:</b> ${esc(s.advice)}</div>
      ${accLine(S.tf)}
      <button type="button" class="btn" data-act="closeSig" style="margin-top:12px;width:100%">Tutup sinyal manual</button>
    </section>`;
  }
  const latest = S.alerts.filter(a => a.tf === S.tf).slice(0, 3).map(alertRow).join('') || '<div class="muted s12" style="padding:10px 0">Belum ada info. Sinyal baru, TP, SL, cut profit dan cut loss muncul di sini.</div>';
  return `${card}
  <section class="sec"><div class="sech"><span>Info terbaru ${S.tf}</span><button type="button" class="lnk" data-act="histTf" data-k="${S.tf}">Riwayat ${S.tf}</button></div>${latest}</section>`;
}

function tabHist() {
  const { UP, DN } = C, f = S.hf || 'all', pick = x => f === 'all' || x.tf === f;
  const H = S.hist.filter(pick), AL = S.alerts.filter(pick);
  const chips = ['all', ...TFS].map(t => { const n = S.hist.filter(h => t === 'all' || h.tf === t).length;
    return `<button type="button" class="${f === t ? 'on' : ''}" data-act="hf" data-k="${t}" aria-pressed="${f === t}">${t === 'all' ? 'Semua' : t}${n ? `<small>${n}</small>` : ''}</button>`; }).join('');
  const won = H.filter(h => h.pips > 0).length, sum = H.reduce((a, h) => a + h.pips, 0);
  const rows = H.slice(0, 60).map(h => `<div class="hrow"><div><b style="color:${h.dir > 0 ? UP : DN}">${h.dir > 0 ? 'BUY' : 'SELL'}</b> <span class="muted s12">${h.tf} · ${stamp(h.t)}</span><div class="muted s12">${fmt(h.entry)} → ${fmt(h.exit)} · ${esc(h.reason)}</div></div><span class="mono" style="color:${h.pips >= 0 ? UP : DN};font-weight:600">${(h.pips > 0 ? '+' : '') + h.pips.toLocaleString('id-ID')}</span></div>`).join('');
  const act = (f === 'all' ? TFS : [f]).map(t => { const sg = S.sigs[sigKey(t)]; return sg && sg.status === 'aktif' ? `<div class="hrow"><div><b style="color:${sg.dir > 0 ? UP : DN}">${sg.dir > 0 ? 'BUY' : 'SELL'}</b> <span class="muted s12">${t} · ${stamp(sg.t)} · berjalan</span><div class="muted s12">Entry ${fmt(sg.entry)} · SL ${fmt(sg.sl)} · TP1 ${fmt(sg.tp1)}</div></div><button type="button" class="lnk" data-act="tf" data-k="${t}">Buka</button></div>` : ''; }).join('');
  const accTfs = f === 'all' ? TFS : [f];
  const acc = ACC && ACC.hasil ? `<section class="sec"><div class="sech"><span>Akurasi historis (backtest ${esc(ACC.simbol || '')})</span></div>
    <div class="accg">${accTfs.map(tf => { const a = ACC.hasil[tf]; if (!a) return ''; const c = a.profit_factor >= 1.15 ? UP : a.profit_factor < 1 ? DN : C.WARN;
      return `<div class="accc"${f !== 'all' ? ' style="grid-column:1/-1"' : ''}><span class="muted s11">${tf}</span><b>${String(a.winrate).replace('.', ',')}%</b><span class="s11" style="color:${c}">PF ${String(a.profit_factor).replace('.', ',')}</span>${f !== 'all' ? `<span class="muted s11">${a.sinyal} sinyal · ${a.dari} s/d ${a.sampai}</span>` : ''}</div>`; }).join('')}</div>
    <div class="muted s11" style="margin-top:8px">Persentase posisi yang berakhir untung. PF di atas 1 = untung total. Belum termasuk spread broker; hasil masa lalu bukan jaminan.</div></section>` : '';
  return `<div class="hf" role="group" aria-label="Pilih timeframe">${chips}</div>
  ${acc}
  ${act ? `<section class="sec"><div class="sech"><span>Sinyal berjalan</span></div>${act}</section>` : ''}
  <section class="sec"><div class="sech"><span>Riwayat sinyal ${f === 'all' ? '' : f}</span>${H.length ? `<span class="muted s12">${won}/${H.length} untung · ${(sum > 0 ? '+' : '') + sum.toLocaleString('id-ID')} pips</span>` : ''}</div>${rows || `<div class="muted s12" style="padding:10px 0">Belum ada sinyal ${f === 'all' ? '' : f + ' '}yang selesai. Semua timeframe sekarang dipantau di latar, jadi riwayatnya akan terisi saat pasar buka.</div>`}</section>
  <section class="sec"><div class="sech"><span>Info &amp; peringatan ${f === 'all' ? '' : f}</span></div>${AL.slice(0, 60).map(alertRow).join('') || '<div class="muted s12" style="padding:10px 0">Belum ada.</div>'}</section>`;
}

function tabSet() {
  const src = SOURCES[S.src];
  return `<section class="sec"><div class="sech"><span>Tema warna</span></div>
    <div class="themes">${Object.keys(THEMES).map(k => `<button type="button" class="thm ${k === S.theme ? 'on' : ''}" data-act="theme" data-k="${k}" aria-pressed="${k === S.theme}"><span style="background:${THEMES[k].bg};border-color:${THEMES[k].line}"><i style="background:${THEMES[k].accent}"></i></span>${THEMES[k].label}</button>`).join('')}</div></section>
  <section class="sec"><div class="sech"><span>Sumber data</span></div>
    <div class="seg2">${Object.keys(SOURCES).map(k => `<button type="button" class="${S.src === k ? 'on' : ''}" data-act="src" data-k="${k}" aria-pressed="${S.src === k}">${SOURCES[k].label}</button>`).join('')}</div>
    <div class="muted s12" style="margin-top:8px">${src.note}</div>
    ${S.src === 'twelve' ? `<div class="quota"><span>Kuota hari ini (dari HP ini)</span><b class="mono">${S.use && S.use.d === new Date().toISOString().slice(0, 10) ? S.use.n : 0} / 800</b><span class="muted s11">Reset setiap 00:00 UTC = 07:00 WIB. Backtest di GitHub juga memakai key yang sama.</span></div>` : ''}
    ${S.src === 'twelve' ? `<div class="muted s12" style="margin-top:8px">${tdKey() ? '✓ API key tersimpan di HP ini.' : 'Belum ada API key. Daftar gratis di Twelve Data, lalu tempel key di bawah.'}</div>
      <label class="fld">API key Twelve Data<input type="text" autocomplete="off" spellcheck="false" value="${esc(S.tdKey)}" data-key="td" placeholder="tempel API key di sini"></label>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn" data-act="saveKey">Simpan &amp; muat ulang</button><button type="button" class="btn" data-act="openUrl" data-k="https://twelvedata.com/register">Daftar Twelve Data</button></div>` : ''}
  </section>
  <section class="sec"><div class="sech"><span>Periode indikator</span></div>
    <div class="flds">${[['ma1', 'MA cepat', 2, 200], ['ma2', 'MA lambat', 2, 200], ['rsi', 'RSI', 2, 50]].map(([k, lab, a, b]) => `<label class="fld">${lab}<input type="number" inputmode="numeric" min="${a}" max="${b}" value="${esc(S.per[k])}" data-per="${k}"></label>`).join('')}</div>
    <button type="button" class="btn" data-act="resetPer">Kembalikan 20 / 50 / 14</button>
    <div class="muted s11" style="margin-top:6px">Akurasi historis dihitung dengan 20 / 50 / 14.</div></section>
  <section class="sec"><div class="sech"><span>Notifikasi</span></div>
    <button type="button" class="tgl ${S.notif ? 'on' : ''}" data-act="notif" aria-pressed="${S.notif}">${ICON(IC.bell, 18)}<span>Peringatan sinyal, TP, SL, cut profit/loss</span><i></i></button>
    <button type="button" class="tgl ${S.notifAll ? 'on' : ''}" data-act="notifAll" aria-pressed="${S.notifAll}" style="margin-top:8px">${ICON(IC.hist, 18)}<span>Notifikasi dari semua timeframe (bukan hanya ${S.tf})</span><i></i></button>
    <button type="button" class="btn" data-act="clearLog" style="margin-top:10px">Hapus info &amp; riwayat</button></section>
  <section class="sec"><div class="sech"><span>Aplikasi</span></div>
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><span class="muted s12">vnxytech ${VERSION}</span>${AND ? '<button type="button" class="btn" data-act="checkUpdate">Cek update</button>' : ''}</div>
    <div class="muted s11" style="margin-top:10px">Sinyal dibuat otomatis dari aturan indikator, bukan saran investasi. Trading emas berisiko tinggi; selalu pakai stop loss dan atur lot sendiri.</div></section>`;
}

function render() {
  renderPending = false;
  applyTheme();
  const { UP, DN } = C, src = effSrc(), d = DATA[S.tf] || DATA.M5;
  const live = d && d.c.length ? d.c[d.c.length - 1] : null, ref = d && d.c.length > 25 ? d.c[d.c.length - 25].c : null, ch = live && ref ? live.c - ref : 0;
  const stat = d && d.err ? `<span style="color:${DN}">● ${esc(d.err)}</span>` : d && d.at ? `<span style="color:${UP}">●</span> ${hhmm(d.at)}` : '…';
  const body = S.tab === 'hist' ? tabHist() : S.tab === 'set' ? tabSet() : tabSignal();
  $('#app').innerHTML = `<div class="wrap">
  <header class="hd"><div class="brand"><img src="logo.png" alt="Logo vnxytech" width="36" height="36"><span>vnxytech</span></div><span class="muted s11" id="clock"></span></header>
  ${S.tab === 'set' ? '<h1 class="ttl">Atur</h1>' : S.tab === 'hist' ? '<h1 class="ttl">Riwayat</h1>' : `
  <div class="px"><div class="muted s12">${SOURCES[src].short}${src !== S.src ? ' · cadangan' : ''} · ${stat}</div>
    <div class="pxr"><span class="mono pxv">${live ? fmt(live.c) : '—'}</span>${live && ref ? `<span style="color:${ch >= 0 ? UP : DN};font-weight:600;font-size:13px">${ch >= 0 ? '+' : ''}${(ch / ref * 100).toFixed(2)}%</span>` : ''}</div></div>
  <div class="seg" role="group" aria-label="Timeframe">${TFS.map(t => { const sg = S.sigs[sigKey(t)], dot = sg && sg.status === 'aktif' ? `<i class="sd" style="background:${sg.dir > 0 ? UP : DN}"></i>` : ''; return `<button type="button" class="${t === S.tf ? 'on' : ''}" data-act="tf" data-k="${t}" aria-pressed="${t === S.tf}">${t}${dot}</button>`; }).join('')}</div>`}
  ${S.tab === 'sig' && S.src === 'twelve' && !tdKey() ? `<button type="button" class="keyban" data-act="tab" data-k="set"><b>Isi API key Twelve Data</b><span>Sekarang memakai PAXG (cadangan) yang selisih ribuan pips dari FXCM. Ketuk untuk mengisi key di Atur.</span></button>` : ''}
  ${body}
  </div>
  <nav class="nav" aria-label="Menu utama">${[['sig', 'Sinyal'], ['hist', 'Riwayat'], ['set', 'Atur']].map(([k, l]) => `<button type="button" class="${S.tab === k ? 'on' : ''}" data-act="tab" data-k="${k}" aria-current="${S.tab === k ? 'page' : 'false'}">${l}</button>`).join('')}</nav>`;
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
  if (act === 'tab') { S.tab = k; render(); window.scrollTo(0, 0); }
  else if (act === 'hf') { S.hf = k; save(); render(); }
  else if (act === 'histTf') { S.hf = k; S.tab = 'hist'; save(); render(); window.scrollTo(0, 0); }
  else if (act === 'notifAll') { S.notifAll = !S.notifAll; save(); render(); }
  else if (act === 'theme') { S.theme = k; save(); render(); }
  else if (act === 'tf') { if (S.tab !== 'sig') { S.tab = 'sig'; window.scrollTo(0, 0); } if (S.tf !== k) { S.tf = k; save(); evaluate(); render(); if (effSrc() === 'binance' || k === 'M1') refresh(false); schedule(); } }
  else if (act === 'src') { if (S.src !== k) { S.src = k; save(); restartData(); } }
  else if (act === 'saveKey') { const inp = document.querySelector('[data-key="td"]'); S.tdKey = (inp ? inp.value : '').trim(); save(); if (inp) inp.blur(); restartData(); toast('Memuat ulang data…'); }
  else if (act === 'openUrl') { if (AND && AND.openUrl) AND.openUrl(k); else window.open(k, '_blank'); }
  else if (act === 'resetPer') { S.per = { ...DEF_PER }; save(); evaluate(); render(); }
  else if (act === 'notif') { S.notif = !S.notif; save(); if (S.notif && AND && AND.requestNotify) AND.requestNotify(); render(); }
  else if (act === 'clearLog') { S.alerts = []; S.hist = []; save(); render(); }
  else if (act === 'retry') { refresh(true); }
  else if (act === 'closeSig') { const s = S.sigs[sigKey()], A = getA(S.tf); if (s && s.status === 'aktif' && A) { closeSignal(s, A.live.c, 'Ditutup manual'); pushAlert('info', `Sinyal ${S.tf} ditutup manual`, `Keluar di ${fmt(A.live.c)} (${fpips((A.live.c - s.entry) * s.dir)}).`, false, S.tf); save(); render(); } }
  else if (act === 'checkUpdate') { if (AND) { toast('Mengecek update…'); AND.checkUpdate(true); } }
  else if (act === 'doUpdate') { if (AND && S.update) { S.dlState = 'Menyiapkan unduhan…'; renderUpd(); AND.downloadUpdate(S.update.url, S.update.version); } }
  else if (act === 'laterUpdate') { S.update = null; renderUpd(); }
});
document.addEventListener('input', e => {
  const k = e.target.dataset && e.target.dataset.per; if (!k) return;
  S.per = { ...S.per, [k]: e.target.value }; save();
  clearTimeout(window.__perT); window.__perT = setTimeout(() => { evaluate(); }, 500);
});
document.addEventListener('focusout', () => { setTimeout(() => { if (!typing() && renderPending) render(); }, 50); });

render();
if (AND && AND.requestNotify && S.notif) setTimeout(() => AND.requestNotify(), 800);
refresh(true).then(schedule);
if (AND && AND.checkUpdate) setTimeout(() => AND.checkUpdate(false), 1500);
