// API monitor: EA mengirim laporan (POST /api/push), aplikasi HP membaca (GET /api/accounts, /api/events) dan mengirim perintah (POST /api/cmd).
import { getStore } from '@netlify/blobs';
import { handle } from '../../lib/core.mjs';

const env = k => (globalThis.Netlify ? Netlify.env.get(k) : process.env[k]);
function store() {
  const s = getStore({ name: 'vnxy-monitor', consistency: 'strong' });
  return {
    get: k => s.get(k, { type: 'json' }),
    set: (k, v) => s.setJSON(k, v),
    del: k => s.delete(k),
    list: async prefix => (await s.list({ prefix })).blobs.map(b => b.key)
  };
}
export default async req => handle(req, { store: store(), env, now: () => Date.now() });
export const config = { path: ['/api', '/api/*'] };
