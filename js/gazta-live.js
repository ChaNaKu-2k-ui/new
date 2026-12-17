/* TikTok live viewer (/gazta-live, unlisted). Default channel @gazta_yt, or /gazta-live?u=handle for any other.
   Asks /api/tt-live whether the channel is live, then plays TikTok's own HLS stream at the LOWEST quality first.
   The video goes straight from TikTok to the viewer's browser; this site only supplies the link. */
(function () {
  'use strict';

  var API = '/api/tt-live';
  var USER = (function () { var m = /[?&]u=@?([A-Za-z0-9._]{2,24})(?:&|$)/.exec(location.search); return m ? m[1] : 'gazta_yt'; })();
  var TT_URL = 'https://www.tiktok.com/@' + USER + '/live';
  var HLS_SRC = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js';
  var FLV_SRC = 'https://cdn.jsdelivr.net/npm/mpegts.js@1.7.3/dist/mpegts.js';   // only used when TikTok offers FLV and no HLS
  var BASE_TITLE = document.title;
  // How far behind the live edge to play. A bigger delay lets the player keep a bigger safety buffer, so a slow or
  // jumpy connection gives a few longer waits instead of constant tiny stalls.
  var PROFILES = {
    fast:   { sync: 6,  maxLat: 16,  rebuf: 1.5, chase: true,  stash: false },
    smooth: { sync: 20, maxLat: 60,  rebuf: 8,   chase: false, stash: true },
    max:    { sync: 40, maxLat: 120, rebuf: 15,  chase: false, stash: true }
  };
  var EVERY = { offline: 30000, live: 60000, problem: 60000, retry: 15000, ending: 10000 };

  function $(id) { return document.getElementById(id); }
  var el = {
    stage: $('ttl-stage'), video: $('ttl-video'), pill: $('ttl-pill'), pillText: $('ttl-pill-text'), sub: $('ttl-sub'),
    avatar: $('ttl-avatar'), ovIco: $('ttl-ov-ico'), ovTitle: $('ttl-ov-title'), ovText: $('ttl-ov-text'), next: $('ttl-next'),
    check: $('ttl-check'), spinner: $('ttl-spinner'), unmute: $('ttl-unmute'), bar: $('ttl-bar'), mute: $('ttl-mute'),
    muteText: $('ttl-mute-text'), quality: $('ttl-quality'), jump: $('ttl-jump'), full: $('ttl-full'), stats: $('ttl-stats'),
    notify: $('ttl-notify'), notifyHint: $('ttl-notify-hint'), kvStatus: $('ttl-kv-status'), kvLast: $('ttl-kv-last'),
    kvQ: $('ttl-kv-q'), delay: $('ttl-delay'), spinText: $('ttl-spin-text'), diag: $('ttl-diag-pre'), diagBox: $('ttl-diag'), copy: $('ttl-copy'), theme: $('ttl-theme')
  };

  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  };

  var ICONS = {
    checking: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/></svg>',
    offline: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="13" rx="3"/><path d="M8 22h8M12 18v4M7 10l4 4M11 10l-4 4"/></svg>',
    problem: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>'
  };

  var S = {
    phase: 'checking',      // checking | offline | problem | starting | playing
    streams: [], data: null, hls: null, mp: null, native: false, hlsLoader: null, flvLoader: null,
    quality: store.get('ttl_q') || 'lowest', delay: PROFILES[store.get('ttl_delay')] ? store.get('ttl_delay') : 'smooth', muted: true,
    rebuf: null, rebufTimer: 0, firstPlay: false, stalls: 0, diagTick: 0,
    timer: 0, tick: 0, nextAt: 0, busy: false, offlineHits: 0, sawOffline: false,
    netRetry: 0, mediaRetry: 0, autoRetry: 0, curLabel: '', playUrl: '', lastTime: 0, lastMove: 0,
    lastErr: '', lastCheck: 0, wake: null, ended: false, startedAt: 0, startTicks: 0, stuck: 0
  };

  /* ───────── helpers ───────── */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function clock(t) { var d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); }
  function isSafari() { return /Apple/.test(navigator.vendor || '') && !/Chrome|CriOS|FxiOS|Edg/.test(navigator.userAgent); }
  function setTitle(live) { document.title = live ? '🔴 LIVE · @' + USER : BASE_TITLE; }

  /* ───────── UI state ───────── */
  function setPhase(phase, o) {
    o = o || {};
    S.phase = phase;
    var live = phase === 'starting' || phase === 'playing' || o.live;
    el.stage.setAttribute('data-state', phase);
    el.bar.hidden = !(phase === 'starting' || phase === 'playing');
    el.pill.setAttribute('data-state', live ? 'live' : phase === 'problem' ? 'problem' : phase);
    el.pillText.textContent = live ? 'Live' : phase === 'offline' ? 'Offline' : phase === 'problem' ? "Can't check" : 'Checking';
    el.kvStatus.textContent = live ? (phase === 'playing' ? 'Live, playing' : 'Live') : phase === 'offline' ? 'Offline' : phase === 'problem' ? 'Not readable' : 'Checking';
    setTitle(live);
    if (o.title !== undefined) {
      el.ovIco.innerHTML = ICONS[phase === 'checking' ? 'checking' : phase === 'offline' ? 'offline' : 'problem'];
      el.ovTitle.textContent = o.title;
      el.ovText.textContent = o.text || '';
    }
    if (o.sub !== undefined) el.sub.textContent = o.sub;
    el.check.disabled = false;
    el.check.textContent = 'Check now';
  }

  function renderDiag(extra) {
    var d = S.data, L = [];
    L.push('Time:       ' + new Date().toString());
    if (d) {
      L.push('Checked:    ' + (d.checkedAt || '?'));
      L.push('Result:     ok=' + d.ok + ' live=' + d.live + ' stage=' + d.stage + (d.message ? ' (' + d.message + ')' : ''));
      L.push('Quality:    ' + ((d.streams || []).map(function (s) { return s.label; }).join(', ') || 'no links'));
      if (d.roomId) L.push('Room:       ' + d.roomId);
    } else L.push('No answer from the server yet.');
    if (S.lastErr) L.push('Player:     ' + S.lastErr);
    if (S.phase === 'playing' || S.phase === 'starting') {
      var lv = [];
      try { if (S.hls && S.hls.levels) S.hls.levels.forEach(function (l) { lv.push((l.width || '?') + 'x' + (l.height || '?') + ' @' + Math.round((l.bitrate || 0) / 1000) + 'kbps'); }); } catch (e) { /* ignore */ }
      L.push('Playback:   ' + (S.mp ? 'FLV (mpegts.js)' : S.native ? 'native HLS' : 'HLS (hls.js)') + ', delay=' + S.delay + ', pauses=' + S.stalls + (rate() ? ', download ' + fmtRate(rate()) : '') + (lv.length ? ', levels: ' + lv.join(' | ') : ''));
    }
    if (extra) L.push(extra);
    if (d && d.trace) L.push('', 'Server trace:', JSON.stringify(d.trace, null, 2));
    el.diag.textContent = L.join('\n');
  }

  function setAvatar(url) {
    if (!url || /^https:\/\/[^/]*tiktok/i.test(url) === false) return;
    if (el.avatar.querySelector('img')) return;
    var img = new Image();
    img.alt = ''; img.referrerPolicy = 'no-referrer'; img.decoding = 'async';
    img.onload = function () { el.avatar.textContent = ''; el.avatar.appendChild(img); };
    img.src = url;
  }

  /* ───────── schedule + countdown ───────── */
  function schedule(ms) {
    clearTimeout(S.timer);
    if (document.hidden && S.phase !== 'playing' && S.phase !== 'starting') ms = Math.max(ms, 60000);
    S.nextAt = Date.now() + ms;
    S.timer = setTimeout(function () { check(false); }, ms);
    drawNext();
  }
  function drawNext() {
    if (S.busy) { el.next.textContent = 'Checking…'; return; }
    if (!S.nextAt || S.phase === 'playing' || S.phase === 'starting') { el.next.textContent = ''; return; }
    var s = Math.max(0, Math.round((S.nextAt - Date.now()) / 1000));
    el.next.textContent = 'Next automatic check in ' + s + 's';
  }

  /* ───────── checking the channel ───────── */
  function check(manual) {
    if (S.busy) return;
    S.busy = true;
    clearTimeout(S.timer);
    if (manual) { el.check.disabled = true; el.check.textContent = 'Checking…'; }
    drawNext();
    var ctl = window.AbortController ? new AbortController() : null;
    var to = setTimeout(function () { if (ctl) ctl.abort(); }, 20000);
    fetch(API + '?debug=1&u=' + encodeURIComponent(USER), { cache: 'no-store', signal: ctl ? ctl.signal : undefined, headers: { accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(onData)
      .catch(onFail)
      .then(function () { clearTimeout(to); S.busy = false; el.check.disabled = false; el.check.textContent = 'Check now'; drawNext(); });
  }

  function onFail(e) {
    S.lastCheck = Date.now(); el.kvLast.textContent = clock(S.lastCheck);
    S.data = { ok: false, live: false, stage: 'network', message: String(e && e.message || e), streams: [] };
    renderDiag();
    if (S.phase === 'playing' || S.phase === 'starting') { schedule(EVERY.live); return; }   // keep watching through a blip
    setPhase('problem', { title: "Can't reach the checker", text: 'Your connection or this site is not answering. This page will try again by itself. You can still open the channel on TikTok.', sub: 'Could not check. Retrying automatically.' });
    schedule(EVERY.problem);
  }

  function onData(d) {
    S.data = d; S.lastCheck = Date.now(); el.kvLast.textContent = clock(S.lastCheck);
    var playing = S.phase === 'playing' || S.phase === 'starting';
    if (d.avatar) setAvatar(d.avatar);
    renderDiag();

    if (!d.ok) {
      if (playing) { schedule(EVERY.live); return; }
      var net = d.stage === 'network';
      setPhase('problem', {
        title: net ? "Can't reach TikTok" : "Can't read TikTok right now",
        text: net ? 'The server could not reach TikTok. This page keeps trying every minute.' : 'TikTok did not share live info with this page. It keeps trying every minute. Use Open on TikTok to check by hand.',
        sub: 'Live status could not be read. Retrying automatically.'
      });
      schedule(EVERY.problem);
      return;
    }

    if (d.live) {
      S.offlineHits = 0;
      var meta = (d.title ? d.title : 'Live now') + (typeof d.viewers === 'number' ? ' · ' + d.viewers.toLocaleString() + ' watching' : '');
      el.sub.textContent = meta;
      if (playing) { updateQualityList((d.streams || []).filter(playable), true); schedule(EVERY.live); return; }
      var usable = (d.streams || []).filter(playable);
      if (usable.length) {
        S.streams = usable;
        updateQualityList(S.streams, false);
        if (S.sawOffline) notifyLive(d);
        startPlayback();
        schedule(EVERY.live);          // keep checking while watching, so the end of the live is noticed
        return;
      }
      var odd = (d.streams || []).length > 0;
      el.diagBox.open = true;
      setPhase('problem', { live: true,
        title: odd ? "Live, but this browser can't play it" : 'Live, but no stream link',
        text: odd ? "TikTok's stream is in a format this browser cannot play. Open it on TikTok." : '@' + USER + ' is live, but TikTok did not give this page a stream link. Open it on TikTok. This page keeps checking.', sub: meta });
      schedule(EVERY.problem);
      return;
    }

    // not live
    S.sawOffline = true;
    if (playing) {
      S.offlineHits += 1;
      if (S.offlineHits < 2) { schedule(EVERY.ending); return; }   // confirm twice before cutting the picture
      stopPlayback();
      setPhase('offline', { title: 'The live has ended', text: 'This page keeps checking and will start the next live by itself.', sub: 'The live has ended.' });
    } else {
      setPhase('offline', { title: 'Not live right now', text: 'Keep this page open. The stream starts by itself the moment @' + USER + ' goes live.', sub: 'Offline. Last checked ' + clock(S.lastCheck) + '.' });
    }
    schedule(EVERY.offline);
  }

  /* ───────── notifications ───────── */
  function notifyLive(d) {
    if (!el.notify.checked || !('Notification' in window) || Notification.permission !== 'granted') return;
    try { new Notification('🔴 @' + USER + ' is live on TikTok', { body: d.title || 'Watching on this page now.', tag: 'ttl-live', icon: '/assets/icon-192.png' }); } catch (e) { /* not allowed on this device */ }
  }
  function initNotify() {
    var ok = 'Notification' in window;
    if (!ok) { el.notify.disabled = true; el.notifyHint.textContent = 'Not supported in this browser.'; return; }
    el.notify.checked = store.get('ttl_notify') === '1' && Notification.permission === 'granted';
    el.notify.addEventListener('change', function () {
      if (!el.notify.checked) { store.set('ttl_notify', '0'); el.notifyHint.textContent = 'Needs this tab to stay open.'; return; }
      Notification.requestPermission().then(function (p) {
        if (p === 'granted') { store.set('ttl_notify', '1'); el.notifyHint.textContent = 'On. Needs this tab to stay open.'; }
        else { el.notify.checked = false; store.set('ttl_notify', '0'); el.notifyHint.textContent = 'Notifications are blocked for this site in your browser settings.'; }
      });
    });
  }

  /* ───────── quality list ───────── */
  function updateQualityList(list, keepPlaying) {
    if (keepPlaying && S.streams.length) {
      // refresh fresh links but keep what is playing
      S.streams = list.length ? list : S.streams;
    } else S.streams = list;
    var cur = el.quality.value;
    el.quality.textContent = '';
    S.streams.forEach(function (s, i) {
      var o = document.createElement('option');
      o.value = i === 0 ? 'lowest' : s.id;
      o.textContent = s.label + (i === 0 ? ' (lowest, saves data)' : '');
      el.quality.appendChild(o);
    });
    var want = cur || S.quality;
    if (!Array.prototype.some.call(el.quality.options, function (o) { return o.value === want; })) want = 'lowest';
    el.quality.value = want;
  }
  function pickStream() {
    if (!S.streams.length) return null;
    var q = el.quality.value || S.quality;
    if (q === 'lowest') return S.streams[0];
    for (var i = 0; i < S.streams.length; i++) if (S.streams[i].id === q) return S.streams[i];
    return S.streams[0];
  }

  /* ───────── playback ───────── */
  function playable(st) { return st.kind === 'flv' ? !!(window.MediaSource || window.ManagedMediaSource) : true; }

  function loadScript(src, globalName, key) {
    if (window[globalName]) return Promise.resolve(window[globalName]);
    if (S[key]) return S[key];
    S[key] = new Promise(function (resolve, reject) {
      var sc = document.createElement('script');
      sc.src = src; sc.async = true;
      sc.onload = function () { window[globalName] ? resolve(window[globalName]) : reject(new Error('player library missing')); };
      sc.onerror = function () { S[key] = null; reject(new Error('player library blocked or offline')); };
      document.head.appendChild(sc);
    });
    return S[key];
  }
  function loadHls() { return loadScript(HLS_SRC, 'Hls', 'hlsLoader'); }
  function loadFlv() { return loadScript(FLV_SRC, 'mpegts', 'flvLoader'); }

  function startPlayback() {
    var st = pickStream();
    if (!st) return;
    stopPlayback();
    S.curLabel = st.label; S.playUrl = st.url; S.netRetry = 0; S.mediaRetry = 0; S.ended = false; S.lastErr = ''; S.startedAt = Date.now(); S.startTicks = 0; S.stuck = 0; S.firstPlay = true; S.stalls = 0;
    el.kvQ.textContent = st.label;
    setPhase('starting', { live: true });
    el.spinner.hidden = false;
    var v = el.video;
    v.muted = S.muted;
    if (st.kind === 'flv') {
      S.native = false;
      loadFlv().then(function (M) {
        if (S.playUrl !== st.url) return;
        if (!M.isSupported()) { fail('This browser cannot play live video streams.', 'unsupported'); return; }
        var pf = PROFILES[S.delay];
        var p = M.createPlayer({ type: 'flv', isLive: true, url: st.url, cors: true }, {
          enableWorker: true, enableStashBuffer: pf.stash, lazyLoad: false, autoCleanupSourceBuffer: true,
          autoCleanupMaxBackwardDuration: 20, autoCleanupMinBackwardDuration: 10,
          liveBufferLatencyChasing: pf.chase, liveBufferLatencyMaxLatency: 8, liveBufferLatencyMinRemain: 2
        });
        S.mp = p;
        p.on(M.Events.ERROR, function (type, detail, info) {
          S.lastErr = 'flv ' + type + ' / ' + detail + (info && info.code !== undefined ? ' (HTTP ' + info.code + ')' : '');
          renderDiag();
          var code = info && info.code;
          fail(code === 403 ? 'TikTok refused this link (it may have expired or be locked to TikTok).'
            : code === 404 ? 'The stream link is gone. The live may have just ended.'
            : type === 'NetworkError' ? "The browser was not allowed to load TikTok's stream from this site (blocked by TikTok, or your connection dropped)."
            : 'The stream could not be played.', S.lastErr);
        });
        p.attachMediaElement(v);
        p.load();
        play();
      }).catch(function (err) { fail('The video player could not load. Check your connection or ad blocker, then try again.', String(err && err.message || err)); });
    } else if (v.canPlayType('application/vnd.apple.mpegurl') && isSafari()) {
      S.native = true;
      v.src = st.url;
      v.load();
      play();
    } else {
      S.native = false;
      loadHls().then(function (Hls) {
        if (S.playUrl !== st.url) return;                      // user changed quality while loading
        if (!Hls.isSupported()) { fail('This browser cannot play live video streams.', 'unsupported'); return; }
        var pf = PROFILES[S.delay];
        var h = new Hls({
          enableWorker: true, lowLatencyMode: false, startLevel: 0,
          liveSyncDuration: pf.sync, liveMaxLatencyDuration: pf.maxLat,
          maxBufferLength: Math.max(30, pf.sync + 15), maxMaxBufferLength: pf.sync + 60, backBufferLength: 10,
          manifestLoadingMaxRetry: 2, levelLoadingMaxRetry: 3, fragLoadingMaxRetry: 4
        });
        S.hls = h;
        h.on(Hls.Events.MANIFEST_PARSED, function (e, data) {
          var lv = data.levels || [];
          if (lv.length > 1 && el.quality.value === 'lowest') {
            var low = 0;
            lv.forEach(function (l, i) { if ((l.bitrate || 1e12) < (lv[low].bitrate || 1e12)) low = i; });
            h.startLevel = low; h.currentLevel = low;
          }
          play();
        });
        h.on(Hls.Events.ERROR, function (e, data) { onHlsError(Hls, h, data); });
        h.on(Hls.Events.MEDIA_ATTACHED, function () { h.loadSource(st.url); });
        h.attachMedia(v);
      }).catch(function (err) { fail('The video player could not load. Check your connection or ad blocker, then try again.', String(err && err.message || err)); });
    }
  }

  function play() {
    var p = el.video.play();
    if (p && p.catch) p.catch(function () {
      el.spinner.hidden = true;
      el.unmute.hidden = false;
      el.unmute.lastChild.textContent = ' Tap to play';
      el.unmute.setAttribute('data-act', 'play');
    });
  }

  function onHlsError(Hls, h, data) {
    S.lastErr = data.type + ' / ' + data.details + (data.response && data.response.code !== undefined ? ' (HTTP ' + data.response.code + ')' : '');
    renderDiag();
    if (!data.fatal) return;
    if (data.type === Hls.ErrorTypes.NETWORK_ERROR && S.netRetry < 2) { S.netRetry++; h.startLoad(); return; }
    if (data.type === Hls.ErrorTypes.MEDIA_ERROR && S.mediaRetry < 2) { S.mediaRetry++; h.recoverMediaError(); return; }
    var code = data.response && data.response.code;
    var why = code === 403 ? "TikTok refused this link (it may have expired or be locked to TikTok)."
      : code === 404 ? 'The stream link is gone. The live may have just ended.'
      : (code === 0 || code === undefined) && data.type === Hls.ErrorTypes.NETWORK_ERROR ? "The browser was not allowed to load TikTok's stream from this site (blocked by TikTok, or your connection dropped)."
      : 'The stream could not be played.';
    fail(why, S.lastErr);
  }

  function fail(message, detail) {
    S.lastErr = detail || S.lastErr;
    el.diagBox.open = true;
    stopPlayback();
    setPhase('problem', { live: true, title: "Couldn't play it here", text: message + ' Use Open on TikTok to watch there. This page will retry with a fresh link.', sub: 'Live, but playback failed here.' });
    renderDiag();
    S.autoRetry += 1;
    schedule(S.autoRetry <= 3 ? EVERY.retry : EVERY.problem);
  }

  function stopPlayback() {
    var v = el.video;
    if (S.hls) { try { S.hls.destroy(); } catch (e) { /* already gone */ } S.hls = null; }
    if (S.mp) { try { S.mp.pause(); S.mp.unload(); S.mp.detachMediaElement(); S.mp.destroy(); } catch (e) { /* already gone */ } S.mp = null; }
    try { v.pause(); } catch (e) { /* ignore */ }
    v.removeAttribute('src');
    try { v.load(); } catch (e) { /* ignore */ }
    clearInterval(S.rebufTimer); S.rebuf = null; S.firstPlay = false;
    S.playUrl = ''; S.native = false;
    el.spinner.hidden = true; el.unmute.hidden = true; el.stats.textContent = '';
    el.stage.setAttribute('data-orient', 'landscape');
    releaseWake();
  }

  /* safety buffer: when the picture runs dry, pause until a few seconds are ready, instead of stuttering every second */
  function ahead() {
    var v = el.video;
    try {
      for (var i = 0; i < v.buffered.length; i++) {
        if (v.currentTime >= v.buffered.start(i) - 0.15 && v.currentTime <= v.buffered.end(i) + 0.15) return Math.max(0, v.buffered.end(i) - v.currentTime);
      }
    } catch (e) { /* no buffer info */ }
    return 0;
  }
  function drawSpin() {
    var r = S.rebuf;
    el.spinText.textContent = r ? 'Building a safety buffer ' + Math.min(Math.floor(ahead()), r.target) + '/' + r.target + 's' : 'Buffering\u2026';
  }
  function beginRebuf(target, maxWait) {
    if (S.rebuf) return;
    S.rebuf = { target: target, since: Date.now(), grew: Date.now(), best: ahead(), maxWait: maxWait || 40000 };
    try { el.video.pause(); } catch (e) { /* ignore */ }
    el.spinner.hidden = false; drawSpin();
    clearInterval(S.rebufTimer); S.rebufTimer = setInterval(maybeResume, 400);
  }
  function maybeResume() {
    var r = S.rebuf;
    if (!r) return;
    var a = ahead(), now = Date.now();
    if (a > r.best + 0.3) { r.best = a; r.grew = now; }
    drawSpin();
    // resume when the buffer is ready, or when it has stopped growing (connection too slow to ever fill it)
    if (a >= r.target || now - r.grew > 15000 || now - r.since > r.maxWait) endRebuf();
  }
  function endRebuf() {
    clearInterval(S.rebufTimer); S.rebuf = null;
    el.spinText.textContent = 'Buffering\u2026';
    play();
  }

  /* video events */
  function bindVideo() {
    var v = el.video;
    v.addEventListener('playing', function () {
      if (S.firstPlay) {                                    // first picture: wait for a small safety buffer before showing it
        S.firstPlay = false;
        var t = Math.min(PROFILES[S.delay].rebuf, 6);
        if (t > 0 && ahead() < t) { beginRebuf(t, 20000); return; }
      }
      el.spinner.hidden = true;
      if (S.phase !== 'playing') setPhase('playing', { live: true });
      el.unmute.hidden = !v.muted;
      el.unmute.lastChild.textContent = ' Tap to unmute';
      el.unmute.removeAttribute('data-act');
      S.lastMove = Date.now(); S.autoRetry = 0;
      requestWake();
    });
    v.addEventListener('waiting', function () {
      if (S.phase !== 'playing') return;
      el.spinner.hidden = false;
      var pf = PROFILES[S.delay];
      if (pf.rebuf && !S.rebuf && !v.seeking) { S.stalls += 1; beginRebuf(pf.rebuf, 40000); }
    });
    v.addEventListener('stalled', function () { if (S.phase === 'playing') el.spinner.hidden = false; });
    ['canplay', 'seeked'].forEach(function (ev) { v.addEventListener(ev, function () { if (!S.rebuf) el.spinner.hidden = true; }); });
    ['progress', 'canplay', 'timeupdate', 'loadeddata'].forEach(function (ev) { v.addEventListener(ev, maybeResume); });
    v.addEventListener('loadedmetadata', orient);
    v.addEventListener('resize', orient);
    v.addEventListener('ended', function () { if (S.phase === 'playing') { S.offlineHits = 1; check(true); } });
    v.addEventListener('error', function () {
      if (S.native && S.phase !== 'problem') fail('The stream could not be played.', 'native video error ' + (v.error && v.error.code));
    });
    v.addEventListener('volumechange', syncMute);
  }
  function orient() {
    var v = el.video;
    if (v.videoWidth && v.videoHeight) el.stage.setAttribute('data-orient', v.videoHeight > v.videoWidth ? 'portrait' : 'landscape');
  }
  function syncMute() {
    var m = el.video.muted;
    S.muted = m;
    el.mute.setAttribute('aria-pressed', String(m));
    el.muteText.textContent = m ? 'Unmute' : 'Mute';
    if (S.phase === 'playing') el.unmute.hidden = !m;
  }

  function rate() {
    try {
      if (S.hls && S.hls.bandwidthEstimate > 0) return S.hls.bandwidthEstimate;
      if (S.mp && S.mp.statisticsInfo && S.mp.statisticsInfo.speed > 0) return S.mp.statisticsInfo.speed * 8192;   // KiB/s -> bit/s
    } catch (e) { /* ignore */ }
    return 0;
  }
  function fmtRate(bps) { return bps >= 1e6 ? (bps / 1e6).toFixed(1) + ' Mbps' : Math.round(bps / 1000) + ' kbps'; }

  /* once a second: stats + freeze watchdog */
  function tick() {
    drawNext();
    // both guards need real ticks AND wall-clock time, so a sleeping laptop or a throttled tab never trips them by itself
    if (S.phase === 'starting' && S.startedAt && ++S.startTicks >= 20 && Date.now() - S.startedAt > 35000) { S.startedAt = 0; fail('The stream did not start in time.', 'start timeout'); return; }
    if (S.phase !== 'playing') return;
    var v = el.video, b = ahead();
    var parts = [S.curLabel + ' quality' + (S.mp ? ' (FLV)' : '')];
    if (v.videoWidth) parts.push(v.videoWidth + '×' + v.videoHeight);
    parts.push('buffer ' + b.toFixed(1) + 's');
    var bps = rate();
    if (bps) parts.push('\u2193 ' + fmtRate(bps));
    if (S.stalls) parts.push(S.stalls + (S.stalls === 1 ? ' pause' : ' pauses'));
    if (v.getVideoPlaybackQuality) { var q = v.getVideoPlaybackQuality(); if (q && q.droppedVideoFrames) parts.push(q.droppedVideoFrames + ' dropped'); }
    if (S.stalls >= 3 && S.delay !== 'max') parts.push('tip: set Delay to Smoothest');
    el.stats.textContent = parts.join(' \u00B7 ');
    if (++S.diagTick % 5 === 0) renderDiag();
    if (Math.abs(v.currentTime - S.lastTime) > 0.05 || v.paused) { S.lastTime = v.currentTime; S.lastMove = Date.now(); S.stuck = 0; }
    else if (++S.stuck >= 12 && Date.now() - S.lastMove > 25000) { S.lastMove = Date.now(); S.stuck = 0; fail('The picture froze.', 'no progress for 25s'); }
  }

  /* screen stays on while watching */
  function requestWake() {
    if (!navigator.wakeLock || S.wake) return;
    navigator.wakeLock.request('screen').then(function (l) { S.wake = l; l.addEventListener('release', function () { S.wake = null; }); }).catch(function () { /* not allowed */ });
  }
  function releaseWake() { if (S.wake) { try { S.wake.release(); } catch (e) { /* ignore */ } S.wake = null; } }

  /* ───────── controls ───────── */
  el.check.addEventListener('click', function () { check(true); });
  el.unmute.addEventListener('click', function () {
    var v = el.video;
    if (el.unmute.getAttribute('data-act') === 'play') { v.muted = false; play(); el.unmute.hidden = true; return; }
    v.muted = false; v.volume = 1; el.unmute.hidden = true;
  });
  el.mute.addEventListener('click', function () { el.video.muted = !el.video.muted; });
  el.quality.addEventListener('change', function () {
    S.quality = el.quality.value; store.set('ttl_q', S.quality);
    if (S.phase === 'playing' || S.phase === 'starting') startPlayback();
  });
  el.delay.value = S.delay;
  el.delay.addEventListener('change', function () {
    S.delay = PROFILES[el.delay.value] ? el.delay.value : 'smooth'; store.set('ttl_delay', S.delay);
    if (S.phase === 'playing' || S.phase === 'starting') startPlayback();
  });
  el.jump.addEventListener('click', function () {
    var v = el.video;
    try {
      if (S.hls && S.hls.liveSyncPosition) v.currentTime = S.hls.liveSyncPosition;
      else if (v.buffered.length) v.currentTime = Math.max(0, v.buffered.end(v.buffered.length - 1) - 0.5);
    } catch (e) { /* ignore */ }
    play();
  });
  el.full.addEventListener('click', function () {
    var st = el.stage, v = el.video;
    if (document.fullscreenElement || document.webkitFullscreenElement) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
    if (st.requestFullscreen) st.requestFullscreen().catch(function () {});
    else if (st.webkitRequestFullscreen) st.webkitRequestFullscreen();
    else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen();
  });
  el.copy.addEventListener('click', function () {
    var text = el.diag.textContent, done = function (ok) { el.copy.textContent = ok ? 'Copied' : 'Select the text and copy it'; setTimeout(function () { el.copy.textContent = 'Copy details'; }, 2000); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
    else { try { var r = document.createRange(); r.selectNodeContents(el.diag); var sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); done(document.execCommand('copy')); } catch (e) { done(false); } }
  });
  el.theme.addEventListener('click', function () {
    var root = document.documentElement, t = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    root.setAttribute('data-theme', t); store.set('cnk-theme', t);
    if (window.cnkThemeColor) window.cnkThemeColor(t);
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return;
    if (S.phase === 'playing') requestWake();
    if (S.nextAt && Date.now() > S.nextAt + 2000 && !S.busy) check(false);   // timers sleep in background tabs
  });
  window.addEventListener('online', function () { if (!S.busy && S.phase !== 'playing') check(false); });

  /* ───────── go ───────── */
  document.title = BASE_TITLE = '@' + USER + ' Live Viewer \u2014 ChaNaKu';
  $('ttl-h1').textContent = '@' + USER;
  el.avatar.textContent = USER.charAt(0).toUpperCase();
  el.video.setAttribute('aria-label', '@' + USER + ' live stream');
  $('ttl-open').href = TT_URL; $('ttl-open-ov').href = TT_URL;
  bindVideo();
  syncMute();
  initNotify();
  setPhase('checking', { title: 'Checking…', text: 'Looking for a live stream from @' + USER + '.', sub: 'Checking if the channel is live…' });
  renderDiag();
  setInterval(tick, 1000);
  check(false);
})();
