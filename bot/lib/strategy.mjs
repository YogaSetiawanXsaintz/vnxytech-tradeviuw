// Aturan sinyal M1 vnxytech (versi terbaik dari backtest): filter tren H1 + sesi London/NY,
// SL 1,5 ATR, TP1/TP2/TP3 = 1R/2R/3R, cut kalau profit turun 50% dari puncak (setelah puncak >= 1R).
// Sinyal hanya dinilai dari candle yang SUDAH TUTUP.

export const P = { ma1: 20, ma2: 50, rsi: 14, slAtr: 1.5, cutArm: 1, cutKeep: 0.5 };

const ema = (a, k) => { const m = 2 / (k + 1), o = [a[0]]; for (let i = 1; i < a.length; i++) o.push(a[i] * m + o[i - 1] * (1 - m)); return o; };
function smaLast(c, k) { if (c.length < k) return null; let s = 0; for (let i = c.length - k; i < c.length; i++) s += c[i]; return s / k; }
function rsiLast(c, k) {
  let g = 0, l = 0;
  for (let i = 1; i < c.length; i++) { const d = c[i] - c[i - 1], u = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= k) { g += u / k; l += dn / k; } else { g = (g * (k - 1) + u) / k; l = (l * (k - 1) + dn) / k; } }
  return c.length > k ? 100 - 100 / (1 + g / (l || 1e-9)) : null;
}
function atrLast(v, k) { let a = null; for (let i = 1; i < v.length; i++) { const tr = Math.max(v[i].h - v[i].l, Math.abs(v[i].h - v[i - 1].c), Math.abs(v[i].l - v[i - 1].c)); a = a == null ? tr : (a * (k - 1) + tr) / k; } return a; }
function lastSmc(v) {
  const K = 3; let sH = null, sL = null, dir = 0, last = null;
  const isH = i => { for (let j = i - K; j <= i + K; j++) if (v[j].h > v[i].h) return false; return true; };
  const isL = i => { for (let j = i - K; j <= i + K; j++) if (v[j].l < v[i].l) return false; return true; };
  for (let i = 0; i < v.length; i++) { const s0 = i - K;
    if (s0 >= K) { if (isH(s0)) sH = { p: v[s0].h, used: false }; if (isL(s0)) sL = { p: v[s0].l, used: false }; }
    if (sH && !sH.used && v[i].c > sH.p) { last = { d: 1, b: i, t: dir === 1 ? 'BOS' : 'CHoCH' }; sH.used = true; dir = 1; }
    if (sL && !sL.used && v[i].c < sL.p) { last = { d: -1, b: i, t: dir === -1 ? 'BOS' : 'CHoCH' }; sL.used = true; dir = -1; } }
  return last;
}
export function trendOf(v) { // v = candle tutup
  const c = v.map(x => x.c), m1 = smaLast(c, P.ma1), m2 = smaLast(c, P.ma2), x = c[c.length - 1];
  return m1 == null || m2 == null ? 0 : x > m1 && m1 > m2 ? 1 : x < m1 && m1 < m2 ? -1 : 0;
}
export function analyse(v) { // v = candle M1 yang sudah tutup, urut lama -> baru
  const c = v.map(x => x.c), i = c.length - 1;
  const trend = trendOf(v), r = rsiLast(c, P.rsi), atr = atrLast(v.slice(-60), 14);
  const e12 = ema(c, 12), e26 = ema(c, 26), macd = c.map((_, k) => e12[k] - e26[k]), sg = ema(macd, 9), hist = macd[i] - sg[i];
  const ev = lastSmc(v), evOk = ev && ev.b >= i - 20 ? ev.d : 0;
  const score = trend + (hist > 0 ? 1 : -1) + (r == null || r > 70 || r < 30 ? 0 : r >= 50 ? 1 : -1) + evOk;
  const w = v.slice(-10);
  return { trend, score, atr, hist, rsi: r, close: c[i], lo: Math.min(...w.map(x => x.l)), hi: Math.max(...w.map(x => x.h)), t: v[i].t };
}
export const inSession = t => { const h = new Date(t).getUTCHours(); return h >= 7 && h < 21; }; // London + New York
/** Arah sinyal: 1 BUY, -1 SELL, 0 tidak ada. */
export function signal(m1, m15, h1, opts = {}) {
  if (m1.length < 80 || m15.length < 55 || h1.length < 55) return { want: 0, why: 'data kurang' };
  const A = analyse(m1), t15 = trendOf(m15), t60 = trendOf(h1);
  if (opts.session !== false && !inSession(A.t + 6e4)) return { want: 0, A, why: 'di luar sesi London/NY' };
  let want = A.score >= 2 && A.trend >= 0 && t15 !== -1 ? 1 : A.score <= -2 && A.trend <= 0 && t15 !== 1 ? -1 : 0;
  if (want && t60 !== want) return { want: 0, A, why: 'tidak searah tren H1' };
  return { want, A, t15, t60, why: want ? 'setup terpenuhi' : `skor ${A.score}` };
}
export function levels(A, dir) {
  const k = P.slAtr;
  let sl = dir > 0 ? Math.min(A.close - k * A.atr, A.lo - 0.2 * A.atr) : Math.max(A.close + k * A.atr, A.hi + 0.2 * A.atr);
  sl = dir > 0 ? Math.max(sl, A.close - 2.5 * k * A.atr) : Math.min(sl, A.close + 2.5 * k * A.atr);
  return sl;
}
/** Jam pasar emas (New York): buka Minggu 18:00, tutup Jumat 17:00, jeda harian 17:00-18:00. */
export function marketOpen(d = new Date()) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', hourCycle: 'h23' });
  const p = {}; f.formatToParts(d).forEach(x => { p[x.type] = x.value; });
  const wd = p.weekday, h = (+p.hour) % 24;
  if (wd === 'Sat') return false; if (wd === 'Sun') return h >= 18; if (wd === 'Fri') return h < 17; return h !== 17;
}
