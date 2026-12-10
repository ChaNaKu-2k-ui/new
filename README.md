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
2. `tools/word-counter.html` copy කරලා `tools/<slug>.html` කරන්න. Title, description, canonical link, ඇතුළේ තියෙන tool එකේ HTML සහ අන්තිමේ `<script src="../js/tools/<slug>.js">` වෙනස් කරන්න.
3. `js/tools/<slug>.js` ලියන්න. `CNK.copy`, `CNK.status`, `CNK.randInt` වගේ helpers `js/layout.js` එකේ තියෙනවා.
4. `sitemap.xml` එකට URL එක (`.html` නැතුව) add කරන්න.

## අලුත් game එකක් add කරන හැටි

1. `js/games-data.js` එකට අලුත් line එකක් දාන්න (`slug`, `name`, `tag`, `desc`, `icon`).
2. `games/snake.html` copy කරලා `games/<slug>.html` කරන්න. Title, canonical link, script path (`js/games/<slug>.js`) වෙනස් කරන්න.
3. `js/games/<slug>.js` ලියන්න. Settings, full screen, sound සහ phone arrow buttons වලට `js/games/shell.js` (`window.CNKGame`) use කරන්න. ඒ script එක game script එකට කලින් `<script defer>` කරලා load කරන්න. Settings සහ best scores `localStorage` වල `cnk-<slug>-…` keys යටතේ තියාගන්න.
4. `sitemap.xml` එකට URL එක add කරන්න.

## Cloudflare files

- `_headers`: security headers සහ caching. අලුත් external site එකකින් script/image load කරනවා නම් මෙතන CSP එකත් update කරන්න.
- `_redirects`: පරණ `/referrals` link එක `/partners` එකට යවනවා.
- `404.html`: Cloudflare Pages විසින් automatically පාවිච්චි කරනවා.

## Pages පස්සේ add වුණ දේ

- `privacy.html`: privacy සහ terms page එක (footer link එකත් එක්ක). අලුත් third-party service එකක් add කළොත් මේ page එකත් update කරන්න.
- `supabase-hardening.sql`: Supabase SQL Editor එකේ **ඔබ විසින්ම** run කරන්න ඕන optional file එකක් (`admin-setup.sql` එකට පස්සේ). banned user ට self-unban වෙන්න බැරි කරනවා, ban එක giveaway create/enter වලටත් enforce කරනවා, closed giveaway වලට entries වැටීම නවත්තනවා. Deploy එකෙන් auto run වෙන්නේ නැහැ.
- `_headers`: account / admin / giveaway-account pages වලට (ad networks නැති) tighter CSP එකක් තියෙනවා. ඒ pages වල අලුත් external script add කළොත් ඒ CSP එකත් update කරන්න.
- `js/site-auth.js`: signed-in session එකක් (හෝ auth redirect එකක්) නැති visitor ට Supabase SDK එක download කරන්නේ නැහැ.
- `build.sh`: දැන් කිසිම page එකක් `js/supabase.min.js` use කරන්නේ නැහැ (CDN use කරනවා). Cloudflare build command එක හිස් නම් මේ file එක අනවශ්‍යයි.
