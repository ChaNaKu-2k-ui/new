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
