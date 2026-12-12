/* Tools hub (/tools): one section per category. Also pre-rendered by scripts/prerender.js. */
(function () {
  var box = document.getElementById("tools-hub");
  if (!box || !window.TOOLS || !window.CATEGORIES || !window.svg) return;
  var heads = { text: "Text tools", security: "Security tools", creator: "Tools for creators", image: "Image and AI tools", developer: "Developer tools" };
  var html = "", n = 0;
  Object.keys(window.CATEGORIES).forEach(function (cat) {
    var list = window.TOOLS.filter(function (t) { return t.cat === cat; });
    if (!list.length) return;
    html += '<section class="hub-cat" aria-labelledby="hub-' + cat + '"><h2 id="hub-' + cat + '">' + (heads[cat] || window.CATEGORIES[cat]) + '</h2><ul class="tool-grid">' +
      list.map(function (t) {
        return '<li style="--i:' + (n++) + '"><a class="tool cat-' + t.cat + '" href="/tools/' + t.slug + '"><span class="ico">' + window.svg(t.icon) + "</span><h3>" + t.name + "</h3><p>" + t.desc +
          '</p><span class="cat">' + window.CATEGORIES[t.cat] + " " + window.svg(window.UI_ICONS.arrow) + "</span></a></li>";
      }).join("") + "</ul></section>";
  });
  if (box.children.length !== Object.keys(window.CATEGORIES).length) box.innerHTML = html;
})();
