// Four Lanterns: four in a row at a night festival, against five keepers who think ahead with kit.think. The game is
// described to the kit as four functions (moves, play, score, over); the kit looks ahead and picks. A keeper thinks a
// little deeper on every step while its lantern hovers, so no step is slow. The round reached and the stars won are
// kept (state.save), the falling lantern is a kit.tween and the tune (kit.music) lifts in the later rounds.
function game(ctx) {
  var kit = ctx.kit, T = kit.tween, S = kit.shape, FX = kit.fx;
  var W = 280, H = 310, COLS = 7, ROWS = 6, N = 42, CELL = 34, X0 = 21, Y0 = 94, ROUNDS = 5, HOVER = 72, R = 12;
  var dark = ctx.mode === "dark";
  var C = dark
    ? { sky: ["#0a0f26", "#111838", "#1a2049", "#272658"], hill: "#141a3c", hill2: "#0f1430", star: "#ffffff", moon: "#fff3cf", rack: "#2c2547", edge: "#4a3f72", slot: "#0f1228", hook: "#6a5f96", ink: "#f6eedb", dim: "#a9a6c8", panel: "#161a36f2", bubble: "#232a52", dust: "#d8d2f0", shade: "#0f1228b0", pink: "#ff7aa8", guide: "#ffffff30", num: "#b9b4dc" }
    : { sky: ["#fdeccd", "#fbdcc0", "#f5c9c0", "#e6bcd2"], hill: "#bfa2cc", hill2: "#a58fc2", star: "#ffffff", moon: "#fff8e6", rack: "#7d5167", edge: "#a26d86", slot: "#fbefdc", hook: "#5c3a4c", ink: "#3a2233", dim: "#7a6072", panel: "#fff7eaf2", bubble: "#fff7ea", dust: "#8a6a78", shade: "#fbefdcb8", pink: "#e2558a", guide: "#3a223330", num: "#f3dfe6" };
  var P = [null,
    dark ? { body: "#ffac33", core: "#ffe6a8", cap: "#8a4b12", halo: "#ffb648" } : { body: "#f08a00", core: "#ffdc8c", cap: "#7a3c08", halo: "#ff9d1c" },
    dark ? { body: "#35bdb2", core: "#c9f7f1", cap: "#0e4f58", halo: "#4fd0c4" } : { body: "#0f8f86", core: "#9be9df", cap: "#06454a", halo: "#12a79c" }];
  var NAMES = ["Dozy", "Wick", "Ember", "Soot", "Flint"];
  var DEPTH = [1, 2, 4, 7, 12], WAIT = [30, 36, 42, 50, 58], CAP = 15000, ZUG = 90;
  var GREET = ["I'm Dozy. *yawn* You first.", "Wick. I watch your threes.", "Ember. Four turns ahead.", "Soot. Seven turns. Careful.", "Flint. I see it all."];
  var HMM = ["Hmm...", "Let me see...", "Where, where...", "Now then..."];

  // Every line of four on the board, the lines through each cell, and each cell's partners in those lines.
  var LINES = [], THRU = [], MATES = [];
  for (var i0 = 0; i0 < N; i0++) { THRU.push([]); MATES.push([]); }
  for (var y0 = 0; y0 < ROWS; y0++) {
    for (var x0 = 0; x0 < COLS; x0++) {
      [[1, 0], [0, 1], [1, 1], [1, -1]].forEach(function (d) {
        var ex = x0 + d[0] * 3, ey = y0 + d[1] * 3;
        if (ex < 0 || ex >= COLS || ey < 0 || ey >= ROWS) return;
        var l = [0, 1, 2, 3].map(function (k) { return (y0 + d[1] * k) * COLS + x0 + d[0] * k; });
        l.forEach(function (c) {
          THRU[c].push(LINES.length);
          l.forEach(function (o) { if (o !== c) MATES[c].push(o); });
        });
        LINES.push(l);
      });
    }
  }
  var ORDER = [3, 2, 4, 1, 5, 0, 6];
  var NODES = 0, ROOT = null, HINT = -1, EASY = false;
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
  // Whether a lantern of `who` on the empty cell `at` would make four.
  function wins(b, at, who) {
    var m = MATES[at];
    for (var i = 0; i < m.length; i += 3) if (b[m[i]] === who && b[m[i + 1]] === who && b[m[i + 2]] === who) return true;
    return false;
  }
  // The columns where `who` makes four with the next lantern.
  function threats(b, who) {
    var out = [];
    for (var c = 0; c < COLS; c++) {
      var r = rowFor(b, c);
      if (r >= 0 && wins(b, r * COLS + c, who)) out.push(c);
    }
    return out;
  }
  // What a line is worth, from the first side's point of view: a, b lanterns of side 1 and 2, e the free cell of a
  // three. Side 1 moves first, so its threes count for more on odd rows from the floor, side 2's on even rows.
  function worth(a, b, e) {
    if (a && b) return 0;
    if (a) return a === 1 ? 1 : a === 2 ? 4 : a === 3 ? (Math.floor(e / COLS) % 2 ? 34 : 18) : 0;
    return b === 1 ? -1 : b === 2 ? -4 : b === 3 ? (Math.floor(e / COLS) % 2 ? -18 : -34) : 0;
  }
  function count(b, l, who) {
    return (b[l[0]] === who ? 1 : 0) + (b[l[1]] === who ? 1 : 0) + (b[l[2]] === who ? 1 : 0) + (b[l[3]] === who ? 1 : 0);
  }
  function free(b, l) {
    return !b[l[0]] ? l[0] : !b[l[1]] ? l[1] : !b[l[2]] ? l[2] : l[3];
  }
  // Threes that cannot be filled yet decide most endings: the columns fill up in turn, so side 1 gets the odd rows
  // (from the floor) and side 2 the even ones. Only the lowest such three of a column counts.
  function zug(b) {
    var o1 = 0, o2 = 0, e2 = 0;
    for (var c = 0; c < COLS; c++) {
      for (var r = rowFor(b, c) - 1; r >= 0; r--) {
        var at = r * COLS + c;
        var m = MATES[at], f = 0;
        for (var i = 0; i < m.length; i += 3) { var v = b[m[i]]; if (v && b[m[i + 1]] === v && b[m[i + 2]] === v) f |= v; }
        if (f & 1) { if (r % 2) o1++; break; }
        if (f) { if (r % 2) o2++; else e2++; break; }
      }
    }
    return o1 > o2 ? ZUG : o2 > o1 ? -ZUG : !o1 && e2 ? -ZUG : 0;
  }
  function weigh(b) {
    var e = 0;
    for (var i = 0; i < LINES.length; i++) {
      var l = LINES[i];
      e += worth(count(b, l, 1), count(b, l, 2), free(b, l));
    }
    return e;
  }
  // The game as kit.think wants it. A position is { b: the cells, w: who has four (0 for nobody), n: lanterns hung,
  // e: how good it looks for side 1 }, and e is kept up to date from the few lines a new lantern touches.
  var RULES = {
    // Forced moves first: take four, else stop the other side's four; never set the other side up; middle first.
    moves: function (p, who) {
      var b = p.b, opp = 3 - who, out = [], bad = [], block = -1;
      for (var i = 0; i < COLS; i++) {
        var c = ORDER[i];
        if (b[c]) continue;
        if (EASY) { out.push(c); continue; }
        var at = rowFor(b, c) * COLS + c;
        if (wins(b, at, who)) return [c];
        if (block < 0 && wins(b, at, opp)) block = c;
        if (at >= COLS && wins(b, at - COLS, opp)) bad.push(c);
        else out.push(c);
      }
      if (block >= 0) return [block];
      if (!out.length) return bad;
      var h = p === ROOT ? out.indexOf(HINT) : -1;
      if (h > 0) { out.splice(h, 1); out.unshift(HINT); }
      return out;
    },
    play: function (p, col, who) {
      var b = p.b.slice(), r = rowFor(b, col), at = r * COLS + col, w = 0;
      var e = p.e === undefined ? weigh(p.b) : p.e;
      NODES++;
      if (r < 0) return { b: b, w: p.w, n: p.n, e: e };
      b[at] = who;
      var th = THRU[at];
      for (var i = 0; i < th.length; i++) {
        var l = LINES[th[i]], a1 = 0, a2 = 0;
        for (var k = 0; k < 4; k++) { var v = b[l[k]]; if (v === 1) a1++; else if (v === 2) a2++; }
        if ((who === 1 ? a1 : a2) === 4) w = who;
        e += worth(a1, a2, free(b, l)) - worth(who === 1 ? a1 - 1 : a1, who === 2 ? a2 - 1 : a2, at);
      }
      return { b: b, w: w, n: p.n + 1, e: e };
    },
    over: function (p) { return p.w > 0 || p.n >= N || NODES > CAP; },
    score: function (p, who) {
      if (p.w) return p.w === who ? 100000 : 0;
      if (p.z === undefined) p.z = (p.e === undefined ? weigh(p.b) : p.e) + zug(p.b);
      return who === 1 ? p.z / 2 : -p.z / 2;
    },
  };

  function cxOf(c) { return X0 + c * CELL + CELL / 2; }
  function cyOf(r) { return Y0 + r * CELL + CELL / 2; }
  function say(s, text, mood, secs) {
    s.say = text;
    s.sayT = Math.round((secs || 2.2) * 60);
    s.mood = mood || 0;
  }
  function turnText(s) {
    return "Round " + s.round + " of " + ROUNDS + " · your turn";
  }
  var TUNES = [
    [["E4 G4 A4:2 C5 A4 G4:2 E4 D4 E4:2 G4 E4 D4:2 A4 C5 D5:2 E5 D5 C5:2 A4 G4 A4:2 E4 G4 A4:2",
      "A2:2 E3:2 A2:2 E3:2 G2:2 D3:2 G2:2 D3:2 F2:2 C3:2 F2:2 C3:2 G2:2 D3:2 A2:4"], 100],
    [["E4 G4 A4:2 C5 A4 G4:2 E4 D4 E4:2 G4 E4 D4:2 A4 C5 D5:2 E5 D5 C5:2 A4 G4 A4:2 E4 G4 A4:2",
      "A2:2 E3:2 A2:2 E3:2 G2:2 D3:2 G2:2 D3:2 F2:2 C3:2 F2:2 C3:2 G2:2 D3:2 A2:4",
      "- E4 - E4 - E4 - E4 - D4 - D4 - D4 - D4 - C4 - C4 - C4 - C4 - D4 - D4 - E4 - E4"], 114],
    [["A4:0.5 C5:0.5 E5 D5 C5 A4:0.5 C5:0.5 D5 E5:2 G5 E5 D5 C5:0.5 D5:0.5 E5 D5:2 A4:0.5 C5:0.5 E5 G5 A5 G5:0.5 E5:0.5 D5 C5:2 D5 E5 G5 E5:0.5 D5:0.5 C5 A4:2",
      "A2 A3 E3 A3 A2 A3 E3 A3 G2 G3 D3 G3 G2 G3 D3 G3 F2 F3 C3 F3 F2 F3 C3 F3 G2 G3 D3 G3 A2 A3 E3:2",
      "- E4 - E4 - E4 - E4 - D4 - D4 - D4 - D4 - C4 - C4 - C4 - C4 - D4 - D4 - E4 - E4"], 128],
  ];
  function deal(s, round) {
    s.round = s.level = round;
    s.pos = { b: kit.grid(COLS, ROWS, 0).reduce(function (a, r) { return a.concat(r); }, []), w: 0, n: 0, e: 0 };
    s.ph = 0;
    s.pt = 0;
    s.last = -1;
    s.who = 0;
    s.line = null;
    s.lit = 0;
    s.res = 0;
    s.hb = [];
    s.hw = [];
    s.plan = -1;
    s.landT = -999;
    s.ox = cxOf(3);
    s.progress = (round - 1) / ROUNDS;
    s.status = turnText(s);
    T.clear(s);
    say(s, GREET[round - 1], round === 1 ? 3 : 0, 3.2);
    var tune = TUNES[round >= 5 ? 2 : round >= 3 ? 1 : 0];
    kit.music(s, tune[0], { tempo: tune[1], volume: 0.3 });
  }
  function hang(s, col, who) {
    var row = rowFor(s.pos.b, col);
    s.pos = RULES.play(s.pos, col, who);
    NODES = 0;
    s.last = row * COLS + col;
    s.who = who;
    s.ph = 1;
    s.moved = true;
    T.to(s, "drop", HOVER, cyOf(row), 0.1 + 0.085 * Math.sqrt(row + 1), "in");
    kit.sfx(s, "blip", { pitch: who === 1 ? 1.3 : 0.85 });
  }
  // One deeper look a step while the keeper's lantern hovers: depth 2, then 3, and so on, each look starting from
  // the last one's choice. A look that runs out of positions is thrown away and the one before it stands.
  function ponder(s, rand) {
    var b = s.pos.b, most = Math.min(DEPTH[s.round - 1], N - s.pos.n);
    if (s.round === 1 && s.pos.n >= 5 && rand() < 0.25) {
      // Dozy nods off now and then: any free column will do, unless four are there for the taking.
      var own = threats(b, 2), any = [];
      for (var c = 0; c < COLS; c++) if (!b[c]) any.push(c);
      s.plan = own.length ? own[0] : kit.pick(rand, any);
      s.sc = 0;
      s.ready = true;
      if (!own.length) say(s, "La la la...", 3, 1.6);
      return;
    }
    NODES = 0;
    ROOT = s.pos;
    HINT = s.plan;
    EASY = s.round === 1;
    var best = kit.think.best(s.pos, 2, RULES, { depth: Math.max(1, Math.min(s.d, most)), rand: rand });
    EASY = false;
    ROOT = null;
    var whole = NODES <= CAP;
    NODES = 0;
    if ((whole || s.plan < 0) && best.move !== null) { s.plan = best.move; s.sc = best.score; }
    if (!whole || s.d >= most || Math.abs(best.score) > 50000 || best.move === null) s.ready = true;
    else s.d++;
  }
  function award(s) {
    var mine = Math.ceil(s.pos.n / 2), r = s.round;
    s.stars = mine <= 8 + r ? 3 : mine <= 12 + r ? 2 : 1;
    s.gain = 100 * r + Math.max(0, 21 - mine) * 15;
    s.score += s.gain;
    s.m[r - 1] = Math.max(s.m[r - 1], s.stars);
    s.reach = Math.max(s.reach, Math.min(ROUNDS, r + 1));
    s.progress = r / ROUNDS;
    s.save = { round: r < ROUNDS ? r + 1 : 1, reach: s.reach, m: s.m.slice() };
  }
  function star(x, y, r, colour) {
    var pts = [];
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r;
      pts.push(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    return S.poly(colour, pts);
  }
  // A lantern: side 1 is round and amber, side 2 is square and teal, so shape tells them apart as well as colour.
  function lamp(out, x, y, who, o) {
    var p = P[who], q = o.q || 0, rx = R * (1 + q), ry = R * (1 - q), a = o.ghost ? "55" : "";
    if (!o.ghost) out.push(S.circle(x, y, R * 1.38 + (o.glow || 0), p.halo + (o.bright ? "66" : dark ? "38" : "30")));
    out.push(S.rect(x - 4, y - ry - 2, 8, 3.5, p.cap + a, 1));
    out.push(S.rect(x - 3, y + ry - 1.5, 6, 3.5, p.cap + a, 1));
    if (who === 1) {
      out.push(S.rect(x - rx, y - ry, rx * 2, ry * 2, p.body + a, Math.min(rx, ry)));
      if (!o.ghost) {
        out.push(S.circle(x, y + 1, R * (o.dip ? 0.42 : 0.56), p.core));
        out.push(S.circle(x - R * 0.42, y - ry * 0.42, R * 0.17, "#ffffffb0"));
      }
    } else {
      rx *= 0.9;
      out.push(S.rect(x - rx, y - ry, rx * 2, ry * 2, p.body + a, 4));
      if (!o.ghost) {
        out.push(S.rect(x - rx * 0.56, y - ry * 0.6, rx * 1.12, ry * 1.2, p.core, 2.5));
        out.push(S.line(x - rx, y - ry * 0.3, x + rx, y - ry * 0.3, p.body, 1.6));
        out.push(S.line(x - rx, y + ry * 0.3, x + rx, y + ry * 0.3, p.body, 1.6));
      }
    }
  }
  // The keeper: a small lantern spirit whose eyes follow the column it is weighing.
  function face(out, s, x, y) {
    var p = P[2], look = s.ph === 2 ? kit.clamp((s.ox - 140) / 60, -1.6, 1.6) : 0, blink = s.t % 190 < 6 || s.mood === 3;
    y += s.ph === 2 ? Math.sin(s.t / 6) : Math.sin(s.t / 30) * 0.6;
    out.push(S.circle(x, y, 17, p.halo + "30"));
    out.push(S.rect(x - 5, y - 15, 10, 4, p.cap, 1.5));
    out.push(S.rect(x - 12, y - 12, 24, 24, p.body, 6));
    out.push(S.rect(x - 9, y - 9, 18, 18, p.core, 4));
    out.push(S.rect(x - 4, y + 11, 8, 3, p.cap, 1.5));
    for (var k = -1; k <= 1; k += 2) {
      if (blink) out.push(S.line(x + k * 4.5 - 2, y - 2, x + k * 4.5 + 2, y - 2, p.cap, 1.4));
      else {
        out.push(S.circle(x + k * 4.5, y - 2, 2.6, "#ffffff"));
        out.push(S.circle(x + k * 4.5 + look, y - 2 + (s.mood === 2 ? -0.6 : 0.3), 1.4, p.cap));
      }
    }
    if (s.mood === 1) out.push(S.poly(p.cap, [x - 4, y + 3.5, x + 4, y + 3.5, x + 2, y + 7, x - 2, y + 7]));
    else if (s.mood === 2) out.push(S.circle(x, y + 5.5, 2, p.cap));
    else if (s.mood === 3) out.push(S.text(x + 13, y - 12, "z", C.dim, 8));
    else out.push(S.line(x - 3, y + 5, x + 3, y + 5, p.cap, 1.4));
  }

  return {
    width: W,
    height: H,
    controls: ["left", "right", "a"],
    action: "Drop",
    pointer: true,
    help: "Hang four lanterns in a row, any direction, before the keeper does. Tap a column, or use the arrows and Drop.",
    start: function (rand, saved) {
      var sv = saved && typeof saved === "object" ? saved : {};
      var from = Math.floor(Number(sv.round)), reach = Math.floor(Number(sv.reach)), m = [0, 0, 0, 0, 0];
      if (!(from >= 1 && from <= ROUNDS)) from = 1;
      if (Array.isArray(sv.m)) for (var i = 0; i < ROUNDS; i++) { var v = Math.floor(Number(sv.m[i])); if (v >= 1 && v <= 3) m[i] = v; }
      var s = { score: 0, over: false, won: false, lives: 3, col: 3, cx: cxOf(3), t: 0, m: m, reach: reach >= from && reach <= ROUNDS ? reach : from, px: -1, py: -1, moved: false, stars: 0, gain: 0, sc: 0, d: 2, ready: false, blocked: false };
      deal(s, from);
      return s;
    },
    step: function (s, input, rand) {
      FX.step(s);
      T.step(s);
      s.t++;
      if (s.over) return s;
      if (s.sayT > 0) s.sayT--;
      var p = input.pointer, inX = Boolean(p) && p.x >= X0 && p.x < X0 + COLS * CELL;
      var press = input.hit.a || Boolean(p && p.hit);
      s.cx += (cxOf(s.col) - s.cx) * 0.4;
      if (s.plan >= 0) s.ox += (cxOf(s.plan) - s.ox) * 0.25;
      var b = s.pos.b, name = NAMES[s.round - 1];

      if (s.ph === 1) {
        // The lantern is falling. When it lands: a thud, dust, a small hop, and then whose turn it is.
        if (!T.done(s, "drop")) return s;
        var lx = cxOf(s.last % COLS), ly = cyOf(Math.floor(s.last / COLS));
        kit.sfx(s, "hit", { pitch: s.who === 1 ? 1.5 : 1.15 });
        T.to(s, "hop", 1, 0, 0.42, "out");
        s.landT = s.t;
        FX.burst(s, lx, ly + R, { colour: C.dust, count: 7, speed: 1.1, size: 1.5, gravity: 0.07, seconds: 0.4, angle: -Math.PI / 2, spread: 2.8 });
        FX.shake(s, 1.5, 0.1);
        if (s.pos.w > 0 || s.pos.n >= N) {
          s.ph = 3;
          s.pt = 0;
          s.res = s.pos.w;
          s.hb = [];
          s.hw = [];
          var l = lineOf(b);
          s.line = l ? l.slice().sort(function (u, v) { return u % COLS - v % COLS || v - u; }) : null;
          s.status = s.res === 1 ? "Four in a row!" : s.res === 2 ? name + " has four in a row" : "A full rack: nobody has four";
          if (s.res === 1) say(s, s.round >= ROUNDS ? "You are the keeper now!" : "Oh! Well hung.", 2, 4);
          else if (s.res === 2) say(s, "Four! That round is mine.", 1, 4);
          else say(s, "A full rack. Again!", 0, 3);
        } else if (s.who === 1) {
          s.ph = 2;
          s.pt = 0;
          s.d = Math.min(2, DEPTH[s.round - 1]);
          s.plan = -1;
          s.ready = false;
          s.hb = [];
          s.hw = [];
          s.status = name + " is thinking";
          if (threats(b, 1).length) say(s, "Uh-oh...", 2, 1.6);
          else if (s.blocked) say(s, "Tch. You saw that.", 0, 1.6);
          else if (s.sayT < 30) say(s, HMM[(s.pos.n >> 1) % HMM.length], 0, 1.4);
        } else {
          s.ph = 0;
          var tb = threats(b, 2), tw = threats(b, 1);
          s.hb = s.round <= 2 ? tb : [];
          s.hw = s.round === 1 ? tw : [];
          s.status = s.hw.length ? "You can make four: look for the star" : s.hb.length ? "Block " + name + " at the ! mark" : turnText(s);
          if (s.sc > 50000) say(s, "Got you now.", 1, 2.2);
          else if (s.sc < -50000) say(s, "Oh dear...", 2, 2.2);
          else if (tb.length && !tw.length) say(s, "Your move...", 1, 1.8);
          if (s.hb.length && !s.hw.length) kit.sfx(s, "tick", { pitch: 0.8 });
        }
        return s;
      }
      if (s.ph === 2) {
        // The keeper thinks: one deeper look a step, then it waits out its pause and hangs its lantern.
        s.pt++;
        if (s.pt < 5) return s;
        if (!s.ready) { ponder(s, rand); return s; }
        if (s.pt < WAIT[s.round - 1]) return s;
        if (s.plan < 0 || b[s.plan]) { s.plan = -1; for (var c = 0; c < COLS; c++) if (!b[ORDER[c]] && s.plan < 0) s.plan = ORDER[c]; }
        if (s.plan >= 0) hang(s, s.plan, 2);
        return s;
      }
      if (s.ph === 3) {
        // The round has ended: the four light up one by one, then the result, then the next round or the same again.
        s.pt++;
        if (!s.res) {
          if (s.pt > 150 || (s.pt > 45 && press)) deal(s, s.round);
          return s;
        }
        if (s.pt % 9 === 0 && s.lit < 4) {
          var at = s.line[s.lit++];
          kit.sfx(s, s.res === 1 ? "coin" : "blip", { pitch: s.res === 1 ? 0.85 + s.lit * 0.15 : 1.1 - s.lit * 0.12 });
          FX.burst(s, cxOf(at % COLS), cyOf(Math.floor(at / COLS)), { colour: P[s.res].core, count: 8, speed: 1.6, size: 1.6, seconds: 0.45 });
        }
        if (s.pt === 46) {
          var mid = s.line[1], mx = cxOf(mid % COLS), my = cyOf(Math.floor(mid / COLS));
          if (s.res === 1) {
            award(s);
            kit.sfx(s, "power");
            FX.flash(s, P[1].core, 0.35);
            FX.burst(s, mx, my, { colours: [P[1].body, P[1].core, C.pink], count: 30, speed: 3.2, size: 2.4, gravity: 0.05, seconds: 0.9 });
            FX.pop(s, W / 2, 84, "+" + s.gain, { colour: C.ink, size: 15, seconds: 1.2 });
          } else {
            s.lives--;
            kit.sfx(s, "boom", { pitch: 0.8 });
            FX.shake(s, 6, 0.4);
            FX.flash(s, P[2].body, 0.3);
          }
        }
        if (s.pt <= 46) return s;
        if (s.res === 1) {
          if (s.round >= ROUNDS) {
            if (s.pt > 190) {
              s.ph = 4;
              s.pt = 0;
              s.score += s.lives * 100;
              s.status = "Every keeper beaten!";
              kit.sfx(s, "win");
            }
          } else if (s.pt > 420 || (s.pt > 130 && press)) deal(s, s.round + 1);
        } else if (s.lives <= 0) {
          if (s.pt > 210) { s.over = true; s.status = "The lanterns go dark"; kit.sfx(s, "lose"); }
        } else if (s.pt > 420 || (s.pt > 130 && press)) deal(s, s.round);
        return s;
      }
      if (s.ph === 4) {
        // The festival: fireworks over the rack, then the game is won.
        s.pt++;
        if (s.pt % 13 === 1) {
          FX.burst(s, 30 + rand() * (W - 60), 30 + rand() * 150, { colours: [P[1].body, P[2].body, C.pink, P[1].core], count: 22, speed: 2.6, size: 2.2, gravity: 0.04, seconds: 1 });
          kit.sfx(s, "coin", { pitch: 0.8 + rand() * 0.9 });
        }
        if (s.pt === 2 && s.lives > 0) FX.pop(s, W / 2, 80, "+" + s.lives * 100 + " tries left", { colour: C.ink, size: 11, seconds: 1.6 });
        if (s.pt > 200) { s.over = true; s.won = true; s.progress = 1; }
        return s;
      }
      // The player's turn.
      if (input.hit.left) { s.col = (s.col + COLS - 1) % COLS; kit.sfx(s, "tick", { pitch: 1.5 }); }
      if (input.hit.right) { s.col = (s.col + 1) % COLS; kit.sfx(s, "tick", { pitch: 1.7 }); }
      if (inX && p.y > 52 && (p.x !== s.px || p.y !== s.py || p.hit)) s.col = Math.floor((p.x - X0) / CELL);
      if (p) { s.px = p.x; s.py = p.y; }
      if (input.hit.a || (inX && p.hit && p.y > 52)) {
        if (b[s.col]) { kit.sfx(s, "tick", { pitch: 0.6 }); FX.shake(s, 2, 0.12); s.status = "That column is full"; return s; }
        s.blocked = wins(b, rowFor(b, s.col) * COLS + s.col, 2);
        s.cx = cxOf(s.col);
        hang(s, s.col, 1);
      }
      return s;
    },
    draw: function (s) {
      var out = [], i, t = s.t, b = s.pos.b, name = NAMES[s.round - 1];
      // The night: sky, stars, a moon, hills with far lights, and paper lanterns rising.
      for (i = 0; i < 4; i++) out.push(S.rect(0, i * 26, W, i === 3 ? H : 27, C.sky[i]));
      if (dark) for (i = 0; i < 16; i++) out.push(S.circle((i * 67 + 13) % W, (i * 29 + 7) % 62, (i % 3 ? 0.6 : 1) + (Math.sin(t / 22 + i * 2.1) > 0.6 ? 0.4 : 0), C.star));
      out.push(S.circle(250, 62, 8, C.moon));
      out.push(S.circle(254, 59, 7.2, C.sky[2]));
      out.push(S.poly(C.hill, [0, 96, 0, 70, 40, 58, 86, 72, 130, 62, 180, 74, 226, 60, W, 72, W, 96]));
      out.push(S.poly(C.hill2, [0, 96, 0, 80, 60, 72, 120, 82, 170, 74, 230, 84, W, 76, W, 96]));
      for (i = 0; i < 6; i++) {
        var per = 900 + i * 130, f = ((t + i * 211) % per) / per;
        out.push(S.rect(18 + i * 47 + Math.sin(t / 90 + i) * 6, 92 - f * 100, 4, 5, (i % 2 ? P[1].halo : C.pink) + (f < 0.1 || f > 0.85 ? "40" : "90"), 1.5));
      }
      // The string of festival lights along the top.
      var fest = s.ph === 4 || (s.ph === 3 && s.res === 1 && s.pt > 46);
      for (i = 0; i <= 10; i++) {
        var sx = i * 28, sy = 3 + Math.sin(i / 10 * Math.PI) * 7;
        if (i < 10) out.push(S.line(sx, sy, sx + 28, 3 + Math.sin((i + 1) / 10 * Math.PI) * 7, C.hook, 1));
        if (i > 0 && i < 10) {
          var sc = [P[1].body, C.pink, P[2].body][i % 3], sw = Math.sin(t / 40 + i) * 0.9, on = fest ? Math.floor(t / 6 + i) % 2 === 0 : (t + i * 37) % 173 > 5;
          if (on) out.push(S.circle(sx + sw, sy + 5, 5.5, sc + "40"));
          out.push(S.rect(sx - 2.5 + sw, sy + 2, 5, 6, sc, 2));
        }
      }
      // The keeper, what it says, and the five rounds with the stars won.
      face(out, s, 24, 40);
      if (s.sayT > 0) {
        out.push(S.rect(42, 30, 128, 20, C.bubble, 8));
        out.push(S.poly(C.bubble, [44, 36, 38, 40, 44, 44]));
        out.push(S.text(49, 40.5, s.say, C.ink, 8.5, "left"));
      } else {
        out.push(S.text(44, 36, name + " the keeper", C.ink, 9, "left"));
        out.push(S.text(44, 47, s.ph === 2 ? "thinking" + "...".slice(0, 1 + Math.floor(t / 14) % 3) : "looks " + (s.round > 3 ? "up to " : "") + DEPTH[s.round - 1] + (s.round > 1 ? " turns ahead" : " turn ahead"), C.dim, 8, "left"));
      }
      for (i = 0; i < ROUNDS; i++) {
        var tx = 184 + i * 21, done = i < s.round - 1 || (i === s.round - 1 && s.res === 1 && s.pt > 46) || s.ph === 4;
        if (i === s.round - 1 && !done) out.push(S.circle(tx, 34, 9 + Math.sin(t / 10) * 0.8, P[1].halo + "55"));
        out.push(S.circle(tx, 34, 7, done ? P[1].body : C.rack));
        out.push(S.text(tx, 34.5, String(i + 1), done ? P[1].cap : C.num, 8));
        for (var k = 0; k < 3; k++) out.push(star(tx - 6 + k * 6, 48, 2.8, k < s.m[i] ? P[1].body : C.dim + "55"));
      }
      // The lantern waiting above its column, with a guide down to where it will hang.
      var mineUp = s.ph === 0, row = rowFor(b, s.col);
      if (mineUp) {
        var bob = Math.sin(t / 11) * 2;
        if (row >= 0) for (i = 0; i < 4; i++) out.push(S.rect(s.cx - 0.75, HOVER + 15 + i * 6 + (t / 4) % 6, 1.5, 3, C.guide));
        lamp(out, s.cx, HOVER - 6 + bob, 1, { glow: 1.5 });
        if (!s.moved) {
          var pu = 3 + Math.sin(t / 8) * 2;
          out.push(S.poly(C.ink, [s.cx - 20 - pu, HOVER - 6, s.cx - 14 - pu, HOVER - 11, s.cx - 14 - pu, HOVER - 1]));
          out.push(S.poly(C.ink, [s.cx + 20 + pu, HOVER - 6, s.cx + 14 + pu, HOVER - 11, s.cx + 14 + pu, HOVER - 1]));
        }
      } else if (s.ph === 2) lamp(out, s.ox, HOVER - 6 + Math.sin(t / 5) * 1.5, 2, { glow: 1.5 });
      // The rack and its hooks.
      out.push(S.rect(0, 303, W, 8, C.hill2));
      out.push(S.rect(X0 + 10, 296, 12, 12, C.edge, 2));
      out.push(S.rect(X0 + COLS * CELL - 22, 296, 12, 12, C.edge, 2));
      out.push(S.rect(X0 - 8, Y0 - 7, COLS * CELL + 16, ROWS * CELL + 14, C.edge, 12));
      out.push(S.rect(X0 - 6, Y0 - 5, COLS * CELL + 12, ROWS * CELL + 10, C.rack, 10));
      if (mineUp) out.push(S.rect(s.cx - CELL / 2 + 1, Y0 - 3, CELL - 2, ROWS * CELL + 6, dark ? "#ffffff12" : "#ffffff30", 8));
      for (i = 0; i < N; i++) {
        var hx = cxOf(i % COLS), hy = cyOf(Math.floor(i / COLS));
        out.push(S.circle(hx, hy, 14.5, C.slot));
        if (!b[i]) out.push(S.line(hx, hy - 14.5, hx, hy - 9, C.hook, 1.5));
      }
      // Where the lantern will land, and the marks of the early rounds: a star where four can be made, ! where the
      // keeper must be stopped.
      if (mineUp && row >= 0) lamp(out, cxOf(s.col), cyOf(row), 1, { ghost: true });
      var mark = function (cols, who) {
        cols.forEach(function (c) {
          var r = rowFor(b, c), mx = cxOf(c), my = cyOf(r), pulse = 11 + Math.sin(t / 7) * 2;
          if (r < 0) return;
          out.push(S.circle(mx, my, pulse, P[who].halo + "50"));
          if (who === 1) out.push(star(mx, my, 6, P[1].cap));
          else out.push(S.text(mx, my + 0.5, "!", C.ink, 15));
        });
      };
      if (mineUp) { mark(s.hb, 2); mark(s.hw, 1); }
      // The lanterns: each glows and flickers on its own; the last one falls, hops and sways.
      var after = s.ph >= 3 && s.res > 0 && s.pt > 46, hop = T.at(s, "hop", 0), age = t - s.landT;
      if (s.ph === 4) after = true;
      for (i = 0; i < N; i++) {
        var v = b[i];
        if (!v) continue;
        var x = cxOf(i % COLS), y = cyOf(Math.floor(i / COLS)), o = { glow: Math.sin(t * 0.11 + i * 1.7) * 1.1, dip: (t + i * 53) % 211 < 5 };
        var inLine = s.line && s.line.indexOf(i) >= 0 && s.line.indexOf(i) < s.lit;
        if (i === s.last) {
          if (s.ph === 1 && !T.done(s, "drop")) { y = T.at(s, "drop"); o.q = -0.12; }
          else if (hop > 0) { y -= Math.abs(Math.sin((1 - hop) * Math.PI * 2)) * 6 * hop; o.q = hop * hop * 0.28; }
          if (age < 80) x += Math.sin(age / 4.5) * 2 * (1 - age / 80);
        }
        if (inLine) { o.bright = true; o.glow = 3 + Math.sin(t / 5 + i) * 2; o.dip = false; }
        lamp(out, x, y, v, o);
        if (inLine) out.push(S.circle(x, y, 3, "#ffffff"));
        else if (after) out.push(S.circle(x, y, 14.5, C.shade));
      }
      // The line through the four.
      if (s.line && s.lit >= 4) {
        var a0 = s.line[0], a1 = s.line[3], g = s.ph === 4 ? 1 : kit.clamp((s.pt - 36) / 10, 0, 1);
        var ax = cxOf(a0 % COLS), ay = cyOf(Math.floor(a0 / COLS));
        if (g > 0) {
          var ex = ax + (cxOf(a1 % COLS) - ax) * g, ey = ay + (cyOf(Math.floor(a1 / COLS)) - ay) * g;
          out.push(S.line(ax, ay, ex, ey, P[s.res].cap, 5));
          out.push(S.line(ax, ay, ex, ey, "#ffffff", 2.4));
        }
      }
      // What happened, in words.
      var box = function (l1, l2, l3, stars) {
        // Two rows tall, and on the half of the rack that the four are not in.
        var by = Y0 + 68, hi = 9, lo = -1;
        if (s.line) s.line.forEach(function (at) { hi = Math.min(hi, Math.floor(at / COLS)); lo = Math.max(lo, Math.floor(at / COLS)); });
        if (lo >= 0) by = lo <= 3 ? Y0 + 136 : Y0;
        out.push(S.rect(30, by, 220, 68, C.edge, 12));
        out.push(S.rect(32, by + 2, 216, 64, C.panel, 10));
        out.push(S.text(W / 2, by + 15, l1, C.ink, 13));
        if (stars) for (var q = 0; q < 3; q++) out.push(star(W / 2 - 20 + q * 20, by + 32, q < stars ? 7 + Math.max(0, 96 + q * 8 - s.pt) * 0.3 : 6, q < stars ? P[1].body : C.dim + "55"));
        out.push(S.text(W / 2, by + (stars ? 47 : 34), l2, C.ink, 9.5));
        out.push(S.text(W / 2, by + (stars ? 58.5 : 50), l3, C.dim, 8));
      };
      var lanterns = Math.ceil(s.pos.n / 2);
      if (s.ph === 4) box("Festival champion!", "All five keepers beaten", s.m.reduce(function (u, w) { return u + w; }, 0) + " of 15 stars", 0);
      else if (s.ph === 3 && !s.res && s.pt > 10) box("A full rack", "Nobody has four in a row", "Drop or tap to hang them again", 0);
      else if (after && s.res === 1 && s.pt > 84) box("Round " + s.round + " is yours!", "+" + s.gain + " · four in " + lanterns + " lanterns", s.round >= ROUNDS ? "The festival begins..." : s.pt > 130 ? "Drop or tap: " + NAMES[s.round] + " is next" : "Quicker wins earn more stars", s.stars);
      else if (after && s.pt > 84) {
        if (s.lives > 0) box(name + " made four", s.lives + (s.lives === 1 ? " try left" : " tries left"), s.pt > 130 ? "Drop or tap to play the round again" : "", 0);
        else box("The lanterns go dark", "You reached round " + s.round + " of " + ROUNDS, "Your round is kept for the next game", 0);
      }
      return FX.draw(s, out);
    },
  };
}
