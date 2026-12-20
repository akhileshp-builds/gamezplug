// Lanyard Rush | GamezPlug
// A 3D roller coaster through a conference park at golden hour: lean through the lane gates, scream on the drops, let go
// before the turns and boost the straights. Whose ride it is arrives as data (ctx.brand): see framework/README.md.
function game(ctx) {
  var kit = ctx.kit, mix = kit.three.mix, M = Math, sin = M.sin, cos = M.cos, abs = M.abs, min = M.min, max = M.max, floor = M.floor, sqrt = M.sqrt, PI = M.PI, W = 480, H = 360, DEG = PI / 180, STEP = 2, i, j, a, r;
  var clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  var smooth = (f) => (f <= 0 ? 0 : f >= 1 ? 1 : f * f * (3 - 2 * f));
  var lerp = (a, b, t) => a + (b - a) * t;
  var noise = (i) => { var f = sin(i * 127.1 + 311.7) * 43758.545; return f - floor(f); };
  var cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  var norm = (v) => { var l = sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  var rotY = (v, a) => { var c = cos(a), s = sin(a); return [v[0] * c + v[2] * s, v[1], v[2] * c - v[0] * s]; };
  var rotAxis = (v, k, a) => {
    var c = cos(a), s = sin(a), d = v[0] * k[0] + v[1] * k[1] + v[2] * k[2];
    return [v[0] * c + (k[1] * v[2] - k[2] * v[1]) * s + k[0] * d * (1 - c), v[1] * c + (k[2] * v[0] - k[0] * v[2]) * s + k[1] * d * (1 - c), v[2] * c + (k[0] * v[1] - k[1] * v[0]) * s + k[2] * d * (1 - c)];
  };
  var at = (p, v, d) => [p[0] + v[0] * d, p[1] + v[1] * d, p[2] + v[2] * d];
  var fmt = (n) => { n = String(M.round(n)); return n.length > 3 ? n.slice(0, -3) + "," + n.slice(-3) : n; };
  var fade = (c, t) => { t = clamp(t, 0, 1); var h = floor(t * 255).toString(16); return c + (h.length < 2 ? "0" : "") + h; };

  // ---- The brand: ctx.brand is plain data the host hands over (framework/README.md). Checked before use.
  var HEX = /^#[0-9a-f]{6}$/i, PIC = /^[a-z0-9-]{1,32}$/, KEYS = ["a1", "a2", "ink", "bg", "fg"];
  var word = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  var pic = (v) => (typeof v === "string" && PIC.test(v) ? v : null);
  function brandOf(b) {
    var o = { name: "", tagline: "", colours: {}, logo: null, sponsors: [] }, sp;
    if (!b || typeof b !== "object") return o;
    o.name = word(b.name, 60);
    o.tagline = word(b.tagline, 60);
    o.logo = pic(b.logo);
    if (b.colours && typeof b.colours === "object") for (i = 0; i < 5; i++) if (HEX.test(String(b.colours[KEYS[i]] || ""))) o.colours[KEYS[i]] = String(b.colours[KEYS[i]]);
    if (b.sponsors && typeof b.sponsors.length === "number") for (i = 0; i < min(12, b.sponsors.length); i++) {
      sp = b.sponsors[i];
      if (sp && typeof sp === "object" && word(sp.name, 40)) o.sponsors.push({ name: word(sp.name, 40), logo: pic(sp.logo), ratio: isFinite(Number(sp.ratio)) && Number(sp.ratio) > 0 ? clamp(Number(sp.ratio), 0.25, 5) : 1 });
    }
    return o;
  }
  var OWN = { name: "Lanyard Rush", tagline: "The conference coaster", colours: { a1: "#ff7a1f", a2: "#1fc8ff", ink: "#1b1300", bg: "#141a2e", fg: "#fff6e4" }, sponsors: [{ name: "Example Systems" }, { name: "Villa Azul" }, { name: "Harbor Lane Arcade" }, { name: "Juniper Coffee" }, { name: "Tidewater Bank" }] };
  var B = brandOf(ctx.brand), NAME = B.name || OWN.name, TAG = B.tagline || (B.name ? "" : OWN.tagline), LOGO = B.logo, SP = B.sponsors.length ? B.sponsors : OWN.sponsors, C = {};
  for (i = 0; i < 5; i++) C[KEYS[i]] = B.colours[KEYS[i]] || OWN.colours[KEYS[i]];

  // ---- The track: elements [length m, kind, pitch, pitch to, turn deg, bank deg] and a frame carried along. Kind 0 a
  // slope (pitch turns from the first angle to the second), 1 a hill (the pitch swings by the angle), 2 a loop (360 degrees).
  var OPS = [
    [24, 0, 0, 0, 0, 0], [36, 0, 0, 0, 0, 0], [24, 0, 0, 25, 0, 0], [46, 0, 0, 0, 0, 0], [22, 0, 0, -80, 0, 0], [18, 0, 0, 0, 0, 0], [34, 0, 0, 65, 0, 0], [22, 0, 0, -10, 0, 0],
    [68, 1, 13, 0, 0, 0], [66, 0, 0, 0, 90, 55], [20, 0, 0, 0, 0, 0], [64, 2, 0, 0, 0, 0], [24, 0, 0, 0, 0, 0], [16, 0, 0, 18, 0, 0], [20, 0, 0, 0, 0, 0], [16, 0, 0, -44, 0, 0], [12, 0, 0, 0, 0, 0], [26, 0, 0, 26, 0, 0],
    [56, 1, 11, 0, 0, 0], [56, 1, 11, 0, 0, 0], [36, 0, 0, 0, 0, 0], [18, 0, 0, 24, 0, 0], [34, 0, 0, 0, 0, 0], [18, 0, 0, -44, 0, 0], [20, 0, 0, 0, 0, 0], [24, 0, 0, 20, 0, 0], [150, 0, 0, 0, -270, 48], [40, 0, 0, 0, 0, 0],
    [56, 1, 9, 0, 0, 0], [56, 1, 9, 0, 0, 0], [72, 0, 0, 0, 180, 45], [36, 0, 0, 0, 0, 0]
  ];
  // Where the ride does what: the chain lift 60-130, the loop 380-444, the boost strip 670-706, the lift 706-758, brakes from 1194.
  var LIFT = [60, 130], LOOP = [380, 444], STRIP = [670, 706], LIFT2 = [706, 758], BRAKE = 1194, START = 40;
  var GATES = [
    [250, 100, 200, 100], [286, 250, 0, 100], [325, 0, 100, 250], [372, 300, 0, 100], [452, 150, 0, 300], [496, 0, 0, 400],
    [580, 350, 100, 0], [640, 0, 400, 100], [716, 0, 250, 250], [890, 500, 0, 100], [990, 200, 0, 200], [1080, 300, 500, 300]
  ];
  var BOARDS = [[44, 1, 9], [44, -1, 9], [56, 1, 10], [56, -1, 10], [120, -1, 11], [180, -1, 10], [240, 1, 10], [318, -1, 12], [404, -1, 11], [440, 1, 11],
    [540, 1, 10], [600, -1, 10], [690, -1, 10], [740, 1, 12], [880, 1, 12], [940, 1, 12], [1000, -1, 10], [1150, -1, 12]];
  var S = [], END = 0, LAKE = [0, 0, 0];
  (function build() {
    var p = [0, 10, 0], t = [0, 0, 1], nb = [0, 1, 0], s = 0, n, ds, f, f2, pr, tr, bk, l, rt, nn, op, hx = 0, hz = 0, c = 0;
    for (var oi = 0; oi < OPS.length; oi++) {
      op = OPS[oi]; n = M.round(op[0] / STEP); ds = op[0] / n;
      for (i = 0; i < n; i++) {
        f = i / n; f2 = (i + 0.5) / n;
        pr = op[1] === 1 ? op[2] * DEG * 2 * PI * cos(2 * PI * f2) / op[0] : op[1] === 2 ? 2 * PI * (0.25 + 0.75 * sin(PI * f2) * sin(PI * f2)) / 0.625 / op[0] : op[3] * DEG * (smooth(f + 1 / n) - smooth(f)) / ds;
        tr = op[4] * DEG * 6 * f2 * (1 - f2) / op[0];
        bk = op[5] * DEG * sin(PI * f2);
        l = cross(t, nb);
        t = rotAxis(t, l, pr * ds); nb = rotAxis(nb, l, pr * ds);
        t = rotY(t, tr * ds); nb = rotY(nb, tr * ds);
        rt = cross(nb, t);
        nn = norm([nb[0] * cos(bk) + rt[0] * sin(bk), nb[1] * cos(bk) + rt[1] * sin(bk), nb[2] * cos(bk) + rt[2] * sin(bk)]);
        p = at(p, t, ds);
        s += ds;
        // zone: 1 a drop or the loop (scream), 2 a sharp banked turn (hold on)
        S.push({ p: p, t: t, n: nn, r: cross(nn, t), s: s, z: op[1] === 2 || t[1] < -0.24 ? 1 : abs(tr) > 0.02 && bk > 0.45 ? 2 : 0 });
        if (s > 820 && s < 970) { hx += p[0]; hz += p[2]; c++; }
      }
    }
    END = s;
    LAKE = [hx / c, 0, hz / c];
  })();
  function frame(s) {
    s = max(0, min(s, END - 2));
    var i = floor(s / STEP), f = s / STEP - i, a = S[i], b = S[i + 1];
    var t = norm([a.t[0] + (b.t[0] - a.t[0]) * f, a.t[1] + (b.t[1] - a.t[1]) * f, a.t[2] + (b.t[2] - a.t[2]) * f]);
    var n = norm([a.n[0] + (b.n[0] - a.n[0]) * f, a.n[1] + (b.n[1] - a.n[1]) * f, a.n[2] + (b.n[2] - a.n[2]) * f]);
    return { p: [a.p[0] + (b.p[0] - a.p[0]) * f, a.p[1] + (b.p[1] - a.p[1]) * f, a.p[2] + (b.p[2] - a.p[2]) * f], t: t, n: n, r: cross(n, t) };
  }
  function zone(s) { return S[clamp(floor(s / STEP), 0, S.length - 1)].z; }
  // beside(s, side, dist): a point left or right of the track at the track's height; ground(): the same on the ground.
  var beside = (s, side, dist) => at(frame(s).p, frame(s).r, side * dist), ground = (s, side, dist) => at([frame(s).p[0], 0, frame(s).p[2]], frame(s).r, side * dist);
  var yawAt = (s) => { var t = frame(s).t; return M.atan2(t[0], t[2]); };
  // Halls: [s, side, dist, width, height, depth, roof 0 red 1 brand 2 cream 3 blue].
  var HALLS = [[40, -1, 30, 12, 7, 22, 1], [86, 1, 24, 20, 11, 36, 0], [86, -1, 26, 18, 9, 34, 3], [126, -1, 28, 24, 14, 26, 0], [200, 1, 26, 18, 8, 26, 3], [262, -1, 32, 30, 8, 24, 0], [300, 1, 30, 16, 9, 20, 3],
    [412, -1, 32, 30, 16, 30, 3], [452, 1, 28, 20, 10, 24, 0], [560, 1, 30, 22, 9, 26, 3], [620, -1, 30, 26, 8, 20, 0], [742, -1, 34, 14, 34, 14, 0], [760, 1, 30, 20, 8, 28, 3], [884, 1, 40, 20, 10, 30, 0], [940, -1, 36, 18, 9, 22, 3], [1040, -1, 30, 16, 9, 28, 0], [1102, 1, 32, 14, 8, 24, 3], [1140, -1, 34, 22, 9, 20, 0]]
    .map((h) => ({ at: ground(h[0], h[1], h[2]), w: h[3], h: h[4], dep: h[5], kind: h[6], yaw: yawAt(h[0]) }));
  var TENTS = [[70, 1, 18], [70, 1, 30], [82, -1, 22], [36, 1, 22]].map((t) => ground(t[0], t[1], t[2]));
  var MOUNTS = [], ROOFS = ["#c0503a", C.a1, "#e7e0d4", "#4d6fa8"], WHITE = ["#e3e6ea", "#e3e6ea", "#e3e6ea", "#e3e6ea", "#e3e6ea", "#e3e6ea"];
  // Mountains ring the park, far away: the haze turns them into silhouettes.
  for (i = 0; i < 13; i++) { a = i / 13 * 2 * PI + 0.3; r = 540 + noise(i + 5) * 90; MOUNTS.push({ at: [245 + cos(a) * r, 0, 170 + sin(a) * r], h: 130 + noise(i + 17) * 110, r: 150 + noise(i + 29) * 70 }); }
  // Trees: a loose grid over the park, kept off the track, the lake, the plaza and the halls, grouped in 40 m cells.
  var CELLS = {}, MINX = -70, MINZ = -70, GREEN = ["#4f8f3a", "#58993f", "#4a8538", "#61a244"];
  for (i = 0; i < 42; i++) for (j = 0; j < 33; j++) {
    var x = MINX + i * 14 + noise(i * 33 + j) * 10, z = MINZ + j * 14 + noise(i * 33 + j + 900) * 10, ok = noise(i * 33 + j + 300) > 0.26, m, d;
    for (m = 0; m < S.length && ok; m += 2) { d = S[m].p; if (abs(d[0] - x) < 8 && abs(d[2] - z) < 8) ok = false; }
    if (ok && ((x - 8) * (x - 8) + (z - 14) * (z - 14) < 34 * 34 || (x - LAKE[0]) * (x - LAKE[0]) + (z - LAKE[2]) * (z - LAKE[2]) < 30 * 30)) ok = false;
    for (m = 0; ok && m < HALLS.length; m++) if (abs(HALLS[m].at[0] - x) < HALLS[m].w / 2 + 10 && abs(HALLS[m].at[2] - z) < HALLS[m].dep / 2 + 10) ok = false;
    if (!ok) continue;
    var key = floor((x - MINX) / 40) * 1000 + floor((z - MINZ) / 40), h = 5 + noise(i * 33 + j + 500) * 6, g = floor(noise(i * 33 + j + 700) * 3), c = CELLS[key] || (CELLS[key] = { at: [0, 0, 0], pts: [], faces: [], cols: [], n: 0 }), w = h * (0.3 + noise(i * 33 + j + 800) * 0.2);
    c.pts.push([x, 0.6, z], [x + w, h * 0.45, z], [x, h, z], [x - w, h * 0.45, z], [x, 0.6, z], [x, h * 0.45, z + w], [x, h, z], [x, h * 0.45, z - w]);
    c.faces.push([c.n * 8, c.n * 8 + 1, c.n * 8 + 2, c.n * 8 + 3], [c.n * 8 + 4, c.n * 8 + 5, c.n * 8 + 6, c.n * 8 + 7]);
    c.cols.push(["#2f6b35", "#3a7d3b", "#53904a"][g], ["#2a6231", "#347336", "#4b8643"][g]);
    c.at = [c.at[0] + x, 0, c.at[2] + z];
    c.n++;
  }
  CELLS = Object.keys(CELLS).map((key) => { var c = CELLS[key]; c.at = [c.at[0] / c.n, 0, c.at[2] / c.n]; return c; });

  // ---- The game
  var PAR = 10000;
  function start(rand) {
    return { score: 0, over: false, won: false, progress: 0, time: 0, t: 0, s: START, v: 0, x: 0, vx: 0, combo: 0, bestCombo: 0, scream: 0, screamSteps: 0, bestScream: 0, hands: 0, holdOn: 0, boost: 50, boosting: 0, vmax: 0, lost: 0,
      gates: GATES.map((g) => ({ s: g[0], w: rand() < 0.5 ? [g[3], g[2], g[1]] : [g[1], g[2], g[3]], hit: -1 })), gi: 0, hits: 0, pops: [], parts: [], shake: 0, phase: 0, phaseEnd: 0, status: "Lean to pick a lane through the gates" };
  }
  function pop(s, at, text, colour, size) { s.pops.push({ p: at, text: text, c: colour, age: 0, size: size }); if (s.pops.length > 6) s.pops.shift(); }
  function burst(s, at, n, colours, rand, speed, up) {
    for (var q = 0; q < n; q++) {
      var a = rand() * 2 * PI, b = (rand() - 0.5) * PI, v = speed * (0.5 + rand());
      s.parts.push({ p: at, v: [cos(a) * cos(b) * v, sin(b) * v + up, sin(a) * cos(b) * v], age: 0, life: 40 + rand() * 30, c: colours[q % colours.length], r: 1.5 + rand() * 1.5 });
    }
    if (s.parts.length > 90) s.parts.splice(0, s.parts.length - 90);
  }
  var sfx = (s, name, pitch) => { if (kit.sfx) kit.sfx(s, name, { pitch: pitch || 1 }); };
  function step(s, input, rand) {
    if (s.over) return s;
    if (kit.fx) kit.fx.step(s);
    s.t++;
    s.time = floor(s.t / 60);
    s.holdOn = max(0, s.holdOn - 1);
    s.shake = max(0, s.shake - 1);
    s.boosting = max(0, s.boosting - 1);
    var q, k;
    for (q = s.pops.length - 1; q >= 0; q--) if (++s.pops[q].age > 110) s.pops.splice(q, 1);
    for (q = s.parts.length - 1; q >= 0; q--) { k = s.parts[q]; k.age++; k.v[1] -= 0.16; k.p = at(k.p, k.v, 0.4); if (k.age > k.life) s.parts.splice(q, 1); }
    if (s.phase === 1) {
      s.v = max(2, s.v - 0.3);
      s.s = min(END - 18, s.s + s.v / 60);
      if (s.t > s.phaseEnd || input.hit.a) { s.over = true; s.status = "Ride complete" + (s.won ? " - gold pass!" : ""); }
      return s;
    }
    // Speed: gravity along the slope, drag, the chain lifts, the boost strip and the player's boost.
    var f = frame(s.s), a = -9.8 * f.t[1] - 0.008 * s.v - 0.0006 * s.v * s.v;
    if (s.s < LIFT[0]) s.v = max(s.v, min(16, 3 + (s.s - START) * 0.7));
    if (s.s >= LIFT[0] && s.s < LIFT[1]) s.v = max(s.v, 16);
    if (s.s >= LOOP[0] - 4 && s.s < LOOP[1]) s.v = max(s.v, 20);
    if (s.s >= STRIP[0] && s.s < STRIP[1] && s.v < 22) a += 14;
    if (s.s >= LIFT2[0] && s.s < LIFT2[1]) s.v = max(s.v, 18);
    if (s.s >= BRAKE) s.v = min(s.v, max(5, s.v - 0.25));
    else if (s.s > 1122) s.v = max(s.v, 14);
    s.boosting = input.up && s.boost > 0 ? 12 : 0;
    if (s.boosting && s.v < 38) { a += 9; s.boost = max(0, s.boost - 0.45); }
    s.v = max(0, s.v + a / 60);
    s.vmax = max(s.vmax, s.v);
    var was = s.s;
    s.s = min(END - 18, s.s + s.v / 60);
    s.progress = min(1, s.s / BRAKE);
    // Lean: slower while the hands are up.
    s.hands += ((input.a ? 1 : 0) - s.hands) * 0.2;
    s.vx += (((input.right ? 1 : 0) - (input.left ? 1 : 0)) * (input.a ? 0.95 : 1.9) - s.vx) * 0.28;
    s.x = clamp(s.x + s.vx / 60, -1, 1);
    if (s.x === -1 || s.x === 1) s.vx = 0;
    // Scream: hands up through a drop build it; a sharp banked turn takes it.
    var z = zone(s.s + 3) || zone(s.s);
    if (input.a && z === 2) {
      if (s.holdOn === 0) { sfx(s, "hit", 0.8); s.shake = 14; if (kit.fx) kit.fx.flash(s, "#ff4a3a", 0.4); pop(s, f.p, "Hold on!", "#ff6b5a", 15); s.lost++; }
      s.scream = 0; s.screamSteps = 0; s.holdOn = 50;
    } else if (input.a && z === 1) {
      s.scream = min(100, s.scream + 0.8); s.screamSteps++; s.bestScream = max(s.bestScream, s.screamSteps); s.boost = min(100, s.boost + 0.07);
    } else { s.scream = max(0, s.scream - 0.14); s.screamSteps = 0; }
    // Gates: the front car crosses the line in one lane.
    var g = s.gates[s.gi];
    if (g && was < g.s && s.s >= g.s) {
      var lane = s.x < -0.34 ? 0 : s.x > 0.34 ? 2 : 1, value = g.w[lane], gf = frame(g.s), perfect = abs(s.x - (lane - 1) * 0.7) < 0.15, gp = at(at(gf.p, gf.r, (lane - 1) * 1.1), gf.n, 2.4);
      g.hit = value > 0 ? 1 : 0;
      if (value > 0) {
        s.combo++; s.bestCombo = max(s.bestCombo, s.combo); s.hits++;
        var mult = (1 + 0.25 * min(s.combo - 1, 12)) * (1 + s.scream / 100), pts = M.round(value * mult * (perfect ? 1.5 : 1));
        s.score += pts; s.boost = min(100, s.boost + 12);
        pop(s, gp, "+" + pts + (perfect ? " perfect" : "") + "  x" + (mult >= 10 ? "10" : mult.toFixed(1)), perfect ? "#ffe680" : C.a2, 15);
        burst(s, gp, perfect ? 18 : 10, [C.a2, "#ffffff", "#ffe680"], rand, 9, 3);
        sfx(s, perfect ? "power" : "coin", 1 + min(s.combo, 8) * 0.06);
      } else { s.combo = 0; s.shake = 10; pop(s, gp, "Bump", "#ff8a7a", 15); sfx(s, "hit", 1.2); }
      s.gi++;
    }
    var next = s.gates[s.gi], z30 = zone(s.s + 30);
    if (s.s >= BRAKE && s.phase === 0) {
      s.phase = 1; s.phaseEnd = s.t + 330; s.won = s.score >= PAR; s.progress = 1;
      burst(s, at(frame(BRAKE + 4).p, frame(BRAKE + 4).n, 7), 70, [C.a1, C.a2, "#ffffff", "#ffe680"], rand, 7, 4);
      sfx(s, "win");
    }
    s.status = s.phase ? "Finish! " + fmt(s.score) + " points" : next ? "Gate " + (s.gi + 1) + "/" + s.gates.length + " in " + max(0, M.round(next.s - s.s)) + " m" + (z30 ? (z30 === 1 ? "  -  hands up" : "  -  hold on") : "") : "Finish ahead";
    return s;
  }

  // ---- The scene in real 3D (ctx.kit.three). The world is built once, here, as geometries, materials and models; every
  // draw puts them somewhere with a camera on the track's own frame (it banks and rolls with the ride), and kit.three.view
  // hands the scene to the runtime, which paints it with WebGL or, where a device has none, as flat faces.
  var T = kit.three, part = function (n) { return kit.part(ctx.data, n); };
  // A model from artwork/lanyard-rush (packed into data.txt), or a plain shape where a host has no data for the game.
  function model(name, fallback, colours) { return T.obj(part(name), { mtl: part(name + "-mtl"), colours: colours, or: fallback }); }
  var dot = function (a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; };
  // builder(): a geometry of flat faces, each wound to face its own outward way, with a colour for each face.
  function builder() {
    var pts = [], faces = [], cols = [], k, u, v;
    function q(a, b, c, d, out, col) {
      u = at(b, a, -1); v = at(c, a, -1); k = pts.length;
      if (d) {
        pts.push(a, b, c, d);
        faces.push(dot(cross(u, v), out) >= 0 ? [k, k + 1, k + 2, k + 3] : [k + 3, k + 2, k + 1, k]);
      } else {
        pts.push(a, b, c);
        faces.push(dot(cross(u, v), out) >= 0 ? [k, k + 1, k + 2] : [k + 2, k + 1, k]);
      }
      cols.push(col);
    }
    function box(c, s, col, open) {
      var x = c[0], y = c[1], z = c[2], w = s[0] / 2, h = s[1] / 2, d = s[2] / 2, P = function (a, b, e) { return [x + a * w, y + b * h, z + e * d]; };
      q(P(-1, 1, -1), P(1, 1, -1), P(1, 1, 1), P(-1, 1, 1), [0, 1, 0], col);
      if (!open) q(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), [0, -1, 0], col);
      q(P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1), [1, 0, 0], col);
      q(P(-1, -1, -1), P(-1, 1, -1), P(-1, 1, 1), P(-1, -1, 1), [-1, 0, 0], col);
      q(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), [0, 0, 1], col);
      q(P(-1, -1, -1), P(1, -1, -1), P(1, 1, -1), P(-1, 1, -1), [0, 0, -1], col);
    }
    // A many-sided cone standing on y, its colours going round.
    function cone(c, r, h, n, colours, twist) {
      var e, a, b, p0, p1, tip = [c[0], c[1] + h, c[2]];
      for (e = 0; e < n; e++) {
        a = e / n * 2 * PI + (twist || 0); b = (e + 1) / n * 2 * PI + (twist || 0);
        p0 = [c[0] + cos(a) * r, c[1], c[2] + sin(a) * r]; p1 = [c[0] + cos(b) * r, c[1], c[2] + sin(b) * r];
        q(p0, p1, tip, null, [cos(a) + cos(b), h > 0 ? 0.2 : -0.2, sin(a) + sin(b)], colours[e % colours.length]);
      }
    }
    return { q: q, box: box, cone: cone, done: function () { return T.geometry(pts, faces, { colours: cols }); } };
  }
  var boxes = function (list, col) { var b = builder(); list.forEach(function (x) { b.box(x[0], x[1], col || "#e3e6ea"); }); return b.done(); };
  var CAR = model("car", boxes([[[0, 0.7, 0], [2.4, 0.8, 3.0]]], C.a1)), SUPPORT = model("support", boxes([[[0, 0.5, 0], [0.8, 1, 0.8]]])),
    STATION = model("station", boxes([[[4.2, -4.85, 0], [3, 10.3, 38]], [[0, 12.5, 0], [7, 0.5, 30]]])),
    HALL = [model("hall", boxes([[[0, 5, 0], [20, 10, 30]]]), { red: "#c0503a" }), model("hall", boxes([[[0, 5, 0], [20, 10, 30]]]), { red: "#4d6fa8" })],
    GATE = model("gate", boxes([[[0, 2.8, 0], [6, 5.6, 0.5]]])), BOARD = model("board", boxes([[[0, 2.3, 0], [0.5, 4.6, 0.5]], [[0, 4.6, 0], [7.4, 3.6, 0.45]]])),
    PILLAR = T.box(0.7, 7.1, 0.7), PANE = T.plane(1, 1), PLANE = T.plane(1, 1), DISC = T.cylinder(1, 0.04, { sides: 24 }), HEAD = T.box(1, 1, 1);
  // What surfaces are like. The brand's colours paint the train, the gates and the frames; a sponsor's logo is a picture
  // the host hands over, wrapped on its billboard.
  var MAT = {
    body: T.material({ colour: C.a1, shine: 0.55 }), gate: T.material({ colour: C.a2, shine: 0.4 }), frame: T.material({ colour: C.a2 }), steel: T.material({ colour: "#ffffff" }),
    track: T.material({ colour: "#ffffff", shine: 0.25 }), ground: T.material({ colour: "#ffffff", map: "grass", repeat: 90 }), lake: T.material({ colour: "#3f7fc4", shine: 0.9 }),
    plaza: T.material({ colour: "#b9bec6" }), white: T.material({ colour: "#ffffff" }), panelled: T.material({ colour: "#f1f3f8", unlit: true }), park: T.material({ colour: "#ffffff", twoSided: true }),
    sign: LOGO ? T.material({ map: LOGO, colour: "#ffffff", unlit: true }) : null,
    win: ["#ffd34d", C.a2, "#ffffff", "#ff4a4a"].map(function (c) { return T.material({ colour: c, alpha: 0.55, unlit: true, twoSided: true }); }),
    panel: SP.map(function (sp) { return sp.logo ? T.material({ map: sp.logo, colour: "#ffffff", unlit: true }) : null; })
  };
  // P(A, r, n): a point r metres to the side of track sample A and n metres along its up.
  var P = function (A, r, n) { return at(at(A.p, A.r, r), A.n, n); };
  // The whole track as one geometry: two rails with their outer sides, a spine underneath, ties that say what the track
  // does next (gold: a drop, red and white: a sharp turn) and lamp posts. Straight runs are one stretch of faces.
  var TRACK = (function () {
    var b = builder(), i = 0, j, k, A, B, turn, side;
    while (i < S.length - 1) {
      A = S[i]; k = 1;
      for (k = 4; k > 1; k--) if (i + k < S.length) { B = S[i + k]; turn = (1 - dot(A.t, B.t)) + (1 - dot(A.n, B.n)); if (turn < 0.004) break; }
      B = S[min(S.length - 1, i + k)];
      b.q(P(A, -1.78, 0.18), P(B, -1.78, 0.18), P(B, -1.42, 0.18), P(A, -1.42, 0.18), A.n, "#d6dde6");
      b.q(P(A, 1.42, 0.18), P(B, 1.42, 0.18), P(B, 1.78, 0.18), P(A, 1.78, 0.18), A.n, "#d6dde6");
      b.q(P(A, -1.78, 0.18), P(B, -1.78, 0.18), P(B, -1.78, -0.12), P(A, -1.78, -0.12), at([0, 0, 0], A.r, -1), "#9aa4b2");
      b.q(P(A, 1.78, 0.18), P(B, 1.78, 0.18), P(B, 1.78, -0.12), P(A, 1.78, -0.12), A.r, "#9aa4b2");
      b.q(P(A, -0.5, -1.1), P(B, -0.5, -1.1), P(B, 0.5, -1.1), P(A, 0.5, -1.1), at([0, 0, 0], A.n, -1), "#c9ced6");
      b.q(P(A, -0.5, -0.45), P(B, -0.5, -0.45), P(B, -0.5, -1.1), P(A, -0.5, -1.1), at([0, 0, 0], A.r, -1), "#b9bfc8");
      b.q(P(A, 0.5, -0.45), P(B, 0.5, -0.45), P(B, 0.5, -1.1), P(A, 0.5, -1.1), A.r, "#b9bfc8");
      i += k;
    }
    for (i = 0; i < S.length; i += 2) { A = S[i]; b.q(P(A, -1.9, -0.05), P(A, 1.9, -0.05), at(P(A, 1.9, -0.05), A.t, 0.45), at(P(A, -1.9, -0.05), A.t, 0.45), A.n, A.z === 2 ? (i % 4 ? "#e8413f" : "#f4f4f4") : A.z === 1 ? "#ffcf58" : "#6b4a3a"); }
    for (i = 0; i < S.length; i += 12) { side = (i / 12) % 2 ? 1 : -1; b.box(P(S[i], side * 4.5, 2.7), [0.22, 5.4, 0.22], "#dfe3ea", true); }
    return b.done();
  })();
  var TREES = (function () {
    var b = builder();
    CELLS.forEach(function (c) { for (var n = 0; n < c.pts.length; n += 8) { var p = c.pts.slice(n, n + 8), col = c.cols[n / 4]; [0, 1].forEach(function (k) { b.q(p[k * 4], p[k * 4 + 1], p[k * 4 + 2], p[k * 4 + 3], k ? [1, 0, 0] : [0, 0, 1], col); }); } });
    return b.done();
  })();
  var MOUNTS3 = (function () { var b = builder(); MOUNTS.forEach(function (m) { b.cone([m.at[0], -2, m.at[2]], m.r, m.h, 7, ["#6c74a8", "#5f6a9c"], m.a); }); return b.done(); })();
  var TENT = (function () { var b = builder(); b.cone([0, 0, 0], 5.5, 7.5, 8, ["#ffffff", C.a2, "#ffffff", C.a1]); return b.done(); })();
  // The riders of one car, in the car's own frame: four torsos with their heads, their lanyards a badge on the chest.
  var RIDERS = (function () {
    var b = builder(), SKIN = ["#f1c9a5", "#d9a06b", "#8d5a3b", "#5c3a21"], SHIRT = [C.a2, "#ffffff", "#ffe066", C.a1];
    for (var q = 0; q < 4; q++) { var x = q % 2 ? 0.5 : -0.5, z = q < 2 ? -0.8 : 0.2; b.box([x, 1.48, z + 0.05], [0.5, 0.42, 0.3], SHIRT[q]); b.box([x, 1.38, z + 0.21], [0.14, 0.12, 0.02], C.a2); b.cone([x, 1.92, z + 0.05], 0.24, 0.23, 6, [SKIN[q]]); b.cone([x, 1.92, z + 0.05], 0.24, -0.23, 6, [SKIN[q]]); }
    return b.done();
  })();
  // Their arms, from the shoulders up: as tall as the hands are high.
  var ARMS = (function () { var b = builder(); for (var q = 0; q < 8; q++) b.box([(q & 2 ? 0.5 : -0.5) + (q & 1 ? 0.24 : -0.24), 0.36, (q < 4 ? -0.8 : 0.2) + 0.05], [0.1, 0.72, 0.1], ["#f1c9a5", "#d9a06b", "#8d5a3b", "#5c3a21"][q >> 1]); return b.done(); })();
  // Lettering: names are part of the scene, so a hall or the train hides them like anything else. Each letter is a few
  // strokes on a grid 4 wide and 6 high, "xyxyxy" a line through its points. A front faces -z, as a model's does.
  var FONT = { A: "002640 1232", B: "00063645443303 3342413000", C: "4536160501103041", D: "00062644422000", E: "46060040 0333", F: "460600 0333", G: "45361605011030414323", H: "0006 4640 0343", I: "1636 2620 1030", J: "4641301001", K: "0006 460340", L: "060040", M: "0006234640", N: "00064046", O: "163645413010010516", P: "00063645443303", Q: "163645413010010516 2240", R: "00063645443303 2340", S: "453616050413334241301001", T: "0646 2620", U: "060110304146", V: "062046", W: "0610233046", X: "0046 0640", Y: "062346 2320", Z: "06460040",
    0: "163645413010010516", 1: "152620 1030", 2: "05163645440040", 3: "05163645443313 334241301001", 4: "30360242", 5: "460603334241301001", 6: "361605011030414233 3303", 7: "064610", 8: "133344453616050413 130201103041423313", 9: "103041453616050413 1343", "&": "400516263502011020 2042", "-": "1333", "+": "1333 2422", ".": "2021", ",": "2110", "'": "2624", "/": "0046", ":": "2524 2221", "!": "2623 2120", " ": "" };
  // letters(words): { g, w } its geometry, 6 high and centred, and its width; null when a letter is not in the font (the
  // name is then written over the scene instead).
  function letters(words) {
    var b = builder(), t = String(words).normalize("NFD").split("").filter(function (c) { c = c.charCodeAt(0); return c < 768 || c > 879; }).join("").toUpperCase(), w = t.length * 5.5 - 1.5, n, any = false;
    for (n = 0; n < t.length; n++) {
      if (typeof FONT[t[n]] !== "string") return null;
      FONT[t[n]].split(" ").forEach(function (line) {
        for (var e = 0; e + 3 < line.length; e += 2) {
          var x = n * 5.5 - w / 2, a = [x + +line[e], line[e + 1] - 3, 0], c = [x + +line[e + 2], line[e + 3] - 3, 0], u = norm(at(c, a, -1)), v = [-u[1] * 0.48, u[0] * 0.48, 0];
          a = at(a, u, -0.4); c = at(c, u, 0.4); any = true;
          b.q(at(a, v, 1), at(c, v, 1), at(c, v, -1), at(a, v, -1), [0, 0, -1], "#ffffff");
        }
      });
    }
    return any ? { g: b.done(), w: w } : null;
  }
  // A picture's own panel, 1 by 1, its front to -z.
  var PICTURE = T.geometry([[-0.5, -0.5, 0], [-0.5, 0.5, 0], [0.5, 0.5, 0], [0.5, -0.5, 0]], [[0, 1, 2, 3]], { uvs: [[0, 0], [0, 1], [1, 1], [1, 0]] });
  var INK = T.material({ colour: C.bg, unlit: true }), INK2 = T.material({ colour: C.a1, unlit: true }), SKIN = T.material({ colour: "#ffffff" });
  var WORDS = { name: letters(NAME), tag: TAG ? letters(TAG) : null, finish: letters("Finish"), thanks: letters("Thanks for riding"), sp: SP.map(function (sp) { return letters(sp.name); }) };
  // The light along the ride, golden hour to dusk: zenith, haze at the horizon, the sun's way, the park's light, the windows, the sun.
  var DAY = [["#3a78cf", "#f4c48a", [-0.55, 0.3, 0.78], 0.58, "#3a4a6a", "#fff3d2"], ["#2b3f8c", "#ff9a5c", [-0.75, 0.14, 0.65], 0.5, "#6a5a7a", "#ffd9a0"], ["#0c1440", "#c0507a", [-0.2, 0.55, -0.8], 0.42, "#ffd27a", "#9fb4ff"]];
  var day = (t, k) => { var f = t * 2, i = min(1, floor(f)), u = smooth(f - i); return k === 2 ? norm([lerp(DAY[i][2][0], DAY[i + 1][2][0], u), lerp(DAY[i][2][1], DAY[i + 1][2][1], u), lerp(DAY[i][2][2], DAY[i + 1][2][2], u)]) : k === 3 ? lerp(DAY[i][3], DAY[i + 1][3], u) : mix(DAY[i][k], DAY[i + 1][k], u); };
  function draw(s) {
    var fov = min(88, 72 + 16 * clamp((s.v - 14) / 24, 0, 1) + (s.boosting ? 4 : 0)), f2d = H / 2 / M.tan(fov * DEG / 2), q;
    // The camera: behind the last car on the track's frame, looking at the train and a little ahead.
    var s0 = s.s - 21, sh = s.shake ? (noise(s.t) - 0.5) * s.shake * 0.05 : 0, cf = frame(s0), tp = frame(s.s - 8).p;
    var cp = [cf.p[0] + cf.n[0] * 6 + cf.r[0] * (s.x * 0.9) + sh, cf.p[1] + cf.n[1] * 6 + sh * 0.5, cf.p[2] + cf.n[2] * 6 + cf.r[2] * (s.x * 0.9) - sh];
    var fw = norm([cf.t[0] * 0.6 + (tp[0] - cp[0]) * 0.08, cf.t[1] * 0.6 + (tp[1] - cp[1]) * 0.08 + 0.02, cf.t[2] * 0.6 + (tp[2] - cp[2]) * 0.08]), up = cf.n, d = dot(fw, up), ux = cross(up, fw);
    up = norm(at(up, fw, -d));
    var cam = T.camera({ x: cp[0], y: cp[1], z: cp[2], look: at(cp, fw, 1), up: up, fov: fov, near: 0.5, far: 1300 });
    // near(p, r): whether something at p, r wide, may be on screen: in front of the camera and within the haze.
    var near = function (p, r) { var v = at(p, cp, -1); return dot(v, fw) > -r && dot(v, v) < (380 + r) * (380 + r); };
    var t = clamp(s.s / BRAKE, 0, 1), zenith = day(t, 0), haze = day(t, 1), sun = day(t, 2), amb = day(t, 3), glow = day(t, 4), sunCol = day(t, 5), dusk = clamp((t - 0.45) * 2.2, 0, 1);
    var meshes = [T.mesh(PLANE, MAT.ground, { x: floor(cp[0] / 15.56) * 15.56, y: -0.02, z: floor(cp[2] / 15.56) * 15.56, scale: [1400, 1, 1400] }), T.mesh(DISC, MAT.lake, { x: LAKE[0], y: 0.02, z: LAKE[2], scale: 26 }), T.mesh(DISC, MAT.plaza, { x: 8, y: 0.01, z: 14, scale: 30 }), T.mesh(TRACK, MAT.track), T.mesh(TREES, MAT.park), T.mesh(MOUNTS3, MAT.park)], i, hl, f, p, m;
    // Supports down to the ground, the halls with their roofs, the tents, the station.
    for (i = max(0, floor((s0 - 60) / STEP)); i < min(S.length, floor((s0 + 300) / STEP)); i += 8) if (S[i].p[1] > 3.5) meshes.push(T.mesh(SUPPORT, MAT.steel, { x: P(S[i], 0, -1.1)[0], y: 0, z: P(S[i], 0, -1.1)[2], scale: [1, S[i].p[1] - 1.1, 1] }));
    for (i = 0; i < HALLS.length; i++) { hl = HALLS[i]; if (near(hl.at, max(hl.w, hl.dep))) meshes.push(T.mesh(HALL[hl.kind === 3 ? 1 : 0], MAT.white, { x: hl.at[0], y: 0, z: hl.at[2], yaw: hl.yaw, scale: [hl.w / 20, hl.h / 10, hl.dep / 30] })); }
    for (i = 0; i < TENTS.length; i++) if (near(TENTS[i], 8)) meshes.push(T.mesh(TENT, MAT.park, { x: TENTS[i][0], y: 0, z: TENTS[i][2] }));
    if (s0 < 140) { f = frame(43); meshes.push(T.mesh(STATION, MAT.white, { x: f.p[0], y: f.p[1], z: f.p[2], up: f.n, face: f.t })); }
    // Signs over the track: the entrance (whose ride this is) and the finish; billboards beside it, facing the train.
    var texts = [];
    // Something flat on a panel: g at x, y on it (its middle 0, 0), scaled, on the side that faces the train.
    function on(pn, g, material, x, y, w, h) { var rt = cross(pn.up, pn.face), o = at(at(at(pn.at, pn.face, pn.out), pn.up, y), rt, -x); meshes.push(T.mesh(g, material, { x: o[0], y: o[1], z: o[2], up: pn.up, face: pn.face, scale: [w, h, 1] })); }
    // Words on a panel, as large as fits w by h; with a letter the font has not, written over the scene when near.
    function write(pn, l, words, material, x, y, w, h) {
      if (l) { var k = min(w / l.w, h / 7); on(pn, l.g, material, x, y, k, k); }
      else if (words && dot(at(cp, pn.at, -1), pn.face) > 0 && dot(at(cp, pn.at, -1), at(cp, pn.at, -1)) < 8100) texts.push({ at: at(pn.at, pn.up, y), words: words, w: w, h: h });
    }
    function arch(sAt, hgt, wd, hgt2, finish) {
      var fa = frame(sAt), e, pc, pn = { at: at(fa.p, fa.n, hgt + hgt2 / 2), up: fa.n, face: at([0, 0, 0], fa.t, -1), out: 0.3 }, lw = LOGO && !finish ? hgt2 * 0.8 : 0;
      if (!near(fa.p, 20)) return;
      for (e = -1; e <= 1; e += 2) { pc = at(at(fa.p, fa.r, e * (wd / 2 + 0.4)), fa.n, hgt / 2 - 0.6); meshes.push(T.mesh(PILLAR, MAT.steel, { x: pc[0], y: pc[1], z: pc[2], up: fa.n, face: fa.t })); }
      meshes.push(T.mesh(HEAD, MAT.panelled, { x: pn.at[0], y: pn.at[1], z: pn.at[2], up: fa.n, face: fa.t, scale: [wd, hgt2, 0.5] }));
      if (lw) on(pn, PICTURE, MAT.sign, -wd / 2 + lw * 0.65, 0, lw, lw);
      write(pn, finish ? WORDS.finish : WORDS.name, NAME, INK, lw / 2, TAG || finish ? hgt2 * 0.13 : 0, wd - lw - 1.2, hgt2 * 0.5);
      if (finish || TAG) write(pn, finish ? WORDS.thanks : WORDS.tag, TAG, INK2, lw / 2, -hgt2 * 0.31, wd - lw - 1.6, hgt2 * 0.24);
    }
    if (s0 < 120) arch(60, 6.5, 13, 4, false);
    if (s0 > BRAKE - 220) arch(BRAKE - 14, 6, 12, 3.6, true);
    for (i = 0; i < BOARDS.length; i++) {
      var bd = BOARDS[i], pos = ground(bd[0], bd[1], bd[2]), fb = frame(bd[0]), facing = norm([-fb.t[0], 0, -fb.t[2]]), si = (floor(i / 2) + (bd[1] > 0 ? 0 : 1)) % SP.length, sp = SP[si], pn2 = { at: [pos[0], 4.6, pos[2]], up: [0, 1, 0], face: facing, out: 0.42 };
      if (!near(pos, 8)) continue;
      meshes.push(T.mesh(BOARD, MAT.frame, { x: pos[0], y: 0, z: pos[2], face: facing }), T.mesh(HEAD, MAT.panelled, { x: pos[0] + facing[0] * 0.3, y: 4.6, z: pos[2] + facing[2] * 0.3, face: facing, scale: [7.2, 3.4, 0.12] }));
      if (dot(at(cp, pn2.at, -1), facing) < 0 || dot(at(cp, pos, -1), at(cp, pos, -1)) > 48400) continue;
      if (sp.logo) { var lh = min(2.1, 6.4 / sp.ratio); on(pn2, PICTURE, MAT.panel[si], 0, 0.45, lh * sp.ratio, lh); }
      write(pn2, WORDS.sp[si], sp.name, INK, 0, sp.logo ? -1.15 : 0, 6.4, sp.logo ? 0.7 : 1.5);
    }
    // Gates: the arch, and three lit windows over the lanes that say what each pays.
    for (i = s.gi; i < s.gates.length; i++) {
      var gt = s.gates[i], gf = frame(gt.s);
      if (!near(gf.p, 10) || gt.s - s0 > 260) continue;
      meshes.push(T.mesh(GATE, MAT.gate, { x: gf.p[0], y: gf.p[1], z: gf.p[2], up: gf.n, face: gf.t }));
      for (q = 0; q < 3; q++) { var v2 = gt.w[q], c2 = at(at(gf.p, gf.r, (q - 1) * 1.1), gf.n, 2.45); meshes.push(T.mesh(PANE, MAT.win[gt.hit >= 0 ? (gt.hit ? 2 : 3) : v2 === 0 ? 3 : v2 >= 300 ? 0 : v2 >= 150 ? 1 : 2], { x: c2[0], y: c2[1], z: c2[2], up: gf.t, scale: [q === 1 ? 0.84 : 1.16, 1, 4.3] })); }
    }
    // The train: five cars on the rail, each leaning and rolling with the player, its riders with them.
    var lean = s.x * 1.1, roll = s.x * 0.16, hands = s.hands, tr = frame(s.s - 6.8);
    for (i = 0; i < 5; i++) {
      var cfr = frame(s.s - i * 3.4), cr = cfr.r, cn = cfr.n, ct = cfr.t, n3 = norm(at(at([0, 0, 0], cn, cos(roll)), cr, sin(roll))), r3 = cross(n3, ct), cc = at(at(cfr.p, n3, 0), r3, lean), back = at([0, 0, 0], ct, -1), place = { x: cc[0], y: cc[1], z: cc[2], up: n3, face: back }, sh3 = at(cc, n3, 1.6);
      meshes.push(T.mesh(CAR, MAT.body, place), T.mesh(RIDERS, MAT.white, place));
      if (hands > 0.05) meshes.push(T.mesh(ARMS, SKIN, { x: sh3[0], y: sh3[1], z: sh3[2], up: n3, face: back, scale: [1, hands * (1 + 0.08 * sin(s.t * 0.5 + i * 2)), 1] }));
    }
    // Festoon lights along the track come on at dusk: the four nearest light the scene.
    var lamps = [];
    if (dusk > 0.25) for (i = max(0, floor((s0 - 20) / STEP)); i < min(S.length, floor((s0 + 60) / STEP)); i += 8) for (q = -1; q <= 1; q += 2) { var lp = P(S[i], q * 2.5, 1.3); lamps.push(T.lamp(lp[0], lp[1], lp[2], "#ffc04a", 9, 1.2 * dusk)); }
    var view = T.view(0, 0, W, H, cam, meshes, { sky: [zenith, haze], fog: haze, fogStart: 40, fogEnd: 380, ambient: [mix("#8a90b8", "#3a3a66", dusk), mix("#6a6058", "#2a2438", dusk)], sun: { from: sun, colour: sunCol, power: lerp(1.1, 0.5, dusk), shadow: { x: tr.p[0], y: 0, z: tr.p[2], size: 70 } }, lamps: lamps });
    // Over the scene: the sun's glow, the festoon bulbs, the sparks, the HUD.
    var over = [], prj = function (p) { return T.project(view, p[0], p[1], p[2]); }, pp;
    var sv = prj(at(cp, sun, 500));
    if (sv) over.push(["glow", sv[0], sv[1], 120, sunCol, 0.75 - dusk * 0.5], ["circle", sv[0], sv[1], 22, sunCol]);
    if (dusk > 0) for (i = max(0, floor((s0 - 10) / STEP)); i < min(S.length, floor((s0 + 150) / STEP)); i += 4) for (q = -1; q <= 1; q += 2) { pp = prj(P(S[i], q * 2.5, 1.3)); if (pp) over.push(["glow", pp[0], pp[1], 9, "#ffb347", 0.5 * dusk], ["circle", pp[0], pp[1], 1.6, "#fff4c8"]); }
    for (i = 0; i < texts.length; i++) { var tx = texts[i], bc = prj(tx.at); if (bc) over.push(["text", bc[0], bc[1], tx.words, C.bg, max(4, min(tx.h * 0.8, tx.w / (0.56 * tx.words.length)) * f2d / bc[2]), "center"]); }
    for (i = 0; i < s.parts.length; i++) { var pt = s.parts[i], pc4 = prj(pt.p); if (pc4) over.push(["circle", pc4[0], pc4[1], min(5, max(0.6, pt.r * 20 / pc4[2])), fade(pt.c, (pt.life - pt.age) / 25)]); }
    for (i = 0; i < s.pops.length; i++) { var po = s.pops[i], pc5 = prj(po.p); if (pc5) over.push(["text", pc5[0], pc5[1] - po.age * 0.25, po.text, fade(po.c, (110 - po.age) / 50), po.size, "center"]); }
    if (s.holdOn > 36) over.push(["rect", 0, 0, W, H, s.holdOn > 46 ? "#ff3a2a40" : "#ff3a2a18"]);
    // The HUD: speed, the multiplier, the next gate's lanes with where the train is leaning, boost and scream.
    function bar(x, y, w2, v, col, label) { over.push(["rect", x, y, w2, 9, "#0e112bd0", 4], ["rect", x + 1, y + 1, (w2 - 2) * clamp(v, 0, 1), 7, col, 3], ["text", x + w2 / 2, y - 7, label, "#ffffff", 9, "center"]); }
    var ng = s.gates[s.gi], nx = W / 2 - 78, nz = zone(s.s + 30), mult = (1 + 0.25 * min(s.combo, 12)) * (1 + s.scream / 100), mi = s.x < -0.34 ? 0 : s.x > 0.34 ? 2 : 1, mx = W / 2 + s.x * 78;
    over.push(["rect", 8, 8, 96, 22, "#0e112bd0", 6], ["text", 56, 19, M.round(s.v * 3.6) + " km/h", "#ffffff", 12, "center"]);
    over.push(["rect", W - 128, 8, 120, 22, "#0e112bd0", 6], ["text", W - 68, 19, "x" + (mult >= 10 ? "10" : mult.toFixed(1)) + (s.combo ? "  combo " + s.combo : ""), s.combo ? "#ffe680" : "#ffffff", 11, "center"]);
    if (s.phase === 0) {
      if (ng) {
        over.push(["rect", nx - 6, H - 50, 168, 44, "#0e112bd0", 8], ["text", W / 2, H - 56, "Gate " + (s.gi + 1) + " in " + max(0, M.round(ng.s - s.s)) + " m", "#ffffff", 9, "center"]);
        for (i = 0; i < 3; i++) { var vx = nx + i * 54, lit = ng.w[i] > 0, col3 = ng.w[i] >= 300 ? "#ffd34d" : ng.w[i] >= 150 ? C.a2 : "#ffffff"; over.push(["rect", vx, H - 46, 50, 24, lit ? col3 : "#ff4a4a", 5], ["text", vx + 25, H - 34, lit ? String(ng.w[i]) : "x", lit ? "#141a2e" : "#ffffff", 11, "center"]); }
        over.push(["rect", nx + mi * 54, H - 22, 50, 3, C.fg, 1]);
      }
      over.push(["poly", C.fg, mx - 6, H - 4, mx + 6, H - 4, mx, H - 11]);
      bar(10, H - 14, 70, s.boost / 100, C.a2, "Boost");
      bar(W - 80, H - 14, 70, s.scream / 100, "#ffcf58", "Scream x" + (1 + s.scream / 100).toFixed(1));
      if (nz) over.push(["rect", W / 2 - 56, 36, 112, 18, nz === 1 ? "#ffb400e0" : "#ff3a2ae0", 9], ["text", W / 2, 45, nz === 1 ? "HANDS UP" : "HOLD ON", "#141a2e", 11, "center"]);
    } else {
      var py = 62, sw = min(68, (W - 96) / SP.length);
      over.push(["rect", 40, py, W - 80, 236, "#0e112bd8", 14]);
      if (LOGO) over.push(["image", LOGO, W / 2 - 26, py + 12, 52, 52]);
      over.push(["text", W / 2, py + (LOGO ? 78 : 40), NAME, C.a1, 20, "center"], ["text", W / 2, py + (LOGO ? 98 : 58), TAG || "Thanks for riding", "#ffffff", 10, "center"]);
      over.push(["text", W / 2, py + 128, fmt(s.score), "#ffe680", 30, "center"]);
      over.push(["text", W / 2, py + 150, (s.won ? "Gold pass" : "Ride complete") + "  -  " + s.hits + "/" + s.gates.length + " gates  -  " + M.round(s.vmax * 3.6) + " km/h  -  best combo " + s.bestCombo, "#ffffff", 10, "center"]);
      over.push(["text", W / 2, py + 164, "Longest scream " + (s.bestScream / 60).toFixed(1) + " s" + (s.lost ? "  -  grip lost " + s.lost + "x" : ""), "#c9d2e6", 9, "center"]);
      for (i = 0; i < SP.length; i++) {
        var sx = W / 2 + (i - (SP.length - 1) / 2) * sw, lw2 = min(sw - 6, 30 * SP[i].ratio || 30);
        over.push(["rect", sx - sw / 2 + 2, py + 176, sw - 4, 34, "#f1f3f8", 4]);
        if (SP[i].logo) over.push(["image", SP[i].logo, sx - lw2 / 2, py + 193 - lw2 / SP[i].ratio / 2, lw2, lw2 / SP[i].ratio]);
        else over.push(["text", sx, py + 193, SP[i].name, C.bg, max(4, min(8, (sw - 8) / (0.56 * SP[i].name.length))), "center"]);
      }
      over.push(["text", W / 2, py + 224, "Sponsors  -  press Hands up to continue", "#c9d2e6", 7, "center"]);
    }
    return [view].concat(over);
  }
  // The game's own player, for "Watch a demo": it lines up the lane that pays most, screams through the drops with its
  // hands down before the turns, and spends its boost on the straights.
  function bot(s) {
    var g = s.gates[s.gi], want = {}, lane = 1, k, z = zone(s.s + 3) || zone(s.s);
    if (g) for (k = 0; k < 3; k++) if (g.w[k] > g.w[lane]) lane = k;
    var x = lane - 1;
    if (abs(s.x - x * 0.7) > 0.08 && !(zone(s.s + 24) === 2 && s.holdOn)) { want.left = s.x > x * 0.7; want.right = s.x < x * 0.7; }
    want.a = z === 1;
    want.up = s.boost > 55 && z === 0;
    return want;
  }
  return { width: W, height: H, controls: ["left", "right", "up", "a"], action: "Hands up", help: "Lean with left and right to line up a lane through each gate. Hold Hands up on drops to build the scream multiplier; let go before the sharp turns or lose it. Up boosts.", start: start, step: step, draw: draw, bot: bot };
}
