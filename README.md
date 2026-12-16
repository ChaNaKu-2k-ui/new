# ChaNaKu

Free browser tools for creators and gamers. Plain HTML, CSS and JavaScript, so there is no build step.
Cloudflare Pages: build command empty, output directory `/`.

## සරලව edit කරන හැටි

| කරන්න ඕන දේ | edit කරන file එක |
|---|---|
| Menu එකේ links / footer | `js/layout.js` |
| Colours සහ fonts | `css/site.css` (උඩම `:root` කොටස) |
| Home page එකේ tools list එක | `js/tools-data.js` |
| Social links | `socials.html` |
| Partner / referral links | `partners.html` |

## අලුත් tool එකක් add කරන හැටි

1. `js/tools-data.js` එකට අලුත් line එකක් දාන්න (`slug`, `name`, `cat`, `desc`).
2. `tools/word-counter.html` copy කරලා `tools/<slug>.html` කරන්න. ඇතුළේ තියෙන tool එකේ HTML සහ අන්තිමේ `<script src="../js/tools/<slug>.js">` වෙනස් කරන්න. (Title, description, canonical, social tags, FAQ ඔක්කොම පස්සේ 5 වෙනි පියවරෙන් auto හැදෙනවා.)
3. `js/tools/<slug>.js` ලියන්න. `CNK.copy`, `CNK.status`, `CNK.randInt` වගේ helpers `js/layout.js` එකේ තියෙනවා.
4. `scripts/seo_data.py` එකේ `TOOLS` එකට අලුත් entry එකක් add කරන්න (`title`, `desc`, `features`, `about`, `steps`, `faq`). පරණ entry එකක් බලලා copy කරන්න.
5. `python3 scripts/seo.py apply` run කරන්න. (SEO section එක බලන්න.)

## අලුත් game එකක් add කරන හැටි

1. `js/games-data.js` එකට අලුත් line එකක් දාන්න (`slug`, `name`, `tag`, `desc`, `icon`).
2. `games/snake.html` copy කරලා `games/<slug>.html` කරන්න. Script path (`js/games/<slug>.js`) වෙනස් කරන්න. (Title, description, canonical, social tags auto හැදෙනවා.)
3. `js/games/<slug>.js` ලියන්න. Settings, full screen, sound සහ phone arrow buttons වලට `js/games/shell.js` (`window.CNKGame`) use කරන්න. ඒ script එක game script එකට කලින් `<script defer>` කරලා load කරන්න. Settings සහ best scores `localStorage` වල `cnk-<slug>-…` keys යටතේ තියාගන්න.
4. `scripts/seo_data.py` එකේ `GAMES` එකට entry එකක් add කරලා (`title`, `desc`, `genre`, `about`, `steps`, `faq`) `python3 scripts/seo.py apply` run කරන්න.

## SEO

සියලුම SEO text `scripts/seo_data.py` එකේ තියෙනවා. HTML files වල `<!-- seo:start -->…<!-- seo:end -->` සහ `<!-- seo:content -->…<!-- /seo:content -->` කොටස් **අතින් edit කරන්න එපා**: ඊළඟ run එකේදී ඒවා overwrite වෙනවා.

- `python3 scripts/seo.py apply`: හැම page එකකම title, description, canonical, Open Graph/Twitter tags, JSON-LD (Organization, WebSite, BreadcrumbList, WebApplication/VideoGame, FAQPage), tool/game page වල "How to use" + FAQ, `sitemap.xml` (lastmod git එකෙන්), `robots.txt`, `manifest.webmanifest`, `llms.txt` ආයෙත් හදනවා. ඊට පස්සේ `node scripts/prerender.js` සහ `node scripts/og-images.js` run කරනවා (Playwright + Chromium ඕන; නැත්නම් ඒ පියවර skip කරලා warning එකක් දෙනවා).
- `python3 scripts/seo.py check`: title/description දිග, duplicate, canonical, sitemap, JSON-LD, FAQ visible ද, `.html` internal links, broken links, noindex pages පරීක්ෂා කරනවා. Problem තියෙනවා නම් exit code 1.
- `node scripts/prerender.js`: Header, footer, "More tools" සහ tool/game grids JS නැතුව (Googlebot වගේ crawlers ට) HTML එකේම තියෙන්න ලියනවා. `js/layout.js`, `js/tools-data.js`, `js/games-data.js` වෙනස් කළොත් ආයෙත් run කරන්න (`--check` දැම්මොත් out-of-date ද කියලා විතරක් බලනවා).
- `node scripts/og-images.js`: `assets/og/<slug>.jpg` (1200x630) social share images හදනවා. `python3 scripts/make_icons.py`: `favicon.ico`, `assets/icon-192.png`, `assets/icon-512.png`.
- Internal links හැමතිස්සෙම `.html` නැති clean URL වලින් (`/tools/word-counter`) දාන්න. `.html` link එකක් Cloudflare redirect එකක් හරහා යනවා.
- Login / admin / giveaway account pages `noindex` (`seo_data.py` එකේ `NOINDEX` list එක) සහ `_headers` වල `X-Robots-Tag` තියෙනවා.
- Search Console: `https://chanaku.pages.dev/sitemap.xml` submit කරන්න (මේක ඔබ විසින්ම කරන්න ඕන).

## Cloudflare files

- `_headers`: security headers සහ caching. අලුත් external site එකකින් script/image load කරනවා නම් මෙතන CSP එකත් update කරන්න.
- `_redirects`: පරණ `/referrals` link එක `/partners` එකට යවනවා.
- `_headers` වල `/assets/*` cache එක දවස් 7යි (file names hash කරලා නැති නිසා). `README.md`, `scripts/*`, `*.sql` වලට noindex header එකක් තියෙනවා.
- `404.html`: Cloudflare Pages විසින් automatically පාවිච්චි කරනවා.

## Pages පස්සේ add වුණ දේ

- `privacy.html`: privacy සහ terms page එක (footer link එකත් එක්ක). අලුත් third-party service එකක් add කළොත් මේ page එකත් update කරන්න.
- `supabase-hardening.sql`: Supabase SQL Editor එකේ **ඔබ විසින්ම** run කරන්න ඕන optional file එකක් (`admin-setup.sql` එකට පස්සේ). banned user ට self-unban වෙන්න බැරි කරනවා, ban එක giveaway create/enter වලටත් enforce කරනවා, closed giveaway වලට entries වැටීම නවත්තනවා. Deploy එකෙන් auto run වෙන්නේ නැහැ.
- `_headers`: account / admin / giveaway-account pages වලට (ad networks නැති) tighter CSP එකක් තියෙනවා. ඒ pages වල අලුත් external script add කළොත් ඒ CSP එකත් update කරන්න.
- `js/site-auth.js`: signed-in session එකක් (හෝ auth redirect එකක්) නැති visitor ට Supabase SDK එක download කරන්නේ නැහැ.
- `build.sh`: දැන් කිසිම page එකක් `js/supabase.min.js` use කරන්නේ නැහැ (CDN use කරනවා). Cloudflare build command එක හිස් නම් මේ file එක අනවශ්‍යයි.

## Giveaway picker (offline + online)

- Wheel app එක (Entries / Game / Options tabs, winners log, Spin / Go buttons) `tools/giveaway-picker.html` සහ `tools/giveaway-live.html` දෙකටම **එකම markup එකකින්** එනවා. ඒක `scripts/giveaway_ui.py` එකෙන් `<!-- gw:app:start -->…<!-- gw:app:end -->` අතරට ලියනවා. අතින් edit කරන්න එපා: `python3 scripts/giveaway_ui.py` run කරන්න (`--check` දැම්මොත් out-of-date ද කියලා විතරක් බලනවා). Logic `js/tools/giveaway-picker.js` එකේ, style `css/giveaway-picker.css` එකේ.
- Online pages: `giveaway-create` (details: name, icon, prize, description, thank-you message; field builder, live preview, draft autosave, My giveaways), `giveaway-entry` (join page: rules, countdown, validation, success + share), `giveaway-live` (creator-only live wheel: QR / share link, CSV export, open/close, auto-close, details), `giveaway-manage` (stats, search, edit, delete). ඒවායේ style `css/giveaway-system.css` එකේ, shared helpers (`gwUtil`, `gwPack`/`gwUnpack`) `js/giveaway-supabase.js` එකේ, QR code එක `js/qr.js` (library නැතුව, offline) එකෙන්.
- අලුත් settings (emoji, prize, winners, end time, rules, thank-you, one-entry-per-device; create page එකෙන් අහන්නේ emoji, prize, thank-you විතරයි, ඉතිරි ඒවා default, `giveaway-manage` එකේ Edit details එකෙන් වෙනස් කරන්න පුළුවන්) database schema එක වෙනස් නොකර `giveaways.fields` jsonb array එකේ අන්තිමට `{type:'_settings', …}` element එකක් විදියට save වෙනවා. පරණ giveaways ඒ වගේම වැඩ කරනවා. End time සහ "one entry per device" client-side soft limits (join page එක හංගනවා, live/manage pages auto-close කරනවා); database එකෙන් enforce කරන්නේ නැහැ.
