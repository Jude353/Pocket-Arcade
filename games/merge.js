/* Merge: a medium sized sliding tile game. Swipe or use the arrow keys. */
PocketArcade.register({
  id: "merge",
  title: "Merge",
  blurb: "Slide the tiles and combine matching numbers. Reach 2048, then keep going for a higher score. Your game is saved if you leave.",
  tags: ["Puzzle", "Single player", "Swipe"],
  players: "1 player",
  a: "#2f6a8d",
  b: "#12202e",
  glyph: PocketArcade.glyph('<rect x="10" y="10" width="20" height="20" rx="3"/><rect x="34" y="34" width="20" height="20" rx="3" fill="currentColor"/><path d="M34 20 h14 M20 34 v14"/>'),
  lowerIsBetter: false,
  format: function (v) { return v.toLocaleString() + " pts"; },
  mount: function (root, ctx) {
    var N = 4;
    var grid, score = 0, won = false, over = false, popAt = null;

    root.innerHTML =
      "<style>" +
      ".mg{height:100%;overflow:auto;display:flex;flex-direction:column;align-items:center;gap:14px;padding:16px}" +
      ".mg-head{display:flex;align-items:stretch;gap:8px;width:min(100%,440px)}" +
      ".mg-box{flex:1;background:var(--panel-2);border-radius:3px;padding:6px 10px;min-width:0}" +
      ".mg-box small{display:block;font-family:var(--font-display);text-transform:uppercase;letter-spacing:.08em;color:var(--muted);font-size:.7rem}" +
      ".mg-box b{font-family:var(--font-display);font-size:1.4rem;color:var(--strong);font-variant-numeric:tabular-nums}" +
      ".mg-msg{min-height:1.4em;color:var(--fg);text-align:center}" +
      ".mg-board{width:min(100%,440px);aspect-ratio:1;display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(4,1fr);gap:2.5%;padding:2.5%;background:#0d1822;border-radius:4px;touch-action:none;container-type:inline-size;user-select:none;-webkit-user-select:none}" +
      ".mg-cell{background:#1a2b3c;border-radius:3px;min-width:0;min-height:0}" +
      ".mg-tile{width:100%;height:100%;border-radius:3px;display:grid;place-items:center;color:#fff;font-family:var(--font-display);font-weight:700;font-size:9cqw}" +
      ".mg-tile.d3{font-size:7.5cqw}.mg-tile.d4{font-size:6cqw}.mg-tile.d5{font-size:5cqw}" +
      ".mg-tile.pop{animation:mgpop .15s ease-out}" +
      "@keyframes mgpop{from{transform:scale(.4)}to{transform:scale(1)}}" +
      "@media (prefers-reduced-motion:reduce){.mg-tile.pop{animation:none}}" +
      ".v2{background:#2a475e}.v4{background:#2f6a8d}.v8{background:#3d8fb0}.v16{background:#2f9d96}.v32{background:#3fa56d}.v64{background:#6aae3d}" +
      ".v128{background:#b8b02f}.v256{background:#d19a26}.v512{background:#d9772a}.v1024{background:#d9512a}.v2048{background:#d63245}.vbig{background:#9e1030}" +
      "</style>" +
      '<div class="mg">' +
      '<div class="mg-head"><div class="mg-box"><small>Score</small><b id="mg-score">0</b></div>' +
      '<div class="mg-box"><small>Best</small><b id="mg-best">0</b></div>' +
      '<button class="ghost-btn" id="mg-new" type="button">New game</button></div>' +
      '<div class="mg-msg" id="mg-msg" aria-live="polite"></div>' +
      '<div class="mg-board" id="mg-board" aria-label="Game board"></div></div>';

    var board = root.querySelector("#mg-board");
    var scoreEl = root.querySelector("#mg-score");
    var bestEl = root.querySelector("#mg-best");
    var msgEl = root.querySelector("#mg-msg");

    function emptyGrid() { var g = []; for (var r = 0; r < N; r++) g.push([0, 0, 0, 0]); return g; }
    function addTile() {
      var cells = [];
      for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) if (!grid[r][c]) cells.push([r, c]);
      if (!cells.length) return null;
      var p = cells[Math.floor(Math.random() * cells.length)];
      grid[p[0]][p[1]] = Math.random() < 0.9 ? 2 : 4;
      return p;
    }
    function save() { ctx.store.set("state", { grid: grid, score: score, won: won, over: over }); }
    function canMove() {
      for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) {
        if (!grid[r][c]) return true;
        if (c < N - 1 && grid[r][c] === grid[r][c + 1]) return true;
        if (r < N - 1 && grid[r][c] === grid[r + 1][c]) return true;
      }
      return false;
    }
    function render() {
      var html = "";
      for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) {
        var v = grid[r][c], inner = "";
        if (v) {
          var len = String(v).length;
          var pop = popAt && popAt[0] === r && popAt[1] === c ? " pop" : "";
          inner = '<div class="mg-tile v' + (v > 2048 ? "big" : v) + (len > 2 ? " d" + len : "") + pop + '">' + v + "</div>";
        }
        html += '<div class="mg-cell">' + inner + "</div>";
      }
      board.innerHTML = html;
      scoreEl.textContent = score.toLocaleString();
      bestEl.textContent = (ctx.best() || 0).toLocaleString();
      msgEl.textContent = over ? "No moves left. Tap New game to try again." : won ? "You made 2048. Keep going for a higher score." : "Swipe or use the arrow keys.";
    }
    function newGame() {
      grid = emptyGrid(); score = 0; won = false; over = false;
      addTile(); popAt = addTile(); save(); render();
    }
    function slideLine(line) {
      var arr = line.filter(Boolean), out = [], gain = 0;
      for (var i = 0; i < arr.length; i++) {
        if (arr[i] === arr[i + 1]) { out.push(arr[i] * 2); gain += arr[i] * 2; i++; }
        else out.push(arr[i]);
      }
      while (out.length < N) out.push(0);
      return { line: out, gain: gain };
    }
    /* dir: 0 left, 1 up, 2 right, 3 down */
    function at(dir, k, j) {
      if (dir === 0) return [k, j];
      if (dir === 2) return [k, N - 1 - j];
      if (dir === 1) return [j, k];
      return [N - 1 - j, k];
    }
    function move(dir) {
      if (over) return;
      var ng = emptyGrid(), gained = 0, moved = false, k, j;
      for (k = 0; k < N; k++) {
        var line = [];
        for (j = 0; j < N; j++) { var p = at(dir, k, j); line.push(grid[p[0]][p[1]]); }
        var res = slideLine(line);
        gained += res.gain;
        for (j = 0; j < N; j++) {
          var q = at(dir, k, j);
          ng[q[0]][q[1]] = res.line[j];
          if (grid[q[0]][q[1]] !== res.line[j]) moved = true;
        }
      }
      if (!moved) return;
      grid = ng; score += gained;
      popAt = addTile();
      if (!won) { for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) if (grid[r][c] >= 2048) won = true; }
      if (!canMove()) over = true;
      if (score > 0) ctx.report(score);
      save(); render();
    }

    var start = null;
    board.addEventListener("pointerdown", function (e) { start = { x: e.clientX, y: e.clientY }; });
    board.addEventListener("pointerup", function (e) {
      if (!start) return;
      var dx = e.clientX - start.x, dy = e.clientY - start.y;
      start = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      if (Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 0 : 2); else move(dy < 0 ? 1 : 3);
    });
    board.addEventListener("pointercancel", function () { start = null; });
    function onKey(e) {
      var map = { ArrowLeft: 0, ArrowUp: 1, ArrowRight: 2, ArrowDown: 3, a: 0, w: 1, d: 2, s: 3 };
      if (e.key in map) { e.preventDefault(); move(map[e.key]); }
    }
    window.addEventListener("keydown", onKey);
    root.querySelector("#mg-new").addEventListener("click", newGame);

    var saved = ctx.store.get("state", null);
    if (saved && saved.grid && saved.grid.length === N) {
      grid = saved.grid; score = saved.score || 0; won = !!saved.won; over = !!saved.over; render();
    } else {
      newGame();
    }
    root._merge = { move: move, state: function () { return { grid: grid, score: score, over: over }; } };

    return { destroy: function () { window.removeEventListener("keydown", onKey); } };
  }
});
