#!/usr/bin/env python3
"""Regenerates the shared giveaway wheel markup in
   tools/giveaway-picker.html (offline picker) and tools/giveaway-live.html (live wheel).

   Both pages run the same js/tools/giveaway-picker.js, so they must contain the same
   element ids. Keeping the markup in one place stops them drifting apart.

   usage:  python3 scripts/giveaway_ui.py          (rewrite the pages)
           python3 scripts/giveaway_ui.py --check  (exit 1 if a page is out of date)
"""
import re, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

# ---- icons -------------------------------------------------------------------
ICONS = {
 'bolt': '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
 'expand': '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
 'shrink': '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
 'shuffle': '<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
 'reset': '<path d="M1 4v6h6"/><path d="M3.5 15a9 9 0 1 0 2.1-9.4L1 10"/>',
 'upload': '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
 'trash': '<path d="M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
 'copy': '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
 'download': '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
 'users': '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
 'sliders': '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
 'trophy': '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-1.97 1.64C7.15 19.02 6 20.24 6 22M14 14.66V17c0 .55.47.98 1.97 1.64C16.85 19.02 18 20.24 18 22M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
 'crown': '<path d="M2 19h20M3 7l4.5 5L12 4l4.5 8L21 7l-2 12H5L3 7z"/>',
 'target': '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
 'radio': '<circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49m11.31-2.82a10 10 0 0 1 0 14.14m-14.14 0a10 10 0 0 1 0-14.14"/>',
 'arrow': '<path d="M5 12h14M12 5l7 7-7 7"/>',
 'search': '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
 'x': '<path d="M18 6 6 18M6 6l12 12"/>',
 'link': '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
 'share': '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98"/>',
 'refresh': '<path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
 'lock': '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
 'eye': '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
 'stop': '<rect x="6" y="6" width="12" height="12" rx="2"/>',
 'qr': '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M20 20h.01M17 17v4"/>',
 'table': '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>',
 'info': '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
 'external': '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/>',
}
def ico(name, cls='i'):
    return ('<svg class="%s" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
            'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">%s</svg>' % (cls, ICONS[name]))

# ---- theme swatches (first colours of each wheel palette, see MOODS in giveaway-picker.js) ----
THEMES = [
 ('festive', 'Festive', ['#FF6B6B', '#FFD43B', '#51CF66', '#4DABF7']),
 ('cool',    'Cool',    ['#0EA5E9', '#818CF8', '#8B5CF6', '#2DD4BF']),
 ('pastel',  'Pastel',  ['#FFB3BA', '#FFFFBA', '#BAFFC9', '#BAE1FF']),
 ('fire',    'Fire',    ['#FF0000', '#FF6B00', '#FFA500', '#FFD700']),
 ('dark',    'Dark',    ['#4B0082', '#191970', '#006400', '#8B0000']),
 ('neon',    'Neon',    ['#FF00FF', '#00FFFF', '#ADFF2F', '#1E90FF']),
]
GAMES = [
 ('pubg',      'PUBG',      ['#4A5C3A', '#8B9A5A', '#C4A44F', '#5C4A2A']),
 ('coc',       'Clash',     ['#C41E3A', '#DAA520', '#4169E1', '#228B22']),
 ('minecraft', 'Minecraft', ['#5D9B1E', '#8B6914', '#62B3D1', '#FF6B2B']),
 ('amogus',    'Among Us',  ['#C51111', '#132ED2', '#F9F904', '#10802C']),
]
MODES = [
 ('classic',      'target', 'Classic',       'One winner per spin. Spin again for more.'),
 ('laststanding', 'crown',  'Last Standing', 'Eliminates a name each spin until one is left.'),
 ('topn',         'trophy', 'Top N',         'Draw several winners one after another.'),
]
def mode_btn_html(key, icon, title, sub, on):
    return ('<button class="gw-mode-btn" type="button" data-mode="%s" aria-pressed="%s"><span class="gw-mode-ico">%s</span>'
            '<span class="gw-mode-txt"><b>%s</b><small>%s</small></span></button>' % (key, 'true' if on else 'false', ico(icon), title, sub))

def theme_btn(key, label, cols):
    st = ';'.join('--c%d:%s' % (i + 1, c) for i, c in enumerate(cols))
    return ('<button class="gw-mood-btn gw-theme" type="button" data-mood="%s" aria-pressed="%s">'
            '<span class="gw-sw" style="%s"></span><span class="gw-theme-name">%s</span></button>'
            % (key, 'true' if key == 'festive' else 'false', st, label))

def build(live):
    L = live
    out = []
    a = out.append

    if not L:
        a('<div class="gw-banner" id="gw-db-banner" hidden>')
        a('  <span class="gw-banner-ico">%s</span>' % ico('info'))
        a('  <span class="gw-banner-text" id="gw-db-banner-text"></span>')
        a('  <button class="btn primary gw-banner-btn" type="button" id="gw-db-load-now">Load</button>')
        a('  <button class="btn gw-banner-btn" type="button" id="gw-db-dismiss">Dismiss</button>')
        a('</div>')

    a('<div class="gw-app%s" id="gw-app" data-theme="festive" data-mode="classic"%s>' % ('', ' data-live="1"' if L else ''))
    a('')
    a('  <!-- ── LEFT: wheel, controls, winners log ── -->')
    a('  <div class="gw-left">')
    a('    <div class="gw-wheel-frame">')
    a('      <canvas id="gw-canvas" aria-label="Spin wheel showing all participants" role="img"></canvas>')
    a('      <canvas id="gw-confetti" aria-hidden="true"></canvas>')
    a('      <div class="gw-winner-overlay" id="gw-winner-overlay" role="dialog" aria-live="polite" aria-label="Winner" hidden>')
    a('        <div class="gw-winner-card">')
    a('          <div class="gw-winner-label" id="gw-winner-label">&#127881; Winner!</div>')
    a('          <div id="gw-winner-photo-wrap"></div>')
    a('          <div class="gw-winner-name-big" id="gw-winner-name"></div>')
    a('          <div class="gw-winner-prize" id="gw-winner-prize" hidden></div>')
    a('          <div class="gw-winner-actions" id="gw-winner-actions">')
    a('            <button class="btn primary" type="button" id="gw-winner-next">Remove &amp; spin again</button>')
    a('            <button class="btn" type="button" id="gw-winner-keep">Keep &amp; spin again</button>')
    a('          </div>')
    if L:
        a('          <!-- Outside gw-winner-actions: the picker script rewrites that div\'s innerHTML -->')
        a('          <button class="glv-details-btn" type="button" id="glv-winner-details-btn" hidden>%s View entry details</button>' % ico('eye'))
    a('        </div>')
    a('      </div>')
    a('      <!-- Grand winner overlay (Last Standing final) -->')
    a('      <div class="gw-grand-overlay" id="gw-grand-overlay" role="dialog" aria-live="polite" aria-label="Grand winner" hidden>')
    a('        <div class="gw-grand-card">')
    a('          <div class="gw-grand-crown">&#128081;</div>')
    a('          <div class="gw-grand-label">Grand Winner!</div>')
    a('          <div id="gw-grand-photo-wrap"></div>')
    a('          <div class="gw-grand-name" id="gw-grand-name"></div>')
    a('          <div class="gw-grand-sub" id="gw-grand-sub"></div>')
    if L:
        a('          <button class="glv-details-btn" type="button" id="glv-grand-details-btn" hidden>%s View grand winner details</button>' % ico('eye'))
    a('          <button class="btn primary gw-grand-action" type="button" id="gw-grand-close">&#127881; New game</button>')
    a('        </div>')
    a('      </div>')
    a('    </div>')
    a('')
    a('    <button class="gw-gamechip" type="button" id="gw-gamechip" aria-haspopup="dialog" title="Change the mode and theme">')
    a('      <span class="gw-chip-sw" id="gw-chip-sw" aria-hidden="true"></span>')
    a('      <span class="gw-chip-txt"><span class="gw-chip-k">Game</span><b id="gw-chip-mode">Classic</b><i aria-hidden="true">&middot;</i><b id="gw-chip-theme">Festive</b></span>')
    a('      ' + ico('sliders'))
    a('    </button>')
    a('')
    a('    <div class="gw-wheel-bottom">')
    a('      <button class="btn primary gw-spin-btn" type="button" id="gw-spin" aria-keyshortcuts="Space">%s<span class="gw-spin-label">Spin</span></button>' % ico('bolt'))
    a('      <button class="btn gw-stop-btn" type="button" id="gw-stop" hidden>%s<span>Stop</span></button>' % ico('stop'))
    a('      <button class="btn gw-fs" type="button" id="gw-fs" aria-label="Full screen" title="Full screen (F)" aria-keyshortcuts="F">')
    a('        ' + ico('expand', 'i ico-expand').replace('aria-hidden="true"', 'aria-hidden="true"'))
    a('        ' + ico('shrink', 'i ico-shrink').replace('aria-hidden="true"', 'aria-hidden="true" hidden'))
    a('        <span class="fs-label">Full screen</span>')
    a('      </button>')
    a('      <div class="gw-round-badge" aria-live="polite"><span>Round <b id="gw-round">1</b></span><i class="gw-sep" aria-hidden="true"></i><span><b id="gw-left-count">0</b> left</span></div>')
    a('    </div>')
    a('')
    a('    <!-- Winners log: lives under the wheel so the settings column stays short -->')
    a('    <section class="gw-log-wrap" id="gw-log-wrap" aria-label="Winners" hidden>')
    a('      <div class="gw-log-head">')
    a('        <h2 class="gw-log-title">%s Winners <span class="gw-log-count" id="gw-log-count">0</span></h2>' % ico('trophy'))
    a('        <div class="gw-log-actions">')
    a('          <button class="gw-icon-btn" type="button" id="gw-copy-log" title="Copy winners" aria-label="Copy winners">%s</button>' % ico('copy'))
    a('          <button class="gw-icon-btn" type="button" id="gw-dl-log" title="Download winners (CSV)" aria-label="Download winners as CSV">%s</button>' % ico('download'))
    a('          <button class="gw-icon-btn" type="button" id="gw-clear-log" title="Clear winners" aria-label="Clear winners">%s</button>' % ico('trash'))
    a('        </div>')
    a('      </div>')
    a('      <div class="gw-log" id="gw-log"></div>')
    a('    </section>')
    a('  </div>')
    a('')
    a('  <!-- ── RIGHT: controls ── -->')
    a('  <div class="gw-right">')
    a('')
    if not L:
        a('    <!-- Online mode -->')
        a('    <div class="gw-live-cta">')
        a('      <span class="gw-live-ico">%s</span>' % ico('radio'))
        a('      <div class="gw-live-txt"><b>Online mode</b><span>Let people join with a link</span></div>')
        a('      <button class="gw-go" type="button" id="gw-online-btn" aria-label="Go live: create an online giveaway" title="Go live: create an online giveaway"><span>Go</span>%s</button>' % ico('arrow'))
        a('    </div>')
    else:
        a('    <!-- Entry link / live status -->')
        a('    <section class="glv-panel" aria-label="Entry link">')
        a('      <div class="glv-head">')
        a('        <span class="glv-live"><i class="glv-dot" id="glv-live-dot"></i><span id="glv-live-text">Live</span></span>')
        a('        <span class="glv-pill" id="glv-count-pill">0 joined</span>')
        a('      </div>')
        a('      <div class="glv-link-row">')
        a('        <div class="glv-link-box" id="glv-entry-link">loading…</div>')
        a('        <button class="btn primary glv-copy-btn" id="glv-copy-btn" type="button">%s<span>Copy</span></button>' % ico('copy'))
        a('      </div>')
        a('      <div class="glv-actions">')
        a('        <button class="gw-tbtn" type="button" id="glv-share-btn" hidden>%s Share</button>' % ico('share'))
        a('        <button class="gw-tbtn" type="button" id="glv-qr-btn">%s QR code</button>' % ico('qr'))
        a('        <a class="gw-tbtn" id="glv-entry-open" href="#" target="_blank" rel="noopener">%s Entry page</a>' % ico('external'))
        a('        <a class="gw-tbtn" id="glv-manage-link" href="#">%s Entries</a>' % ico('table'))
        a('      </div>')
        a('      <div class="glv-meta" id="glv-meta" hidden></div>')
        a('    </section>')
    a('')
    a('    <section class="gw-panel" aria-label="Wheel settings">')
    a('      <div class="gw-tabs" role="tablist" aria-label="Wheel panels">')
    a('        <button class="gw-tab" type="button" role="tab" id="gw-tab-entries" data-tab="entries" aria-controls="gw-pane-entries" aria-selected="true">%s<span>Entries</span><span class="gw-count-badge" id="gw-count">0</span></button>' % ico('users'))
    a('        <button class="gw-tab" type="button" role="tab" id="gw-tab-game" data-tab="game" aria-controls="gw-pane-game" aria-selected="false" tabindex="-1">%s<span>Game</span></button>' % ico('target'))
    a('        <button class="gw-tab" type="button" role="tab" id="gw-tab-options" data-tab="options" aria-controls="gw-pane-options" aria-selected="false" tabindex="-1">%s<span>Options</span></button>' % ico('sliders'))
    a('      </div>')
    a('')
    # ---- Entries pane
    a('      <div class="gw-pane" role="tabpanel" id="gw-pane-entries" data-pane="entries" aria-labelledby="gw-tab-entries" tabindex="0">')
    a('        <div class="gw-tools">')
    a('          <label class="gw-search" id="gw-search-wrap" hidden>%s<input type="search" id="gw-search" placeholder="Search names" aria-label="Search names" autocomplete="off"></label>' % ico('search'))
    a('          <div class="gw-tools-btns">')
    if L:
        a('            <button class="gw-tbtn glv-status-btn open" type="button" id="glv-status-btn" title="Entries open: click to close"><i class="glv-sdot"></i><span>Open</span></button>')
        a('            <button class="gw-tbtn" type="button" id="glv-refresh-btn" title="Refresh entries">%s<span>Refresh</span></button>' % ico('refresh'))
    a('            <button class="gw-tbtn" type="button" id="gw-shuffle" title="Shuffle order">%s<span>Shuffle</span></button>' % ico('shuffle'))
    a('            <button class="gw-tbtn" type="button" id="gw-reset-elim" title="Bring back eliminated">%s<span>Reset</span></button>' % ico('reset'))
    a('          </div>')
    a('        </div>')
    a('')
    a('        <div class="gw-entry-list" id="gw-entry-list">')
    a('          <div class="gw-empty" id="gw-empty">%s</div>' % (
        '<b>Waiting for people to join…</b><span>Entries appear here the moment someone uses your link.</span>' if L
        else '<b>No names yet</b><span>Paste a list below to fill the wheel.</span>'))
    a('        </div>')
    a('')
    if not L:
        a('        <div class="gw-add">')
        a('          <textarea id="gw-bulk" placeholder="Paste names here, separated by commas or new lines&#10;e.g. Kasun, Ayesha, Nimal, Sara" spellcheck="false" aria-label="Names to add"></textarea>')
        a('          <div class="gw-add-row">')
        a('            <button class="btn primary" type="button" id="gw-add-bulk">Add names</button>')
        a('            <button class="btn" type="button" id="gw-import" title="Import names from a .txt or .csv file">%s<span>Import</span></button>' % ico('upload'))
        a('            <button class="btn gw-danger" type="button" id="gw-clear-all">%s<span>Clear all</span></button>' % ico('trash'))
        a('            <input type="file" id="gw-import-file" accept=".txt,.csv,text/plain,text/csv" hidden>')
        a('          </div>')
        a('          <p class="gw-hint">Ctrl + Enter adds the names. Click a name to edit it, click the circle to add a photo.</p>')
        a('        </div>')
    else:
        a('        <!-- Kept (hidden) because the shared picker script looks these elements up -->')
        a('        <div class="gw-add" hidden aria-hidden="true">')
        a('          <textarea id="gw-bulk" tabindex="-1"></textarea>')
        a('          <button type="button" id="gw-add-bulk" tabindex="-1">Add names</button>')
        a('          <button type="button" id="gw-clear-all" tabindex="-1">Clear all</button>')
        a('        </div>')
        a('        <p class="gw-hint">Names arrive live from the entry link. Removing a name here only takes it off this wheel.</p>')
    a('      </div>')
    a('')
    # ---- Game pane
    a('      <div class="gw-pane" role="tabpanel" id="gw-pane-game" data-pane="game" aria-labelledby="gw-tab-game" tabindex="0" hidden>')
    a('        <div class="gw-group">')
    a('          <div class="gw-section-label">Mode</div>')
    a('          <div class="gw-modes" id="gw-modes" role="group" aria-label="Mode">')
    for k, ic, t, sub in MODES:
        a('            ' + mode_btn_html(k, ic, t, sub, k == 'classic'))
    a('          </div>')
    a('          <div class="gw-topn-row" id="gw-topn-row" hidden>')
    a('            <label for="gw-topn-count">Pick top</label>')
    a('            <input type="number" id="gw-topn-count" value="3" min="1" max="50" inputmode="numeric">')
    a('            <span>winners</span>')
    a('            <span class="gw-topn-progress" id="gw-topn-progress" hidden></span>')
    a('          </div>')
    a('        </div>')
    a('')
    a('        <div class="gw-group">')
    a('          <label class="gw-section-label" for="gw-prize">Prize <em>(optional)</em></label>')
    a('          <input type="text" id="gw-prize" class="gw-prize" maxlength="80" placeholder="e.g. 600 UC, Nitro, T-shirt" autocomplete="off">')
    a('          <p class="gw-hint">Shown under the winner&#8217;s name and saved in the winners list.</p>')
    a('        </div>')
    a('')
    a('        <div class="gw-group">')
    a('          <div class="gw-section-label">Wheel colors</div>')
    a('          <div class="gw-themes" id="gw-moods" role="group" aria-label="Wheel colors">')
    for k, n, c in THEMES:
        a('            ' + theme_btn(k, n, c))
    a('          </div>')
    a('          <div class="gw-section-label gw-sub">Game themes</div>')
    a('          <div class="gw-themes gw-themes-4" id="gw-game-moods" role="group" aria-label="Game themes">')
    for k, n, c in GAMES:
        a('            ' + theme_btn(k, n, c))
    a('          </div>')
    a('        </div>')
    a('      </div>')
    a('')
    # ---- Options pane
    a('      <div class="gw-pane" role="tabpanel" id="gw-pane-options" data-pane="options" aria-labelledby="gw-tab-options" tabindex="0" hidden>')
    a('        <div class="gw-switches">')
    def sw(i, title, sub):
        a('          <label class="gw-switch" for="%s"><span class="gw-switch-txt"><b>%s</b><small>%s</small></span><input type="checkbox" role="switch" id="%s" checked></label>' % (i, title, sub, i))
    sw('gw-sound', 'Sound', 'Tick, cheer and fanfare')
    sw('gw-confetti-opt', 'Confetti', 'Celebration burst on every win')
    sw('gw-remove', 'Remove winner from wheel', 'Off = the winner stays and can win again')
    sw('gw-dedup', 'Remove duplicates', 'Skip names that are already on the wheel')
    a('        </div>')
    a('        <div class="gw-group">')
    a('          <div class="gw-section-label">Spin speed</div>')
    a('          <div class="gw-seg gw-seg-3" role="group" aria-label="Spin speed">')
    a('            <button class="gw-seg-btn" type="button" data-speed="slow" aria-pressed="false">Slow</button>')
    a('            <button class="gw-seg-btn" type="button" data-speed="normal" aria-pressed="true">Normal</button>')
    a('            <button class="gw-seg-btn" type="button" data-speed="fast" aria-pressed="false">Fast</button>')
    a('          </div>')
    a('        </div>')
    if L:
        a('        <div class="gw-group">')
        a('          <div class="gw-section-label">Entries</div>')
        a('          <button class="btn gw-wide" type="button" id="glv-export-btn">%s<span>Download entries (CSV)</span></button>' % ico('download'))
        a('        </div>')
    a('        <div class="gw-keys" aria-label="Keyboard shortcuts"><span><kbd>Space</kbd> Spin</span><span><kbd>F</kbd> Full screen</span><span><kbd>Esc</kbd> Exit</span></div>')
    a('      </div>')
    a('    </section>')
    a('  </div>')
    a('')
    a('  <!-- Choose-your-game sheet: opens before the first Spin / Full screen so the mode and theme are not forgotten.')
    a('       Its buttons reuse data-mode / data-mood, so the picker script keeps them in step with the Game tab. -->')
    a('  <div class="gw-pick" id="gw-pick" role="dialog" aria-modal="true" aria-labelledby="gw-pick-title" aria-describedby="gw-pick-sub" hidden>')
    a('    <div class="gw-pick-box">')
    a('      <button class="gw-icon-btn gw-pick-x" type="button" id="gw-pick-x" aria-label="Close">%s</button>' % ico('x'))
    a('      <h2 class="gw-pick-title" id="gw-pick-title">Choose your game</h2>')
    a('      <p class="gw-pick-sub" id="gw-pick-sub"></p>')
    a('      <div class="gw-section-label">Mode</div>')
    a('      <div class="gw-modes" id="gw-pick-modes" role="group" aria-label="Mode">')
    for k, ic, t, sub in MODES:
        a('        ' + mode_btn_html(k, ic, t, sub, k == 'classic'))
    a('      </div>')
    a('      <div class="gw-topn-row" id="gw-pick-topn-row" hidden>')
    a('        <label for="gw-pick-topn">Pick top</label>')
    a('        <input type="number" id="gw-pick-topn" value="3" min="1" max="50" inputmode="numeric">')
    a('        <span>winners</span>')
    a('      </div>')
    a('      <div class="gw-section-label">Wheel colors</div>')
    a('      <div class="gw-themes" id="gw-pick-moods" role="group" aria-label="Wheel colors">')
    for k, n, c in THEMES:
        a('        ' + theme_btn(k, n, c))
    a('      </div>')
    a('      <div class="gw-section-label gw-sub">Game themes</div>')
    a('      <div class="gw-themes gw-themes-4" id="gw-pick-game-moods" role="group" aria-label="Game themes">')
    for k, n, c in GAMES:
        a('        ' + theme_btn(k, n, c))
    a('      </div>')
    a('      <label class="gw-section-label" for="gw-pick-prize">Prize <em>(optional)</em></label>')
    a('      <input type="text" id="gw-pick-prize" class="gw-prize" maxlength="80" placeholder="e.g. 600 UC, Nitro, T-shirt" autocomplete="off">')
    a('      <div class="gw-pick-foot">')
    a('        <label class="gw-pick-skip"><input type="checkbox" id="gw-pick-skip"><span>Don&#8217;t ask me again</span></label>')
    a('        <button class="btn primary gw-pick-go" type="button" id="gw-pick-go"><span id="gw-pick-go-label">Spin</span></button>')
    a('      </div>')
    a('    </div>')
    a('  </div>')
    a('')
    a('  <div class="gw-toast" id="gw-toast" role="status" aria-live="polite" hidden></div>')
    a('</div>')
    return '\n'.join(out)

START = '<!-- gw:app:start (generated by scripts/giveaway_ui.py: edit the script, not this block) -->'
END = '<!-- gw:app:end -->'

def patch(path, live, check):
    html = path.read_text(encoding='utf-8')
    block = START + '\n' + build(live) + '\n' + END
    if START[:14] in html:
        new = re.sub(re.escape(START[:14]) + r'.*?' + re.escape(END), lambda m: block, html, flags=re.S)
    else:
        # first run: replace the hand-written app block (from <div class="gw-app" to the note paragraph)
        m = re.search(r'<div class="gw-app".*?\n</div>\n(?=\s*<p class="note prose">)', html, flags=re.S)
        if not m:
            raise SystemExit('cannot find the gw-app block in %s' % path)
        new = html[:m.start()] + block + '\n' + html[m.end():]
    if new != html:
        if check:
            print('OUT OF DATE:', path.relative_to(ROOT)); return False
        path.write_text(new, encoding='utf-8'); print('updated', path.relative_to(ROOT))
    return True

if __name__ == '__main__':
    check = '--check' in sys.argv
    ok = patch(ROOT / 'tools/giveaway-picker.html', False, check)
    ok = patch(ROOT / 'tools/giveaway-live.html', True, check) and ok
    sys.exit(0 if ok else 1)
