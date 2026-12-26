import { api } from './api.js';
export default {
  fetch(req, env) {
    const p = new URL(req.url).pathname;
    if (p.startsWith('/api/') || p.startsWith('/u/')) return api(req, env, req.headers.get('cf-connecting-ip') || '0');
    return env.ASSETS.fetch(req);
  }
};
