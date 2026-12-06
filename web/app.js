'use strict';
/* vnxytech · Analisa XAU/USD — data contoh (belum tersambung ke server FXCM) */

const THEMES = {
  blue:   { label: 'Blue',   bg: '#030A1A', panel: '#0A1630', line: '#173062', text: '#E6F1FF', muted: '#8FA8CF', accent: '#2FD4FF', accent2: '#B26BFF', neon: true },
  green:  { label: 'Green',  bg: '#040B07', panel: '#0A1610', line: '#17392B', text: '#E6FFF3', muted: '#8FB8A6', accent: '#39FF88', accent2: '#2FD4FF', neon: true },
  pink:   { label: 'Pink',   bg: '#0D0510', panel: '#18091C', line: '#3D1845', text: '#FFEAF7', muted: '#C99CBC', accent: '#FF3EA5', accent2: '#FFC83D', neon: true },
  purple: { label: 'Purple', bg: '#08061A', panel: '#120E2B', line: '#2E2662', text: '#EEEAFF', muted: '#A99FD6', accent: '#B26BFF', accent2: '#2FD4FF', neon: true },
  gold:   { label: 'Gold',   bg: '#0C0A04', panel: '#18140A', line: '#3B3117', text: '#FFF6DD', muted: '#C2B28A', accent: '#FFC83D', accent2: '#FF8A3D', neon: true },
  white:  { label: 'White',  bg: '#F3F5FA', panel: '#FFFFFF', line: '#DCE2EE', text: '#0E1424', muted: '#525D75', accent: '#1F4FFF', accent2: '#B0007A', neon: false },
  dark:   { label: 'Dark',   bg: '#0A0A0C', panel: '#151518', line: '#2A2A31', text: '#EDEDF0', muted: '#9C9CA6', accent: '#E8E8EC', accent2: '#8A8AF0', neon: false }
};
const CFG = { M1: [3, 1.2], M5: [5, 2.4], M15: [7, 4.5], M30: [17, 6.5], H1: [11, 9], H4: [23, 18], D1: [41, 35] };
const DEF_PER = { ma1: '20', ma2: '50', rsi: '14' };
const N = 70, W0 = () => (window.innerWidth < 640 ? 40 : 24);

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
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>'
};
const TOOLS = [['cursor', 'Kursor'], ['line', 'Garis tren'], ['pen', 'Pen gambar bebas'], ['rect', 'Kotak'], ['long', 'Posisi Long'], ['short', 'Posisi Short'], ['undo', 'Urungkan'], ['trash', 'Hapus semua gambar']];
const HINT = { cursor: 'Klik gambar untuk pilih · tarik untuk geser · tarik batas hijau/merah untuk atur R:R', line: 'Tarik untuk menggambar garis', pen: 'Tahan dan gambar bebas', rect: 'Tarik untuk menggambar kotak', long: 'Ketuk grafik untuk pasang posisi Long', short: 'Ketuk grafik untuk pasang posisi Short' };

/* ---------- state ---------- */
const saved = (() => { try { return JSON.parse(localStorage.getItem('vnxy') || '{}'); } catch (e) { return {}; } })();
const S = Object.assign({
  theme: 'blue', tf: 'H1', ind: { ma20: true, ma50: true, smc: true, rsi: true }, per: { ...DEF_PER },
  shapes: [{ type: 'long', x: 62, w: 24, y: 46, tp: 34, sl: 52 }]
}, saved, { tool: 'cursor', draft: null, sel: null, drag: null, showSet: false, update: null, dlState: '' });
if (!THEMES[S.theme]) S.theme = 'blue';
if (!CFG[S.tf]) S.tf = 'H1';
const save = () => { try { localStorage.setItem('vnxy', JSON.stringify({ theme: S.theme, tf: S.tf, ind: S.ind, per: S.per, shapes: S.shapes })); } catch (e) {} };

const AND = window.Android || null;
const VERSION = AND && AND.getVersionName ? AND.getVersionName() : 'web';

/* ---------- data & indikator ---------- */
const fmt = v => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const clampInt = (v, a, b, d) => { const x = parseInt(v, 10); return isNaN(x) ? d : Math.max(a, Math.min(b, x)); };
function gen(tf) {
  let s = CFG[tf][0]; const vol = CFG[tf][1];
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  let p = 4120; const a = [];
  for (let i = 0; i < 120; i++) { const o = p, c = o + (rnd() - 0.46) * vol * 1.6; a.push({ o, c, h: Math.max(o, c) + rnd() * vol * 0.8, l: Math.min(o, c) - rnd() * vol * 0.8 }); p = c; }
  return a;
}
const ema = (a, k) => { const m = 2 / (k + 1), o = [a[0]]; for (let i = 1; i < a.length; i++) o.push(a[i] * m + o[i - 1] * (1 - m)); return o; };
const smaA = (c, k) => c.map((_, i) => i < k - 1 ? null : c.slice(i - k + 1, i + 1).reduce((x, y) => x + y, 0) / k);
function rsiA(c, k) {
  const o = [null]; let g = 0, l = 0;
  for (let i = 1; i < c.length; i++) {
    const d = c[i] - c[i - 1], u = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= k) { g += u / k; l += dn / k; o.push(i < k ? null : 100 - 100 / (1 + g / (l || 1e-9))); }
    else { g = (g * (k - 1) + u) / k; l = (l * (k - 1) + dn) / k; o.push(100 - 100 / (1 + g / (l || 1e-9))); }
  }
  return o;
}
function analyse(tf, P) {
  const all = gen(tf), c = all.map(x => x.c), n = c.length, last = c[n - 1];
  const m1 = smaA(c, P.ma1), m2 = smaA(c, P.ma2), r = rsiA(c, P.rsi), bbm = smaA(c, 20)[n - 1];
  const w = c.slice(-20), sd = Math.sqrt(w.reduce((a, b) => a + (b - bbm) ** 2, 0) / 20), bpos = (last - (bbm - 2 * sd)) / (4 * sd) * 100;
  const e12 = ema(c, 12), e26 = ema(c, 26), macd = c.map((_, i) => e12[i] - e26[i]), hist = macd[n - 1] - ema(macd, 9)[n - 1];
  const sigs = [
    last > m1[n - 1] && m1[n - 1] > m2[n - 1] ? 'Beli' : last < m1[n - 1] && m1[n - 1] < m2[n - 1] ? 'Jual' : 'Netral',
    r[n - 1] < 30 ? 'Beli' : r[n - 1] > 70 ? 'Jual' : 'Netral',
    bpos < 10 ? 'Beli' : bpos > 90 ? 'Jual' : 'Netral',
    hist > 0 ? 'Beli' : 'Jual'];
  const score = sigs.reduce((a, x) => a + (x === 'Beli' ? 1 : x === 'Jual' ? -1 : 0), 0);
  return { name: tf, all, c, m1, m2, r, last, bpos, hist, sigs, score, verdict: score >= 2 ? 'Beli' : score <= -2 ? 'Jual' : 'Netral' };
}
function smcEvents(view) {
  const K = 3, isH = i => view.slice(i - K, i + K + 1).every(x => x.h <= view[i].h), isL = i => view.slice(i - K, i + K + 1).every(x => x.l >= view[i].l);
  let sH = null, sL = null, dir = 0; const ev = [];
  for (let i = 0; i < view.length; i++) {
    const s0 = i - K;
    if (s0 >= K) { if (isH(s0)) sH = { i: s0, p: view[s0].h, used: false }; if (isL(s0)) sL = { i: s0, p: view[s0].l, used: false }; }
    if (sH && !sH.used && view[i].c > sH.p) { ev.push({ t: dir === 1 ? 'BOS' : 'CHoCH', d: 1, a: sH.i, b: i, p: sH.p }); sH.used = true; dir = 1; }
    if (sL && !sL.used && view[i].c < sL.p) { ev.push({ t: dir === -1 ? 'BOS' : 'CHoCH', d: -1, a: sL.i, b: i, p: sL.p }); sL.used = true; dir = -1; }
  }
  return ev;
}

/* ---------- model ---------- */
let M = null;
function model() {
  const th = THEMES[S.theme], light = S.theme === 'white';
  const UP = light ? '#0B8457' : '#34D399', DN = light ? '#C62848' : '#FF5C7A', NEU = th.muted;
  const P = { ma1: clampInt(S.per.ma1, 2, 100, 20), ma2: clampInt(S.per.ma2, 2, 100, 50), rsi: clampInt(S.per.rsi, 2, 50, 14) };
  const A = analyse(S.tf, P), n = A.c.length, off = n - N, view = A.all.slice(off);
  const hi = Math.max(...view.map(x => x.h)), lo = Math.min(...view.map(x => x.l)), rg = hi - lo;
  const y = v => (hi - v) / rg * 100;
  return { th, light, UP, DN, NEU, P, A, n, off, view, hi, lo, rg, y, COLS: [th.accent, th.accent2, UP, DN],
    L1: 'MA ' + P.ma1, L2: 'MA ' + P.ma2, LR: 'RSI ' + P.rsi, mtf: Object.keys(CFG).map(tf => analyse(tf, P)) };
}

function applyTheme() {
  const th = THEMES[S.theme], r = document.documentElement.style, light = S.theme === 'white';
  const vars = { bg: th.bg, panel: th.panel, line: th.line, text: th.text, muted: th.muted, acc: th.accent, acc2: th.accent2,
    accA: th.accent + '26', accB: th.accent + '77', accC: th.accent + '14', sunk: light ? '#F3F5FA' : th.bg,
    up: light ? '#0B8457' : '#34D399', dn: light ? '#C62848' : '#FF5C7A', onAcc: light ? '#FFFFFF' : (S.theme === 'dark' ? '#0A0A0C' : th.bg) };
  Object.keys(vars).forEach(k => r.setProperty('--' + k, vars[k]));
  document.documentElement.classList.toggle('neon', th.neon);
  const mc = document.querySelector('meta[name=theme-color]'); if (mc) mc.content = th.bg;
  if (AND && AND.setBarColor) try { AND.setBarColor(th.bg, light); } catch (e) {}
}

/* ---------- render ---------- */
const badge = (lab, M, big) => { const c = lab === 'Beli' ? M.UP : lab === 'Jual' ? M.DN : M.NEU; return `<span class="bdg" style="color:${c};border-color:${c}${big ? ';font-size:13px' : ''}">${lab}</span>`; };
const tag = (t, c) => `<span class="tag" style="color:${c};border-color:${c}">${t}</span>`;
const ptsOf = (arr, M, fy) => arr.slice(M.off).map((v, i) => v == null ? null : ((i + 0.5) / N * 1000).toFixed(1) + ',' + fy(v).toFixed(2)).filter(Boolean).join(' ');

function render() {
  applyTheme();
  M = model();
  const { th, UP, DN, NEU, A, n, view, hi, rg, y, P } = M;
  const glowOn = th.neon;
  const last = A.last, prev = A.c[n - 25], ch = last - prev, ma1 = A.m1[n - 1], ma2 = A.m2[n - 1], rsiNow = A.r[n - 1];
  const atr = A.all.slice(-14).reduce((a, x) => a + (x.h - x.l), 0) / 14;
  const w24 = A.all.slice(-24), H = Math.max(...w24.map(x => x.h)), L = Math.min(...w24.map(x => x.l)), PV = (H + L + last) / 3;
  const trend = A.sigs[0].toUpperCase(), tCol = trend === 'BELI' ? UP : trend === 'JUAL' ? DN : NEU;

  const candles = view.map(c => { const col = c.c >= c.o ? UP : DN, sh = glowOn ? `;box-shadow:0 0 6px ${col}66` : '';
    return `<div class="c"><i style="top:${y(c.h)}%;height:${y(c.l) - y(c.h)}%;background:${col}"></i><b style="top:${y(Math.max(c.o, c.c))}%;height:${Math.max(0.5, Math.abs(y(c.o) - y(c.c)))}%;background:${col}${sh}"></b></div>`; }).join('');
  const smc = S.ind.smc ? smcEvents(view).map(e => { const c = e.d > 0 ? UP : DN;
    return `<div class="smc" style="left:${(e.a + 0.5) / N * 100}%;width:${(e.b - e.a) / N * 100}%;top:${y(e.p)}%;border-top:1px dashed ${c}"><span style="color:${c};transform:${e.d > 0 ? 'translate(-50%,-115%)' : 'translate(-50%,15%)'}">${e.t}</span></div>`; }).join('') : '';
  const ticks = [0, 1, 2, 3, 4].map(i => `<span class="mono">${fmt(hi - rg * i / 4)}</span>`).join('');

  const anyOn = S.ind.ma20 || S.ind.ma50 || S.ind.smc || S.ind.rsi;
  const indBtns = [['ma20', M.L1, th.accent, '50%'], ['ma50', M.L2, th.accent2, '50%'], ['smc', 'CHoCH / BOS', UP, '2px'], ['rsi', M.LR, th.accent, '2px']]
    .map(([k, lab, c, rad]) => `<button type="button" class="chip ${S.ind[k] ? 'on' : 'off'}" data-act="ind" data-k="${k}" aria-pressed="${S.ind[k]}"><span class="dot" style="border-radius:${rad};background:${S.ind[k] ? c : 'transparent'};border:1px solid ${c}"></span>${lab}</button>`).join('');
  const setPanel = S.showSet ? `<div class="setp">
    ${[['ma1', 'Periode MA cepat', 2, 100], ['ma2', 'Periode MA lambat', 2, 100], ['rsi', 'Periode RSI', 2, 50]].map(([k, lab, a, b]) =>
      `<label>${lab}<input type="number" inputmode="numeric" min="${a}" max="${b}" step="1" value="${S.per[k]}" data-per="${k}"></label>`).join('')}
    <button type="button" class="btn" data-act="resetPer">Kembalikan default</button>
    <span class="muted s12">MA 2–100 · RSI 2–50 · grafik, sinyal dan tabel ikut berubah</span></div>` : '';

  const inds = [
    [M.L1, fmt(ma1), last > ma1 ? tag('Harga di atas', UP) : tag('Harga di bawah', DN)],
    [M.L2, fmt(ma2), last > ma2 ? tag('Harga di atas', UP) : tag('Harga di bawah', DN)],
    [M.LR, rsiNow.toFixed(1), rsiNow > 70 ? tag('Jenuh beli', DN) : rsiNow < 30 ? tag('Jenuh jual', UP) : tag('Normal', NEU)],
    ['ATR 14', fmt(atr), tag('Volatilitas', NEU)], ['High 24', fmt(H), tag('Tertinggi', NEU)], ['Low 24', fmt(L), tag('Terendah', NEU)]
  ].map(([nm, v, t]) => `<div class="li"><span class="muted">${nm}</span><span style="display:flex;gap:8px;align-items:center"><span class="mono">${v}</span>${t}</span></div>`).join('');

  const mtf = M.mtf, total = mtf.reduce((a, d) => a + d.score, 0), totalLabel = total >= 5 ? 'Beli' : total <= -5 ? 'Jual' : 'Netral';
  const rowsDef = [['Tren ' + M.L1 + '/' + P.ma2, 'Harga vs ' + M.L1 + ' vs ' + M.L2, d => fmt(d.m1[n - 1])], [M.LR, '<30 beli · >70 jual', d => d.r[n - 1].toFixed(1)],
    ['Bollinger (20, 2)', 'Posisi harga di pita', d => d.bpos.toFixed(0) + '%'], ['MACD (12, 26, 9)', 'Histogram positif/negatif', d => d.hist.toFixed(2)]];
  const rows = rowsDef.map(([nm, rule, f], k) => `<tr><td><div style="font-weight:600">${nm}</div><div class="muted s12">${rule.replace('<', '&lt;').replace('>', '&gt;')}</div></td>${mtf.map(d => `<td>${badge(d.sigs[k], M)}<div class="muted s11" style="margin-top:4px">${f(d)}</div></td>`).join('')}</tr>`).join('')
    + `<tr><td><div style="font-weight:600">Kesimpulan</div><div class="muted s12">Skor dari 4 indikator</div></td>${mtf.map(d => `<td>${badge(d.verdict, M, true)}<div class="muted s11" style="margin-top:4px">Skor ${d.score > 0 ? '+' : ''}${d.score}</div></td>`).join('')}</tr>`;
  const alerts = [];
  mtf.forEach(d => { const rv = d.r[n - 1];
    if (rv > 70) alerts.push(['RSI di atas 70 (' + rv.toFixed(1) + ')', d.name, DN]);
    if (rv < 30) alerts.push(['RSI di bawah 30 (' + rv.toFixed(1) + ')', d.name, UP]);
    if (d.bpos > 90) alerts.push(['Harga menyentuh pita atas Bollinger', d.name, DN]);
    if (d.bpos < 10) alerts.push(['Harga menyentuh pita bawah Bollinger', d.name, UP]); });
  mtf.forEach(d => alerts.push(['Kesimpulan ' + d.verdict.toLowerCase(), d.name, d.verdict === 'Beli' ? UP : d.verdict === 'Jual' ? DN : NEU]));
  const pivots = [['S2', PV - (H - L), UP], ['S1', 2 * PV - H, UP], ['Pivot', PV, th.text], ['R1', 2 * PV - L, DN], ['R2', PV + (H - L), DN]];

  document.getElementById('app').innerHTML = `<div class="wrap">
<header class="top">
  <div class="brand"><img class="logo" src="logo.png" alt="Logo vnxytech" width="60" height="60"><div><h1>vnxytech</h1><div class="muted s12">nxy · Analisa XAU/USD</div></div></div>
  <div class="themes" role="group" aria-label="Tema warna">${Object.keys(THEMES).map(k => `<button type="button" class="chip ${k === S.theme ? 'on' : ''}" data-act="theme" data-k="${k}" aria-pressed="${k === S.theme}"><span class="dot" style="background:${THEMES[k].accent};border:1px solid ${k === 'white' ? '#9AA3B5' : THEMES[k].accent}${THEMES[k].neon ? ';box-shadow:0 0 8px ' + THEMES[k].accent : ''}"></span>${THEMES[k].label}</button>`).join('')}</div>
</header>
<section class="panel hero"><div class="motto">One step to the next step.</div><div class="pill">Data contoh — bukan harga live</div></section>
<div class="row">
<main class="grow panel">
  <div class="pricebar">
    <div style="display:flex;align-items:baseline;gap:12px;flex-wrap:wrap"><span class="price mono">${fmt(last)}</span><span class="mono" style="font-size:14px;color:${ch >= 0 ? UP : DN}">${(ch >= 0 ? '+' : '') + fmt(ch)} (${(ch / prev * 100).toFixed(2)}%)</span></div>
    <div class="tfs">${Object.keys(CFG).map(t => `<button type="button" class="tf ${t === S.tf ? 'on' : ''}" data-act="tf" data-k="${t}">${t}</button>`).join('')}</div>
  </div>
  <div class="legend">
    <button type="button" class="chip on" data-act="indAll" aria-pressed="${!anyOn}">${ICON(IC.eye, 16)}${anyOn ? 'Sembunyikan indikator' : 'Tampilkan indikator'}</button>
    ${indBtns}
    <button type="button" class="chip ${S.showSet ? 'on' : ''}" data-act="toggleSet" aria-expanded="${S.showSet}">${ICON(IC.gear, 16)}Atur indikator</button>
  </div>
  ${setPanel}
  <div id="selwrap" class="selwrap"></div>
  <div class="chartrow">
    <div class="tools" role="toolbar" aria-label="Alat gambar">${TOOLS.map(([k, lab]) => `<button type="button" class="tool ${S.tool === k ? 'on' : ''}" data-act="tool" data-k="${k}" aria-label="${lab}" title="${lab}">${ICON(IC[k])}</button>`).join('')}</div>
    <div class="chart" id="chart">
      ${candles}
      <svg class="layer" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
        ${S.ind.ma20 ? `<polyline points="${ptsOf(A.m1, M, y)}" fill="none" stroke="${th.accent}" stroke-width="1.8" vector-effect="non-scaling-stroke"/>` : ''}
        ${S.ind.ma50 ? `<polyline points="${ptsOf(A.m2, M, y)}" fill="none" stroke="${th.accent2}" stroke-width="1.6" vector-effect="non-scaling-stroke"/>` : ''}
      </svg>
      ${smc}
      <div id="draw"></div>
      <div class="ov" id="ov" role="application" aria-label="Area gambar grafik" style="cursor:${S.tool === 'cursor' ? 'default' : 'crosshair'}"></div>
    </div>
    <div class="axis">${ticks}</div>
  </div>
  ${S.ind.rsi ? `<div style="margin-top:12px" class="muted s12">${M.LR} · ${rsiNow.toFixed(1)}</div>
  <div class="rsi"><div class="hl" style="top:30%;border-color:${DN}88"></div><div class="hl" style="top:70%;border-color:${UP}88"></div>
    <svg class="layer" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${ptsOf(A.r, M, v => 100 - v)}" fill="none" stroke="${th.accent}" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg></div>` : ''}
</main>
<aside class="side">
  <section class="panel"><div class="muted s12">RINGKASAN SINYAL · ${S.tf}</div>
    <div class="sig" style="color:${tCol}${glowOn ? ';text-shadow:0 0 14px ' + tCol : ''}">${trend}</div>
    <p class="note">Harga ${last > ma1 ? 'di atas' : 'di bawah'} ${M.L1}, ${M.L1} ${ma1 > ma2 ? 'di atas' : 'di bawah'} ${M.L2}, ${M.LR} ${rsiNow.toFixed(1)}. Bukan saran investasi.</p></section>
  <section class="panel"><h2 style="margin-bottom:8px">Indikator</h2>${inds}</section>
</aside>
</div>
<div class="row">
  <section class="grow panel">
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px"><h2>Tabel sinyal multi-timeframe</h2>
      <span style="display:flex;align-items:center;gap:8px"><span class="muted s12">Skor gabungan</span>${badge(totalLabel, M)}<span class="mono" style="font-size:13px">${total > 0 ? '+' : ''}${total} / ${mtf.length * 4}</span></span></div>
    <div class="tbl"><table><thead><tr><th>Indikator</th>${mtf.map(d => `<th>${d.name}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>
  </section>
  <aside class="side panel" style="gap:0"><h2 style="margin-bottom:8px">Peringatan aktif</h2>
    ${alerts.slice(0, 6).map(([t, f, c]) => `<div class="li" style="justify-content:flex-start"><span class="dot" style="background:${c};margin-top:4px;align-self:flex-start${glowOn ? ';box-shadow:0 0 6px ' + c : ''}"></span><div><div style="font-size:14px">${t}</div><div class="muted s12">Timeframe ${f}</div></div></div>`).join('')}
  </aside>
</div>
<section class="panel"><h2>Level pivot (${S.tf})</h2><div class="piv">${pivots.map(([nm, v, c]) => `<div class="cell"><div class="muted s12">${nm}</div><div class="mono" style="font-size:15px;font-weight:600;color:${c};margin-top:4px">${fmt(v)}</div></div>`).join('')}</div></section>
<footer><span>© vnxytech · nxy · One step to the next step</span>
  <span style="display:flex;align-items:center;gap:8px">Versi ${VERSION}${AND ? ' <button type="button" class="btn" data-act="checkUpdate">Cek update</button>' : ''}</span></footer>
</div>`;
  renderDraw();
  renderUpd();
}

/* ---------- gambar ---------- */
const gx = s => Math.min(s.x, 100 - s.w);
const priceAt = v => M.hi - v / 100 * M.rg;
function renderDraw() {
  const el = document.getElementById('draw'); if (!el) return;
  const { th, UP, DN, COLS, light } = M, sel = S.sel, shapes = S.shapes;
  let svg = '', html = '', bar = '';
  [...shapes, ...(S.draft ? [S.draft] : [])].forEach((s, i) => {
    if (!s.pts) return;
    const P = s.type === 'rect' ? [s.pts[0], [s.pts[1][0], s.pts[0][1]], s.pts[1], [s.pts[0][0], s.pts[1][1]], s.pts[0]] : s.pts;
    const col = COLS[s.c || 0];
    svg += `<polyline points="${P.map(q => q[0].toFixed(2) + ',' + q[1].toFixed(2)).join(' ')}" fill="${s.type === 'rect' ? col + '1F' : 'none'}" stroke="${col}" stroke-width="${(s.type === 'pen' ? 2.5 : 2) + (i === sel ? 1.5 : 0)}" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
  });
  const pc = v => (v >= 0 ? '+' : '') + v.toFixed(2) + '%';
  shapes.forEach((s, i) => {
    if (s.pts) return;
    const lg = s.type === 'long', x = gx(s), on = sel === i;
    const en = priceAt(s.y), tp = priceAt(s.tp), sl = priceAt(s.sl), rr = Math.abs(s.tp - s.y) / Math.max(0.01, Math.abs(s.sl - s.y));
    const box = (a, b, c, t) => `<div class="pos" style="left:${x}%;width:${s.w}%;top:${Math.min(a, b)}%;height:${Math.abs(b - a)}%;background:${c}${on ? '40' : '2A'};border:1px solid ${c}${on ? 'FF' : '99'}">${t}</div>`;
    html += box(s.y, s.tp, UP, 'Target ' + fmt(tp) + ' (' + pc((tp - en) / en * 100) + ')') + box(s.y, s.sl, DN, 'Stop ' + fmt(sl) + ' (' + pc((sl - en) / en * 100) + ')')
      + `<div class="entry" style="left:${x}%;width:${s.w}%;top:${s.y}%"><span style="background:${lg ? UP : DN};color:${light ? '#FFFFFF' : '#05070C'}">${lg ? 'Long' : 'Short'} @ ${fmt(en)} · R:R ${rr.toFixed(2)}</span></div>`;
  });
  const ss = sel != null ? shapes[sel] : null;
  if (ss) {
    const hs = (x, y) => { html += `<div class="hdl" style="left:${x}%;top:${y}%"></div>`; };
    if (ss.type === 'rect') { const [a, b] = ss.pts; [a, b, [a[0], b[1]], [b[0], a[1]]].forEach(q => hs(q[0], q[1])); }
    else if (ss.pts) { hs(ss.pts[0][0], ss.pts[0][1]); const L = ss.pts[ss.pts.length - 1]; hs(L[0], L[1]); }
    else { const x = gx(ss); hs(x, ss.tp); hs(x, ss.sl); hs(x, ss.y); hs(x + ss.w, (ss.tp + ss.sl) / 2); }
    const label = { line: 'Garis', pen: 'Pen', rect: 'Kotak', long: 'Long', short: 'Short' }[ss.type];
    bar = `<div class="selbar"><b>${label}</b>`
      + (ss.pts ? COLS.map((c, k) => `<button type="button" class="sw ${(ss.c || 0) === k ? 'on' : ''}" style="background:${c}" data-act="color" data-k="${k}" aria-label="Warna ${k + 1}"></button>`).join('') : `<button type="button" class="btn" data-act="flip">Balik arah</button>`)
      + `<button type="button" class="btn del" data-act="delSel" aria-label="Hapus gambar ini">${ICON(IC.trash, 16)}Hapus</button></div>`;
  }
  const sw = document.getElementById('selwrap'); if (sw) sw.innerHTML = bar || `<span class="muted s12">${HINT[S.tool]}</span>`;
  el.innerHTML = `<svg class="layer" style="z-index:2" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${svg}</svg>` + html;
}

function pt(e) { const r = document.getElementById('ov').getBoundingClientRect(); return { r, p: [Math.max(0, Math.min(100, (e.clientX - r.left) / r.width * 100)), Math.max(0, Math.min(100, (e.clientY - r.top) / r.height * 100))] }; }
function hit(p, r) {
  const tx = 12 / r.width * 100, ty = 12 / r.height * 100, sh = S.shapes;
  const near = (a, b) => Math.abs(a[0] - b[0]) < tx && Math.abs(a[1] - b[1]) < ty;
  const segD = (q, a, b) => { const kx = r.width / 100, ky = r.height / 100, ax = a[0] * kx, ay = a[1] * ky, dx = b[0] * kx - ax, dy = b[1] * ky - ay, px = q[0] * kx, py = q[1] * ky;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(px - ax - t * dx, py - ay - t * dy); };
  const order = sh.map((_, i) => i).reverse();
  if (S.sel != null && S.sel < sh.length) { order.splice(order.indexOf(S.sel), 1); order.unshift(S.sel); }
  for (const i of order) {
    const s = sh[i];
    if (s.type === 'line') { if (near(p, s.pts[0])) return { i, part: 'p0' }; if (near(p, s.pts[1])) return { i, part: 'p1' }; if (segD(p, s.pts[0], s.pts[1]) < 10) return { i, part: 'move' }; }
    else if (s.type === 'rect') { const [a, b] = s.pts, cs = [a, b, [a[0], b[1]], [b[0], a[1]]];
      for (let k = 0; k < 4; k++) if (near(p, cs[k])) return { i, part: 'c' + k };
      if (p[0] > Math.min(a[0], b[0]) - tx && p[0] < Math.max(a[0], b[0]) + tx && p[1] > Math.min(a[1], b[1]) - ty && p[1] < Math.max(a[1], b[1]) + ty) return { i, part: 'move' }; }
    else if (s.type === 'pen') { for (let k = 1; k < s.pts.length; k++) if (segD(p, s.pts[k - 1], s.pts[k]) < 10) return { i, part: 'move' }; }
    else { const x = gx(s), top = Math.min(s.tp, s.sl), bot = Math.max(s.tp, s.sl);
      if (p[0] < x - tx || p[0] > x + s.w + tx) continue;
      if (Math.abs(p[1] - s.tp) < ty) return { i, part: 'tp' };
      if (Math.abs(p[1] - s.sl) < ty) return { i, part: 'sl' };
      if (Math.abs(p[1] - s.y) < ty) return { i, part: 'entry' };
      if (Math.abs(p[0] - (x + s.w)) < tx && p[1] > top && p[1] < bot) return { i, part: 'width' };
      if (p[1] > top && p[1] < bot) return { i, part: 'move' }; }
  }
  return null;
}
function onDown(e) {
  const { r, p } = pt(e); try { e.target.setPointerCapture(e.pointerId); } catch (_) {}
  const t = S.tool;
  if (t === 'line' || t === 'rect') { S.draft = { type: t, pts: [p, p], c: 0 }; S.sel = null; return renderDraw(); }
  if (t === 'pen') { S.draft = { type: 'pen', pts: [p], c: 1 }; S.sel = null; return renderDraw(); }
  if (t === 'long' || t === 'short') { const lg = t === 'long', cl = v => Math.max(1, Math.min(99, v));
    const w0 = W0(); S.shapes.push({ type: t, x: Math.min(p[0], 100 - w0), w: w0, y: p[1], tp: cl(p[1] + (lg ? -10 : 10)), sl: cl(p[1] + (lg ? 5 : -5)) });
    S.sel = S.shapes.length - 1; S.tool = 'cursor'; save(); return render(); }
  const h = hit(p, r);
  if (h) { S.sel = h.i; S.drag = { ...h, p0: p, orig: JSON.parse(JSON.stringify(S.shapes[h.i])) }; } else { S.sel = null; S.drag = null; }
  renderDraw();
}
function onMove(e) {
  const d = S.draft, g = S.drag; if (!d && !g) return;
  const { p } = pt(e);
  if (d) { if (d.type === 'pen') d.pts.push(p); else d.pts = [d.pts[0], p]; return renderDraw(); }
  const dx = p[0] - g.p0[0], dy = p[1] - g.p0[1], o = g.orig, s = { ...o }, mv = q => [q[0] + dx, q[1] + dy];
  if (o.type === 'line') s.pts = g.part === 'p0' ? [p, o.pts[1]] : g.part === 'p1' ? [o.pts[0], p] : o.pts.map(mv);
  else if (o.type === 'rect') { const [a, b] = o.pts;
    s.pts = g.part === 'c0' ? [p, b] : g.part === 'c1' ? [a, p] : g.part === 'c2' ? [[p[0], a[1]], [b[0], p[1]]] : g.part === 'c3' ? [[a[0], p[1]], [p[0], b[1]]] : o.pts.map(mv); }
  else if (o.type === 'pen') s.pts = o.pts.map(mv);
  else { const lg = o.type === 'long';
    if (g.part === 'move') { s.x = Math.max(0, Math.min(100 - o.w, o.x + dx)); s.y = o.y + dy; s.tp = o.tp + dy; s.sl = o.sl + dy; }
    if (g.part === 'tp') s.tp = lg ? Math.min(o.y - 0.5, o.tp + dy) : Math.max(o.y + 0.5, o.tp + dy);
    if (g.part === 'sl') s.sl = lg ? Math.max(o.y + 0.5, o.sl + dy) : Math.min(o.y - 0.5, o.sl + dy);
    if (g.part === 'entry') s.y = Math.max(Math.min(o.tp, o.sl) + 0.5, Math.min(Math.max(o.tp, o.sl) - 0.5, o.y + dy));
    if (g.part === 'width') s.w = Math.max(6, Math.min(100 - gx(o), o.w + dx)); }
  S.shapes[g.i] = s; renderDraw();
}
function onUp() {
  const d = S.draft;
  if (d) {
    S.draft = null;
    const ok = d.type === 'pen' ? d.pts.length > 2 : Math.hypot(d.pts[1][0] - d.pts[0][0], d.pts[1][1] - d.pts[0][1]) > 0.8;
    if (ok) { S.shapes.push(d); S.sel = S.shapes.length - 1; save(); if (d.type !== 'pen') { S.tool = 'cursor'; return render(); } }
    return renderDraw();
  }
  if (S.drag) { S.drag = null; save(); }
}

/* ---------- update aplikasi ---------- */
function renderUpd() {
  const el = document.getElementById('upd'), u = S.update;
  if (!u) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="updcard" role="dialog" aria-label="Update tersedia"><h3>Versi baru ${u.version} tersedia</h3>
    <p>${(u.notes || 'Perbaikan dan fitur baru.').replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]))}</p>
    <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><button type="button" class="btn pri" data-act="doUpdate">${S.dlState || 'Update sekarang'}</button>
    <button type="button" class="btn big" data-act="laterUpdate">Nanti</button></div></div>`;
}
let toastT = null;
function toast(msg) { const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3200); }
window.vnxyUpdate = info => { if (!info) return toast('Aplikasi sudah versi terbaru (' + VERSION + ')'); S.update = info; S.dlState = ''; renderUpd(); };
window.vnxyStatus = msg => { if (S.update && msg) { S.dlState = msg; renderUpd(); } toast(msg); };

/* ---------- event ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const k = b.dataset.k, act = b.dataset.act;
  if (act === 'theme') { S.theme = k; save(); render(); }
  else if (act === 'tf') { S.tf = k; save(); render(); }
  else if (act === 'ind') { S.ind = { ...S.ind, [k]: !S.ind[k] }; save(); render(); }
  else if (act === 'indAll') { const on = !(S.ind.ma20 || S.ind.ma50 || S.ind.smc || S.ind.rsi); S.ind = { ma20: on, ma50: on, smc: on, rsi: on }; save(); render(); }
  else if (act === 'toggleSet') { S.showSet = !S.showSet; render(); }
  else if (act === 'resetPer') { S.per = { ...DEF_PER }; save(); render(); }
  else if (act === 'tool') {
    if (k === 'undo') { S.shapes.pop(); S.sel = null; }
    else if (k === 'trash') { if (S.shapes.length && !confirmClear()) return; S.shapes = []; S.sel = null; S.tool = 'cursor'; }
    else { S.tool = k; S.sel = null; }
    save(); render();
  }
  else if (act === 'color') { S.shapes[S.sel] = { ...S.shapes[S.sel], c: +k }; save(); renderDraw(); }
  else if (act === 'flip') { const o = S.shapes[S.sel], cl = v => Math.max(0.5, Math.min(99.5, v)); S.shapes[S.sel] = { ...o, type: o.type === 'long' ? 'short' : 'long', tp: cl(2 * o.y - o.tp), sl: cl(2 * o.y - o.sl) }; save(); renderDraw(); }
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
  clearTimeout(window.__perT); window.__perT = setTimeout(() => { render(); const inp = document.querySelector('[data-per="' + k + '"]'); if (inp) inp.focus(); }, 350);
});
document.addEventListener('pointerdown', e => { if (e.target.id === 'ov') { e.preventDefault(); onDown(e); } });
document.addEventListener('pointermove', e => { if (e.target.id === 'ov') onMove(e); });
document.addEventListener('pointerup', e => { if (e.target.id === 'ov') onUp(e); });
document.addEventListener('pointercancel', () => onUp());

render();
if (AND && AND.checkUpdate) setTimeout(() => AND.checkUpdate(false), 1200);
