// A board game against the kit's opponent: three in a row. Start here for any game of turns for two (draughts, four
// in a row, a capture game): describe it as four functions (moves, play, score, over) and kit.think looks ahead.
// kit.ui gives the nine squares as buttons that work with a tap and with the keys.
function game(ctx) {
  var kit = ctx.kit, S = kit.shape, U = kit.ui;
  var W = 240, H = 280;
  var LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  var BOXES = U.grid({ x: 30, y: 60, w: 180, h: 180 }, 3, 3, 6);

  function winner(b) {
    for (var i = 0; i < LINES.length; i++) {
      var l = LINES[i];
      if (b[l[0]] && b[l[0]] === b[l[1]] && b[l[1]] === b[l[2]]) return b[l[0]];
    }
    return 0;
  }
  // The game, for kit.think. A position is the nine squares: 0 empty, 1 the player, 2 the kit. play must return a
  // NEW position and leave the old one as it was.
  var RULES = {
    moves: function (b) { var out = []; for (var i = 0; i < 9; i++) if (!b[i]) out.push(i); return out; },
    play: function (b, at, who) { var n = b.slice(); n[at] = who; return n; },
    over: function (b) { return winner(b) > 0 || b.indexOf(0) < 0; },
    score: function (b, who) { return winner(b) === who ? 100 : 0; },
  };
  function fresh(s) {
    s.board = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    s.turn = 1;
    s.wait = 0;
    s.end = 0;
    s.status = "Your turn";
  }

  return {
    width: W,
    height: H,
    controls: ["left", "up", "down", "right", "a"],
    action: "Place",
    pointer: true,
    help: "Three in a row wins. Tap a square, or choose one with the arrows and press Place.",
    // `saved` is what an earlier game left in state.save: check it before you use it.
    start: function (rand, saved) {
      var wins = saved && typeof saved === "object" ? Math.floor(Number(saved.wins)) : 0;
      var s = { score: 0, over: false, won: false, lives: 3, pick: 4, wins: wins > 0 && wins < 100000 ? wins : 0 };
      fresh(s);
      return s;
    },
    step: function (s, input, rand) {
      kit.fx.step(s);
      if (s.over) return s;
      if (s.end) {
        if (--s.end > 0) return s;
        var w = winner(s.board);
        if (w === 1) { s.score += 100; s.wins++; s.save = { wins: s.wins }; }
        if (w === 2) s.lives--;
        if (w === 0) s.score += 20;
        if (s.lives <= 0) { s.over = true; kit.sfx(s, "lose"); return s; }
        fresh(s);
        return s;
      }
      if (RULES.over(s.board)) {
        var who = winner(s.board);
        s.end = 70;
        s.status = who === 1 ? "You win the round" : who === 2 ? "The kit wins the round" : "A draw";
        kit.sfx(s, who === 1 ? "power" : who === 2 ? "hit" : "tick");
        return s;
      }
      if (s.turn === 2) {
        if (--s.wait > 0) return s;
        // depth is how many turns it looks ahead: 2 can be beaten, 9 never loses at this game.
        var best = kit.think.best(s.board, 2, RULES, { depth: 2 + Math.min(4, s.wins), rand: rand });
        if (best.move !== null) s.board = RULES.play(s.board, best.move, 2);
        kit.sfx(s, "blip", { pitch: 0.8 });
        s.turn = 1;
        s.status = "Your turn";
        return s;
      }
      var at = U.pick(s, input, BOXES, { cols: 3 });
      if (at >= 0 && !s.board[at]) {
        s.board = RULES.play(s.board, at, 1);
        kit.sfx(s, "blip");
        s.turn = 2;
        s.wait = 20;
        s.status = "Thinking";
      }
      return s;
    },
    draw: function (s) {
      var out = [S.rect(0, 0, W, H, "bg"), S.text(W / 2, 30, "Rounds won: " + s.wins, "muted", 10)];
      out = out.concat(U.buttons(BOXES, null, s.turn === 1 && !s.end ? s.pick : -1, { fill: "card", accent: "card2", radius: 8 }));
      BOXES.forEach(function (b, i) {
        var cx = b.x + b.w / 2, cy = b.y + b.h / 2;
        if (s.board[i] === 1) out.push(S.circle(cx, cy, 18, "a1"), S.circle(cx, cy, 10, "card"));
        if (s.board[i] === 2) out.push(S.line(cx - 15, cy - 15, cx + 15, cy + 15, "a2", 6), S.line(cx + 15, cy - 15, cx - 15, cy + 15, "a2", 6));
      });
      return kit.fx.draw(s, out);
    },
  };
}
