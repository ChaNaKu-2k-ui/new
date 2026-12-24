/* Giveaway Picker v6 — names-only wheel, winners log under the wheel, tabbed settings, export, shortcuts.
   Shared by /tools/giveaway-picker (offline) and /tools/giveaway-live (online); the page markup is generated
   by scripts/giveaway_ui.py, so every id used below exists on both pages unless it is looked up with $(). */
(function () {
  "use strict";

  /* ── State ─────────────────────────────────────────────────── */
  var participants = [];
  var images       = {};
  var photoDatas   = {};
  var nextId       = 1;
  var round        = 1;
  var rot          = 0;
  var busy         = false;
  var mode         = "classic";
  var topNCount    = 3;
  var topNPicked   = 0;
  var logEntries   = [];
  var searchTerm   = "";
  var topNDone     = false;

  var lsRunning = false;   /* true while Last Standing auto-loop is active */

  function $(id) { return document.getElementById(id); }

  var S_KEY = "cnk-giveaway-s4";
  var N_KEY = "cnk-giveaway-names";     /* last typed list (offline picker only) */
  var settings = { mood: "festive", sound: true, removeWinner: true, speed: "normal", deduplicate: true, confetti: true };
  try {
    var sv = JSON.parse(localStorage.getItem(S_KEY));
    if (sv) settings = Object.assign(settings, sv);
  } catch (e) {}

  /* ── Palettes ───────────────────────────────────────────────── */
  var MOODS = {
    festive:   ["#FF6B6B","#FFA94D","#FFD43B","#51CF66","#4DABF7","#CC5DE8","#F783AC","#20C997"],
    cool:      ["#0EA5E9","#06B6D4","#38BDF8","#818CF8","#6366F1","#8B5CF6","#0284C7","#2DD4BF"],
    pastel:    ["#FFB3BA","#FFDFBA","#FFFFBA","#BAFFC9","#BAE1FF","#E8BAFF","#FFB3F7","#C9FFE5"],
    fire:      ["#FF0000","#FF4500","#FF6B00","#FF8C00","#FFA500","#FFD700","#FF1493","#FF69B4"],
    dark:      ["#4B0082","#191970","#006400","#8B0000","#2F4F4F","#4A235A","#003366","#0D4F3C"],
    neon:      ["#FF00FF","#00FFFF","#ADFF2F","#FF4500","#1E90FF","#FF1493","#7FFF00","#00FF7F"],
    pubg:      ["#4A5C3A","#6B7C4A","#8B9A5A","#C4A44F","#8B7355","#5C4A2A","#A89060","#3A5230"],
    coc:       ["#C41E3A","#DAA520","#4169E1","#8B4513","#228B22","#9B2335","#2255A0","#7A3828"],
    minecraft: ["#5D9B1E","#8B6914","#7A7A7A","#62B3D1","#7B5C37","#FF6B2B","#1E5799","#4A7A1E"],
    amogus:    ["#C51111","#132ED2","#F9F904","#10802C","#6B2FBB","#EF7D0D","#EC54BB","#11D3D3"]
  };
  var MOOD_TEXT = {
    festive:"#1c1c1c", cool:"#fff", pastel:"#1c1c1c", fire:"#fff",
    dark:"#fff", neon:"#000",
    pubg:"#F5EDD5", coc:"#FFF8E8", minecraft:"#FFFDE0", amogus:"#fff"
  };
  var GAME_THEMES = { pubg:1, coc:1, minecraft:1, amogus:1 };
  function isGame(m) { return !!GAME_THEMES[m]; }

  /* ── Canvas ─────────────────────────────────────────────────── */
  var canvas  = document.getElementById("gw-canvas");
  var ctx     = canvas.getContext("2d");
  var confCvs = document.getElementById("gw-confetti");
  var confCtx = confCvs.getContext("2d");
  var S = 600, C = S / 2, TAU = Math.PI * 2;
  var R = C - 8 - 14;               /* slice radius: leaves room for the rim ring (RIM) and the glow */
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var wheelFrame = canvas.parentElement;
  var appEl  = document.getElementById("gw-app");
  var isFill = false;

  /* Wheel sizing is CSS-only (see giveaway-picker.css). JS only has to
     (a) tell CSS how tall the controls bar is and how wide the wheel is, and
     (b) match the canvas pixel buffer to the size CSS gave it. */
  var bottomBar = document.querySelector(".gw-wheel-bottom");
  function setVar(name, value) {
    if (appEl.style.getPropertyValue(name) !== value) appEl.style.setProperty(name, value);
  }
  function sizeCanvas() {
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    wheelFrame.style.width = ""; wheelFrame.style.height = "";   /* legacy inline sizes */
    if ((isFill || document.fullscreenElement) && bottomBar) {
      setVar("--fs-bar", Math.ceil(bottomBar.getBoundingClientRect().height) + "px");
    }
    setVar("--wheel", Math.round(wheelFrame.getBoundingClientRect().width) + "px");
    var px = Math.max(2, Math.round((canvas.clientWidth || 400) * dpr));
    if (canvas.width !== px || canvas.height !== px) {
      canvas.width  = px; canvas.height  = px;
      confCvs.width = px; confCvs.height = px;
    }
  }

  /* ── Pool ───────────────────────────────────────────────────── */
  function pool() { return participants.filter(function (p) { return !p.eliminated; }); }

  /* ── Draw ───────────────────────────────────────────────────── */
  var RIM = 14;                       /* decorative ring outside the slices */
  var fitCache = {}, fitCount = 0;
  var TEXT_OUT = R - 32;               /* names end here, just inside the pointer tip */
  var NAME_LIMIT = 40;                /* above this many names the slices are colour only */
  var RIM_COL = { coc: "#6b4d0e", pubg: "#1a2113", minecraft: "#000000", amogus: "#241028" };

  function fontFace(theme) { return theme === "minecraft" ? "monospace" : "'Barlow Condensed','Arial Narrow',sans-serif"; }

  /* Biggest font size at which a name fits inside its slice; the name is only cut (with …) when even the smallest size is too wide. */
  function fitName(name, n, theme, rOut) {
    var key = theme + "|" + n + "|" + name;
    var hit = fitCache[key];
    if (hit) return hit;
    var slice  = TAU / n;
    var fsMax  = n <= 2 ? 36 : n <= 4 ? 32 : n <= 8 ? 27 : n <= 14 ? 22 : n <= 24 ? 18 : 15;
    var fsMin  = n <= 24 ? 11 : 9;
    var hubClr = 58, ff = fontFace(theme), res = null, fs, avail;
    function rIn(f) { return slice >= Math.PI - 0.01 ? hubClr : Math.max(hubClr, (f * 1.12) / (2 * Math.tan(slice / 2))); }
    for (fs = fsMax; fs >= fsMin; fs--) {
      avail = rOut - rIn(fs);
      ctx.font = "700 " + fs + "px " + ff;
      if (ctx.measureText(name).width <= avail) { res = { t: name, fs: fs }; break; }
    }
    if (!res) {
      avail = rOut - rIn(fsMin);
      ctx.font = "700 " + fsMin + "px " + ff;
      var t = name;
      while (t.length > 1 && ctx.measureText(t + "…").width > avail) t = t.slice(0, -1);
      res = { t: t + "…", fs: fsMin };
    }
    if (fitCount++ > 800) { fitCache = {}; fitCount = 0; }
    fitCache[key] = res;
    return res;
  }

  function draw() {
    var pts     = pool();
    var n       = pts.length;
    var colors  = MOODS[settings.mood];
    var textCol = MOOD_TEXT[settings.mood];
    var theme   = settings.mood;

    ctx.setTransform(canvas.width / S, 0, 0, canvas.width / S, 0, 0);
    ctx.clearRect(0, 0, S, S);

    /* Pointer segment detection: segment i starts at local angle (-π/2 + i*slice) and the
       pointer sits at world angle -π/2, so the index under it is floor(-rot / slice). */
    var ptrColor = colors[0];
    if (n > 0) {
      var slice0   = TAU / n;
      var topAngle = ((-rot) % TAU + TAU) % TAU;
      var ptrIdx   = Math.floor(topAngle / slice0) % n;
      ptrColor     = colors[ptrIdx % colors.length];
    }

    ctx.save();
    ctx.translate(C, C);
    ctx.rotate(rot);

    if (n === 0) {
      ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU);
      var emp = ctx.createRadialGradient(0, 0, 10, 0, 0, R);
      emp.addColorStop(0, "#3a4250"); emp.addColorStop(1, "#1f252e");
      ctx.fillStyle = emp; ctx.fill();
    } else {
      var slice = TAU / n;
      for (var i = 0; i < n; i++) {
        var a0  = -Math.PI / 2 + i * slice;
        var a1  = a0 + slice;
        var mid = a0 + slice / 2;
        var col = colors[i % colors.length];

        /* slice fill: theme specific */
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, a0, a1); ctx.closePath();
        if (theme === "pubg") {
          var pg = ctx.createRadialGradient(0, 0, 8, 0, 0, R);
          pg.addColorStop(0, shadeHex(col, -25)); pg.addColorStop(1, col);
          ctx.fillStyle = pg;
        } else if (theme === "coc") {
          var cg = ctx.createRadialGradient(0, 0, 8, 0, 0, R);
          cg.addColorStop(0, col); cg.addColorStop(0.75, col); cg.addColorStop(1, shadeHex(col, 20));
          ctx.fillStyle = cg;
        } else {
          ctx.fillStyle = col;
        }
        ctx.fill();

        /* slice border */
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, a0, a1); ctx.closePath();
        if (theme === "pubg")           { ctx.lineWidth = 3.5; ctx.strokeStyle = "rgba(0,0,0,0.55)"; }
        else if (theme === "coc")       { ctx.lineWidth = 3;   ctx.strokeStyle = "rgba(218,165,32,0.65)"; }
        else if (theme === "minecraft") { ctx.lineWidth = 4.5; ctx.strokeStyle = "#000000"; }
        else                            { ctx.lineWidth = 2.5; ctx.strokeStyle = "rgba(255,255,255,0.3)"; }
        ctx.stroke();

        /* name only: no avatar on the wheel */
        if (n <= NAME_LIMIT) {
          var f = fitName(pts[i].name, n, theme, TEXT_OUT);
          ctx.save();
          ctx.rotate(mid);
          ctx.font = "700 " + f.fs + "px " + fontFace(theme);
          ctx.fillStyle = textCol; ctx.textBaseline = "middle";
          if (Math.cos(mid) >= 0) { ctx.textAlign = "right"; ctx.fillText(f.t, TEXT_OUT, 0); }
          else { ctx.rotate(Math.PI); ctx.textAlign = "left"; ctx.fillText(f.t, -TEXT_OUT, 0); }
          ctx.restore();
        }
      }
    }

    ctx.restore();
    drawRim(theme);
    if (n === 0) {
      ctx.save();
      ctx.fillStyle = "rgba(255,255,255,0.6)"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = "700 28px " + fontFace(theme);
      ctx.fillText("Add names to start", C, C + R * 0.5);
      ctx.restore();
    }
    drawHub(theme);
    drawPointer(ptrColor, theme);
  }

  /* Fixed outer ring with little lights (does not turn with the wheel) */
  function drawRim(theme) {
    var base = RIM_COL[theme] || "#141c2b";
    var mid  = R + RIM / 2;
    ctx.save();
    ctx.beginPath(); ctx.arc(C, C, mid, 0, TAU);
    ctx.lineWidth = RIM; ctx.strokeStyle = base; ctx.stroke();
    ctx.beginPath(); ctx.arc(C, C, R + RIM, 0, TAU);
    ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(255,255,255,0.20)"; ctx.stroke();
    var dots = 36, lit = theme === "coc" ? "#FFD86B" : "rgba(255,255,255,0.88)";
    ctx.fillStyle = lit;
    for (var k = 0; k < dots; k++) {
      var ang = k * TAU / dots;
      ctx.beginPath(); ctx.arc(C + Math.cos(ang) * mid, C + Math.sin(ang) * mid, 2.2, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  /* ── Hub per theme ──────────────────────────────────────────── */
  function drawHub(theme) {
    ctx.save();
    if (theme === "pubg") {
      /* gunmetal hub + crosshair */
      var hg = ctx.createRadialGradient(C - 8, C - 8, 2, C, C, 44);
      hg.addColorStop(0, "#9a9a9a"); hg.addColorStop(1, "#2a2a2a");
      ctx.shadowColor = "rgba(0,0,0,0.8)"; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(C, C, 44, 0, TAU);
      ctx.fillStyle = hg; ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.18)"; ctx.lineWidth = 2; ctx.stroke();
      /* crosshair */
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(255,100,0,0.85)"; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(C - 22, C); ctx.lineTo(C + 22, C); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(C, C - 22); ctx.lineTo(C, C + 22); ctx.stroke();
      ctx.beginPath(); ctx.arc(C, C, 11, 0, TAU);
      ctx.strokeStyle = "rgba(255,100,0,0.85)"; ctx.stroke();
      ctx.beginPath(); ctx.arc(C, C, 4, 0, TAU);
      ctx.fillStyle = "rgba(255,80,0,0.9)"; ctx.fill();
    } else if (theme === "coc") {
      /* golden gem hub */
      ctx.shadowColor = "#FFD700"; ctx.shadowBlur = 20;
      var hg = ctx.createRadialGradient(C - 12, C - 12, 2, C, C, 44);
      hg.addColorStop(0, "#FFE566"); hg.addColorStop(0.4, "#C8A020"); hg.addColorStop(1, "#7A5010");
      ctx.beginPath(); ctx.arc(C, C, 44, 0, TAU);
      ctx.fillStyle = hg; ctx.fill();
      ctx.strokeStyle = "rgba(255,215,0,0.7)"; ctx.lineWidth = 3; ctx.stroke();
      /* inner star */
      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(255,230,100,0.9)";
      drawStarCtx(ctx, C, C, 5, 20, 9);
      ctx.fill();
    } else if (theme === "minecraft") {
      /* dirt block hub */
      var hg = ctx.createLinearGradient(C - 44, C - 44, C + 44, C + 44);
      hg.addColorStop(0, "#8B6914"); hg.addColorStop(0.5, "#5D4214"); hg.addColorStop(1, "#3A2810");
      ctx.beginPath(); ctx.arc(C, C, 44, 0, TAU);
      ctx.fillStyle = hg; ctx.fill();
      ctx.strokeStyle = "#000"; ctx.lineWidth = 4.5; ctx.stroke();
      /* pixel "G" effect — 3 squares */
      var sq = 10;
      [[-8, -8], [2, -8], [-8, 2], [-8, 12], [2, 12]].forEach(function (pos) {
        ctx.fillStyle = "#5D9B1E";
        ctx.fillRect(C + pos[0], C + pos[1], sq, sq);
        ctx.strokeStyle = "#000"; ctx.lineWidth = 1.5;
        ctx.strokeRect(C + pos[0], C + pos[1], sq, sq);
      });
    } else if (theme === "amogus") {
      /* red crewmate body */
      ctx.shadowColor = "rgba(200,0,0,0.5)"; ctx.shadowBlur = 14;
      var hg = ctx.createRadialGradient(C - 10, C - 14, 2, C, C, 44);
      hg.addColorStop(0, "#E84040"); hg.addColorStop(0.6, "#C01010"); hg.addColorStop(1, "#800000");
      ctx.beginPath(); ctx.arc(C, C, 44, 0, TAU);
      ctx.fillStyle = hg; ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.25)"; ctx.lineWidth = 2; ctx.stroke();
      /* visor */
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.ellipse(C + 6, C - 10, 20, 13, -0.2, 0, TAU);
      ctx.fillStyle = "rgba(100,210,255,0.92)"; ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.4)"; ctx.lineWidth = 2; ctx.stroke();
      /* visor glare */
      ctx.beginPath();
      ctx.ellipse(C, C - 14, 7, 5, -0.2, 0, TAU);
      ctx.fillStyle = "rgba(255,255,255,0.4)"; ctx.fill();
    } else {
      /* default metallic hub */
      ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = 12;
      var hubGrad = ctx.createRadialGradient(C - 10, C - 10, 4, C, C, 44);
      hubGrad.addColorStop(0, "#777"); hubGrad.addColorStop(1, "#1a1a1a");
      ctx.beginPath(); ctx.arc(C, C, 44, 0, TAU);
      ctx.fillStyle = hubGrad; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = "rgba(255,255,255,0.3)"; ctx.stroke();
      ctx.font = "26px sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("🎁", C, C + 1);
    }
    ctx.restore();
  }

  function drawStarCtx(c, cx, cy, spikes, outer, inner) {
    var ang = -Math.PI / 2;
    c.beginPath();
    for (var i = 0; i < spikes * 2; i++) {
      var r  = i % 2 === 0 ? outer : inner;
      var px = cx + Math.cos(ang) * r;
      var py = cy + Math.sin(ang) * r;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
      ang += Math.PI / spikes;
    }
    c.closePath();
  }

  /* ── Pointer per theme ──────────────────────────────────────── */
  function drawPointer(col, theme) {
    ctx.save();
    ctx.translate(C, 0);

    if (theme === "minecraft") {
      /* blocky square pointer */
      ctx.shadowColor = col; ctx.shadowBlur = 20;
      ctx.fillStyle = col;
      ctx.fillRect(-13, 2, 26, 44);
      ctx.fillStyle = "rgba(255,255,255,0.3)";
      ctx.fillRect(-7, 6, 14, 24);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "#000"; ctx.lineWidth = 3.5;
      ctx.strokeRect(-13, 2, 26, 44);
    } else if (theme === "coc") {
      /* golden sword pointer */
      ctx.shadowColor = "#FFD700"; ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.moveTo(-8, 0); ctx.lineTo(8, 0);
      ctx.lineTo(14, 20); ctx.lineTo(0, 56); ctx.lineTo(-14, 20);
      ctx.closePath();
      ctx.fillStyle = "#FFD700"; ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.beginPath();
      ctx.moveTo(-4, 4); ctx.lineTo(4, 4);
      ctx.lineTo(8, 20); ctx.lineTo(0, 44); ctx.lineTo(-8, 20);
      ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 2; ctx.strokeStyle = "#B8860B"; ctx.stroke();
    } else if (theme === "pubg") {
      /* bullet pointer */
      ctx.shadowColor = col; ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.moveTo(-10, 0); ctx.lineTo(10, 0);
      ctx.lineTo(6, 50); ctx.lineTo(-6, 50);
      ctx.closePath();
      ctx.fillStyle = col; ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.beginPath();
      ctx.moveTo(-6, 4); ctx.lineTo(6, 4);
      ctx.lineTo(3, 36); ctx.lineTo(-3, 36);
      ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 2; ctx.strokeStyle = "rgba(0,0,0,0.6)"; ctx.stroke();
      /* tip */
      ctx.beginPath();
      ctx.moveTo(-6, 50); ctx.lineTo(0, 60); ctx.lineTo(6, 50);
      ctx.closePath(); ctx.fillStyle = shadeHex(col, -20); ctx.fill();
    } else if (theme === "amogus") {
      /* oval crewmate pointer */
      ctx.shadowColor = col; ctx.shadowBlur = 20;
      ctx.beginPath();
      ctx.ellipse(0, 28, 16, 28, 0, 0, TAU);
      ctx.fillStyle = col; ctx.fill();
      ctx.fillStyle = "rgba(100,210,255,0.6)";
      ctx.beginPath(); ctx.ellipse(5, 18, 7, 5, -0.3, 0, TAU); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255,255,255,0.4)"; ctx.stroke();
    } else {
      /* default: diamond pentagon pointer */
      ctx.shadowColor = col; ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.moveTo(-18, 2); ctx.lineTo(18, 2);
      ctx.lineTo(10, 48); ctx.lineTo(0, 54); ctx.lineTo(-10, 48);
      ctx.closePath();
      ctx.fillStyle = col; ctx.fill();
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.moveTo(-10, 6); ctx.lineTo(10, 6);
      ctx.lineTo(5, 34); ctx.lineTo(0, 38); ctx.lineTo(-5, 34);
      ctx.closePath();
      ctx.fillStyle = "rgba(255,255,255,0.28)"; ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-18, 2); ctx.lineTo(18, 2);
      ctx.lineTo(10, 48); ctx.lineTo(0, 54); ctx.lineTo(-10, 48);
      ctx.closePath();
      ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 2, 10, 0, TAU);
      ctx.fillStyle = col; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.stroke();
    }
    ctx.restore();
  }

  /* ── Colour utility ─────────────────────────────────────────── */
  function shadeHex(hex, amt) {
    var r = Math.max(0, Math.min(255, parseInt(hex.slice(1, 3), 16) + amt));
    var g = Math.max(0, Math.min(255, parseInt(hex.slice(3, 5), 16) + amt));
    var b = Math.max(0, Math.min(255, parseInt(hex.slice(5, 7), 16) + amt));
    return "#" + ("0" + r.toString(16)).slice(-2) +
                 ("0" + g.toString(16)).slice(-2) +
                 ("0" + b.toString(16)).slice(-2);
  }

  /* ── Idle rotation ──────────────────────────────────────────── */
  var idleRAF  = null;
  var IDLE_SPD = 0.00025; /* rad/ms */

  function startIdle() {
    if (busy || idleRAF) return;
    var last = null;
    function frame(now) {
      if (busy) { idleRAF = null; return; }
      if (last !== null) rot = (rot + IDLE_SPD * (now - last)) % TAU;
      last = now; draw();
      idleRAF = requestAnimationFrame(frame);
    }
    idleRAF = requestAnimationFrame(frame);
  }
  function stopIdle() {
    if (idleRAF) { cancelAnimationFrame(idleRAF); idleRAF = null; }
  }

  /* ── Spin animation ─────────────────────────────────────────── */
  var SPEEDS = { slow: 6200, normal: 4200, fast: 2600 };

  function spinTo(idx, done) {
    var pts   = pool(); if (!pts.length) return;
    var slice = TAU / pts.length;
    var jit   = (Math.random() - 0.5) * slice * 0.5;
    var target = -((idx + 0.5) * slice + jit);
    var from   = rot;
    var delta  = ((target - from) % TAU + TAU) % TAU;
    var to     = from + (4 + Math.floor(Math.random() * 3)) * TAU + delta;
    var dur    = reduceMotion ? 500 : (SPEEDS[settings.speed] || 4200);
    var t0 = null, lastSlice = -1;

    (function frame(now) {
      if (!t0) t0 = now;
      var p    = Math.min(1, (now - t0) / dur);
      var ease = 1 - Math.pow(1 - p, 4);
      rot = from + (to - from) * ease;
      if (settings.sound && pts.length > 1) {
        var curSlice = Math.floor(((rot % TAU + TAU) % TAU) / slice);
        if (curSlice !== lastSlice) {
          lastSlice = curSlice;
          var spd = 1 - p;
          if (spd > 0.04) beep(500 + spd * 500, 18 + spd * 25, "square");
        }
      }
      draw();
      if (p < 1) requestAnimationFrame(frame);
      else { rot = to % TAU; draw(); done(); }
    })(performance.now());
  }

  /* ── Audio ──────────────────────────────────────────────────── */
  var _ac = null;
  function ac() {
    if (!_ac) try { _ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
    return _ac;
  }
  function unlockAudio() { var a = ac(); if (a && a.state === "suspended") a.resume(); }

  function beep(freq, durMs, type) {
    var a = ac(); if (!a || !settings.sound) return;
    var osc = a.createOscillator(), g = a.createGain();
    osc.connect(g); g.connect(a.destination);
    osc.type = type || "square"; osc.frequency.value = freq;
    var t = a.currentTime;
    g.gain.setValueAtTime(0.07, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + durMs / 1000);
    osc.start(t); osc.stop(t + durMs / 1000);
  }

  /* Crowd cheer — bandpassed noise burst */
  function playCheer() {
    var a = ac(); if (!a || !settings.sound) return;
    try {
      var len  = Math.round(a.sampleRate * 1.4);
      var buf  = a.createBuffer(1, len, a.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      var src = a.createBufferSource(); src.buffer = buf;
      var f   = a.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1800; f.Q.value = 0.3;
      var g   = a.createGain();
      src.connect(f); f.connect(g); g.connect(a.destination);
      var t = a.currentTime;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.2, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
      src.start(t); src.stop(t + 1.5);
    } catch (e) {}
  }

  /* Clap — short noise pops */
  function playClap() {
    var a = ac(); if (!a || !settings.sound) return;
    for (var c = 0; c < 4; c++) {
      (function (delay) {
        setTimeout(function () {
          try {
            var len  = Math.round(a.sampleRate * 0.08);
            var buf  = a.createBuffer(1, len, a.sampleRate);
            var data = buf.getChannelData(0);
            for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
            var src = a.createBufferSource(); src.buffer = buf;
            var fl  = a.createBiquadFilter(); fl.type = "highpass"; fl.frequency.value = 1200;
            var g   = a.createGain();
            src.connect(fl); fl.connect(g); g.connect(a.destination);
            var t = a.currentTime;
            g.gain.setValueAtTime(0.25, t);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
            src.start(t); src.stop(t + 0.1);
          } catch (e) {}
        }, delay);
      })(c * 180);
    }
  }

  /* Elimination sound — short descending "womp" */
  function playElimSound() {
    if (!settings.sound) return;
    var a = ac(); if (!a) return;
    var m = settings.mood;
    if (m === "pubg") {
      /* military radio cut-off: short noise burst then silence */
      var buf = a.createBuffer(1, Math.round(a.sampleRate * 0.18), a.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      var src = a.createBufferSource();
      src.buffer = buf;
      var hpf = a.createBiquadFilter(); hpf.type = "highpass"; hpf.frequency.value = 1200;
      var g = a.createGain(); g.gain.setValueAtTime(0.22, a.currentTime); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.18);
      src.connect(hpf); hpf.connect(g); g.connect(a.destination);
      src.start(); src.stop(a.currentTime + 0.18);
    } else if (m === "minecraft") {
      /* low thud / "oof" */
      tones([180, 120], "square", 0.14, 0.09);
    } else if (m === "coc") {
      /* short low horn stab */
      tones([196, 147], "sawtooth", 0.12, 0.1);
    } else if (m === "amogus") {
      /* task-fail beep */
      tones([440, 330], "square", 0.12, 0.09);
    } else {
      /* default: descending minor chord */
      [[392,0],[349,0.07],[311,0.14]].forEach(function(nv){
        var osc = a.createOscillator(), g = a.createGain();
        osc.connect(g); g.connect(a.destination);
        osc.frequency.value = nv[0];
        var t = a.currentTime + nv[1];
        g.gain.setValueAtTime(0.13, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
        osc.start(t); osc.stop(t + 0.35);
      });
    }
  }

  /* Theme-specific winner sounds */
  function playWinSound(grand) {
    if (!settings.sound) return;
    var m = settings.mood;
    if      (m === "pubg")      playPUBGSound(grand);
    else if (m === "coc")       playCoCSound(grand);
    else if (m === "minecraft") playMCSound(grand);
    else if (m === "amogus")    playAmogusSound(grand);
    else {
      /* default fanfare */
      var a = ac(); if (!a) return;
      var notes = grand ? [523,659,784,1047,1175,1568] : [523,659,784,1047];
      notes.forEach(function (f, i) {
        var osc = a.createOscillator(), g = a.createGain();
        osc.connect(g); g.connect(a.destination);
        osc.frequency.value = f;
        var t = a.currentTime + i * (grand ? 0.12 : 0.1);
        g.gain.setValueAtTime(grand ? 0.18 : 0.14, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + (grand ? 0.65 : 0.5));
        osc.start(t); osc.stop(t + (grand ? 0.65 : 0.5));
      });
    }
    playCheer();
    if (grand) playClap();
  }

  function tones(notes, type, vol, spacing) {
    var a = ac(); if (!a) return;
    notes.forEach(function (f, i) {
      var osc = a.createOscillator(), g = a.createGain();
      osc.connect(g); g.connect(a.destination);
      osc.type = type || "sine"; osc.frequency.value = f;
      var t = a.currentTime + i * (spacing || 0.1);
      g.gain.setValueAtTime(vol || 0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.start(t); osc.stop(t + 0.55);
    });
  }

  function playPUBGSound(grand) {
    /* bass boom + rising military tones */
    var a = ac(); if (!a) return;
    var osc = a.createOscillator(), g = a.createGain();
    osc.connect(g); g.connect(a.destination);
    osc.type = "sine"; osc.frequency.setValueAtTime(90, a.currentTime);
    osc.frequency.exponentialRampToValueAtTime(35, a.currentTime + 0.35);
    g.gain.setValueAtTime(0.35, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.5);
    osc.start(); osc.stop(a.currentTime + 0.5);
    tones(grand ? [300,400,500,650,800,1000,1300] : [300,400,550,750], "sawtooth", 0.1, 0.09);
  }

  function playCoCSound(grand) {
    /* medieval horn */
    tones(grand ? [261,329,392,523,659,784,1047] : [293,369,440,587], "sawtooth", 0.13, grand ? 0.12 : 0.14);
  }

  function playMCSound(grand) {
    /* pentatonic ascending sine (level-up) */
    tones(grand ? [261,329,392,523,659,784,1047,1319] : [523,659,784,988,1047], "sine", 0.15, 0.09);
  }

  function playAmogusSound(grand) {
    /* task-complete beeps */
    var a = ac(); if (!a) return;
    var seq = grand
      ? [[400,0],[300,0.1],[400,0.2],[300,0.3],[600,0.5],[800,0.65],[1000,0.8],[1200,0.95]]
      : [[660,0],[880,0.15],[660,0.3],[1047,0.45]];
    seq.forEach(function (p) {
      var osc = a.createOscillator(), g = a.createGain();
      osc.connect(g); g.connect(a.destination);
      osc.type = "square"; osc.frequency.value = p[0];
      var t = a.currentTime + p[1];
      g.gain.setValueAtTime(0.1, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.start(t); osc.stop(t + 0.14);
    });
  }

  /* ── Confetti burst (on spin end) ───────────────────────────── */
  var burstParts = [];
  function launchBurst(intense) {
    var dpr  = Math.min(window.devicePixelRatio || 1, 3);
    var cx = confCvs.width / 2, cy = confCvs.height / 2;
    var cols = MOODS[settings.mood];
    burstParts = [];
    var count = intense ? 140 : 90;
    for (var i = 0; i < count; i++) {
      var angle = Math.random() * TAU;
      var speed = (3 + Math.random() * (intense ? 7 : 5)) * dpr;
      burstParts.push({
        x: cx, y: cy,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - speed * 0.3,
        color: cols[i % cols.length],
        size: (4 + Math.random() * 7) * dpr,
        rot: Math.random() * TAU, rspd: (Math.random() - 0.5) * 0.2,
        life: 1,
        type: pickParticleType()
      });
    }
    animBurst();
  }
  function animBurst() {
    if (!confStream.active) confCtx.clearRect(0, 0, confCvs.width, confCvs.height);
    var alive = false;
    burstParts.forEach(function (p) {
      if (p.life <= 0) return;
      p.x += p.vx; p.y += p.vy;
      p.vy += 0.18 * (window.devicePixelRatio || 1);
      p.vx *= 0.99; p.rot += p.rspd; p.life -= 0.016;
      confCtx.save();
      confCtx.globalAlpha = Math.max(0, p.life);
      confCtx.translate(p.x, p.y); confCtx.rotate(p.rot);
      confCtx.fillStyle = p.color;
      renderParticle(confCtx, p);
      confCtx.restore();
      if (p.life > 0) alive = true;
    });
    if (alive) requestAnimationFrame(animBurst);
    else if (!confStream.active) confCtx.clearRect(0, 0, confCvs.width, confCvs.height);
  }

  /* ── Continuous streaming particles during winner card ───────── */
  var confStream = { active: false, parts: [], rafId: null };

  function startConfStream() {
    /* expand canvas to full viewport */
    var dprS = Math.min(window.devicePixelRatio || 1, 3);
    confCvs.classList.add("gw-conf-stream");
    confCvs.width  = Math.round(window.innerWidth  * dprS);
    confCvs.height = Math.round(window.innerHeight * dprS);
    confStream.active = true;
    confStream.parts  = [];
    var frame = function () {
      if (!confStream.active) {
        confCtx.clearRect(0, 0, confCvs.width, confCvs.height);
        return;
      }
      var dpr = Math.min(window.devicePixelRatio || 1, 3);
      var w = confCvs.width, h = confCvs.height;
      var cols = MOODS[settings.mood];

      /* spawn 2-4 per frame */
      for (var s = 0; s < 2 + Math.round(Math.random() * 2); s++) {
        confStream.parts.push({
          x: Math.random() * w,
          y: -12 * dpr,
          vx: (Math.random() - 0.5) * 2.5 * dpr,
          vy: (1.5 + Math.random() * 2.5) * dpr,
          color: cols[Math.floor(Math.random() * cols.length)],
          size: (3 + Math.random() * 5) * dpr,
          rot: Math.random() * TAU,
          rspd: (Math.random() - 0.5) * 0.08,
          life: 1,
          type: pickParticleType()
        });
      }

      /* clear then draw (don't clear burst parts if still alive — they're already on canvas) */
      confCtx.clearRect(0, 0, w, h);

      confStream.parts = confStream.parts.filter(function (p) {
        p.x  += p.vx; p.y += p.vy;
        p.vx += (Math.random() - 0.5) * 0.3 * dpr;
        p.rot += p.rspd;
        if (p.y > h * 0.75) p.life -= 0.045;
        if (p.y > h || p.life <= 0) return false;
        confCtx.save();
        confCtx.globalAlpha = Math.max(0, p.life);
        confCtx.translate(p.x, p.y); confCtx.rotate(p.rot);
        confCtx.fillStyle = p.color;
        renderParticle(confCtx, p);
        confCtx.restore();
        return true;
      });
      confStream.rafId = requestAnimationFrame(frame);
    };
    if (confStream.rafId) cancelAnimationFrame(confStream.rafId);
    confStream.rafId = requestAnimationFrame(frame);
  }

  function stopConfStream() {
    confStream.active = false;
    if (confStream.rafId) { cancelAnimationFrame(confStream.rafId); confStream.rafId = null; }
    confStream.parts = [];
    confCtx.clearRect(0, 0, confCvs.width, confCvs.height);
    /* restore canvas to wheel-only burst mode */
    confCvs.classList.remove("gw-conf-stream");
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    var px  = Math.round((canvas.clientWidth || 400) * dpr);
    confCvs.width = px; confCvs.height = px;
  }

  /* ── Particle types per theme ────────────────────────────────── */
  function pickParticleType() {
    var m = settings.mood;
    var sets = {
      pubg:      ["bullet","bullet","star","rect"],
      coc:       ["coin","coin","diamond","star"],
      minecraft: ["pixel","pixel","pixel","rect"],
      amogus:    ["oval","oval","star"]
    };
    var set = sets[m] || ["petal","petal","star","heart","rect"];
    return set[Math.floor(Math.random() * set.length)];
  }

  function renderParticle(c, p) {
    var s = p.size;
    switch (p.type) {
      case "pixel":
        c.fillRect(-s / 2, -s / 2, s, s);
        c.strokeStyle = "rgba(0,0,0,0.3)"; c.lineWidth = 1;
        c.strokeRect(-s / 2, -s / 2, s, s);
        break;
      case "coin":
        c.beginPath(); c.ellipse(0, 0, s, s * 0.6, 0, 0, TAU); c.fill();
        c.strokeStyle = "rgba(255,255,255,0.4)"; c.lineWidth = 1; c.stroke();
        break;
      case "diamond":
        c.beginPath();
        c.moveTo(0, -s); c.lineTo(s * 0.65, 0); c.lineTo(0, s); c.lineTo(-s * 0.65, 0);
        c.closePath(); c.fill();
        break;
      case "bullet":
        c.beginPath(); c.ellipse(0, 0, s * 0.32, s, 0, 0, TAU); c.fill();
        break;
      case "oval":
        c.beginPath(); c.ellipse(0, 0, s * 0.5, s, 0, 0, TAU); c.fill();
        break;
      case "petal":
        c.beginPath(); c.ellipse(0, -s * 0.4, s * 0.4, s * 0.75, 0, 0, TAU); c.fill();
        break;
      case "heart":
        c.beginPath();
        c.moveTo(0, s * 0.25);
        c.bezierCurveTo(-s * 0.1, -s * 0.1, -s, -s * 0.1, -s * 0.5, s * 0.4);
        c.bezierCurveTo(0, s, 0, s * 0.5, 0, s * 0.25);
        c.bezierCurveTo(0, s * 0.5, 0, s, s * 0.5, s * 0.4);
        c.bezierCurveTo(s, -s * 0.1, s * 0.1, -s * 0.1, 0, s * 0.25);
        c.closePath(); c.fill();
        break;
      case "star":
        drawStarCtx(c, 0, 0, 5, s, s * 0.42); c.fill();
        break;
      default: /* rect */
        c.fillRect(-s * 0.4, -s / 2, s * 0.8, s);
    }
  }

  /* ── Spin / Run ─────────────────────────────────────────────── */
  function doSpin() {
    if (busy) return;
    var pts = pool();
    if (!pts.length) { toast("Add at least one name first."); showTab("entries"); focusBulk(); return; }
    if (mode === "topn" && topNPicked >= topNCount) {
      toast("All " + topNCount + " winners are picked. Press Reset to start over."); return;
    }
    if (!gate("spin")) return;               /* first spin of the visit: confirm the mode and theme first */
    unlockAudio();
    busy = true;
    stopIdle();
    spinBtn.disabled = true;
    if (mode === "laststanding") { lsRunning = true; updateStopBtn(); }

    var idx    = secRandInt(pts.length);
    var winner = pts[idx];
    spinTo(idx, function () { busy = false; showWinner(winner); });
  }

  function updateStopBtn() {
    var btn = document.getElementById("gw-stop");
    if (btn) btn.hidden = !lsRunning;
  }

  function stopLastStanding() {
    lsRunning = false;
    updateStopBtn();
    busy = false;
    spinBtn.disabled = false;
    startIdle();
  }

  function secRandInt(n) {
    var arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] % n;
  }

  /* ── Winner reveal ──────────────────────────────────────────── */
  function showWinner(p) {
    /* Last Standing intermediates: elimination sound only — full fanfare saved for grand winner */
    var isElim = (mode === "laststanding");
    if (isElim) {
      playElimSound();
    } else {
      playWinSound(false);
      if (settings.confetti) {
        launchBurst(false);
        setTimeout(startConfStream, 400); /* streaming starts just after burst */
      }
    }

    /* a photo is shown only when someone added one; the name is what matters */
    var wrap = document.getElementById("gw-winner-photo-wrap");
    wrap.innerHTML = "";
    if (images[p.id]) wrap.appendChild(buildAvatar(p, 84));

    document.getElementById("gw-winner-name").textContent = p.name;
    var prizeEl = $("gw-winner-prize");
    if (prizeEl) {
      var prize = currentPrize();
      prizeEl.hidden = !prize || isElim;
      prizeEl.textContent = "";
      if (prize && !isElim) {
        prizeEl.appendChild(document.createTextNode("wins "));
        var pb = document.createElement("b"); pb.textContent = prize; prizeEl.appendChild(pb);
      }
    }

    var label   = document.getElementById("gw-winner-label");
    var actions = document.getElementById("gw-winner-actions");

    if (mode === "laststanding") {
      label.textContent = "❌ Eliminated!";
      /* Check if this is the final-2 elimination — 1 person will remain after */
      var isFinal2 = (pool().filter(function (x) { return x.id !== p.id; }).length <= 1);
      if (isFinal2) {
        /* Show card but no buttons — auto-dismiss after 1.5s → grand winner */
        actions.innerHTML = '<div class="gw-auto-msg">🏆 Winner incoming…</div>';
        setTimeout(function () { closeWinner(true); }, 1500);
      } else {
        actions.innerHTML = '<button class="btn primary" type="button" id="gw-winner-next">Remove &amp; continue</button>';
        document.getElementById("gw-winner-next").addEventListener("click", function () { closeWinner(true); });
      }
    } else if (mode === "topn") {
      label.textContent = "🎉 Winner #" + (topNPicked + 1) + "!";
      var remaining = topNCount - topNPicked - 1;
      var nextLabel = remaining > 0
        ? "Remove &amp; spin #" + (topNPicked + 2)
        : "Finish 🏆";
      actions.innerHTML =
        '<button class="btn primary" type="button" id="gw-winner-next">' + nextLabel + '</button>' +
        '<button class="btn" type="button" id="gw-winner-keep">Keep &amp; spin again</button>';
      document.getElementById("gw-winner-next").addEventListener("click", function () { closeWinner(true); });
      document.getElementById("gw-winner-keep").addEventListener("click", function () { closeWinner(false); });
    } else {
      label.textContent = "🎉 Winner!";
      var rmFirst = settings.removeWinner;
      actions.innerHTML =
        '<button class="btn' + (rmFirst ? ' primary' : '') + '" type="button" id="gw-winner-next">Remove &amp; spin again</button>' +
        '<button class="btn' + (rmFirst ? '' : ' primary') + '" type="button" id="gw-winner-keep">Keep &amp; spin again</button>';
      document.getElementById("gw-winner-next").addEventListener("click", function () { closeWinner(true); });
      document.getElementById("gw-winner-keep").addEventListener("click", function () { closeWinner(false); });
    }

    var overlay = document.getElementById("gw-winner-overlay");
    overlay.hidden = false;
    overlay.dataset.winnerId = p.id;
    var firstBtn = actions.querySelector(".btn.primary") || actions.querySelector(".btn");
    if (firstBtn) try { firstBtn.focus({ preventScroll: true }); } catch (e) {}
  }

  function closeWinner(remove) {
    stopConfStream();
    var overlay = document.getElementById("gw-winner-overlay");
    var id      = parseInt(overlay.dataset.winnerId);
    var p       = participants.find(function (x) { return x.id === id; });

    overlay.hidden = true;
    overlay.dataset.winnerId = "";

    if (!p) { afterWinnerClose(false); return; }

    if (remove) {
      p.eliminated = true;
      round++;
      document.getElementById("gw-round").textContent = round;
    }

    if (mode === "laststanding" && remove) {
      addToLog(p, true); /* eliminated — log with ✕ label */
      var remaining = pool();
      updateCountUI(); renderEntryList(); draw();
      if (remaining.length === 1) {
        lsRunning = false; updateStopBtn();
        setTimeout(function () { showGrandWinner(remaining[0]); }, 300);
        return;
      } else if (remaining.length === 0) {
        lsRunning = false; updateStopBtn();
        spinBtn.disabled = false; startIdle(); return;
      }
      if (!lsRunning) { /* stopped mid-loop */
        spinBtn.disabled = false; startIdle(); return;
      }
      spinBtn.disabled = true;
      setTimeout(function () { doSpin(); }, 1200);
      return;
    }

    addToLog(p, false);

    if (mode === "topn" && remove) {
      topNPicked++;
      updateTopNProgress();
      updateCountUI(); renderEntryList(); draw();
      if (topNPicked >= topNCount) {
        spinBtn.disabled = true; setSpinLabel("Done!"); topNDone = true;
        startIdle(); return;
      }
    }

    updateCountUI(); renderEntryList(); draw();
    spinBtn.disabled = false;
    startIdle();
  }

  /* ── Grand winner ───────────────────────────────────────────── */
  function showGrandWinner(p) {
    addToLog(p, false); /* grand winner → gold #1 entry in log */
    playWinSound(true);
    if (settings.confetti) {
      launchBurst(true);
      setTimeout(startConfStream, 400);
    }

    var wrap = document.getElementById("gw-grand-photo-wrap");
    wrap.innerHTML = "";
    if (images[p.id]) {
      var av = buildAvatar(p, 96);
      av.className = "gw-grand-photo";
      av.style.cssText = "";
      wrap.appendChild(av);
    }

    document.getElementById("gw-grand-name").textContent = p.name;
    document.getElementById("gw-grand-sub").textContent =
      "Survived " + (participants.length - 1) + (participants.length - 1 === 1 ? " round" : " rounds");

    document.getElementById("gw-grand-overlay").hidden = false;
    spinBtn.disabled = true;
    updateCountUI(); renderEntryList(); draw();
  }

  /* ── Build avatar element ────────────────────────────────────── */
  function buildAvatar(p, size) {
    var colors = MOODS[settings.mood];
    var el;
    if (images[p.id]) {
      el = document.createElement("img");
      el.src = images[p.id].src; el.alt = p.name;
      el.className = "gw-winner-photo";
      el.style.cssText = "width:" + size + "px;height:" + size + "px;box-shadow:0 0 24px rgba(255,215,0,0.6)";
    } else {
      el = document.createElement("div");
      el.className = "gw-winner-initial";
      el.style.cssText = "width:" + size + "px;height:" + size + "px;" +
        "font-size:" + Math.round(size * 0.4) + "px;" +
        "background:linear-gradient(135deg," + colors[0] + "," + (colors[3] || colors[0]) + ");" +
        "box-shadow:0 0 24px rgba(255,215,0,0.6)";
      el.textContent = p.name.charAt(0).toUpperCase();
    }
    return el;
  }

  /* ── Small helpers: toast, prize, spin label ─────────────────── */
  var toastTimer = null;
  function toast(msg) {
    var el = $("gw-toast");
    if (!el) return;
    el.textContent = msg; el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2800);
  }
  function currentPrize() { var el = $("gw-prize"); return el ? el.value.replace(/\s+/g, " ").trim() : ""; }
  function setSpinLabel(txt) { var l = spinBtn && spinBtn.querySelector(".gw-spin-label"); if (l) l.textContent = txt; }
  function focusBulk() { var b = $("gw-bulk"); if (b && b.offsetParent !== null) try { b.focus({ preventScroll: true }); } catch (e) {} }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function timeStr(t) { var d = new Date(t); return pad2(d.getHours()) + ":" + pad2(d.getMinutes()); }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }
  function legacyCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;top:-100px;opacity:0";
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand("copy"); document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }
  window.gwCopyText = copyText;

  /* ── Winners log (rendered under the wheel) ──────────────────── */
  function addToLog(p, isElim) {
    var rank = isElim ? 0 : logEntries.filter(function (e) { return !e.elim; }).length + 1;
    logEntries.push({ id: p.id, name: p.name, elim: !!isElim, rank: rank, t: Date.now(), prize: isElim ? "" : currentPrize() });
    renderLog(true);
  }

  function renderLog(animateNewest) {
    var wrap = $("gw-log-wrap"), log = $("gw-log");
    if (!wrap || !log) return;
    wrap.hidden = logEntries.length === 0;
    var cnt = $("gw-log-count"); if (cnt) cnt.textContent = logEntries.length;
    log.innerHTML = "";
    for (var i = logEntries.length - 1; i >= 0; i--) {            /* newest first */
      var e = logEntries[i];
      var div = document.createElement("div");
      div.className = "gw-log-entry" + (e.elim ? " gw-log-elim" : "") + (animateNewest && i === logEntries.length - 1 ? " gw-new" : "");
      div.dataset.rank = e.elim ? "x" : e.rank <= 3 ? String(e.rank) : "n";

      var rk = document.createElement("div"); rk.className = "gw-log-rank";
      rk.textContent = e.elim ? "✕" : "#" + e.rank;
      div.appendChild(rk);

      if (images[e.id]) {
        var av = document.createElement("img"); av.className = "gw-log-avatar";
        av.src = images[e.id].src; av.alt = "";
        div.appendChild(av);
      }

      var main = document.createElement("div"); main.className = "gw-log-main";
      var name = document.createElement("div"); name.className = "gw-log-name";
      var nm = document.createElement("span"); nm.textContent = e.name; nm.style.cssText = "overflow:hidden;text-overflow:ellipsis";
      name.appendChild(nm);
      if (e.elim) {
        var badge = document.createElement("span"); badge.className = "gw-log-elim-badge"; badge.textContent = "eliminated";
        name.appendChild(badge);
      }
      var sub = document.createElement("div"); sub.className = "gw-log-sub";
      sub.textContent = timeStr(e.t) + (e.prize ? " · " + e.prize : "");
      main.appendChild(name); main.appendChild(sub);
      div.appendChild(main);
      log.appendChild(div);
    }
  }

  function winnersOnly() {
    return logEntries.filter(function (e) { return !e.elim; }).sort(function (a, b) { return a.rank - b.rank; });
  }
  function logAsText() {
    var w = winnersOnly();
    if (!w.length) w = logEntries.slice();
    return w.map(function (e, i) { return (e.elim ? "x " : (e.rank || i + 1) + ". ") + e.name + (e.prize ? " (" + e.prize + ")" : ""); }).join("\n");
  }
  function csvCell(v) {
    v = String(v == null ? "" : v);
    if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;               /* stop spreadsheet formula injection */
    return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  function downloadCSV(filename, rows) {
    var csv = "﻿" + rows.map(function (r) { return r.map(csvCell).join(","); }).join("\r\n");
    var url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    var a = document.createElement("a");
    a.href = url; a.download = filename; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 800);
  }
  window.gwDownloadCSV = downloadCSV;
  function today() { var d = new Date(); return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); }

  function wireLogButtons() {
    var copyBtn = $("gw-copy-log"), dlBtn = $("gw-dl-log"), clrBtn = $("gw-clear-log");
    if (copyBtn) copyBtn.addEventListener("click", function () {
      if (!logEntries.length) return;
      copyText(logAsText()).then(function (ok) { toast(ok ? "Winners copied to clipboard" : "Could not copy. Select the names and copy manually."); });
    });
    if (dlBtn) dlBtn.addEventListener("click", function () {
      if (!logEntries.length) return;
      var rows = [["Rank", "Name", "Result", "Prize", "Time"]];
      logEntries.forEach(function (e) {
        rows.push([e.elim ? "" : e.rank, e.name, e.elim ? "eliminated" : "winner", e.prize, new Date(e.t).toISOString()]);
      });
      downloadCSV("giveaway-winners-" + today() + ".csv", rows);
      toast("Winners downloaded");
    });
    if (clrBtn) clrBtn.addEventListener("click", function () { logEntries = []; renderLog(); });
  }

  /* ── Saved list (offline picker only) ────────────────────────── */
  var isLive = !!(appEl && appEl.dataset.live);
  var saveTimer = null;
  function saveNames() {
    if (isLive) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try {
        if (!participants.length) localStorage.removeItem(N_KEY);
        else localStorage.setItem(N_KEY, JSON.stringify(participants.slice(0, 5000).map(function (p) { return p.name; })));
      } catch (e) {}
    }, 250);
  }

  /* ── Participant management ──────────────────────────────────── */
  /* Core adder: takes finished names (no splitting) and reports what happened. */
  function addNameList(list) {
    var added = 0, skipped = 0;
    var seen = {};
    if (settings.deduplicate) participants.forEach(function (p) { seen[p.name.toLowerCase()] = true; });
    list.forEach(function (raw) {
      var name = String(raw == null ? "" : raw).replace(/\s+/g, " ").trim();
      if (!name) return;
      if (name.length > 120) name = name.slice(0, 120);
      if (settings.deduplicate) {
        var k = name.toLowerCase();
        if (seen[k]) { skipped++; return; }
        seen[k] = true;
      }
      participants.push({ id: nextId++, name: name, eliminated: false });
      added++;
    });
    return { added: added, skipped: skipped };
  }

  function addParticipants(raw) {
    var res = addNameList(raw.split(/[,\n\r]+/));
    refreshAll();
    var msg = res.added ? "Added " + res.added + (res.added === 1 ? " name" : " names") : "No new names added";
    if (res.skipped) msg += " · " + res.skipped + (res.skipped === 1 ? " duplicate" : " duplicates") + " skipped";
    toast(msg);
    return res;
  }

  /* Add exactly one participant, keeping commas/newlines inside the name (used by the live page,
     where names come from the database and must not be split into several entries). */
  window.gwAddParticipantExact = function (name) {
    name = String(name == null ? "" : name).replace(/\s+/g, " ").trim();
    if (!name) return false;
    if (settings.deduplicate) {
      var lower = name.toLowerCase();
      if (participants.some(function (p) { return p.name.toLowerCase() === lower; })) return false;
    }
    participants.push({ id: nextId++, name: name, eliminated: false });
    updateCountUI();
    queueRefresh();
    return true;
  };

  /* Many names can arrive in one go (live page): redraw once, not once per name */
  var refreshQueued = false;
  function queueRefresh() {
    if (refreshQueued) return;
    refreshQueued = true;
    setTimeout(function () { refreshQueued = false; refreshAll(); }, 0);
  }
  function refreshAll() { renderEntryList(); updateCountUI(); draw(); saveNames(); }

  function removeParticipant(id) {
    participants = participants.filter(function (p) { return p.id !== id; });
    delete images[id]; delete photoDatas[id];
    refreshAll();
  }

  function shuffleParticipants() {
    var active = participants.filter(function (p) { return !p.eliminated; });
    var elim   = participants.filter(function (p) { return p.eliminated; });
    for (var i = active.length - 1; i > 0; i--) {
      var j = secRandInt(i + 1); var tmp = active[i]; active[i] = active[j]; active[j] = tmp;
    }
    participants = active.concat(elim);
    renderEntryList(); draw(); saveNames();
    if (active.length > 1) toast("Order shuffled");
  }

  function resetEliminated() {
    participants.forEach(function (p) { p.eliminated = false; });
    lsRunning = false; updateStopBtn();
    round = 1; topNPicked = 0;
    $("gw-round").textContent = "1";
    if (topNDone) { setSpinLabel("Spin"); topNDone = false; }
    spinBtn.disabled = false;
    updateTopNProgress(); renderEntryList(); updateCountUI(); draw();
    startIdle();
  }

  function clearAll() {
    participants = []; images = {}; photoDatas = {}; logEntries = [];
    round = 1; topNPicked = 0; searchTerm = "";
    var si = $("gw-search"); if (si) si.value = "";
    renderLog();
    $("gw-round").textContent = "1";
    if (topNDone) { setSpinLabel("Spin"); topNDone = false; }
    spinBtn.disabled = false;
    updateTopNProgress(); renderEntryList(); updateCountUI(); draw(); saveNames();
  }

  /* ── Entry list ─────────────────────────────────────────────── */
  var emptyEl = $("gw-empty");
  var CAM_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>';

  function renderEntryList() {
    var list = $("gw-entry-list");
    list.innerHTML = "";
    var sw = $("gw-search-wrap");
    if (sw) {
      sw.hidden = participants.length <= 8;
      if (sw.hidden && searchTerm) { searchTerm = ""; var si = $("gw-search"); if (si) si.value = ""; }
    }
    if (participants.length === 0) { if (emptyEl) list.appendChild(emptyEl); return; }

    var colors = MOODS[settings.mood];
    var term = searchTerm.toLowerCase();
    var poolIdx = 0, shown = 0;
    participants.forEach(function (p) {
      var colorIdx = p.eliminated ? -1 : poolIdx++;           /* same colour as the wheel slice */
      if (term && p.name.toLowerCase().indexOf(term) < 0) return;
      shown++;

      var div = document.createElement("div");
      div.className = "gw-entry" + (p.eliminated ? " eliminated" : "");

      var photoWrap = document.createElement("div");
      photoWrap.className = "gw-entry-photo-wrap"; photoWrap.title = "Add a photo";
      photoWrap.setAttribute("role", "button"); photoWrap.tabIndex = 0;
      photoWrap.setAttribute("aria-label", "Add a photo for " + p.name);

      if (images[p.id]) {
        var img = document.createElement("img"); img.className = "gw-entry-avatar";
        img.src = images[p.id].src; img.alt = ""; photoWrap.appendChild(img);
      } else {
        var init = document.createElement("div"); init.className = "gw-entry-initial";
        init.style.background = colorIdx < 0 ? "#6b7585" : colors[colorIdx % colors.length];
        init.textContent = p.name.charAt(0).toUpperCase();
        photoWrap.appendChild(init);
      }

      var hint = document.createElement("div"); hint.className = "gw-entry-photo-hint";
      hint.innerHTML = CAM_SVG; photoWrap.appendChild(hint);

      var fileIn = document.createElement("input"); fileIn.type = "file"; fileIn.accept = "image/*";
      fileIn.className = "gw-entry-photo-input"; fileIn.tabIndex = -1; photoWrap.appendChild(fileIn);

      photoWrap.addEventListener("click", function (e) { if (e.target !== fileIn) fileIn.click(); });
      photoWrap.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileIn.click(); }
      });
      fileIn.addEventListener("change", function () {
        var file = fileIn.files[0];
        if (!file) return;
        if (file.size > 6 * 1024 * 1024) { toast("That photo is too big (max 6 MB)."); return; }
        var reader = new FileReader();
        reader.onload = function (ev) {
          photoDatas[p.id] = ev.target.result;
          var imgEl = new Image();
          imgEl.onload = function () { images[p.id] = imgEl; renderEntryList(); draw(); };
          imgEl.src = ev.target.result;
        };
        reader.readAsDataURL(file);
      });

      var nameIn = document.createElement("input"); nameIn.type = "text";
      nameIn.className = "gw-entry-name-input"; nameIn.value = p.name; nameIn.maxLength = 120;
      nameIn.setAttribute("aria-label", "Name");
      nameIn.addEventListener("input", function () { p.name = nameIn.value || p.name; draw(); saveNames(); });

      var rem = document.createElement("button"); rem.className = "gw-entry-remove";
      rem.type = "button"; rem.innerHTML = "&times;"; rem.title = "Remove"; rem.setAttribute("aria-label", "Remove " + p.name);
      rem.addEventListener("click", function () { removeParticipant(p.id); });

      div.appendChild(photoWrap); div.appendChild(nameIn); div.appendChild(rem);
      list.appendChild(div);
    });
    if (!shown) {
      var nm = document.createElement("div"); nm.className = "gw-nomatch"; nm.textContent = "No names match “" + searchTerm + "”";
      list.appendChild(nm);
    }
  }

  /* ── Count / progress UI ────────────────────────────────────── */
  function updateCountUI() {
    $("gw-count").textContent      = participants.length;
    $("gw-left-count").textContent = pool().length;
  }

  function updateTopNProgress() {
    var prog = $("gw-topn-progress");
    if (!prog) return;
    if (mode === "topn") {
      prog.textContent = topNPicked + " / " + topNCount + " picked"; prog.hidden = false;
    } else { prog.hidden = true; }
  }

  /* ── Tabs ───────────────────────────────────────────────────── */
  function showTab(name) {
    if (name === "game") gameChosen = true;      /* they have looked at the Game tab, no need to ask */
    document.querySelectorAll(".gw-tab").forEach(function (t) {
      var on = t.dataset.tab === name;
      t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1;
    });
    document.querySelectorAll(".gw-pane").forEach(function (pn) { pn.hidden = pn.dataset.pane !== name; });
  }
  (function wireTabs() {
    var list = document.querySelector(".gw-tabs");
    if (!list) return;
    list.addEventListener("click", function (e) {
      var t = e.target.closest(".gw-tab"); if (t) showTab(t.dataset.tab);
    });
    list.addEventListener("keydown", function (e) {
      var keys = { ArrowRight: 1, ArrowLeft: -1, Home: "first", End: "last" };
      if (!(e.key in keys)) return;
      var all = Array.prototype.slice.call(list.querySelectorAll(".gw-tab"));
      var cur = all.indexOf(document.activeElement); if (cur < 0) cur = 0;
      var next = keys[e.key] === "first" ? 0 : keys[e.key] === "last" ? all.length - 1 : (cur + keys[e.key] + all.length) % all.length;
      e.preventDefault(); showTab(all[next].dataset.tab); all[next].focus();
    });
  })();

  /* ── Fullscreen ─────────────────────────────────────────────── */
  var fsBtn  = $("gw-fs");

  fsBtn.addEventListener("click", function () {
    unlockAudio();
    if (!isFill && !document.fullscreenElement) {
      if (!gate("fs")) return;                  /* the Game tab is hidden in full screen, so ask before going there */
      if (appEl.requestFullscreen) appEl.requestFullscreen().catch(function () { goFill(); });
      else goFill();
    } else exitFs();
  });
  document.addEventListener("fullscreenchange", function () {
    if (!document.fullscreenElement && !isFill) updateFsUI(false);
    else if (document.fullscreenElement) updateFsUI(true);
    relayout();
  });
  function relayout() { sizeCanvas(); draw(); requestAnimationFrame(function () { sizeCanvas(); draw(); }); }
  function goFill() { isFill = true; appEl.classList.add("is-fill"); updateFsUI(true); relayout(); }
  function exitFs() {
    if (document.fullscreenElement) document.exitFullscreen();
    if (isFill) { isFill = false; appEl.classList.remove("is-fill"); }
    updateFsUI(false);
    relayout();
  }
  function updateFsUI(on) {
    /* SVG elements have no .hidden property, so toggle the attribute itself */
    fsBtn.querySelector(".ico-expand").toggleAttribute("hidden", on);
    fsBtn.querySelector(".ico-shrink").toggleAttribute("hidden", !on);
    fsBtn.querySelector(".fs-label").textContent = on ? "Exit" : "Full screen";
    fsBtn.setAttribute("aria-label", on ? "Exit full screen" : "Full screen");
    fsBtn.title = on ? "Exit full screen (Esc)" : "Full screen (F)";
  }

  /* ── Mood/Theme wiring ──────────────────────────────────────── */
  function wireMoodContainer(container) {
    container.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-mood]");
      if (!btn) return;
      settings.mood = btn.dataset.mood;
      gameChosen = true;
      saveSettings();
      document.querySelectorAll("[data-mood]").forEach(function (b) {
        b.setAttribute("aria-pressed", String(b.dataset.mood === btn.dataset.mood));
      });
      appEl.dataset.theme = settings.mood;
      fitCache = {}; fitCount = 0;
      renderEntryList(); draw(); updateChip();
    });
  }
  wireMoodContainer($("gw-moods"));
  wireMoodContainer($("gw-game-moods"));
  wireMoodContainer($("gw-pick-moods"));
  wireMoodContainer($("gw-pick-game-moods"));

  /* ── Mode wiring ────────────────────────────────────────────── */
  function applyMode(m, byUser) {
    if (!MODE_NAMES[m]) return;
    mode = m;
    if (byUser) { gameChosen = true; saveChoice(); }
    appEl.dataset.mode = mode;
    document.querySelectorAll(".gw-modes [data-mode]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
    });
    $("gw-topn-row").hidden = (mode !== "topn");
    $("gw-pick-topn-row").hidden = (mode !== "topn");
    topNPicked = 0; updateTopNProgress();
    if (topNDone) { setSpinLabel("Spin"); topNDone = false; }
    spinBtn.disabled = false;
    updateChip();
  }
  function onModeClick(e) {
    var btn = e.target.closest("[data-mode]");
    if (btn) applyMode(btn.dataset.mode, true);
  }
  $("gw-modes").addEventListener("click", onModeClick);
  $("gw-pick-modes").addEventListener("click", onModeClick);

  function setTopN(v, fromPick) {
    topNCount = Math.max(1, Math.min(50, parseInt(v) || 3));
    if (fromPick) $("gw-topn-count").value = topNCount; else if (document.activeElement !== $("gw-pick-topn")) $("gw-pick-topn").value = topNCount;
    topNPicked = 0; updateTopNProgress();
    if (topNDone) { setSpinLabel("Spin"); topNDone = false; spinBtn.disabled = false; }
    gameChosen = true; saveChoice(); updateChip();
  }
  $("gw-topn-count").addEventListener("input", function () { setTopN(this.value, false); });
  $("gw-pick-topn").addEventListener("input", function () { setTopN(this.value, true); });

  /* ── Settings wiring ────────────────────────────────────────── */
  document.querySelectorAll("[data-speed]").forEach(function (b) {
    b.addEventListener("click", function () {
      settings.speed = b.dataset.speed; saveSettings();
      document.querySelectorAll("[data-speed]").forEach(function (x) {
        x.setAttribute("aria-pressed", String(x === b));
      });
    });
  });
  $("gw-sound").addEventListener("change", function () { settings.sound = this.checked; saveSettings(); });
  $("gw-remove").addEventListener("change", function () { settings.removeWinner = this.checked; saveSettings(); });
  $("gw-dedup").addEventListener("change", function () { settings.deduplicate = this.checked; saveSettings(); });
  var confOpt = $("gw-confetti-opt");
  if (confOpt) confOpt.addEventListener("change", function () { settings.confetti = this.checked; saveSettings(); });

  function saveSettings() {
    try { localStorage.setItem(S_KEY, JSON.stringify(settings)); } catch (e) {}
  }
  function applySettings() {
    if (!MOODS[settings.mood]) settings.mood = "festive";           /* an old/garbled saved value must not break the wheel */
    document.querySelectorAll("[data-mood]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.mood === settings.mood));
    });
    document.querySelectorAll("[data-speed]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.speed === settings.speed));
    });
    $("gw-sound").checked  = !!settings.sound;
    $("gw-remove").checked = !!settings.removeWinner;
    $("gw-dedup").checked  = !!settings.deduplicate;
    if (confOpt) confOpt.checked = settings.confetti !== false;
    appEl.dataset.theme = settings.mood;
  }

  /* ── Button wiring ──────────────────────────────────────────── */
  var spinBtn = $("gw-spin");
  spinBtn.addEventListener("click", doSpin);
  canvas.addEventListener("click", function () { if (!busy) doSpin(); });

  $("gw-stop").addEventListener("click", stopLastStanding);

  function addFromBulk() {
    var ta = $("gw-bulk");
    var val = ta.value.trim();
    if (!val) { toast("Type or paste some names first."); return; }
    addParticipants(val); ta.value = "";
  }
  $("gw-add-bulk").addEventListener("click", addFromBulk);
  $("gw-bulk").addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); addFromBulk(); }
  });

  $("gw-shuffle").addEventListener("click", shuffleParticipants);
  $("gw-reset-elim").addEventListener("click", resetEliminated);
  $("gw-clear-all").addEventListener("click", function () {
    if (!participants.length || confirm("Remove all participants?")) clearAll();
  });

  var searchIn = $("gw-search");
  if (searchIn) searchIn.addEventListener("input", function () { searchTerm = searchIn.value.trim(); renderEntryList(); });

  /* Import names from a text or CSV file */
  (function wireImport() {
    var btn = $("gw-import"), file = $("gw-import-file");
    if (!btn || !file) return;
    btn.addEventListener("click", function () { file.click(); });
    file.addEventListener("change", function () {
      var f = file.files[0];
      file.value = "";
      if (!f) return;
      if (f.size > 2 * 1024 * 1024) { toast("That file is too big (max 2 MB)."); return; }
      var reader = new FileReader();
      reader.onload = function () {
        var text = String(reader.result || "").replace(/^﻿/, "");
        var list;
        if (/\.csv$/i.test(f.name)) {
          list = text.split(/\r?\n/).map(function (line) {
            var m = line.match(/^\s*(?:"((?:[^"]|"")*)"|([^,;\t]*))/);        /* first column only */
            return m ? (m[1] !== undefined ? m[1].replace(/""/g, '"') : m[2]) : "";
          });
          if (list.length && /^(names?|display ?names?|usernames?|participants?|entries)$/i.test(String(list[0]).trim())) list.shift();
        } else {
          list = text.split(/[,\n\r]+/);
        }
        var res = addNameList(list);
        refreshAll();
        showTab("entries");
        toast(res.added ? "Imported " + res.added + " names" + (res.skipped ? " · " + res.skipped + " duplicates skipped" : "") : "No new names found in that file");
      };
      reader.onerror = function () { toast("Could not read that file."); };
      reader.readAsText(f);
    });
  })();

  wireLogButtons();

  $("gw-grand-close").addEventListener("click", function () {
    stopConfStream();
    $("gw-grand-overlay").hidden = true;
    resetEliminated();
  });

  /* ── Choose-your-game sheet ─────────────────────────────────────
     People add their names and press Spin or Full screen without ever opening the Game tab, so the mode and theme
     get missed (and in full screen the settings are hidden). The first Spin / Full screen of a visit therefore opens
     this sheet; confirming it carries on with what they pressed. Looking at the Game tab, or changing a mode or
     theme anywhere, also counts as having chosen. "Don't ask me again" is remembered on this device. */
  var MODE_NAMES = { classic: "Classic", laststanding: "Last Standing", topn: "Top N" };
  var THEME_NAMES = { festive: "Festive", cool: "Cool", pastel: "Pastel", fire: "Fire", dark: "Dark", neon: "Neon", pubg: "PUBG", coc: "Clash", minecraft: "Minecraft", amogus: "Among Us" };
  /* The mode (and Top N count) the viewer picked is remembered across refreshes. Offline: one choice per device.
     Online (live wheel): one per giveaway, so it never leaks into another giveaway's wheel. */
  var MODE_KEY = "cnk-giveaway-mode";
  var savedChoice = null;
  function modeKey() {
    if (!isLive) return MODE_KEY;
    var id = ""; try { id = new URLSearchParams(location.search).get("id") || ""; } catch (e) {}
    return id ? MODE_KEY + ":" + id.slice(0, 64) : "";
  }
  function loadChoice() {
    var k = modeKey(); if (!k) return null;
    try {
      var v = JSON.parse(localStorage.getItem(k) || "null");
      if (v && MODE_NAMES[v.mode]) return { mode: v.mode, n: Math.max(1, Math.min(50, parseInt(v.n) || 3)) };
    } catch (e) {}
    return null;
  }
  function saveChoice() {
    var k = modeKey(); if (!k) return;
    savedChoice = { mode: mode, n: topNCount };
    try { localStorage.setItem(k, JSON.stringify(savedChoice)); } catch (e) {}
  }
  function restoreChoice() {
    savedChoice = loadChoice();
    if (!savedChoice) return;
    topNCount = savedChoice.n; $("gw-topn-count").value = topNCount; $("gw-pick-topn").value = topNCount;
    applyMode(savedChoice.mode, false);    /* restored, not newly chosen: the sheet still confirms it once per visit unless skipped */
  }
  var SKIP_KEY = "cnk-giveaway-skipgame";
  var gameChosen = false, pickAction = "", pickReturn = null;
  var pickEl = $("gw-pick");

  function skipPrompt() { try { return localStorage.getItem(SKIP_KEY) === "1"; } catch (e) { return false; } }
  function gate(action) {
    if (gameChosen || skipPrompt()) return true;
    openPick(action);
    return false;
  }
  function updateChip() {
    var m = $("gw-chip-mode"), t = $("gw-chip-theme"), sw = $("gw-chip-sw");
    if (!m || !t || !sw) return;
    m.textContent = mode === "topn" ? "Top " + topNCount : MODE_NAMES[mode];
    t.textContent = THEME_NAMES[settings.mood] || "Festive";
    var c = MOODS[settings.mood] || MOODS.festive;
    sw.style.background = "conic-gradient(" + c[0] + " 0 25%," + c[2] + " 0 50%," + c[4] + " 0 75%," + c[6] + " 0)";
    $("gw-gamechip").setAttribute("aria-label", "Game settings: " + m.textContent + " mode, " + t.textContent + " theme. Change.");
  }
  var PICK_TEXT = {
    spin: ["Ready to spin?", "Pick how this draw plays and how the wheel looks, then spin. You can change it later in the Game tab.", "Spin"],
    fs:   ["Before full screen", "The settings are hidden in full screen, so pick the mode and theme now.", "Full screen"],
    chip: ["Game settings", "Pick how this draw plays and how the wheel looks.", "Done"]
  };
  function openPick(action) {
    pickAction = PICK_TEXT[action] ? action : "chip";
    var tx = PICK_TEXT[pickAction];
    $("gw-pick-title").textContent = tx[0]; $("gw-pick-sub").textContent = tx[1]; $("gw-pick-go-label").textContent = tx[2];
    $("gw-pick-prize").value = currentPrize();
    $("gw-pick-topn").value = topNCount;
    $("gw-pick-skip").checked = skipPrompt();
    $("gw-pick-skip").closest(".gw-pick-skip").hidden = pickAction === "chip" && !skipPrompt();   /* nothing to untick unless it was ticked before */
    pickReturn = document.activeElement;
    pickEl.hidden = false;
    document.body.classList.add("gw-pick-open");
    var on = pickEl.querySelector('.gw-modes [aria-pressed="true"]') || $("gw-pick-go");
    try { on.focus({ preventScroll: true }); } catch (e) {}
  }
  function closePick(confirmed) {
    if (pickEl.hidden) return;
    var act = pickAction;
    pickEl.hidden = true;
    document.body.classList.remove("gw-pick-open");
    var skip = $("gw-pick-skip").checked;
    try { if (confirmed) { if (skip) localStorage.setItem(SKIP_KEY, "1"); else localStorage.removeItem(SKIP_KEY); } } catch (e) {}
    $("gw-prize").value = $("gw-pick-prize").value.slice(0, 80);
    if (confirmed) {
      gameChosen = true;
      if (act === "spin") { doSpin(); return; }
      if (act === "fs") { fsBtn.click(); return; }
    }
    if (pickReturn && pickReturn.focus && document.contains(pickReturn)) { try { pickReturn.focus({ preventScroll: true }); } catch (e) {} }
  }
  $("gw-gamechip").addEventListener("click", function () { openPick("chip"); });
  $("gw-pick-go").addEventListener("click", function () { closePick(true); });
  $("gw-pick-x").addEventListener("click", function () { closePick(false); });
  pickEl.addEventListener("pointerdown", function (e) { if (e.target === pickEl) closePick(false); });
  pickEl.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closePick(false); return; }
    if (e.key !== "Tab") return;
    var f = Array.prototype.filter.call(pickEl.querySelectorAll("button, input, [tabindex]:not([tabindex='-1'])"), function (x) { return !x.disabled && x.offsetParent !== null; });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  $("gw-pick-prize").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); closePick(true); } });
  $("gw-pick-prize").addEventListener("input", function () { $("gw-prize").value = this.value.slice(0, 80); });

  /* ── Keyboard: Space = spin, F = full screen, Esc = leave full screen ── */
  function overlayOpen() {
    return !$("gw-pick").hidden || !$("gw-winner-overlay").hidden || !$("gw-grand-overlay").hidden ||
           !!document.querySelector("#glv-details-modal:not([hidden]), #glv-qr-modal:not([hidden])");
  }
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && isFill) { exitFs(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    var t = e.target, tag = t && t.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (t && t.isContentEditable)) return;
    if (e.key === " " || e.code === "Space") {
      if (tag === "BUTTON" || tag === "A" || (t && t.getAttribute && t.getAttribute("role") === "tab")) return;   /* native activation */
      if (overlayOpen()) return;
      e.preventDefault();
      if (!busy && !spinBtn.disabled) doSpin();
    } else if (e.key === "f" || e.key === "F") {
      if (overlayOpen()) return;
      e.preventDefault(); fsBtn.click();
    }
  });

  window.addEventListener("resize", function () { sizeCanvas(); draw(); });
  if (window.ResizeObserver) {
    /* Catches everything window "resize" misses: browser zoom, the controls bar
       wrapping onto two lines, layout changes after fullscreen switches, etc. */
    var ro = new ResizeObserver(function () { sizeCanvas(); draw(); });
    ro.observe(wheelFrame);
    if (bottomBar) ro.observe(bottomBar);
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", function () { sizeCanvas(); draw(); });
  }

  /* Small API for the live page (it sets the mode and prize from the giveaway settings) */
  window.gwPicker = {
    setMode: function (m, n) {
      if (!MODE_NAMES[m]) return;
      if (isLive && savedChoice) return;   /* the host already chose a mode for this giveaway: theirs wins over the giveaway's default */
      if (n) { topNCount = Math.max(1, Math.min(50, parseInt(n) || 3)); $("gw-topn-count").value = topNCount; $("gw-pick-topn").value = topNCount; }
      applyMode(m, false);           /* set from the giveaway's own settings: the host still gets asked before the first spin */
      if (!isLive) saveChoice();     /* offline: this is "Load now" on an online giveaway's entries, which the person asked for */
    },
    setPrize: function (t) { var el = $("gw-prize"); if (el) el.value = String(t || "").slice(0, 80); },
    names: function () { return participants.map(function (p) { return p.name; }); },
    winners: function () { return winnersOnly().map(function (e) { return e.name; }); },
    toast: toast
  };

  /* ── Boot ───────────────────────────────────────────────────── */
  applySettings();
  restoreChoice();
  updateChip();
  sizeCanvas();
  updateCountUI();
  draw();
  startIdle();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fitCache = {}; fitCount = 0; draw(); });

  /* Bring back the list from the last visit (offline picker only) */
  if (!isLive) {
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(N_KEY) || "null"); } catch (e) {}
    if (Array.isArray(saved) && saved.length) {
      var back = addNameList(saved.filter(function (x) { return typeof x === "string"; }).slice(0, 5000));
      if (back.added) { refreshAll(); toast("Restored " + back.added + " names from your last visit"); }
    }
  }

  /* ── Entries sent over from an online giveaway ───────────────── */
  (function checkPickerLoad() {
    var load = null;
    try { load = JSON.parse(localStorage.getItem('gwPickerLoad') || 'null'); } catch (e) {}
    if (!load || !Array.isArray(load.names) || !load.names.length) return;
    var banner = $('gw-db-banner');
    if (!banner) return;
    $('gw-db-banner-text').textContent =
      load.names.length + ' entries from "' + (load.title || 'Giveaway') + '" are ready to load';
    banner.hidden = false;
    $('gw-db-load-now').addEventListener('click', function () {
      participants = []; images = {}; photoDatas = {}; nextId = 1; logEntries = []; round = 1; topNPicked = 0;
      renderLog();
      $('gw-round').textContent = '1';
      addNameList(load.names);
      refreshAll();
      if (load.prize && $('gw-prize')) $('gw-prize').value = String(load.prize).slice(0, 80);
      if (load.winners > 1 && window.gwPicker) window.gwPicker.setMode('topn', load.winners);
      toast('Loaded ' + participants.length + ' entries');
      try { localStorage.removeItem('gwPickerLoad'); } catch (e) {}
      banner.hidden = true;
    });
    $('gw-db-dismiss').addEventListener('click', function () {
      try { localStorage.removeItem('gwPickerLoad'); } catch (e) {}
      banner.hidden = true;
    });
  })();
})();
