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

export async function handle(req, deps) {
  if (!(deps.env('MONITOR_KEY') || '')) return ok({ error: 'MONITOR_KEY belum terbaca di server. Cek Environment variables di Netlify (scope Functions, nilai Production terisi), lalu Trigger deploy.' }, 500);
  if (!authOk(req, deps)) {
    const got = req.headers.get('x-key') || '', want = deps.env('MONITOR_KEY') || '';
    const hint = !got ? 'kunci kosong' : got.trim() !== got ? 'ada spasi di awal/akhir kunci' : got.length !== want.length ? 'panjang kunci beda (' + got.length + ' vs ' + want.length + ' karakter)' : 'ada huruf yang beda (cek huruf besar/kecil)';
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
        algo: !!(b.ea && b.ea.algo), mode: clip(b.ea && b.ea.mode, 30) },
      pos: (Array.isArray(b.pos) ? b.pos : []).slice(0, 10).map(p => ({ ticket: clip(p.ticket, 20), type: clip(p.type, 4), vol: num(p.vol),
        open: num(p.open), cur: num(p.cur), sl: num(p.sl), tp: num(p.tp), profit: num(p.profit), safe: !!p.safe, t: num(p.t) })),
      logs: (Array.isArray(b.logs) ? b.logs : []).slice(0, 15).map(s => clip(s, 200)),
      stats: b.stats && typeof b.stats === 'object' ? JSON.parse(JSON.stringify(b.stats).slice(0, 4000)) : null
    };
    await deps.store.set('acc/' + login, rec);
    const evs = (Array.isArray(b.ev) ? b.ev : []).slice(0, 20);
    if (evs.length) {
      const log = (await deps.store.get('events')) || { last: 0, list: [] };
      for (const e of evs) { log.last++; log.list.push({ id: log.last, t: now, login, kind: clip(e.kind, 12), text: clip(e.text, 200) }); }
      log.list = log.list.slice(-200);
      await deps.store.set('events', log);
    }
    const cmd = await deps.store.get('cmd/' + login);
    if (cmd) await deps.store.del('cmd/' + login);
    return ok({ ok: true, cmd: cmd && cmd.cmd ? cmd.cmd : '' });
  }

  // Aplikasi -> server
  if (req.method === 'GET' && (path === 'accounts' || path === '')) {
    const keys = await deps.store.list('acc/');
    const accounts = [];
    for (const k of keys) { const r = await deps.store.get(k); if (r) accounts.push({ ...r, age: Math.round((now - r.t) / 1000), pendingCmd: ((await deps.store.get('cmd/' + r.login)) || {}).cmd || '' }); }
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
  if (req.method === 'POST' && path === 'forget') {
    const b = await req.json().catch(() => ({})), login = String(b.login || '').replace(/\D/g, '');
    if (login) { await deps.store.del('acc/' + login); await deps.store.del('cmd/' + login); }
    return ok({ ok: true });
  }
  return ok({ error: 'Tidak dikenal' }, 404);
}
