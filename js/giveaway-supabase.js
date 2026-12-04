/* ChaNaKu Giveaway System — shared Supabase client */
(function () {
  'use strict';
  var SUPA_URL = 'https://xfpdtybhpkwbxkzdabdi.supabase.co';
  var SUPA_KEY = 'sb_publishable_u_ZgJ6e9gkzNDmUY4cb83g_gh8hvUTr';

  if (typeof supabase === 'undefined' || typeof supabase.createClient !== 'function') {
    console.error('[ChaNaKu] Supabase SDK not found');
    return;
  }

  var client = supabase.createClient(SUPA_URL, SUPA_KEY);
  window.gwDb = client;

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
