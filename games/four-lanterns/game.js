// Four Lanterns: four in a row against an opponent that thinks ahead with kit.think. The game is described to the kit
// as four functions (moves, play, score, over); the kit looks ahead and picks. Each round the opponent looks a turn
// further. The round reached is kept (state.save), the falling lantern is a kit.tween and the tune is kit.music.
function game(ctx) {
  var kit = ctx.kit, T = kit.tween, S = kit.shape;
  var W = 280, H = 310, COLS = 7, ROWS = 6, CELL = 36, X0 = 14, Y0 = 82, ROUNDS = 5;
  var dark = ctx.mode === "dark";
  var C = dark
    ? { frame: "#27364a", hole: "#111822", you: "#ffb648", youGlow: "#ffe0a3", it: "#5cc8c0", itGlow: "#c3f1ec", ring: "#ffffff" }
    : { frame: "#3f6aa8", hole: "#e9f0fa", you: "#e8890c", youGlow: "#ffd089", it: "#16877e", itGlow: "#8fdcd4", ring: "#1c1f26" };

  // Every line of four on the board, as four places in the list of cells.
  var LINES = [];
  for (var y = 0; y < ROWS; y++) {
    for (var x = 0; x < COLS; x++) {
      [[1, 0], [0, 1], [1, 1], [1, -1]].forEach(function (d) {
        var ex = x + d[0] * 3, ey = y + d[1] * 3;
        if (ex < 0 || ex >= COLS || ey < 0 || ey >= ROWS) return;
        LINES.push([0, 1, 2, 3].map(function (k) { return (y + d[1] * k) * COLS + x + d[0] * k; }));
      });
    }
  }
  var ORDER = [3, 2, 4, 1, 5, 0, 6];
  function rowFor(b, col) {
    for (var r = ROWS - 1; r >= 0; r--) if (!b[r * COLS + col]) return r;
    return -1;
  }
  function lineOf(b) {
    for (var i = 0; i < LINES.length; i++) {
      var l = LINES[i], v = b[l[0]];
      if (v && b[l[1]] === v && b[l[2]] === v && b[l[3]] === v) return l;
    }
    return null;
  }
  // The game as kit.think wants it. A position is { b: the cells, w: who has four (0 for nobody), n: lanterns hung }.
  var RULES = {
    moves: function (p) { return ORDER.filter(function (c) { return !p.b[c]; }); },
    play: function (p, col, who) {
      var b = p.b.slice();
      b[rowFor(b, col) * COLS + col] = who;
      var l = lineOf(b);
      return { b: b, w: l ? b[l[0]] : 0, n: p.n + 1 };
    },
    over: function (p) { return p.w > 0 || p.n >= COLS * ROWS; },
    score: function (p, who) {
      if (p.w) return p.w === who ? 1000 : 0;
      var total = 0;
      for (var i = 0; i < LINES.length; i++) {
        var mine = 0, free = 0;
        for (var k = 0; k < 4; k++) {
          var v = p.b[LINES[i][k]];
          if (v === who) mine++;
          else if (!v) free++;
        }
        if (mine + free === 4) total += mine === 3 ? 6 : mine === 2 ? 2 : 0;
      }
      return total;
    },
  };

  function deal(s, round) {
    s.round = s.level = round;
    s.pos = { b: kit.grid(COLS, ROWS, 0).reduce(function (a, r) { return a.concat(r); }, []), w: 0, n: 0 };
    s.turn = 1;
    s.wait = 0;
    s.last = -1;
    s.line = null;
    s.end = 0;
    s.progress = (round - 1) / ROUNDS;
    s.status = "Round " + round + " of " + ROUNDS + " · your turn";
    T.clear(s);
  }
  function hang(s, col, who) {
    var row = rowFor(s.pos.b, col);
    s.pos = RULES.play(s.pos, col, who);
    s.last = row * COLS + col;
    T.to(s, "drop", Y0 - CELL, Y0 + row * CELL, 0.18 + row * 0.05, "bounce");
    kit.sfx(s, "blip", { pitch: who === 1 ? 1.2 : 0.8 });
    s.line = s.pos.w ? lineOf(s.pos.b) : null;
  }

  return {
    width: W,
    height: H,
    controls: ["left", "right", "a"],
    action: "Drop",
    pointer: true,
    help: "Hang four lanterns in a row, any direction, before the other side does. Tap a column, or use the arrows and Drop.",
    start: function (rand, saved) {
      var s = { score: 0, over: false, won: false, col: 3, t: 0 };
      var from = saved && typeof saved === "object" ? Math.floor(Number(saved.round)) : 1;
      deal(s, from >= 1 && from <= ROUNDS ? from : 1);
      kit.music(s, ["E4 A4 C5 A4 E4 A4 B4:2 D4 G4 B4 G4 D4 G4 A4:2", "A2:2 E3:2 A2:2 E3:2 G2:2 D3:2 G2:2 D3:2"], { tempo: 132, volume: 0.3 });
      return s;
    },
    step: function (s, input, rand) {
      kit.fx.step(s);
      T.step(s);
      s.t++;
      if (s.over) return s;
      if (!T.done(s, "drop")) return s;
      // A round has ended: a short look at the board, then the next round, the same again, or the end.
      if (s.end) {
        if (--s.end > 0) return s;
        if (s.pos.w === 1) {
          s.score += 100 * s.round + Math.max(0, 42 - s.pos.n) * 2;
          if (s.round >= ROUNDS) { s.over = true; s.won = true; s.progress = 1; s.save = { round: 1 }; kit.sfx(s, "win"); }
          else { deal(s, s.round + 1); s.save = { round: s.round }; }
        } else if (s.pos.w === 2) { s.over = true; kit.sfx(s, "lose"); }
        else deal(s, s.round);
        return s;
      }
      if (RULES.over(s.pos)) {
        s.end = 80;
        s.status = s.pos.w === 1 ? "Four in a row!" : s.pos.w === 2 ? "The other side has four" : "A full board: again";
        if (s.pos.w === 1) { kit.sfx(s, "power"); kit.fx.burst(s, W / 2, Y0 + 100, { colour: C.you, count: 24 }); }
        if (s.pos.w === 2) kit.fx.shake(s, 5, 0.3);
        return s;
      }
      if (s.turn === 2) {
        if (--s.wait > 0) return s;
        // Round 1 looks two turns ahead (its own and your answer), round 5 looks six.
        var best = kit.think.best(s.pos, 2, RULES, { depth: s.round + 1, rand: rand });
        if (best.move !== null) hang(s, best.move, 2);
        s.turn = 1;
        s.status = "Round " + s.round + " of " + ROUNDS + " · your turn";
        return s;
      }
      if (input.hit.left) s.col = (s.col + COLS - 1) % COLS;
      if (input.hit.right) s.col = (s.col + 1) % COLS;
      var drop = input.hit.a;
      var p = input.pointer;
      if (p && (p.down || p.hit) && p.x >= X0 && p.x < X0 + COLS * CELL) s.col = Math.floor((p.x - X0) / CELL);
      if (p && p.hit && p.x >= X0 && p.x < X0 + COLS * CELL && p.y >= Y0 - CELL) drop = true;
      if (drop) {
        if (s.pos.b[s.col]) { kit.sfx(s, "tick"); return s; }
        hang(s, s.col, 1);
        s.turn = 2;
        s.wait = 24;
        s.status = "Round " + s.round + " of " + ROUNDS + " · thinking";
      }
      return s;
    },
    draw: function (s) {
      var out = [S.rect(0, 0, W, H, "bg")];
      var lit = function (x, y, who, r) {
        out.push(S.circle(x, y, r, who === 1 ? C.you : C.it));
        out.push(S.circle(x - r * 0.25, y - r * 0.28, r * 0.42, who === 1 ? C.youGlow : C.itGlow));
      };
      out.push(S.text(W / 2, 20, "Round " + s.round + " · the other side looks " + (s.round + 1) + " turns ahead", "muted", 9));
      // The lantern waiting above the chosen column.
      if (s.turn === 1 && !s.end && !s.over && T.done(s, "drop")) {
        var bob = Math.sin(s.t / 12) * 2;
        lit(X0 + s.col * CELL + CELL / 2, Y0 - CELL / 2 - 4 + bob, 1, 13);
        out.push(S.rect(X0 + s.col * CELL + 2, Y0, CELL - 4, ROWS * CELL, dark ? "#ffffff14" : "#ffffff40", 6));
      }
      out.push(S.rect(X0 - 6, Y0 - 6, COLS * CELL + 12, ROWS * CELL + 12, C.frame, 12));
      for (var i = 0; i < COLS * ROWS; i++) {
        var cx = X0 + (i % COLS) * CELL + CELL / 2;
        var cy = Y0 + Math.floor(i / COLS) * CELL + CELL / 2;
        out.push(S.circle(cx, cy, 14, C.hole));
        var v = s.pos.b[i];
        if (!v) continue;
        if (i === s.last && !T.done(s, "drop")) cy = Math.max(Y0 + CELL / 2, T.at(s, "drop") + CELL / 2);
        lit(cx, cy, v, 13);
      }
      if (s.line && T.done(s, "drop") && Math.floor(s.t / 8) % 2 === 0) {
        s.line.forEach(function (at) {
          out.push(S.circle(X0 + (at % COLS) * CELL + CELL / 2, Y0 + Math.floor(at / COLS) * CELL + CELL / 2, 5, C.ring));
        });
      }
      return kit.fx.draw(s, out);
    },
  };
}
