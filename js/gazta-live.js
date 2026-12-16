/* @gazta_yt live viewer (/gazta-live, unlisted).
   Asks /api/tt-live whether the channel is live, then plays TikTok's own HLS stream at the LOWEST quality first.
   The video goes straight from TikTok to the viewer's browser; this site only supplies the link. */
(function () {
  'use strict';

  var API = '/api/tt-live';
  var TT_URL = 'https://www.tiktok.com/@gazta_yt/live';
  var HLS_SRC = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js';
  var BASE_TITLE = document.title;
  var DEBUG = /[?&]debug\b/.test(location.search);
  var EVERY = { offline: 30000, live: 60000, problem: 60000, retry: 15000, ending: 10000 };

  function $(id) { return document.getElementById(id); }
  var el = {
    stage: $('ttl-stage'), video: $('ttl-video'), pill: $('ttl-pill'), pillText: $('ttl-pill-text'), sub: $('ttl-sub'),
    avatar: $('ttl-avatar'), ovIco: $('ttl-ov-ico'), ovTitle: $('ttl-ov-title'), ovText: $('ttl-ov-text'), next: $('ttl-next'),
    check: $('ttl-check'), spinner: $('ttl-spinner'), unmute: $('ttl-unmute'), bar: $('ttl-bar'), mute: $('ttl-mute'),
    muteText: $('ttl-mute-text'), quality: $('ttl-quality'), jump: $('ttl-jump'), full: $('ttl-full'), stats: $('ttl-stats'),
    notify: $('ttl-notify'), notifyHint: $('ttl-notify-hint'), kvStatus: $('ttl-kv-status'), kvLast: $('ttl-kv-last'),
    kvQ: $('ttl-kv-q'), diag: $('ttl-diag-pre'), theme: $('ttl-theme')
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
    streams: [], data: null, hls: null, native: false, hlsLoader: null,
    quality: store.get('ttl_q') || 'lowest', muted: true,
    timer: 0, tick: 0, nextAt: 0, busy: false, offlineHits: 0, sawOffline: false,
    netRetry: 0, mediaRetry: 0, autoRetry: 0, curLabel: '', playUrl: '', lastTime: 0, lastMove: 0,
    lastErr: '', lastCheck: 0, wake: null, ended: false, startedAt: 0, startTicks: 0, stuck: 0
  };

  /* ───────── helpers ───────── */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function clock(t) { var d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); }
  function isSafari() { return /Apple/.test(navigator.vendor || '') && !/Chrome|CriOS|FxiOS|Edg/.test(navigator.userAgent); }
  function setTitle(live) { document.title = live ? '🔴 LIVE · @gazta_yt' : BASE_TITLE; }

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
    if (extra) L.push(extra);
    if (d && d.trace) L.push('', 'Server trace:', JSON.stringify(d.trace, null, 2));
    else if (!DEBUG) L.push('', 'Add ?debug to this page address to see the server trace.');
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
    fetch(API + (DEBUG ? '?debug=1' : ''), { cache: 'no-store', signal: ctl ? ctl.signal : undefined, headers: { accept: 'application/json' } })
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
      if (playing) { updateQualityList(d.streams || [], true); schedule(EVERY.live); return; }
      if (d.streams && d.streams.length) {
        S.streams = d.streams;
        updateQualityList(S.streams, false);
        if (S.sawOffline) notifyLive(d);
        startPlayback();
        schedule(EVERY.live);          // keep checking while watching, so the end of the live is noticed
        return;
      }
      setPhase('problem', { live: true, title: 'Live, but no stream link', text: '@gazta_yt is live, but TikTok did not give this page a stream link. Open it on TikTok. This page keeps checking.', sub: meta });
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
      setPhase('offline', { title: 'Not live right now', text: 'Keep this page open. The stream starts by itself the moment @gazta_yt goes live.', sub: 'Offline. Last checked ' + clock(S.lastCheck) + '.' });
    }
    schedule(EVERY.offline);
  }

  /* ───────── notifications ───────── */
  function notifyLive(d) {
    if (!el.notify.checked || !('Notification' in window) || Notification.permission !== 'granted') return;
    try { new Notification('🔴 @gazta_yt is live on TikTok', { body: d.title || 'Watching on this page now.', tag: 'ttl-live', icon: '/assets/icon-192.png' }); } catch (e) { /* not allowed on this device */ }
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
  function loadHls() {
    if (window.Hls) return Promise.resolve(window.Hls);
    if (S.hlsLoader) return S.hlsLoader;
    S.hlsLoader = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = HLS_SRC; s.async = true;
      s.onload = function () { window.Hls ? resolve(window.Hls) : reject(new Error('player library missing')); };
      s.onerror = function () { S.hlsLoader = null; reject(new Error('player library blocked or offline')); };
      document.head.appendChild(s);
    });
    return S.hlsLoader;
  }

  function startPlayback() {
    var st = pickStream();
    if (!st) return;
    stopPlayback();
    S.curLabel = st.label; S.playUrl = st.url; S.netRetry = 0; S.mediaRetry = 0; S.ended = false; S.lastErr = ''; S.startedAt = Date.now(); S.startTicks = 0; S.stuck = 0;
    el.kvQ.textContent = st.label;
    setPhase('starting', { live: true });
    el.spinner.hidden = false;
    var v = el.video;
    v.muted = S.muted;
    if (v.canPlayType('application/vnd.apple.mpegurl') && isSafari()) {
      S.native = true;
      v.src = st.url;
      v.load();
      play();
    } else {
      S.native = false;
      loadHls().then(function (Hls) {
        if (S.playUrl !== st.url) return;                      // user changed quality while loading
        if (!Hls.isSupported()) { fail('This browser cannot play live video streams.', 'unsupported'); return; }
        var h = new Hls({
          enableWorker: true, lowLatencyMode: false, startLevel: 0,
          liveSyncDurationCount: 3, liveMaxLatencyDurationCount: 9,
          maxBufferLength: 20, maxMaxBufferLength: 40, backBufferLength: 15,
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
    stopPlayback();
    setPhase('problem', { live: true, title: "Couldn't play it here", text: message + ' Use Open on TikTok to watch there. This page will retry with a fresh link.', sub: 'Live, but playback failed here.' });
    renderDiag();
    S.autoRetry += 1;
    schedule(S.autoRetry <= 3 ? EVERY.retry : EVERY.problem);
  }

  function stopPlayback() {
    var v = el.video;
    if (S.hls) { try { S.hls.destroy(); } catch (e) { /* already gone */ } S.hls = null; }
    try { v.pause(); } catch (e) { /* ignore */ }
    v.removeAttribute('src');
    try { v.load(); } catch (e) { /* ignore */ }
    S.playUrl = ''; S.native = false;
    el.spinner.hidden = true; el.unmute.hidden = true; el.stats.textContent = '';
    el.stage.setAttribute('data-orient', 'landscape');
    releaseWake();
  }

  /* video events */
  function bindVideo() {
    var v = el.video;
    v.addEventListener('playing', function () {
      el.spinner.hidden = true;
      if (S.phase !== 'playing') setPhase('playing', { live: true });
      el.unmute.hidden = !v.muted;
      el.unmute.lastChild.textContent = ' Tap to unmute';
      el.unmute.removeAttribute('data-act');
      S.lastMove = Date.now(); S.autoRetry = 0;
      requestWake();
    });
    ['waiting', 'stalled'].forEach(function (ev) { v.addEventListener(ev, function () { if (S.phase === 'playing') el.spinner.hidden = false; }); });
    ['canplay', 'seeked'].forEach(function (ev) { v.addEventListener(ev, function () { el.spinner.hidden = true; }); });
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

  /* once a second: stats + freeze watchdog */
  function tick() {
    drawNext();
    // both guards need real ticks AND wall-clock time, so a sleeping laptop or a throttled tab never trips them by itself
    if (S.phase === 'starting' && S.startedAt && ++S.startTicks >= 20 && Date.now() - S.startedAt > 35000) { S.startedAt = 0; fail('The stream did not start in time.', 'start timeout'); return; }
    if (S.phase !== 'playing') return;
    var v = el.video, b = 0;
    try { if (v.buffered.length) b = Math.max(0, v.buffered.end(v.buffered.length - 1) - v.currentTime); } catch (e) { /* ignore */ }
    var parts = [S.curLabel + ' quality'];
    if (v.videoWidth) parts.push(v.videoWidth + '×' + v.videoHeight);
    parts.push('buffer ' + b.toFixed(1) + 's');
    if (v.getVideoPlaybackQuality) { var q = v.getVideoPlaybackQuality(); if (q && q.droppedVideoFrames) parts.push(q.droppedVideoFrames + ' dropped'); }
    el.stats.textContent = parts.join(' · ');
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
  bindVideo();
  syncMute();
  initNotify();
  setPhase('checking', { title: 'Checking…', text: 'Looking for a live stream from @gazta_yt.', sub: 'Checking if the channel is live…' });
  renderDiag();
  setInterval(tick, 1000);
  check(false);
})();
