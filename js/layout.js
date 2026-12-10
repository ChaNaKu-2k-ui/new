/* Shared header, footer and helpers. Edit the nav here and every page updates. */
(function () {
  var script  = document.currentScript;
  var root    = (script && script.dataset.root) || "";
  var page    = location.pathname.split("/").pop().replace(/\.html$/, "") || "index";
  var inTools = location.pathname.indexOf("/tools/") !== -1;
  var inGames = location.pathname.indexOf("/games")  !== -1;

  var links = [
    ["Tools",    root + "index.html#tools",  inTools],
    ["Games",    root + "games.html",        inGames],
    ["Socials",  root + "socials.html",      page === "socials"],
    ["Partners", root + "partners.html",     page === "partners"],
    ["About",    root + "about.html",        page === "about"]
  ];

  /* ── Header ───────────────────────────────────────────────── */
  var header = document.getElementById("site-header");
  if (header) {
    var theme = document.documentElement.getAttribute("data-theme") || "dark";
    header.innerHTML =
      '<div class="wrap nav"><a class="brand" href="' + root + 'index.html">' +
      '<img src="' + root + 'assets/logo.webp" alt="" width="38" height="38"><span>ChaNaKu</span></a>' +
      '<div class="nav-right"><nav class="nav-links" aria-label="Main">' +
      links.map(function (l) {
        return '<a href="' + l[1] + '"' + (l[2] ? ' aria-current="page"' : "") + ">" + l[0] + "</a>";
      }).join("") + '</nav>' +
      /* Auth button placeholder — filled by initAuthBtn() */
      '<div class="cnk-auth-wrap" id="cnk-auth-wrap">' +
        '<button class="cnk-auth-btn" id="cnk-auth-btn" type="button" aria-label="Sign in">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg>' +
        '</button>' +
        '<div class="cnk-auth-dropdown" id="cnk-auth-dropdown" hidden role="menu"></div>' +
      '</div>' +
      '<button class="theme-btn" type="button" id="theme-btn"></button></div></div>';

    /* Theme toggle */
    var themeBtn = document.getElementById("theme-btn");
    var paintTheme = function () {
      var t = document.documentElement.getAttribute("data-theme");
      themeBtn.innerHTML = window.svg(t === "dark" ? window.UI_ICONS.sun : window.UI_ICONS.moon);
      themeBtn.setAttribute("aria-label", t === "dark" ? "Switch to light theme" : "Switch to dark theme");
    };
    themeBtn.addEventListener("click", function () {
      var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try { localStorage.setItem("cnk-theme", next); } catch (e) {}
      paintTheme();
    });
    paintTheme();

    /* ── Auth button logic ───────────────────────────────────── */
    var authBtn  = document.getElementById("cnk-auth-btn");
    var authDrop = document.getElementById("cnk-auth-dropdown");
    var authWrap = document.getElementById("cnk-auth-wrap");

    function esc(s) {
      return String(s)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;")
        .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }

    function initials(name) {
      var parts = String(name || "?").trim().split(/\s+/);
      return (parts[0][0] + (parts[1] ? parts[1][0] : "")).toUpperCase();
    }

    function renderSigned(user) {
      var m      = user.user_metadata || {};
      var avatar = m.avatar_url || m.picture || "";
      var name   = m.display_name || m.full_name || m.name || user.email || "User";
      var ini    = initials(name);

      authBtn.setAttribute("aria-label", name);
      if (avatar) {
        authBtn.innerHTML = '<img src="' + esc(avatar) + '" class="cnk-auth-avatar" alt="" loading="lazy">';
      } else {
        authBtn.innerHTML = '<span class="cnk-auth-initials">' + esc(ini) + '</span>';
      }
      authBtn.classList.add("signed-in");
    }

    function renderSigned_out() {
      authBtn.setAttribute("aria-label", "Sign in");
      authBtn.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg>';
      authBtn.classList.remove("signed-in");
      authDrop.hidden = true;
    }

    function buildDropdown(user) {
      var m    = user.user_metadata || {};
      var name = m.display_name || m.full_name || m.name || "User";
      var email= user.email || "";
      authDrop.innerHTML =
        '<div class="cnk-drop-head">' +
          '<div class="cnk-drop-name" id="cnk-drop-name-view">' + esc(name) + '</div>' +
          '<div class="cnk-drop-email">' + esc(email) + '</div>' +
        '</div>' +
        '<div class="cnk-drop-body">' +
          '<div class="cnk-drop-row" id="cnk-name-edit-wrap">' +
            '<span style="font-size:12px;color:var(--muted)">Display name</span>' +
            '<div style="display:flex;gap:6px;margin-top:4px">' +
              '<input class="cnk-drop-input" id="cnk-name-input" value="' + esc(name) + '" maxlength="40">' +
              '<button class="cnk-drop-btn" id="cnk-name-save" type="button">Save</button>' +
            '</div>' +
            '<div id="cnk-name-status" style="font-size:11px;min-height:14px;margin-top:2px"></div>' +
          '</div>' +
          '<hr class="cnk-drop-sep">' +
          '<button class="cnk-drop-btn danger" id="cnk-signout-btn" type="button">Sign out</button>' +
        '</div>';

      document.getElementById("cnk-name-save").addEventListener("click", function () {
        var inp = document.getElementById("cnk-name-input");
        var status = document.getElementById("cnk-name-status");
        var val = inp.value.trim();
        if (!val) return;
        status.textContent = "Saving…"; status.style.color = "var(--muted)";
        window.siteAuth.updateName(val).then(function (r) {
          if (r.error) {
            status.textContent = "Error"; status.style.color = "#e74c3c";
          } else {
            status.textContent = "Saved ✓"; status.style.color = "#2ecc71";
            var newName = val;
            document.getElementById("cnk-drop-name-view").textContent = newName;
            renderSigned(r.data.user || user);
            setTimeout(function () { status.textContent = ""; }, 2000);
          }
        });
      });

      document.getElementById("cnk-signout-btn").addEventListener("click", function () {
        authDrop.hidden = true;
        window.siteAuth.signOut();
      });
    }

    /* Toggle dropdown */
    authBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      var user = window.siteAuth && window.siteAuth.user;
      if (!user) {
        /* Not signed in — go to login page */
        try { localStorage.setItem("gwRedirect", window.location.href); } catch(err) {}
        window.location.href = root + "login";
        return;
      }
      if (authDrop.hidden) {
        buildDropdown(user);
        authDrop.hidden = false;
      } else {
        authDrop.hidden = true;
      }
    });

    /* Close dropdown on outside click */
    document.addEventListener("click", function (e) {
      if (!authWrap.contains(e.target)) authDrop.hidden = true;
    });

    /* Listen for auth state changes */
    window.addEventListener("cnk:auth", function (e) {
      var user = e.detail && e.detail.user;
      if (user) {
        renderSigned(user);
      } else {
        renderSigned_out();
      }
    });

    /* Load site-auth.js (skip if already loaded) */
    if (!window.siteAuth && !document.getElementById("cnk-site-auth-script")) {
      var sas = document.createElement("script");
      sas.id  = "cnk-site-auth-script";
      sas.src = root + "js/site-auth.js";
      document.head.appendChild(sas);
    } else if (window.siteAuth) {
      /* Already loaded (giveaway pages) — sync state now */
      window.siteAuthReady(function (user) {
        if (user) renderSigned(user); else renderSigned_out();
      });
    }
  }

  /* ── Footer ───────────────────────────────────────────────── */
  var footer = document.getElementById("site-footer");
  if (footer) {
    footer.innerHTML =
      '<div class="wrap foot"><div><div class="foot-brand"><img src="' + root + 'assets/logo.webp" alt="" width="28" height="28">ChaNaKu</div>' +
      "&copy; " + new Date().getFullYear() + " ChaNaKu. Text, passwords and images you use in the tools stay in your browser.</div>" +
      '<nav aria-label="Footer"><a href="' + root + 'index.html#tools">Tools</a><a href="' + root + 'games.html">Games</a><a href="' + root + 'socials.html">Socials</a><a href="' + root + 'partners.html">Partners</a><a href="' + root + 'about.html">About</a><a href="' + root + 'privacy.html">Privacy</a></nav></div>';
  }

  /* ── "More tools" / "More games" block ────────────────────── */
  var related = document.getElementById("related");
  if (related) {
    var cur = page, heading = "", items = [];
    if (inGames && window.GAMES) {
      /* Game pages suggest other games. Links are built from `root` so they
         resolve correctly no matter which folder the current page lives in. */
      heading = "More games";
      items = window.GAMES.filter(function (g) { return g.slug !== cur; }).slice(0, 3).map(function (g) {
        return { href: root + "games/" + g.slug + ".html", cls: "cat-game", icon: g.icon, name: g.name, desc: g.desc };
      });
    } else if (window.TOOLS) {
      heading = "More tools";
      var me = window.TOOLS.filter(function (t) { return t.slug === cur; })[0];
      var others = window.TOOLS.filter(function (t) { return t.slug !== cur; });
      others.sort(function (a, b) { return (b.cat === (me && me.cat)) - (a.cat === (me && me.cat)); });
      items = others.slice(0, 3).map(function (t) {
        return { href: root + "tools/" + t.slug + ".html", cls: "cat-" + t.cat, icon: t.icon, name: t.name, desc: t.desc };
      });
    }
    if (items.length) {
      related.innerHTML = "<h2>" + heading + "</h2><ul class=\"tool-grid\">" + items.map(function (it) {
        return '<li><a class="tool ' + it.cls + '" href="' + it.href + '"><span class="ico">' + window.svg(it.icon) + "</span><h3>" + it.name + "</h3><p>" + it.desc + "</p></a></li>";
      }).join("") + "</ul>";
    }
  }

  /* ── Helpers shared by tools ─────────────────────────────── */
  window.CNK = {
    $: function (id) { return document.getElementById(id); },
    status: function (el, msg, kind) { el.textContent = msg || ""; el.className = "status" + (kind ? " " + kind : ""); },
    copy: function (text, statusEl) {
      var done = function () { window.CNK.status(statusEl, "Copied to clipboard.", "ok"); };
      var fail = function () { window.CNK.status(statusEl, "Copy failed. Select the text and copy it manually.", "err"); };
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(done, fail);
      } else {
        var t = document.createElement("textarea");
        t.value = text; t.style.position = "fixed"; t.style.opacity = "0";
        document.body.appendChild(t); t.select();
        try { document.execCommand("copy") ? done() : fail(); } catch (e) { fail(); }
        document.body.removeChild(t);
      }
    },
    randInt: function (max) {
      var lim = Math.floor(4294967296 / max) * max, buf = new Uint32Array(1);
      do { crypto.getRandomValues(buf); } while (buf[0] >= lim);
      return buf[0] % max;
    },
    bytes: function (n) {
      if (n < 1024) return n + " B";
      if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
      return (n / 1048576).toFixed(2) + " MB";
    }
  };
})();
