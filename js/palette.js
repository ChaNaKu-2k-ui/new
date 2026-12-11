/* Command palette: Ctrl/⌘+K (or the header search button) opens a quick finder for every tool, game and page.
   Loaded on demand by layout.js, so it costs nothing until it is used. */
(function () {
  if (window.CNK_PALETTE) return;
  var root = window.CNK_ROOT || "";
  var els = null, items = [], shown = [], sel = 0, lastFocus = null, gamesRequested = false;

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function recent() {
    try { var r = JSON.parse(localStorage.getItem("cnk-recent") || "[]"); return Array.isArray(r) ? r : []; } catch (e) { return []; }
  }

  function build() {
    var out = [];
    (window.TOOLS || []).forEach(function (t) {
      out.push({ id: "tool:" + t.slug, group: "Tools", name: t.name, desc: t.desc, tag: (window.CATEGORIES || {})[t.cat] || "Tool",
        href: root + "tools/" + t.slug + ".html", cls: "cat-" + t.cat, icon: t.icon });
    });
    (window.GAMES || []).forEach(function (g) {
      out.push({ id: "game:" + g.slug, group: "Games", name: g.name, desc: g.desc, tag: g.tag || "Game",
        href: root + "games/" + g.slug + ".html", cls: "cat-game", icon: g.icon });
    });
    var arrow = window.UI_ICONS ? window.UI_ICONS.arrow : "";
    [["Home", "Start page", "index.html"], ["All tools", "Browse every tool", "index.html#tools"], ["All games", "Play in your browser", "games.html"],
     ["Online giveaway", "Create a giveaway people can join", "tools/giveaway-create.html"], ["Socials", "YouTube, Discord, Telegram and more", "socials.html"],
     ["Partners", "Friends of the site", "partners.html"], ["About", "Who makes this and why", "about.html"],
     ["Privacy and terms", "What is (not) stored", "privacy.html"], ["Sign in", "Use your ChaNaKu account", "login"]]
      .forEach(function (p) { out.push({ id: "page:" + p[2], group: "Pages", name: p[0], desc: p[1], tag: "Page", href: root + p[2], cls: "", icon: arrow }); });
    return out;
  }

  /* Higher score = better match. Prefix > word start > substring > letters in order. */
  function score(it, q) {
    var name = it.name.toLowerCase(), hay = (it.name + " " + it.desc + " " + it.tag).toLowerCase(), total = 0;
    var parts = q.split(/\s+/).filter(Boolean);
    for (var i = 0; i < parts.length; i++) {
      var w = parts[i], sc = 0;
      if (name === w) sc = 100;
      else if (name.indexOf(w) === 0) sc = 80;
      else if (new RegExp("(^|[\\s\\-/])" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(name)) sc = 62;
      else if (name.indexOf(w) !== -1) sc = 48;
      else if (hay.indexOf(w) !== -1) sc = 24;
      else {
        var k = 0; for (var c = 0; c < name.length && k < w.length; c++) if (name[c] === w[k]) k++;
        if (k === w.length && w.length > 2) sc = 12; else return 0;
      }
      total += sc;
    }
    return total;
  }

  function listFor(q) {
    q = q.trim().toLowerCase();
    if (q) {
      return items.map(function (it) { return { it: it, s: score(it, q) }; })
        .filter(function (x) { return x.s > 0; })
        .sort(function (a, b) { return b.s - a.s; }).map(function (x) { return x.it; }).slice(0, 30);
    }
    var byId = {}; items.forEach(function (it) { byId[it.id] = it; });
    var rec = recent().map(function (k) { return byId[k]; }).filter(Boolean).slice(0, 4)
      .map(function (it) { var c = Object.assign({}, it); c.group = "Recent"; c.dupe = true; return c; });
    var recIds = {}; rec.forEach(function (r) { recIds[r.id] = 1; });
    return rec.concat(items.filter(function (it) { return it.group !== "Pages" || ["page:index.html", "page:games.html", "page:login"].indexOf(it.id) !== -1; }));
  }

  function render() {
    var q = els.input.value;
    shown = listFor(q);
    sel = Math.min(sel, Math.max(shown.length - 1, 0));
    if (!shown.length) {
      els.list.innerHTML = '<li class="pal-empty" role="presentation">Nothing matches “' + esc(q.trim()) + '”. Try a shorter word.</li>';
      els.input.removeAttribute("aria-activedescendant");
      return;
    }
    var html = "", lastGroup = "";
    shown.forEach(function (it, i) {
      var g = q.trim() ? "Results" : it.group;
      if (g !== lastGroup) { html += '<li class="pal-group" role="presentation">' + esc(g) + "</li>"; lastGroup = g; }
      html += '<li role="option" id="pal-o' + i + '" class="pal-item ' + it.cls + '" data-i="' + i + '" aria-selected="' + (i === sel) + '">' +
        '<span class="ico">' + (window.svg ? window.svg(it.icon) : "") + '</span><span class="pi-t"><b>' + esc(it.name) + "</b><small>" + esc(it.desc) + '</small></span><span class="pi-k">' + esc(it.tag) + "</span></li>";
    });
    els.list.innerHTML = html;
    els.input.setAttribute("aria-activedescendant", "pal-o" + sel);
  }

  function highlight() {
    var cur = els.list.querySelector('[aria-selected="true"]');
    if (cur) cur.setAttribute("aria-selected", "false");
    var next = els.list.querySelector('[data-i="' + sel + '"]');
    if (next) { next.setAttribute("aria-selected", "true"); next.scrollIntoView({ block: "nearest" }); els.input.setAttribute("aria-activedescendant", next.id); }
  }

  function go(i) {
    var it = shown[i]; if (!it) return;
    close(true);
    window.location.href = it.href;
  }

  function close(skipFocus) {
    if (!els) return;
    document.removeEventListener("keydown", onKey, true);
    els.back.remove(); els = null;
    document.documentElement.style.overflow = "";
    if (!skipFocus && lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
  }

  function onKey(e) {
    if (!els) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); if (shown.length) { sel = (sel + 1) % shown.length; highlight(); } }
    else if (e.key === "ArrowUp") { e.preventDefault(); if (shown.length) { sel = (sel - 1 + shown.length) % shown.length; highlight(); } }
    else if (e.key === "Enter") { e.preventDefault(); go(sel); }
    else if (e.key === "Tab") { e.preventDefault(); els.input.focus(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); close(); }
  }

  function open() {
    if (els) { els.input.focus(); return; }
    lastFocus = document.activeElement;
    if (!window.GAMES && !gamesRequested) {            /* tool pages do not load the games list; fetch it once */
      gamesRequested = true;
      var s = document.createElement("script");
      s.src = root + "js/games-data.js";
      s.onload = function () { items = build(); if (els) render(); };
      document.head.appendChild(s);
    }
    items = build();
    var back = document.createElement("div");
    back.className = "pal-back";
    back.innerHTML =
      '<div class="pal" role="dialog" aria-modal="true" aria-label="Search tools and games">' +
        '<div class="pal-top">' + (window.svg ? window.svg(window.UI_ICONS.search) : "") +
          '<input type="text" role="combobox" aria-expanded="true" aria-controls="pal-list" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="Search tools, games and pages…" aria-label="Search">' +
          '<kbd>Esc</kbd></div>' +
        '<ul class="pal-list" id="pal-list" role="listbox" aria-label="Results"></ul>' +
        '<div class="pal-foot"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>Esc</kbd> close</span></div>' +
      "</div>";
    document.body.appendChild(back);
    els = { back: back, input: back.querySelector("input"), list: back.querySelector("ul") };
    sel = 0; render();
    document.documentElement.style.overflow = "hidden";
    els.input.addEventListener("input", function () { sel = 0; render(); });
    els.list.addEventListener("click", function (e) { var li = e.target.closest("[data-i]"); if (li) go(+li.dataset.i); });
    els.list.addEventListener("pointermove", function (e) {
      var li = e.target.closest("[data-i]"); if (li && +li.dataset.i !== sel) { sel = +li.dataset.i; highlight(); }
    });
    back.addEventListener("mousedown", function (e) { if (e.target === back) close(); });
    document.addEventListener("keydown", onKey, true);
    els.input.focus();
  }

  window.CNK_PALETTE = { open: open, close: close };
})();
