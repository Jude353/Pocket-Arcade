/* Starfall: a touch-first space shooter. Drag to move. The ship fires on its own.
   Waves of enemies, power-ups, three lives, and a boss on every fifth wave. */
PocketArcade.register({
  id: "starfall",
  title: "Starfall",
  blurb: "Fly through waves of enemies, grab power-ups, and beat a boss every fifth wave. Drag to move. Your ship fires on its own.",
  tags: ["Shooter", "Single player", "Arcade"],
  players: "1 player",
  a: "#2b3a9a",
  b: "#0a0f1f",
  glyph: PocketArcade.glyph('<path d="M32 10 L48 50 L32 42 L16 50 Z"/>'),
  lowerIsBetter: false,
  format: function (v) { return v.toLocaleString() + " pts"; },
  mount: function (root, ctx) {
    var W = 360, H = 640;
    var FONT = "'Barlow Semi Condensed','Arial Narrow',sans-serif";
    root.style.background = "#070b16";
    root.innerHTML = '<div style="width:100%;height:100%;display:grid;place-items:center"><canvas id="sf-canvas" style="display:block;touch-action:none"></canvas></div>';
    var cv = root.querySelector("#sf-canvas");
    var c = cv.getContext("2d");
    var st = null, raf = 0, last = 0, dead = false, ptr = null, keys = {};
    var PK = { S: { col: "#ffd23f", label: "S" }, R: { col: "#ff6a47", label: "R" }, O: { col: "#66c0f4", label: "O" }, L: { col: "#5ee08a", label: "+" } };

    function rand(a, b) { return a + Math.random() * (b - a); }
    function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
    function near(a, b, rr) { var dx = a.x - b.x, dy = a.y - b.y; return dx * dx + dy * dy < rr * rr; }

    function resize() {
      var bw = root.clientWidth || W, bh = root.clientHeight || H;
      var s = Math.min(bw / W, bh / H), dpr = window.devicePixelRatio || 1;
      var cw = Math.max(1, Math.floor(W * s)), ch = Math.max(1, Math.floor(H * s));
      cv.style.width = cw + "px"; cv.style.height = ch + "px";
      cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    }

    function makeStars() {
      var a = [];
      for (var i = 0; i < 70; i++) a.push({ x: Math.random() * W, y: Math.random() * H, z: 0.3 + Math.random() * 0.9 });
      return a;
    }
    function newState(stars) {
      return {
        mode: "ready", t: 0, score: 0, lives: 3, wave: 0, over: 0, newBest: false,
        ship: { x: W / 2, y: H - 100, inv: 0, shield: 0, spread: 0, rapid: 0, cd: 0 },
        bullets: [], eb: [], en: [], pk: [], parts: [], stars: stars || makeStars(),
        q: [], qt: 0, gap: 0, banner: 0, bannerText: "", shake: 0
      };
    }
    function begin() {
      st = newState(st && st.stars);
      st.mode = "play";
      startWave(1);
    }

    /* ---------- waves and enemies ---------- */
    function startWave(n) {
      st.wave = n; st.q = []; st.qt = 0; st.gap = 0; st.banner = 2;
      st.bannerText = n % 5 === 0 ? "Boss incoming" : "Wave " + n;
      if (n % 5 === 0) {
        st.q.push({ at: 1.4, type: "boss", x: W / 2 });
      } else {
        var count = Math.min(30, 6 + n * 2), step = Math.max(0.35, 0.85 - n * 0.04);
        for (var i = 0; i < count; i++) {
          var r = Math.random(), type = "drone";
          if (n >= 3 && r < 0.18) type = "tank";
          else if (n >= 2 && r < 0.5) type = "zig";
          st.q.push({ at: 1 + i * step, type: type, x: rand(30, W - 30) });
        }
      }
    }
    function spawn(o) {
      var n = st.wave, e;
      if (o.type === "boss") {
        var hp = 50 + n * 6;
        e = { type: "boss", x: W / 2, y: -60, r: 38, hp: hp, max: hp, vy: 60, fire: 1.5, score: 500, col: "#d6473a" };
      } else if (o.type === "tank") {
        e = { type: "tank", x: o.x, y: -30, r: 17, hp: 4, max: 4, vy: 50, fire: rand(1, 2), score: 50, col: "#8e5bd6" };
      } else if (o.type === "zig") {
        e = { type: "zig", x: o.x, y: -20, x0: o.x, r: 12, hp: 1, max: 1, vy: 80 + n * 3, score: 20, col: "#f0b429" };
      } else {
        e = { type: "drone", x: o.x, y: -20, r: 12, hp: 1, max: 1, vy: 90 + n * 5, score: 10, col: "#e4572e" };
      }
      e.ph = Math.random() * 6; e.flash = 0;
      st.en.push(e);
    }
    function ebullet(x, y, vx, vy) { st.eb.push({ x: x, y: y, vx: vx, vy: vy, r: 4.5 }); }
    function aimed(e, speed) {
      var dx = st.ship.x - e.x, dy = st.ship.y - e.y, d = Math.hypot(dx, dy) || 1;
      ebullet(e.x, e.y + e.r * 0.6, dx / d * speed, dy / d * speed);
    }
    function bossFire(e) {
      var rage = e.hp < e.max / 2, n = rage ? 12 : 7, base = Math.random() * 6.28;
      for (var i = 0; i < n; i++) {
        var a = rage ? base + i * 6.2832 / n : Math.PI / 2 + (i - (n - 1) / 2) * 0.28;
        ebullet(e.x, e.y + e.r * 0.6, Math.cos(a) * 170, Math.sin(a) * 170);
      }
    }

    /* ---------- effects and drops ---------- */
    function explode(x, y, col, n) {
      for (var i = 0; i < n; i++) {
        var a = rand(0, 6.28), s = rand(40, 220), life = rand(0.3, 0.8);
        st.parts.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: life, max: life, col: col, size: rand(1.5, 3.5) });
      }
    }
    function drop(e) {
      var chance = e.type === "boss" ? 1 : e.type === "tank" ? 0.35 : 0.1;
      var n = e.type === "boss" ? 3 : 1;
      for (var i = 0; i < n; i++) {
        if (Math.random() >= chance) continue;
        var r = Math.random(), t = r < 0.34 ? "S" : r < 0.68 ? "R" : r < 0.9 ? "O" : "L";
        if (t === "L" && st.lives >= 3) t = "S";
        st.pk.push({ x: e.x + rand(-14, 14), y: e.y, type: t, r: 11 });
      }
    }
    function kill(e) {
      e.dead = true;
      st.score += e.score;
      explode(e.x, e.y, e.col, e.type === "boss" ? 70 : e.type === "tank" ? 24 : 12);
      if (e.type === "boss") st.shake = 0.6;
      drop(e);
    }
    function hurt() {
      var s = st.ship;
      if (s.inv > 0) return;
      if (s.shield > 0) { s.shield = 0; s.inv = 0.6; explode(s.x, s.y, "#66c0f4", 14); return; }
      st.lives -= 1; s.inv = 1.8; st.shake = 0.4; s.spread = 0; s.rapid = 0;
      explode(s.x, s.y, "#ffffff", 26);
      if (st.lives <= 0) gameOver();
    }
    function gameOver() {
      st.mode = "over"; st.over = 0;
      explode(st.ship.x, st.ship.y, "#66c0f4", 50);
      st.newBest = st.score > 0 ? ctx.report(st.score) : false;
    }

    /* ---------- update ---------- */
    function fire() {
      var s = st.ship, angles = s.spread > 0 ? [-0.22, 0, 0.22] : [0];
      angles.forEach(function (a) {
        st.bullets.push({ x: s.x + a * 30, y: s.y - 16, vx: Math.sin(a) * 620, vy: -Math.cos(a) * 620, r: 3.5 });
      });
    }
    function updateEnemy(e, dt) {
      e.ph += dt;
      if (e.flash > 0) e.flash -= dt;
      if (e.type === "boss") {
        if (e.y < 110) e.y += e.vy * dt;
        else {
          e.x = W / 2 + Math.sin(e.ph * 0.9) * (W / 2 - 60);
          e.fire -= dt;
          if (e.fire <= 0) { bossFire(e); e.fire = e.hp < e.max / 2 ? 0.9 : 1.4; }
        }
      } else if (e.type === "zig") {
        e.y += e.vy * dt; e.x = clamp(e.x0 + Math.sin(e.ph * 2.2) * 80, e.r, W - e.r);
      } else if (e.type === "tank") {
        e.y += e.vy * dt; e.x += Math.sin(e.ph) * 20 * dt;
        e.fire -= dt;
        if (e.fire <= 0 && e.y > 40 && e.y < H * 0.6) { aimed(e, 230); e.fire = rand(1.6, 2.4); }
      } else {
        e.y += e.vy * dt; e.x += Math.sin(e.ph * 2) * 40 * dt;
      }
    }
    function updatePlay(dt) {
      var s = st.ship, i, j;
      /* movement */
      if (ptr) {
        var dx = ptr.tx - s.x, dy = ptr.ty - s.y, d = Math.hypot(dx, dy);
        if (d > 0) { var stp = Math.min(d, 900 * dt); s.x += dx / d * stp; s.y += dy / d * stp; }
      }
      var kx = (keys.ArrowRight || keys.d ? 1 : 0) - (keys.ArrowLeft || keys.a ? 1 : 0);
      var ky = (keys.ArrowDown || keys.s ? 1 : 0) - (keys.ArrowUp || keys.w ? 1 : 0);
      s.x = clamp(s.x + kx * 300 * dt, 18, W - 18);
      s.y = clamp(s.y + ky * 300 * dt, H * 0.3, H - 30);
      s.x = clamp(s.x, 18, W - 18); s.y = clamp(s.y, H * 0.3, H - 30);
      if (ptr) { ptr.tx = clamp(ptr.tx, 18, W - 18); ptr.ty = clamp(ptr.ty, H * 0.3, H - 30); }
      s.inv -= dt; s.spread = Math.max(0, s.spread - dt); s.rapid = Math.max(0, s.rapid - dt);
      s.cd -= dt;
      if (s.cd <= 0) { fire(); s.cd = s.rapid > 0 ? 0.11 : 0.2; }

      /* spawning */
      st.qt += dt;
      while (st.q.length && st.q[0].at <= st.qt) spawn(st.q.shift());

      /* move things */
      for (i = 0; i < st.bullets.length; i++) { var b = st.bullets[i]; b.x += b.vx * dt; b.y += b.vy * dt; }
      for (i = 0; i < st.eb.length; i++) { var q = st.eb[i]; q.x += q.vx * dt; q.y += q.vy * dt; }
      for (i = 0; i < st.en.length; i++) updateEnemy(st.en[i], dt);
      for (i = 0; i < st.pk.length; i++) st.pk[i].y += 70 * dt;

      /* player bullets vs enemies */
      for (i = 0; i < st.bullets.length; i++) {
        var pb = st.bullets[i];
        for (j = 0; j < st.en.length; j++) {
          var e = st.en[j];
          if (e.dead || e.y < -10) continue;
          if (near(pb, e, pb.r + e.r)) {
            pb.dead = true; e.hp -= 1; e.flash = 0.08;
            explode(pb.x, pb.y, "#ffffff", 2);
            if (e.hp <= 0) kill(e);
            break;
          }
        }
      }
      /* enemies and enemy bullets vs ship */
      for (j = 0; j < st.en.length; j++) {
        var en = st.en[j];
        if (!en.dead && near(s, en, en.r + 10)) { if (en.type !== "boss") kill(en); hurt(); }
      }
      for (i = 0; i < st.eb.length; i++) {
        if (near(s, st.eb[i], st.eb[i].r + 8)) { st.eb[i].dead = true; hurt(); }
      }
      /* pickups */
      for (i = 0; i < st.pk.length; i++) {
        var p = st.pk[i];
        if (near(s, p, p.r + 16)) {
          p.dead = true; st.score += 25;
          if (p.type === "S") s.spread = 10;
          else if (p.type === "R") s.rapid = 10;
          else if (p.type === "O") s.shield = 1;
          else st.lives = Math.min(3, st.lives + 1);
          explode(p.x, p.y, PK[p.type].col, 10);
        }
      }

      /* cleanup */
      st.bullets = st.bullets.filter(function (x) { return !x.dead && x.y > -20 && x.x > -20 && x.x < W + 20; });
      st.eb = st.eb.filter(function (x) { return !x.dead && x.y < H + 20 && x.y > -30 && x.x > -30 && x.x < W + 30; });
      st.en = st.en.filter(function (x) { return !x.dead && x.y < H + 40; });
      st.pk = st.pk.filter(function (x) { return !x.dead && x.y < H + 20; });

      /* wave progress */
      if (st.mode === "play" && !st.q.length && !st.en.length) {
        st.gap += dt;
        if (st.gap > 1.3) { st.score += 50 * st.wave; startWave(st.wave + 1); }
      }
    }
    function step(dt) {
      var i;
      st.t += dt;
      for (i = 0; i < st.stars.length; i++) {
        var sr = st.stars[i];
        sr.y += 30 * sr.z * dt * (st.mode === "play" ? 2 : 1);
        if (sr.y > H) { sr.y = 0; sr.x = Math.random() * W; }
      }
      if (st.mode === "play") updatePlay(dt);
      if (st.mode === "over") st.over += dt;
      if (st.shake > 0) st.shake -= dt;
      if (st.banner > 0) st.banner -= dt;
      for (i = 0; i < st.parts.length; i++) {
        var p = st.parts[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; p.vx *= 0.98; p.vy *= 0.98;
      }
      st.parts = st.parts.filter(function (x) { return x.life > 0; });
    }

    /* ---------- drawing ---------- */
    function text(s, x, y, size, col, align) {
      c.font = "700 " + size + "px " + FONT;
      c.fillStyle = col; c.textAlign = align || "center"; c.textBaseline = "middle";
      c.fillText(s, x, y);
    }
    function poly(pts, col) {
      c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
      for (var i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
      c.closePath(); c.fillStyle = col; c.fill();
    }
    function circle(x, y, r, col) { c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fillStyle = col; c.fill(); }
    function drawShip() {
      var s = st.ship;
      if (st.mode === "over") return;
      if (s.inv > 0 && Math.floor(st.t * 20) % 2 === 0) return;
      var flame = 8 + Math.random() * 7;
      poly([[s.x - 5, s.y + 12], [s.x + 5, s.y + 12], [s.x, s.y + 12 + flame]], "#ff9b3d");
      poly([[s.x, s.y - 18], [s.x - 15, s.y + 14], [s.x, s.y + 7], [s.x + 15, s.y + 14]], "#66c0f4");
      poly([[s.x, s.y - 9], [s.x - 4, s.y + 3], [s.x + 4, s.y + 3]], "#e8f6ff");
      if (s.shield > 0) {
        c.beginPath(); c.arc(s.x, s.y, 24, 0, 6.2832);
        c.strokeStyle = "rgba(102,192,244,0.8)"; c.lineWidth = 2; c.stroke();
      }
    }
    function drawEnemy(e) {
      var col = e.flash > 0 ? "#ffffff" : e.col, r = e.r, x = e.x, y = e.y;
      if (e.type === "drone") {
        poly([[x, y + r], [x - r, y - r * 0.8], [x + r, y - r * 0.8]], col);
      } else if (e.type === "zig") {
        poly([[x, y - r], [x + r, y], [x, y + r], [x - r, y]], col);
      } else if (e.type === "tank") {
        var pts = [];
        for (var i = 0; i < 6; i++) pts.push([x + Math.cos(i * 1.0472) * r, y + Math.sin(i * 1.0472) * r]);
        poly(pts, col); circle(x, y, r * 0.4, "#2a1650");
      } else {
        c.fillStyle = col;
        c.fillRect(x - r * 1.3, y - r * 0.7, r * 2.6, r * 1.4);
        poly([[x - r * 1.3, y + r * 0.7], [x + r * 1.3, y + r * 0.7], [x, y + r * 1.2]], col);
        circle(x - r * 0.45, y - r * 0.05, 5, "#fff"); circle(x + r * 0.45, y - r * 0.05, 5, "#fff");
        circle(x - r * 0.45, y, 2.5, "#300"); circle(x + r * 0.45, y, 2.5, "#300");
      }
      if (e.max > 1 && e.hp < e.max) {
        c.fillStyle = "rgba(0,0,0,0.5)"; c.fillRect(x - r, y - r - 9, r * 2, 4);
        c.fillStyle = "#5ee08a"; c.fillRect(x - r, y - r - 9, r * 2 * Math.max(0, e.hp) / e.max, 4);
      }
    }
    function draw() {
      var i;
      c.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
      c.fillStyle = "#070b16"; c.fillRect(0, 0, W, H);
      for (i = 0; i < st.stars.length; i++) {
        var sr = st.stars[i];
        c.fillStyle = "rgba(255,255,255," + (0.25 + sr.z * 0.5) + ")";
        c.fillRect(sr.x, sr.y, sr.z * 1.8, sr.z * 1.8);
      }
      c.save();
      if (st.shake > 0) c.translate(rand(-1, 1) * st.shake * 10, rand(-1, 1) * st.shake * 10);
      for (i = 0; i < st.pk.length; i++) {
        var p = st.pk[i], def = PK[p.type];
        circle(p.x, p.y, p.r, def.col);
        text(def.label, p.x, p.y + 1, 14, "#0a0f1f");
      }
      for (i = 0; i < st.en.length; i++) drawEnemy(st.en[i]);
      c.fillStyle = "#bfeaff";
      for (i = 0; i < st.bullets.length; i++) c.fillRect(st.bullets[i].x - 2, st.bullets[i].y - 8, 4, 14);
      for (i = 0; i < st.eb.length; i++) {
        circle(st.eb[i].x, st.eb[i].y, st.eb[i].r + 2, "rgba(255,106,71,0.35)");
        circle(st.eb[i].x, st.eb[i].y, st.eb[i].r, "#ff6a47");
      }
      drawShip();
      for (i = 0; i < st.parts.length; i++) {
        var q = st.parts[i];
        c.globalAlpha = Math.max(0, q.life / q.max);
        c.fillStyle = q.col; c.fillRect(q.x, q.y, q.size, q.size);
      }
      c.globalAlpha = 1;
      c.restore();
      drawHud();
    }
    function drawHud() {
      var i, s = st.ship;
      if (st.mode !== "ready") {
        text("SCORE " + st.score.toLocaleString(), 12, 20, 18, "#ffffff", "left");
        text("WAVE " + st.wave, W / 2, 20, 16, "#8f98a0");
        for (i = 0; i < st.lives; i++) {
          var lx = W - 20 - i * 22;
          poly([[lx, 12], [lx - 8, 28], [lx, 24], [lx + 8, 28]], "#66c0f4");
        }
        var by = H - 14;
        if (s.spread > 0) { c.fillStyle = PK.S.col; c.fillRect(12, by, 60 * Math.min(1, s.spread / 10), 5); by -= 9; }
        if (s.rapid > 0) { c.fillStyle = PK.R.col; c.fillRect(12, by, 60 * Math.min(1, s.rapid / 10), 5); }
      }
      if (st.mode === "play" && st.banner > 0) {
        c.globalAlpha = Math.min(1, st.banner);
        text(st.bannerText, W / 2, H * 0.32, 34, "#ffffff");
        c.globalAlpha = 1;
      }
      if (st.mode === "ready") {
        c.fillStyle = "rgba(7,11,22,0.6)"; c.fillRect(0, 0, W, H);
        text("STARFALL", W / 2, H * 0.3, 52, "#ffffff");
        text("Drag to move.", W / 2, H * 0.43, 20, "#c7d5e0");
        text("Your ship fires on its own.", W / 2, H * 0.47, 20, "#c7d5e0");
        text("S spread   R rapid fire   O shield", W / 2, H * 0.54, 16, "#8f98a0");
        if (ctx.best() != null) text("Best " + ctx.format(ctx.best()), W / 2, H * 0.62, 20, "#66c0f4");
        text("Tap to start", W / 2, H * 0.74, 28, "#beee11");
      }
      if (st.mode === "over") {
        c.fillStyle = "rgba(7,11,22," + Math.min(0.7, st.over) + ")"; c.fillRect(0, 0, W, H);
        if (st.over > 0.5) {
          text("GAME OVER", W / 2, H * 0.32, 46, "#ffffff");
          text(st.score.toLocaleString() + " pts", W / 2, H * 0.43, 32, "#66c0f4");
          text("Reached wave " + st.wave, W / 2, H * 0.5, 18, "#c7d5e0");
          if (st.newBest) text("New best score", W / 2, H * 0.56, 20, "#beee11");
          if (st.over > 0.9) text("Tap to play again", W / 2, H * 0.72, 26, "#beee11");
        }
      }
    }

    /* ---------- loop and input ---------- */
    function frame(ts) {
      if (dead) return;
      var dt = Math.min(0.033, (ts - last) / 1000 || 0);
      last = ts;
      step(dt); draw();
      raf = requestAnimationFrame(frame);
    }
    function toLogical(e) {
      var r = cv.getBoundingClientRect();
      return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
    }
    cv.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      if (st.mode === "ready" || (st.mode === "over" && st.over > 0.9)) begin();
      var p = toLogical(e);
      ptr = { id: e.pointerId, ox: st.ship.x - p.x, oy: st.ship.y - p.y, tx: st.ship.x, ty: st.ship.y };
    });
    cv.addEventListener("pointermove", function (e) {
      if (!ptr || e.pointerId !== ptr.id) return;
      var p = toLogical(e);
      ptr.tx = p.x + ptr.ox; ptr.ty = p.y + ptr.oy;
    });
    function release(e) { if (ptr && e.pointerId === ptr.id) ptr = null; }
    cv.addEventListener("pointerup", release);
    cv.addEventListener("pointercancel", release);
    function onKeyDown(e) {
      keys[e.key] = true;
      if (e.key.indexOf("Arrow") === 0 || e.key === " ") e.preventDefault();
      if ((e.key === " " || e.key === "Enter") && (st.mode === "ready" || (st.mode === "over" && st.over > 0.9))) begin();
    }
    function onKeyUp(e) { keys[e.key] = false; }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    var ro = null;
    if (window.ResizeObserver) { ro = new ResizeObserver(resize); ro.observe(root); }
    else window.addEventListener("resize", resize);

    st = newState();
    resize();
    root._starfall = { state: function () { return st; }, begin: begin, tick: function (dt) { step(dt); draw(); } };
    raf = requestAnimationFrame(frame);

    return {
      destroy: function () {
        dead = true;
        cancelAnimationFrame(raf);
        window.removeEventListener("keydown", onKeyDown);
        window.removeEventListener("keyup", onKeyUp);
        if (ro) ro.disconnect(); else window.removeEventListener("resize", resize);
      }
    };
  }
});
