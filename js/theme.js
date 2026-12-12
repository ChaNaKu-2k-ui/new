/* Runs before the page paints so there is no flash. Dark is the default look; the visitor's choice is remembered. */
(function () {
  var t = "dark";
  try {
    var saved = localStorage.getItem("cnk-theme");
    if (saved === "light" || saved === "dark") t = saved;
  } catch (e) {}
  document.documentElement.setAttribute("data-theme", t);
})();

/* Keep the browser UI colour (mobile address bar) in step with the chosen theme. */
window.cnkThemeColor = function (t) {
  var m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute("content", t === "light" ? "#f3f6fb" : "#0a0e14");
};
document.addEventListener("DOMContentLoaded", function () { window.cnkThemeColor(document.documentElement.getAttribute("data-theme")); });
