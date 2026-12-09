// Jalan tiap menit (UTC): menilai sinyal M1 dan mengelola posisi bot di akun MT5 lewat MetaApi.
import { getStore } from '@netlify/blobs';
import { tick } from '../../lib/engine.mjs';

const store = () => { const s = getStore({ name: 'vnxy-bot', consistency: 'strong' }); return { get: k => s.get(k, { type: 'json' }), set: (k, v) => s.setJSON(k, v) }; };
const env = k => (globalThis.Netlify ? Netlify.env.get(k) : process.env[k]);

export default async () => {
  await tick({ fetch, store: store(), env, now: () => Date.now() });
};

export const config = { schedule: '* * * * *' }; // tiap menit
