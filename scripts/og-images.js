#!/usr/bin/env node
/* Draws the 1200x630 social-share image for every indexable page into assets/og/<slug>.jpg.
   Run through:  python3 scripts/seo.py apply   (or directly: node scripts/og-images.js [slug ...])
   Needs Playwright with Chromium. Text comes from scripts/seo_data.py via `seo.py pages-json`. */
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const COLORS = { text: "#58aef0", security: "#f5b53d", creator: "#f0806a", image: "#35c4b3", developer: "#a898f5", game: "#f27bb5" };
const only = process.argv.slice(2);

const pages = JSON.parse(execFileSync("python3", [path.join(__dirname, "seo.py"), "pages-json"], { cwd: ROOT }).toString())
  .filter((p) => !only.length || only.includes(p.og_slug));
const logo = "data:image/webp;base64," + fs.readFileSync(path.join(ROOT, "assets/logo.webp")).toString("base64");

function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

function html(p) {
  const color = COLORS[p.cat] || "#f5b53d";
  const len = p.og_title.length;
  const size = 96;  /* shrunk to fit two lines below */
  const icon = p.icon
    ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${p.icon}</svg>`
    : `<img src="${logo}" alt="">`;
  return `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;overflow:hidden;font-family:Inter,"Inter Display","DejaVu Sans",system-ui,sans-serif;color:#eef3fa;background:#0a0e14;position:relative}
.bg{position:absolute;inset:0;background:
 radial-gradient(700px 420px at 8% -6%,rgba(245,181,61,.26),transparent 70%),
 radial-gradient(640px 460px at 96% 14%,rgba(151,131,255,.30),transparent 70%),
 radial-gradient(760px 420px at 58% 112%,rgba(45,212,196,.20),transparent 70%)}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.045) 1px,transparent 1px);background-size:48px 48px;
 -webkit-mask-image:radial-gradient(ellipse at 50% 40%,#000 25%,transparent 78%);mask-image:radial-gradient(ellipse at 50% 40%,#000 25%,transparent 78%)}
.top{position:absolute;left:64px;right:64px;top:52px;display:flex;align-items:center;justify-content:space-between}
.brand{display:flex;align-items:center;gap:16px;font-weight:800;font-size:36px;letter-spacing:.01em}
.brand img{width:52px;height:52px;border-radius:13px}
.chip{display:flex;align-items:center;gap:10px;font-weight:600;font-size:24px;color:#cdd8e8;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);border-radius:999px;padding:9px 22px}
.chip i{width:12px;height:12px;border-radius:50%;background:${color};box-shadow:0 0 14px ${color}}
.main{position:absolute;left:64px;top:156px;width:700px}
h1{font-size:${size}px;line-height:1.04;font-weight:800;letter-spacing:-.02em;color:#fff;padding-bottom:6px}
.bar{width:84px;height:8px;border-radius:8px;background:${color};box-shadow:0 0 22px ${color}99;margin-bottom:26px}
p{margin-top:24px;font-size:29px;line-height:1.38;color:#a9b6c9;max-width:660px;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.art{position:absolute;right:76px;top:178px;width:300px;height:300px;border-radius:70px;display:grid;place-items:center;color:${color};
 background:linear-gradient(150deg,rgba(255,255,255,.10),rgba(255,255,255,.03));border:1px solid rgba(255,255,255,.18);
 box-shadow:0 0 0 14px rgba(255,255,255,.035),0 0 110px -10px ${color}88,inset 0 1px 0 rgba(255,255,255,.18)}
.art svg{width:150px;height:150px;filter:drop-shadow(0 0 22px ${color}aa)}
.art img{width:190px;height:190px;border-radius:44px}
.bot{position:absolute;left:64px;right:64px;bottom:48px;display:flex;align-items:center;justify-content:space-between;font-size:26px;color:#8d9bb0;font-weight:500}
.pill{color:#0a0e14;background:linear-gradient(120deg,#f5b53d,#ff8f5a);font-weight:700;border-radius:999px;padding:9px 24px}
</style><div class="bg"></div><div class="grid"></div>
<div class="top"><div class="brand"><img src="${logo}" alt="">ChaNaKu</div><div class="chip"><i></i>${esc(p.og_tag)}</div></div>
<div class="main"><div class="bar"></div><h1>${esc(p.og_title)}</h1><p>${esc(p.og_sub)}</p></div>
<div class="art">${icon}</div>
<div class="bot"><span>chanaku.pages.dev</span><span class="pill">Free &middot; No sign-up</span></div>`;
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  fs.mkdirSync(path.join(ROOT, "assets/og"), { recursive: true });
  for (const p of pages) {
    await page.setContent(html(p), { waitUntil: "load" });
    await page.evaluate(() => {   /* shrink the headline until it fits on two lines */
      const h = document.querySelector("h1");
      let size = 96;
      while (size > 50 && h.getBoundingClientRect().height > size * 1.04 * 2 + 8) { size -= 4; h.style.fontSize = size + "px"; }
    });
    await page.screenshot({ path: path.join(ROOT, "assets/og", p.og_slug + ".jpg"), type: "jpeg", quality: 86 });
  }
  await browser.close();
  console.log("social images: " + pages.length);
})();
