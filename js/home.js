(function () {
  var grid = document.getElementById("tool-grid");
  if (!grid || !window.TOOLS) return;
  var input = document.getElementById("tool-search");
  var chips = document.getElementById("chips");
  var empty = document.getElementById("empty");
  var active = "all";

  var catCount = {};
  window.TOOLS.forEach(function (t) { catCount[t.cat] = 1; });
  var chipHtml = '<button class="chip" type="button" data-cat="all" aria-pressed="true">All tools</button>';
  Object.keys(window.CATEGORIES).forEach(function (k) {
    if (catCount[k]) chipHtml += '<button class="chip" type="button" data-cat="' + k + '" aria-pressed="false" style="--dot:var(--c-' + k + ')"><i></i>' + window.CATEGORIES[k] + "</button>";
  });
  if (!chips.children.length) chips.innerHTML = chipHtml;

  function render() {
    var q = input.value.trim().toLowerCase();
    var shown = window.TOOLS.filter(function (t) {
      var hit = !q || (t.name + " " + t.desc + " " + window.CATEGORIES[t.cat]).toLowerCase().indexOf(q) !== -1;
      return hit && (active === "all" || t.cat === active);
    });
    grid.innerHTML = shown.map(function (t, i) {
      return '<li style="--i:' + i + '"><a class="tool cat-' + t.cat + '" href="/tools/' + t.slug + '"><span class="ico">' + window.svg(t.icon) + "</span><h3>" + t.name + "</h3><p>" + t.desc +
        '</p><span class="cat">' + window.CATEGORIES[t.cat] + " " + window.svg(window.UI_ICONS.arrow) + "</span></a></li>";
    }).join("");
    empty.hidden = shown.length > 0;
  }

  chips.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-cat]");
    if (!b) return;
    active = b.dataset.cat;
    Array.prototype.forEach.call(chips.children, function (c) { c.setAttribute("aria-pressed", String(c === b)); });
    render();
  });
  input.addEventListener("input", render);
  var q = new URLSearchParams(location.search).get("q");
  if (q) input.value = q;
  /* The full grid is pre-rendered into index.html (scripts/prerender.js); only redraw when a search is given or it is missing */
  if (q || grid.children.length !== window.TOOLS.length) render();
  /* Numbers count up once; people who prefer less motion just see the final value */
  var calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function countUp(el, to) {
    if (calm || !window.requestAnimationFrame || to < 2) { el.textContent = to; return; }
    var t0 = null;
    (function tick(t) {
      if (t0 === null) t0 = t;
      var k = Math.min((t - t0) / 700, 1);
      el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(tick);
    })(performance.now());
  }
  document.querySelectorAll("[data-count='tools']").forEach(function (el) { countUp(el, window.TOOLS.length); });
  document.querySelectorAll("[data-count='games']").forEach(function (el) { countUp(el, window.GAMES ? window.GAMES.length : 0); });

  /* Recently used tools and games (saved by layout.js on each tool/game page) */
  (function () {
    var wrap = document.getElementById("recent-wrap"), box = document.getElementById("recent-grid");
    if (!wrap || !box) return;
    var keys = [];
    try { keys = JSON.parse(localStorage.getItem("cnk-recent") || "[]"); } catch (e) {}
    if (!Array.isArray(keys)) return;
    var cards = keys.map(function (k) {
      var p = String(k).split(":"), kind = p[0], slug = p[1];
      var list = kind === "tool" ? window.TOOLS : kind === "game" ? window.GAMES : null;
      var it = list && list.filter(function (x) { return x.slug === slug; })[0];
      if (!it) return "";
      var cls = kind === "tool" ? "cat-" + it.cat : "cat-game";
      var label = kind === "tool" ? window.CATEGORIES[it.cat] : (it.tag || "Game");
      return '<li><a class="tool ' + cls + '" href="' + (kind === "tool" ? "/tools/" : "/games/") + slug + '"><span class="ico">' + window.svg(it.icon) + "</span><h3>" + it.name + "</h3><p>" + it.desc +
        '</p><span class="cat">' + label + " " + window.svg(window.UI_ICONS.arrow) + "</span></a></li>";
    }).filter(Boolean).slice(0, 3);
    if (cards.length) { box.innerHTML = cards.join(""); wrap.hidden = false; }
  })();
  document.addEventListener("keydown", function (e) {
    var tag = (document.activeElement && document.activeElement.tagName) || "";
    if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(tag)) { e.preventDefault(); input.focus(); input.select(); }
  });
})();
