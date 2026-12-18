/* Echo: a small memory game. Watch the pattern, then repeat it. */
PocketArcade.register({
  id: "echo",
  title: "Echo",
  blurb: "Watch the pattern, then repeat it. Every round adds one more step.",
  tags: ["Memory", "Single player", "Quick"],
  players: "1 player",
  a: "#6b3fa0",
  b: "#1b2838",
  glyph: PocketArcade.glyph('<rect x="12" y="12" width="18" height="18" rx="3"/><rect x="34" y="12" width="18" height="18" rx="3"/><rect x="12" y="34" width="18" height="18" rx="3"/><rect x="34" y="34" width="18" height="18" rx="3"/>'),
  lowerIsBetter: false,
  format: function (v) { return v + (v === 1 ? " round" : " rounds"); },
  mount: function (root, ctx) {
    var COLORS = ["#1a9fff", "#5ba32b", "#d7a31b", "#c0432f"];
    var FREQ = [329.6, 392, 440, 523.3];
    var pads = "";
    for (var i = 0; i < 4; i++) {
      pads += '<button class="echo-pad" type="button" data-i="' + i + '" style="--c:' + COLORS[i] + '" aria-label="Pad ' + (i + 1) + '"></button>';
    }
    root.innerHTML =
      "<style>" +
      ".echo{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;padding:20px;text-align:center;overflow:auto}" +
      ".echo-status{font-family:var(--font-display);font-size:1.6rem;color:var(--strong);min-height:2.2em;line-height:1.1;display:flex;align-items:center}" +
      ".echo-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;width:min(100%,340px);aspect-ratio:1}" +
      ".echo-pad{border:0;border-radius:12px;background:var(--c);opacity:.4;touch-action:manipulation;min-height:0;cursor:pointer}" +
      ".echo-pad.lit{opacity:1;filter:brightness(1.3)}" +
      "</style>" +
      '<div class="echo"><div class="echo-status" id="echo-status" aria-live="polite"></div>' +
      '<div class="echo-grid">' + pads + "</div>" +
      '<button class="play-btn" id="echo-start" type="button">Start</button></div>';

    var padEls = [].slice.call(root.querySelectorAll(".echo-pad"));
    var statusEl = root.querySelector("#echo-status");
    var startBtn = root.querySelector("#echo-start");
    var seq = [], pos = 0, accepting = false, timers = [], audio = null;

    function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
    function say(t) { statusEl.textContent = t; }
    function tone(i) {
      try {
        audio = audio || new (window.AudioContext || window.webkitAudioContext)();
        var o = audio.createOscillator(), g = audio.createGain();
        o.type = "sine"; o.frequency.value = FREQ[i]; g.gain.value = 0.08;
        o.connect(g); g.connect(audio.destination);
        o.start(); o.stop(audio.currentTime + 0.22);
      } catch (e) {}
    }
    function flash(i, ms) {
      padEls[i].classList.add("lit");
      tone(i);
      later(function () { padEls[i].classList.remove("lit"); }, ms);
    }
    function round() {
      seq.push(Math.floor(Math.random() * 4));
      pos = 0; accepting = false;
      say("Round " + seq.length + ": watch");
      var gap = Math.max(280, 560 - seq.length * 18);
      seq.forEach(function (v, k) { later(function () { flash(v, gap * 0.6); }, 700 + k * gap); });
      later(function () { accepting = true; say("Your turn"); }, 700 + seq.length * gap);
    }
    function press(i) {
      if (!accepting) return;
      flash(i, 180);
      if (i !== seq[pos]) {
        accepting = false;
        var score = seq.length - 1;
        if (score > 0) ctx.report(score);
        say("Missed it. You cleared " + score + (score === 1 ? " round." : " rounds."));
        startBtn.hidden = false; startBtn.textContent = "Play again";
        return;
      }
      pos += 1;
      if (pos === seq.length) { accepting = false; say("Nice."); later(round, 800); }
    }
    padEls.forEach(function (p, i) { p.addEventListener("click", function () { press(i); }); });
    startBtn.addEventListener("click", function () { seq = []; startBtn.hidden = true; round(); });
    say(ctx.best() == null ? "Repeat the pattern" : "Best: " + ctx.format(ctx.best()));

    return {
      destroy: function () {
        timers.forEach(clearTimeout);
        try { if (audio) audio.close(); } catch (e) {}
      }
    };
  }
});
