// GET /api/tt-live[?u=handle]  ->  { ok, live, user, streams:[{id,label,rank,kind,url}], title, viewers, avatar, checkedAt, stage, message }
// Default channel is @gazta_yt. ?u= takes a plain TikTok handle only (letters, digits, dot, underscore), and the
// server only ever builds fixed tiktok.com URLs from it, so it cannot be used as an open proxy.
// Answers are cached at the edge for a few seconds so many viewers cause only one lookup.
import { checkLive, USER, NAME_RE } from '../_lib/tiktok.js';

const TTL_OK = 15, TTL_FAIL = 8;

function reply(body, extra) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: Object.assign({
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex, nofollow',
    }, extra || {}),
  });
}

export async function onRequest(context) {
  const { request } = context;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
  }
  const url = new URL(request.url);
  const debug = url.searchParams.get('debug') === '1';
  const user = (url.searchParams.get('u') || USER).replace(/^@/, '');
  if (!NAME_RE.test(user)) return reply({ ok: false, live: false, user: '', streams: [], stage: 'badname', message: 'That is not a TikTok username.', checkedAt: new Date().toISOString() });
  const cache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
  const key = new Request(url.origin + '/__cache/tt-live/v2/' + user.toLowerCase() + (debug ? '-debug' : ''));

  if (cache) {
    try {
      const hit = await cache.match(key);
      if (hit) return new Response(hit.body, { status: 200, headers: Object.assign(Object.fromEntries(hit.headers), { 'cache-control': 'no-store', 'x-cache': 'HIT' }) });
    } catch (e) { /* cache is optional */ }
  }

  let result;
  try {
    result = await checkLive(user);
  } catch (e) {
    result = { ok: false, live: false, user, streams: [], stage: 'error', message: 'Unexpected error while checking.', trace: [] };
  }
  result.checkedAt = new Date().toISOString();
  if (!debug) delete result.trace;
  else for (const t of result.trace || []) if (t.snippet) t.snippet = t.snippet.slice(0, 140);

  const ttl = result.ok ? TTL_OK : TTL_FAIL;
  const res = reply(result, { 'x-cache': 'MISS' });
  if (cache) {
    try {
      const stored = new Response(JSON.stringify(result), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=' + ttl, 'x-robots-tag': 'noindex, nofollow' } });
      if (context.waitUntil) context.waitUntil(cache.put(key, stored)); else await cache.put(key, stored);
    } catch (e) { /* ignore */ }
  }
  return res;
}
