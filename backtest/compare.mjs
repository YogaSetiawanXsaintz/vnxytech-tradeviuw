// Bandingkan harga sumber data aplikasi dengan patokan FXCM (screenshot user):
// FXCM XAU/USD, Sabtu 5 Des 2026 sekitar 04:44 WIB (= Jumat 4 Des 21:44 UTC), harga terakhir 3789.82.
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const DAY = '2026-12-04', FROM = Date.parse(DAY + 'T21:30:00Z'), TO = Date.parse(DAY + 'T22:05:00Z');
const out = { patokan_fxcm: { waktu_wib: 'Sab 05 Des 2026 04:44', waktu_utc: '2026-12-04 21:44', harga_terakhir: 3789.82 }, sumber: {} };
const pick = rows => rows.filter(r => r.t >= FROM && r.t <= TO).map(r => ({ utc: new Date(r.t).toISOString().slice(11, 16), o: r.o, h: r.h, l: r.l, c: r.c }));

// PAXG/USDT Binance (arsip publik harian, 1 menit)
try {
  mkdirSync('/tmp/cmp', { recursive: true });
  const name = `PAXGUSDT-1m-${DAY}`, r = await fetch(`https://data.binance.vision/data/spot/daily/klines/PAXGUSDT/1m/${name}.zip`);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  writeFileSync(`/tmp/cmp/${name}.zip`, Buffer.from(await r.arrayBuffer()));
  const csv = execFileSync('unzip', ['-p', `/tmp/cmp/${name}.zip`], { maxBuffer: 64 << 20 }).toString();
  const rows = csv.split('\n').map(l => l.split(',')).filter(f => f.length > 4 && !isNaN(+f[0]))
    .map(f => { let t = +f[0]; if (t > 1e14) t = Math.floor(t / 1000); return { t, o: +f[1], h: +f[2], l: +f[3], c: +f[4] }; });
  out.sumber.binance_paxg = pick(rows);
} catch (e) { out.sumber.binance_paxg = { error: String(e) }; }

// XAU/USD Twelve Data (butuh secret TWELVE_DATA_KEY)
const key = process.env.TWELVE_DATA_KEY;
if (!key) out.sumber.twelve_xauusd = { error: 'Secret TWELVE_DATA_KEY belum diisi' };
else try {
  const u = `https://api.twelvedata.com/time_series?symbol=XAU/USD&interval=1min&start_date=${DAY}%2021:30:00&end_date=${DAY}%2022:05:00&timezone=UTC&order=ASC&apikey=${key}`;
  const j = await (await fetch(u)).json();
  if (!j.values) throw new Error(j.message || 'tidak ada data');
  out.sumber.twelve_xauusd = pick(j.values.map(v => ({ t: Date.parse(v.datetime.replace(' ', 'T') + 'Z'), o: +v.open, h: +v.high, l: +v.low, c: +v.close })));
} catch (e) { out.sumber.twelve_xauusd = { error: String(e) }; }

// ringkasan selisih vs FXCM (dijalankan ulang dengan API key)
for (const [k, v] of Object.entries(out.sumber)) {
  if (!Array.isArray(v) || !v.length) continue;
  const at = v.find(x => x.utc === '21:44') || v[v.length - 1], last = v[v.length - 1];
  out['selisih_' + k] = {
    harga_21_44_utc: at.c, selisih_21_44: +(at.c - 3789.82).toFixed(2), pips_21_44: Math.round((at.c - 3789.82) * 100),
    harga_terakhir: last.c, jam_terakhir_utc: last.utc, selisih_terakhir: +(last.c - 3789.82).toFixed(2), pips_terakhir: Math.round((last.c - 3789.82) * 100)
  };
}
writeFileSync('backtest/banding.json', JSON.stringify(out, null, 2) + '\n');
console.log(JSON.stringify(out, null, 2));
