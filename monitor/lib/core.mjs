// Inti server monitor vnxytech. deps: { store:{get,set,list,del}, env(k), now() }
const ok = (data, status = 200) => Response.json(data, { status });
const CMDS = ['pause', 'resume', 'closeall'];

function authOk(req, deps) {
  const want = deps.env('MONITOR_KEY') || '', got = req.headers.get('x-key') || '';
  if (!want || got.length !== want.length) return false;
  let d = 0; for (let i = 0; i < want.length; i++) d |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return d === 0;
}
const clip = (s, n) => String(s == null ? '' : s).slice(0, n);
const num = v => (Number.isFinite(+v) ? +v : 0);
const lim = (v, a, z) => Math.min(z, Math.max(a, num(v)));
// setelan yang boleh diubah dari HP, selalu dibatasi ke rentang aman
function cleanCfg(c) {
  if (!c || typeof c !== 'object') return null;
  return { fast: !!c.fast, adx: !!c.adx, adxMin: lim(c.adxMin, 10, 50), ses: !!c.ses, news: !!c.news, newsMin: Math.round(lim(c.newsMin, 5, 180)),
    target: lim(c.target, 0, 100000), loss: lim(c.loss, 0.5, 100000), risk: lim(c.risk, 0.1, 100000), maxPos: Math.round(lim(c.maxPos, 1, 10)) };
}

export async function handle(req, deps) {
  if (!(deps.env('MONITOR_KEY') || '')) return ok({ error: 'MONITOR_KEY belum terbaca di server. Cek Environment variables di Netlify (scope Functions, nilai Production terisi), lalu Trigger deploy.' }, 500);
  if (!authOk(req, deps)) {
    const got = req.headers.get('x-key') || '', want = deps.env('MONITOR_KEY') || '';
    const hint = !got ? 'kunci kosong' : got.trim() !== got ? 'ada spasi di awal/akhir kunci' : got.length !== want.length ? 'panjang kunci beda (ada huruf kurang/lebih)' : 'ada huruf yang beda (cek huruf besar/kecil)';
    return ok({ error: 'Kunci monitor salah: ' + hint }, 401);
  }
  const url = new URL(req.url), path = url.pathname.replace(/^.*\/api\/?/, ''), now = deps.now();

  // EA -> server: laporan rutin. Balasan berisi perintah yang menunggu (kalau ada).
  if (req.method === 'POST' && path === 'push') {
    const b = await req.json().catch(() => null);
    const login = b && b.acc && String(b.acc.login || '').replace(/\D/g, '').slice(0, 20);
    if (!login) return ok({ error: 'login kosong' }, 400);
    const rec = {
      t: now, login,
      acc: { name: clip(b.acc.name, 60), broker: clip(b.acc.broker, 60), server: clip(b.acc.server, 60), currency: clip(b.acc.currency, 8),
        live: !!b.acc.live, balance: num(b.acc.balance), equity: num(b.acc.equity), symbol: clip(b.acc.symbol, 20) },
      ea: { ver: clip(b.ea && b.ea.ver, 10), status: clip(b.ea && b.ea.status, 160), dayPL: num(b.ea && b.ea.dayPL), limit: num(b.ea && b.ea.limit),
        target: num(b.ea && b.ea.target), entries: num(b.ea && b.ea.entries), halted: num(b.ea && b.ea.halted), paused: !!(b.ea && b.ea.paused),
        algo: !!(b.ea && b.ea.algo), mode: clip(b.ea && b.ea.mode, 30), cfg: cleanCfg(b.ea && b.ea.cfg), newsPause: clip(b.ea && b.ea.newsPause, 120) },
      news: (Array.isArray(b.news) ? b.news : []).slice(0, 12).map(n => ({ t: num(n.t), name: clip(n.name, 80), imp: clip(n.imp, 8) })),
      pos: (Array.isArray(b.pos) ? b.pos : []).slice(0, 10).map(p => ({ ticket: clip(p.ticket, 20), type: clip(p.type, 4), vol: num(p.vol),
        open: num(p.open), cur: num(p.cur), sl: num(p.sl), tp: num(p.tp), profit: num(p.profit), safe: !!p.safe, t: num(p.t) })),
      logs: (Array.isArray(b.logs) ? b.logs : []).slice(0, 15).map(s => clip(s, 200)),
      stats: b.stats && typeof b.stats === 'object' ? JSON.parse(JSON.stringify(b.stats).slice(0, 4000)) : null
    };
    await deps.store.set('acc/' + login, rec);
    // riwayat equity: satu titik tiap 15 menit, simpan 30 hari
    const hist = (await deps.store.get('hist/' + login)) || [];
    if (!hist.length || now - hist[hist.length - 1].t >= 15 * 60000) {
      hist.push({ t: now, eq: rec.acc.equity, bal: rec.acc.balance });
      while (hist.length && now - hist[0].t > 31 * 86400000) hist.shift();
      await deps.store.set('hist/' + login, hist);
    }
    // jurnal: trade tertutup (unik per tiket), simpan 500 terakhir
    const tr = (Array.isArray(b.trades) ? b.trades : []).slice(0, 50).map(x => ({ ticket: clip(x.ticket, 20), type: clip(x.type, 4), vol: num(x.vol),
      tin: num(x.tin), tout: num(x.tout), pin: num(x.pin), pout: num(x.pout), gross: num(x.gross), com: num(x.com), swap: num(x.swap), net: num(x.net),
      exit: clip(x.exit, 40), why: clip(x.why, 200) })).filter(x => x.ticket);
    if (tr.length) {
      const all = (await deps.store.get('trades/' + login)) || [], seen = new Set(all.map(x => x.ticket));
      for (const x of tr) if (!seen.has(x.ticket)) { all.push(x); seen.add(x.ticket); }
      all.sort((a, b2) => a.tout - b2.tout);
      await deps.store.set('trades/' + login, all.slice(-500));
    }
    const evs = (Array.isArray(b.ev) ? b.ev : []).slice(0, 20);
    if (evs.length) {
      const log = (await deps.store.get('events')) || { last: 0, list: [] };
      for (const e of evs) { log.last++; log.list.push({ id: log.last, t: now, login, kind: clip(e.kind, 12), text: clip(e.text, 200) }); }
      log.list = log.list.slice(-200);
      await deps.store.set('events', log);
    }
    const cmd = await deps.store.get('cmd/' + login);
    if (cmd) await deps.store.del('cmd/' + login);
    const cfg = await deps.store.get('cfgp/' + login);
    if (cfg) await deps.store.del('cfgp/' + login);
    return ok({ ok: true, cmd: cmd && cmd.cmd ? cmd.cmd : '', cfg: cfg ? cfg.cfg : null });
  }

  // Aplikasi -> server
  if (req.method === 'GET' && (path === 'accounts' || path === '')) {
    const keys = await deps.store.list('acc/');
    const accounts = [];
    for (const k of keys) { const r = await deps.store.get(k); if (r) accounts.push({ ...r, age: Math.round((now - r.t) / 1000), pendingCmd: ((await deps.store.get('cmd/' + r.login)) || {}).cmd || '', pendingCfg: !!(await deps.store.get('cfgp/' + r.login)) }); }
    accounts.sort((a, b) => a.login.localeCompare(b.login));
    return ok({ now, accounts });
  }
  if (req.method === 'GET' && path === 'events') {
    const since = +url.searchParams.get('since') || 0, log = (await deps.store.get('events')) || { last: 0, list: [] };
    return ok({ last: log.last, events: log.list.filter(e => e.id > since).slice(-50) });
  }
  if (req.method === 'POST' && path === 'cmd') {
    const b = await req.json().catch(() => ({}));
    const login = String(b.login || '').replace(/\D/g, ''), cmd = String(b.cmd || '');
    if (!login || !CMDS.includes(cmd)) return ok({ error: 'Perintah tidak dikenal' }, 400);
    await deps.store.set('cmd/' + login, { cmd, t: now });
    return ok({ ok: true });
  }
  if (req.method === 'GET' && path === 'history') {
    const out = {};
    for (const k of await deps.store.list('hist/')) out[k.slice(5)] = (await deps.store.get(k)) || [];
    return ok({ now, history: out });
  }
  if (req.method === 'GET' && path === 'trades') {
    const out = {};
    for (const k of await deps.store.list('trades/')) out[k.slice(7)] = (await deps.store.get(k)) || [];
    return ok({ now, trades: out });
  }
  if (req.method === 'POST' && path === 'config') {
    const b = await req.json().catch(() => ({})), login = String(b.login || '').replace(/\D/g, ''), cfg = cleanCfg(b.cfg);
    if (!login || !cfg) return ok({ error: 'Setelan tidak valid' }, 400);
    await deps.store.set('cfgp/' + login, { cfg, t: now });
    return ok({ ok: true, cfg });
  }
  if (req.method === 'POST' && path === 'forget') {
    const b = await req.json().catch(() => ({})), login = String(b.login || '').replace(/\D/g, '');
    if (login) for (const k of ['acc/', 'cmd/', 'cfgp/', 'hist/', 'trades/']) await deps.store.del(k + login);
    return ok({ ok: true });
  }
  return ok({ error: 'Tidak dikenal' }, 404);
}
