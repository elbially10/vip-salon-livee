import { api } from './api.js';
export default {
  fetch(req, env, ctx) {
    const p = new URL(req.url).pathname;
    if (p.startsWith('/api/') || p.startsWith('/u/')) return api(req, env, req.headers.get('cf-connecting-ip') || '0', p => ctx.waitUntil(p));
    return env.ASSETS.fetch(req);
  }
};
