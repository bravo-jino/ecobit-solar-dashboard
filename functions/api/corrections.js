import { createRemoteJWKSet, jwtVerify } from 'jose';

let keys;
let keysUrl;

function reply(body, status = 200) {
 return Response.json(body, {status, headers:{'Cache-Control':'no-store'}});
}

async function identity(request, env) {
 const issuer = env.ACCESS_ISSUER?.replace(/\/$/, '');
 const audience = env.ACCESS_AUD;
 const token = request.headers.get('Cf-Access-Jwt-Assertion');
 if(!issuer || !audience || !token) return null;
 const url = new URL('/cdn-cgi/access/certs', issuer);
 if(url.protocol !== 'https:' || !url.hostname.endsWith('.cloudflareaccess.com')) return null;
 if(keysUrl !== url.href){
  keys = createRemoteJWKSet(url);
  keysUrl = url.href;
 }
 try {
  const { payload } = await jwtVerify(token, keys, {issuer, audience, algorithms:['RS256'], requiredClaims:['exp']});
  return typeof payload.email === 'string' ? payload.email.toLowerCase() : null;
 } catch {
  return null;
 }
}

function point(value) {
 return value && Number.isFinite(value.lat) && Number.isFinite(value.lon)
  && value.lat >= 34.8 && value.lat <= 35.6 && value.lon >= 128.6 && value.lon <= 129.5;
}

function building(value) {
 return value && Number.isFinite(value.east) && Math.abs(value.east) <= 60
  && Number.isFinite(value.north) && Math.abs(value.north) <= 60
  && (value.height === null || (Number.isFinite(value.height) && value.height >= .1 && value.height <= 400));
}

function unpack(row) {
 const from = JSON.parse(row.previous_value);
 const value = JSON.parse(row.value);
 const original = JSON.parse(row.original_value);
 return {id:row.id, kind:row.kind, target:row.target, from, value,
  to:value ?? original, restored:value === null, actor:row.actor, at:row.created_at};
}

export async function onRequest({request, env}) {
 const user = await identity(request, env);
 if(!user) return reply({error:'Authentication required'}, 401);
 const canEdit = (env.CORRECTION_EDITORS ?? '').toLowerCase().split(',').map(email=>email.trim()).includes(user);
 const db = env.CORRECTIONS_DB;
 if(!db) return reply({error:'Shared database is not configured'},503);
 const url = new URL(request.url);
 if(request.method === 'GET'){
  const stop = url.searchParams.get('stop');
  if(stop !== null){
   const {results} = await db.prepare("SELECT * FROM corrections WHERE kind='stop' AND target=? ORDER BY id").bind(stop).all();
   return reply({history:results.map(unpack)});
  }
  const {results} = await db.prepare(
   'SELECT c.* FROM corrections c JOIN (SELECT max(id) AS id FROM corrections GROUP BY kind,target) latest ON latest.id=c.id'
  ).all();
  return reply({canEdit,latest:results.map(({id,kind,target,value})=>({id,kind,target,value:JSON.parse(value)}))});
 }
 if(request.method !== 'POST') return reply({error:'Method not allowed'},405);
 if(!canEdit || request.headers.get('Origin') !== url.origin) return reply({error:'Forbidden'},403);
 if(!request.headers.get('Content-Type')?.startsWith('application/json')) return reply({error:'Invalid content type'},415);
 let input;
 try { input = JSON.parse(await request.text()); } catch { return reply({error:'Invalid JSON'},400); }
 if(!input || typeof input !== 'object') return reply({error:'Invalid correction'},400);
 const {kind, target, expected, from, value, original} = input;
 const isStop = kind === 'stop';
 if(typeof target !== 'string' || !Number.isSafeInteger(expected) || expected < 0 ||
  !(isStop ? /^[A-Za-z0-9_-]{1,32}$/.test(target) && point(original) && point(from) && (value === null || point(value))
   : kind === 'building:8d87485' && /^\d{1,8}$/.test(target) && (value === null || building(value)))){
  return reply({error:'Invalid correction'},400);
 }
 const current = await db.prepare('SELECT * FROM corrections WHERE kind=? AND target=? ORDER BY id DESC LIMIT 1').bind(kind,target).first();
 if((current?.id ?? 0) !== expected) return reply({error:'Correction changed'},409);
 const base = current ? JSON.parse(current.original_value) : isStop ? original : null;
 const next = isStop && value ? {lat:value.lat,lon:value.lon} : value;
 if(isStop && next && Math.hypot((next.lat-base.lat)*111000,(next.lon-base.lon)*91000) > 151){
  return reply({error:'Location outside correction radius'},400);
 }
 const previous = current ? JSON.parse(current.value) ?? base : base;
 const timestamp = new Date().toISOString();
 const row = await db.prepare(
  'INSERT INTO corrections (kind,target,previous_value,value,original_value,actor,created_at) '+
  'SELECT ?,?,?,?,?,?,? WHERE COALESCE((SELECT max(id) FROM corrections WHERE kind=? AND target=?),0)=? RETURNING *'
 ).bind(kind,target,JSON.stringify(previous),JSON.stringify(next),JSON.stringify(base),user,timestamp,kind,target,expected).first();
 return row ? reply(unpack(row),201) : reply({error:'Correction changed'},409);
}
