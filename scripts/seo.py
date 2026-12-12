#!/usr/bin/env python3
"""ChaNaKu SEO tool.

    python3 scripts/seo.py apply     rewrite every page's SEO <head> block and how-to/FAQ copy,
                                     regenerate sitemap.xml, robots.txt, manifest, llms.txt and
                                     (if Playwright is available) the pre-rendered header, footer
                                     and grids and the social-share images
    python3 scripts/seo.py check     validate everything (titles, descriptions, canonicals, sitemap,
                                     JSON-LD, links, duplicates) and exit 1 on any problem

All wording lives in scripts/seo_data.py. Tool and game names come from js/tools-data.js and
js/games-data.js, so adding a tool there + an entry in seo_data.py is all that is needed.
"""
import html
import json
import os
import re
import subprocess
import sys
import datetime

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import seo_data as D  # noqa: E402

SITE = D.SITE
OG_W, OG_H = 1200, 630
ROBOTS_INDEX = "index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1"


# ----------------------------------------------------------------------------- helpers
def read(path):
    with open(os.path.join(ROOT, path), encoding="utf-8") as f:
        return f.read()


def write(path, text):
    full = os.path.join(ROOT, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    old = None
    if os.path.exists(full):
        with open(full, encoding="utf-8") as f:
            old = f.read()
    if old != text:
        with open(full, "w", encoding="utf-8", newline="\n") as f:
            f.write(text)
        return True
    return False


def attr(s):
    return html.escape(s, quote=True)


def txt(s):
    return html.escape(s, quote=False)


def load_lists():
    """Read window.TOOLS / CATEGORIES / GAMES from the JS data files."""
    js = (
        "const vm=require('vm'),fs=require('fs');const w={};"
        "for(const f of ['js/tools-data.js','js/games-data.js'])"
        "vm.runInNewContext(fs.readFileSync(f,'utf8'),{window:w});"
        "console.log(JSON.stringify({tools:w.TOOLS,cats:w.CATEGORIES,games:w.GAMES}))"
    )
    out = subprocess.check_output(["node", "-e", js], cwd=ROOT)
    return json.loads(out)


def lastmod(*files):
    """Newest date of the given files: today if uncommitted, else the last commit date."""
    best = ""
    for f in files:
        if not os.path.exists(os.path.join(ROOT, f)):
            continue
        dirty = subprocess.run(["git", "diff", "--quiet", "HEAD", "--", f], cwd=ROOT).returncode != 0
        untracked = subprocess.run(["git", "ls-files", "--error-unmatch", f], cwd=ROOT,
                                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode != 0
        if dirty or untracked:
            d = datetime.date.today().isoformat()
        else:
            r = subprocess.run(["git", "log", "-1", "--format=%cs", "--", f], cwd=ROOT, capture_output=True, text=True)
            d = r.stdout.strip() or datetime.date.today().isoformat()
        best = max(best, d)
    return best


def url_for(path):
    return SITE + ("/" if path == "/" else path)


def lower_first(name):
    first = name.split(" ")[0]
    if any(c.isdigit() for c in first) or any(c.isupper() for c in first[1:]) or first.isupper():
        return name
    return name[0].lower() + name[1:]


def svg(inner):
    return ("<svg class='' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' "
            "stroke-linejoin='round' aria-hidden='true'>" + inner + "</svg>")


# ----------------------------------------------------------------------------- page model
def build_pages():
    L = load_lists()
    tools = {t["slug"]: t for t in L["tools"]}
    games = {g["slug"]: g for g in L["games"]}
    pages = []  # dicts: path, file, title, desc, kind, name, crumbs, og, ...

    for path, p in D.PAGES.items():
        pages.append(dict(p, path=path, name=p.get("crumb") or D.NAME, og_slug={"/": "home"}.get(path, path.strip("/"))))

    for slug, t in tools.items():
        x = D.TOOLS.get(slug)
        if not x:
            raise SystemExit("seo_data.py has no entry for tool '%s'" % slug)
        pages.append(dict(x, path="/tools/" + slug, file="tools/%s.html" % slug, kind="tool", name=t["name"],
                          short=t["desc"], cat=t["cat"], icon=t["icon"], cat_name=L["cats"][t["cat"]],
                          og_slug=slug, og_title=t["name"], og_sub=t["desc"], og_tag=L["cats"][t["cat"]],
                          js="js/tools/%s.js" % slug))
    for slug, g in games.items():
        x = D.GAMES.get(slug)
        if not x:
            raise SystemExit("seo_data.py has no entry for game '%s'" % slug)
        gname = x.get("name", g["name"])
        pages.append(dict(x, path="/games/" + slug, file="games/%s.html" % slug, kind="game", name=gname,
                          short=g["desc"], cat="game", icon=g["icon"], cat_name=g.get("tag", "Games"),
                          og_slug=slug, og_title=gname, og_sub=g["desc"], og_tag="Games",
                          js="js/games/%s.js" % slug))
    return pages, L


# ----------------------------------------------------------------------------- JSON-LD
def jsonld(page, pages, L):
    url = url_for(page["path"])
    org_id, site_id = SITE + "/#org", SITE + "/#website"
    og = "%s/assets/og/%s.jpg" % (SITE, page["og_slug"])
    mod = lastmod(page["file"], page.get("js", page["file"]))

    graph = [
        {"@type": "Organization", "@id": org_id, "name": D.NAME, "url": SITE + "/",
         "logo": {"@type": "ImageObject", "url": SITE + "/assets/icon-512.png", "width": 512, "height": 512},
         "sameAs": D.SOCIALS},
        {"@type": "WebSite", "@id": site_id, "url": SITE + "/", "name": D.NAME, "inLanguage": "en",
         "description": D.PAGES["/"]["desc"], "publisher": {"@id": org_id},
         "potentialAction": {"@type": "SearchAction",
                             "target": {"@type": "EntryPoint", "urlTemplate": SITE + "/?q={search_term_string}"},
                             "query-input": "required name=search_term_string"}},
    ]
    kind = page["kind"]
    wp_type = {"hub": "CollectionPage", "about": "AboutPage"}.get(kind, "WebPage")
    wp = {"@type": wp_type, "@id": url + "#webpage", "url": url, "name": page["title"], "description": page["desc"],
          "inLanguage": "en", "isPartOf": {"@id": site_id}, "dateModified": mod,
          "primaryImageOfPage": {"@type": "ImageObject", "url": og, "width": OG_W, "height": OG_H}}

    # breadcrumbs
    crumbs = [("Home", SITE + "/")]
    if kind == "tool":
        crumbs.append(("Tools", SITE + "/tools"))
    elif kind == "game":
        crumbs.append(("Games", SITE + "/games"))
    if page["path"] != "/":
        crumbs.append((page["name"], url))
    if len(crumbs) > 1:
        graph.append({"@type": "BreadcrumbList", "@id": url + "#breadcrumb",
                      "itemListElement": [{"@type": "ListItem", "position": i + 1, "name": n, "item": u}
                                          for i, (n, u) in enumerate(crumbs)]})
        wp["breadcrumb"] = {"@id": url + "#breadcrumb"}

    if kind == "tool":
        cat_app = {"text": "UtilitiesApplication", "security": "SecurityApplication", "creator": "MultimediaApplication",
                   "image": "MultimediaApplication", "developer": "DeveloperApplication"}[page["cat"]]
        graph.append({"@type": "WebApplication", "@id": url + "#app", "name": page["name"], "url": url,
                      "description": page["short"], "applicationCategory": cat_app, "operatingSystem": "Any",
                      "browserRequirements": "Requires JavaScript", "isAccessibleForFree": True, "inLanguage": "en",
                      "featureList": page["features"], "image": og,
                      "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
                      "publisher": {"@id": org_id}, "mainEntityOfPage": {"@id": url + "#webpage"}})
        wp["mainEntity"] = {"@id": url + "#app"}
    elif kind == "game":
        graph.append({"@type": "VideoGame", "@id": url + "#game", "name": page["name"], "url": url,
                      "description": page["short"], "genre": page["genre"], "gamePlatform": "Web browser",
                      "applicationCategory": "Game", "operatingSystem": "Any", "playMode": "SinglePlayer",
                      "isAccessibleForFree": True, "inLanguage": "en", "image": og,
                      "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
                      "publisher": {"@id": org_id}, "mainEntityOfPage": {"@id": url + "#webpage"}})
        wp["mainEntity"] = {"@id": url + "#game"}
    elif kind == "about":
        wp["mainEntity"] = {"@id": org_id}
    elif kind == "home":
        items = [("tools/" + t["slug"], t["name"]) for t in L["tools"]] + [("games/" + g["slug"], g["name"]) for g in L["games"]]
        graph.append({"@type": "ItemList", "@id": url + "#list", "name": "ChaNaKu tools and games",
                      "numberOfItems": len(items),
                      "itemListElement": [{"@type": "ListItem", "position": i + 1, "name": n, "url": "%s/%s" % (SITE, u)}
                                          for i, (u, n) in enumerate(items)]})
        wp["mainEntity"] = {"@id": url + "#list"}
    elif page["path"] == "/tools" or page["path"] == "/games":
        src = L["tools"] if page["path"] == "/tools" else L["games"]
        pre = page["path"]
        graph.append({"@type": "ItemList", "@id": url + "#list", "name": page["name"],
                      "numberOfItems": len(src),
                      "itemListElement": [{"@type": "ListItem", "position": i + 1, "name": s["name"],
                                           "url": "%s%s/%s" % (SITE, pre, s["slug"])} for i, s in enumerate(src)]})
        wp["mainEntity"] = {"@id": url + "#list"}
    graph.insert(2, wp)

    faq = faq_for(page)
    if faq:
        graph.append({"@type": "FAQPage", "@id": url + "#faq",
                      "mainEntity": [{"@type": "Question", "name": q,
                                      "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faq]})
    return json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False, separators=(",", ":"))


def faq_for(page):
    if page["kind"] in ("tool", "game"):
        return page["faq"]
    return {"/": D.HOME_FAQ, "/tools": D.TOOLS_HUB_FAQ, "/games": D.GAMES_HUB_FAQ}.get(page["path"])


# ----------------------------------------------------------------------------- <head> block
STRIP = [
    r"<title>.*?</title>\s*",
    r"<meta\s+name=\"description\"[^>]*>\s*",
    r"<meta\s+name=\"robots\"[^>]*>\s*",
    r"<meta\s+name=\"theme-color\"[^>]*>\s*",
    r"<meta\s+name=\"(?:application-name|apple-mobile-web-app-title)\"[^>]*>\s*",
    r"<link\s+rel=\"canonical\"[^>]*>\s*",
    r"<meta\s+property=\"og:[^\"]*\"[^>]*>\s*",
    r"<meta\s+name=\"twitter:[^\"]*\"[^>]*>\s*",
    r"<link\s+rel=\"(?:icon|apple-touch-icon|manifest)\"[^>]*>\s*",
    r"<script\s+type=\"application/ld\+json\">.*?</script>\s*",
    r"<!-- seo:start -->.*?<!-- seo:end -->\s*",
]
ICONS = (
    '<link rel="icon" href="/favicon.ico" sizes="48x48">\n'
    '<link rel="icon" type="image/png" href="/assets/icon-192.png" sizes="192x192">\n'
    '<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">\n'
    '<link rel="manifest" href="/manifest.webmanifest">\n'
    '<meta name="application-name" content="ChaNaKu">\n'
    '<meta name="apple-mobile-web-app-title" content="ChaNaKu">\n'
    '<meta name="theme-color" content="#0a0e14">\n'
)


def head_block(page, pages, L, existing_title=None):
    if page.get("noindex"):
        return ("<!-- seo:start -->\n<title>%s</title>\n<meta name=\"robots\" content=\"noindex,nofollow\">\n%s<!-- seo:end -->\n"
                % (txt(existing_title or D.NAME), ICONS))
    url = url_for(page["path"])
    og = "%s/assets/og/%s.jpg" % (SITE, page["og_slug"])
    alt = "%s on ChaNaKu: %s" % (page["name"], page["og_sub"] if "og_sub" in page else page["desc"])
    alt = alt[:200]
    b = []
    b.append("<!-- seo:start -->")
    b.append("<title>%s</title>" % txt(page["title"]))
    b.append('<meta name="description" content="%s">' % attr(page["desc"]))
    b.append('<meta name="robots" content="%s">' % ROBOTS_INDEX)
    b.append('<link rel="canonical" href="%s">' % attr(url))
    b.append('<meta property="og:type" content="website">')
    b.append('<meta property="og:site_name" content="ChaNaKu">')
    b.append('<meta property="og:locale" content="en_US">')
    b.append('<meta property="og:title" content="%s">' % attr(page["title"]))
    b.append('<meta property="og:description" content="%s">' % attr(page["desc"]))
    b.append('<meta property="og:url" content="%s">' % attr(url))
    b.append('<meta property="og:image" content="%s">' % attr(og))
    b.append('<meta property="og:image:type" content="image/jpeg">')
    b.append('<meta property="og:image:width" content="%d">' % OG_W)
    b.append('<meta property="og:image:height" content="%d">' % OG_H)
    b.append('<meta property="og:image:alt" content="%s">' % attr(alt))
    b.append('<meta name="twitter:card" content="summary_large_image">')
    b.append('<meta name="twitter:title" content="%s">' % attr(page["title"]))
    b.append('<meta name="twitter:description" content="%s">' % attr(page["desc"]))
    b.append('<meta name="twitter:image" content="%s">' % attr(og))
    b.append('<meta name="twitter:image:alt" content="%s">' % attr(alt))
    b.append(ICONS.rstrip("\n"))
    b.append('<script type="application/ld+json">%s</script>' % jsonld(page, pages, L))
    b.append("<!-- seo:end -->\n")
    return "\n".join(b)


def apply_head(src, block):
    for pat in STRIP:
        src = re.sub(pat, "", src, flags=re.S | re.I)
    m = re.search(r"<meta\s+name=\"viewport\"[^>]*>\n?", src, re.I)
    if not m:
        raise ValueError("page has no viewport meta")
    return src[: m.end()] + ("" if src[m.end() - 1] == "\n" else "\n") + block + src[m.end():]


# ----------------------------------------------------------------------------- visible copy
def faq_html(items):
    out = ['<h2 id="seo-faq-h">Frequently asked questions</h2>', '<div class="faq">']
    for q, a in items:
        out.append('<div class="faq-item"><h3>%s</h3><p>%s</p></div>' % (txt(q), txt(a)))
    out.append("</div>")
    return "\n".join(out)


def content_block(page):
    k = page["kind"]
    out = ["<!-- seo:content -->"]
    if k in ("tool", "game"):
        n = page["name"]
        verb = "play" if k == "game" else "use"
        out.append('<section class="seo-copy" aria-labelledby="seo-how-h">')
        out.append('<h2 id="seo-how-h">How to %s %s</h2>' % (verb, txt(lower_first(n) if k == "tool" else n)))
        out.append("<ol>" + "".join("<li>%s</li>" % txt(s) for s in page["steps"]) + "</ol>")
        out.append("<h2>About %s</h2>" % txt(lower_first(n) if k == "tool" else n))
        out.extend("<p>%s</p>" % txt(p) for p in page["about"])
        out.append(faq_html(page["faq"]))
        out.append("</section>")
    elif k == "home":
        out.append('<section class="wrap section seo-copy" aria-labelledby="seo-about-h">')
        out.append('<h2 id="seo-about-h">Free online tools and browser games</h2>')
        out.extend("<p>%s</p>" % p for p in D.HOME_COPY)  # contains links, already HTML
        out.append(faq_html(D.HOME_FAQ))
        out.append("</section>")
    elif page["path"] == "/tools":
        out.append('<section class="seo-copy" aria-labelledby="seo-faq-h">')
        out.append(faq_html(D.TOOLS_HUB_FAQ))
        out.append("</section>")
    elif page["path"] == "/games":
        out.append('<section class="seo-copy" aria-labelledby="seo-faq-h">')
        out.extend("<p>%s</p>" % txt(p) for p in D.GAMES_HUB_COPY)
        out.append(faq_html(D.GAMES_HUB_FAQ))
        out.append("</section>")
    else:
        return None
    out.append("<!-- /seo:content -->\n")
    return "\n".join(out)


def apply_content(src, block, page):
    src = re.sub(r"<!-- seo:content -->.*?<!-- /seo:content -->\n?", "", src, flags=re.S)
    if block is None:
        return src
    k = page["kind"]
    if k in ("tool", "game"):
        anchor = '<section id="related"'
    elif k == "home":
        anchor = '<section class="wrap section" aria-labelledby="follow-h">'
    else:
        anchor = "</main>"
    i = src.find(anchor)
    if i < 0:
        raise ValueError("no anchor %r in %s" % (anchor, page["file"]))
    return src[:i] + block + src[i:]


# ----------------------------------------------------------------------------- tools hub page
HUB_TEMPLATE = """<!DOCTYPE html>
<html lang="en">
<head>
{ADS}<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600&family=Barlow+Condensed:wght@700;800&display=swap">
<link rel="stylesheet" href="css/site.css">
<script src="js/theme.js"></script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header id="site-header"></header>
<main id="main" class="wrap">
<div class="page-head cat-creator">
  <h1>Free online tools</h1>
  <p class="lede">Text, security, creator, image and developer tools that run in your browser. No sign-up, nothing to install.</p>
</div>
<p class="note prose">{COPY}</p>
<div id="tools-hub" class="hub"></div>
</main>
<footer id="site-footer"></footer>
<script src="js/tools-data.js"></script>
<script src="js/games-data.js"></script>
<script src="js/layout.js" data-root="" defer></script>
<script src="js/tools-hub.js" defer></script>
</body>
</html>
"""


def ensure_tools_page():
    if os.path.exists(os.path.join(ROOT, "tools.html")):
        return
    src = read("games.html")
    m = re.search(r"<head>\n(.*?)<meta charset", src, re.S)
    ads = m.group(1) if m else ""
    write("tools.html", HUB_TEMPLATE.replace("{ADS}", ads).replace("{COPY}", txt(D.TOOLS_HUB_COPY[0])))


# ----------------------------------------------------------------------------- sitemap & friends
def sitemap(pages):
    rows = []
    for p in sorted([p for p in pages if not p.get("noindex")], key=lambda p: (p["path"] != "/", p["path"])):
        files = [p["file"]] + ([p["js"]] if p.get("js") else [])
        rows.append("  <url><loc>%s</loc><lastmod>%s</lastmod></url>" % (url_for(p["path"]), lastmod(*files)))
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
            + "\n".join(rows) + "\n</urlset>\n")


def robots():
    return ("User-agent: *\nAllow: /\n\n"
            "# Private account pages are kept out of search with a noindex header (see _headers).\n"
            "Sitemap: %s/sitemap.xml\n" % SITE)


def manifest(pages, L):
    icons = [
        {"src": "/assets/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any"},
        {"src": "/assets/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any"},
        {"src": "/assets/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"},
    ]
    def sc(name, path, short=None):
        d = {"name": name, "url": path}
        if short:
            d["short_name"] = short
        return d
    return json.dumps({
        "id": "/", "name": "ChaNaKu: free tools and games", "short_name": "ChaNaKu",
        "description": D.PAGES["/"]["desc"], "start_url": "/", "scope": "/", "display": "standalone",
        "background_color": "#0a0e14", "theme_color": "#0a0e14", "lang": "en", "dir": "ltr",
        "categories": ["utilities", "productivity", "games"], "icons": icons,
        "shortcuts": [sc("All tools", "/tools"), sc("Games", "/games"), sc("Giveaway picker", "/tools/giveaway-picker", "Giveaway"),
                      sc("Password generator", "/tools/password-generator", "Passwords")],
    }, indent=2) + "\n"


def llms(pages, L):
    out = ["# ChaNaKu", "", "> %s" % D.PAGES["/"]["desc"], "",
           "ChaNaKu is a set of free browser tools and games for creators, gamers and developers. "
           "Most tools run entirely in the browser, so text, passwords and images are not uploaded. No sign-up is needed.", "",
           "## Tools", ""]
    for t in L["tools"]:
        out.append("- [%s](%s/tools/%s): %s" % (t["name"], SITE, t["slug"], t["desc"]))
    out += ["", "## Games", ""]
    for g in L["games"]:
        out.append("- [%s](%s/games/%s): %s" % (g["name"], SITE, g["slug"], g["desc"]))
    out += ["", "## Site", "", "- [All tools](%s/tools)" % SITE, "- [All games](%s/games)" % SITE,
            "- [About](%s/about)" % SITE, "- [Socials](%s/socials)" % SITE, "- [Privacy and terms](%s/privacy)" % SITE, ""]
    return "\n".join(out)


# ----------------------------------------------------------------------------- commands
def all_html():
    out = []
    for base, _, files in os.walk(ROOT):
        if any(x in base for x in ("/.git", "/node_modules", "/scripts")):
            continue
        for f in files:
            if f.endswith(".html"):
                out.append(os.path.relpath(os.path.join(base, f), ROOT))
    return sorted(out)


def apply():
    ensure_tools_page()
    pages, L = build_pages()
    changed = []
    byfile = {p["file"]: p for p in pages}
    for f in all_html():
        src = read(f)
        if f in D.NOINDEX:
            m = re.search(r"<title>(.*?)</title>", src, re.S)
            title = html.unescape(m.group(1)) if m else D.NAME
            if f == "404.html":
                title = "Page not found | ChaNaKu"
            new = apply_head(src, head_block({"noindex": True}, pages, L, title))
            new = apply_content(new, None, {"kind": "x"})
        elif f in byfile:
            p = byfile[f]
            new = apply_head(src, head_block(p, pages, L))
            new = apply_content(new, content_block(p), p)
        else:
            print("  (no SEO entry, skipped) %s" % f)
            continue
        if write(f, new):
            changed.append(f)
    # static support files
    for path, text in (("sitemap.xml", sitemap(pages)), ("robots.txt", robots()),
                       ("manifest.webmanifest", manifest(pages, L)), ("llms.txt", llms(pages, L))):
        if write(path, text):
            changed.append(path)
    print("updated %d file(s)" % len(changed))
    for f in changed:
        print("  " + f)
    for script in ("prerender.js", "og-images.js"):
        try:
            if run_node(script) != 0:
                print("WARNING: scripts/%s failed (is Playwright with Chromium installed?)" % script)
        except OSError as e:
            print("WARNING: could not run scripts/%s: %s" % (script, e))


def check():
    pages, L = build_pages()
    errs = []
    titles, descs = {}, {}
    sm = read("sitemap.xml")
    sm_urls = set(re.findall(r"<loc>(.*?)</loc>", sm))
    seen_urls = set()
    for p in pages:
        f = p["file"]
        if not os.path.exists(os.path.join(ROOT, f)):
            errs.append("%s: file missing" % f)
            continue
        src = read(f)
        url = url_for(p["path"])
        seen_urls.add(url)
        t = re.search(r"<title>(.*?)</title>", src, re.S)
        d = re.search(r'<meta name="description" content="(.*?)">', src, re.S)
        c = re.findall(r'<link rel="canonical" href="(.*?)">', src)
        title = html.unescape(t.group(1)) if t else ""
        desc = html.unescape(d.group(1)) if d else ""
        if not (25 <= len(title) <= 62):
            errs.append("%s: title length %d (%s)" % (f, len(title), title))
        if not (100 <= len(desc) <= 165):
            errs.append("%s: description length %d" % (f, len(desc)))
        if title in titles:
            errs.append("%s: duplicate title with %s" % (f, titles[title]))
        if desc in descs:
            errs.append("%s: duplicate description with %s" % (f, descs[desc]))
        titles[title], descs[desc] = f, f
        if c != [url]:
            errs.append("%s: canonical %s != %s" % (f, c, url))
        if url not in sm_urls:
            errs.append("%s: not in sitemap" % f)
        if len(re.findall(r"<h1[ >]", src)) != 1:
            errs.append("%s: expected exactly one <h1>" % f)
        if "noindex" in src.split("<!-- seo:end -->")[0] and p["path"] != "/404":
            errs.append("%s: indexable page contains noindex" % f)
        if not os.path.exists(os.path.join(ROOT, "assets/og/%s.jpg" % p["og_slug"])):
            errs.append("%s: missing social image assets/og/%s.jpg" % (f, p["og_slug"]))
        for m in re.finditer(r'<script type="application/ld\+json">(.*?)</script>', src, re.S):
            try:
                data = json.loads(m.group(1))
                ids = [n.get("@id") for n in data["@graph"] if "@id" in n]
                if len(ids) != len(set(ids)):
                    errs.append("%s: duplicate @id in JSON-LD" % f)
            except Exception as e:  # noqa: BLE001
                errs.append("%s: invalid JSON-LD (%s)" % (f, e))
        # visible FAQ must match the structured data
        fq = faq_for(p)
        if fq:
            for q, _ in fq:
                if "<h3>%s</h3>" % txt(q) not in src:
                    errs.append("%s: FAQ question not visible on page: %s" % (f, q))
    for u in sm_urls - seen_urls:
        errs.append("sitemap lists unknown page %s" % u)
    for f in D.NOINDEX:
        if os.path.exists(os.path.join(ROOT, f)):
            s = read(f)
            if 'content="noindex,nofollow"' not in s:
                errs.append("%s: missing robots noindex" % f)
            if 'rel="canonical"' in s:
                errs.append("%s: noindex page has a canonical" % f)
    # internal links should be clean URLs (a .html link costs a redirect on Cloudflare Pages)
    for f in all_html() + ["js/layout.js", "js/home.js", "js/games.js", "js/palette.js"]:
        s = read(f)
        for m in re.finditer(r"""(?:href|src)=["']([^"'#?]+\.html)(?:[#?][^"']*)?["']""", s):
            errs.append("%s: link to .html page: %s" % (f, m.group(1)))
    # internal hrefs must exist
    known = {"/"} | {p["path"] for p in pages} | {"/login", "/admin"} | {"/tools/" + x for x in
        ("giveaway-create", "giveaway-entry", "giveaway-live", "giveaway-manage", "giveaway-login")}
    for f in all_html():
        body = re.sub(r"<script.*?</script>", "", read(f), flags=re.S)
        for m in re.finditer(r'<a [^>]*href="(/[^"#?]*)', body):
            h = m.group(1)
            if h not in known and not os.path.exists(os.path.join(ROOT, h.lstrip("/"))):
                errs.append("%s: broken internal link %s" % (f, h))
    for f in ("robots.txt", "sitemap.xml", "manifest.webmanifest", "llms.txt", "favicon.ico",
              "assets/icon-192.png", "assets/icon-512.png"):
        if not os.path.exists(os.path.join(ROOT, f)):
            errs.append("missing %s" % f)
    if errs:
        print("SEO check: %d problem(s)" % len(errs))
        for e in errs:
            print("  - " + e)
        return 1
    print("SEO check OK: %d indexable pages, %d noindex pages" % (len(pages), len(D.NOINDEX)))
    return 0


def run_node(script, *args):
    r = subprocess.run(["node", os.path.join(HERE, script)] + list(args), cwd=ROOT)
    return r.returncode


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "apply":
        apply()
    elif cmd == "check":
        sys.exit(check())
    elif cmd == "pages-json":  # used by og-images.js
        pages, L = build_pages()
        print(json.dumps([{k: p.get(k) for k in ("og_slug", "og_title", "og_sub", "og_tag", "cat", "icon", "kind")} for p in pages]))
    else:
        print(__doc__)
        sys.exit(2)
