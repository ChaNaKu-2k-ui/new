/* Tiny QR code generator (byte mode, error correction M, versions 1-40).
   Based on the public algorithm used by Nayuki's QR Code generator (MIT).
   window.cnkQR.svg(text, {margin, fg, bg})  -> SVG markup string (scales to any size)
   window.cnkQR.png(text, px, {margin, fg, bg}) -> PNG data URL
   window.cnkQR.matrix(text) -> array of rows of booleans */
(function () {
  'use strict';

  /* Error-correction tables for level M (index = version) */
  var ECC_PER_BLOCK = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28];
  var NUM_BLOCKS    = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49];

  function rawModules(ver) {
    var r = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      var na = Math.floor(ver / 7) + 2;
      r -= (25 * na - 10) * na - 55;
      if (ver >= 7) r -= 36;
    }
    return r;
  }
  function dataCodewords(ver) { return Math.floor(rawModules(ver) / 8) - ECC_PER_BLOCK[ver] * NUM_BLOCKS[ver]; }

  /* ── Reed-Solomon over GF(256), polynomial 0x11D ── */
  function gfMul(x, y) { var z = 0; for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z & 255; }
  function rsDivisor(deg) {
    var res = []; for (var i = 0; i < deg - 1; i++) res.push(0); res.push(1);
    var root = 1;
    for (i = 0; i < deg; i++) {
      for (var j = 0; j < res.length; j++) { res[j] = gfMul(res[j], root); if (j + 1 < res.length) res[j] ^= res[j + 1]; }
      root = gfMul(root, 2);
    }
    return res;
  }
  function rsRemainder(data, div) {
    var res = div.map(function () { return 0; });
    data.forEach(function (b) {
      var f = b ^ res.shift(); res.push(0);
      div.forEach(function (c, i) { res[i] ^= gfMul(c, f); });
    });
    return res;
  }

  function utf8(str) {
    var out = [], s = unescape(encodeURIComponent(str));
    for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
    return out;
  }

  function appendBits(bits, val, len) { for (var i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); }

  function encodeData(bytes) {
    var ver, cap;
    for (ver = 1; ver <= 40; ver++) {
      cap = dataCodewords(ver) * 8;
      var ccBits = ver <= 9 ? 8 : 16;
      if (4 + ccBits + bytes.length * 8 <= cap) break;
    }
    if (ver > 40) throw new Error('Text too long for a QR code');
    var bits = [];
    appendBits(bits, 4, 4);                                  /* byte mode */
    appendBits(bits, bytes.length, ver <= 9 ? 8 : 16);
    bytes.forEach(function (b) { appendBits(bits, b, 8); });
    appendBits(bits, 0, Math.min(4, cap - bits.length));
    appendBits(bits, 0, (8 - bits.length % 8) % 8);
    for (var pad = 0xEC; bits.length < cap; pad ^= 0xEC ^ 0x11) appendBits(bits, pad, 8);
    var cw = [];
    for (var i = 0; i < bits.length; i += 8) { var v = 0; for (var k = 0; k < 8; k++) v = (v << 1) | bits[i + k]; cw.push(v); }
    return { ver: ver, data: cw };
  }

  function addEcc(data, ver) {
    var nb = NUM_BLOCKS[ver], eb = ECC_PER_BLOCK[ver], raw = Math.floor(rawModules(ver) / 8);
    var shortBlocks = nb - raw % nb, shortLen = Math.floor(raw / nb);
    var blocks = [], div = rsDivisor(eb), k = 0;
    for (var i = 0; i < nb; i++) {
      var dat = data.slice(k, k + shortLen - eb + (i < shortBlocks ? 0 : 1)); k += dat.length;
      var ecc = rsRemainder(dat, div);
      if (i < shortBlocks) dat.push(0);
      blocks.push(dat.concat(ecc));
    }
    var out = [];
    for (i = 0; i < blocks[0].length; i++) {
      blocks.forEach(function (b, j) { if (i !== shortLen - eb || j >= shortBlocks) out.push(b[i]); });
    }
    return out;
  }

  /* ── Matrix construction ── */
  function build(ver, codewords, mask) {
    var size = ver * 4 + 17, i, j;
    var mod = [], fn = [];
    for (i = 0; i < size; i++) { mod.push(new Array(size).fill(false)); fn.push(new Array(size).fill(false)); }
    function setFn(x, y, dark) { mod[y][x] = dark; fn[y][x] = true; }

    for (i = 0; i < size; i++) { setFn(6, i, i % 2 === 0); setFn(i, 6, i % 2 === 0); }
    function finder(cx, cy) {
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
        var d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy;
        if (x >= 0 && x < size && y >= 0 && y < size) setFn(x, y, d !== 2 && d !== 4);
      }
    }
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    var pos = [];
    if (ver > 1) {
      var na = Math.floor(ver / 7) + 2, step = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (na * 2 - 2)) * 2;
      pos = [6];
      for (var p = size - 7; pos.length < na; p -= step) pos.splice(1, 0, p);
    }
    pos.forEach(function (ax, a) { pos.forEach(function (ay, b) {
      if ((a === 0 && b === 0) || (a === 0 && b === pos.length - 1) || (a === pos.length - 1 && b === 0)) return;
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) setFn(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }); });

    function drawFormat(m) {
      var data = (0 << 3) | m;                              /* ECC M = 0b00 */
      var rem = data;
      for (var q = 0; q < 10; q++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      var bits = ((data << 10) | rem) ^ 0x5412;
      function bit(n) { return ((bits >>> n) & 1) !== 0; }
      for (var a = 0; a <= 5; a++) setFn(8, a, bit(a));
      setFn(8, 7, bit(6)); setFn(8, 8, bit(7)); setFn(7, 8, bit(8));
      for (a = 9; a < 15; a++) setFn(14 - a, 8, bit(a));
      for (a = 0; a < 8; a++) setFn(size - 1 - a, 8, bit(a));
      for (a = 8; a < 15; a++) setFn(8, size - 15 + a, bit(a));
      setFn(8, size - 8, true);
    }
    drawFormat(0);
    if (ver >= 7) {
      var r = ver;
      for (i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25);
      var vbits = (ver << 12) | r;
      for (i = 0; i < 18; i++) {
        var bit = ((vbits >>> i) & 1) !== 0, a2 = size - 11 + i % 3, b2 = Math.floor(i / 3);
        setFn(a2, b2, bit); setFn(b2, a2, bit);
      }
    }

    /* place data bits in the zig-zag order */
    var bitIdx = 0, total = codewords.length * 8;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) for (j = 0; j < 2; j++) {
        var x = right - j, upward = ((right + 1) & 2) === 0, y = upward ? size - 1 - vert : vert;
        if (!fn[y][x] && bitIdx < total) { mod[y][x] = ((codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) !== 0; bitIdx++; }
      }
    }
    return { size: size, mod: mod, fn: fn, drawFormat: drawFormat };
  }

  function applyMask(q, mask) {
    for (var y = 0; y < q.size; y++) for (var x = 0; x < q.size; x++) {
      var inv;
      switch (mask) {
        case 0: inv = (x + y) % 2 === 0; break;
        case 1: inv = y % 2 === 0; break;
        case 2: inv = x % 3 === 0; break;
        case 3: inv = (x + y) % 3 === 0; break;
        case 4: inv = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
        case 5: inv = x * y % 2 + x * y % 3 === 0; break;
        case 6: inv = (x * y % 2 + x * y % 3) % 2 === 0; break;
        default: inv = ((x + y) % 2 + x * y % 3) % 2 === 0;
      }
      if (!q.fn[y][x] && inv) q.mod[y][x] = !q.mod[y][x];
    }
  }

  /* Mask scoring (rules 1-4 of the QR spec). Any mask decodes; this only picks the cleanest. */
  function penalty(q) {
    var s = q.size, m = q.mod, res = 0, x, y, k;
    function scan(get) {
      var run = 1, pen = 0, bits = 0;
      for (var i = 1; i < s; i++) {
        if (get(i) === get(i - 1)) { run++; if (run === 5) pen += 3; else if (run > 5) pen++; }
        else run = 1;
      }
      /* finder-like 1:1:3:1:1 pattern with light margin (1011101 + 0000) */
      for (i = 0; i + 11 <= s; i++) {
        var a = true, b = true;
        for (k = 0; k < 11; k++) {
          var v = get(i + k);
          if (v !== [1,0,1,1,1,0,1,0,0,0,0][k]) a = false;
          if (v !== [0,0,0,0,1,0,1,1,1,0,1][k]) b = false;
        }
        if (a) pen += 40;
        if (b) pen += 40;
      }
      return pen;
    }
    for (y = 0; y < s; y++) res += scan(function (i) { return m[y][i] ? 1 : 0; });
    for (x = 0; x < s; x++) res += scan(function (i) { return m[i][x] ? 1 : 0; });
    for (y = 0; y < s - 1; y++) for (x = 0; x < s - 1; x++) {
      var c = m[y][x]; if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) res += 3;
    }
    var dark = 0; for (y = 0; y < s; y++) for (x = 0; x < s; x++) if (m[y][x]) dark++;
    res += (Math.ceil(Math.abs(dark * 20 - s * s * 10) / (s * s)) - 1) * 10;
    return res;
  }

  function encode(text) {
    var enc = encodeData(utf8(String(text)));
    var all = addEcc(enc.data, enc.ver);
    var best = null, bestPen = Infinity;
    for (var mask = 0; mask < 8; mask++) {
      var q = build(enc.ver, all, mask);
      applyMask(q, mask); q.drawFormat(mask);
      var p = penalty(q);
      if (p < bestPen) { bestPen = p; best = q; }
    }
    return best;
  }

  function matrix(text) { return encode(text).mod; }

  function svg(text, opt) {
    opt = opt || {};
    var q = encode(text), m = opt.margin == null ? 4 : opt.margin, n = q.size + m * 2, d = [];
    for (var y = 0; y < q.size; y++) for (var x = 0; x < q.size; x++) if (q.mod[y][x]) d.push('M' + (x + m) + ',' + (y + m) + 'h1v1h-1z');
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + n + ' ' + n + '" shape-rendering="crispEdges" role="img" aria-label="QR code">' +
      '<rect width="100%" height="100%" fill="' + (opt.bg || '#fff') + '"/><path d="' + d.join('') + '" fill="' + (opt.fg || '#000') + '"/></svg>';
  }

  function png(text, px, opt) {
    opt = opt || {};
    var q = encode(text), m = opt.margin == null ? 4 : opt.margin, n = q.size + m * 2;
    var scale = Math.max(1, Math.floor((px || 512) / n)), cv = document.createElement('canvas');
    cv.width = cv.height = n * scale;
    var c = cv.getContext('2d');
    c.fillStyle = opt.bg || '#fff'; c.fillRect(0, 0, cv.width, cv.height);
    c.fillStyle = opt.fg || '#000';
    for (var y = 0; y < q.size; y++) for (var x = 0; x < q.size; x++) if (q.mod[y][x]) c.fillRect((x + m) * scale, (y + m) * scale, scale, scale);
    return cv.toDataURL('image/png');
  }

  window.cnkQR = { svg: svg, png: png, matrix: matrix };
})();
