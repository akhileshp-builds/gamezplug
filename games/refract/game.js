// Refract: a light puzzle. Turn the mirrors so every beam reaches its own crystal. Beams cross each other, bounce
// off mirrors and stop at walls, and the boards grow and take a second colour as you go.
function game(ctx) {
  var kit = ctx.kit;
  var W = 300;
  var H = 300;
  var LEVELS = 40;
  var EMPTY = 0;
  var MIRROR = 1;
  var WALL = 2;
  var CRYSTAL = 3;
  var EMITTER = 4;
  var DX = [0, 1, 0, -1];
  var DY = [-1, 0, 1, 0];
  var SLASH = [1, 0, 3, 2];
  var BACK = [3, 2, 1, 0];
  var light = ctx.mode === "light";
  var HUES = light ? ["#c62f2f", "#0f7fa8"] : ["#ff6b6b", "#5ad1ff"];

  function reflect(d, rot) {
    return rot === 0 ? SLASH[d] : BACK[d];
  }
  function dirBetween(a, b) {
    if (b[0] > a[0]) return 1;
    if (b[0] < a[0]) return 3;
    if (b[1] > a[1]) return 2;
    return 0;
  }
  function mirrorFor(inD, outD) {
    if ((inD === 1 && outD === 0) || (inD === 0 && outD === 1) || (inD === 3 && outD === 2) || (inD === 2 && outD === 3)) return 0;
    return 1;
  }
  // Every beam, cell by cell, until it is stopped by a wall, a crystal or the edge of the board.
  function trace(s) {
    var N = s.N;
    var i;
    var lit = [];
    for (i = 0; i < s.crystals.length; i++) lit.push(false);
    var segs = [];
    for (i = 0; i < s.kind.length; i++) {
      if (s.kind[i] !== EMITTER) continue;
      var x = i % N;
      var y = Math.floor(i / N);
      var d = s.dir[i];
      var hue = s.col[i];
      var path = [[x, y]];
      for (var n = 0; n < 40; n++) {
        x += DX[d];
        y += DY[d];
        if (x < 0 || y < 0 || x >= N || y >= N) break;
        var j = y * N + x;
        path.push([x, y]);
        if (s.kind[j] === WALL || s.kind[j] === EMITTER) break;
        if (s.kind[j] === CRYSTAL) {
          if (s.col[j] === hue) lit[s.order[j]] = true;
          break;
        }
        if (s.kind[j] === MIRROR) d = reflect(d, s.rot[j]);
      }
      segs.push({ hue: hue, path: path });
    }
    return { segs: segs, lit: lit };
  }
  function solvedNow(s) {
    for (var i = 0; i < s.lit.length; i++) if (!s.lit[i]) return false;
    return s.lit.length > 0;
  }
  function refresh(s) {
    var t = trace(s);
    s.segs = t.segs;
    s.lit = t.lit;
    var n = 0;
    for (var i = 0; i < t.lit.length; i++) if (t.lit[i]) n++;
    s.progress = t.lit.length ? n / t.lit.length : 0;
    s.solved = solvedNow(s);
  }
  function layout(s) {
    s.c = Math.floor(266 / s.N);
    s.bx = Math.round((W - s.c * s.N) / 2);
    s.by = Math.round((H - s.c * s.N) / 2);
  }
  function blank(s) {
    var n = s.N * s.N;
    s.kind = [];
    s.rot = [];
    s.col = [];
    s.dir = [];
    s.order = [];
    for (var i = 0; i < n; i++) {
      s.kind.push(EMPTY);
      s.rot.push(0);
      s.col.push(0);
      s.dir.push(0);
      s.order.push(-1);
    }
    s.crystals = [];
  }
  // A wandering path of at least three cells from one cell to another, over cells nobody has used yet.
  function walk(rand, N, from, to, used, firstDir) {
    var path = [from];
    var seen = [];
    var i;
    for (i = 0; i < N * N; i++) seen.push(false);
    seen[from[1] * N + from[0]] = true;
    var x = from[0] + DX[firstDir];
    var y = from[1] + DY[firstDir];
    if (x < 0 || y < 0 || x >= N || y >= N) return null;
    if (used[y * N + x]) return null;
    path.push([x, y]);
    seen[y * N + x] = true;
    var tx = to[0];
    var ty = to[1];
    for (var n = 0; n < 26; n++) {
      if (x === tx && y === ty) return path.length >= 3 ? path : null;
      var opts = [];
      var better = [];
      var here = Math.abs(x - tx) + Math.abs(y - ty);
      for (var d = 0; d < 4; d++) {
        var nx = x + DX[d];
        var ny = y + DY[d];
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        var k = ny * N + nx;
        if (seen[k] || used[k]) continue;
        opts.push(d);
        if (Math.abs(nx - tx) + Math.abs(ny - ty) < here) better.push(d);
      }
      if (!opts.length) return null;
      var pick = better.length && rand() < 0.62 ? kit.pick(rand, better) : kit.pick(rand, opts);
      x += DX[pick];
      y += DY[pick];
      path.push([x, y]);
      seen[y * N + x] = true;
    }
    return null;
  }
  function build(s, rand) {
    var N = s.N;
    var i;
    blank(s);
    var used = [];
    for (i = 0; i < N * N; i++) used.push(false);
    for (var c = 0; c < s.colours; c++) {
      var side = kit.int(rand, 0, 3);
      var ex;
      var ey;
      var dir;
      if (side === 0) {
        ex = 0;
        ey = kit.int(rand, 0, N - 1);
        dir = 1;
      } else if (side === 1) {
        ex = N - 1;
        ey = kit.int(rand, 0, N - 1);
        dir = 3;
      } else if (side === 2) {
        ex = kit.int(rand, 0, N - 1);
        ey = 0;
        dir = 2;
      } else {
        ex = kit.int(rand, 0, N - 1);
        ey = N - 1;
        dir = 0;
      }
      var from = [ex, ey];
      var eIdx = ey * N + ex;
      if (used[eIdx]) return false;
      var spots = [];
      for (var y = 0; y < N; y++) {
        for (var x = 0; x < N; x++) {
          var k = y * N + x;
          if (used[k]) continue;
          if (Math.abs(x - ex) + Math.abs(y - ey) < 4) continue;
          spots.push([x, y]);
        }
      }
      if (!spots.length) return false;
      var to = kit.pick(rand, spots);
      var tIdx = to[1] * N + to[0];
      used[eIdx] = true;
      var path = walk(rand, N, from, to, used, dir);
      if (!path) return false;
      used[tIdx] = true;
      s.kind[eIdx] = EMITTER;
      s.dir[eIdx] = dir;
      s.col[eIdx] = c;
      s.kind[tIdx] = CRYSTAL;
      s.col[tIdx] = c;
      s.order[tIdx] = s.crystals.length;
      s.crystals.push(tIdx);
      for (var p = 0; p < path.length; p++) {
        var cell = path[p];
        var idx = cell[1] * N + cell[0];
        if (idx === eIdx || idx === tIdx) continue;
        if (used[idx]) return false;
        used[idx] = true;
        if (p === 0 || p === path.length - 1) continue;
        var inD = dirBetween(path[p - 1], cell);
        var outD = dirBetween(cell, path[p + 1]);
        if (inD === outD) continue;
        s.kind[idx] = MIRROR;
        s.rot[idx] = mirrorFor(inD, outD);
        s.col[idx] = c;
      }
    }
    // A few walls in the cells nobody needs, to close off the easy ways round.
    var free = [];
    for (i = 0; i < N * N; i++) if (!used[i] && s.kind[i] === EMPTY) free.push(i);
    free = kit.shuffle(rand, free);
    var walls = Math.min(free.length, 1 + Math.floor(s.level / 3));
    for (i = 0; i < walls; i++) s.kind[free[i]] = WALL;
    return true;
  }
  function simple(s, rand) {
    var N = 5;
    s.N = N;
    blank(s);
    var e = 2 * N;
    s.kind[e] = EMITTER;
    s.dir[e] = 1;
    s.col[e] = 0;
    var t = 2 * N + 3;
    s.kind[t] = CRYSTAL;
    s.col[t] = 0;
    s.order[t] = 0;
    s.crystals.push(t);
    s.kind[1] = MIRROR;
    s.rot[1] = 0;
    s.col[1] = 0;
    s.kind[4 * N + 4] = MIRROR;
    s.rot[4 * N + 4] = 1;
    s.col[4 * N + 4] = 0;
    s.kind[4 * N + 2] = WALL;
    return true;
  }
  function setup(s, rand) {
    s.N = s.level <= 3 ? 5 : s.level <= 10 ? 6 : 7;
    s.colours = s.level <= 4 ? 1 : 2;
    var ok = false;
    for (var t = 0; t < 60 && !ok; t++) ok = build(s, rand);
    if (!ok) {
      s.colours = 1;
      for (t = 0; t < 60 && !ok; t++) ok = build(s, rand);
    }
    if (!ok) simple(s, rand);
    // Scramble: every mirror starts on one of its two angles, not on the answer.
    for (var m = 0; m < s.kind.length; m++) if (s.kind[m] === MIRROR) s.rot[m] = kit.int(rand, 0, 1);
    layout(s);
    s.moves = 0;
    s.wait = 0;
    s.cx = 0;
    s.cy = 0;
    for (var i = 0; i < s.kind.length; i++) {
      if (s.kind[i] === MIRROR) {
        s.cx = i % s.N;
        s.cy = Math.floor(i / s.N);
        break;
      }
    }
    refresh(s);
    // Never hand over a board that is already finished.
    if (s.solved) {
      for (i = 0; i < s.kind.length; i++) {
        if (s.kind[i] === MIRROR) {
          s.rot[i] = 1 - s.rot[i];
          break;
        }
      }
      refresh(s);
    }
    s.status = "Level " + s.level + " of " + LEVELS;
  }
  function start(rand, saved) {
    var level = 1;
    if (saved && typeof saved === "object" && !Array.isArray(saved)) {
      var v = Number(saved.level);
      if (isFinite(v) && v >= 1 && v <= LEVELS) level = Math.floor(v);
    }
    var s = { score: 0, over: false, won: false, level: level, moves: 0, wait: 0, cx: 0, cy: 0, N: 5, colours: 1 };
    s.save = { level: level };
    setup(s, rand);
    return s;
  }
  function rotate(s, idx) {
    if (idx < 0 || idx >= s.kind.length) return false;
    if (s.kind[idx] !== MIRROR) return false;
    s.rot[idx] = 1 - s.rot[idx];
    s.moves++;
    kit.sfx(s, "blip", { pitch: 0.95 });
    refresh(s);
    return true;
  }
  function step(s, input, rand) {
    kit.fx.step(s);
    if (s.wait > 0) {
      s.wait--;
      if (s.wait === 0) {
        if (s.level >= LEVELS) {
          s.over = true;
          s.won = true;
          kit.sfx(s, "win");
        } else {
          s.level++;
          s.save = { level: s.level };
          setup(s, rand);
        }
      }
      return s;
    }
    var target = -1;
    if (input.pointer && input.pointer.hit) {
      var gx = Math.floor((input.pointer.x - s.bx) / s.c);
      var gy = Math.floor((input.pointer.y - s.by) / s.c);
      if (gx >= 0 && gy >= 0 && gx < s.N && gy < s.N) {
        s.cx = gx;
        s.cy = gy;
        target = gy * s.N + gx;
      }
    }
    if (input.hit.left) s.cx = Math.max(0, s.cx - 1);
    if (input.hit.right) s.cx = Math.min(s.N - 1, s.cx + 1);
    if (input.hit.up) s.cy = Math.max(0, s.cy - 1);
    if (input.hit.down) s.cy = Math.min(s.N - 1, s.cy + 1);
    if (input.hit.a) target = s.cy * s.N + s.cx;
    if (target >= 0 && s.kind[target] === MIRROR) rotate(s, target);
    if (s.solved) {
      var pts = 90 + 10 * s.level - Math.min(60, s.moves * 2);
      if (pts < 20) pts = 20;
      s.score += pts;
      s.wait = 42;
      s.status = "Crystals lit";
      kit.sfx(s, "power", { pitch: 1.15 });
      kit.fx.burst(s, s.bx + s.c * s.N / 2, s.by + s.c * s.N / 2, { colour: HUES[0], count: 16, speed: 2 });
      kit.fx.pop(s, W / 2, s.by + s.c * s.N / 2, "Level clear", { colour: HUES[1], size: 14, seconds: 1, rise: 18 });
    }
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
        out.push(kit.shape.rect(bx + x * C + 1, by + y * C + 1, C - 2, C - 2, "card", 4));
        if (s.kind[i] === WALL) {
          out.push(kit.shape.rect(bx + x * C + 4, by + y * C + 4, C - 8, C - 8, "card2", 6));
          out.push(kit.shape.rect(bx + x * C + 4, by + y * C + 4, C - 8, 2, "line"));
          out.push(kit.shape.rect(bx + x * C + 4, by + y * C + C - 6, C - 8, 2, "line"));
          out.push(kit.shape.rect(bx + x * C + 4, by + y * C + 4, 2, C - 8, "line"));
          out.push(kit.shape.rect(bx + x * C + C - 6, by + y * C + 4, 2, C - 8, "line"));
        }
      }
    }
    // The beams, under the pieces they pass. The wide red one goes down first, so the thin blue one stays visible
    // where the two run along the same squares.
    for (var pass = 0; pass < 2; pass++) {
    for (i = 0; i < s.segs.length; i++) {
      var seg = s.segs[i];
      if (pass === 0 && seg.hue !== 0) continue;
      if (pass === 1 && seg.hue === 0) continue;
      var hue = HUES[seg.hue];
      var wide = seg.hue === 0 ? 4.5 : 2.5;
      for (var p = 1; p < seg.path.length; p++) {
        var a = seg.path[p - 1];
        var b = seg.path[p];
        var x1 = bx + a[0] * C + C / 2;
        var y1 = by + a[1] * C + C / 2;
        var x2 = bx + b[0] * C + C / 2;
        var y2 = by + b[1] * C + C / 2;
        out.push(kit.shape.line(x1, y1, x2, y2, hue + "33", wide + 6));
        out.push(kit.shape.line(x1, y1, x2, y2, hue, wide));
      }
    }
    }
    for (y = 0; y < N; y++) {
      for (x = 0; x < N; x++) {
        i = y * N + x;
        var cx = bx + x * C + C / 2;
        var cy = by + y * C + C / 2;
        if (s.kind[i] === MIRROR) {
          var q = C / 2 - 5;
          if (s.rot[i] === 0) out.push(kit.shape.line(cx - q, cy + q, cx + q, cy - q, "fg", 5));
          else out.push(kit.shape.line(cx - q, cy - q, cx + q, cy + q, "fg", 5));
        } else if (s.kind[i] === CRYSTAL) {
          var hue2 = HUES[s.col[i]];
          var on = s.lit[s.order[i]] === true;
          var r = C / 3;
          if (on) out.push(kit.shape.circle(cx, cy, r * 1.7, hue2 + "3a"));
          out.push(kit.shape.poly(on ? hue2 : hue2 + "4d", [cx, cy - r, cx + r, cy, cx, cy + r, cx - r, cy]));
          out.push(kit.shape.poly(hue2, [cx, cy - r * 0.5, cx + r * 0.5, cy, cx, cy + r * 0.5, cx - r * 0.5, cy]));
          if (on) out.push(kit.shape.circle(cx, cy, r * 0.32, "#ffffff"));
        } else if (s.kind[i] === EMITTER) {
          var hue3 = HUES[s.col[i]];
          var d = s.dir[i];
          out.push(kit.shape.circle(cx, cy, C * 0.26, hue3 + "55"));
          out.push(kit.shape.circle(cx, cy, C * 0.19, hue3));
          out.push(kit.shape.circle(cx, cy, C * 0.08, "#ffffff"));
          out.push(
            kit.shape.poly(hue3, [
              cx + DX[d] * (C / 2 - 2),
              cy + DY[d] * (C / 2 - 2),
              cx + DX[d] * 5 + DY[d] * 6,
              cy + DY[d] * 5 + DX[d] * 6,
              cx + DX[d] * 5 - DY[d] * 6,
              cy + DY[d] * 5 - DX[d] * 6,
            ])
          );
        }
      }
    }
    // The cursor.
    var kx = bx + s.cx * C;
    var ky = by + s.cy * C;
    out.push(kit.shape.rect(kx + 2, ky + 2, C - 4, 2, "a1"));
    out.push(kit.shape.rect(kx + 2, ky + C - 4, C - 4, 2, "a1"));
    out.push(kit.shape.rect(kx + 2, ky + 2, 2, C - 4, "a1"));
    out.push(kit.shape.rect(kx + C - 4, ky + 2, 2, C - 4, "a1"));
    if (s.wait > 0) {
      out = out.concat(kit.shape.banner(bx + 10, by + (C * N) / 2 - 20, C * N - 20, 40, "Level clear", "card2", "fg", 13));
    }
    return kit.fx.draw(s, out);
  }
  return {
    width: W,
    height: H,
    controls: ["left", "up", "down", "right", "a"],
    action: "Turn",
    pointer: true,
    help: "Tap a mirror, or move the cursor and press Turn, to flip it. Send every beam into the crystal of its own colour.",
    start: start,
    step: step,
    draw: draw,
  };
}
