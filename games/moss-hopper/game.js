// Moss Hopper: a side-scrolling platformer. The frog is a kit.physics body, the valley a kit.tiles map laid out
// afresh for every level, and the creatures kit.pixel sprites.
function game(ctx) {
  var kit = ctx.kit, B = kit.physics, M = kit.tiles, P = kit.pixel, S = kit.shape;
  var W = 320, H = 224, T = 16, ROWS = 14, COLS = 96;
  var RUN = 115, JUMP = 440, GRAVITY = 1400;
  var dark = ctx.mode === "dark";
  var C = dark
    ? { sky: "#141a33", glow: "#232c52", orb: "#f4ecc8", far: "#1d2747", near: "#26345a", soil: "#3a2f4a", soil2: "#2f2640", grass: "#5fd38a", plank: "#b98a5a" }
    : { sky: "#bfe6f5", glow: "#d9f1f9", orb: "#fff4c2", far: "#9fd0c2", near: "#7fbfa4", soil: "#8a6a4f", soil2: "#775a43", grass: "#3fae62", plank: "#a9773f" };

  var HERO_PAL = { g: "#4fc46f", d: "#2f8f4c", w: "#ffffff", k: "#16202a", l: "#d8f5a8", o: "#f2a03d" };
  var HERO = [
    P.sprite(["...gg..gg...", "..gwkggwkg..", "..gggggggg..", ".gggggggggg.", ".gdllllllldg", ".gdlllllldg.", "..gllllllg..", "..gggggggg..", ".gg.gggg.gg.", ".gg......gg.", "ooo......ooo"], HERO_PAL),
    P.sprite(["...gg..gg...", "..gwkggwkg..", "..gggggggg..", ".gggggggggg.", ".gdllllllldg", ".gdlllllldg.", "..gllllllg..", "..gggggggg..", "..gg.gg.gg..", "..gg....gg..", ".ooo....ooo."], HERO_PAL),
    P.sprite(["...gg..gg...", "..gwkggwkg..", "g.gggggggg.g", "ggggggggggg.", ".gdllllllldg", ".gdlllllldg.", "..gllllllg..", "..gggggggg..", ".gg......gg.", "gg........gg", "o..........o"], HERO_PAL),
  ];
  var BUG_PAL = { r: "#e0524f", m: "#a8323a", k: "#16202a", w: "#ffffff" };
  var BUG = [
    P.sprite(["...rrrrrr...", "..rrmrrmrr..", ".rrrrrrrrrr.", "wkrrmrrrmrrr", "kkrrrrrrrrrr", ".k.k..k..k.."], BUG_PAL),
    P.sprite(["...rrrrrr...", "..rrmrrmrr..", ".rrrrrrrrrr.", "wkrrmrrrmrrr", "kkrrrrrrrrrr", "k.k..k..k..."], BUG_PAL),
  ];

  function build(rand, level) {
    var g = kit.grid(COLS, ROWS, " ");
    var coins = [], bugs = [];
    var floor = function (from, to, high) {
      for (var cx = from; cx < to; cx++) for (var cy = ROWS - high; cy < ROWS; cy++) g[cy][cx] = cy === ROWS - high ? "=" : "#";
    };
    var coin = function (cx, cy) {
      coins.push({ x: cx * T + 8, y: cy * T + 8, got: false });
    };
    floor(0, 8, 2);
    var x = 8, n, i;
    while (x < COLS - 14) {
      var k = kit.int(rand, 0, 4);
      if (k === 0) {
        n = kit.int(rand, 2, 3);
        for (i = 0; i < n; i++) coin(x + i, ROWS - 5);
        x += n;
      } else if (k === 1) {
        n = kit.int(rand, 3, 5);
        floor(x, x + n, 4);
        coin(x + 1, ROWS - 6);
        x += n;
      } else if (k === 2) {
        n = kit.int(rand, 5, 7);
        floor(x, x + n, 2);
        for (i = 1; i < n - 1; i++) { g[ROWS - 5][x + i] = "-"; coin(x + i, ROWS - 7); }
        x += n;
      } else if (k === 3) {
        n = kit.int(rand, 4, 6);
        floor(x, x + n, 2);
        g[ROWS - 3][x + 2] = "^";
        if (level > 2) g[ROWS - 3][x + 3] = "^";
        x += n;
      } else {
        n = kit.int(rand, 6, 8);
        floor(x, x + n, 2);
        bugs.push({ x: (x + 2) * T, y: (ROWS - 2) * T - 9, w: 12, h: 9, lo: (x + 1) * T, hi: (x + n - 1) * T - 12, vx: 26 + level * 8, dead: 0 });
        x += n;
      }
      floor(x, x + 3, 2);
      x += 3;
    }
    floor(x, COLS, 2);
    return {
      map: M.map(g.map(function (row) { return row.join(""); }), T, "#=-"),
      coins: coins,
      bugs: bugs,
      door: { x: (COLS - 4) * T, y: (ROWS - 4) * T, w: T, h: T * 2 },
    };
  }
  function spawn(s) {
    s.hero = B.body(24, (ROWS - 2) * T - 12, 10, 12, { gravity: GRAVITY, maxFall: 520 });
    s.safeX = s.hero.x;
    s.safeY = s.hero.y;
    s.cam = 0;
  }
  function enter(s, rand) {
    var lv = build(rand, s.level);
    s.map = lv.map;
    s.coins = lv.coins;
    s.bugs = lv.bugs;
    s.door = lv.door;
    spawn(s);
    s.flash = kit.steps(1.5);
  }
  function hurt(s) {
    s.lives--;
    kit.fx.shake(s, 5);
    kit.fx.flash(s, "#e0524f");
    kit.sfx(s, s.lives > 0 ? "hit" : "lose");
    if (s.lives <= 0) { s.over = true; s.status = "Out of hops"; return; }
    s.hero.x = s.safeX;
    s.hero.y = s.safeY;
    s.hero.vx = 0;
    s.hero.vy = 0;
    s.safe = kit.steps(1.5);
    s.status = "Ouch";
  }

  return {
    width: W,
    height: H,
    controls: ["left", "right", "a"],
    action: "Jump",
    help: "Run right, jump the gaps, land on the beetles and reach the door.",
    start: function (rand) {
      var s = { score: 0, level: 1, lives: 3, progress: 0, status: "Reach the door", t: 0, face: 1, coyote: 0, buffer: 0, safe: 0, flash: 0, over: false };
      enter(s, rand);
      return s;
    },
    step: function (s, input, rand) {
      var h = s.hero, i;
      kit.fx.step(s);
      s.t++;
      if (s.flash > 0) s.flash--;
      if (s.safe > 0) s.safe--;

      // Run, with a little slide; jump with a short grace after leaving a ledge and before landing.
      var dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (dir) s.face = dir;
      h.vx = kit.lerp(h.vx, dir * RUN, h.on.down ? 0.3 : 0.12);
      s.coyote = h.on.down ? 6 : Math.max(0, s.coyote - 1);
      s.buffer = input.hit.a || input.hit.up ? 6 : Math.max(0, s.buffer - 1);
      if (s.buffer > 0 && s.coyote > 0) { h.vy = -JUMP; s.buffer = 0; s.coyote = 0; kit.sfx(s, "jump"); }
      if (!input.a && !input.up && h.vy < -150) h.vy = -150;
      B.step(h, s.map);

      // Fireflies.
      for (i = 0; i < s.coins.length; i++) {
        var c = s.coins[i];
        if (!c.got && kit.dist(c.x, c.y, h.x + 5, h.y + 6) < 11) { c.got = true; s.score += 10; kit.sfx(s, "coin"); kit.fx.pop(s, c.x - s.cam, c.y - 8, "+10", { colour: "#ffe976" }); }
      }
      // Beetles walk their patch; landing on one squashes it.
      for (i = 0; i < s.bugs.length; i++) {
        var b = s.bugs[i];
        if (b.dead) { if (b.dead > 1) b.dead--; continue; }
        b.x += b.vx / 60;
        if (b.x < b.lo) { b.x = b.lo; b.vx = -b.vx; }
        if (b.x > b.hi) { b.x = b.hi; b.vx = -b.vx; }
        if (!kit.overlap(h, b)) continue;
        if (h.vy > 40 && h.y + h.h < b.y + 7) { b.dead = 20; h.vy = -300; s.score += 50; s.status = "Squash"; kit.sfx(s, "hit"); kit.fx.burst(s, b.x + 6 - s.cam, b.y + 4, { colour: "#e0524f", count: 10 }); kit.fx.pop(s, b.x + 6 - s.cam, b.y - 6, "+50", { colour: "#ffffff" }); }
        else if (!s.safe) hurt(s);
      }
      // Thorns and the drop.
      if (!s.over && !s.safe) {
        var near = M.touching({ x: h.x + 2, y: h.y + 4, w: h.w - 4, h: h.h - 4 }, s.map);
        for (i = 0; i < near.length; i++) if (near[i].ch === "^") { hurt(s); break; }
      }
      if (!s.over && h.y > H + 24) hurt(s);
      if (s.over) return s;

      // The last firm ground is where a hurt hopper comes back.
      if (h.on.down && !s.safe && s.t % 10 === 0) {
        var ok = M.at(s.map, Math.floor((h.x + 5) / T) + 1, Math.floor(h.y / T)) !== "^" && M.at(s.map, Math.floor((h.x + 5) / T) - 1, Math.floor(h.y / T)) !== "^";
        for (i = 0; ok && i < s.bugs.length; i++) if (!s.bugs[i].dead && Math.abs(s.bugs[i].x - h.x) < 56) ok = false;
        if (ok) { s.safeX = h.x; s.safeY = h.y; }
      }
      if (kit.overlap(h, s.door)) {
        s.score += 100 + s.level * 25;
        s.level++;
        s.status = "Level " + s.level;
        kit.sfx(s, "win");
        enter(s, rand);
        return s;
      }
      s.cam = kit.clamp(kit.lerp(s.cam, h.x - W * 0.38, 0.14), 0, s.map.w - W);
      s.progress = kit.clamp(h.x / (s.door.x - 24), 0, 1);
      return s;
    },
    draw: function (s) {
      var out = [], i, x;
      var add = function (list) { for (var j = 0; j < list.length; j++) out.push(list[j]); };
      var cam = Math.round(s.cam);
      out.push(S.rect(0, 0, W, H, C.sky), S.rect(0, 120, W, 104, C.glow), S.circle(250, 46, 17, C.orb));

      // Two rows of hills that slide slower than the ground.
      [[0.25, 150, 20, C.far], [0.5, 172, 14, C.near]].forEach(function (L) {
        var pts = [0, H];
        for (x = 0; x <= W; x += 16) pts.push(x, L[1] + Math.sin((x + cam * L[0]) * 0.021) * L[2] + Math.sin((x + cam * L[0]) * 0.057) * 6);
        pts.push(W, H);
        out.push(S.poly(L[3], pts));
      });

      add(M.view(s.map, cam, 0, W, H, function (ch, px, py, cx, cy) {
        if (ch === "=") return [S.rect(px, py, T, T, C.soil), S.rect(px, py, T, 4, C.grass), S.rect(px + ((cx * 7) % 11), py + 4, 3, 2, C.grass)];
        if (ch === "#") return [S.rect(px, py, T, T, (cx + cy) % 2 ? C.soil : C.soil2)];
        if (ch === "-") return [S.rect(px, py, T, 6, C.plank), S.rect(px, py + 6, T, 2, C.soil2)];
        if (ch === "^") return [S.poly("#d9dde8", [px, py + T, px + 4, py + 5, px + 8, py + T]), S.poly("#d9dde8", [px + 8, py + T, px + 12, py + 5, px + 16, py + T])];
        return null;
      }));

      var d = s.door;
      out.push(S.rect(d.x - cam - 2, d.y - 2, d.w + 4, d.h + 2, C.plank, 4), S.rect(d.x - cam, d.y, d.w, d.h, "#1b1326", 3), S.circle(d.x - cam + 11, d.y + 18, 1.5, C.orb));

      for (i = 0; i < s.coins.length; i++) {
        var c = s.coins[i];
        if (c.got || c.x < cam - 8 || c.x > cam + W + 8) continue;
        var bob = Math.sin((s.t + i * 9) * 0.1) * 2;
        out.push(S.circle(c.x - cam, c.y + bob, 6, "#ffe9764d"), S.circle(c.x - cam, c.y + bob, 3, "#ffe976"));
      }
      for (i = 0; i < s.bugs.length; i++) {
        var b = s.bugs[i];
        if (b.dead === 1 || b.x < cam - 16 || b.x > cam + W + 16) continue;
        if (b.dead) out.push(S.rect(b.x - cam, b.y + 6, 12, 3, "#a8323a", 1));
        else add(P.draw(BUG[Math.floor(s.t / 8) % 2], b.x - cam, b.y + 3, { flip: b.vx > 0 }));
      }
      var h = s.hero;
      if (!(s.safe && Math.floor(s.t / 4) % 2)) {
        var frame = !h.on.down ? 2 : Math.abs(h.vx) > 20 ? Math.floor(s.t / 6) % 2 : 0;
        add(P.draw(HERO[frame], h.x - 1 - cam, h.y + 1, { flip: s.face < 0 }));
      }
      if (s.flash > 0) add(S.banner(W / 2 - 60, 40 - kit.ease.out(Math.min(1, (90 - s.flash) / 20)) * 12, 120, 26, "Level " + s.level, "card", "fg", 12));
      return kit.fx.draw(s, out);
    },
  };
}
