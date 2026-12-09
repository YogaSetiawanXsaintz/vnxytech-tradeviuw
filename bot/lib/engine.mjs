// Mesin bot vnxytech: dipanggil tiap menit (tick) dan oleh aplikasi (api).
// deps: { fetch, store: { get(key), set(key, value) } (JSON), env(key), now() }
import { P, signal, levels, marketOpen } from './strategy.mjs';

export const DEFAULT_CFG = { enabled: false, symbol: 'XAUUSD', risk: 1, dailyLoss: 5, maxTrades: 10, session: true };
const TAG = 'VNXY';

function metaApi(deps) {
  const token = deps.env('METAAPI_TOKEN'), acc = deps.env('METAAPI_ACCOUNT_ID'), region = deps.env('METAAPI_REGION') || 'new-york';
  if (!token || !acc) return null;
  const base = `https://mt-client-api-v1.${region}.agiliumtrade.ai/users/current/accounts/${acc}`;
  const mbase = `https://mt-market-data-client-api-v1.${region}.agiliumtrade.ai/users/current/accounts/${acc}`;
  const call = async (url, opt = {}) => {
    const r = await deps.fetch(url, { ...opt, headers: { 'auth-token': token, 'Content-Type': 'application/json', Accept: 'application/json' } });
    const txt = await r.text(); let j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) { j = { message: txt }; }
    if (!r.ok) throw new Error(`MetaApi ${r.status}: ${(j && (j.message || j.error)) || 'gagal'}`);
    return j;
  };
  return {
    account: () => call(`${base}/account-information`),
    positions: () => call(`${base}/positions`),
    spec: sym => call(`${base}/symbols/${encodeURIComponent(sym)}/specification`),
    candles: (sym, tf, limit) => call(`${mbase}/historical-market-data/symbols/${encodeURIComponent(sym)}/timeframes/${tf}/candles?limit=${limit}`),
    trade: body => call(`${base}/trade`, { method: 'POST', body: JSON.stringify(body) })
  };
}
const toBars = (rows, tfMs, now) => (rows || []).map(x => ({ t: Date.parse(x.time), o: +x.open, h: +x.high, l: +x.low, c: +x.close }))
  .filter(x => !isNaN(x.t)).sort((a, b) => a.t - b.t).filter(x => x.t + tfMs <= now); // hanya candle yang sudah tutup
const isMine = p => String(p.clientId || p.comment || '').startsWith(TAG);
const isLiveAcc = a => a && a.type && !/DEMO|CONTEST/i.test(String(a.type));
const okTrade = r => r && (r.stringCode === 'TRADE_RETCODE_DONE' || r.numericCode === 10009 || r.numericCode === 10008);
const roundVol = (v, spec) => { const st = spec.volumeStep || 0.01; return +(Math.floor(v / st + 1e-9) * st).toFixed(4); };

async function load(deps) {
  const cfg = { ...DEFAULT_CFG, ...((await deps.store.get('config')) || {}) };
  const st = { pos: null, day: '', dayStart: null, dayN: 0, halted: '', lastT: 0, log: [], beat: 0, spec: null, ...((await deps.store.get('state')) || {}) };
  return { cfg, st };
}
function log(st, now, kind, text) { st.log.unshift({ t: now, kind, text }); st.log = st.log.slice(0, 120); }
const fx = v => (+v).toFixed(2);

export async function tick(deps) {
  const now = deps.now(), { cfg, st } = await load(deps), api = metaApi(deps);
  st.beat = now;
  try {
    if (!api) { st.status = 'METAAPI_TOKEN / METAAPI_ACCOUNT_ID belum diisi di Netlify'; return; }
    if (!cfg.enabled) { st.status = 'Bot mati'; return; }
    if (!marketOpen(new Date(now))) { st.status = 'Pasar emas tutup'; return; }
    const acc = await api.account();
    if (isLiveAcc(acc) && deps.env('ALLOW_LIVE') !== 'yes') {
      cfg.enabled = false; await deps.store.set('config', cfg);
      log(st, now, 'bad', `Akun ${acc.type} (live) terdeteksi. Bot dikunci untuk demo, bot dimatikan.`); st.status = 'Dikunci: akun live'; return;
    }
    const day = new Date(now).toISOString().slice(0, 10);
    if (st.day !== day) { st.day = day; st.dayStart = acc.balance; st.dayN = 0; if (st.halted === 'harian') { st.halted = ''; log(st, now, 'info', 'Hari baru: batas harian direset.'); } }
    const all = await api.positions(), mine = (all || []).filter(isMine);

    // 1) batas rugi harian (pakai ekuitas)
    const lim = (cfg.dailyLoss / 100) * (st.dayStart || acc.balance);
    if (!st.halted && acc.equity - st.dayStart <= -lim) {
      for (const p of mine) await api.trade({ actionType: 'POSITION_CLOSE_ID', positionId: p.id });
      st.pos = null; st.halted = 'harian'; log(st, now, 'bad', `Batas rugi harian ${cfg.dailyLoss}% tercapai (ekuitas ${fx(acc.equity)}). Semua posisi bot ditutup, bot berhenti sampai besok.`);
    }

    // 2) kelola posisi bot
    if (st.pos) {
      const p = mine.find(x => String(x.id) === String(st.pos.id));
      if (!p) { log(st, now, 'info', `Posisi ${st.pos.dir > 0 ? 'BUY' : 'SELL'} sudah tertutup di broker (SL/TP atau manual).`); st.pos = null; }
      else {
        const s = st.pos, d = s.dir, price = +p.currentPrice, prog = (price - s.entry) * d;
        s.peak = Math.max(s.peak || 0, prog); s.vol = +p.volume;
        const spec = st.spec || { volumeStep: 0.01, minVolume: 0.01 };
        const partial = async (frac, label, newSl) => {
          const v = Math.min(roundVol(s.vol0 * frac, spec), roundVol(s.vol - (spec.minVolume || 0.01), spec));
          if (v >= (spec.minVolume || 0.01)) { const r = await api.trade({ actionType: 'POSITION_PARTIAL', positionId: p.id, volume: v }); log(st, now, okTrade(r) ? 'good' : 'bad', `${label}: tutup ${v} lot di ${fx(price)} ${okTrade(r) ? '' : '(gagal: ' + (r && r.message) + ')'}`); }
          const dg = (st.spec && st.spec.digits) || 2, r2 = await api.trade({ actionType: 'POSITION_MODIFY', positionId: p.id, stopLoss: +newSl.toFixed(dg), takeProfit: +s.tp3.toFixed(dg) });
          if (okTrade(r2)) { s.sl = newSl; log(st, now, 'info', `SL digeser ke ${fx(newSl)}.`); }
        };
        if (prog >= 3 * s.R) { await api.trade({ actionType: 'POSITION_CLOSE_ID', positionId: p.id }); log(st, now, 'good', `TP3 tercapai, posisi ditutup di ${fx(price)}.`); st.pos = null; }
        else if (s.peak >= P.cutArm * s.R && prog <= P.cutKeep * s.peak) {
          const r = await api.trade({ actionType: 'POSITION_CLOSE_ID', positionId: p.id });
          log(st, now, okTrade(r) ? 'warn' : 'bad', `Harga berbalik: cut profit di ${fx(price)} (profit turun 50% dari puncak).`); if (okTrade(r)) st.pos = null;
        } else {
          if (prog >= 2 * s.R && s.stage < 2) { s.stage = 2; await partial(0.3, 'TP2', s.tp1); }
          else if (prog >= s.R && s.stage < 1) { s.stage = 1; await partial(0.5, 'TP1', s.entry); }
        }
      }
    } else if (mine.length) { // posisi bot tanpa catatan (mis. setelah reset): pantau saja
      st.status = `Ada ${mine.length} posisi ${TAG} tanpa catatan bot`;
    }

    // 3) sinyal baru, sekali tiap candle M1 tutup
    const m1 = toBars(await api.candles(cfg.symbol, '1m', 300), 6e4, now);
    if (!m1.length) { st.status = 'Candle M1 kosong, cek nama simbol'; return; }
    const lastT = m1[m1.length - 1].t;
    if (lastT <= st.lastT) { st.status = st.pos ? 'Memantau posisi' : 'Menunggu candle berikutnya'; return; }
    st.lastT = lastT;
    if (st.halted) { st.status = 'Berhenti: batas rugi harian'; return; }
    const m15 = toBars(await api.candles(cfg.symbol, '15m', 120), 9e5, now), h1 = toBars(await api.candles(cfg.symbol, '1h', 120), 36e5, now);
    const sg = signal(m1, m15, h1, { session: cfg.session });
    st.lastSignal = { t: lastT, want: sg.want, why: sg.why, score: sg.A ? sg.A.score : null };
    if (!sg.want) { st.status = st.pos ? 'Memantau posisi' : `Menunggu sinyal (${sg.why})`; return; }
    if (st.pos && st.pos.dir === sg.want) { st.status = 'Memantau posisi'; return; }
    if (st.pos) { const r = await api.trade({ actionType: 'POSITION_CLOSE_ID', positionId: st.pos.id }); log(st, now, 'warn', `Sinyal berlawanan: posisi lama ditutup ${okTrade(r) ? '' : '(gagal)'}.`); st.pos = null; }
    if (st.dayN >= cfg.maxTrades) { st.status = 'Jumlah trade hari ini sudah maksimal'; return; }

    if (!st.spec) { const sp = await api.spec(cfg.symbol); st.spec = { contractSize: +sp.contractSize || 100, volumeStep: +sp.volumeStep || 0.01, minVolume: +sp.minVolume || 0.01, maxVolume: +sp.maxVolume || 100, digits: Number.isInteger(+sp.digits) ? +sp.digits : 2 }; }
    const A = sg.A, dir = sg.want, sl = levels(A, dir), R = Math.abs(A.close - sl);
    let vol = roundVol((acc.balance * cfg.risk / 100) / (R * st.spec.contractSize), st.spec);
    vol = Math.min(Math.max(vol, st.spec.minVolume), st.spec.maxVolume, 5);
    const tp3 = A.close + dir * 3 * R, clientId = `${TAG}_${now.toString(36)}`;
    const r = await api.trade({ actionType: dir > 0 ? 'ORDER_TYPE_BUY' : 'ORDER_TYPE_SELL', symbol: cfg.symbol, volume: vol, stopLoss: +sl.toFixed(st.spec.digits), takeProfit: +tp3.toFixed(st.spec.digits), clientId });
    if (!okTrade(r)) { log(st, now, 'bad', `Order ${dir > 0 ? 'BUY' : 'SELL'} gagal: ${(r && (r.message || r.stringCode)) || 'tidak diketahui'}`); return; }
    st.dayN++;
    st.pos = { id: String(r.positionId || r.orderId), dir, entry: A.close, sl, R, tp1: A.close + dir * R, tp2: A.close + dir * 2 * R, tp3, vol0: vol, vol, stage: 0, peak: 0, t: now };
    log(st, now, 'info', `${dir > 0 ? 'BUY' : 'SELL'} ${vol} lot ${cfg.symbol} di ~${fx(A.close)} · SL ${fx(sl)} · TP1 ${fx(st.pos.tp1)} · TP2 ${fx(st.pos.tp2)} · TP3 ${fx(tp3)}`);
    st.status = 'Posisi dibuka';
  } catch (e) {
    st.status = 'Error: ' + e.message; log(st, now, 'bad', 'Error: ' + e.message);
  } finally {
    await deps.store.set('state', st);
  }
}

function authOk(req, deps) {
  const want = deps.env('BOT_KEY') || '', got = req.headers.get('x-bot-key') || '';
  if (!want || got.length !== want.length) return false;
  let diff = 0; for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}
export async function api(req, deps) {
  if (!authOk(req, deps)) return Response.json({ error: 'Kunci bot salah' }, { status: 401 });
  const url = new URL(req.url), path = url.pathname.replace(/^.*\/api\/?/, '');
  const { cfg, st } = await load(deps), m = metaApi(deps);
  if (req.method === 'GET' && (path === '' || path === 'status')) {
    let account = null, positions = [], err = null;
    if (m) { try { account = await m.account(); positions = ((await m.positions()) || []).filter(isMine); } catch (e) { err = e.message; } }
    return Response.json({ cfg, state: { pos: st.pos, status: st.status, log: st.log.slice(0, 60), beat: st.beat, halted: st.halted, dayN: st.dayN, dayStart: st.dayStart, lastSignal: st.lastSignal },
      account: account && { broker: account.broker, server: account.server, login: account.login, name: account.name, type: account.type, currency: account.currency, balance: account.balance, equity: account.equity, leverage: account.leverage, live: isLiveAcc(account) },
      positions: positions.map(p => ({ id: p.id, type: p.type, symbol: p.symbol, volume: p.volume, openPrice: p.openPrice, currentPrice: p.currentPrice, stopLoss: p.stopLoss, takeProfit: p.takeProfit, profit: p.profit })),
      metaapi: !!m, error: err, allowLive: deps.env('ALLOW_LIVE') === 'yes', now: deps.now() });
  }
  if (req.method === 'POST' && path === 'config') {
    const b = await req.json().catch(() => ({})), n = (v, a, z, d) => { const x = +v; return isFinite(x) ? Math.min(z, Math.max(a, x)) : d; };
    const next = { ...cfg,
      enabled: typeof b.enabled === 'boolean' ? b.enabled : cfg.enabled,
      symbol: typeof b.symbol === 'string' && /^[A-Za-z0-9._#-]{3,20}$/.test(b.symbol) ? b.symbol : cfg.symbol,
      risk: n(b.risk, 0.1, 5, cfg.risk), dailyLoss: n(b.dailyLoss, 1, 20, cfg.dailyLoss), maxTrades: Math.round(n(b.maxTrades, 1, 50, cfg.maxTrades)),
      session: typeof b.session === 'boolean' ? b.session : cfg.session };
    if (next.symbol !== cfg.symbol) { st.spec = null; await deps.store.set('state', st); }
    await deps.store.set('config', next);
    if (next.enabled !== cfg.enabled) { log(st, deps.now(), 'info', next.enabled ? 'Bot dinyalakan dari aplikasi.' : 'Bot dimatikan dari aplikasi.'); await deps.store.set('state', st); }
    return Response.json({ ok: true, cfg: next });
  }
  if (req.method === 'POST' && path === 'kill') {
    let closed = 0;
    if (m) { for (const p of ((await m.positions()) || []).filter(isMine)) { const r = await m.trade({ actionType: 'POSITION_CLOSE_ID', positionId: p.id }); if (okTrade(r)) closed++; } }
    await deps.store.set('config', { ...cfg, enabled: false });
    st.pos = null; log(st, deps.now(), 'bad', `STOP DARURAT dari aplikasi: ${closed} posisi ditutup, bot dimatikan.`); await deps.store.set('state', st);
    return Response.json({ ok: true, closed });
  }
  return Response.json({ error: 'Tidak dikenal' }, { status: 404 });
}
