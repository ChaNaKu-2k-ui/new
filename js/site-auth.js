/* ChaNaKu Site-wide Auth v1
   Dynamically loads Supabase, initialises a shared client,
   exposes window.siteAuth and fires 'cnk:auth' on window.           */
(function () {
  'use strict';

  var SUPA_URL = 'https://xfpdtybhpkwbxkzdabdi.supabase.co';
  var SUPA_KEY = 'sb_publishable_u_ZgJ6e9gkzNDmUY4cb83g_gh8hvUTr';
  var CDN      = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.39.3/dist/umd/supabase.min.js';

  var _ready   = false;
  var _cbs     = [];

  function fire(user) {
    try {
      window.dispatchEvent(new CustomEvent('cnk:auth', { detail: { user: user } }));
    } catch (e) {}
  }

  function init() {
    /* if giveaway pages already created window.gwDb, share that session */
    var client = (window.gwDb) || window.supabase.createClient(SUPA_URL, SUPA_KEY);
    if (!window.gwDb) window.gwDb = client; /* make available to giveaway pages too */

    window.siteAuth = {
      user:   null,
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

    client.auth.getSession().then(function (r) {
      var user = r.data && r.data.session ? r.data.session.user : null;
      window.siteAuth.user = user;
      _ready = true;
      fire(user);
      _cbs.forEach(function (cb) { try { cb(user); } catch (e) {} });
      _cbs = [];
    });

    client.auth.onAuthStateChange(function (event, session) {
      var user = session ? session.user : null;
      window.siteAuth.user = user;
      if (_ready) fire(user);
    });
  }

  /* Public: call cb when auth state is first known */
  window.siteAuthReady = function (cb) {
    if (_ready) { try { cb(window.siteAuth ? window.siteAuth.user : null); } catch (e) {} return; }
    _cbs.push(cb);
  };

  /* Most visitors are signed out. For them the ~120 KB Supabase SDK is dead weight on
     every page, so only download it when there is something for it to do:
       - a stored Supabase session (localStorage key  sb-<project>-auth-token), or
       - an auth redirect that the SDK has to read (#access_token, ?code=, ...).
     If storage is blocked we cannot tell, so we load the SDK to stay on the safe side. */
  function needsSdk() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf('sb-') === 0 && k.indexOf('-auth-token') !== -1) return true;
      }
    } catch (e) { return true; }
    return /[#&?](access_token|refresh_token|code|token_hash|type|error_description)=/.test(
      String(location.hash) + String(location.search));
  }

  function signedOutMode() {
    window.siteAuth = {
      user:   null,
      client: null,
      signIn: function () { window.location.href = '/login'; return Promise.resolve(); },
      signOut: function () { return Promise.resolve(); },
      updateName: function () { return Promise.resolve({ error: { message: 'Not signed in' } }); }
    };
    _ready = true;
    fire(null);
    _cbs.forEach(function (cb) { try { cb(null); } catch (e) {} });
    _cbs = [];
  }

  if (window.supabase) {
    init();
  } else if (!needsSdk()) {
    signedOutMode();
  } else {
    var s = document.createElement('script');
    s.src = CDN;
    s.crossOrigin = 'anonymous';
    s.onload = init;
    s.onerror = function () { _ready = true; fire(null); };
    document.head.appendChild(s);
  }
})();
