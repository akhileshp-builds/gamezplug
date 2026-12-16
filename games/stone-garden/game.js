// Stone Garden: a pushing puzzle written as rewrite rules for kit.rules, the way of PuzzleScript. The six rules below
// are the whole game: pushing, ponds that a stone fills, ice that a stone slides over, and a gate held open by weight
// on a switch. The rest reads keys and swipes, glides the pieces (kit.tween), keeps stars (state.save) and paints.
function game(ctx) {
  var kit = ctx.kit, R = kit.rules, P = kit.pixel, S = kit.shape, T = kit.tween, U = kit.ui, FX = kit.fx;
  var W = 270, H = 300, CELL = 30, TOP = 34, BH = 210, HOLD = 26;
  var dark = ctx.mode === "dark";
  var C = dark
    ? { lawn: "#2a4a36", lawn2: "#254231", tuft: "#3a6b48", hedgeD: "#143222", hedge: "#1f5a37", leaf: "#2f7a4a", leafHi: "#4da468", water: "#1f5f8f", waterD: "#174a70", wave: "#8ccdf0", ice: "#86c3da", iceHi: "#d6f2fb", iceLo: "#5f9fb8", gold: "#ffd166", goldD: "#a87a22", slab: "#8a929b", slabHi: "#b9c0c8", sw: "#c3a0ff", swD: "#5d3fa8", wood: "#b07a40", woodD: "#6b4520", sill: "#565d66", sill2: "#6b737d", shade: "#00000040", pad: "#3f9a55", petal: "#ffd9ec", dim: "#5b6b62" }
    : { lawn: "#cfe8b9", lawn2: "#c1dfa8", tuft: "#9bc882", hedgeD: "#225a36", hedge: "#2f7a48", leaf: "#3f9558", leafHi: "#74c488", water: "#58a8de", waterD: "#3b8ac2", wave: "#e8f6ff", ice: "#cdeefa", iceHi: "#ffffff", iceLo: "#9fd2e8", gold: "#e3a400", goldD: "#8f6400", slab: "#9aa1a8", slabHi: "#c9ced4", sw: "#8a5cf0", swD: "#4d2fa3", wood: "#b9834a", woodD: "#7a5128", sill: "#aab1b9", sill2: "#c3c9cf", shade: "#00000026", pad: "#3f9a55", petal: "#ff8fbf", dim: "#a9b7a4" };

  var puzzle = R.compile({
    layers: [["pond", "bridge", "ice", "sill"], ["plate", "switch"], ["gardener", "hedge", "stone", "gate"]],
    groups: { solid: ["gardener", "hedge", "stone", "gate"], weight: ["gardener", "stone"] },
    player: "gardener",
    legend: { "#": "hedge", ".": "", "P": "gardener", "*": "stone", "O": "plate", "@": "stone plate", "~": "pond", "-": "ice", "o": "ice plate", "S": "switch", "G": "sill gate" },
    rules: [
      "[ > gardener | stone ] -> [ > gardener | > stone ] blip",
      "[ > gardener | pond ] -> [ gardener | pond ]",
      // A pushed stone that meets clear ice goes on to the next cell, and again: it slides until something stops it.
      "[ > stone | ice no solid ] -> [ | > stone ice ]",
      "late [ stone pond ] -> [ bridge ] boom",
      // The gate is down while the switch bears weight, and it cannot rise under something standing in it.
      "late [ sill gate ] [ switch weight ] -> [ sill ] [ switch weight ] power",
      "late [ sill no solid ] [ switch no weight ] -> [ sill gate ] [ switch ] hit",
    ],
    win: ["all plate on stone"],
    levels: [
      ["#########", "#.......#", "#.P.*.O.#", "#.......#", "#########"],
      ["#########", "#...#...#", "#.*...O.#", "#.P.#...#", "#.*...O.#", "#...#...#", "#########"],
      ["#########", "#...#...#", "#.*.~.O.#", "#.P.#...#", "#.*.#...#", "#...#...#", "#########"],
      ["#########", "#.O.#...#", "#.*.#..O#", "#P*.~...#", "#.*.#.#.#", "#...#...#", "#########"],
      ["#########", "#P..#...#", "#.**~.O.#", "#...#...#", "#.*.~.O.#", "#...#...#", "#########"],
      ["#########", "#....o..#", "#.*---O.#", "#.P.....#", "#....*..#", "#.......#", "#########"],
      ["#########", "#.......#", "#.*--oO.#", "#.P.....#", "#.....*.#", "#.......#", "#########"],
      ["#########", "#....#..#", "#.*-~-oO#", "#.P..#..#", "#.**.#..#", "#....#..#", "#########"],
      ["#########", "#...#...#", "#.*.G.O.#", "#.P.#...#", "#.*.#...#", "#.S.#...#", "#########"],
      ["#########", "#.O.#...#", "#.*.#.*.#", "#PS*G...#", "#...#.~.#", "#...#O.O#", "#########"],
      ["#########", "#...#.O.#", "#.*.#...#", "#.P*G...#", "#.*.#...#", "#.S.#.O.#", "#########"],
      ["#########", "#...P#O.#", "#.*..#*.#", "##S..#..#", "#.*-oG-O#", "#~.*.#..#", "#########"],
    ],
  });
  var LEVELS = puzzle.levels.length;
  // The fewest moves each garden can be solved in (found by a search over the rules), for the stars.
  var PAR = [3, 16, 16, 22, 35, 11, 15, 27, 8, 19, 27, 35];
  var NAMES = ["First Stone", "Two Plates", "The Pond", "Stepping Stone", "Twin Ponds", "First Frost", "Backstop", "Thin Ice", "The Gate", "No Way Back", "Doorstop", "Grand Garden"];
  var HINTS = ["Push the stone onto the gold plate", "Stones only move when pushed", "A stone fills a pond and makes a path", "", "", "On ice a stone slides until it is stopped", "", "", "Weight on the round switch opens the gate", "A gate stays open while something is in it", "", ""];
  var WAYS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
  var TUNES = [
    [["E4 G4 A4:2 G4 E4 D4:2 E4 G4 B4:2 A4 G4 E4:2 C5 B4 A4:2 G4 A4 E4:2 D4 E4 G4:2 E4 D4 C4:2", "A2:4 E3:4 G2:4 D3:4 F2:4 C3:4 G2:4 C3:4"], { tempo: 84, volume: 0.3 }],
    [["E5:2 B4 G4 A4:2 B4:2 D5:2 A4 F#4 G4:2 A4:2 C5:2 G4 E4 F#4:2 G4:2 B4:2 A4 F#4 E4:4", "E3:4 G3:4 D3:4 B2:4 C3:4 A2:4 B2:4 E3:4"], { tempo: 76, volume: 0.28, wave: "sine" }],
    [["A4 C5 E5:2 D5 C5 B4:2 G4 B4 D5:2 C5 B4 A4:2 F4 A4 C5:2 B4 A4 G#4:2 A4 E4 A4:2 - E4 A4:2", "A2:2 E3:2 A2:2 E3:2 G2:2 D3:2 G2:2 D3:2 F2:2 C3:2 F2:2 C3:2 E2:2 B2:2 A2:4"], { tempo: 92, volume: 0.3 }],
    [["C4:2 E4 G4 A4:2 G4:2 F4:2 A4 C5 B4:2 G4:2", "C3:4 A2:4 F2:4 G2:4"], { tempo: 66, volume: 0.26 }],
  ];

  var STONE = P.sprite([
    "....ooooooo....", "..oohhhhsssoo..", ".ohhHHhsssssso.", ".ohHHhssssssso.", "ohhHhsssssssddo", "ohhhssssssssddo", "ohsssssscsssddo", "ossssssccsssddo",
    "osssssscssssddo", "ossssssssssdddo", "ossssssssssdddo", ".osssssssddddo.", ".oddsssddddddo.", "..oodddddddoo..", "....ooooooo....",
  ], { o: "#4a525c", h: "#c3cad2", H: "#eef1f4", s: "#a3abb5", d: "#78818c", c: "#6a737e" });
  var SKIN = { h: "#e0a23c", H: "#f6c765", n: "#b9781f", f: "#f1c9a0", k: "#2b2230", b: "#3d7bd4", B: "#2f62ae", y: "#ffe08a", p: "#5a4634", r: "#d98a7a" };
  var FRONT = P.sprite([
    "....hhhhhhh....", "...hHHHHHHHh...", "...hhhhhhhhh...", ".nnnnnnnnnnnnn.", "hhhhhhhhhhhhhhh", "...fffffffff...", "...fkfffffkf...", "...fffffffff...",
    "....fffrfff....", "..bbbbbbbbbbb..", ".fbbbbbybbbbbf.", ".fbbbbbybbbbbf.", "..BBBBBBBBBBB..", "...ppp...ppp...", "...kkk...kkk...",
  ], SKIN);
  var BACK = P.sprite([
    "....hhhhhhh....", "...hHHHHHHHh...", "...hhhhhhhhh...", ".nnnnnnnnnnnnn.", "hhhhhhhhhhhhhhh", "...hhhhhhhhh...", "...ppppppppp...", "...fpppppppf...",
    "....fffffff....", "..bbbbbbbbbbb..", ".fbbbbbbbbbbbf.", ".fbbbbbbbbbbbf.", "..BBBBBBBBBBB..", "...ppp...ppp...", "...kkk...kkk...",
  ], SKIN);

  function r2(v) { return Math.round(v * 100) / 100; }
  function star(cx, cy, r, colour) {
    var pts = [];
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
      pts.push(r2(cx + Math.cos(a) * rr), r2(cy + Math.sin(a) * rr));
    }
    return S.poly(colour, pts);
  }
  function stars3(out, cx, cy, r, n, gap) {
    for (var i = 0; i < 3; i++) out.push(star(cx + (i - 1) * gap, cy, r, i < n ? C.gold : C.dim));
  }
  function limits(n) {
    var p = PAR[n];
    return [p + Math.floor(p / 8), p + Math.floor(p / 2) + 2];
  }
  function starsFor(n, moves) {
    var l = limits(n);
    return moves <= l[0] ? 3 : moves <= l[1] ? 2 : 1;
  }
  function total(s) {
    var n = 0;
    for (var i = 0; i < LEVELS; i++) n += s.stars[i];
    return n;
  }
  function open(s, i) { return i < 2 || s.stars[i - 1] > 0 || s.stars[i - 2] > 0; }
  function find(b, name, layer) {
    for (var i = 0; i < b.cells.length; i++) if (b.cells[i][layer] === name) return i;
    return -1;
  }
  function origin(b) { return { x: (W - CELL * b.w) / 2, y: TOP + (BH - CELL * b.h) / 2 }; }
  function centre(b, i) {
    var o = origin(b);
    return { x: o.x + (i % b.w) * CELL + CELL / 2, y: o.y + Math.floor(i / b.w) * CELL + CELL / 2 };
  }
  var MENU = { x: 6, y: 7, w: 42, h: 20 }, RETRY = { x: 52, y: 7, w: 42, h: 20 };
  var MAPB = U.grid({ x: 15, y: 58, w: 240, h: 190 }, 4, 3, 8);
  var DONEB = U.grid({ x: 39, y: 178, w: 192, h: 26 }, 3, 1, 6);
  var PAUSEB = U.column({ x: 65, y: 112, w: 140, h: 100 }, 3, 28, 8);

  function tune(s, n) { kit.music(s, TUNES[n][0], TUNES[n][1]); }
  function toMap(s, at) {
    s.mode = 0;
    s.pick = kit.clamp(at, 0, LEVELS - 1);
    s.status = "Choose a garden";
    s.progress = total(s) / (3 * LEVELS);
    T.clear(s);
    tune(s, 3);
  }
  function enter(s, level) {
    s.level = level;
    s.board = R.load(puzzle, level - 1);
    s.mode = 1;
    s.ev = null;
    s.mv = null;
    s.cel = 0;
    s.gc = 1;
    s.gate = 1;
    s.bump = 0;
    s.push = 0;
    s.look = 0;
    s.ah = -1;
    s.off = true;
    s.click = null;
    s.status = "Garden " + level + ": " + NAMES[level - 1];
    s.progress = total(s) / (3 * LEVELS);
    T.clear(s);
    T.to(s, "in", 0, 1, 0.35, "back");
    tune(s, level > 8 ? 2 : level > 5 ? 1 : 0);
  }
  function keep(s) { s.save = { v: 2, st: s.stars.slice(), bm: s.bm.slice() }; }

  // What was waiting for the stone to arrive: the splash, the click of a plate, the win.
  function land(s) {
    var ev = s.ev, b = s.board, c;
    s.ev = null;
    s.mv = null;
    if (!ev) return;
    if (ev.sink >= 0) {
      c = centre(b, ev.sink);
      kit.sfx(s, "boom", { pitch: 0.8 });
      FX.burst(s, c.x, c.y, { colours: [C.wave, C.water, "#ffffff"], count: 14, speed: 70, gravity: 160, seconds: 0.5, angle: -Math.PI / 2, spread: 1.2 });
      FX.shake(s, 3, 0.2);
      s.click = { i: ev.sink, t: 22, k: 1 };
    } else if (ev.plate >= 0) {
      c = centre(b, ev.plate);
      kit.sfx(s, "coin", { pitch: 0.9 + 0.15 * covered(b) });
      kit.sfx(s, "tick", { pitch: 0.6 });
      FX.burst(s, c.x, c.y, { colours: [C.gold, "#ffffff"], count: 8, speed: 50, seconds: 0.35, size: 2 });
      s.click = { i: ev.plate, t: 18, k: 0 };
    } else if (ev.slide) {
      kit.sfx(s, "hit", { pitch: 1.4 });
      FX.shake(s, 1.5, 0.1);
    }
    if (ev.won) finish(s);
  }
  function covered(b) {
    var n = 0;
    for (var i = 0; i < b.cells.length; i++) if (b.cells[i][1] === "plate" && b.cells[i][2] === "stone") n++;
    return n;
  }
  function finish(s) {
    var n = s.level - 1, b = s.board, moves = b.turns, st = starsFor(n, moves);
    s.last = { st: st, moves: moves, best: s.bm[n] === 0 || moves < s.bm[n] };
    if (st > s.stars[n]) s.stars[n] = st;
    if (s.last.best) s.bm[n] = moves;
    var pts = 100 * st + Math.max(0, 60 - 3 * Math.max(0, moves - PAR[n]));
    if (pts > s.pts[n]) { s.score += pts - s.pts[n]; s.pts[n] = pts; }
    keep(s);
    s.progress = total(s) / (3 * LEVELS);
    s.status = "Solved in " + moves + " moves";
    s.cel = 50;
    kit.sfx(s, "win");
    FX.flash(s, "#ffd166", 0.3);
    for (var i = 0; i < b.cells.length; i++) if (b.cells[i][1] === "plate") {
      var c = centre(b, i);
      FX.burst(s, c.x, c.y, { colours: ["#ffd166", "#7fd18b", "#ffffff"], count: 9, speed: 80, seconds: 0.6 });
    }
  }
  function move(s, dir) {
    if (s.ev) land(s);
    if (s.cel > 0) return;
    var b = s.board, g = find(b, "gardener", 2), w = WAYS[dir], step = w[1] * b.w + w[0];
    if (g < 0) return;
    var hadStone = b.cells[g + step] && b.cells[g + step][2] === "stone";
    var gates = R.count(puzzle, b, "gate");
    var turn = R.move(puzzle, b, dir);
    if (dir === "left") s.face = -1;
    if (dir === "right") s.face = 1;
    s.look = dir === "up" ? 1 : 0;
    s.bd = dir;
    if (!turn.moved) {
      s.bump = 9;
      kit.sfx(s, "tick", { pitch: 0.55 });
      return;
    }
    var g2 = find(b, "gardener", 2), before = b.undo[b.undo.length - 1];
    if (g2 !== g) {
      T.to(s, "gx", g % b.w, g2 % b.w, 0.12, "out");
      T.to(s, "gy", Math.floor(g / b.w), Math.floor(g2 / b.w), 0.12, "out");
    }
    if (hadStone && g2 === g + step) {
      var j = g2, sink = false, dist = 0;
      for (var k = 0; k < 10; k++) {
        j += step;
        dist++;
        if (!b.cells[j]) { j = -1; break; }
        if (before[j][0] === "pond" && b.cells[j][0] === "bridge") { sink = true; break; }
        if (b.cells[j][2] === "stone" && before[j][2] !== "stone") break;
      }
      if (j >= 0) {
        var secs = 0.1 + 0.045 * dist, how = dist > 1 ? "inOut" : "out";
        T.to(s, "sx", g2 % b.w, j % b.w, secs, how);
        T.to(s, "sy", Math.floor(g2 / b.w), Math.floor(j / b.w), secs, how);
        s.mv = { to: j, sink: sink };
        s.ev = { n: Math.round(secs * 60), sink: sink ? j : -1, plate: !sink && b.cells[j][1] === "plate" ? j : -1, slide: dist > 1, won: turn.won };
        s.push = 9;
        kit.sfx(s, dist > 1 ? "shoot" : "blip", { pitch: dist > 1 ? 1.7 : 0.8 + (b.turns % 3) * 0.08 });
      }
    } else kit.sfx(s, "tick", { pitch: 1.5 + (b.turns % 2) * 0.3 });
    var now = R.count(puzzle, b, "gate");
    if (now !== gates) {
      s.gc = now > 0 ? 1 : 0;
      kit.sfx(s, now > 0 ? "hit" : "power", { pitch: now > 0 ? 0.7 : 1.2 });
      var sw = find(b, "switch", 1);
      if (sw >= 0) s.click = { i: sw, t: 16, k: 2 };
    }
    if (turn.won && !s.ev) finish(s);
  }
  function undo(s) {
    if (s.cel > 0) return;
    s.ev = null;
    s.mv = null;
    if (!R.undo(s.board)) { kit.sfx(s, "tick", { pitch: 0.5 }); return; }
    T.clear(s);
    s.gc = R.count(puzzle, s.board, "gate") > 0 ? 1 : 0;
    s.look = 0;
    kit.sfx(s, "tick", { pitch: 1.1 });
    kit.sfx(s, "jump", { pitch: 0.6 });
  }

  // ---- Painting ----
  function tile(out, name, px, py, cx, cy, s) {
    var i, m = CELL;
    if (name === "pond") {
      out.push(S.rect(px, py, m, m, C.water), S.rect(px, py, m, 3, C.waterD));
      var ph = ((s.t + cx * 37 + cy * 53) % 150) / 150;
      if (ph < 0.6) {
        var rr = 2 + ph * 16;
        out.push(S.circle(px + 15, py + 16, r2(rr), C.wave + (ph < 0.3 ? "70" : "38")), S.circle(px + 15, py + 16, r2(Math.max(0, rr - 1.6)), C.water));
      }
      if ((cx + cy) % 2) out.push(S.circle(px + 21, py + 22, 4, C.pad), S.rect(px + 21, py + 20, 4, 2, C.water));
      out.push(S.rect(px + 4 + ((s.t >> 3) + cx * 9) % 16, py + 8, 6, 1.5, C.wave, 1));
    } else if (name === "bridge") {
      out.push(S.rect(px, py, m, m, C.water), S.rect(px, py, m, 3, C.waterD), S.rect(px + 2, py + 3, m - 4, m - 5, "#5f6872", 7), S.rect(px + 2, py + 2, m - 4, m - 7, C.slab, 7), S.rect(px + 6, py + 5, 10, 3, C.slabHi, 2), S.circle(px + 21, py + 17, 2, C.leaf), S.circle(px + 9, py + 19, 1.5, C.leaf));
    } else if (name === "ice") {
      out.push(S.rect(px, py, m, m, C.iceLo), S.rect(px + 1, py + 1, m - 2, m - 2, C.ice, 3), S.line(px + 6, py + 12, px + 13, py + 5, C.iceHi, 2), S.line(px + 16, py + 24, px + 24, py + 16, C.iceHi, 1.5));
      if ((s.t + cx * 41 + cy * 17) % 90 < 12) out.push(star(px + 22, py + 8, 3.5, C.iceHi));
    } else if (name === "sill") {
      out.push(S.rect(px, py, m, m, C.sill), S.rect(px + 2, py + 2, 12, 12, C.sill2, 2), S.rect(px + 16, py + 16, 12, 12, C.sill2, 2));
      var gh = Math.round(4 + 20 * s.gate);
      out.push(S.rect(px + 2, py + m - 3 - gh, 4, gh + 2, C.woodD, 1), S.rect(px + m - 6, py + m - 3 - gh, 4, gh + 2, C.woodD, 1));
      if (s.gate > 0.15) {
        for (i = 0; i < 4; i++) out.push(S.rect(px + 7 + i * 5, py + m - 2 - gh, 3, gh, C.wood, 1));
        out.push(S.rect(px + 4, py + m - gh + 1, m - 8, 3, C.woodD, 1));
        if (s.gate > 0.7) out.push(S.poly(C.sw, [px + 15, py + 9, px + 19, py + 14, px + 15, py + 19, px + 11, py + 14]));
      }
    } else if (name === "plate") {
      var on = s.board.cells[cy * s.board.w + cx][2] === "stone";
      var pu = on ? 0 : Math.sin(s.t / 14 + cx) * 0.8;
      out.push(S.rect(px + 1, py + 2, m - 2, m - 3, C.goldD, 6), S.rect(px + 1, py + 1, m - 2, m - 4, C.gold, 6), S.rect(r2(px + 7 - pu), r2(py + 6 - pu), r2(m - 14 + 2 * pu), r2(m - 14 + 2 * pu), C.goldD + "66", 4));
      for (i = 0; i < 4; i++) out.push(S.circle(px + (i % 2 ? 5 : m - 5), py + (i < 2 ? 5 : m - 7), 1.2, C.goldD));
    } else if (name === "switch") {
      var dn = s.board.cells[cy * s.board.w + cx][2] !== "";
      out.push(S.circle(px + 15, py + 17, 11, C.swD), S.circle(px + 15, py + (dn ? 16 : 14), 10, C.sw), S.poly(C.swD, [px + 15, py + (dn ? 11 : 9), px + 19, py + (dn ? 16 : 14), px + 15, py + (dn ? 21 : 19), px + 11, py + (dn ? 16 : 14)]));
    } else if (name === "hedge") {
      out.push(S.rect(px, py, m, m, C.hedgeD), S.rect(px, py - 2, m, m - 4, C.hedge, 6), S.rect(px + 2, py - 1, m - 4, 9, C.leaf, 4));
      var h = cx * 7 + cy * 13;
      out.push(S.circle(px + 6 + h % 5, py + 5, 2, C.leafHi), S.circle(px + 18 + h % 7, py + 8 + h % 4, 2, C.leafHi), S.circle(px + 9 + h % 9, py + 16, 2, C.leaf), S.circle(px + 21 - h % 6, py + 19, 1.6, C.hedgeD));
      if (h % 11 === 0) out.push(S.circle(px + 14, py + 11, 2.2, C.petal), S.circle(px + 14, py + 11, 0.9, "#ffe066"));
    }
  }
  function stoneAt(out, x, y, lit, held) {
    out.push(S.rect(r2(x + 3), r2(y + 24), 24, 5, C.shade, 3));
    P.draw(STONE, x, y, { scale: 2 }).forEach(function (r) { out.push(r); });
    if (lit) out.push(S.line(r2(x + 19), r2(y + 5), r2(x + 22), r2(y + 8), C.gold, 2.4), S.line(r2(x + 22), r2(y + 8), r2(x + 27), r2(y + 1), C.gold, 2.4));
    // A stone hides the switch it holds down, so it wears the switch's mark.
    if (held) out.push(S.circle(r2(x + 15), r2(y + 16), 6.5, C.swD), S.poly(C.sw, [r2(x + 15), r2(y + 11), r2(x + 19), r2(y + 16), r2(x + 15), r2(y + 21), r2(x + 11), r2(y + 16)]));
  }
  function board(s, out) {
    var b = s.board, o = origin(b), x, y;
    var zoom = T.at(s, "in", 1);
    out.push(S.rect(o.x - 3, o.y - 5, b.w * CELL + 6, b.h * CELL + 8, C.hedgeD, 8), S.rect(o.x, o.y, b.w * CELL, b.h * CELL, C.lawn));
    for (y = 0; y < b.h; y++) for (x = 0; x < b.w; x++) {
      var px = o.x + x * CELL, py = o.y + y * CELL, cell = b.cells[y * b.w + x], q = x * 11 + y * 5;
      if (cell[2] === "hedge" || cell[0]) continue;
      if ((x + y) % 2) out.push(S.rect(px, py, CELL, CELL, C.lawn2));
      if (!cell[1] && q % 4 === 0) out.push(S.rect(px + 6 + q % 13, py + 9 + q % 11, 2, 5, C.tuft, 1), S.rect(px + 9 + q % 13, py + 11 + q % 11, 2, 4, C.tuft, 1));
      if (!cell[1] && q % 9 === 2) out.push(S.circle(px + 21, py + 21, 2, C.petal), S.circle(px + 21, py + 21, 0.9, "#ffe066"));
    }
    var mvTo = s.mv ? s.mv.to : -1;
    R.each(b, function (name, cx, cy, layer) {
      if (layer > 1 && name !== "hedge") return;
      var at = cy * b.w + cx;
      tile(out, name === "bridge" && s.mv && s.mv.sink && at === mvTo ? "pond" : name, o.x + cx * CELL, o.y + cy * CELL, cx, cy, s);
    });
    if (s.click && s.click.t > 0) {
      var cc = centre(b, s.click.i), k = 1 - s.click.t / 22, ring = s.click.k === 1 ? C.wave : s.click.k === 2 ? C.sw : C.gold;
      out.push(S.circle(cc.x, cc.y, r2(6 + k * 14), ring + (k < 0.5 ? "90" : "40")), S.circle(cc.x, cc.y, r2(3 + k * 13), s.click.k === 1 ? C.water : s.click.k === 2 ? C.swD : C.goldD));
    }
    R.each(b, function (name, cx, cy, layer) {
      if (layer !== 2 || name !== "stone" || cy * b.w + cx === mvTo) return;
      var lit = b.cells[cy * b.w + cx][1] === "plate";
      stoneAt(out, o.x + cx * CELL, o.y + cy * CELL - (lit && s.cel > 0 ? Math.abs(Math.sin(s.cel / 5)) * 4 : 0), lit, b.cells[cy * b.w + cx][1] === "switch");
    });
    if (s.mv) stoneAt(out, o.x + T.at(s, "sx", 0) * CELL, o.y + T.at(s, "sy", 0) * CELL, false);
    var g = find(b, "gardener", 2);
    if (g >= 0) {
      var gx = o.x + T.at(s, "gx", g % b.w) * CELL, gy = o.y + T.at(s, "gy", Math.floor(g / b.w)) * CELL;
      var tw = s.tweens && s.tweens.gx ? s.tweens.gx.t / s.tweens.gx.d : 1;
      var hop = tw < 1 ? Math.sin(tw * Math.PI) * 3 : 0;
      var w = WAYS[s.bd] || [0, 0], lean = s.push > 0 ? 2 : 0, bump = s.bump > 0 ? Math.sin(s.bump / 9 * Math.PI) * 4 : 0;
      if (s.cel > 0) hop = Math.abs(Math.sin(s.cel / 6)) * 7;
      gx += w[0] * (lean + bump);
      gy += w[1] * (lean + bump) - hop - (zoom < 1 ? (1 - zoom) * 10 : 0);
      out.push(S.rect(r2(gx + 4), r2(gy + 26 + hop), 22, 4, C.shade, 2));
      P.draw(s.look ? BACK : FRONT, r2(gx), r2(gy - 1), { scale: 2, flip: s.face < 0 }).forEach(function (r) { out.push(r); });
      if (!s.look && s.t % 190 < 7) out.push(S.rect(r2(gx + 6), r2(gy + 11), 18, 2, SKIN.f));
    }
  }
  function hud(s, out) {
    var b = s.board, n = s.level - 1, l = limits(n), now = starsFor(n, Math.max(b.turns, 1));
    out.push(S.rect(MENU.x, MENU.y, MENU.w, MENU.h, "card2", 6), S.text(MENU.x + MENU.w / 2, MENU.y + MENU.h / 2, "Menu", "fg", 10));
    out.push(S.rect(RETRY.x, RETRY.y, RETRY.w, RETRY.h, "card2", 6), S.text(RETRY.x + RETRY.w / 2, RETRY.y + RETRY.h / 2, "Retry", "fg", 10));
    out.push(S.text(W - 62, 17, b.turns + (b.turns === 1 ? " move" : " moves"), "fg", 11, "right"));
    stars3(out, W - 32, 17, 6.5, now, 15);
    out.push(S.text(W / 2, 261, s.level + ". " + NAMES[n], "fg", 12));
    var hint = HINTS[n] && s.stars[n] === 0 ? HINTS[n] : "3 stars: " + l[0] + " moves or fewer.  2 stars: " + l[1];
    out.push(S.text(W / 2, 279, hint, "muted", 10));
    if (b.turns === 0 && s.t % 240 > 150) out.push(S.text(W / 2, 293, "Hold Undo for the menu", "muted", 8));
  }
  function panel(s, out) {
    var y = T.at(s, "panel", 70), n = s.level - 1, i;
    out.push(S.rect(0, 0, W, H, dark ? "#00000066" : "#ffffff66"));
    out.push(S.rect(28, y - 2, 214, 152, "line", 12), S.rect(30, y, 210, 148, "card", 10));
    out.push(S.text(W / 2, y + 20, s.level >= LEVELS ? "The last garden is tended!" : "Garden " + s.level + " tended!", "fg", 14));
    for (i = 0; i < 3; i++) {
      var k = i < s.last.st ? kit.ease.back((s.pt - 16 - i * 16) / 12) : 0;
      out.push(star(W / 2 + (i - 1) * 40, y + 52, 15, C.dim));
      if (k > 0) out.push(star(W / 2 + (i - 1) * 40, y + 52, r2(15 * k), C.gold), star(W / 2 + (i - 1) * 40, y + 52, r2(8 * k), "#fff1b8"));
    }
    out.push(S.text(W / 2, y + 80, s.last.moves + " moves.  Fewest possible: " + PAR[n], "fg", 11));
    out.push(S.text(W / 2, y + 95, s.last.best ? "Your best yet" : "Your best: " + s.bm[n] + " moves", s.last.best ? "a1" : "muted", 10));
    var boxes = DONEB.map(function (bx) { return { x: bx.x, y: bx.y + y - 70, w: bx.w, h: bx.h }; });
    U.buttons(boxes, [s.level >= LEVELS ? "Finish" : "Next", "Retry", "Gardens"], s.pick, { size: 11 }).forEach(function (r) { out.push(r); });
  }
  function pauseMenu(s, out) {
    out.push(S.rect(0, 0, W, H, dark ? "#00000080" : "#ffffff80"), S.rect(48, 78, 174, 146, "line", 12), S.rect(50, 80, 170, 142, "card", 10));
    out.push(S.text(W / 2, 97, "Garden " + s.level + ": " + NAMES[s.level - 1], "fg", 11));
    U.buttons(PAUSEB, ["Keep going", "Start this garden again", "All gardens"], s.pick, { size: 10.5 }).forEach(function (r) { out.push(r); });
  }
  function map(s, out) {
    var i, tot = total(s);
    for (i = 0; i < 9; i++) out.push(S.rect(i * 30, 0, 30, 6, i % 2 ? C.hedge : C.leaf), S.rect(i * 30, H - 6, 30, 6, i % 2 ? C.leaf : C.hedge));
    P.draw(FRONT, 40, 15, { scale: 2 }).forEach(function (r) { out.push(r); });
    P.draw(STONE, 200, 16, { scale: 2 }).forEach(function (r) { out.push(r); });
    out.push(S.text(W / 2, 24, "Stone Garden", "fg", 17), star(W / 2 - 26, 43, 6, C.gold), S.text(W / 2 - 16, 44, tot + " of " + 3 * LEVELS, "muted", 11, "left"));
    MAPB.forEach(function (bx, n) {
      var on = n === s.pick, ok = open(s, n), bob = on ? Math.sin(s.t / 9) * 1.2 : 0, y = r2(bx.y + bob);
      if (on) out.push(S.rect(bx.x - 3, y - 3, bx.w + 6, bx.h + 6, "a1", 10));
      out.push(S.rect(bx.x, y, bx.w, bx.h, ok ? "card" : "card2", 8));
      if (ok) {
        out.push(S.text(bx.x + bx.w / 2, y + 20, String(n + 1), "fg", 17));
        stars3(out, bx.x + bx.w / 2, y + 43, 5.5, s.stars[n], 14);
      } else {
        var cx = bx.x + bx.w / 2;
        out.push(S.circle(cx, y + 23, 8, "muted"), S.circle(cx, y + 23, 4.5, "card2"), S.rect(cx - 10, y + 24, 20, 16, "muted", 3), S.rect(cx - 1.5, y + 29, 3, 6, "card2", 1));
        out.push(S.text(bx.x + 9, y + 10, String(n + 1), "muted", 9));
      }
    });
    var p = s.pick, line = open(s, p) ? (s.bm[p] ? "Best: " + s.bm[p] + " moves.  Fewest possible: " + PAR[p] : p > 8 ? "A switch and a gate" : p > 4 ? "Stones slide on ice" : p > 1 ? "Ponds to fill" : "Push stones onto plates") : "Tend an earlier garden to open this one";
    out.push(S.text(W / 2, 263, p + 1 + ". " + NAMES[p], "fg", 12), S.text(W / 2, 280, line, "muted", 10));
  }

  return {
    width: W,
    height: H,
    controls: ["left", "up", "down", "right", "a"],
    action: "Undo",
    pointer: true,
    help: "Push every stone onto a gold plate. Stones fill ponds, slide on ice, and hold a switch down. Swipe or use the arrows; Undo takes a move back, and holding it opens the menu.",
    // The stars and the best move counts are kept (state.save); a game with stars opens on the map of gardens.
    start: function (rand, saved) {
      var s = { score: 0, over: false, won: false, level: 1, face: 1, look: 0, hold: 0, t: 0, mode: 1, pick: 0, pt: 0, bd: "down", stars: [], bm: [], pts: [], last: { st: 0, moves: 0, best: false } };
      var ok = saved && typeof saved === "object", i, v;
      for (i = 0; i < LEVELS; i++) {
        v = ok && Array.isArray(saved.st) ? Math.floor(Number(saved.st[i])) : 0;
        s.stars.push(v >= 1 && v <= 3 ? v : 0);
        v = ok && Array.isArray(saved.bm) ? Math.floor(Number(saved.bm[i])) : 0;
        s.bm.push(v >= 1 && v < 10000 && s.stars[i] ? v : 0);
        s.pts.push(0);
      }
      // A save from the first version kept only the garden reached.
      var old = ok && !Array.isArray(saved.st) ? Math.floor(Number(saved.level)) : 0;
      for (i = 0; i < LEVELS && i < old - 1; i++) s.stars[i] = 1;
      if (total(s) > 0) {
        var next = 0;
        while (next < LEVELS - 1 && s.stars[next] > 0) next++;
        enter(s, next + 1);
        toMap(s, next);
      } else enter(s, 1);
      return s;
    },
    step: function (s, input) {
      FX.step(s);
      T.step(s);
      s.t++;
      var p = input.pointer, pick;
      if (s.mode === 0) {
        var was = s.pick;
        pick = U.pick(s, input, MAPB, { cols: 4 });
        if (s.pick !== was) kit.sfx(s, "tick", { pitch: 1.3 });
        if (pick >= 0) {
          if (open(s, pick)) { kit.sfx(s, "power", { pitch: 1.3 }); enter(s, pick + 1); }
          else { kit.sfx(s, "hit", { pitch: 0.6 }); FX.shake(s, 2, 0.15); }
        }
        return s;
      }
      if (s.mode === 2) {
        s.pt++;
        for (var i = 0; i < s.last.st; i++) if (s.pt === 18 + i * 16) {
          kit.sfx(s, "coin", { pitch: 1 + i * 0.25 });
          FX.burst(s, W / 2 + (i - 1) * 40, 122, { colours: ["#ffd166", "#ffffff"], count: 8, speed: 60, seconds: 0.4, size: 2 });
        }
        pick = s.pt > 12 ? U.pick(s, input, DONEB) : -1;
        if (pick === 0) {
          if (s.level >= LEVELS) { toMap(s, LEVELS - 1); s.over = true; s.won = true; s.status = total(s) + " of " + 3 * LEVELS + " stars"; }
          else enter(s, s.level + 1);
        } else if (pick === 1) enter(s, s.level);
        else if (pick === 2) toMap(s, s.level - 1);
        return s;
      }
      if (s.mode === 3) {
        pick = U.pick(s, input, PAUSEB);
        if (pick === 0) { s.mode = 1; s.ah = -1; s.off = true; kit.sfx(s, "tick"); }
        else if (pick === 1) { enter(s, s.level); kit.sfx(s, "jump", { pitch: 0.7 }); }
        else if (pick === 2) toMap(s, s.level - 1);
        return s;
      }
      // Playing.
      s.gate += (s.gc - s.gate) * 0.22;
      if (s.bump > 0) s.bump--;
      if (s.push > 0) s.push--;
      if (s.click && s.click.t > 0) s.click.t--;
      if (s.ev && --s.ev.n <= 0) land(s);
      if (s.cel > 0) {
        if (--s.cel === 0) { s.mode = 2; s.pick = 0; s.pt = 0; T.to(s, "panel", H, 70, 0.45, "back"); }
        return s;
      }
      if (p && p.hit && kit.pointer.inside(p, MENU)) { s.mode = 3; s.pick = 0; kit.sfx(s, "tick"); return s; }
      if (p && p.hit && kit.pointer.inside(p, RETRY)) { enter(s, s.level); kit.sfx(s, "jump", { pitch: 0.7 }); return s; }
      // A short press of Undo takes a move back; holding it opens the menu.
      if (input.a) {
        if (s.ah >= 0 && ++s.ah === HOLD) { s.mode = 3; s.pick = 0; s.ah = -1; kit.sfx(s, "tick"); return s; }
      } else {
        if (s.ah > 0 || (s.ah === 0 && input.hit.a)) undo(s);
        s.ah = 0;
      }
      var dir = "", down = "";
      ["left", "right", "up", "down"].forEach(function (k) {
        if (input.hit[k]) dir = k;
        if (input[k]) down = k;
      });
      // A held key repeats, slowly at first.
      s.hold = down ? s.hold + 1 : 0;
      if (!dir && s.hold > 14 && s.hold % 7 === 0) dir = down;
      var swiped = kit.pointer.swipe(p, 14);
      // The press that chose this garden is not a step in it.
      if (s.off) {
        if (!p || (!p.down && !p.up)) s.off = false;
        swiped = "";
      }
      if (swiped === "tap" && p.y > TOP && p.y < TOP + BH) {
        // A tap on the board is a step towards it.
        var g = find(s.board, "gardener", 2), c = g >= 0 ? centre(s.board, g) : null;
        var dx = c ? p.x - c.x : 0, dy = c ? p.y - c.y : 0;
        if (Math.abs(dx) > CELL / 2 || Math.abs(dy) > CELL / 2) dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
      } else if (swiped && swiped !== "tap") dir = swiped;
      if (dir) move(s, dir);
      return s;
    },
    draw: function (s) {
      var out = [S.rect(0, 0, W, H, "bg")];
      if (s.mode === 0) map(s, out);
      else {
        board(s, out);
        hud(s, out);
        if (s.mode === 2) panel(s, out);
        if (s.mode === 3) pauseMenu(s, out);
      }
      return FX.draw(s, out);
    },
  };
}
