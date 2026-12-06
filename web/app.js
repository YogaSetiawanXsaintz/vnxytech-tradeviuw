'use strict';
/* vnxytech · Sinyal XAU/USD — data asli dari Binance (PAXG/USDT) atau Twelve Data (XAU/USD).
   Sinyal berbasis aturan teknikal, bukan saran investasi. */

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
const HTF = { M1: 'M15', M5: 'M30', M15: 'H1', M30: 'H4', H1: 'H4', H4: 'D1', D1: null };
const BN_IV = { M1: '1m', M5: '5m', M15: '15m', M30: '30m', H1: '1h', H4: '4h', D1: '1d' };
const TD_IV = { M1: '1min', M5: '5min', M15: '15min', M30: '30min', H1: '1h', H4: '4h', D1: '1day' };
const SOURCES = {
  binance: { label: 'PAXG/USDT · Binance', short: 'PAXG/USDT', note: 'Token emas (1 PAXG = 1 troy ons emas), gratis tanpa daftar, update tiap 3 detik. Harganya bisa selisih dari XAU/USD broker.', poll: 3000, matrixTtl: 6e4 },
  twelve:  { label: 'XAU/USD · Twelve Data', short: 'XAU/USD', note: 'Harga spot XAU/USD asli. Perlu API key gratis (800 kredit/hari), update tiap 3 menit.', poll: 18e4, matrixTtl: 36e5 }
};
const DEF_PER = { ma1: '20', ma2: '50', rsi: '14' };
const LIMIT = 300;

const ICON = (p, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const IC = {
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  bell: '<path d="M6 8a6 6 0 0112 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 003.4 0"/>'
};

/* ---------- state ---------- */
const saved = (() => { try { return JSON.parse(localStorage.getItem('vnxy3') || '{}'); } catch (e) { return {}; } })();
const old = (() => { try { return JSON.parse(localStorage.getItem('vnxy2') || '{}'); } catch (e) { return {}; } })();
const S = Object.assign({ theme: old.theme || 'blue', tf: old.tf || 'M15', per: old.per || { ...DEF_PER }, src: old.src || 'binance', tdKey: old.tdKey || '',
  sigs: {}, hist: [], alerts: [], notif: true },
  saved, { showSet: false, update: null, dlState: '' });
if (!THEMES[S.theme]) S.theme = 'blue';
if (!TFMS[S.tf]) S.tf = 'M15';
if (!SOURCES[S.src]) S.src = 'binance';
const save = () => { try { localStorage.setItem('vnxy3', JSON.stringify({ theme: S.theme, tf: S.tf, per: S.per, src: S.src, tdKey: S.tdKey, sigs: S.sigs, hist: S.hist.slice(0, 30), alerts: S.alerts.slice(0, 40), notif: S.notif })); } catch (e) {} };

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
const fmtDay = d => HARI[d.getDay()] + ', ' + d.getDate() + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear();
const hhmm = t => { const d = new Date(t); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); };
const stamp = t => { const d = new Date(t), today = new Date(); return (d.toDateString() === today.toDateString() ? '' : HARI[d.getDay()].slice(0, 3) + ' ' + d.getDate() + ' ' + BULAN[d.getMonth()] + ' ') + hhmm(t); };
function fmtLeft(ms) {
  if (ms < 0) ms = 0; const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  return h ? h + ':' + pad2(m) + ':' + pad2(x) : pad2(m) + ':' + pad2(x);
}
function tick() {
  const now = new Date(), d = DATA[S.tf], ct = d && d.c.length ? d.c[d.c.length - 1].t + TFMS[S.tf] : null;
  const a = $('#clock'); if (a) a.textContent = fmtDay(now) + ' · ' + pad2(now.getHours()) + ':' + pad2(now.getMinutes()) + ':' + pad2(now.getSeconds());
  const b = $('#cdown'); if (b) b.textContent = ct ? fmtLeft(ct - now) : '--:--';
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
      const j = JSON.parse(await httpGet(`${h}/api/v3/klines?symbol=PAXGUSDT&interval=${BN_IV[tf]}&limit=${limit}`));
      if (!Array.isArray(j)) throw new Error(j && j.msg ? j.msg : 'Respons tidak dikenal');
      bnHost = (bnHost + k) % BN_HOSTS.length;
      return j.map(r => ({ t: r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4] }));
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('Binance tidak bisa dihubungi');
}
async function fetchTwelve(tf, limit) {
  if (!S.tdKey) throw new Error('Isi API key Twelve Data di Pengaturan');
  const j = JSON.parse(await httpGet(`https://api.twelvedata.com/time_series?symbol=XAU/USD&interval=${TD_IV[tf]}&outputsize=${limit}&timezone=UTC&order=ASC&apikey=${encodeURIComponent(S.tdKey)}`));
  if (j.status === 'error' || !j.values) throw new Error(j.message || 'Twelve Data menolak permintaan');
  return j.values.map(v => ({ t: Date.parse(v.datetime.length <= 10 ? v.datetime + 'T00:00:00Z' : v.datetime.replace(' ', 'T') + 'Z'), o: +v.open, h: +v.high, l: +v.low, c: +v.close }))
    .filter(x => !isNaN(x.t)).sort((a, b) => a.t - b.t);
}
const fetchCandles = (tf, limit) => S.src === 'twelve' ? fetchTwelve(tf, limit) : fetchBinance(tf, limit);

async function load(tf, small) {
  const d = DATA[tf] || (DATA[tf] = { c: [], ver: 0, err: null, at: 0, src: S.src });
  const src = S.src;
  try {
    const useSmall = small && d.c.length > 60 && d.src === src;
    const rows = await fetchCandles(tf, useSmall ? 3 : LIMIT);
    if (src !== S.src) return;
    if (useSmall) {
      rows.forEach(r => { const L = d.c.length; let j = L - 1; while (j >= 0 && d.c[j].t > r.t) j--;
        if (j >= 0 && d.c[j].t === r.t) d.c[j] = r; else if (j === L - 1) d.c.push(r); });
      if (d.c.length > LIMIT + 100) d.c.splice(0, d.c.length - LIMIT);
    } else d.c = rows;
    d.src = src; d.err = null; d.at = Date.now(); d.ver++;
  } catch (e) { d.err = e.message || String(e); d.ver++; }
  onData(tf);
}
let pollT = null, matrixBusy = false;
function schedule() {
  clearTimeout(pollT);
  pollT = setTimeout(async () => { await load(S.tf, true); const h = HTF[S.tf]; if (h && S.src === 'binance') await load(h, true); refreshMatrix(); schedule(); }, SOURCES[S.src].poll);
}
async function refreshMatrix() {
  if (matrixBusy) return; matrixBusy = true;
  try { for (const tf of TFS) { const d = DATA[tf]; if (tf !== S.tf && (!d || d.src !== S.src || Date.now() - d.at > SOURCES[S.src].matrixTtl)) await load(tf, false); } }
  finally { matrixBusy = false; }
}
function restartData() { Object.keys(DATA).forEach(k => delete DATA[k]); render(); startData(); }
async function startData() { await load(S.tf, false); const h = HTF[S.tf]; if (h) await load(h, false); refreshMatrix(); schedule(); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) { load(S.tf, true); schedule(); } });

const typing = () => { const a = document.activeElement; return a && a.tagName === 'INPUT'; };
let renderPending = false;
function onData(tf) {
  if (tf === S.tf || tf === HTF[S.tf]) evaluate();
  if (typing()) { renderPending = true; return; }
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
function atrA(v, k) { const o = new Array(v.length).fill(null); let a = null;
  for (let i = 1; i < v.length; i++) { const tr = Math.max(v[i].h - v[i].l, Math.abs(v[i].h - v[i - 1].c), Math.abs(v[i].l - v[i - 1].c)); a = a == null ? tr : (a * (k - 1) + tr) / k; if (i >= k) o[i] = a; } return o; }
function smcEvents(v) {
  const K = 3; let sH = null, sL = null, dir = 0; const ev = [];
  const isH = i => { for (let j = i - K; j <= i + K; j++) if (v[j].h > v[i].h) return false; return true; };
  const isL = i => { for (let j = i - K; j <= i + K; j++) if (v[j].l < v[i].l) return false; return true; };
  for (let i = 0; i < v.length; i++) {
    const s0 = i - K;
    if (s0 >= K) { if (isH(s0)) sH = { i: s0, p: v[s0].h, used: false }; if (isL(s0)) sL = { i: s0, p: v[s0].l, used: false }; }
    if (sH && !sH.used && v[i].c > sH.p) { ev.push({ t: dir === 1 ? 'BOS' : 'CHoCH', d: 1, b: i, p: sH.p }); sH.used = true; dir = 1; }
    if (sL && !sL.used && v[i].c < sL.p) { ev.push({ t: dir === -1 ? 'BOS' : 'CHoCH', d: -1, b: i, p: sL.p }); sL.used = true; dir = -1; }
  }
  return ev;
}
/* Analisa pada candle yang SUDAH TUTUP (tanpa candle berjalan) supaya sinyal tidak berubah-ubah. */
function analyse(all, P, name) {
  const v = all.slice(0, -1), c = v.map(x => x.c), n = c.length, i = n - 1, close = c[i];
  const m1 = smaA(c, P.ma1)[i], m2 = smaA(c, P.ma2)[i], r = rsiA(c, P.rsi)[i], atr = atrA(v, 14)[i] || (v[i].h - v[i].l);
  const bbm = smaA(c, 20)[i], w = c.slice(-20), sd = Math.sqrt(w.reduce((a, b) => a + (b - bbm) ** 2, 0) / 20) || 1e-9, bpos = (close - (bbm - 2 * sd)) / (4 * sd) * 100;
  const e12 = ema(c, 12), e26 = ema(c, 26), macd = c.map((_, k) => e12[k] - e26[k]), sig = ema(macd, 9), hist = macd[i] - sig[i];
  const smc = smcEvents(v), lastEv = smc[smc.length - 1], recentEv = lastEv && lastEv.b >= i - 20 ? lastEv : null;
  const trend = m1 == null || m2 == null ? 0 : close > m1 && m1 > m2 ? 1 : close < m1 && m1 < m2 ? -1 : 0;
  const parts = [
    { k: 'trend', label: `Tren MA ${P.ma1}/${P.ma2}`, v: trend, info: m1 == null ? 'data kurang' : `close ${trend > 0 ? '>' : trend < 0 ? '<' : '~'} MA ${P.ma1} ${m1 > m2 ? '>' : '<'} MA ${P.ma2}` },
    { k: 'macd', label: 'Momentum MACD', v: hist > 0 ? 1 : -1, info: 'histogram ' + (hist > 0 ? 'positif' : 'negatif') },
    { k: 'rsi', label: `RSI ${P.rsi}`, v: r == null ? 0 : r > 70 || r < 30 ? 0 : r >= 50 ? 1 : -1, info: r == null ? '—' : r.toFixed(1) + (r > 70 ? ' jenuh beli' : r < 30 ? ' jenuh jual' : '') },
    { k: 'smc', label: 'Struktur (CHoCH/BOS)', v: recentEv ? recentEv.d : 0, info: recentEv ? recentEv.t + (recentEv.d > 0 ? ' naik' : ' turun') : 'belum ada' }
  ];
  const score = parts.reduce((a, p) => a + p.v, 0);
  const verdict = score >= 2 ? 'Beli' : score <= -2 ? 'Jual' : 'Netral';
  const lows = v.slice(-10).map(x => x.l), highs = v.slice(-10).map(x => x.h);
  return { name, all, v, n, closeT: v[i].t, close, live: all[all.length - 1], m1, m2, r, atr, bpos, hist, trend, parts, score, verdict, smc, lastEv,
    swingLo: Math.min(...lows), swingHi: Math.max(...highs) };
}
function getA(tf) {
  const d = DATA[tf]; if (!d || d.c.length < 60) return null;
  const P = per(), key = d.ver + '|' + P.ma1 + '|' + P.ma2 + '|' + P.rsi;
  if (d.akey !== key) { d.A = analyse(d.c, P, tf); d.akey = key; }
  return d.A;
}

/* ---------- mesin sinyal & pemantau posisi ---------- */
const sigKey = () => S.src + ':' + S.tf;
function pushAlert(level, title, text, notify) {
  S.alerts.unshift({ t: Date.now(), level, title, text, tf: S.tf }); S.alerts = S.alerts.slice(0, 40);
  toast(title);
  if (notify && S.notif && AND && AND.notifyUser) { try { AND.notifyUser(title, text); } catch (e) {} }
  else if (notify && navigator.vibrate) { try { navigator.vibrate(200); } catch (e) {} }
}
function makeSignal(A, dir, H) {
  const p = A.live.c, atr = A.atr;
  let sl = dir > 0 ? Math.min(p - atr, A.swingLo - 0.2 * atr) : Math.max(p + atr, A.swingHi + 0.2 * atr);
  sl = dir > 0 ? Math.max(sl, p - 2.5 * atr) : Math.min(sl, p + 2.5 * atr);
  const R = Math.abs(p - sl);
  return { id: Date.now(), dir, tf: S.tf, src: S.src, t: Date.now(), closeT: A.closeT, entry: p, sl, R,
    tp1: p + dir * R, tp2: p + dir * 2 * R, tp3: p + dir * 3 * R, score: A.score, htf: H ? H.trend : 0,
    status: 'aktif', stage: 0, flags: {}, advice: 'Tahan posisi. Pasang SL dan TP sesuai saran.', best: p };
}
function closeSignal(s, price, reason) {
  s.status = 'selesai'; s.exit = price; s.exitT = Date.now(); s.reason = reason;
  S.hist.unshift({ dir: s.dir, tf: s.tf, entry: s.entry, exit: price, t: s.t, exitT: s.exitT, reason, pips: pips((price - s.entry) * s.dir) });
  S.hist = S.hist.slice(0, 30);
}
function evaluate() {
  const A = getA(S.tf); if (!A) return;
  const H = HTF[S.tf] ? getA(HTF[S.tf]) : null;
  const key = sigKey(), price = A.live.c, live = A.live;
  let s = S.sigs[key];
  // 1) pantau posisi aktif di setiap update harga
  if (s && s.status === 'aktif') {
    const d = s.dir, prog = (price - s.entry) * d, R = s.R, f = s.flags, nm = d > 0 ? 'BUY' : 'SELL';
    s.best = d > 0 ? Math.max(s.best, price) : Math.min(s.best, price);
    if ((price - s.sl) * d <= 0) {
      if (s.stage >= 1) {
        pushAlert('good', `Posisi ${nm} ${s.tf} ditutup di SL yang sudah digeser`, `Harga ${fmt(price)} kembali ke SL ${fmt(s.sl)}. ${s.stage >= 2 ? 'Profit TP1 terkunci' : 'Sisa posisi impas (break even)'}; profit sebagian sudah diambil.`, true);
        closeSignal(s, s.sl, s.stage >= 2 ? 'SL di TP1' : 'Break even');
      } else {
        pushAlert('bad', `CUT LOSS · ${nm} ${s.tf} kena Stop Loss`, `Harga ${fmt(price)} menyentuh SL ${fmt(s.sl)} (${fpips(s.sl - s.entry)} dari entry). Tutup posisi.`, true);
        closeSignal(s, s.sl, 'Stop Loss');
      }
    } else if (prog >= 3 * R) {
      pushAlert('good', `TP3 tercapai · ${nm} ${s.tf}`, `Harga ${fmt(price)}. Target penuh tercapai (${fpips(3 * R)}). Tutup semua posisi.`, true);
      closeSignal(s, s.tp3, 'TP3');
    } else {
      if (prog >= 2 * R && s.stage < 2) { s.stage = 2; s.sl = s.tp1; s.advice = `Cut profit lagi 30% di TP2 dan geser SL ke TP1 (${fmt(s.tp1)}).`;
        pushAlert('good', `TP2 tercapai · ${nm} ${s.tf}`, `Harga ${fmt(price)}. ${s.advice}`, true); }
      else if (prog >= R && s.stage < 1) { s.stage = 1; s.sl = s.entry; s.advice = `Cut profit 50% di TP1 dan geser SL ke harga entry (${fmt(s.entry)}) supaya aman.`;
        pushAlert('good', `TP1 tercapai · ${nm} ${s.tf}`, `Harga ${fmt(price)}. ${s.advice}`, true); }
      // peringatan sebelum sinyal baru muncul
      if (s.stage === 0 && prog <= -0.5 * R && !f.half) { f.half = 1; s.advice = 'Harga berbalik melawan posisi. Pertimbangkan cut loss lebih awal atau kurangi lot.';
        pushAlert('warn', `Waspada · ${nm} ${s.tf} melawan arah`, `Harga ${fmt(price)} sudah ${fpips(prog)} dari entry, separuh jalan ke SL. ${s.advice}`, true); }
      const moveAgainst = d > 0 ? live.o - price : price - live.o;
      if (moveAgainst > 1.5 * A.atr && f.spike !== live.t) { f.spike = live.t;
        const inProfit = prog > 0;
        s.advice = inProfit ? 'Harga bergerak tiba-tiba melawan posisi. Amankan profit sekarang (cut profit) atau geser SL ke entry.' : 'Harga bergerak tiba-tiba melawan posisi. Pertimbangkan cut loss sebelum menyentuh SL.';
        pushAlert(inProfit ? 'warn' : 'bad', `Harga bergerak tiba-tiba · ${nm} ${s.tf}`, `Candle berjalan sudah ${fpips(-moveAgainst)} melawan posisi (lebih dari 1,5× ATR). ${s.advice}`, true); }
      if (A.closeT !== f.lastClose) {
        f.lastClose = A.closeT;
        const ev = A.lastEv;
        if (ev && ev.b >= A.n - 2 && ev.d === -d && ev.t === 'CHoCH' && !f['choch' + ev.b]) { f['choch' + ev.b] = 1;
          s.advice = prog > 0 ? 'Struktur pasar berbalik. Cut profit sekarang.' : 'Struktur pasar berbalik. Cut loss sekarang sebelum menyentuh SL.';
          pushAlert(prog > 0 ? 'warn' : 'bad', `CHoCH ${ev.d > 0 ? 'naik' : 'turun'} · ${nm} ${s.tf}`, `${s.advice} Harga ${fmt(price)} (${fpips(prog)}).`, true); }
        else if (A.score * d <= -1 && !f['weak' + A.closeT]) { f['weak' + A.closeT] = 1;
          s.advice = prog > 0 ? 'Momentum melemah. Pertimbangkan cut profit sebagian.' : 'Momentum berbalik. Pertimbangkan cut loss.';
          pushAlert('warn', `Momentum melemah · ${nm} ${s.tf}`, `Skor indikator ${A.score > 0 ? '+' : ''}${A.score}. ${s.advice}`, true); }
      }
    }
  }
  // 2) sinyal baru hanya dinilai sekali tiap candle tutup
  const evalKey = 'eval:' + key;
  if (S.sigs[evalKey] === A.closeT) { save(); return; }
  S.sigs[evalKey] = A.closeT;
  const htfOk = dir => !H || H.trend !== -dir;
  const want = A.score >= 2 && A.trend >= 0 && htfOk(1) ? 1 : A.score <= -2 && A.trend <= 0 && htfOk(-1) ? -1 : 0;
  s = S.sigs[key];
  if (want) {
    if (s && s.status === 'aktif' && s.dir === want) { save(); return; }
    if (s && s.status === 'aktif' && s.dir === -want) {
      pushAlert('warn', `Sinyal berlawanan · tutup ${s.dir > 0 ? 'BUY' : 'SELL'} ${s.tf}`, `Muncul sinyal ${want > 0 ? 'BUY' : 'SELL'}. Tutup posisi lama di ${fmt(price)} (${fpips((price - s.entry) * s.dir)}).`, true);
      closeSignal(s, price, 'Sinyal berlawanan');
    }
    const ns = makeSignal(A, want, H); S.sigs[key] = ns;
    pushAlert('info', `Sinyal baru ${want > 0 ? 'BUY' : 'SELL'} · ${S.tf}`, `Entry ${fmt(ns.entry)} · SL ${fmt(ns.sl)} (${fpips(ns.sl - ns.entry)}) · TP1 ${fmt(ns.tp1)} · TP2 ${fmt(ns.tp2)} · TP3 ${fmt(ns.tp3)}`, true);
  }
  save();
}

/* ---------- tema ---------- */
let C = null;
function applyTheme() {
  const th = THEMES[S.theme], light = S.theme === 'white';
  C = { th, light, UP: light ? '#0B8457' : '#34D399', DN: light ? '#C62848' : '#FF5C7A', WARN: light ? '#B26A00' : '#FFC83D', NEU: th.muted };
  const r = document.documentElement.style;
  const vars = { bg: th.bg, panel: th.panel, line: th.line, text: th.text, muted: th.muted, acc: th.accent, acc2: th.accent2,
    accA: th.accent + '26', accB: th.accent + '77', accC: th.accent + '14', sunk: light ? '#F3F5FA' : th.bg, up: C.UP, dn: C.DN, warn: C.WARN,
    onAcc: light ? '#FFFFFF' : (S.theme === 'dark' ? '#0A0A0C' : th.bg) };
  Object.keys(vars).forEach(k => r.setProperty('--' + k, vars[k]));
  document.documentElement.classList.toggle('neon', th.neon);
  const mc = document.querySelector('meta[name=theme-color]'); if (mc) mc.content = th.bg;
  if (AND && AND.setBarColor) try { AND.setBarColor(th.bg, light); } catch (e) {}
}

/* ---------- tampilan ---------- */
const badge = (lab, big) => { const c = lab === 'Beli' ? C.UP : lab === 'Jual' ? C.DN : C.NEU; return `<span class="bdg" style="color:${c};border-color:${c}${big ? ';font-size:13px' : ''}">${lab}</span>`; };
const LV = () => ({ good: C.UP, bad: C.DN, warn: C.WARN, info: C.th.accent });

function signalCard(A) {
  const s = S.sigs[sigKey()], { UP, DN, NEU, th } = C;
  if (!A) return `<section class="panel sigcard"><div class="muted">Menunggu data ${S.tf}…</div></section>`;
  if (!s || s.status !== 'aktif') {
    const last = s && s.status === 'selesai' ? `<p class="note">Sinyal terakhir (${s.dir > 0 ? 'BUY' : 'SELL'}) selesai: ${esc(s.reason)} di ${fmt(s.exit)} (${fpips((s.exit - s.entry) * s.dir)}).</p>` : '';
    return `<section class="panel sigcard"><div class="muted s12">SINYAL ${S.tf} · ${SOURCES[S.src].short}</div>
      <div class="sig" style="color:${NEU}">TUNGGU</div>
      <p class="note">Belum ada setup yang memenuhi syarat. Sinyal baru dinilai setiap candle ${S.tf} tutup (skor sekarang ${A.score > 0 ? '+' : ''}${A.score} dari ±4, perlu ±2, tren searah, dan tidak melawan ${HTF[S.tf] || 'TF besar'}).</p>${last}</section>`;
  }
  const d = s.dir, col = d > 0 ? UP : DN, price = A.live.c, prog = (price - s.entry) * d;
  const sl0 = s.entry - d * s.R, lo = Math.min(sl0, s.tp3), hi = Math.max(sl0, s.tp3), pos = clamp((price - lo) / (hi - lo) * 100, 0, 100), mark = v => (v - lo) / (hi - lo) * 100;
  const row = (lab, v, c, done) => `<div class="lvl ${done ? 'done' : ''}"><span style="color:${c}">${lab}${done ? ' ✓' : ''}</span><span class="mono">${fmt(v)}</span><span class="mono muted">${fpips(v - s.entry)}</span></div>`;
  const lv = d > 0 ? [['Take Profit 3', s.tp3, 3], ['Take Profit 2', s.tp2, 2], ['Take Profit 1', s.tp1, 1]] : [['Take Profit 1', s.tp1, 1], ['Take Profit 2', s.tp2, 2], ['Take Profit 3', s.tp3, 3]];
  const tpRows = lv.map(([l, v, k]) => row(l, v, UP, s.stage >= k)).join(''), slRow = row(s.stage >= 2 ? 'Stop Loss (di TP1)' : s.stage >= 1 ? 'Stop Loss (di entry)' : 'Stop Loss', s.sl, s.stage >= 1 ? UP : DN, false);
  const entryRow = `<div class="lvl ent"><span>Entry</span><span class="mono">${fmt(s.entry)}</span><span class="mono muted">R:R 1:3</span></div>`;
  return `<section class="panel sigcard" style="border-color:${col}">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
      <div><div class="muted s12">SINYAL AKTIF · ${s.tf} · ${stamp(s.t)}</div>
      <div class="sig" style="color:${col}${th.neon ? ';text-shadow:0 0 14px ' + col : ''}">${d > 0 ? 'BUY' : 'SELL'}</div></div>
      <div style="text-align:right"><div class="muted s12">Floating</div><div class="mono" style="font-size:18px;font-weight:600;color:${prog >= 0 ? UP : DN}">${fpips(prog)}</div><div class="muted s11">${(prog / s.R).toFixed(2)} R</div></div>
    </div>
    <div class="advice" style="border-color:${prog >= 0 ? UP : C.WARN}"><b>Saran sekarang:</b> ${esc(s.advice)}</div>
    <div class="lvls">${d > 0 ? tpRows + entryRow + slRow : slRow + entryRow + tpRows}</div>
    <div class="bar" aria-hidden="true"><div class="zone" style="left:${Math.min(mark(sl0), mark(s.entry))}%;width:${Math.abs(mark(s.entry) - mark(sl0))}%;background:${DN}55"></div>
      <div class="zone" style="left:${Math.min(mark(s.entry), mark(s.tp3))}%;width:${Math.abs(mark(s.tp3) - mark(s.entry))}%;background:${UP}55"></div>
      <div class="now" style="left:${pos}%"></div></div>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:10px;flex-wrap:wrap">
      <span class="muted s12">Harga sekarang <b class="mono" style="color:${th.text}">${fmt(price)}</b> · risiko 1R = ${fpips(s.R).replace('+', '')}</span>
      <button type="button" class="btn" data-act="closeSig">Tutup sinyal manual</button></div>
  </section>`;
}

function render() {
  renderPending = false;
  applyTheme();
  const { th, UP, DN, NEU } = C, src = SOURCES[S.src];
  const A = getA(S.tf), d = DATA[S.tf];
  const status = d && d.err ? `<span style="color:${DN}">● ${esc(d.err)}</span>` : d && d.at ? `<span style="color:${UP}">●</span> Live · ${new Date(d.at).toLocaleTimeString('id-ID')}` : 'Memuat data…';
  const live = d && d.c.length ? d.c[d.c.length - 1] : null, prev = d && d.c.length > 25 ? d.c[d.c.length - 25].c : null;
  const ch = live && prev ? live.c - prev : 0;
  const lv = LV();

  const parts = A ? A.parts.map(p => { const c = p.v > 0 ? UP : p.v < 0 ? DN : NEU, sym = p.v > 0 ? '▲' : p.v < 0 ? '▼' : '•';
    return `<div class="li"><span>${p.label}<div class="muted s11">${esc(p.info)}</div></span><span style="color:${c};font-weight:700;white-space:nowrap">${sym} ${p.v > 0 ? 'Naik' : p.v < 0 ? 'Turun' : 'Netral'}</span></div>`; }).join('') : '<div class="muted s12">Memuat…</div>';
  const H = HTF[S.tf] ? getA(HTF[S.tf]) : null;
  const htfRow = HTF[S.tf] ? `<div class="li"><span>Konfirmasi ${HTF[S.tf]}<div class="muted s11">tren timeframe lebih tinggi</div></span><span style="color:${H ? (H.trend > 0 ? UP : H.trend < 0 ? DN : NEU) : NEU};font-weight:700;white-space:nowrap">${H ? (H.trend > 0 ? '▲ Naik' : H.trend < 0 ? '▼ Turun' : '• Netral') : 'memuat…'}</span></div>` : '';

  const mtf = TFS.map(tf => getA(tf));
  const ready = mtf.filter(Boolean), total = ready.reduce((a, x) => a + x.score, 0), totalLabel = total >= 6 ? 'Beli' : total <= -6 ? 'Jual' : 'Netral';
  const cellOf = (x, f) => x ? f(x) : '<span class="muted s12">memuat…</span>';
  const rows = ['Tren MA', 'MACD', 'RSI', 'Struktur'].map((nm, k) => `<tr><td style="font-weight:600">${nm}</td>${mtf.map(x => `<td>${cellOf(x, a => { const v = a.parts[k].v; return badge(v > 0 ? 'Beli' : v < 0 ? 'Jual' : 'Netral'); })}</td>`).join('')}</tr>`).join('')
    + `<tr><td style="font-weight:600">Kesimpulan</td>${mtf.map(x => `<td>${cellOf(x, a => badge(a.verdict, true) + `<div class="muted s11" style="margin-top:4px">Skor ${a.score > 0 ? '+' : ''}${a.score}</div>`)}</td>`).join('')}</tr>`;

  const alerts = S.alerts.slice(0, 15).map(a => `<div class="li" style="justify-content:flex-start;align-items:flex-start"><span class="dot" style="background:${lv[a.level]};margin-top:5px${th.neon ? ';box-shadow:0 0 6px ' + lv[a.level] : ''}"></span>
    <div style="flex:1;min-width:0"><div style="font-size:14px;font-weight:600">${esc(a.title)}</div><div class="muted s12" style="margin-top:2px">${esc(a.text)}</div></div><span class="muted s11" style="white-space:nowrap">${stamp(a.t)}</span></div>`).join('')
    || '<div class="muted s12">Belum ada peringatan. Info TP, SL, cut profit dan cut loss akan muncul di sini.</div>';
  const hist = S.hist.slice(0, 10).map(h => `<tr><td>${stamp(h.t)}</td><td>${h.tf}</td><td style="color:${h.dir > 0 ? UP : DN};font-weight:700">${h.dir > 0 ? 'BUY' : 'SELL'}</td><td class="mono">${fmt(h.entry)}</td><td class="mono">${fmt(h.exit)}</td><td>${esc(h.reason)}</td><td class="mono" style="color:${h.pips >= 0 ? UP : DN}">${(h.pips > 0 ? '+' : '') + h.pips.toLocaleString('id-ID')}</td></tr>`).join('');
  let srHtml = '';
  if (A) {
    const w24 = A.v.slice(-24), HH = Math.max(...w24.map(x => x.h)), LL = Math.min(...w24.map(x => x.l)), PV = (HH + LL + A.close) / 3;
    srHtml = `<section class="panel"><h2>Support &amp; resistance</h2><div class="piv">${[['R2', PV + (HH - LL), DN], ['R1', 2 * PV - LL, DN], ['Pivot', PV, th.text], ['S1', 2 * PV - HH, UP], ['S2', PV - (HH - LL), UP]]
      .map(([nm, v, c]) => `<div class="cell"><div class="muted s12">${nm}</div><div class="mono" style="font-size:15px;font-weight:600;color:${c};margin-top:4px">${fmt(v)}</div></div>`).join('')}</div>
      <div class="muted s11" style="margin-top:8px">ATR 14 (${S.tf}): ${fmt(A.atr)} = ${fpips(A.atr).replace('+', '')}</div></section>`;
  }

  const setPanel = S.showSet ? `<div class="panel setp">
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
    <div style="flex-basis:100%;font-weight:700;font-size:13px;margin-top:6px">Notifikasi</div>
    <button type="button" class="chip ${S.notif ? 'on' : ''}" data-act="notif" aria-pressed="${S.notif}">${ICON(IC.bell, 16)}Notifikasi peringatan: ${S.notif ? 'On' : 'Off'}</button>
    <button type="button" class="btn" data-act="clearLog">Hapus log &amp; riwayat</button>
  </div>` : '';

  $('#app').innerHTML = `<div class="wrap">
<header class="top">
  <div class="brand"><img class="logo" src="logo.png" alt="Logo vnxytech" width="60" height="60"><div><h1>vnxytech</h1><div class="muted s12">nxy · Sinyal ${src.short}</div></div></div>
  <div class="themes" role="group" aria-label="Tema warna">${Object.keys(THEMES).map(k => `<button type="button" class="chip ${k === S.theme ? 'on' : ''}" data-act="theme" data-k="${k}" aria-pressed="${k === S.theme}"><span class="dot" style="background:${THEMES[k].accent};border:1px solid ${k === 'white' ? '#9AA3B5' : THEMES[k].accent}${THEMES[k].neon ? ';box-shadow:0 0 8px ' + THEMES[k].accent : ''}"></span>${THEMES[k].label}</button>`).join('')}</div>
</header>
<section class="panel hero"><div class="motto">One step to the next step.</div><div class="pill">${src.label} · ${status}</div></section>
<section class="panel">
  <div class="pricebar">
    <div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap"><span class="price mono">${live ? fmt(live.c) : '—'}</span>${live && prev ? `<span class="mono" style="font-size:14px;color:${ch >= 0 ? UP : DN}">${fpips(ch)} (${(ch / prev * 100).toFixed(2)}%)</span><span class="muted s11">vs 24 candle lalu</span>` : ''}</div>
  </div>
  <div class="clockrow"><span id="clock" class="mono"></span><span>Candle ${S.tf} tutup dalam <b id="cdown" class="mono">--:--</b></span></div>
  <div class="muted s12" style="margin:10px 0 6px">Timeframe sinyal</div>
  <div class="tfs">${TFS.map(t => `<button type="button" class="tf ${t === S.tf ? 'on' : ''}" data-act="tf" data-k="${t}">${t}</button>`).join('')}
    <button type="button" class="chip ${S.showSet ? 'on' : ''}" data-act="toggleSet" aria-expanded="${S.showSet}">${ICON(IC.gear, 16)}Pengaturan</button></div>
</section>
${setPanel}
<div class="row">
  <div class="grow" style="display:flex;flex-direction:column;gap:16px">${signalCard(A)}
    <section class="panel"><h2 style="margin-bottom:8px">Peringatan &amp; info posisi</h2>${alerts}</section>
  </div>
  <aside class="side">
    <section class="panel"><h2 style="margin-bottom:4px">Alasan sinyal ${S.tf}</h2><div class="muted s12" style="margin-bottom:6px">Dinilai dari candle terakhir yang sudah tutup${A ? ' · skor ' + (A.score > 0 ? '+' : '') + A.score : ''}</div>${parts}${htfRow}</section>
    ${srHtml}
  </aside>
</div>
<section class="panel">
  <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px"><h2>Sinyal semua timeframe</h2>
    <span style="display:flex;align-items:center;gap:8px"><span class="muted s12">Skor gabungan</span>${badge(totalLabel)}<span class="mono" style="font-size:13px">${total > 0 ? '+' : ''}${total} / ${ready.length * 4}</span></span></div>
  <div class="tbl"><table><thead><tr><th>Indikator</th>${TFS.map(tf => `<th>${tf}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>
</section>
${hist ? `<section class="panel"><h2 style="margin-bottom:8px">Riwayat sinyal</h2><div class="tbl"><table style="min-width:620px"><thead><tr><th>Waktu</th><th>TF</th><th>Arah</th><th>Entry</th><th>Keluar</th><th>Hasil</th><th>Pips</th></tr></thead><tbody>${hist}</tbody></table></div></section>` : ''}
<footer><span>© vnxytech · nxy · One step to the next step</span>
  <span style="display:flex;align-items:center;gap:8px">Versi ${VERSION}${AND ? ' <button type="button" class="btn" data-act="checkUpdate">Cek update</button>' : ''}</span>
  <span class="muted s11" style="flex-basis:100%">Sinyal dibuat otomatis dari aturan indikator, bukan saran investasi. Trading emas berisiko tinggi; selalu pakai stop loss dan atur ukuran lot sendiri.</span></footer>
</div>`;
  renderUpd();
  tick();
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
function toast(msg) { const t = $('#toast'); if (!t) return; t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3500); }
window.vnxyUpdate = info => { if (!info) return toast('Aplikasi sudah versi terbaru (' + VERSION + ')'); S.update = info; S.dlState = ''; renderUpd(); };
window.vnxyStatus = msg => { if (S.update && msg) { S.dlState = msg; renderUpd(); } toast(msg); };

/* ---------- event ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const k = b.dataset.k, act = b.dataset.act;
  if (act === 'theme') { S.theme = k; save(); render(); }
  else if (act === 'tf') { if (S.tf !== k) { S.tf = k; save(); render(); startData(); } }
  else if (act === 'toggleSet') { S.showSet = !S.showSet; render(); }
  else if (act === 'resetPer') { S.per = { ...DEF_PER }; save(); render(); }
  else if (act === 'src') { if (S.src !== k) { S.src = k; save(); restartData(); } }
  else if (act === 'saveKey') { const inp = document.querySelector('[data-key="td"]'); S.tdKey = (inp ? inp.value : '').trim(); save(); if (inp) inp.blur(); restartData(); }
  else if (act === 'openUrl') { if (AND && AND.openUrl) AND.openUrl(k); else window.open(k, '_blank'); }
  else if (act === 'notif') { S.notif = !S.notif; save(); if (S.notif && AND && AND.requestNotify) AND.requestNotify(); render(); }
  else if (act === 'clearLog') { S.alerts = []; S.hist = []; save(); render(); }
  else if (act === 'closeSig') { const s = S.sigs[sigKey()], A = getA(S.tf); if (s && s.status === 'aktif' && A) { closeSignal(s, A.live.c, 'Ditutup manual'); pushAlert('info', 'Sinyal ditutup manual', `Keluar di ${fmt(A.live.c)} (${fpips((A.live.c - s.entry) * s.dir)}).`, false); save(); render(); } }
  else if (act === 'checkUpdate') { if (AND) { toast('Mengecek update…'); AND.checkUpdate(true); } }
  else if (act === 'doUpdate') { if (AND && S.update) { S.dlState = 'Menyiapkan unduhan…'; renderUpd(); AND.downloadUpdate(S.update.url, S.update.version); } }
  else if (act === 'laterUpdate') { S.update = null; renderUpd(); }
});
document.addEventListener('input', e => {
  const k = e.target.dataset && e.target.dataset.per; if (!k) return;
  S.per = { ...S.per, [k]: e.target.value }; save();
  clearTimeout(window.__perT); window.__perT = setTimeout(() => { evaluate(); render(); const inp = document.querySelector('[data-per="' + k + '"]'); if (inp) inp.focus(); }, 500);
});
document.addEventListener('focusout', () => { setTimeout(() => { if (!typing() && renderPending) render(); }, 50); });

render();
if (AND && AND.requestNotify && S.notif) setTimeout(() => AND.requestNotify(), 800);
startData();
if (AND && AND.checkUpdate) setTimeout(() => AND.checkUpdate(false), 1500);
