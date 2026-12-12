#!/usr/bin/env node
/* Pre-renders the parts of each page that JavaScript normally draws (header, footer, "more tools",
   tool/game grids) straight into the HTML files, so search engines and no-JS visitors see real links,
   and the page does not jump when layout.js runs. The markup is captured from the live page, so it
   always matches what js/layout.js, js/home.js, js/games.js and js/tools-hub.js produce.

     node scripts/prerender.js           write the captured markup into the HTML files
     node scripts/prerender.js --check   only report pages whose pre-rendered markup is out of date

   Run it after changing js/layout.js, js/tools-data.js, js/games-data.js or the home/games/tools pages
   (python3 scripts/seo.py apply runs it for you). Needs Playwright with Chromium. */
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");

const ROOT = path.resolve(__dirname, "..");
const CHECK = process.argv.includes("--check");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webp": "image/webp",
  ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".json": "application/json", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json" };

/* element id -> regex that captures its opening tag, inner HTML and closing tag in the source file */
const TARGETS = {
  "site-header": /(<header id="site-header"[^>]*>)([\s\S]*?)(<\/header>)/,
  "site-footer": /(<footer id="site-footer"[^>]*>)([\s\S]*?)(<\/footer>)/,
  "related": /(<section id="related"[^>]*>)([\s\S]*?)(<\/section>)/,
  "tool-grid": /(<ul id="tool-grid"[^>]*>)([\s\S]*?)(<\/ul>)/,
  "chips": /(<div id="chips"[^>]*>)([\s\S]*?)(<\/div>)/,
  "game-grid": /(<ul id="game-grid"[^>]*>)([\s\S]*?)(<\/ul>)/,
  "tools-hub": /(<div id="tools-hub"[^>]*>)([\s\S]*?)(<\/div>\s*\n)/,
};

function walk(dir, out) {
  for (const f of fs.readdirSync(dir)) {
    if ([".git", "node_modules", "scripts"].includes(f)) continue;
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p, out); else if (f.endsWith(".html")) out.push(path.relative(ROOT, p));
  }
  return out;
}

const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split("?")[0]);
  const base = path.join(ROOT, u);
  for (const c of [base, base + ".html", path.join(base, "index.html")]) {
    try { if (fs.statSync(c).isFile()) { res.writeHead(200, { "Content-Type": MIME[path.extname(c)] || "application/octet-stream" }); return fs.createReadStream(c).pipe(res); } } catch (e) {}
  }
  res.writeHead(404); res.end("not found");
});

/* The year in the footer changes on 1 January; ignore it when comparing */
const norm = (s) => s.replace(/&copy; \d{4}/g, "&copy; YEAR");

(async () => {
  await new Promise((r) => server.listen(0, r));
  const port = server.address().port;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "en-US" });
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());   /* no ads, fonts or SDKs while capturing */
  /* sign-in-only pages go last so that a normal page of the same folder has already been captured */
  const guarded = /giveaway-(create|manage|live|entry|login)\.html$|admin\.html$/;
  const files = walk(ROOT, []).sort((a, b) => guarded.test(a) - guarded.test(b));
  const byDir = {};
  let changed = 0, stale = [];
  for (const rel of files) {
    let src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    if (!/id="site-header"/.test(src)) continue;
    const url = "http://127.0.0.1:" + port + "/" + (rel === "index.html" ? "" : rel.replace(/\.html$/, ""));
    const page = await ctx.newPage();
    /* Pages that need a sign-in redirect to /login; stop that so we capture the page's own header and footer */
    await page.route(/\/login(\?|$)/, (r) => (r.request().isNavigationRequest() && rel !== "login.html" ? r.abort() : r.continue()));
    await page.goto(url, { waitUntil: "load" });
    await page.waitForFunction(() => window.CNK, null, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(250);
    let got = await page.evaluate((ids) => {
      const o = {};
      ids.forEach((id) => { const e = document.getElementById(id); if (e) o[id] = e.innerHTML; });
      return o;
    }, Object.keys(TARGETS)).catch(() => ({}));
    await page.close();
    const dir = path.dirname(rel);
    if (got["site-header"] && got["site-header"].includes("nav-links")) {
      if (!byDir[dir]) byDir[dir] = { "site-header": got["site-header"], "site-footer": got["site-footer"] };
    } else {
      /* page redirected away (sign-in required): reuse the header/footer of a page in the same folder */
      const fb = byDir[dir];
      if (!fb) { console.log("skipped (could not render): " + rel); continue; }
      got = Object.assign({}, fb);
    }
    let out = src;
    for (const id of Object.keys(got)) {
      const re = TARGETS[id];
      if (!re.test(out)) continue;
      const inner = got[id].trim();
      out = out.replace(re, (m, a, old, z) => a + (inner ? "\n" + inner + "\n" : "") + z);
    }
    if (norm(out) !== norm(src)) {
      if (CHECK) stale.push(rel);
      else { fs.writeFileSync(path.join(ROOT, rel), out); changed++; }
    }
  }
  await browser.close(); server.close();
  if (CHECK) {
    if (stale.length) { console.log("pre-rendered markup is out of date in:\n  " + stale.join("\n  ") + "\nrun: node scripts/prerender.js"); process.exit(1); }
    console.log("pre-rendered markup is up to date"); return;
  }
  console.log("pre-rendered " + changed + " page(s)");
})();
