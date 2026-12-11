/* Giveaway Picker v5 — duplicate remove, LS final-2 fix, log labels, stop button, fullscreen wheel-only */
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

  var lsRunning = false;   /* true while Last Standing auto-loop is active */

  var S_KEY = "cnk-giveaway-s4";
  var settings = { mood: "festive", sound: true, removeWinner: true, speed: "normal", deduplicate: true };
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
  var S = 600, C = S / 2, R = C - 10, TAU = Math.PI * 2;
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
  function draw() {
    var pts     = pool();
    var n       = pts.length;
    var colors  = MOODS[settings.mood];
    var textCol = MOOD_TEXT[settings.mood];
    var theme   = settings.mood;

    ctx.setTransform(canvas.width / S, 0, 0, canvas.width / S, 0, 0);
    ctx.clearRect(0, 0, S, S);

    /* ── FIXED: pointer segment detection ──
       Segment i starts at local angle (-π/2 + i*slice).
       Pointer is at world angle -π/2.
       Local angle of pointer = -π/2 - rot.
       Segment index = floor((-π/2 - rot - (-π/2)) / slice) = floor(-rot / slice)
       Normalised: topAngle = (-rot mod TAU + TAU) mod TAU               */
    var ptrColor = colors[0];
    if (n > 0) {
      var slice    = TAU / n;
      var topAngle = ((-rot) % TAU + TAU) % TAU;   /* ← fixed */
      var ptrIdx   = Math.floor(topAngle / slice) % n;
      ptrColor     = colors[ptrIdx % colors.length];
    }

    ctx.save();
    ctx.translate(C, C);
    ctx.rotate(rot);

    if (n === 0) {
      ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU);
      var emp = ctx.createRadialGradient(0, 0, 10, 0, 0, R);
      emp.addColorStop(0, "#3a3f47"); emp.addColorStop(1, "#23272b");
      ctx.fillStyle = emp; ctx.fill();
    } else {
      var slice = TAU / n;
      for (var i = 0; i < n; i++) {
        var a0  = -Math.PI / 2 + i * slice;
        var a1  = a0 + slice;
        var mid = a0 + slice / 2;
        var col = colors[i % colors.length];

        /* segment fill — theme-specific */
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, a0, a1); ctx.closePath();

        if (theme === "pubg") {
          var pg = ctx.createRadialGradient(0, 0, 8, 0, 0, R);
          pg.addColorStop(0, shadeHex(col, -25)); pg.addColorStop(1, col);
          ctx.fillStyle = pg;
        } else if (theme === "coc") {
          var cg = ctx.createRadialGradient(0, 0, 8, 0, 0, R);
          cg.addColorStop(0, col); cg.addColorStop(0.75, col); cg.addColorStop(1, shadeHex(col, 20));
          ctx.fillStyle = cg;
        } else if (theme === "minecraft") {
          ctx.fillStyle = col;
        } else {
          ctx.fillStyle = col;
        }
        ctx.fill();

        /* segment border */
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, a0, a1); ctx.closePath();
        if (theme === "pubg") {
          ctx.lineWidth = 3.5; ctx.strokeStyle = "rgba(0,0,0,0.55)";
        } else if (theme === "coc") {
          ctx.lineWidth = 3; ctx.strokeStyle = "rgba(218,165,32,0.65)";
        } else if (theme === "minecraft") {
          ctx.lineWidth = 4.5; ctx.strokeStyle = "#000000";
        } else {
          ctx.lineWidth = 2.5; ctx.strokeStyle = "rgba(255,255,255,0.3)";
        }
        ctx.stroke();

        /* avatar / initial */
        var midCos = Math.cos(mid), midSin = Math.sin(mid);
        var imgR   = Math.min(30, R * 0.22);
        var imgCx  = midCos * (R * 0.60);
        var imgCy  = midSin * (R * 0.60);

        if (images[pts[i].id]) {
          ctx.save();
          ctx.beginPath(); ctx.arc(imgCx, imgCy, imgR, 0, TAU); ctx.clip();
          ctx.drawImage(images[pts[i].id], imgCx - imgR, imgCy - imgR, imgR * 2, imgR * 2);
          ctx.restore();
          ctx.beginPath(); ctx.arc(imgCx, imgCy, imgR, 0, TAU);
          var ringCol = theme === "coc" ? "rgba(218,165,32,0.9)" : "rgba(255,255,255,0.8)";
          ctx.lineWidth = 2.5; ctx.strokeStyle = ringCol; ctx.stroke();
        } else {
          ctx.beginPath(); ctx.arc(imgCx, imgCy, imgR, 0, TAU);
          ctx.fillStyle = "rgba(0,0,0,0.22)"; ctx.fill();
          ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255,255,255,0.4)"; ctx.stroke();
          var fontFace = theme === "minecraft" ? "monospace" : "'Barlow Condensed','Arial Narrow',sans-serif";
          ctx.fillStyle = "rgba(255,255,255,0.92)";
          ctx.font = "bold " + (imgR * 1.1) + "px " + fontFace;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText(pts[i].name.charAt(0).toUpperCase(), imgCx, imgCy + 1);
        }

        /* name text */
        if (n <= 24) {
          var fs = n <= 6 ? 20 : n <= 12 ? 16 : n <= 18 ? 12 : 10;
          var tx = midCos * (R * 0.87), ty = midSin * (R * 0.87);
          ctx.save();
          ctx.translate(tx, ty);
          if (midCos >= 0) {
            ctx.rotate(mid); ctx.textAlign = "right";
            drawSegText(pts[i].name, fs, textCol, -(R * 0.05), 0, R * 0.28, theme);
          } else {
            ctx.rotate(mid + Math.PI); ctx.textAlign = "left";
            drawSegText(pts[i].name, fs, textCol, R * 0.05, 0, R * 0.28, theme);
          }
          ctx.restore();
        }
      }
    }

    ctx.restore();
    drawHub(theme);
    drawPointer(ptrColor, theme);
  }

  function drawSegText(name, fs, col, ox, oy, maxW, theme) {
    var ff = theme === "minecraft" ? "monospace" : "'Barlow Condensed','Arial Narrow',sans-serif";
    ctx.font = "700 " + fs + "px " + ff;
    ctx.fillStyle = col; ctx.textBaseline = "middle";
    var t = name;
    if (ctx.measureText(t).width > maxW) {
      while (t.length > 1 && ctx.measureText(t + "…").width > maxW) t = t.slice(0, -1);
      t += "…";
    }
    ctx.fillText(t, ox, oy);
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
    if (!pts.length) { alert("Add at least one participant first."); return; }
    if (mode === "topn" && topNPicked >= topNCount) {
      alert("All " + topNCount + " winners already picked! Reset to spin again."); return;
    }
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
      launchBurst(false);
      setTimeout(startConfStream, 400); /* streaming starts just after burst */
    }

    var wrap = document.getElementById("gw-winner-photo-wrap");
    wrap.innerHTML = "";
    wrap.appendChild(buildAvatar(p, 90));

    document.getElementById("gw-winner-name").textContent = p.name;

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
      actions.innerHTML =
        '<button class="btn primary" type="button" id="gw-winner-next">Remove &amp; spin again</button>' +
        '<button class="btn" type="button" id="gw-winner-keep">Keep &amp; spin again</button>';
      document.getElementById("gw-winner-next").addEventListener("click", function () { closeWinner(true); });
      document.getElementById("gw-winner-keep").addEventListener("click", function () { closeWinner(false); });
    }

    var overlay = document.getElementById("gw-winner-overlay");
    overlay.hidden = false;
    overlay.dataset.winnerId = p.id;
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
        spinBtn.disabled = true; spinBtn.textContent = "🏆 Done!";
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
    launchBurst(true);
    setTimeout(startConfStream, 400);

    var wrap = document.getElementById("gw-grand-photo-wrap");
    wrap.innerHTML = "";
    var av = buildAvatar(p, 100);
    av.className = av.tagName === "IMG" ? "gw-grand-photo" : "gw-grand-initial";
    wrap.appendChild(av);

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

  /* ── Winners log ─────────────────────────────────────────────── */
  function addToLog(p, isElim) {
    logEntries.push({ p: p, elim: !!isElim });
    document.getElementById("gw-log-wrap").hidden = false;
    var log = document.getElementById("gw-log");
    var div = document.createElement("div");
    div.className = "gw-log-entry" + (isElim ? " gw-log-elim" : "");

    var rank = document.createElement("div"); rank.className = "gw-log-rank";
    rank.textContent = isElim ? "✕" : "#" + logEntries.filter(function(e){ return !e.elim; }).length;

    var colors = MOODS[settings.mood];
    var avEl;
    if (images[p.id]) {
      avEl = document.createElement("img"); avEl.className = "gw-log-avatar";
      avEl.src = images[p.id].src; avEl.alt = p.name;
    } else {
      avEl = document.createElement("div"); avEl.className = "gw-log-initial";
      avEl.style.background = colors[logEntries.length % colors.length];
      avEl.textContent = p.name.charAt(0).toUpperCase();
    }

    var name = document.createElement("div"); name.className = "gw-log-name";
    name.textContent = p.name;

    if (isElim) {
      var badge = document.createElement("span"); badge.className = "gw-log-elim-badge";
      badge.textContent = "eliminated";
      name.appendChild(badge);
    }

    div.appendChild(rank); div.appendChild(avEl); div.appendChild(name);
    log.insertBefore(div, log.firstChild);
  }

  /* ── Participant management ──────────────────────────────────── */
  function addParticipants(raw) {
    var names = raw.split(/[,\n\r]+/).map(function (s) { return s.trim(); }).filter(Boolean);
    names.forEach(function (name) {
      if (settings.deduplicate) {
        var lower = name.toLowerCase();
        var exists = participants.some(function (p) { return p.name.toLowerCase() === lower; });
        if (exists) return;
      }
      participants.push({ id: nextId++, name: name, eliminated: false });
    });
    renderEntryList(); updateCountUI(); draw();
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
    renderEntryList(); updateCountUI(); draw();
    return true;
  };

  function removeParticipant(id) {
    participants = participants.filter(function (p) { return p.id !== id; });
    delete images[id]; delete photoDatas[id];
    renderEntryList(); updateCountUI(); draw();
  }

  function shuffleParticipants() {
    var active = participants.filter(function (p) { return !p.eliminated; });
    var elim   = participants.filter(function (p) { return p.eliminated; });
    for (var i = active.length - 1; i > 0; i--) {
      var j = secRandInt(i + 1); var tmp = active[i]; active[i] = active[j]; active[j] = tmp;
    }
    participants = active.concat(elim);
    renderEntryList(); draw();
  }

  function resetEliminated() {
    participants.forEach(function (p) { p.eliminated = false; });
    lsRunning = false; updateStopBtn();
    round = 1; topNPicked = 0;
    document.getElementById("gw-round").textContent = "1";
    if (spinBtn.textContent.indexOf("Done") > -1) spinBtn.textContent = "⚡ Spin";
    spinBtn.disabled = false;
    updateTopNProgress(); renderEntryList(); updateCountUI(); draw();
    startIdle();
  }

  function clearAll() {
    participants = []; images = {}; photoDatas = {}; logEntries = [];
    round = 1; topNPicked = 0;
    document.getElementById("gw-log").innerHTML = "";
    document.getElementById("gw-log-wrap").hidden = true;
    document.getElementById("gw-round").textContent = "1";
    if (spinBtn.textContent.indexOf("Done") > -1) spinBtn.textContent = "⚡ Spin";
    spinBtn.disabled = false;
    updateTopNProgress(); renderEntryList(); updateCountUI(); draw();
  }

  /* ── Entry list ─────────────────────────────────────────────── */
  function renderEntryList() {
    var list  = document.getElementById("gw-entry-list");
    var empty = document.getElementById("gw-empty");
    list.innerHTML = "";
    if (participants.length === 0) { list.appendChild(empty); return; }

    var colors = MOODS[settings.mood];
    participants.forEach(function (p, i) {
      var div = document.createElement("div");
      div.className = "gw-entry" + (p.eliminated ? " eliminated" : "");

      var photoWrap = document.createElement("div");
      photoWrap.className = "gw-entry-photo-wrap"; photoWrap.title = "Click to upload photo";

      if (images[p.id]) {
        var img = document.createElement("img"); img.className = "gw-entry-avatar";
        img.src = images[p.id].src; img.alt = p.name; photoWrap.appendChild(img);
      } else {
        var init = document.createElement("div"); init.className = "gw-entry-initial";
        init.style.background  = colors[i % colors.length];
        init.style.borderColor = "rgba(255,255,255,0.3)";
        init.textContent = p.name.charAt(0).toUpperCase();
        photoWrap.appendChild(init);
      }

      var hint = document.createElement("div"); hint.className = "gw-entry-photo-hint";
      hint.textContent = "📷"; photoWrap.appendChild(hint);

      var fileIn = document.createElement("input"); fileIn.type = "file"; fileIn.accept = "image/*";
      fileIn.className = "gw-entry-photo-input"; photoWrap.appendChild(fileIn);

      photoWrap.addEventListener("click", function (e) { if (e.target !== fileIn) fileIn.click(); });
      fileIn.addEventListener("change", function () {
        if (!fileIn.files[0]) return;
        var reader = new FileReader();
        reader.onload = function (ev) {
          photoDatas[p.id] = ev.target.result;
          var imgEl = new Image();
          imgEl.onload = function () { images[p.id] = imgEl; renderEntryList(); draw(); };
          imgEl.src = ev.target.result;
        };
        reader.readAsDataURL(fileIn.files[0]);
      });

      var nameIn = document.createElement("input"); nameIn.type = "text";
      nameIn.className = "gw-entry-name-input"; nameIn.value = p.name;
      nameIn.addEventListener("input", function () { p.name = nameIn.value || p.name; draw(); });

      var rem = document.createElement("button"); rem.className = "gw-entry-remove";
      rem.type = "button"; rem.innerHTML = "&times;";
      rem.addEventListener("click", function () { removeParticipant(p.id); });

      div.appendChild(photoWrap); div.appendChild(nameIn); div.appendChild(rem);
      list.appendChild(div);
    });
  }

  /* ── Count / progress UI ────────────────────────────────────── */
  function updateCountUI() {
    document.getElementById("gw-count").textContent      = participants.length;
    document.getElementById("gw-left-count").textContent = pool().length;
  }

  function updateTopNProgress() {
    var prog = document.getElementById("gw-topn-progress");
    if (!prog) return;
    if (mode === "topn") {
      prog.textContent = topNPicked + " / " + topNCount + " picked"; prog.hidden = false;
    } else { prog.hidden = true; }
  }

  /* ── Fullscreen ─────────────────────────────────────────────── */
  var fsBtn  = document.getElementById("gw-fs");

  fsBtn.addEventListener("click", function () {
    unlockAudio();
    if (!isFill && !document.fullscreenElement) {
      if (appEl.requestFullscreen) appEl.requestFullscreen().catch(function () { goFill(); });
      else goFill();
    } else exitFs();
  });
  document.addEventListener("fullscreenchange", function () {
    if (!document.fullscreenElement && !isFill) updateFsUI(false);
    else if (document.fullscreenElement) updateFsUI(true);
    relayout();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && isFill) exitFs();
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
  }

  /* ── Mood/Theme wiring ──────────────────────────────────────── */
  function wireMoodContainer(container) {
    container.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-mood]");
      if (!btn) return;
      settings.mood = btn.dataset.mood;
      saveSettings();
      document.querySelectorAll("[data-mood]").forEach(function (b) {
        b.setAttribute("aria-pressed", String(b === btn));
      });
      appEl.dataset.theme = settings.mood;
      renderEntryList(); draw();
    });
  }
  wireMoodContainer(document.getElementById("gw-moods"));
  wireMoodContainer(document.getElementById("gw-game-moods"));

  /* ── Mode wiring ────────────────────────────────────────────── */
  document.getElementById("gw-modes").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-mode]");
    if (!btn) return;
    mode = btn.dataset.mode;
    appEl.dataset.mode = mode;
    document.querySelectorAll("[data-mode]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b === btn));
    });
    document.getElementById("gw-topn-row").hidden = (mode !== "topn");
    topNPicked = 0; updateTopNProgress();
    if (spinBtn.textContent.indexOf("Done") > -1) spinBtn.textContent = "⚡ Spin";
    spinBtn.disabled = false;
  });

  document.getElementById("gw-topn-count").addEventListener("input", function () {
    topNCount = Math.max(1, parseInt(this.value) || 3);
    topNPicked = 0; updateTopNProgress();
  });

  /* ── Settings wiring ────────────────────────────────────────── */
  document.querySelectorAll("[data-speed]").forEach(function (b) {
    b.addEventListener("click", function () {
      settings.speed = b.dataset.speed; saveSettings();
      document.querySelectorAll("[data-speed]").forEach(function (x) {
        x.setAttribute("aria-pressed", String(x === b));
      });
    });
  });
  document.getElementById("gw-sound").addEventListener("change", function () {
    settings.sound = this.checked; saveSettings();
  });
  document.getElementById("gw-remove").addEventListener("change", function () {
    settings.removeWinner = this.checked; saveSettings();
  });
  document.getElementById("gw-dedup").addEventListener("change", function () {
    settings.deduplicate = this.checked; saveSettings();
  });

  function saveSettings() {
    try { localStorage.setItem(S_KEY, JSON.stringify(settings)); } catch (e) {}
  }
  function applySettings() {
    document.querySelectorAll("[data-mood]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.mood === settings.mood));
    });
    document.querySelectorAll("[data-speed]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.speed === settings.speed));
    });
    document.getElementById("gw-sound").checked  = settings.sound;
    document.getElementById("gw-remove").checked = settings.removeWinner;
    document.getElementById("gw-dedup").checked  = settings.deduplicate;
    appEl.dataset.theme = settings.mood;
  }

  /* ── Button wiring ──────────────────────────────────────────── */
  var spinBtn = document.getElementById("gw-spin");
  spinBtn.addEventListener("click", doSpin);
  canvas.addEventListener("click", function () { if (!busy) doSpin(); });

  document.getElementById("gw-stop").addEventListener("click", stopLastStanding);

  document.getElementById("gw-add-bulk").addEventListener("click", function () {
    var val = document.getElementById("gw-bulk").value.trim();
    if (!val) return;
    addParticipants(val); document.getElementById("gw-bulk").value = "";
  });
  document.getElementById("gw-bulk").addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      var val = this.value.trim();
      if (val) { addParticipants(val); this.value = ""; }
    }
  });

  document.getElementById("gw-shuffle").addEventListener("click", shuffleParticipants);
  document.getElementById("gw-reset-elim").addEventListener("click", resetEliminated);
  document.getElementById("gw-clear-all").addEventListener("click", function () {
    if (!participants.length || confirm("Remove all participants?")) clearAll();
  });

  document.getElementById("gw-clear-log").addEventListener("click", function () {
    logEntries = [];
    document.getElementById("gw-log").innerHTML = "";
    document.getElementById("gw-log-wrap").hidden = true;
  });

  document.getElementById("gw-grand-close").addEventListener("click", function () {
    stopConfStream();
    document.getElementById("gw-grand-overlay").hidden = true;
    resetEliminated();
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

  /* ── Boot ───────────────────────────────────────────────────── */
  applySettings();
  sizeCanvas();
  updateCountUI();
  draw();
  startIdle();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { draw(); });

  /* ── Giveaway DB load banner ─────────────────────────────────── */
  (function checkPickerLoad() {
    var load = null;
    try { load = JSON.parse(localStorage.getItem('gwPickerLoad') || 'null'); } catch(e) {}
    if (!load || !Array.isArray(load.names) || !load.names.length) return;
    var banner = document.getElementById('gw-db-banner');
    if (!banner) return;
    document.getElementById('gw-db-banner-text').textContent =
      load.names.length + ' entries from "' + (load.title || 'Giveaway') + '" ready to load';
    banner.hidden = false;
    document.getElementById('gw-db-load-now').addEventListener('click', function () {
      participants = []; nextId = 1; logEntries = [];
      document.getElementById('gw-log').innerHTML = '';
      document.getElementById('gw-log-wrap').hidden = true;
      addParticipants(load.names.join('\n'));
      try { localStorage.removeItem('gwPickerLoad'); } catch(e) {}
      banner.hidden = true;
    });
    document.getElementById('gw-db-dismiss').addEventListener('click', function () {
      try { localStorage.removeItem('gwPickerLoad'); } catch(e) {}
      banner.hidden = true;
    });
  })();
})();
