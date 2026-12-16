// Stone Garden: a pushing puzzle written as rewrite rules for kit.rules, the way of PuzzleScript. The rules below are
// the whole game; the rest reads the keys and swipes, counts the score and paints the board.
function game(ctx) {
  var kit = ctx.kit, R = kit.rules, P = kit.pixel, S = kit.shape;
  var W = 270, H = 300, BAND = 30;
  var dark = ctx.mode === "dark";
  var C = dark
    ? { lawn: "#22382c", lawn2: "#1e3328", water: "#2f6f9e", wave: "#6fb3dd", slab: "#8d949c", ring: "#ffd166", hedge: "#24543a", leaf: "#2f6b45" }
    : { lawn: "#cfe8b9", lawn2: "#c3e0ab", water: "#6fb7e6", wave: "#d6efff", slab: "#9aa1a8", ring: "#c77700", hedge: "#2f7a48", leaf: "#3f9558" };

  var puzzle = R.compile({
    layers: [["plate", "pond", "bridge"], ["gardener", "hedge", "stone"]],
    player: "gardener",
    legend: { "#": "hedge", ".": "", "P": "gardener", "*": "stone", "O": "plate", "@": "stone plate", "~": "pond" },
    rules: [
      "[ > gardener | stone ] -> [ > gardener | > stone ] blip",
      "[ > gardener | pond ] -> [ gardener | pond ]",
      "late [ stone pond ] -> [ bridge ] boom",
    ],
    win: ["all plate on stone"],
    levels: [
      ["#########", "#.......#", "#.P.*.O.#", "#.......#", "#########"],
      ["#########", "#...#...#", "#.*...O.#", "#.P.#...#", "#.*...O.#", "#...#...#", "#########"],
      ["#########", "#...#...#", "#.*.~.O.#", "#.P.#...#", "#.*.#...#", "#...#...#", "#########"],
      ["#########", "#.O.#.O.#", "#...~...#", "#.*.#.*.#", "#.P*~...#", "#...#...#", "#########"],
      ["#########", "#...O...#", "#.#*#*#.#", "#...P...#", "#.#*#.#.#", "#.O...O.#", "#########"],
      ["#########", "#P..#..O#", "#.**~...#", "#...#.#.#", "#.*.~..O#", "#...#...#", "#########"],
    ],
  });
  var LEVELS = puzzle.levels.length;

  var STONE = P.sprite(["..ssssss..", ".sSSsssss.", "sSSssssssd", "sSsssssssd", "sssssssssd", "sssssssssd", "ssssssssdd", "sssssssddd", ".sssssddd.", "..dddddd.."], { s: "#aab1ba", S: "#d5dae0", d: "#7b838d" });
  var KEEPER = P.sprite(["..hhhhhh..", ".hhhhhhhh.", "hhhhhhhhhh", "..ffffff..", "..fkffkf..", "..ffffff..", ".bbbbbbbb.", ".bbbbbbbb.", ".bb.bb.bb.", "..kk..kk.."], { h: "#e0a23c", f: "#f1c9a0", k: "#2b2230", b: "#3d7bd4" });

  function covered(b) {
    var n = 0;
    for (var i = 0; i < b.cells.length; i++) if (b.cells[i][0] === "plate" && b.cells[i][1] === "stone") n++;
    return n;
  }
  function enter(s, level) {
    s.level = level;
    s.board = R.load(puzzle, level - 1);
    s.done = covered(s.board);
    s.pause = 0;
    s.progress = (level - 1) / LEVELS;
    s.status = "Garden " + level + " of " + LEVELS;
  }

  return {
    width: W,
    height: H,
    controls: ["left", "up", "down", "right", "a"],
    action: "Undo",
    pointer: true,
    help: "Push every stone onto a gold plate. A stone pushed into a pond makes a bridge. Swipe or use the arrows.",
    // The garden reached is kept (state.save), so the next game starts there instead of at the first.
    start: function (rand, saved) {
      var s = { score: 0, over: false, won: false, level: 1, face: 1, hold: 0, t: 0 };
      var from = saved && typeof saved === "object" ? Math.floor(Number(saved.level)) : 1;
      enter(s, from >= 1 && from <= LEVELS ? from : 1);
      kit.music(s, ["E4 G4 A4:2 G4 E4 D4:2 E4 G4 B4:2 A4 G4 E4:2", "A2:4 E3:4 G2:4 D3:4"], { tempo: 84, volume: 0.35 });
      return s;
    },
    step: function (s, input) {
      kit.fx.step(s);
      s.t++;
      // A solved garden rests for a moment, then the next one opens.
      if (s.pause > 0) {
        if (--s.pause === 0) {
          if (s.level >= LEVELS) { s.over = true; s.won = true; s.progress = 1; s.save = { level: 1 }; }
          else { enter(s, s.level + 1); s.save = { level: s.level }; }
        }
        return s;
      }
      var dir = "";
      var down = "";
      ["left", "right", "up", "down"].forEach(function (k) {
        if (input.hit[k]) dir = k;
        if (input[k]) down = k;
      });
      // A held key repeats, slowly at first.
      s.hold = down ? s.hold + 1 : 0;
      if (!dir && s.hold > 14 && s.hold % 7 === 0) dir = down;
      var swiped = kit.pointer.swipe(input.pointer, 14);
      if (swiped && swiped !== "tap") dir = swiped;
      if (input.hit.a && R.undo(s.board)) {
        s.done = covered(s.board);
        kit.sfx(s, "tick");
      }
      if (!dir) return s;
      if (dir === "left") s.face = -1;
      if (dir === "right") s.face = 1;
      var turn = R.move(puzzle, s.board, dir);
      turn.sounds.forEach(function (name) { kit.sfx(s, name); });
      if (!turn.moved) return s;
      var now = covered(s.board);
      if (now > s.done) { kit.sfx(s, "coin"); kit.fx.flash(s, "#ffd166", 0.25); }
      s.done = now;
      if (turn.won) {
        var bonus = Math.max(25, 200 - 2 * s.board.turns);
        s.score += bonus;
        s.pause = kit.steps(1.3);
        s.status = "Solved in " + s.board.turns + " moves";
        kit.sfx(s, "win");
        kit.fx.pop(s, W / 2, H / 2, "+" + bonus, { colour: "#ffd166", size: 18 });
        kit.fx.burst(s, W / 2, H / 2, { colours: ["#ffd166", "#7fd18b", "#ffffff"], count: 24 });
      }
      return s;
    },
    draw: function (s) {
      var b = s.board;
      var cell = Math.min(Math.floor(W / b.w), Math.floor((H - BAND) / b.h));
      var ox = Math.round((W - cell * b.w) / 2);
      var oy = BAND + Math.round((H - BAND - cell * b.h) / 2);
      var k = cell / 10;
      var out = [S.rect(0, 0, W, H, "bg"), S.text(8, BAND / 2, "Garden " + s.level, "fg", 12, "left"), S.text(W - 8, BAND / 2, b.turns + " moves", "muted", 11, "right")];
      for (var y = 0; y < b.h; y++) for (var x = 0; x < b.w; x++) out.push(S.rect(ox + x * cell, oy + y * cell, cell, cell, (x + y) % 2 ? C.lawn : C.lawn2));
      R.each(b, function (name, cx, cy) {
        var px = ox + cx * cell, py = oy + cy * cell, i;
        if (name === "plate") out.push(S.rect(px + 4, py + 4, cell - 8, cell - 8, C.ring, 5), S.rect(px + 7, py + 7, cell - 14, cell - 14, (cx + cy) % 2 ? C.lawn : C.lawn2, 3));
        else if (name === "pond") {
          out.push(S.rect(px, py, cell, cell, C.water));
          for (i = 0; i < 2; i++) out.push(S.rect(px + 4 + ((s.t >> 4) + i * 9 + cx * 5) % (cell - 14), py + 8 + i * 11, 8, 2, C.wave, 1));
        } else if (name === "bridge") out.push(S.rect(px, py, cell, cell, C.water), S.rect(px + 2, py + 2, cell - 4, cell - 4, C.slab, 5));
        else if (name === "hedge") {
          out.push(S.rect(px, py, cell, cell, C.hedge), S.rect(px + 1, py + 1, cell - 2, cell - 2, C.leaf, 6));
          for (i = 0; i < 3; i++) out.push(S.rect(px + 5 + ((cx * 7 + cy * 3 + i * 8) % (cell - 12)), py + 5 + i * 8, 3, 3, C.hedge, 1));
        }
        else if (name === "stone") P.draw(STONE, px, py, { scale: k }).forEach(function (r) { out.push(r); });
        else if (name === "gardener") P.draw(KEEPER, px, py, { scale: k, flip: s.face < 0 }).forEach(function (r) { out.push(r); });
      });
      return kit.fx.draw(s, out);
    },
  };
}
