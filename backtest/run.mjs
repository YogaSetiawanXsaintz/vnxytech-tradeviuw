// Backtest mesin sinyal vnxytech (aturan sama dengan web/app.js) pada data historis PAXG/USDT Binance.
// Data: arsip publik data.binance.vision (zip bulanan). Hasil: backtest/hasil.json
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';

const IV = { M1: '1m', M5: '5m', M15: '15m', M30: '30m', H1: '1h', H4: '4h', D1: '1d' };
const TDIV = { M1: '1min', M5: '5min', M15: '15min', M30: '30min', H1: '1h', H4: '4h', D1: '1day' };
const TDKEY = process.env.TWELVE_DATA_KEY;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const MONTHS = { M1: 2, M5: 3, M15: 6, M30: 6, H1: 12, H4: 24, D1: 72 };
const HTF = { M1: 'M15', M5: 'M30', M15: 'H1', M30: 'H4', H1: 'H4', H4: 'D1', D1: null };
const P = { ma1: 20, ma2: 50, rsi: 14 };
mkdirSync('/tmp/bt', { recursive: true });

function monthsBack(n) {
  const out = [], d = new Date(); d.setUTCDate(1);
  for (let k = 1; k <= n; k++) { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - k, 1)); out.unshift(x.getUTCFullYear() + '-' + String(x.getUTCMonth() + 1).padStart(2, '0')); }
  return out;
}
async function loadTwelve(tf) {
  const startMs = Date.now() - MONTHS[tf] * 30.5 * 864e5, rows = [];
  let end = new Date().toISOString().slice(0, 19).replace('T', ' ');
  for (let page = 0; page < 8; page++) {
    const u = `https://api.twelvedata.com/time_series?symbol=XAU/USD&interval=${TDIV[tf]}&outputsize=5000&timezone=UTC&order=DESC&end_date=${encodeURIComponent(end)}&apikey=${TDKEY}`;
    let j; for (let a = 0; a < 3; a++) { j = await (await fetch(u)).json(); if (j.code === 429) { await sleep(65000); continue; } break; }
    await sleep(8500); // batas gratis 8 permintaan/menit
    if (!j.values) { console.log(tf, 'berhenti:', j.message); break; }
    const got = j.values.map(v => ({ t: Date.parse(v.datetime.length <= 10 ? v.datetime + 'T00:00:00Z' : v.datetime.replace(' ', 'T') + 'Z'), o: +v.open, h: +v.high, l: +v.low, c: +v.close }));
    rows.push(...got);
    const oldest = got[got.length - 1].t;
    if (oldest <= startMs || got.length < 5000) break;
    end = new Date(oldest - 1000).toISOString().slice(0, 19).replace('T', ' ');
  }
  rows.sort((a, b) => a.t - b.t);
  return rows.filter((r, i) => r.t >= startMs && (i === 0 || r.t !== rows[i - 1].t));
}
async function loadTf(tf) {
  if (TDKEY) return loadTwelve(tf);
  const rows = [];
  for (const m of monthsBack(MONTHS[tf])) {
    const name = `PAXGUSDT-${IV[tf]}-${m}`, zip = `/tmp/bt/${name}.zip`;
    if (!existsSync(zip)) {
      const r = await fetch(`https://data.binance.vision/data/spot/monthly/klines/PAXGUSDT/${IV[tf]}/${name}.zip`);
      if (!r.ok) { console.log('lewati', name, r.status); continue; }
      writeFileSync(zip, Buffer.from(await r.arrayBuffer()));
    }
    const csv = execFileSync('unzip', ['-p', zip], { maxBuffer: 256 * 1024 * 1024 }).toString();
    for (const line of csv.split('\n')) {
      const f = line.split(','); if (f.length < 5 || isNaN(+f[0])) continue;
      let t = +f[0]; if (t > 1e14) t = Math.floor(t / 1000); // sejak 2025 data dalam mikrodetik
      rows.push({ t, o: +f[1], h: +f[2], l: +f[3], c: +f[4] });
    }
  }
  rows.sort((a, b) => a.t - b.t);
  return rows.filter((r, i) => i === 0 || r.t !== rows[i - 1].t);
}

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
    if (sH && !sH.used && v[i].c > sH.p) { ev.push({ t: dir === 1 ? 'BOS' : 'CHoCH', d: 1, b: i }); sH.used = true; dir = 1; }
    if (sL && !sL.used && v[i].c < sL.p) { ev.push({ t: dir === -1 ? 'BOS' : 'CHoCH', d: -1, b: i }); sL.used = true; dir = -1; } }
  return ev; }

// indikator penuh; nilai di indeks i hanya memakai data <= i (sama dengan aplikasi)
function indicators(v) {
  const c = v.map(x => x.c), m1 = smaA(c, P.ma1), m2 = smaA(c, P.ma2), r = rsiA(c, P.rsi), atr = atrA(v, 14);
  const e12 = ema(c, 12), e26 = ema(c, 26), macd = c.map((_, k) => e12[k] - e26[k]), sg = ema(macd, 9);
  const ev = smcEvents(v), lastEvAt = new Array(v.length).fill(null); let k = 0, cur = null;
  for (let i = 0; i < v.length; i++) { while (k < ev.length && ev[k].b <= i) cur = ev[k++]; lastEvAt[i] = cur; }
  const trend = c.map((x, i) => m1[i] == null || m2[i] == null ? 0 : x > m1[i] && m1[i] > m2[i] ? 1 : x < m1[i] && m1[i] < m2[i] ? -1 : 0);
  const score = c.map((_, i) => {
    const rr = r[i], e = lastEvAt[i] && lastEvAt[i].b >= i - 20 ? lastEvAt[i].d : 0;
    return trend[i] + (macd[i] - sg[i] > 0 ? 1 : -1) + (rr == null ? 0 : rr > 70 || rr < 30 ? 0 : rr >= 50 ? 1 : -1) + e;
  });
  const hist = macd.map((x, i) => x - sg[i]);
  return { trend, score, atr, hist, lastEvAt };
}

function backtest(v, ind, htf, early, opt) {
  opt = opt || {}; let hk2 = 0;
  const h2 = opt.h1; // filter tren H1
  const h1TrendAt = t => { if (!h2) return 0; while (hk2 + 1 < h2.v.length && h2.v[hk2 + 1].t + h2.ms <= t) hk2++; return h2.v[hk2].t + h2.ms <= t ? h2.ind.trend[hk2] : 0; };
  const res = []; let pos = null; let hk = 0;
  const htfTrendAt = t => { if (!htf) return 0; while (hk + 1 < htf.v.length && htf.v[hk + 1].t + htf.ms <= t) hk++; return htf.v[hk].t + htf.ms <= t ? htf.ind.trend[hk] : 0; };
  const ms = v[1].t - v[0].t;
  const close = (p, price, why) => { const leg = (price - p.entry) * p.dir / p.R; p.realR += p.open * leg; p.open = 0; p.why = why; res.push(p); };
  for (let i = 60; i < v.length; i++) {
    const b = v[i];
    if (pos) { // jalankan posisi di candle i (konservatif: SL dicek lebih dulu)
      const d = pos.dir, adverse = d > 0 ? b.l : b.h, fav = d > 0 ? b.h : b.l;
      if ((adverse - pos.sl) * d <= 0) { close(pos, pos.sl, pos.stage >= 2 ? 'SL di TP1' : pos.stage >= 1 ? 'Break even' : 'Stop Loss'); pos = null; }
      else {
        const prog = (fav - pos.entry) * d;
        if (prog >= pos.R && pos.stage < 1) { pos.stage = 1; pos.realR += 0.5 * 1; pos.open -= 0.5; pos.sl = pos.entry; pos.tp1 = true; }
        if (prog >= 2 * pos.R && pos.stage < 2) { pos.stage = 2; pos.realR += 0.3 * 2; pos.open -= 0.3; pos.sl = pos.entry + d * pos.R; }
        if (prog >= 3 * pos.R) { close(pos, pos.entry + d * 3 * pos.R, 'TP3'); pos = null; }
      }
      if (pos && early && !opt.noCut) { // cut sebelum TP kalau harga berbalik (sama dengan aplikasi)
        const d2 = pos.dir; pos.peak = Math.max(pos.peak || 0, ((d2 > 0 ? b.h : b.l) - pos.entry) * d2);
        const prog = (b.c - pos.entry) * d2, R = pos.R;
        const give = pos.peak >= (opt.arm || 0.5) * R && prog <= (opt.gb || 0.65) * pos.peak;
        const two = d2 > 0 ? (b.c < b.o && v[i - 1].c < v[i - 1].o) : (b.c > b.o && v[i - 1].c > v[i - 1].o);
        const mac = ind.hist[i] * d2 < 0, ev = ind.lastEvAt[i], cho = !!(ev && ev.d === -d2 && ev.b >= i - 2);
        const n = (give ? 1 : 0) + (two ? 1 : 0) + (mac ? 1 : 0) + (cho ? 1 : 0);
        if (prog > 0 && (give || (!opt.giveOnly && n >= 3))) { close(pos, b.c, 'Cut profit'); pos = null; }
        else if (prog < 0 && n >= 3) { close(pos, b.c, 'Cut loss awal'); pos = null; }
      }
    }
    // sinyal baru dari candle i yang sudah tutup
    const sc = ind.score[i], tr = ind.trend[i], ht = htfTrendAt(b.t + ms);
    let want = sc >= 2 && tr >= 0 && ht !== -1 ? 1 : sc <= -2 && tr <= 0 && ht !== 1 ? -1 : 0;
    if (want && h2) { const t1 = h1TrendAt(b.t + ms); if (t1 !== want) want = 0; } // harus searah tren H1
    if (want && opt.ses) { const hh = new Date(b.t).getUTCHours(); if (hh < 7 || hh >= 21) want = 0; } // London + New York
    if (want && opt.atr) { const a = ind.atr.slice(Math.max(0, i - 120), i).filter(x => x != null).sort((x, y) => x - y); if (a.length > 20 && ind.atr[i] < a[Math.floor(a.length / 2)] * 0.8) want = 0; } // volatilitas cukup
    if (want && opt.score3 && Math.abs(sc) < 3) want = 0; // sinyal kuat saja
    if (want && (!pos || pos.dir !== want)) {
      if (pos) { close(pos, b.c, 'Sinyal berlawanan'); pos = null; }
      const atr = ind.atr[i] || (b.h - b.l), lo = Math.min(...v.slice(i - 9, i + 1).map(x => x.l)), hi = Math.max(...v.slice(i - 9, i + 1).map(x => x.h));
      const sm = opt.slm || 1; let sl = want > 0 ? Math.min(b.c - sm * atr, lo - 0.2 * atr) : Math.max(b.c + sm * atr, hi + 0.2 * atr);
      sl = want > 0 ? Math.max(sl, b.c - 2.5 * sm * atr) : Math.min(sl, b.c + 2.5 * sm * atr);
      const R0 = Math.abs(b.c - sl); pos = { dir: want, t: b.t, entry: b.c, sl, R: R0, stage: 0, open: 1, realR: -(opt.spr || 0) / R0, tp1: false, peak: 0 }; // spread dibayar di awal
    }
  }
  return { trades: res, from: v[60].t, to: v[v.length - 1].t };
}

const data = {}, inds = {};
process.on('uncaughtException', e => { writeFileSync('backtest/hasil.json', JSON.stringify({ error: String(e && e.stack || e) }, null, 2)); console.error(e); process.exit(0); });
for (const tf of Object.keys(IV)) { data[tf] = await loadTf(tf); inds[tf] = indicators(data[tf]); console.log(tf, data[tf].length, 'candle'); }
const TFMS = { M1: 6e4, M5: 3e5, M15: 9e5, M30: 18e5, H1: 36e5, H4: 144e5, D1: 864e5 };
const out = { dibuat: new Date().toISOString(), simbol: TDKEY ? 'XAU/USD (Twelve Data)' : 'PAXG/USDT (Binance)', catatan: 'Entry di close candle sinyal. TP1 50% + SL ke entry, TP2 30% + SL ke TP1, TP3 sisa. Bila SL dan TP di candle yang sama, SL dianggap kena dulu. Tanpa spread/komisi.', hasil: {} };
function ringkas(trades, from, to) {
  const n = trades.length, win = trades.filter(t => t.realR > 0.001).length, be = trades.filter(t => Math.abs(t.realR) <= 0.001).length;
  const tp1 = trades.filter(t => t.tp1).length, fullSL = trades.filter(t => t.why === 'Stop Loss').length, tp3 = trades.filter(t => t.why === 'TP3').length;
  const cutP = trades.filter(t => t.why === 'Cut profit').length, cutL = trades.filter(t => t.why === 'Cut loss awal').length;
  const gp = trades.filter(t => t.realR > 0).reduce((a, t) => a + t.realR, 0), gl = -trades.filter(t => t.realR < 0).reduce((a, t) => a + t.realR, 0);
  const totR = trades.reduce((a, t) => a + t.realR, 0);
  return { dari: new Date(from).toISOString().slice(0, 10), sampai: new Date(to).toISOString().slice(0, 10), sinyal: n,
    winrate: n ? +(win / n * 100).toFixed(1) : 0, impas: be, kalah: n - win - be, tp1_tercapai: n ? +(tp1 / n * 100).toFixed(1) : 0,
    tp3_tercapai: n ? +(tp3 / n * 100).toFixed(1) : 0, kena_sl_penuh: n ? +(fullSL / n * 100).toFixed(1) : 0,
    cut_profit: n ? +(cutP / n * 100).toFixed(1) : 0, cut_loss_awal: n ? +(cutL / n * 100).toFixed(1) : 0,
    rata_R: n ? +(totR / n).toFixed(3) : 0, total_R: +totR.toFixed(1), profit_factor: gl ? +(gp / gl).toFixed(2) : null };
}
out.hasil_cut = {};
out.catatan_cut = 'Mode cut awal: tutup di close candle bila posisi untung dan profit turun 35% dari puncak (puncak minimal 0,5R) atau 3 dari 4 tanda berbalik menyala; bila rugi dan 3 dari 4 tanda menyala.';
for (const tf of Object.keys(IV)) {
  const h = HTF[tf] ? { v: data[HTF[tf]], ind: inds[HTF[tf]], ms: TFMS[HTF[tf]] } : null;
  const r1 = backtest(data[tf], inds[tf], h, false), r2 = backtest(data[tf], inds[tf], h, true);
  out.hasil[tf] = ringkas(r1.trades, r1.from, r1.to);
  out.hasil_cut[tf] = ringkas(r2.trades, r2.from, r2.to);
  console.log(tf, 'lama', out.hasil[tf].winrate, out.hasil[tf].profit_factor, '| cut', out.hasil_cut[tf].winrate, out.hasil_cut[tf].profit_factor);
}
out.filter = {};
const BEST = { h1: 1, ses: 1, slm: 1.5, giveOnly: 1, gb: 0.5, arm: 1 }, SPR = 0.41; // spread FXCM 41 pips
const VAR = [
  ['M1', 'terbaik, tanpa spread', BEST], ['M1', 'terbaik + spread 41 pips', { ...BEST, spr: SPR }],
  ['M1', 'cut + H1 + sesi + spread', { h1: 1, ses: 1, spr: SPR }],
  ['M5', 'terbaik + spread 41 pips', { ...BEST, spr: SPR }], ['M15', 'terbaik + spread 41 pips', { ...BEST, spr: SPR }],
  ['M15', 'cut + spread', { spr: SPR }], ['H1', 'cut + spread', { spr: SPR }], ['H1', 'tanpa cut + spread', { noCut: 1, spr: SPR }],
  ['H4', 'cut + spread', { spr: SPR }], ['H4', 'tanpa cut + spread', { noCut: 1, spr: SPR }]];
const h1d = { v: data.H1, ind: inds.H1, ms: TFMS.H1 };
for (const [tf, name, o] of VAR) {
  out.filter[tf] = out.filter[tf] || {};
  const h = HTF[tf] ? { v: data[HTF[tf]], ind: inds[HTF[tf]], ms: TFMS[HTF[tf]] } : null;
  const r = backtest(data[tf], inds[tf], h, true, { ...o, h1: o.h1 ? h1d : null }); out.filter[tf][name] = ringkas(r.trades, r.from, r.to);
  console.log('FILTER', tf, name, out.filter[tf][name].sinyal, out.filter[tf][name].winrate, out.filter[tf][name].profit_factor);
}
writeFileSync('backtest/hasil.json', JSON.stringify(out, null, 2) + '\n');
