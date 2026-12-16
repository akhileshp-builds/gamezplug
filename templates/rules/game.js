// Starter template: a grid puzzle written as rules, the way of PuzzleScript. The objects, the rules, the win
// condition and the levels below are the game; change them to make yours (framework/README.md lists what a rule can
// say; games/stone-garden is a fuller example).
function game(ctx) {
  var kit = ctx.kit;
  var W = 240, H = 240;
  var puzzle = kit.rules.compile({
    // Layers, the bottom one first. Two objects of the same layer never share a cell, so walls stop crates.
    layers: [["target"], ["player", "wall", "crate"]],
    // What each character of a level stands for.
    legend: { "#": "wall", ".": "", "P": "player", "*": "crate", "O": "target", "@": "crate target" },
    rules: [
      // A player walking into a crate pushes it. ">" means "moving this way"; "|" means "next to".
      "[ > player | crate ] -> [ > player | > crate ] blip",
    ],
    win: ["all target on crate"],
    levels: [
      ["######", "#P...#", "#.*O.#", "#....#", "######"],
      ["######", "#O..O#", "#.**.#", "#.P..#", "######"],
    ],
  });
  var COLOUR = { wall: "card2", crate: "a1", player: "a2", target: "line" };

  function start() {
    return { score: 0, over: false, won: false, level: 1, wait: 0, board: kit.rules.load(puzzle, 0), status: "Push the crates onto the marks" };
  }
  function step(s, input) {
    kit.fx.step(s);
    if (s.wait > 0) {
      if (--s.wait === 0) {
        if (s.level >= puzzle.levels.length) { s.over = true; s.won = true; }
        else { s.level++; s.board = kit.rules.load(puzzle, s.level - 1); }
      }
      return s;
    }
    var dir = input.hit.left ? "left" : input.hit.right ? "right" : input.hit.up ? "up" : input.hit.down ? "down" : "";
    var swiped = kit.pointer.swipe(input.pointer); // a swipe on the board moves too (pointer: true below)
    if (swiped && swiped !== "tap") dir = swiped;
    if (input.hit.a) kit.rules.undo(s.board);
    if (!dir) return s;
    var turn = kit.rules.move(puzzle, s.board, dir);
    turn.sounds.forEach(function (name) { kit.sfx(s, name); });
    if (turn.won) { s.score += 100; s.wait = kit.steps(1); kit.sfx(s, "win"); kit.fx.burst(s, W / 2, H / 2, { colour: "#ffe066", count: 20 }); }
    return s;
  }
  function draw(s) {
    var b = s.board;
    var cell = Math.min(Math.floor(W / b.w), Math.floor(H / b.h));
    var ox = (W - cell * b.w) / 2, oy = (H - cell * b.h) / 2;
    var out = [kit.shape.rect(0, 0, W, H, "bg")];
    kit.rules.each(b, function (name, cx, cy) {
      var x = ox + cx * cell, y = oy + cy * cell;
      if (name === "target") out.push(kit.shape.circle(x + cell / 2, y + cell / 2, cell / 5, COLOUR.target));
      else out.push(kit.shape.rect(x + 2, y + 2, cell - 4, cell - 4, COLOUR[name] || "fg", name === "wall" ? 2 : 8));
    });
    return kit.fx.draw(s, out);
  }
  return { width: W, height: H, controls: ["left", "up", "down", "right", "a"], action: "Undo", pointer: true, help: "Arrows or a swipe to move, Undo takes a move back.", start: start, step: step, draw: draw };
}
