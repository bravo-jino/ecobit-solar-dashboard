import { onRequest } from './functions/api/corrections.js';

export default {
 async fetch(request, env) {
  const {pathname} = new URL(request.url);
  if(pathname === '/api/corrections') return onRequest({request, env});
  if(pathname.startsWith('/api/')) return new Response('Not found', {status:404});
  return env.ASSETS.fetch(request);
 }
};
