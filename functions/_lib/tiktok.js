// Reads the PUBLIC live status of one TikTok creator for the unlisted /gazta-live page.
//
// TikTok has no embed or official API for LIVE, so this is a best-effort reader of the same public
// pages a browser sees. It does not log in, sign requests or solve TikTok's bot checks: when TikTok
// answers with something it cannot read, the result is { ok: false, stage: "blocked" } and the page
// falls back to a plain "Open on TikTok" link. It only ever returns link TEXT (the video itself is
// fetched by the viewer's browser straight from TikTok's CDN, nothing is proxied through this site).

export const USER = 'gazta_yt';                       // default channel
export const NAME_RE = /^[A-Za-z0-9._]{2,24}$/;       // a TikTok handle; the only thing a caller can choose

// Hosts a returned link may point to. js/ and _headers (CSP) use the same list.
export const HOST_RE = /(^|\.)(tiktokcdn\.com|tiktokcdn-us\.com|tiktokcdn-eu\.com|tiktokv\.com|tiktokv\.us|tiktokv\.eu|tiktok\.com|byteoversea\.com|ibytedtos\.com)$/i;

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const UA_MOBILE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const LINK_RE = /https?:\/\/[^\s"'\\<>]+?\.(?:m3u8|flv)(?![a-z0-9])[^\s"'\\<>]*/gi;

// Quality tiers, lowest first. Keys come from TikTok's stream data (ld / sd / hd / uhd / origin and
// the SD1, SD2, HD1, FULL_HD1 style maps).
export function tierOf(key) {
  const k = String(key || '').toLowerCase();
  const n = /(\d+)$/.exec(k);
  const frac = n ? Math.min(parseInt(n[1], 10), 9) / 100 : 0; // SD1 < SD2 inside the same tier
  let t = null;
  if (/^ld\d*$/.test(k)) t = { rank: 1, label: 'Lowest' };
  else if (/^(sd|md)\d*$/.test(k)) t = { rank: 2, label: 'Low' };
  else if (/^full_?hd\d*$|^uhd\d*$|^fhd\d*$/.test(k)) t = { rank: 4, label: 'Full HD' };
  else if (/^hd\d*$/.test(k)) t = { rank: 3, label: 'HD' };
  else if (/^(origin|source|or\d*)$/.test(k)) t = { rank: 5, label: 'Source' };
  return t ? { rank: t.rank + frac, label: t.label } : null;
}

function tierFromUrl(u) {
  const m = /[_/-](ld|sd|md|hd|uhd|origin|or)\d*(?=[./_?&-]|$)/i.exec(u.replace(/^https?:\/\/[^/]+/i, ''));
  return m ? tierOf(m[1]) : null;
}

function unesc(s) {
  return s.replace(/\\u002F/gi, '/').replace(/\\\//g, '/').replace(/&amp;/g, '&');
}

function hostOk(u) {
  try {
    const x = new URL(u);
    return x.protocol === 'https:' && HOST_RE.test(x.hostname) && u.length < 2500;
  } catch (e) { return false; }
}

// Walks any parsed TikTok JSON and collects what we care about, without depending on the exact schema.
// Short "what TikTok said" values from the API answers (status codes, restriction flags, messages). Only these key
// names, only short plain values, and only when asked for (the big page JSON would be all noise).
const NOTE_RE = /^(status_?code|status_?msg|status_?message|age_?restricted|is_?age_?restricted|need_?login|login_?required|prompts?|reason|block_?reason|error_?code|message)$/i;

export function extract(root, wantNotes) {
  const out = { roomIds: [], statuses: [], hint: false, title: '', viewers: null, avatar: '', streams: [], keys: [], notes: [] };
  const byUrl = new Map();
  let nodes = 0;

  function addUrl(raw, qkey) {
    for (const m of unesc(raw).matchAll(LINK_RE)) {
      const u = m[0];
      if (byUrl.has(u)) continue;
      const t = tierOf(qkey) || tierFromUrl(u) || { rank: 2.5, label: 'Low' };
      const kind = /\.flv(?![a-z0-9])/i.test(u.split('?')[0]) ? 'flv' : 'hls';
      byUrl.set(u, { url: u, rank: t.rank, label: t.label, kind });
    }
  }

  function walk(v, key, depth, qkey, roomLike, forced) {
    if (++nodes > 80000 || depth > 16 || v == null) return;
    if (typeof v === 'string') {
      // stream data is often a JSON document stored inside a JSON string
      if (v.length > 20 && v.length < 600000 && (v[0] === '{' || v[0] === '[') && /m3u8|stream|pull|flv/i.test(v)) {
        try { walk(JSON.parse(v), key, depth + 1, qkey, roomLike, forced); return; } catch (e) { /* plain string */ }
      }
      if (/\.(m3u8|flv)/i.test(v)) addUrl(v, qkey);
      return;
    }
    if (typeof v !== 'object') return;
    if (Array.isArray(v)) { for (const x of v) walk(x, key, depth + 1, qkey, roomLike, forced); return; }
    const keys = Object.keys(v);
    const isRoom = !!forced || keys.some((k) => /^(roomId|room_id|streamData|stream_url|liveRoomStats|liveRoom|LiveRoom|liveRoomUserInfo)$/.test(k));
    if (isRoom) out.hint = true;
    for (const k of keys) {
      const val = v[k];
      if (/stream|pull|hls|flv|cmaf|dash|sdk/i.test(k) && out.keys.length < 40) {
        const d = k + ':' + (typeof val === 'string' ? 'str' + val.length : Array.isArray(val) ? 'arr' + val.length : val && typeof val === 'object' ? 'obj' : typeof val);
        if (out.keys.indexOf(d) < 0) out.keys.push(d);
      }
      if ((k === 'roomId' || k === 'room_id') && /^\d{8,}$/.test(String(val)) && !/^0+$/.test(String(val))) {
        if (out.roomIds.indexOf(String(val)) < 0) out.roomIds.push(String(val));
      }
      if (wantNotes && out.notes.length < 12 && NOTE_RE.test(k) && (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') && String(val) !== '') {
        const note = k + '=' + String(val).replace(/\s+/g, ' ').slice(0, 80);
        if (out.notes.indexOf(note) < 0) out.notes.push(note);
      }
      if (isRoom && k === 'status' && typeof val === 'number') out.statuses.push(val);
      if ((isRoom || roomLike) && k === 'title' && typeof val === 'string' && !out.title) out.title = val.slice(0, 120);
      if ((isRoom || roomLike) && /^(userCount|user_count)$/.test(k) && typeof val === 'number' && out.viewers == null) out.viewers = val;
      if (/^(avatarLarger|avatarMedium|avatarThumb)$/.test(k) && typeof val === 'string' && !out.avatar && hostOk(val)) out.avatar = val;
      walk(val, k, depth + 1, tierOf(k) ? k : qkey, roomLike || isRoom, /^(liveRoom|LiveRoom|roomInfo)$/.test(k));
    }
  }

  walk(root, '', 0, '', false, false);
  out.streams = [...byUrl.values()];
  return out;
}

export function jsonBlocks(html) {
  const blocks = [];
  const re = /<script\b[^>]*\btype="application\/json"[^>]*>([\s\S]*?)<\/script>|<script\b[^>]*\bid="(?:SIGI_STATE|__UNIVERSAL_DATA_FOR_REHYDRATION__)"[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html)) && blocks.length < 8) {
    const body = (m[1] || m[2] || '').trim();
    if (body.length > 2 && body.length < 4000000) {
      try { blocks.push(JSON.parse(body)); } catch (e) { /* not JSON */ }
    }
  }
  return blocks;
}

export function merge(a, b) {
  a.hint = a.hint || b.hint;
  for (const x of b.roomIds) if (a.roomIds.indexOf(x) < 0) a.roomIds.push(x);
  a.statuses.push(...b.statuses);
  a.title = a.title || b.title;
  a.viewers = a.viewers == null ? b.viewers : a.viewers;
  a.avatar = a.avatar || b.avatar;
  for (const k of b.keys || []) if (a.keys.indexOf(k) < 0 && a.keys.length < 40) a.keys.push(k);
  for (const n of b.notes || []) if (a.notes.indexOf(n) < 0 && a.notes.length < 12) a.notes.push(n);
  for (const s of b.streams) if (!a.streams.some((x) => x.url === s.url)) a.streams.push(s);
  return a;
}

export function emptyInfo() {
  return { roomIds: [], statuses: [], hint: false, title: '', viewers: null, avatar: '', streams: [], keys: [], notes: [] };
}

// Decide from what was collected. Returns { state: 'live'|'offline'|'unknown', streams }.
export function decide(info) {
  const streams = [];
  const seenLabel = new Set();
  const dropped = new Set();
  const ok = info.streams.filter((x) => {
    if (hostOk(x.url)) return true;
    try { dropped.add(new URL(x.url).hostname); } catch (e) { dropped.add('(bad url)'); }
    return false;
  });
  // lowest tier first; inside a tier HLS beats FLV (plays in more browsers)
  ok.sort((a, b) => a.rank - b.rank || (a.kind === 'hls' ? -1 : 1) - (b.kind === 'hls' ? -1 : 1));
  for (const s of ok) {
    if (seenLabel.has(s.label)) continue;
    seenLabel.add(s.label);
    streams.push({ id: s.label.toLowerCase().replace(/\s+/g, '-'), label: s.label, rank: s.rank, kind: s.kind, url: s.url });
  }
  const sample = info.streams.slice(0, 6).map((x) => {
    try { const u = new URL(x.url); return x.kind + ' ' + x.label + ' ' + u.hostname + u.pathname.slice(0, 60); } catch (e) { return x.kind + ' (bad url)'; }
  });
  const meta = { dropped: [...dropped], sample, hls: info.streams.filter((x) => x.kind === 'hls').length, flv: info.streams.filter((x) => x.kind === 'flv').length };
  const liveByStatus = info.statuses.indexOf(2) >= 0;
  const live = liveByStatus || (streams.length > 0 && info.statuses.indexOf(4) < 0);
  if (live) return { state: 'live', streams, needsStreams: streams.length === 0, meta };
  if (info.hint) return { state: 'offline', streams: [], meta };
  return { state: 'unknown', streams: [], meta };
}

async function get(url, trace, step, asJson, ua) {
  const t0 = Date.now();
  try {
    const r = await fetch(url, {
      headers: {
        'user-agent': ua || UA,
        'accept': asJson ? 'application/json,text/plain,*/*' : 'text/html,application/xhtml+xml,*/*;q=0.8',
        'accept-language': 'en-US,en;q=0.9',
        'referer': 'https://www.tiktok.com/',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(8000),
    });
    const text = await r.text();
    trace.push({ step, http: r.status, bytes: text.length, ms: Date.now() - t0, snippet: text.replace(/\s+/g, ' ').slice(0, 140) });
    return { status: r.status, text };
  } catch (e) {
    trace.push({ step, error: String(e && e.message || e).slice(0, 120), ms: Date.now() - t0 });
    return null;
  }
}

export async function checkLive(user) {
  user = user && NAME_RE.test(user) ? user : USER;
  const trace = [];
  const info = emptyInfo();
  const finish = (d, extra) => {
    trace.push(Object.assign({ step: 'summary', keys: info.keys.slice(0, 40), roomIds: info.roomIds.length, statuses: info.statuses.slice(0, 8), notes: info.notes.slice(0, 12) }, d.meta || {}));
    return Object.assign({
      ok: true, user, live: d.state === 'live', streams: d.streams, title: info.title,
      viewers: info.viewers, avatar: info.avatar, roomId: info.roomIds[0] || '', stage: 'ok', trace,
      // what TikTok answered, in one line each, so the page can show it without the full trace
      seen: trace.filter((t) => t.step !== 'summary' && (t.http || t.error)).map((t) => t.step + ' ' + (t.http || 'error')),
      notes: info.notes.slice(0, 12),
    }, extra || {});
  };

  // 1) the public live page
  const page = await get('https://www.tiktok.com/@' + user + '/live', trace, 'page', false);
  // TikTok sometimes answers a server with a tiny "robot check" shell (it loads a script that proves a browser is
  // running) instead of the real page. We cannot read live status from that, and we do not try to pass the check.
  const challenged = !!(page && page.status === 200 && page.text.length < 6000 && /slardar-config|_wafchallenge|waf_challenge/i.test(page.text) && !/SIGI_STATE|__UNIVERSAL_DATA_FOR_REHYDRATION__/.test(page.text));
  if (challenged) trace.push({ step: 'robot-check', detected: true });
  if (page && page.text) {
    for (const j of jsonBlocks(page.text)) merge(info, extract(j));
    let d = decide(info);
    trace.push({ step: 'page-parse', state: d.state, streams: d.streams.length, roomIds: info.roomIds.length, statuses: info.statuses.slice(0, 6) });
    if (d.state === 'live' && !d.needsStreams) return finish(d);
    if (d.state === 'offline') return finish(d);
  }

  // 2) the room lookup the web app itself uses
  const room = await get('https://www.tiktok.com/api-live/user/room/?aid=1988&sourceType=54&uniqueId=' + user, trace, 'room', true);
  if (room && room.text) {
    try { merge(info, extract(JSON.parse(room.text), true)); } catch (e) { trace.push({ step: 'room-parse', error: 'not JSON' }); }
    const d = decide(info);
    trace.push({ step: 'room-parse', state: d.state, streams: d.streams.length, roomIds: info.roomIds.length, statuses: info.statuses.slice(0, 6) });
    if (d.state === 'live' && !d.needsStreams) return finish(d);
    if (d.state === 'offline') return finish(d);
  }

  // 3) live but no link yet: try the other places a link can come from, all at once
  let d = decide(info);
  if (d.state === 'live' && info.roomIds[0]) {
    const id = info.roomIds[0];
    const tries = await Promise.all([
      get('https://webcast.tiktok.com/webcast/room/info/?aid=1988&room_id=' + id, trace, 'room-info', true),
      get('https://webcast.us.tiktok.com/webcast/room/info/?aid=1988&room_id=' + id, trace, 'room-info-us', true),
      get('https://www.tiktok.com/api/live/detail/?aid=1988&roomID=' + id, trace, 'live-detail', true),
      get('https://www.tiktok.com/@' + user + '/live', trace, 'page-mobile', false, UA_MOBILE),
    ]);
    const names = ['room-info', 'room-info-us', 'live-detail', 'page-mobile'];
    tries.forEach((r, i) => {
      if (!r || !r.text) return;
      if (names[i] === 'page-mobile') { for (const j of jsonBlocks(r.text)) merge(info, extract(j)); return; }
      try { merge(info, extract(JSON.parse(r.text), true)); } catch (e) { trace.push({ step: names[i] + '-parse', error: 'not JSON' }); }
    });
    d = decide(info);
    trace.push({ step: 'extra-parse', state: d.state, streams: d.streams.length });
    return finish(d, d.streams.length ? {} : { stage: 'nolink', message: 'TikTok says the channel is live but did not give a stream link.' });
  }

  const anyReply = trace.some((t) => t.http);
  return finish({ state: 'unknown', streams: [] }, {
    ok: false, live: false, stage: challenged ? 'challenge' : anyReply ? 'blocked' : 'network',
    message: challenged ? 'TikTok showed this site a robot check instead of the live page.'
      : anyReply ? 'TikTok did not return readable live data to this site.' : 'Could not reach TikTok from the server.',
  });
}
