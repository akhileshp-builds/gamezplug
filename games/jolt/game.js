// JOLT: a wire puzzle. Spin the tiles so the charge runs from the battery on the left to the bulb on the right.
// Every circuit you light scores a point and buys a few more seconds, and the board grows as you go.
function game(ctx) {
  var kit = ctx.kit;
  var W = 300;
  var H = 300;
  var N_MAX = 5;
  var light = ctx.mode === "light";
  var LIT = light ? "#b8620a" : "#ffd24a";
  var WIRE = light ? "#8f909b" : "#4f5768";
  var GLOW = light ? "#ffb01f44" : "#ffd24a33";
  var DIM = light ? "#c9c6bc" : "#171c26";
  var BITS = [1, 2, 4, 8];
  var DX = [0, 1, 0, -1];
  var DY = [-1, 0, 1, 0];
  var OPP = [4, 8, 1, 2];
  var SHAPES = [5, 10, 3, 6, 12, 9];

  function bit(dx, dy) {
    if (dx > 0) return 2;
    if (dx < 0) return 8;
    if (dy < 0) return 1;
    return 4;
  }
  function spin(mask, times) {
    for (var r = 0; r < times; r++) mask = ((mask << 1) | (mask >> 3)) & 15;
    return mask;
  }
  function maskAt(s, i) {
    return spin(s.base[i], s.rot[i] % 4);
  }
  // The charge spreads from the battery along every wire that meets another wire end to end.
  function flow(s) {
    var N = s.N;
    var seen = [];
    var i;
    for (i = 0; i < N * N; i++) seen.push(false);
    var start = s.sy * N;
    var queue = [];
    if (maskAt(s, start) & 8) {
      seen[start] = true;
      queue.push(start);
    }
    while (queue.length) {
      var cur = queue.shift();
      var cx = cur % N;
      var cy = Math.floor(cur / N);
      var m = maskAt(s, cur);
      for (var d = 0; d < 4; d++) {
        if (!(m & BITS[d])) continue;
        var nx = cx + DX[d];
        var ny = cy + DY[d];
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        var ni = ny * N + nx;
        if (seen[ni]) continue;
        if (maskAt(s, ni) & OPP[d]) {
          seen[ni] = true;
          queue.push(ni);
        }
      }
    }
    return seen;
  }
  function bulbOn(s) {
    var i = s.ty * s.N + (s.N - 1);
    return s.seen[i] === true && (maskAt(s, i) & 2) !== 0;
  }
  function countLit(s) {
    var n = 0;
    for (var i = 0; i < s.seen.length; i++) if (s.seen[i]) n++;
    return n;
  }
  function layout(s) {
    s.c = Math.floor(232 / s.N);
    s.bx = Math.round((W - s.c * s.N) / 2);
    s.by = Math.round((H - s.c * s.N) / 2);
  }
  // A board is built from a wire path that starts at the battery, crosses every column once and leaves at the bulb,
  // so a solution always exists: spin each tile back to the shape the path gave it.
  function newBoard(s, rand) {
    var N = s.N;
    var i;
    s.base = [];
    s.rot = [];
    for (i = 0; i < N * N; i++) {
      s.base.push(0);
      s.rot.push(kit.int(rand, 0, 3));
    }
    var path = [];
    var y = s.sy;
    path.push(y * N);
    for (var x = 0; x < N - 1; x++) {
      var want = x === N - 2 ? s.ty : kit.int(rand, 0, N - 1);
      while (y !== want) {
        y += want > y ? 1 : -1;
        path.push(y * N + x);
      }
      path.push(y * N + x + 1);
    }
    for (i = 0; i < path.length; i++) {
      var idx = path[i];
      var px = idx % N;
      var py = Math.floor(idx / N);
      var inMask = 8;
      var outMask = 2;
      if (i > 0) {
        var p = path[i - 1];
        inMask = bit((p % N) - px, Math.floor(p / N) - py);
      }
      if (i < path.length - 1) {
        var q = path[i + 1];
        outMask = bit(q % N - px, Math.floor(q / N) - py);
      }
      s.base[idx] = inMask | outMask;
    }
    for (i = 0; i < N * N; i++) if (!s.base[i]) s.base[i] = kit.pick(rand, SHAPES);
    layout(s);
    // Start scrambled: never hand the player a board that is already lit.
    var guard = 0;
    do {
      s.seen = flow(s);
      if (bulbOn(s)) for (i = 0; i < N * N; i++) s.rot[i] = kit.int(rand, 0, 3);
      guard++;
    } while (bulbOn(s) && guard < 40);
    s.seen = flow(s);
    s.cx = kit.int(rand, 0, N - 1);
    s.cy = kit.int(rand, 0, N - 1);
    s.progress = countLit(s) / (N * N);
  }
  function start(rand) {
    var s = {
      score: 0,
      over: false,
      won: false,
      level: 1,
      circuits: 0,
      moves: 0,
      wait: 0,
      N: 3,
      sy: 0,
      ty: 0,
      cx: 0,
      cy: 0,
      base: [],
      rot: [],
      seen: [],
    };
    s.N = 3;
    s.sy = kit.int(rand, 0, s.N - 1);
    s.ty = kit.int(rand, 0, s.N - 1);
    kit.timer(s, "clock", 32);
    newBoard(s, rand);
    s.time = kit.secondsLeft(s, "clock");
    s.status = "Board 1";
    return s;
  }
  function step(s, input, rand) {
    kit.fx.step(s);
    if (s.wait > 0) {
      s.wait--;
      if (s.wait === 0) {
        s.level++;
        s.N = Math.min(N_MAX, 3 + Math.floor((s.level - 1) / 2));
        s.sy = kit.int(rand, 0, s.N - 1);
        s.ty = kit.int(rand, 0, s.N - 1);
        newBoard(s, rand);
        s.status = "Board " + s.level;
      }
      s.time = kit.secondsLeft(s, "clock");
      return s;
    }
    var target = -1;
    if (input.pointer && input.pointer.hit) {
      var gx = Math.floor((input.pointer.x - s.bx) / s.c);
      var gy = Math.floor((input.pointer.y - s.by) / s.c);
      if (gx >= 0 && gy >= 0 && gx < s.N && gy < s.N) {
        target = gy * s.N + gx;
        s.cx = gx;
        s.cy = gy;
      }
    }
    if (input.hit.left) s.cx = Math.max(0, s.cx - 1);
    if (input.hit.right) s.cx = Math.min(s.N - 1, s.cx + 1);
    if (input.hit.up) s.cy = Math.max(0, s.cy - 1);
    if (input.hit.down) s.cy = Math.min(s.N - 1, s.cy + 1);
    if (input.hit.a) target = s.cy * s.N + s.cx;
    if (target >= 0) {
      s.rot[target] = (s.rot[target] + 1) % 4;
      s.moves++;
      s.seen = flow(s);
      s.progress = countLit(s) / (s.N * s.N);
      kit.sfx(s, "blip", { pitch: 0.85 });
    }
    if (bulbOn(s)) {
      var pts = 40 + 10 * s.level;
      s.score += pts;
      s.circuits++;
      s.clock += kit.steps(5);
      s.wait = 40;
      s.status = "Circuit lit";
      kit.sfx(s, "coin", { pitch: 1.1 });
      kit.fx.burst(s, s.bx + s.c * s.N + 16, s.by + s.ty * s.c + s.c / 2, { colour: LIT, count: 14, speed: 1.8 });
    }
    if (kit.tick(s, "clock")) {
      s.over = true;
      s.won = false;
      kit.sfx(s, "lose");
    }
    s.time = kit.secondsLeft(s, "clock");
    return s;
  }
  function draw(s) {
    var out = [kit.shape.rect(0, 0, W, H, "bg")];
    var N = s.N;
    var C = s.c;
    var bx = s.bx;
    var by = s.by;
    var i;
    var x;
    var y;
    out.push(kit.shape.rect(bx - 4, by - 4, C * N + 8, C * N + 8, "line", 10));
    for (y = 0; y < N; y++) {
      for (x = 0; x < N; x++) {
        i = y * N + x;
        var cx = bx + x * C + C / 2;
        var cy = by + y * C + C / 2;
        out.push(kit.shape.rect(bx + x * C + 1, by + y * C + 1, C - 2, C - 2, "card", 4));
        var m = maskAt(s, i);
        var on = s.seen[i] === true;
        var col = on ? LIT : WIRE;
        if (m === 0) {
          out.push(kit.shape.circle(cx, cy, 3, DIM));
          continue;
        }
        for (var d = 0; d < 4; d++) {
          if (!(m & BITS[d])) continue;
          out.push(kit.shape.line(cx, cy, cx + (DX[d] * C) / 2, cy + (DY[d] * C) / 2, col, on ? 6 : 4));
        }
        out.push(kit.shape.circle(cx, cy, on ? 5 : 3, col));
      }
    }
    // The battery on the left and the bulb on the right.
    var sy2 = by + s.sy * C + C / 2;
    var ty2 = by + s.ty * C + C / 2;
    var live = s.seen[s.sy * N] === true;
    var battX = bx - 30;
    out.push(kit.shape.rect(battX, sy2 - 13, 20, 26, live ? LIT : "card2", 4));
    out.push(kit.shape.rect(battX + 20, sy2 - 5, bx - (battX + 20), 10, live ? LIT : WIRE));
    out.push(kit.shape.rect(battX + 4, sy2 - 8, 5, 16, live ? "#fffbe8" : WIRE, 1));
    out.push(kit.shape.rect(battX + 11, sy2 - 8, 5, 16, live ? "#fffbe8" : WIRE, 1));
    var bulbX = bx + C * N + 16;
    var lit = bulbOn(s);
    out.push(kit.shape.rect(bx + C * N, ty2 - 4, bulbX - (bx + C * N) - 8, 8, lit ? LIT : WIRE));
    if (lit) out.push(kit.shape.circle(bulbX, ty2, 20, GLOW));
    out.push(kit.shape.circle(bulbX, ty2 - 1, 11, lit ? LIT : "card2"));
    out.push(kit.shape.rect(bulbX - 5, ty2 + 8, 10, 6, "line", 2));
    out.push(kit.shape.circle(bulbX, ty2 - 1, lit ? 5 : 4, lit ? "#fffbe8" : WIRE));
    // The cursor.
    var kx = bx + s.cx * C;
    var ky = by + s.cy * C;
    out.push(kit.shape.rect(kx + 2, ky + 2, C - 4, 2, "a2"));
    out.push(kit.shape.rect(kx + 2, ky + C - 4, C - 4, 2, "a2"));
    out.push(kit.shape.rect(kx + 2, ky + 2, 2, C - 4, "a2"));
    out.push(kit.shape.rect(kx + C - 4, ky + 2, 2, C - 4, "a2"));
    if (s.wait > 0) {
      out = out.concat(kit.shape.banner(bx + 12, by + C * N / 2 - 20, C * N - 24, 40, "Circuit lit  +" + (40 + 10 * s.level), "card2", "fg", 13));
    }
    return kit.fx.draw(s, out);
  }
  return {
    width: W,
    height: H,
    controls: ["left", "up", "down", "right", "a"],
    action: "Spin",
    pointer: true,
    help: "Tap a tile, or move the cursor and press Spin, to turn it a quarter. Light the wire from the battery to the bulb.",
    start: start,
    step: step,
    draw: draw,
  };
}
