/* Giveaway Picker v3 — idle rotation, reactive pointer, modes, game themes */
(function () {
  "use strict";

  /* ── State ───────────────────────────────────────────────────── */
  var participants = [];
  var images       = {};      /* id → HTMLImageElement */
  var photoDatas   = {};      /* id → dataURL */
  var nextId       = 1;
  var round        = 1;
  var rot          = 0;
  var busy         = false;
  var mode         = "classic";   /* classic | laststanding | topn */
  var topNCount    = 3;
  var topNPicked   = 0;
  var logEntries   = [];

  var S_KEY = "cnk-giveaway-s3";
  var settings = { mood: "festive", sound: true, removeWinner: true, speed: "normal" };
  try {
    var sv = JSON.parse(localStorage.getItem(S_KEY));
    if (sv) settings = Object.assign(settings, sv);
  } catch (e) {}

  /* ── Color palettes ──────────────────────────────────────────── */
  var MOODS = {
    festive:   ["#FF6B6B","#FFA94D","#FFD43B","#51CF66","#4DABF7","#CC5DE8","#F783AC","#20C997"],
    cool:      ["#0EA5E9","#06B6D4","#38BDF8","#818CF8","#6366F1","#8B5CF6","#0284C7","#2DD4BF"],
    pastel:    ["#FFB3BA","#FFDFBA","#FFFFBA","#BAFFC9","#BAE1FF","#E8BAFF","#FFB3F7","#C9FFE5"],
    fire:      ["#FF0000","#FF4500","#FF6B00","#FF8C00","#FFA500","#FFD700","#FF1493","#FF69B4"],
    dark:      ["#4B0082","#191970","#006400","#8B0000","#2F4F4F","#4A235A","#003366","#0D4F3C"],
    neon:      ["#FF00FF","#00FFFF","#ADFF2F","#FF4500","#1E90FF","#FF1493","#7FFF00","#00FF7F"],
    /* Game themes */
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

  /* ── Canvas ──────────────────────────────────────────────────── */
  var canvas  = document.getElementById("gw-canvas");
  var ctx     = canvas.getContext("2d");
  var confCvs = document.getElementById("gw-confetti");
  var confCtx = confCvs.getContext("2d");
  var S = 600, C = S / 2, R = C - 10, TAU = Math.PI * 2;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function sizeCanvas() {
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    var px  = Math.round((canvas.clientWidth || 400) * dpr);
    canvas.width  = px; canvas.height  = px;
    confCvs.width = px; confCvs.height = px;
  }

  /* ── Pool (non-eliminated) ───────────────────────────────────── */
  function pool() { return participants.filter(function (p) { return !p.eliminated; }); }

  /* ── Draw ────────────────────────────────────────────────────── */
  function draw() {
    var pts    = pool();
    var n      = pts.length;
    var colors = MOODS[settings.mood];
    var textCol = MOOD_TEXT[settings.mood];

    ctx.setTransform(canvas.width / S, 0, 0, canvas.width / S, 0, 0);
    ctx.clearRect(0, 0, S, S);

    /* which segment is at the pointer (top = -π/2) */
    var ptrColor = colors[0];
    if (n > 0) {
      var slice    = TAU / n;
      var topAngle = ((-Math.PI / 2 - rot) % TAU + TAU) % TAU;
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

        /* segment fill */
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, a0, a1); ctx.closePath();
        ctx.fillStyle = col; ctx.fill();

        /* edge highlight */
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, a0, a1); ctx.closePath();
        ctx.lineWidth = 2.5; ctx.strokeStyle = "rgba(255,255,255,0.3)"; ctx.stroke();

        var midCos = Math.cos(mid), midSin = Math.sin(mid);
        var imgR   = Math.min(30, R * 0.22);
        var imgCx  = midCos * (R * 0.60);
        var imgCy  = midSin * (R * 0.60);

        /* avatar or initial */
        if (images[pts[i].id]) {
          ctx.save();
          ctx.beginPath(); ctx.arc(imgCx, imgCy, imgR, 0, TAU); ctx.clip();
          ctx.drawImage(images[pts[i].id], imgCx - imgR, imgCy - imgR, imgR * 2, imgR * 2);
          ctx.restore();
          ctx.beginPath(); ctx.arc(imgCx, imgCy, imgR, 0, TAU);
          ctx.lineWidth = 2.5; ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.stroke();
        } else {
          ctx.beginPath(); ctx.arc(imgCx, imgCy, imgR, 0, TAU);
          ctx.fillStyle = "rgba(0,0,0,0.22)"; ctx.fill();
          ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255,255,255,0.4)"; ctx.stroke();
          ctx.fillStyle = "rgba(255,255,255,0.92)";
          ctx.font = "bold " + (imgR * 1.1) + "px 'Barlow Condensed','Arial Narrow',sans-serif";
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText(pts[i].name.charAt(0).toUpperCase(), imgCx, imgCy + 1);
        }

        /* name text */
        if (n <= 24) {
          var fs       = n <= 6 ? 20 : n <= 12 ? 16 : n <= 18 ? 12 : 10;
          var textDist = R * 0.87;
          var tx = midCos * textDist, ty = midSin * textDist;

          ctx.save();
          ctx.translate(tx, ty);
          if (midCos >= 0) {
            ctx.rotate(mid); ctx.textAlign = "right";
            drawSegText(pts[i].name, fs, textCol, -(R * 0.05), 0, R * 0.28);
          } else {
            ctx.rotate(mid + Math.PI); ctx.textAlign = "left";
            drawSegText(pts[i].name, fs, textCol, R * 0.05, 0, R * 0.28);
          }
          ctx.restore();
        }
      }
    }

    ctx.restore();

    /* Hub */
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = 12;
    var hubGrad = ctx.createRadialGradient(C - 10, C - 10, 4, C, C, 44);
    hubGrad.addColorStop(0, "#777"); hubGrad.addColorStop(1, "#1a1a1a");
    ctx.beginPath(); ctx.arc(C, C, 44, 0, TAU);
    ctx.fillStyle = hubGrad; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = "rgba(255,255,255,0.3)"; ctx.stroke();
    ctx.restore();
    ctx.font = "26px sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("🎁", C, C + 1);

    /* Modern reactive pointer */
    drawPointer(ptrColor);
  }

  function drawPointer(col) {
    ctx.save();
    ctx.translate(C, 0);

    /* outer glow */
    ctx.shadowColor = col;
    ctx.shadowBlur  = 22;

    /* main triangle */
    ctx.beginPath();
    ctx.moveTo(-18, 2);
    ctx.lineTo(18, 2);
    ctx.lineTo(10, 48);
    ctx.lineTo(0, 54);
    ctx.lineTo(-10, 48);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();

    /* inner lighter highlight */
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.moveTo(-10, 6);
    ctx.lineTo(10, 6);
    ctx.lineTo(5, 34);
    ctx.lineTo(0, 38);
    ctx.lineTo(-5, 34);
    ctx.closePath();
    ctx.fillStyle = "rgba(255,255,255,0.28)";
    ctx.fill();

    /* border */
    ctx.beginPath();
    ctx.moveTo(-18, 2);
    ctx.lineTo(18, 2);
    ctx.lineTo(10, 48);
    ctx.lineTo(0, 54);
    ctx.lineTo(-10, 48);
    ctx.closePath();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.stroke();

    /* top cap */
    ctx.beginPath(); ctx.arc(0, 2, 10, 0, TAU);
    ctx.fillStyle = col; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.stroke();

    ctx.restore();
  }

  function drawSegText(name, fs, col, ox, oy, maxW) {
    ctx.font = "700 " + fs + "px 'Barlow Condensed','Arial Narrow',sans-serif";
    ctx.fillStyle = col; ctx.textBaseline = "middle";
    var t = name;
    if (ctx.measureText(t).width > maxW) {
      while (t.length > 1 && ctx.measureText(t + "…").width > maxW) t = t.slice(0, -1);
      t += "…";
    }
    ctx.fillText(t, ox, oy);
  }

  /* ── Idle rotation ───────────────────────────────────────────── */
  var idleRAF  = null;
  var IDLE_SPD = 0.00025; /* rad/ms — ~1 rev / 25 s */

  function startIdle() {
    if (busy || idleRAF) return;
    var last = null;
    function frame(now) {
      if (busy) { idleRAF = null; return; }
      if (last !== null) rot = (rot + IDLE_SPD * (now - last)) % TAU;
      last = now;
      draw();
      idleRAF = requestAnimationFrame(frame);
    }
    idleRAF = requestAnimationFrame(frame);
  }

  function stopIdle() {
    if (idleRAF) { cancelAnimationFrame(idleRAF); idleRAF = null; }
  }

  /* ── Spin animation ──────────────────────────────────────────── */
  var SPEEDS = { slow: 6200, normal: 4200, fast: 2600 };

  function spinTo(idx, done) {
    var pts = pool();
    if (!pts.length) return;
    var slice  = TAU / pts.length;
    var jitter = (Math.random() - 0.5) * slice * 0.5;
    var target = -((idx + 0.5) * slice + jitter);
    var from   = rot;
    var delta  = ((target - from) % TAU + TAU) % TAU;
    var extra  = (4 + Math.floor(Math.random() * 3)) * TAU;
    var to     = from + extra + delta;
    var dur    = reduceMotion ? 500 : (SPEEDS[settings.speed] || 4200);
    var t0 = null, lastSlice = -1;

    (function frame(now) {
      if (!t0) t0 = now;
      var p    = Math.min(1, (now - t0) / dur);
      var ease = 1 - Math.pow(1 - p, 4);
      rot = from + (to - from) * ease;

      /* tick sound on slice crossing */
      if (settings.sound && pts.length > 1) {
        var curSlice = Math.floor(((rot % TAU + TAU) % TAU) / slice);
        if (curSlice !== lastSlice) {
          lastSlice = curSlice;
          var speed = 1 - p;
          if (speed > 0.04) beep(500 + speed * 500, 18 + speed * 25, "square");
        }
      }
      draw();
      if (p < 1) { requestAnimationFrame(frame); }
      else { rot = to % TAU; draw(); done(); }
    })(performance.now());
  }

  /* ── Audio ───────────────────────────────────────────────────── */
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
  function fanfare(grand) {
    if (!settings.sound) return;
    var a = ac(); if (!a) return;
    var notes = grand
      ? [523, 659, 784, 1047, 1175, 1568]
      : [523, 659, 784, 1047];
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

  /* ── Confetti ────────────────────────────────────────────────── */
  var confParts = [];
  function launchConfetti(intense) {
    var dpr  = Math.min(window.devicePixelRatio || 1, 3);
    var cx   = confCvs.width / 2, cy = confCvs.height / 2;
    var cols = ["#FFD700","#FF6B6B","#51CF66","#4DABF7","#CC5DE8","#FFA94D","#F783AC"];
    var count = intense ? 140 : 90;
    confParts = [];
    for (var i = 0; i < count; i++) {
      var angle = Math.random() * TAU;
      var speed = (3 + Math.random() * (intense ? 7 : 5)) * dpr;
      confParts.push({
        x: cx, y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - speed * (intense ? 0.5 : 0.3),
        color: cols[i % cols.length],
        size: (4 + Math.random() * 7) * dpr,
        rot: Math.random() * TAU, rspd: (Math.random() - 0.5) * 0.2,
        life: 1
      });
    }
    animConf();
  }
  function animConf() {
    confCtx.clearRect(0, 0, confCvs.width, confCvs.height);
    var alive = false;
    confParts.forEach(function (p) {
      if (p.life <= 0) return;
      p.x += p.vx; p.y += p.vy;
      p.vy += 0.18 * (window.devicePixelRatio || 1);
      p.vx *= 0.99; p.rot += p.rspd; p.life -= 0.016;
      confCtx.save();
      confCtx.globalAlpha = Math.max(0, p.life);
      confCtx.translate(p.x, p.y); confCtx.rotate(p.rot);
      confCtx.fillStyle = p.color;
      confCtx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      confCtx.restore();
      if (p.life > 0) alive = true;
    });
    if (alive) requestAnimationFrame(animConf);
    else confCtx.clearRect(0, 0, confCvs.width, confCvs.height);
  }

  /* ── Spin / Run ──────────────────────────────────────────────── */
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

    var idx    = secRandInt(pts.length);
    var winner = pts[idx];

    spinTo(idx, function () {
      busy = false;
      showWinner(winner);
    });
  }

  function secRandInt(n) {
    var arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] % n;
  }

  /* ── Winner reveal ───────────────────────────────────────────── */
  function showWinner(p) {
    fanfare(false);
    launchConfetti(false);

    /* build photo/initial */
    var wrap = document.getElementById("gw-winner-photo-wrap");
    wrap.innerHTML = "";
    wrap.appendChild(buildAvatar(p, 90, true));

    document.getElementById("gw-winner-name").textContent = p.name;

    /* mode-specific overlay tweaks */
    var label   = document.getElementById("gw-winner-label");
    var actions = document.getElementById("gw-winner-actions");

    if (mode === "laststanding") {
      label.textContent = "🎉 Eliminated!";
      actions.innerHTML = '<button class="btn primary" type="button" id="gw-winner-next">Remove &amp; continue</button>';
      document.getElementById("gw-winner-next").addEventListener("click", function () { closeWinner(true); });
    } else if (mode === "topn") {
      var remaining = topNCount - topNPicked - 1;
      label.textContent = "🎉 Winner #" + (topNPicked + 1) + "!";
      var nextLabel = remaining > 0 ? "Remove &amp; spin #" + (topNPicked + 2) : "Finish 🏆";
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
    var overlay = document.getElementById("gw-winner-overlay");
    var id      = parseInt(overlay.dataset.winnerId);
    var p       = participants.find(function (x) { return x.id === id; });

    overlay.hidden = true;
    overlay.dataset.winnerId = "";

    if (!p) { afterClose(false, null); return; }

    addToLog(p);

    if (remove) {
      p.eliminated = true;
      round++;
      document.getElementById("gw-round").textContent = round;
    }

    if (mode === "laststanding" && remove) {
      var remaining = pool();
      updateCountUI(); renderEntryList(); draw();

      if (remaining.length === 1) {
        /* grand winner! */
        setTimeout(function () { showGrandWinner(remaining[0]); }, 300);
        return;
      } else if (remaining.length === 0) {
        spinBtn.disabled = false;
        startIdle();
        return;
      }
      /* auto-spin after short delay */
      spinBtn.disabled = true;
      setTimeout(function () { doSpin(); }, 1200);
      return;
    }

    if (mode === "topn" && remove) {
      topNPicked++;
      updateTopNProgress();
      updateCountUI(); renderEntryList(); draw();

      if (topNPicked >= topNCount) {
        /* all N winners picked */
        spinBtn.disabled = true;
        spinBtn.textContent = "🏆 Done!";
        startIdle();
        return;
      }
      spinBtn.disabled = false;
      startIdle();
      return;
    }

    updateCountUI(); renderEntryList(); draw();
    spinBtn.disabled = false;
    startIdle();
  }

  /* ── Grand winner (Last Standing) ────────────────────────────── */
  function showGrandWinner(p) {
    fanfare(true);
    launchConfetti(true);

    var wrap = document.getElementById("gw-grand-photo-wrap");
    wrap.innerHTML = "";
    wrap.appendChild(buildAvatar(p, 100, true));

    document.getElementById("gw-grand-name").textContent = p.name;
    document.getElementById("gw-grand-sub").textContent =
      "Survived " + (participants.length - 1) + " rounds";

    var overlay = document.getElementById("gw-grand-overlay");
    overlay.hidden = false;
    spinBtn.disabled = true;
    updateCountUI(); renderEntryList(); draw();
  }

  /* ── Build avatar element ────────────────────────────────────── */
  function buildAvatar(p, size, shadow) {
    var colors = MOODS[settings.mood];
    var el;
    if (images[p.id]) {
      el = document.createElement("img");
      el.src = images[p.id].src;
      el.alt = p.name;
      el.className = "gw-winner-photo";
      el.style.width  = size + "px";
      el.style.height = size + "px";
    } else {
      el = document.createElement("div");
      el.className = "gw-winner-initial";
      el.style.width  = size + "px";
      el.style.height = size + "px";
      el.style.fontSize = Math.round(size * 0.4) + "px";
      el.style.background = "linear-gradient(135deg," + (colors[0]) + "," + (colors[3] || colors[0]) + ")";
      el.textContent = p.name.charAt(0).toUpperCase();
    }
    if (shadow) el.style.boxShadow = "0 0 24px rgba(255,215,0,0.6)";
    return el;
  }

  /* ── Winners log ─────────────────────────────────────────────── */
  function addToLog(p) {
    logEntries.push(p);
    var logWrap = document.getElementById("gw-log-wrap");
    logWrap.hidden = false;
    var log  = document.getElementById("gw-log");
    var div  = document.createElement("div");
    div.className = "gw-log-entry";

    var rank = document.createElement("div");
    rank.className = "gw-log-rank";
    rank.textContent = "#" + logEntries.length;

    var colors = MOODS[settings.mood];
    var avEl;
    if (images[p.id]) {
      avEl = document.createElement("img");
      avEl.className = "gw-log-avatar";
      avEl.src = images[p.id].src; avEl.alt = p.name;
    } else {
      avEl = document.createElement("div");
      avEl.className = "gw-log-initial";
      avEl.style.background = colors[logEntries.length % colors.length];
      avEl.textContent = p.name.charAt(0).toUpperCase();
    }

    var name = document.createElement("div");
    name.className = "gw-log-name";
    name.textContent = p.name;

    div.appendChild(rank); div.appendChild(avEl); div.appendChild(name);
    log.insertBefore(div, log.firstChild);
  }

  /* ── Participant management ──────────────────────────────────── */
  function addParticipants(raw) {
    var names = raw.split(/[,\n\r]+/).map(function (s) { return s.trim(); }).filter(Boolean);
    names.forEach(function (name) {
      participants.push({ id: nextId++, name: name, eliminated: false });
    });
    renderEntryList(); updateCountUI(); draw();
  }

  function removeParticipant(id) {
    participants = participants.filter(function (p) { return p.id !== id; });
    delete images[id]; delete photoDatas[id];
    renderEntryList(); updateCountUI(); draw();
  }

  function shuffleParticipants() {
    var active = participants.filter(function (p) { return !p.eliminated; });
    var elim   = participants.filter(function (p) { return p.eliminated; });
    for (var i = active.length - 1; i > 0; i--) {
      var j = secRandInt(i + 1);
      var tmp = active[i]; active[i] = active[j]; active[j] = tmp;
    }
    participants = active.concat(elim);
    renderEntryList(); draw();
  }

  function resetEliminated() {
    participants.forEach(function (p) { p.eliminated = false; });
    round = 1; topNPicked = 0;
    document.getElementById("gw-round").textContent = "1";
    if (spinBtn.textContent.indexOf("Done") > -1) {
      spinBtn.textContent = "⚡ Spin";
    }
    spinBtn.disabled = false;
    updateTopNProgress();
    renderEntryList(); updateCountUI(); draw();
    startIdle();
  }

  function clearAll() {
    participants = []; images = {}; photoDatas = {};
    logEntries   = [];
    round = 1; topNPicked = 0;
    document.getElementById("gw-log").innerHTML = "";
    document.getElementById("gw-log-wrap").hidden = true;
    document.getElementById("gw-round").textContent = "1";
    if (spinBtn.textContent.indexOf("Done") > -1) spinBtn.textContent = "⚡ Spin";
    spinBtn.disabled = false;
    updateTopNProgress();
    renderEntryList(); updateCountUI(); draw();
  }

  /* ── Render entry list ───────────────────────────────────────── */
  function renderEntryList() {
    var list  = document.getElementById("gw-entry-list");
    var empty = document.getElementById("gw-empty");
    list.innerHTML = "";

    if (participants.length === 0) { list.appendChild(empty); return; }

    var colors = MOODS[settings.mood];
    participants.forEach(function (p, i) {
      var div = document.createElement("div");
      div.className = "gw-entry" + (p.eliminated ? " eliminated" : "");
      div.dataset.id = p.id;

      var photoWrap = document.createElement("div");
      photoWrap.className = "gw-entry-photo-wrap";
      photoWrap.title = "Click to upload photo";

      if (images[p.id]) {
        var img = document.createElement("img");
        img.className = "gw-entry-avatar";
        img.src = images[p.id].src; img.alt = p.name;
        photoWrap.appendChild(img);
      } else {
        var init = document.createElement("div");
        init.className = "gw-entry-initial";
        init.style.background   = colors[i % colors.length];
        init.style.borderColor  = "rgba(255,255,255,0.3)";
        init.textContent = p.name.charAt(0).toUpperCase();
        photoWrap.appendChild(init);
      }

      var hint = document.createElement("div");
      hint.className = "gw-entry-photo-hint"; hint.textContent = "📷";
      photoWrap.appendChild(hint);

      var fileIn = document.createElement("input");
      fileIn.type = "file"; fileIn.accept = "image/*";
      fileIn.className = "gw-entry-photo-input"; fileIn.dataset.id = p.id;
      photoWrap.appendChild(fileIn);

      photoWrap.addEventListener("click", function (e) { if (e.target !== fileIn) fileIn.click(); });
      fileIn.addEventListener("change", function () {
        if (!fileIn.files[0]) return;
        var reader = new FileReader();
        reader.onload = function (ev) {
          var src = ev.target.result;
          photoDatas[p.id] = src;
          var imgEl = new Image();
          imgEl.onload = function () { images[p.id] = imgEl; renderEntryList(); draw(); };
          imgEl.src = src;
        };
        reader.readAsDataURL(fileIn.files[0]);
      });

      var nameIn = document.createElement("input");
      nameIn.type = "text"; nameIn.className = "gw-entry-name-input"; nameIn.value = p.name;
      nameIn.addEventListener("input", function () { p.name = nameIn.value || p.name; draw(); });

      var rem = document.createElement("button");
      rem.className = "gw-entry-remove"; rem.type = "button";
      rem.setAttribute("aria-label", "Remove " + p.name);
      rem.innerHTML = "&times;";
      rem.addEventListener("click", function () { removeParticipant(p.id); });

      div.appendChild(photoWrap); div.appendChild(nameIn); div.appendChild(rem);
      list.appendChild(div);
    });
  }

  /* ── Count UI ────────────────────────────────────────────────── */
  function updateCountUI() {
    document.getElementById("gw-count").textContent      = participants.length;
    document.getElementById("gw-left-count").textContent = pool().length;
  }

  function updateTopNProgress() {
    var prog = document.getElementById("gw-topn-progress");
    if (!prog) return;
    if (mode === "topn") {
      prog.textContent = topNPicked + " / " + topNCount + " picked";
      prog.hidden = false;
    } else {
      prog.hidden = true;
    }
  }

  /* ── Fullscreen ──────────────────────────────────────────────── */
  var appEl  = document.getElementById("gw-app");
  var fsBtn  = document.getElementById("gw-fs");
  var isFill = false;

  fsBtn.addEventListener("click", function () {
    unlockAudio();
    if (!isFill && !document.fullscreenElement) {
      if (appEl.requestFullscreen) {
        appEl.requestFullscreen().catch(function () { goFill(); });
      } else goFill();
    } else {
      exitFs();
    }
  });
  document.addEventListener("fullscreenchange", function () {
    if (!document.fullscreenElement && !isFill) updateFsUI(false);
    else if (document.fullscreenElement) updateFsUI(true);
  });
  function goFill() { isFill = true; appEl.classList.add("is-fill"); updateFsUI(true); sizeCanvas(); draw(); }
  function exitFs() {
    if (document.fullscreenElement) document.exitFullscreen();
    if (isFill) { isFill = false; appEl.classList.remove("is-fill"); }
    updateFsUI(false);
  }
  function updateFsUI(on) {
    fsBtn.querySelector(".ico-expand").hidden = on;
    fsBtn.querySelector(".ico-shrink").hidden = !on;
    fsBtn.querySelector(".fs-label").textContent = on ? "Exit" : "Full screen";
  }

  /* ── Mood / Theme wiring ─────────────────────────────────────── */
  function wireMoodButtons(container) {
    container.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-mood]");
      if (!btn) return;
      settings.mood = btn.dataset.mood;
      saveSettings();
      /* deselect all mood buttons in both containers */
      document.querySelectorAll("[data-mood]").forEach(function (b) {
        b.setAttribute("aria-pressed", String(b === btn));
      });
      appEl.dataset.theme = settings.mood;
      renderEntryList(); draw();
    });
  }
  wireMoodButtons(document.getElementById("gw-moods"));
  wireMoodButtons(document.getElementById("gw-game-moods"));

  /* ── Mode wiring ─────────────────────────────────────────────── */
  document.getElementById("gw-modes").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-mode]");
    if (!btn) return;
    mode = btn.dataset.mode;
    appEl.dataset.mode = mode;

    document.querySelectorAll("[data-mode]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b === btn));
    });

    var topNRow = document.getElementById("gw-topn-row");
    topNRow.hidden = (mode !== "topn");
    topNPicked = 0;
    updateTopNProgress();

    /* reset spin button state if it was disabled from topn */
    if (spinBtn.textContent.indexOf("Done") > -1) spinBtn.textContent = "⚡ Spin";
    spinBtn.disabled = false;
  });

  document.getElementById("gw-topn-count").addEventListener("input", function () {
    topNCount = Math.max(1, parseInt(this.value) || 3);
    topNPicked = 0;
    updateTopNProgress();
  });

  /* ── Settings wiring ─────────────────────────────────────────── */
  document.querySelectorAll("[data-speed]").forEach(function (b) {
    b.addEventListener("click", function () {
      settings.speed = b.dataset.speed;
      saveSettings();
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
    appEl.dataset.theme = settings.mood;
  }

  /* ── Button wiring ───────────────────────────────────────────── */
  var spinBtn = document.getElementById("gw-spin");
  spinBtn.addEventListener("click", doSpin);
  canvas.addEventListener("click", function () { if (!busy) doSpin(); });

  document.getElementById("gw-add-bulk").addEventListener("click", function () {
    var val = document.getElementById("gw-bulk").value.trim();
    if (!val) return;
    addParticipants(val);
    document.getElementById("gw-bulk").value = "";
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
    document.getElementById("gw-grand-overlay").hidden = true;
    resetEliminated();
  });

  window.addEventListener("resize", function () { sizeCanvas(); draw(); });

  /* ── Boot ────────────────────────────────────────────────────── */
  applySettings();
  sizeCanvas();
  updateCountUI();
  draw();
  startIdle();

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { draw(); });
  }
})();
