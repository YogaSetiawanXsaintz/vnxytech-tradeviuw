// API untuk aplikasi vnxytech: GET /api/status, POST /api/config, POST /api/kill (butuh header x-bot-key).
import { getStore } from '@netlify/blobs';
import { api } from '../../lib/engine.mjs';

const store = () => { const s = getStore({ name: 'vnxy-bot', consistency: 'strong' }); return { get: k => s.get(k, { type: 'json' }), set: (k, v) => s.setJSON(k, v) }; };
const env = k => (globalThis.Netlify ? Netlify.env.get(k) : process.env[k]);

export default async req => api(req, { fetch, store: store(), env, now: () => Date.now() });

export const config = { path: ['/api', '/api/*'] };
