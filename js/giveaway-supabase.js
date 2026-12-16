/* ChaNaKu Giveaway System — shared Supabase client
   Reuses site-auth client if already set up, otherwise creates its own. */
(function () {
  'use strict';

  /* Post-login redirect helpers (shared by /login and /tools/giveaway-login).
     gwSetRedirect(path)  remembers where to go after signing in.
     gwTakeRedirect()     returns that place as a safe, absolute same-site URL
                          (or null) and forgets it. Relative values are resolved
                          against /tools/ (where they used to be written from) and
                          anything pointing at another site is dropped, so this can
                          neither 404 nor be abused as an open redirect. */
  window.gwSetRedirect = function (target) {
    try { localStorage.setItem('gwRedirect', new URL(target, window.location.origin + '/tools/').href); } catch (e) {}
  };
  window.gwTakeRedirect = function () {
    var raw = null;
    try { raw = localStorage.getItem('gwRedirect'); localStorage.removeItem('gwRedirect'); } catch (e) {}
    if (!raw) return null;
    try {
      var u = new URL(raw, window.location.origin + '/tools/');
      if (u.origin !== window.location.origin) return null;
      if (/^\/(login|tools\/giveaway-login)(\.html)?\/?$/.test(u.pathname)) return null;   /* never bounce back to a login page */
      return u.href;
    } catch (e) { return null; }
  };

  /* ── Giveaway settings ───────────────────────────────────────────────
     The database has no column for extra settings, so they travel as one
     trailing element of the existing `fields` jsonb array:
        [ …real form fields…, { type: '_settings', v: 1, prize, winners, ends_at, rules, thanks, emoji, one_per_device } ]
     Everything that reads `fields` goes through gwUnpack so that element is never
     shown as a form field. Old giveaways (no settings element) just get defaults. */
  var SETTINGS_TYPE = '_settings';
  var FIELD_TYPES = ['text', 'textarea', 'tel', 'number', 'email', 'url', 'select', 'checkbox'];

  function clip(v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').slice(0, n); }

  window.gwDefaultSettings = function () {
    return { type: SETTINGS_TYPE, v: 1, emoji: '🎁', prize: '', winners: 1, ends_at: '', rules: [], thanks: '', one_per_device: true };
  };

  function cleanSettings(s) {
    var d = window.gwDefaultSettings();
    if (!s || typeof s !== 'object') return d;
    d.emoji = clip(s.emoji, 8) || d.emoji;
    d.prize = clip(s.prize, 120).trim();
    var w = parseInt(s.winners, 10); d.winners = isFinite(w) ? Math.max(1, Math.min(50, w)) : 1;
    var t = s.ends_at ? new Date(s.ends_at).getTime() : NaN;
    d.ends_at = isFinite(t) ? new Date(t).toISOString() : '';
    d.rules = (Array.isArray(s.rules) ? s.rules : []).map(function (r) { return clip(r, 200).trim(); }).filter(Boolean).slice(0, 8);
    d.thanks = clip(s.thanks, 300).trim();
    d.one_per_device = s.one_per_device !== false;
    return d;
  }

  function cleanField(f) {
    var type = FIELD_TYPES.indexOf(f.type) >= 0 ? f.type : 'text';
    var out = { label: clip(f.label, 60).trim() || 'Field', type: type, required: !!f.required };
    var help = clip(f.help, 140).trim(); if (help) out.help = help;
    if (type === 'select') {
      out.options = (Array.isArray(f.options) ? f.options : []).map(function (o) { return clip(o, 60).trim(); }).filter(Boolean).slice(0, 20);
    }
    return out;
  }

  window.gwUnpack = function (raw) {
    var arr = Array.isArray(raw) ? raw : [], fields = [], meta = null;
    arr.forEach(function (f) {
      if (!f || typeof f !== 'object') return;
      if (f.type === SETTINGS_TYPE) meta = f; else fields.push(cleanField(f));
    });
    return { fields: fields, settings: cleanSettings(meta) };
  };

  window.gwPack = function (fields, settings) {
    var out = (fields || []).map(cleanField);
    var s = cleanSettings(settings);
    /* keep the row tidy: only store a settings element when something is set */
    var plain = !s.prize && s.winners === 1 && !s.ends_at && !s.rules.length && !s.thanks && s.one_per_device && s.emoji === '🎁';
    if (!plain) out.push(s);
    return out;
  };

  window.gwEntryUrl  = function (id) { return location.origin + '/tools/giveaway-entry?id=' + encodeURIComponent(id); };
  window.gwLiveUrl   = function (id) { return '/tools/giveaway-live?id=' + encodeURIComponent(id); };
  window.gwManageUrl = function (id) { return '/tools/giveaway-manage?id=' + encodeURIComponent(id); };

  /* ── Small UI helpers shared by the giveaway pages ── */
  var ICON_PATHS = {
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M20 20h.01M17 17v4"/>',
    external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/>',
    table: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>',
    trash: '<path d="M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    unlock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    up: '<path d="m18 15-6-6-6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-1.97 1.64C7.15 19.02 6 20.24 6 22M14 14.66V17c0 .55.47.98 1.97 1.64C16.85 19.02 18 20.24 18 22M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    refresh: '<path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    wheel: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="2"/><path d="M12 2v8M12 14v8M2 12h8M14 12h8M4.9 4.9l5.7 5.7M13.4 13.4l5.7 5.7M19.1 4.9l-5.7 5.7M10.6 13.4l-5.7 5.7"/>',
    arrow: '<path d="M5 12h14M12 5l7 7-7 7"/>',
    back: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v9H5v-9M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
    copy2: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/>',
    play: '<polygon points="6 3 20 12 6 21 6 3"/>',
    edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    sparkle: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z"/>'
  };
  function icon(name, cls) {
    return '<svg class="' + (cls || 'i') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICON_PATHS[name] || '') + '</svg>';
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:-100px;opacity:0';
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand('copy'); document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }
  function copy(text) {
    text = String(text);
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }

  var toastEl = null, toastTimer = 0;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'gs-toast'; toastEl.setAttribute('role', 'status'); toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg; toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, 2600);
  }

  /* Button feedback: swaps the label for a moment */
  function flash(btn, html, ms) {
    if (!btn) return;
    if (btn._orig == null) btn._orig = btn.innerHTML;
    btn.innerHTML = html;
    clearTimeout(btn._t);
    btn._t = setTimeout(function () { btn.innerHTML = btn._orig; btn._orig = null; }, ms || 1800);
  }

  function csvCell(v) {
    v = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;               /* stop spreadsheet formula injection */
    return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  function downloadCSV(filename, rows) {
    var csv = '﻿' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n');
    var url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    var a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 800);
  }

  function fmtDate(ts, withTime) {
    var d = new Date(ts); if (isNaN(d)) return '';
    var o = { day: 'numeric', month: 'short', year: 'numeric' };
    if (withTime !== false) { o.hour = '2-digit'; o.minute = '2-digit'; }
    return d.toLocaleString(undefined, o);
  }

  /* "2d 4h", "3h 12m", "8m 5s" … or '' once the time has passed */
  function countdown(ts) {
    var ms = new Date(ts).getTime() - Date.now();
    if (!isFinite(ms) || ms <= 0) return '';
    var s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
    if (d >= 1) return d + 'd ' + h + 'h';
    if (h >= 1) return h + 'h ' + m + 'm';
    return m + 'm ' + (s % 60) + 's';
  }

  function safeName(s) { return String(s || 'giveaway').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'giveaway'; }


  /* In-page confirm dialog (resolves true / false). o = { title, text, ok, danger } */
  function confirmBox(o) {
    o = o || {};
    return new Promise(function (resolve) {
      var prev = document.activeElement, wrap = document.createElement('div');
      wrap.className = 'gs-modal'; wrap.setAttribute('role', 'alertdialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-labelledby', 'gs-cf-t');
      wrap.innerHTML = '<div class="gs-modal-box"><h2 class="gs-modal-title" id="gs-cf-t"></h2><p class="gs-modal-sub"></p>' +
        '<div class="gs-modal-actions"><button class="gs-btn" type="button" data-no>Cancel</button>' +
        '<button class="gs-btn ' + (o.danger ? 'danger' : 'primary') + '" type="button" data-yes></button></div></div>';
      wrap.querySelector('#gs-cf-t').textContent = o.title || 'Are you sure?';
      wrap.querySelector('.gs-modal-sub').textContent = o.text || '';
      wrap.querySelector('[data-yes]').textContent = o.ok || 'Confirm';
      function done(v) { document.removeEventListener('keydown', onKey, true); wrap.remove(); if (prev && prev.focus) try { prev.focus({ preventScroll: true }); } catch (e) {} resolve(v); }
      function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); done(false); } }
      wrap.addEventListener('click', function (e) { if (e.target === wrap) done(false); });
      wrap.querySelector('[data-no]').addEventListener('click', function () { done(false); });
      wrap.querySelector('[data-yes]').addEventListener('click', function () { done(true); });
      document.addEventListener('keydown', onKey, true);
      (document.fullscreenElement || document.body).appendChild(wrap);
      wrap.querySelector('[data-no]').focus();
    });
  }

  window.gwUtil = { confirm: confirmBox, icon: icon, esc: esc, copy: copy, toast: toast, flash: flash, csv: downloadCSV, fmtDate: fmtDate, countdown: countdown, safeName: safeName, fieldTypes: FIELD_TYPES };

  var SUPA_URL = 'https://xfpdtybhpkwbxkzdabdi.supabase.co';
  var SUPA_KEY = 'sb_publishable_u_ZgJ6e9gkzNDmUY4cb83g_gh8hvUTr';

  if (typeof supabase === 'undefined' || typeof supabase.createClient !== 'function') {
    console.error('[ChaNaKu] Supabase SDK not found — defining stubs so pages degrade gracefully');
    window.gwGetSession = async function () { return null; };
    window.gwGetUser    = async function () { return null; };
    window.gwSignIn     = async function () {};
    window.gwSignOut    = async function () {};
    window.gwOnAuth     = function () {};
    if (!window.siteAuth) window.siteAuth = { user: null };
    if (!window.siteAuthReady) window.siteAuthReady = function (cb) { try { cb(null); } catch(e) {} };
    return;
  }

  /* Reuse existing client (site-auth may have created it already) */
  var client = window.gwDb || supabase.createClient(SUPA_URL, SUPA_KEY);
  window.gwDb = client;

  /* Also expose as siteAuth so layout.js auth button works on giveaway pages */
  if (!window.siteAuth) {
    window.siteAuth = {
      user: null,
      client: client,
      signIn: function (redirectTo) {
        return client.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: redirectTo || window.location.href }
        });
      },
      signOut: function () { return client.auth.signOut(); },
      updateName: function (name) {
        return client.auth.updateUser({ data: { display_name: name, full_name: name } });
      }
    };
    var _ready = false;
    var _cbs = [];
    window.siteAuthReady = function (cb) {
      if (_ready) { try { cb(window.siteAuth.user); } catch(e) {} return; }
      _cbs.push(cb);
    };
    client.auth.getSession().then(function (r) {
      var user = r.data && r.data.session ? r.data.session.user : null;
      window.siteAuth.user = user;
      _ready = true;
      try { window.dispatchEvent(new CustomEvent('cnk:auth', { detail: { user: user } })); } catch(e) {}
      _cbs.forEach(function (cb) { try { cb(user); } catch(e) {} });
      _cbs = [];
    });
    client.auth.onAuthStateChange(function (event, session) {
      var user = session ? session.user : null;
      window.siteAuth.user = user;
      if (_ready) {
        try { window.dispatchEvent(new CustomEvent('cnk:auth', { detail: { user: user } })); } catch(e) {}
      }
    });
  }

  window.gwGetUser = async function () {
    try {
      var r = await client.auth.getUser();
      return (r && r.data) ? r.data.user : null;
    } catch (e) { return null; }
  };

  window.gwGetSession = async function () {
    try {
      var r = await client.auth.getSession();
      return (r && r.data) ? r.data.session : null;
    } catch (e) { return null; }
  };

  window.gwSignIn = async function (redirectTo) {
    return client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: redirectTo || (window.location.origin + '/tools/giveaway-login') }
    });
  };

  window.gwSignOut = async function () {
    return client.auth.signOut();
  };

  window.gwOnAuth = function (cb) {
    client.auth.onAuthStateChange(function (event, session) {
      cb(event, session ? session.user : null);
    });
  };
})();
